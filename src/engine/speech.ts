/**
 * speech.ts — Engine department: the only TTS primitive.
 *
 * 2026-12-14 — AUDIO OVERHAUL v2, Parts 1+2 (audio-overhaul-v2-2026-12-14.md).
 * ONE voice stage feeds ONE playback core (audioCore.ts): every audio source —
 * the open-source neural voice (Part 3: Kokoro-82M, client-side, OUR planner's
 * phonemes), our in-house synth (Latin, speechSynth.ts), or the Web-Speech
 * ladder — speaks through `startLatinVoice` / `startEnglishVoice`, which
 * return a `VoiceHandle` carrying a REAL completion contract (`whenEnded`).
 * Nothing polls `speechSynthesis.speaking` anymore — that poll is what cut
 * English/mixed loops short after #156 (its done-check saw `speaking ===
 * false` while an English utterance was still pending on a cold remote voice,
 * and while our synth buffer was still sounding; Part 1 root cause).
 *
 * Owner ruling 2026-12-13 STANDS: word → IPA(accent) → speech synthesized
 * OURSELVES; no server TTS, no paid API, no borrowed voice as the primary.
 * Part 3 (12-14, amended ruling: open-source voices allowed) adds the neural
 * voice ABOVE the in-house engine, fed by OUR phoneme planner —
 * neuralVoice.ts renders OUR plan through Kokoro-82M. THE SILENT FALLBACK
 * CHAIN (the user picks nothing technical):
 *
 *   Latin:   neural (our planner's phonemes) → in-house formant synth →
 *            Web-Speech ladder
 *   English: neural (native English) → Web-Speech ladder
 *
 * Every hop is silent: model not loaded yet, load failed, render failed, or
 * no AudioContext — the item still sounds, via the next link. The neural
 * renderer lazy-loads on FIRST audio use; the first utterance rides the
 * in-house synth while the model downloads in the background. The stored
 * engine switch (synthEngine) keeps its meaning: OFF = browser ladder only.
 *
 * Urgent fix 2026-08-19 (owner: "a vocab speaker somewhere still uses Italian
 * rather than IPA." — voice-tts-improvement-plan.md G1 critical + G9):
 * the fallback ladder speaks the mode-matched grapheme string from
 * `latinToSpeechText` through the mode's voice ladder (`voicePicker.ts`).
 *
 * Also retains the speech-recitation foundation (spec §3.1): `isTTSAvailable()`
 * and `speakOnce(text, {language, mode, rate, onEnd})`. `speakLatin`/
 * `speakEnglish`/`stopSpeech` keep their exact signatures so every existing
 * call site still compiles.
 */

import type { LatinMode } from "~/engine/ipaConverter";
import { latinToSpeechText } from "~/engine/speechText";
import { pickSpeechVoice, type SpeechLanguage } from "~/engine/voicePicker";
import { SPEECH_DEFAULT_RATE, SPEECH_CLASSICAL_RATE } from "~/data/settings";
import { synthesizeLatin } from "~/engine/speechSynth";
import { downloadWav } from "~/engine/wavEncoder";
import { getStoredSynthEngine } from "~/engine/storage";
import {
  ensureNeuralVoiceLoaded,
  isNeuralVoiceReady,
  renderNeuralEnglish,
  renderNeuralLatin,
} from "~/engine/neuralVoice";
import { hasParsableLatin } from "~/engine/neuralOnset";
import type { SpeechItem, VoiceOptions } from "~/engine/audioCore";

let voices: SpeechSynthesisVoice[] | null = null;
let listening = false;
function available(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !window.speechSynthesis) return [];
  if (voices === null) {
    voices = window.speechSynthesis.getVoices();
    if (!listening) {
      window.speechSynthesis.addEventListener("voiceschanged", () => { voices = window.speechSynthesis.getVoices(); });
      listening = true;
    }
  }
  return voices;
}

/** True when the Web Speech API is usable in this browser (recitation gate). */
export function isTTSAvailable(): boolean {
  return typeof window !== "undefined" && !!window.speechSynthesis;
}

// ── Live-utterance tracking: cancel ONLY what is still unheard ──────
// Chrome's cancel() is a no-op on an empty queue, and a queue never holds
// utterances that already ENDED — only pending and sounding ones. The core
// knows which of ITS utterances are still live (queued but not yet finished),
// so `cancelSpeechQueue` cancels only when something is actually in flight.
// Canceling blind would "kill" long-dead utterances — the #156-adjacent
// symptom where a cancel recorded an utterance as cut before it ever began.
const liveUtterances = new Set<SpeechSynthesisUtterance>();

function cancelSpeechQueue(): void {
  if (liveUtterances.size === 0) return;
  window.speechSynthesis.cancel();
}

// ── In-house synth engine (owner ruling 2026-12-13) ───────────────
// Float32Array → AudioBuffer → AudioBufferSourceNode. The core (speechSynth.ts)
// stays pure and Bun-testable; this is the thin browser playback wrapper.

let audioCtx: AudioContext | null = null;
let synthSource: AudioBufferSourceNode | null = null;
let synthEndCtxTime = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AC();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") void audioCtx.resume();
  return audioCtx;
}

/** Settings-backed engine switch AND a usable AudioContext — the synth path. */
export function isSynthEngineActive(): boolean {
  return typeof window !== "undefined" && getStoredSynthEngine() && getAudioContext() !== null;
}

/** True while OUR synthesized buffer is playing. */
export function isSynthPlaying(): boolean {
  return synthSource !== null && audioCtx !== null && audioCtx.currentTime < synthEndCtxTime;
}

function stopSynthPlayback(): void {
  try {
    synthSource?.stop();
  } catch {
    /* already stopped */
  }
  synthSource = null;
  synthEndCtxTime = 0;
}

// ── Neural voice playback (Part 3) ────────────────────────────────
// The neural render is ASYNC (WASM inference), so the "current" neural source
// is tracked exactly like the in-house synth buffer: a newer voice attempt or
// stopSpeech() supersedes both the in-flight render (generation token) and the
// playing source. When a supersede lands mid-render, the discarded waveform is
// never played — one inference's compute is spent, nothing sounds twice.

let neuralSource: AudioBufferSourceNode | null = null;
let neuralGen = 0;

function stopNeuralPlayback(): void {
  neuralGen++; // any pending neural render is discarded at its await boundary
  try {
    neuralSource?.stop();
  } catch {
    /* already stopped */
  }
  neuralSource = null;
}

/**
 * Play a float32 buffer (in-house synth OR neural render) through the shared
 * AudioContext. Resolves `whenEnded` on the buffer's REAL end (AudioBuffer
 * SourceNode.onended). Returns null when playback is impossible (no
 * AudioContext / empty samples) — the caller falls down the chain.
 *
 * SUSPENDED-CONTEXT WATCHDOG (owner bug 2026-12-28, report D: "doesn't even
 * always play"): on a SUSPENDED context a started buffer neither sounds nor
 * ever ends (currentTime is frozen — onended never fires), so the item would
 * hang the playback queue forever in silence. Resume is requested (the play
 * click that started this voice is the user gesture that lets it); if the
 * context is still suspended after a short grace period the item is resolved
 * as ended so the queue advances instead of stalling.
 */
const SUSPENDED_CTX_GRACE_MS = 3_000;

function startBufferPlayback(
  samples: Float32Array,
  sampleRate: number,
  track: (src: AudioBufferSourceNode) => void,
): { whenEnded: Promise<void>; stop: () => void } | null {
  const ctx = getAudioContext();
  if (!ctx || samples.length === 0) return null;
  try {
    const buffer = ctx.createBuffer(1, samples.length, sampleRate);
    buffer.getChannelData(0).set(samples);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const whenEnded = new Promise<void>((resolve) => {
      let settled = false;
      const settle = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      src.onended = settle;
      if (ctx.state === "suspended") {
        void ctx.resume();
        setTimeout(() => {
          if (ctx.state === "suspended") settle();
        }, SUSPENDED_CTX_GRACE_MS);
      }
    });
    track(src);
    src.start();
    return {
      whenEnded,
      stop: () => {
        try { src.stop(); } catch { /* already stopped */ }
      },
    };
  } catch {
    return null;
  }
}

// ── VoiceHandle: ONE completion contract for every audio source ─────

/**
 * What every audio surface receives when it starts a voice. `whenEnded`
 * resolves exactly once — natural end, error, superseded by a newer voice, or
 * the fallback timer. The playback core (audioCore.ts) advances on THIS, never
 * on a `speechSynthesis.speaking` poll.
 */
export interface VoiceHandle {
  /** "neural" = Kokoro-82M; "synth" = our in-house renderer; "browser" = Web-Speech ladder. */
  kind: "neural" | "synth" | "browser";
  /** Stops THIS playback. (The playback core's stop/pause also cancel the queue.) */
  stop: () => void;
  /** Resolves once when this playback ends for any reason. */
  whenEnded: Promise<void>;
  /** Exact duration for buffer renders; undefined for browser voices. */
  durationSec?: number;
}

const ENDED_HANDLE = (kind: "neural" | "synth" | "browser"): VoiceHandle => ({
  kind,
  stop: () => {},
  whenEnded: Promise.resolve(),
});

/** Fallback: some engines never fire onend; the timer still releases onEnd. */
const SPEAK_ONCE_FALLBACK_MS = 15_000;

/**
 * The browser-ladder voice stage (fallback #2). `text` is the FINAL spoken
 * string — Latin callers pass latinToSpeechText output (or rely on
 * `startLatinVoice`, which builds it). onend/onerror and a 15 s fallback
 * timer all converge on ONE `whenEnded` resolution.
 *
 * Any new utterance (browser or our synth) supersedes an in-flight synth
 * buffer first, so surfaces never overlap.
 */
export function speakOnceHandle(text: string, opts: SpeakOnceOptions = {}): VoiceHandle {
  stopSynthPlayback();
  stopNeuralPlayback(); // a browser utterance supersedes an in-flight neural render too
  if (!isTTSAvailable()) {
    opts.onEnd?.();
    return ENDED_HANDLE("browser");
  }
  const { language = "latin", mode = "ecclesiastical", rate, onEnd } = opts;
  const voice = pickSpeechVoice(available(), language, mode);
  const utterance = new SpeechSynthesisUtterance(text);
  if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
  else utterance.lang = language === "latin" ? (mode === "classical" ? "en-US" : "it-IT") : "en-US";
  utterance.rate = rate ?? (language === "latin" && mode === "classical" ? SPEECH_CLASSICAL_RATE : SPEECH_DEFAULT_RATE);
  let finish: () => void;
  const whenEnded = new Promise<void>((resolve) => {
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    finish = () => {
      if (done) return;
      done = true;
      if (timer !== undefined) clearTimeout(timer);
      liveUtterances.delete(utterance); // no longer pending/sounding — not cancellable
      resolve();
      onEnd?.();
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    timer = setTimeout(finish, SPEAK_ONCE_FALLBACK_MS);
  });
  // A NEW utterance supersedes an in-flight one — but only something actually
  // live can be superseded; an idle queue is left alone (cancel is a no-op
  // there in Chrome, and "canceling" a dead utterance is meaningless).
  cancelSpeechQueue();
  liveUtterances.add(utterance);
  window.speechSynthesis.speak(utterance);
  return {
    kind: "browser",
    stop: () => {
      if (!liveUtterances.has(utterance)) return; // already ended — nothing to stop
      try { window.speechSynthesis.cancel(); } catch { /* noop */ }
    },
    whenEnded,
  };
}

export interface SpeakOnceOptions {
  language?: SpeechLanguage;
  mode?: LatinMode;
  rate?: number;
  /** Fired on utterance end, error, or the 15s fallback timer (once). */
  onEnd?: () => void;
}

/**
 * Legacy one-shot entry (recitation foundation and any direct callers).
 * Delegates to `speakOnceHandle`; the completion contract rides `onEnd`.
 */
export function speakOnce(text: string, opts: SpeakOnceOptions = {}): void {
  speakOnceHandle(text, opts);
}

/**
 * The LATIN voice stage — the silent fallback chain in one entry point:
 *
 *   1. NEURAL (Part 3): Kokoro-82M renders OUR planner's phonemes (macron
 *      length + §§9–13 stress — the model's own graphemizer never touches
 *      Latin). Only when the model is already loaded; the async render
 *      failing drops to link 2 mid-item.
 *   2. IN-HOUSE SYNTH (owner ruling 12-13): planLatinWord → Float32Array →
 *      AudioBufferSourceNode; the instant zero-download renderer and the
 *      offline/low-bandwidth path. While the neural model lazy-loads, this
 *      link serves every utterance.
 *   3. WEB-SPEECH LADDER: browser voices speak the mode-matched respelling.
 *
 * NOT-LATIN TEXT (owner bug 2026-12-28, report A: "sometimes reverts to the
 * old bad voice for latin"): text the OUR-planner parses NOWHERE (numbers,
 * symbols, non-Latin scripts) has nothing for any Latin link to say; it used
 * to fall through to the ladder speaking the raw string through the mode's
 * ITALIAN browser voice. Unparsable text now takes the ENGLISH voice stage
 * instead, at the top, so the neural voice (or an English ladder voice) reads
 * it natively. (English chart labels parse as pseudo-Latin and stay here.)
 *
 * `fallbackSpokenText` (optional): when link 3 takes over, speak THIS string
 * verbatim instead of re-transcribing `text` (vocab tables speak exactly the
 * respelling shown in the Pronunciation column; latinToSpeechText would
 * re-rewrite bare y/v/c inside real respellings).
 */
export function startLatinVoice(
  text: string,
  mode: LatinMode = "ecclesiastical",
  rate?: number,
  fallbackSpokenText?: string,
): VoiceHandle {
  if (!hasParsableLatin(text, mode)) return startEnglishVoice(text, rate);
  const engineOn = isSynthEngineActive();
  if (!engineOn) return speakOnceHandle(fallbackSpokenText ?? latinToSpeechText(text, mode), { language: "latin", mode, rate });
  if (isNeuralVoiceReady()) return neuralThenFallback(
    () => renderNeuralLatin(text, mode, rate),
    () => inHouseThenLadderLatin(text, mode, rate, fallbackSpokenText),
    neuralRenderTimeoutMs,
  );
  ensureNeuralVoiceLoaded(); // lazy-load on first audio use; this item rides link 2
  return inHouseThenLadderLatin(text, mode, rate, fallbackSpokenText);
}

/**
 * Links 2→3 of the Latin chain (the pre-Part-3 stage, unchanged in behavior):
 * the in-house synth when playback is possible; the browser ladder otherwise.
 */
function inHouseThenLadderLatin(
  text: string,
  mode: LatinMode,
  rate?: number,
  fallbackSpokenText?: string,
): VoiceHandle {
  try {
    const result = synthesizeLatin(text, mode, { rate: typeof rate === "number" && rate > 0 ? rate : undefined });
    if (result.samples.length > 0) {
      stopNeuralPlayback(); // an in-house buffer supersedes an in-flight neural render too
      const played = startBufferPlayback(result.samples, result.sampleRate, (src) => {
        stopSynthPlayback(); // a new utterance supersedes an in-flight one
        synthSource = src;
        synthEndCtxTime = (getAudioContext()?.currentTime ?? 0) + result.durationSec;
      });
      if (played) {
        return { kind: "synth", stop: played.stop, whenEnded: played.whenEnded, durationSec: result.durationSec };
      }
    }
  } catch {
    /* fall through to the browser ladder */
  }
  return speakOnceHandle(fallbackSpokenText ?? latinToSpeechText(text, mode), { language: "latin", mode, rate });
}

/**
 * THE RENDER HANG GUARD (bug-2, 2026-12-20). The silent chain falls back on a
 * render REJECTION — but a render that never settles (WASM worker stuck, OOM,
 * throttled tab) is neither success nor failure: it just holds the item
 * hostage in silence forever, and the whole queue stalls behind it ("English
 * voice isn't playing"). So the chain hands the air to the fallback link after
 * NEURAL_RENDER_TIMEOUT_MS; a render that resolves LATE is discarded (never
 * two voices at once), and its buffer is already in the neuralVoice render
 * cache for the next occurrence.
 */
export const NEURAL_RENDER_TIMEOUT_MS = 15_000;
/** TEST-ONLY: shrink/stretch the render hang guard (self-contained suites). */
let neuralRenderTimeoutMs = NEURAL_RENDER_TIMEOUT_MS;
export function __setNeuralRenderTimeoutForTests(ms: number): void {
  neuralRenderTimeoutMs = ms;
}

/**
 * The neural render wrapper: resolves the item's REAL end when the neural
 * buffer finishes; any render/playback failure drops SILENTLY to the next
 * chain link (the fallback starts at failure time, never a silent item); a
 * superseded render is discarded before it sounds; a render that HANGS is cut
 * loose by the timeout and the fallback plays (NEURAL_RENDER_TIMEOUT_MS).
 */
function neuralThenFallback(
  render: () => Promise<{ samples: Float32Array; sampleRate: number; durationSec: number }>,
  fallback: () => VoiceHandle,
  timeoutMs?: number,
): VoiceHandle {
  const gen = ++neuralGen;
  stopSynthPlayback(); // a neural attempt supersedes an in-flight in-house buffer
  let settled = false;
  let fallbackStarted = false; // the fallback link owns the air from here on
  let resolveEnded!: () => void;
  const whenEnded = new Promise<void>((resolve) => {
    resolveEnded = resolve;
  });
  const finish = () => {
    if (!settled) {
      settled = true;
      resolveEnded();
    }
  };
  const play = (audio: { samples: Float32Array; sampleRate: number }): boolean => {
    if (fallbackStarted) return false; // late render — the ladder owns the air now
    const played = startBufferPlayback(audio.samples, audio.sampleRate, (src) => {
      neuralSource = src;
    });
    if (!played) return false;
    played.whenEnded.then(() => {
      if (gen === neuralGen) neuralSource = null; // only our own source clears the slot
      finish();
    });
    return true;
  };
  void render().then(
    (audio) => {
      if (settled) return; // superseded mid-render — the newer voice owns the air
      if (gen !== neuralGen) { finish(); return; }
      if (!play(audio) && !fallbackStarted) startFallback(); // no AudioContext / empty render
    },
    () => {
      if (!settled && !fallbackStarted) startFallback(); // SILENT fallback: the item still sounds
    },
  );
  function startFallback(): void {
    if (settled || fallbackStarted) return;
    fallbackStarted = true;
    const fb = fallback();
    fb.whenEnded.then(finish);
  }
  if (typeof timeoutMs === "number" && timeoutMs > 0) {
    setTimeout(() => {
      if (gen === neuralGen && !settled && !fallbackStarted) startFallback();
    }, timeoutMs);
  }
  return {
    kind: "neural",
    stop: () => finish(), // while rendering: discarded at the await boundary; while playing: stopSpeech supersedes
    whenEnded,
  };
}

/**
 * The ENGLISH voice stage: the neural voice's native English capability when
 * it is loaded (spec Part 3: allowed where license/inventory allow —
 * Apache-2.0, English), the Web-Speech ladder otherwise.
 */
export function startEnglishVoice(text: string, rate?: number): VoiceHandle {
  if (isSynthEngineActive()) {
    if (isNeuralVoiceReady()) {
      return neuralThenFallback(
        () => renderNeuralEnglish(text, rate),
        () => speakOnceHandle(text, { language: "english", rate }),
        neuralRenderTimeoutMs,
      );
    }
    ensureNeuralVoiceLoaded(); // lazy-load on first audio use
  }
  return speakOnceHandle(text, { language: "english", rate });
}

/**
 * PRELOAD (owner bug 2026-12-28, report B "darn laggy"): render a queue item's
 * neural audio AHEAD of its turn. The playback core calls this for the item
 * after the one now sounding, so the buffer is already in the render cache
 * when its turn comes — the gap between items is the configured pause, not
 * pause + on-demand WASM inference. BEST-EFFORT by design: a no-op unless the
 * neural voice is already loaded (never triggers the ~92 MB load), never
 * plays, never touches the supersede tokens or any live playback state, and
 * failures are swallowed (the item's own start would re-render or fall back).
 */
export function prefetchVoice(item: SpeechItem, opts: VoiceOptions = {}): Promise<boolean> {
  if (!isSynthEngineActive() || !isNeuralVoiceReady()) return Promise.resolve(false);
  const render =
    item.lang === "latin"
      ? renderNeuralLatin(item.text, opts.mode ?? "ecclesiastical", opts.rate)
      : renderNeuralEnglish(item.text, opts.rate);
  return render.then(
    () => true,
    () => false,
  );
}

/**
 * Speak Latin via the mode's voice stage. Signature unchanged (text,
 * mode = "ecclesiastical", rate?) — all existing call sites compile untouched.
 */
export function speakLatin(text: string, mode: LatinMode = "ecclesiastical", rate?: number): void {
  startLatinVoice(text, mode, rate);
}

/**
 * EXPORT (owner ruling: "because the synthesis is ours, export works and for
 * free"): render `text` with the SAME renderer that plays it — the neural
 * voice when it is ready (same float32 → WAV path; the render is awaited,
 * guarded against double-clicks), the in-house synth instantly otherwise — and
 * download it as `<slug>.wav` (16-bit PCM, offline, no key). Browser-only
 * no-op on the server. A failed neural render still exports via the in-house
 * synth: the ⬇ button never downloads nothing.
 */
let EXPORT_GEN = 0;
export function exportLatinWav(text: string, mode: LatinMode = "ecclesiastical"): void {
  if (typeof window === "undefined") return;
  const slug =
    text
      .replace(/[^a-zA-ZāēīōūȳĀĒĪŌŪȲ]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 60) || "latin";
  const exportInHouse = () => {
    try {
      const result = synthesizeLatin(text, mode);
      downloadWav(result.samples, `${slug}.wav`, result.sampleRate);
    } catch {
      /* export is best-effort; playback stays primary */
    }
  };
  if (isSynthEngineActive() && isNeuralVoiceReady()) {
    const gen = ++EXPORT_GEN;
    void renderNeuralLatin(text, mode).then(
      (audio) => {
        if (gen !== EXPORT_GEN) return; // superseded by a newer ⬇ click
        downloadWav(audio.samples, `${slug}.wav`, audio.sampleRate);
      },
      exportInHouse, // silent fallback: the in-house WAV still lands
    );
    return;
  }
  exportInHouse();
}

/**
 * Speak several chunks back-to-back as ONE read-aloud (voice-tts P3/G6) —
 * through the UNIFIED voice stage: Latin chunks use our synth (with correct
 * length/stress) when it is active, the ladder otherwise; English chunks use
 * the ladder. Each chunk's `whenEnded` chains the next, so chunks flow
 * sequentially and never overlap. The caller's `onEnd` fires once after the
 * LAST chunk.
 *
 * Cancellation is generation-guarded: `speakSequentially` and `stopSpeech`
 * both bump `SPEECH_GEN`, so a superseded chain (a second 🔊 click, or a
 * `stopSpeech()` mid-read) aborts at its next chunk boundary instead of
 * fast-forwarding through the remainder. (Browser cancel() fires the current
 * utterance's onerror, which would otherwise advance a plain onEnd chain.)
 */
let SPEECH_GEN = 0;
export function speakSequentially(texts: string[], opts: SpeakOnceOptions = {}): void {
  if (texts.length === 0) { opts.onEnd?.(); return; }
  const gen = ++SPEECH_GEN;
  const isLatin = (opts.language ?? "latin") === "latin";
  const speakAll = (i: number) => {
    if (i >= texts.length) { opts.onEnd?.(); return; }
    if (gen !== SPEECH_GEN) return; // superseded (newer read-aloud or stopSpeech) — abort chain
    const handle = isLatin
      ? startLatinVoice(texts[i], opts.mode ?? "ecclesiastical", opts.rate)
      : startEnglishVoice(texts[i], opts.rate); // Part 3: English rides the neural voice when loaded
    handle.whenEnded.then(() => {
      if (gen !== SPEECH_GEN) return; // superseded mid-chunk — do not advance
      speakAll(i + 1);
    });
  };
  speakAll(0);
}

/** English: raw text via the English ladder. Signature unchanged. */
export function speakEnglish(text: string, rate?: number): void { speakOnceHandle(text, { language: "english", rate }); }

export function stopSpeech(): void {
  SPEECH_GEN++; // abort any in-flight sequential read-aloud chain
  stopSynthPlayback(); // stop OUR engine's buffer too (synth ruling)
  stopNeuralPlayback(); // stop/discard any in-flight neural render or buffer (Part 3)
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  // Only an utterance still pending or sounding can be stopped; canceling an
  // idle queue is a no-op (and would register nothing — see cancelSpeechQueue).
  cancelSpeechQueue();
}

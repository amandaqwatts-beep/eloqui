/**
 * speech.ts — Engine department: the only TTS primitive.
 *
 * 2026-12-14 — AUDIO OVERHAUL v2, Parts 1+2 (audio-overhaul-v2-2026-12-14.md).
 * ONE voice stage feeds ONE playback core (audioCore.ts): every audio source —
 * our in-house synth (Latin, speechSynth.ts) or the Web-Speech ladder — speaks
 * through `startLatinVoice` / `startEnglishVoice`, which return a `VoiceHandle`
 * carrying a REAL completion contract (`whenEnded`). Nothing polls
 * `speechSynthesis.speaking` anymore — that poll is what cut English/mixed
 * loops short after #156 (its done-check saw `speaking === false` while an
 * English utterance was still pending on a cold remote voice, and while our
 * synth buffer was still sounding; Part 1 root cause).
 *
 * Owner ruling 2026-12-13 STANDS: word → IPA(accent) → speech synthesized
 * OURSELVES; no server TTS, no paid API, no borrowed voice as the primary.
 * The Web-Speech ladder is FALLBACK #2 (engine off, no AudioContext, or any
 * render failure); a future neural voice slots into `startLatinVoice` without
 * touching callers (Part 3).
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

// ── VoiceHandle: ONE completion contract for every audio source ─────

/**
 * What every audio surface receives when it starts a voice. `whenEnded`
 * resolves exactly once — natural end, error, superseded by a newer voice, or
 * the fallback timer. The playback core (audioCore.ts) advances on THIS, never
 * on a `speechSynthesis.speaking` poll.
 */
export interface VoiceHandle {
  /** "synth" = our in-house renderer; "browser" = Web-Speech ladder. */
  kind: "synth" | "browser";
  /** Stops THIS playback. (The playback core's stop/pause also cancel the queue.) */
  stop: () => void;
  /** Resolves once when this playback ends for any reason. */
  whenEnded: Promise<void>;
  /** Exact duration for synth renders; undefined for browser voices. */
  durationSec?: number;
}

const ENDED_HANDLE = (kind: "synth" | "browser"): VoiceHandle => ({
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
 * The LATIN voice stage: our in-house synth (planLatinWord → Float32Array →
 * AudioBufferSourceNode) when the engine is active and playback is possible;
 * the Web-Speech ladder otherwise. The returned handle's `whenEnded` is the
 * REAL end — the AudioBuffer's own `onended` — not a guessed window.
 *
 * `fallbackSpokenText` (optional): when the synth can't serve the item and the
 * ladder takes over, speak THIS string verbatim instead of re-transcribing
 * `text` (vocab tables speak exactly the respelling shown in the Pronunciation
 * column; latinToSpeechText would re-rewrite bare y/v/c inside real
 * respellings).
 */
export function startLatinVoice(
  text: string,
  mode: LatinMode = "ecclesiastical",
  rate?: number,
  fallbackSpokenText?: string,
): VoiceHandle {
  if (isSynthEngineActive()) {
    try {
      const result = synthesizeLatin(text, mode, { rate: typeof rate === "number" && rate > 0 ? rate : undefined });
      if (result.samples.length > 0) {
        const ctx = getAudioContext();
        if (ctx) {
          try {
            const buffer = ctx.createBuffer(1, result.samples.length, result.sampleRate);
            buffer.getChannelData(0).set(result.samples);
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(ctx.destination);
            stopSynthPlayback(); // a new utterance supersedes an in-flight one
            let ended = false;
            const whenEnded = new Promise<void>((resolve) => {
              src.onended = () => {
                if (synthSource === src) synthSource = null;
                if (ended) return;
                ended = true;
                resolve();
              };
            });
            synthSource = src;
            synthEndCtxTime = ctx.currentTime + result.durationSec;
            src.start();
            return {
              kind: "synth",
              stop: () => {
                try { src.stop(); } catch { /* already stopped */ }
              },
              whenEnded,
              durationSec: result.durationSec,
            };
          } catch {
            /* fall through to the browser ladder */
          }
        }
      }
    } catch {
      /* fall through to the browser ladder */
    }
  }
  return speakOnceHandle(fallbackSpokenText ?? latinToSpeechText(text, mode), { language: "latin", mode, rate });
}

/**
 * The ENGLISH voice stage. English has no in-house synth yet (Part 3 slots a
 * neural voice in here — same VoiceHandle contract), so it rides the ladder.
 */
export function startEnglishVoice(text: string, rate?: number): VoiceHandle {
  return speakOnceHandle(text, { language: "english", rate });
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
 * free"): render `text` with the SAME synth that plays it and download it as
 * `<slug>.wav` (16-bit PCM, offline, no key). Browser-only no-op on the server.
 */
export function exportLatinWav(text: string, mode: LatinMode = "ecclesiastical"): void {
  if (typeof window === "undefined") return;
  try {
    const result = synthesizeLatin(text, mode);
    const slug =
      text
        .replace(/[^a-zA-ZāēīōūȳĀĒĪŌŪȲ]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase()
        .slice(0, 60) || "latin";
    downloadWav(result.samples, `${slug}.wav`, result.sampleRate);
  } catch {
    /* export is best-effort; playback stays primary */
  }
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
      : speakOnceHandle(texts[i], { ...opts, onEnd: undefined });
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
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  // Only an utterance still pending or sounding can be stopped; canceling an
  // idle queue is a no-op (and would register nothing — see cancelSpeechQueue).
  cancelSpeechQueue();
}

/**
 * speech.ts — Engine department: the only TTS primitive.
 *
 * 2026-12-14 — IN-HOUSE SYNTH ENGINE (owner ruling 2026-12-13: word →
 * IPA(accent) → speech synthesized OURSELVES; no borrowed voice, no server
 * TTS, no paid API — audio-synthesis-spec-2026-12-14.md). speakLatin now
 * routes through `speechSynth.ts` (pure-TS core → Float32Array) played via a
 * thin AudioBufferSourceNode wrapper, behind a settings-backed engine switch
 * (verbum-synth-engine, default ON) — and `exportLatinWav` downloads the SAME
 * renderer's Float32Array as a 16-bit WAV, free and offline. The old
 * Web-Speech ladder (`speakOnce` + voicePicker) is untouched and stays as
 * the fallback (engine off, no AudioContext, or any render failure).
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
import { synthesizeLatin, type SynthResult } from "~/engine/speechSynth";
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

/** True while OUR synthesized buffer is playing (audioPlayer's loop polls it). */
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

/** Play a rendered Float32Array; returns false when playback is impossible. */
function playSynthResult(result: SynthResult): boolean {
  if (result.samples.length === 0) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    const buffer = ctx.createBuffer(1, result.samples.length, result.sampleRate);
    buffer.getChannelData(0).set(result.samples);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.onended = () => {
      if (synthSource === src) synthSource = null;
    };
    stopSynthPlayback(); // a new utterance supersedes an in-flight one
    synthSource = src;
    synthEndCtxTime = ctx.currentTime + result.durationSec;
    src.start();
    return true;
  } catch {
    return false;
  }
}

/**
 * Play `text` through OUR engine: synthesizeLatin → Float32Array →
 * AudioBufferSourceNode. Falls back to the Web-Speech ladder when the engine
 * switch is off, no AudioContext exists, or playback fails. `rate` (when the
 * caller passes one) scales the synth's durations; absent → native pace.
 */
export function speakLatin(text: string, mode: LatinMode = "ecclesiastical", rate?: number): void {
  if (isSynthEngineActive()) {
    try {
      const result = synthesizeLatin(text, mode, { rate: typeof rate === "number" && rate > 0 ? rate : undefined });
      if (playSynthResult(result)) return;
    } catch {
      /* fall through to the browser ladder */
    }
  }
  speakOnce(latinToSpeechText(text, mode), { language: "latin", mode, rate });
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

export interface SpeakOnceOptions {
  language?: SpeechLanguage;
  mode?: LatinMode;
  rate?: number;
  /** Fired on utterance end, error, or the 15s fallback timer (once). */
  onEnd?: () => void;
}

/** Fallback: some engines never fire onend; the timer still releases onEnd. */
const SPEAK_ONCE_FALLBACK_MS = 15_000;

/**
 * Speak `text` once via the (language, mode) voice ladder. `text` is the
 * FINAL spoken string — Latin callers pass latinToSpeechText output (or rely
 * on speakLatin, which builds it). onend/onerror and a 15 s fallback timer
 * all converge on a single onEnd invocation (recitation foundation).
 *
 * This is the FALLBACK ladder — any utterance (browser or our synth)
 * supersedes an in-flight synth buffer first, so surfaces never overlap.
 */
export function speakOnce(text: string, opts: SpeakOnceOptions = {}): void {
  stopSynthPlayback();
  if (!isTTSAvailable()) { opts.onEnd?.(); return; }
  const { language = "latin", mode = "ecclesiastical", rate, onEnd } = opts;
  const voice = pickSpeechVoice(available(), language, mode);
  const utterance = new SpeechSynthesisUtterance(text);
  if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
  else utterance.lang = language === "latin" ? (mode === "classical" ? "en-US" : "it-IT") : "en-US";
  utterance.rate = rate ?? (language === "latin" && mode === "classical" ? SPEECH_CLASSICAL_RATE : SPEECH_DEFAULT_RATE);
  let done = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    if (done) return;
    done = true;
    if (timer !== undefined) clearTimeout(timer);
    onEnd?.();
  };
  utterance.onend = finish;
  utterance.onerror = finish;
  timer = setTimeout(finish, SPEAK_ONCE_FALLBACK_MS);
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

/**
 * Speak several chunks back-to-back as ONE read-aloud (voice-tts P3/G6): each
 * chunk goes through `speakOnce` (so the voice ladder + mode text-transform +
 * rate all compose unchanged), chained on onEnd so they flow sequentially.
 * The caller's `onEnd` fires once after the LAST chunk.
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
  const speakAll = (i: number) => {
    if (i >= texts.length) { opts.onEnd?.(); return; }
    if (gen !== SPEECH_GEN) return; // superseded (newer read-aloud or stopSpeech) — abort chain
    speakOnce(texts[i], { ...opts, onEnd: () => speakAll(i + 1) });
  };
  speakAll(0);
}

/** English: raw text via the English ladder. Signature unchanged. */
export function speakEnglish(text: string, rate?: number): void { speakOnce(text, { language: "english", rate }); }

export function stopSpeech(): void {
  SPEECH_GEN++; // abort any in-flight sequential read-aloud chain
  stopSynthPlayback(); // stop OUR engine's buffer too (synth ruling)
  if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
}
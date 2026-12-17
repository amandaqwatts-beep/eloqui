/**
 * neuralVoice.ts — Engine department: the OPEN-SOURCE NEURAL VOICE renderer
 * (audio-overhaul-v2 Part 3).
 *
 * Model: Kokoro-82M (hexgrad/Kokoro-82M, Apache-2.0) — the ONNX build from
 * onnx-community/Kokoro-82M-v1.0-ONNX (Apache-2.0), executed CLIENT-SIDE by
 * kokoro-js (Apache-2.0) on the onnxruntime-web WASM backend. No server TTS,
 * no paid API, no borrowed voice — the owner's 12-13 ruling stands; this is a
 * static-file download that computes on the student's own machine, offline
 * after the first download (model + voice + tokenizer cached in the browser's
 * Cache API).
 *
 * OUR planner drives the voice (criterion 3): Latin is never graphemized by
 * the model. neuralPhonemes.ts rewrites planLatinWord's IPA (macron length +
 * §§9–13 stress) into the model's phoneme alphabet; that string is tokenized
 * into phoneme IDs and fed through kokoro-js's PUBLIC `generate_from_ids` —
 * the model's own espeak graphemizer is never on the Latin path. English uses
 * the voice's native English capability (license + inventory allow it).
 *
 * Lazy-load: the renderer (kokoro-js from the vendor's CDN, the vendor's own
 * documented browser usage) plus the ~92 MB q8 model download on FIRST audio
 * use only. While it loads — and whenever it fails — the chain silently falls
 * back: neural → in-house formant synth → browser ladder. The user picks
 * nothing technical.
 *
 * Determinism: the pipeline has NO sampler (no temperature; the style vector
 * is selected by input length; the speed scalar is fixed per render), so the
 * same phoneme IDs + voice + speed always render the same waveform; the WASM
 * runtime is pinned to a single thread for a stable float order. (Not
 * hash-verified in this environment — Bun cannot run the WASM model; the
 * browser is the ear.)
 */

import { filterToAlphabet, latinTextToKokoroIpa, KOKORO_PHONEME_ALPHABET } from "~/engine/neuralPhonemes";
import type { LatinMode } from "~/engine/ipaConverter";

/** Pinned vendor versions (kokoro-js official browser usage: jsdelivr +esm). */
export const KOKORO_JS_URL = "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm";
/** Apache-2.0 ONNX build of Kokoro-82M v1.0. */
export const KOKORO_MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
/** Vendor-recommended web quantization ("resilient to quantization") — 92.4 MB. */
export const KOKORO_DTYPE = "q8";
/** kokoro-js's A-grade US-English voice (0.5 MB, cached separately). */
export const KOKORO_VOICE = "af_heart";
/** The model outputs 24 kHz mono. */
export const KOKORO_SAMPLE_RATE = 24_000;

/** Safety net: the model's style table caps at 510 tokens; longer input is
 *  silently truncated by the tokenizer. Longer text belongs on the fallback
 *  (the in-house synth has no cap), not to a voice that swallows the tail. */
const MAX_IPA_CHARS = 500;

export interface NeuralAudio {
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
}

/** The one surface of kokoro-js this module uses (typed locally — the renderer
 *  is dynamically imported from the vendor CDN at first use). */
interface KokoroVoice {
  tokenize: (ipa: string) => { input_ids: unknown };
  idsToAudio: (ids: unknown, speed: number) => Promise<{ audio: Float32Array; sampling_rate: number }>;
  speak: (text: string, speed: number) => Promise<{ audio: Float32Array; sampling_rate: number }>;
}

type NeuralState = "idle" | "loading" | "ready" | "failed";

let state: NeuralState = "idle";
let tts: KokoroVoice | null = null;
let loadPromise: Promise<void> | null = null;

export function isNeuralVoiceReady(): boolean {
  return state === "ready" && tts !== null;
}

export function getNeuralVoiceState(): NeuralState {
  return state;
}

/** Browser only (no server/SSR path may pull the WASM runtime). */
function neuralLoadable(): boolean {
  return typeof window !== "undefined" && typeof caches !== "undefined" && typeof fetch === "function";
}

async function importKokoroJs(): Promise<{ KokoroTTS: unknown; env: unknown }> {
  const mod: { KokoroTTS: unknown; env?: unknown } = await import(/* @vite-ignore */ KOKORO_JS_URL);
  return { KokoroTTS: mod.KokoroTTS, env: mod.env };
}

async function loadKokoroVoice(): Promise<KokoroVoice> {
  const { KokoroTTS, env } = await importKokoroJs();
  // Single-threaded WASM in a WORKER: stable float order (determinism) and no
  // main-thread jank during inference.
  const wasm = (env as { backends?: { onnx?: { wasm?: Record<string, unknown> } } })?.backends?.onnx?.wasm;
  if (wasm) {
    wasm.numThreads = 1;
    wasm.proxy = true;
  }
  type FromPretrained = (id: string, opts: { dtype: string }) => Promise<unknown>;
  const instance = await (KokoroTTS as { from_pretrained: FromPretrained }).from_pretrained(KOKORO_MODEL_ID, {
    dtype: KOKORO_DTYPE,
  });
  const inst = instance as {
    tokenizer: (text: string, opts?: { truncation?: boolean }) => { input_ids: unknown };
    generate_from_ids: (ids: unknown, opts: { voice: string; speed: number }) => Promise<{ audio: Float32Array; sampling_rate: number }>;
    generate: (text: string, opts: { voice: string; speed: number }) => Promise<{ audio: Float32Array; sampling_rate: number }>;
  };
  return {
    tokenize: (ipa) => inst.tokenizer(ipa, { truncation: true }),
    idsToAudio: (ids, speed) => inst.generate_from_ids(ids, { voice: KOKORO_VOICE, speed }),
    speak: (text, speed) => inst.generate(text, { voice: KOKORO_VOICE, speed }),
  };
}

/**
 * Kick off the lazy load (dynamic import + model download). Idempotent; a
 * session that failed once stays failed until the next page load (silent
 * fallback covers the whole session). Called on first audio use — never at
 * app boot.
 */
export function ensureNeuralVoiceLoaded(): void {
  if (state !== "idle" || !neuralLoadable() || loadPromise) return;
  state = "loading";
  loadPromise = loadKokoroVoice()
    .then((voice) => {
      tts = voice;
      state = "ready";
    })
    .catch((err) => {
      tts = null;
      state = "failed";
      console.warn("Neural voice unavailable; falling back to the in-house synth.", err);
    });
}

/** The model's live phoneme alphabet, for the defensive char filter. */
function tokenizerAlphabet(): Set<string> {
  const vocab = (tts as { tokenizer?: { vocab?: Record<string, number> } } | null)?.tokenizer?.vocab;
  if (vocab && Object.keys(vocab).length > 0) return new Set(Object.keys(vocab));
  return new Set(KOKORO_PHONEME_ALPHABET); // captured snapshot fallback
}

/**
 * Render LATIN through OUR planner's phonemes → phoneme IDs → the model.
 * Throws on any failure (the voice stage falls back silently); resolves with
 * mono float32 at 24 kHz otherwise. Deterministic per (text, mode, rate).
 */
export async function renderNeuralLatin(text: string, mode: LatinMode, rate?: number): Promise<NeuralAudio> {
  const voice = readyVoice();
  const ipa = latinTextToKokoroIpa(text, mode);
  const filtered = filterToAlphabet(ipa, tokenizerAlphabet()).trim();
  if (filtered.length === 0) throw new Error("neural voice: nothing speakable in the plan");
  if (filtered.length > MAX_IPA_CHARS) throw new Error("neural voice: input exceeds the model's style window");
  const { input_ids } = voice.tokenize(filtered);
  const speed = clampSpeed(rate);
  const raw = await voice.idsToAudio(input_ids, speed);
  return toNeuralAudio(raw);
}

/**
 * Render ENGLISH with the voice's native English capability (graphemizer ON —
 * allowed by the spec where license/inventory allow; Apache-2.0, English).
 */
export async function renderNeuralEnglish(text: string, rate?: number): Promise<NeuralAudio> {
  const voice = readyVoice();
  const raw = await voice.speak(text, clampSpeed(rate));
  return toNeuralAudio(raw);
}

function readyVoice(): KokoroVoice {
  if (state !== "ready" || tts === null) throw new Error("neural voice not ready");
  return tts;
}

function clampSpeed(rate?: number): number {
  return typeof rate === "number" && rate > 0 ? Math.min(2.2, Math.max(0.55, rate)) : 1;
}

function toNeuralAudio(raw: { audio: Float32Array; sampling_rate: number }): NeuralAudio {
  const samples = raw.audio instanceof Float32Array ? raw.audio : new Float32Array(raw.audio);
  if (samples.length === 0) throw new Error("neural voice: empty render");
  const sampleRate = raw.sampling_rate || KOKORO_SAMPLE_RATE;
  return { samples, sampleRate, durationSec: samples.length / sampleRate };
}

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
import {
  englishVoicelessOnset,
  plannedVoicelessOnset,
  trimNeuralEdgeSilence,
  trimSpuriousVoicedOnset,
} from "~/engine/neuralOnset";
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

// ── Render cache: ONE inference per (text, rate) within a session ─────
// The playback profiles repeat every item (listen ×3, sleep ×2, recitation
// paced): before 2026-12-20 each repeat re-ran a FULL Kokoro inference —
// seconds of silent WASM latency before the sound, so an English item sat in
// dead air and read as "English voice isn't playing" on the live site (bug-2).
// The pipeline is deterministic (no sampler, fixed speed), so the same text +
// rate always renders the same waveform: render once, replay the buffer for
// the repeats at zero cost. Bounded — the oldest entry is dropped.
const NEURAL_CACHE_MAX = 10;
const neuralCache = new Map<string, NeuralAudio>();

function cacheKey(kind: string, text: string, rate?: number): string {
  return `${kind}|${text}|${rate ?? 1}`;
}

/** Cached render when one exists; otherwise render once and remember it.
 *  A render already IN FLIGHT for the same key is shared (the playback core's
 *  new preload (owner 12-28, B) can race a real render — one inference, not
 *  two). A failed render is never cached: the next call retries. */
const pendingRenders = new Map<string, Promise<NeuralAudio>>();

/** Consecutive render failures while the model is READY. The WASM worker can
 *  die transiently (memory pressure, a stuck proxy) — and before this counter
 *  existed, one dead worker silently degraded EVERY following item to the
 *  in-house synth for the rest of the session (owner 12-28, A: "sometimes
 *  reverts to the old bad voice"). After NEURAL_REARM_AFTER_FAILURES failures
 *  the model is torn down and re-armed: the next voice use reloads it (the
 *  download is browser-cached, so a healthy machine is back on the neural
 *  voice within seconds). */
const NEURAL_REARM_AFTER_FAILURES = 3;
let consecutiveRenderFailures = 0;

function noteRenderFailure(): void {
  if (state !== "ready") return; // availability errors (model loading) are not render failures
  consecutiveRenderFailures++;
  if (consecutiveRenderFailures < NEURAL_REARM_AFTER_FAILURES) return;
  consecutiveRenderFailures = 0;
  state = "idle";
  tts = null;
  loadPromise = null;
}

function noteRenderSuccess(): void {
  consecutiveRenderFailures = 0;
}

function serveOrCompute(key: string, compute: () => Promise<NeuralAudio>): Promise<NeuralAudio> {
  const hit = neuralCache.get(key);
  if (hit) return Promise.resolve(hit);
  const inFlight = pendingRenders.get(key);
  if (inFlight) return inFlight;
  const pending = compute()
    .then((audio) => {
      noteRenderSuccess();
      neuralCache.delete(key); // refresh insertion order (LRU by re-insert)
      neuralCache.set(key, audio);
      while (neuralCache.size > NEURAL_CACHE_MAX) {
        const oldest = neuralCache.keys().next().value;
        if (oldest === undefined) break;
        neuralCache.delete(oldest);
      }
      return audio;
    })
    .catch((err: unknown) => {
      noteRenderFailure();
      throw err;
    })
    .finally(() => {
      pendingRenders.delete(key);
    });
  pendingRenders.set(key, pending);
  return pending;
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
 * Kick off the lazy load (dynamic import + model download) and AWAIT it.
 * Idempotent. Called on first audio use — never at app boot.
 *
 * FAILED-LOAD RETRY (owner bug 2026-12-28, reports A/D): a load that failed
 * once used to keep the session on the fallback voices FOREVER (state
 * "failed" was terminal until the next page load) — a hiccup on the ~92 MB
 * download degraded the whole session to the in-house synth / browser ladder.
 * A failed load is now re-attempted automatically, throttled to one try per
 * cooldown and capped per session (a genuinely dead network stops after the
 * cap; the silent fallback chain covers everything meanwhile).
 *
 * Returns a promise resolving TRUE when the voice is ready to render, FALSE
 * when the load failed or this platform cannot load it. Long-standing callers
 * ignore the result (fire-and-forget, unchanged behavior); the .wav exporter
 * awaits it so English glosses can be voiced on demand (owner 12-28).
 */
const LOAD_RETRY_COOLDOWN_MS = 30_000;
const LOAD_RETRY_CAP = 3;
let lastFailedLoadAt = 0;
let failedLoadAttempts = 0;

export function ensureNeuralVoiceLoaded(): Promise<boolean> {
  if (isNeuralVoiceReady()) return Promise.resolve(true);
  if (state === "loading" && loadPromise) return loadPromise.then(() => isNeuralVoiceReady());
  if (state === "failed") {
    const cooling = Date.now() - lastFailedLoadAt < LOAD_RETRY_COOLDOWN_MS;
    if (!neuralLoadable() || cooling || failedLoadAttempts >= LOAD_RETRY_CAP) {
      return Promise.resolve(false);
    }
  } else if (state !== "idle" || !neuralLoadable()) {
    return Promise.resolve(false);
  }
  state = "loading";
  loadPromise = loadKokoroVoice()
    .then((voice) => {
      tts = voice;
      state = "ready";
      failedLoadAttempts = 0;
    })
    .catch((err) => {
      tts = null;
      state = "failed";
      lastFailedLoadAt = Date.now();
      failedLoadAttempts++;
      console.warn("Neural voice unavailable; falling back to the in-house synth.", err);
    });
  return loadPromise.then(() => isNeuralVoiceReady());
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
 * mono float32 at 24 kHz otherwise. Deterministic per (text, mode, rate) —
 * and served from the render cache on a repeat (one inference per key).
 */
export async function renderNeuralLatin(text: string, mode: LatinMode, rate?: number): Promise<NeuralAudio> {
  return serveOrCompute(cacheKey(`la:${mode}`, text, rate), async () => {
    const voice = readyVoice();
    const ipa = latinTextToKokoroIpa(text, mode);
    const filtered = filterToAlphabet(ipa, tokenizerAlphabet()).trim();
    if (filtered.length === 0) throw new Error("neural voice: nothing speakable in the plan");
    if (filtered.length > MAX_IPA_CHARS) throw new Error("neural voice: input exceeds the model's style window");
    const { input_ids } = voice.tokenize(filtered);
    const speed = clampSpeed(rate);
    const raw = await voice.idsToAudio(input_ids, speed);
    const audio = toNeuralAudio(raw);
    // ONSET GUARD (owner bug 2026-12-24, sleep-audio "r-earth, rgate, rMaria"):
    // the model sometimes renders a word-initial VOICELESS stop with a spurious
    // voiced lead (~100–200 ms before the burst — heard as an extra syllable).
    // OUR plan says the first sound is voiceless; anything voiced before the
    // first burst is not part of the word and is trimmed (see neuralOnset.ts).
    const guarded = trimSpuriousVoicedOnset(audio.samples, audio.sampleRate, plannedVoicelessOnset(text, mode));
    if (guarded.trimmedMs > 0) {
      return { ...audio, samples: guarded.samples, durationSec: guarded.samples.length / audio.sampleRate };
    }
    return audio;
  });
}

/**
 * Render ENGLISH with the voice's native English capability (graphemizer ON —
 * allowed by the spec where license/inventory allow; Apache-2.0, English).
 * Cached per (text, rate): the profiles repeat items, and each repeat must
 * replay the buffer, not re-run inference (bug-2, 2026-12-20).
 *
 * ONSET GUARD — ENGLISH (owner bug 2026-12-28, report D: "often puts a
 * syllable at the beginning"): the same word-initial voiceless-stop defect the
 * LATIN path guards (2026-12-24, #167) shows through the model's native
 * English path. English has no OUR-plan phoneme plan, so the guard condition
 * is the orthographic one (englishVoicelessOnset — first word starts with a
 * voiceless sound); the trimmer itself and its fail-safes are exactly the
 * Latin ones. Voiced-opening words ("the", "land", "war") are never touched.
 */
export async function renderNeuralEnglish(text: string, rate?: number): Promise<NeuralAudio> {
  return serveOrCompute(cacheKey("en", text, rate), async () => {
    const voice = readyVoice();
    const raw = await voice.speak(text, clampSpeed(rate));
    const audio = toNeuralAudio(raw);
    const guarded = trimSpuriousVoicedOnset(audio.samples, audio.sampleRate, englishVoicelessOnset(text));
    if (guarded.trimmedMs > 0) {
      return { ...audio, samples: guarded.samples, durationSec: guarded.samples.length / audio.sampleRate };
    }
    return audio;
  });
}

/**
 * TEST-ONLY: install a fake voice and mark the renderer ready, so the
 * self-contained test suites (no bun:test, no CDN) can drive the neural
 * chain. Production code never calls this. Pass null to reset.
 */
export function __setNeuralVoiceForTests(voice: KokoroVoice | null): void {
  tts = voice;
  state = voice ? "ready" : "idle";
}

/** TEST-ONLY: clear the render cache between tests (module-level state). */
export function __resetNeuralCacheForTests(): void {
  neuralCache.clear();
  pendingRenders.clear();
}

/** TEST-ONLY: reset the failure counter / load-retry bookkeeping (module-level
 *  state) so suites start clean. */
export function __resetNeuralFailureStateForTests(): void {
  consecutiveRenderFailures = 0;
  failedLoadAttempts = 0;
  lastFailedLoadAt = 0;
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
  // EDGE-SILENCE TRIM (owner 12-28, reports A/B): the model pads every render
  // with ~0.1–0.5 s of leading and trailing silence; between the configured
  // gap that is the "takes forever between words" dead stretch on every item.
  // Both neural paths (Latin + English) trim here — playback, repeats and the
  // .wav export all get the tighter pacing; the pure trimmer is fail-safe
  // (all-silence and over-cap renders are left alone).
  const trimmed = trimNeuralEdgeSilence(samples, sampleRate);
  const out = trimmed.samples;
  return { samples: out, sampleRate, durationSec: out.length / sampleRate };
}

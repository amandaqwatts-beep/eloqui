/**
 * listenExport.ts — Engine department: the Step-4 playlist → downloadable
 * .wav exporter (latin2-placement-audio-scope-2026-12-27.md, "Owner answers").
 *
 * The exported file IS the queue exactly as configured: the screens expand
 * their units through `expandListenQueue` (repeats, English/Latin alternation,
 * language-first order all baked into the flat queue), and this module renders
 * THAT flat queue — each item with the SAME renderer that plays it (the neural
 * voice when it is loaded, the in-house formant synth otherwise), inserts the
 * profile pause as silence between items, resamples everything to the chosen
 * quality, and encodes one 16-bit PCM mono WAV (free — the 12-13 ruling).
 *
 * Quality is CONFIGURABLE (owner: "quality is CONFIGURABLE"): 22.05 kHz mono
 * (the LEAD's default — ≈2.6 MB/min) or 44.1 kHz mono (≈5.3 MB/min), each
 * shown with its file-size estimate before export.
 *
 * English glosses ARE voiced (owner 12-28: "Yes English download"): when the
 * queue holds English items and the neural model is not yet loaded, the export
 * first loads it ON DEMAND (the same lazy load playback uses — ~92 MB,
 * one-time, cached) and reports the phase through `onProgress` so the screens'
 * existing busy state can show it. Latin keeps the current renderer path
 * (neural when loaded, the in-house formant synth otherwise). Only when the
 * load fails or the platform cannot load the model does an English item export
 * as a short placeholder silence, preserving the queue's rhythm.
 *
 * Pure core (resample/silence/assemble/estimate) is Bun-testable; the browser
 * half is `exportListenQueueWav` (download) — a server no-op. The DOWNLOAD is
 * STREAMED (owner 12-28, report C: the tab crashed while exporting — the
 * whole queue's float image was being materialized four times over):
 * renderListenQueueWavBlob encodes each rendered item to its 16-bit chunk
 * immediately and composes the Blob from per-chunk parts, freeing each item's
 * float buffers as it goes. renderListenQueueSamples keeps the assembled
 * float path for the pure/test surface.
 */

import type { AudioLoopItem } from "~/engine/audioPlayer";
import type { LatinMode } from "~/engine/ipaConverter";
import { synthesizeLatin } from "~/engine/speechSynth";
import { downloadWavBlob, encodeWavChunkBytes, encodeWavHeader } from "~/engine/wavEncoder";
import {
  ensureNeuralVoiceLoaded,
  isNeuralVoiceReady,
  renderNeuralEnglish,
  renderNeuralLatin,
} from "~/engine/neuralVoice";
import { hasParsableLatin } from "~/engine/neuralOnset";

// ── Quality options (owner: configurable, with size estimates) ──────

export interface ListenExportQuality {
  /** Stable option id for the UI ("22050" | "44100"). */
  id: string;
  /** Button label. */
  label: string;
  /** Mono 16-bit PCM sample rate of the exported file. */
  sampleRate: number;
}

/** The two qualities the scope names. 22.05 kHz is the LEAD's default. */
export const LISTEN_EXPORT_QUALITIES: ListenExportQuality[] = [
  { id: "22050", label: "22.05 kHz", sampleRate: 22_050 },
  { id: "44100", label: "44.1 kHz", sampleRate: 44_100 },
];

export interface ListenExportCadence {
  /** The profile pause between items, ms (Listen's pause; Sleep's pauseMs). */
  pauseMs: number;
  /** Voice rate (same value the playback core runs with). */
  rate?: number;
  /** Latin pronunciation mode (default "ecclesiastical" — Listen's default). */
  pronMode?: LatinMode;
}

/**
 * Export progress, surfaced through the screens' existing busy state:
 * - "loading-voice" — the English neural model is loading on demand (first
 *   export downloads ~92 MB; cached after).
 * - "rendering" — per-item render progress across the whole flat queue.
 */
export type ListenExportProgress =
  | { phase: "loading-voice" }
  | { phase: "rendering"; done: number; total: number };

export interface ListenWavOptions extends ListenExportCadence {
  /** Target file sample rate — one of LISTEN_EXPORT_QUALITIES' rates. */
  sampleRate: number;
  /**
   * Silence standing in for an item with no render available (English when
   * the on-demand neural load FAILED). Keeps the queue's rhythm. Default 700 ms.
   */
  unrenderableSilenceMs?: number;
  /** Optional progress reporter for the screens' busy state. */
  onProgress?: (progress: ListenExportProgress) => void;
}

// ── Pure DSP helpers ────────────────────────────────────────────────

/**
 * Linear-interpolation resampler (mono). The renderers emit 44.1 kHz (in-house
 * synth) or 24 kHz (Kokoro); the file is one consistent rate. Linear
 * interpolation is adequate for speech at these modest ratios and keeps the
 * exporter dependency-free; document: downsampling has no anti-alias filter.
 */
export function resampleLinear(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || samples.length === 0) return samples;
  const outLen = Math.max(1, Math.round((samples.length * toRate) / fromRate));
  const out = new Float32Array(outLen);
  const step = fromRate / toRate;
  for (let i = 0; i < outLen; i++) {
    const pos = i * step;
    const i0 = Math.min(Math.floor(pos), samples.length - 1);
    const i1 = Math.min(i0 + 1, samples.length - 1);
    const frac = pos - i0;
    out[i] = samples[i0] * (1 - frac) + samples[i1] * frac;
  }
  return out;
}

/** `ms` of digital silence at `sampleRate`. */
export function silenceSamples(ms: number, sampleRate: number): Float32Array {
  return new Float32Array(Math.max(0, Math.round((ms / 1000) * sampleRate)));
}

/**
 * Concatenate rendered item buffers with the profile pause BETWEEN items —
 * pause before each item except the first, exactly how playback paces the
 * queue (the first item starts immediately; the pause precedes every later
 * one). Pure.
 */
export function assembleWavSamples(parts: Float32Array[], pauseSamples: number): Float32Array {
  if (parts.length === 0) return new Float32Array(0);
  const total =
    parts.reduce((sum, p) => sum + p.length, 0) + Math.max(0, parts.length - 1) * pauseSamples;
  const out = new Float32Array(total);
  const pause = pauseSamples > 0 ? new Float32Array(pauseSamples) : null;
  let off = 0;
  for (let i = 0; i < parts.length; i++) {
    if (i > 0 && pause) {
      out.set(pause, off);
      off += pauseSamples;
    }
    out.set(parts[i], off);
    off += parts[i].length;
  }
  return out;
}

// ── Size estimate (shown per quality option BEFORE export) ──────────

/** English placeholder/estimate length, seconds (≈ one spoken gloss). */
export const ENGLISH_EXPORT_ESTIMATE_SEC = 0.7;
/** Unique full-synth renders the estimate will pay for; beyond the cap it
 *  extrapolates from the measured average (huge "all unlocked" queues must
 *  not freeze the UI just to show a size estimate). */
const ESTIMATE_UNIQUE_RENDER_CAP = 250;
const ESTIMATE_DEFAULT_ITEM_SEC = 0.75;

const latinDurationCache = new Map<string, number>();

function clampRate(rate?: number): number {
  return typeof rate === "number" && rate > 0 ? Math.min(2.2, Math.max(0.55, rate)) : 1;
}

function latinItemSec(text: string, mode: LatinMode, rate: number, budget: { renders: number; sum: number; count: number }): number {
  const key = `${mode}|${rate}|${text}`;
  const cached = latinDurationCache.get(key);
  if (cached !== undefined) return cached;
  let value: number;
  if (budget.renders < ESTIMATE_UNIQUE_RENDER_CAP) {
    try {
      value = synthesizeLatin(text, mode, { rate }).durationSec;
    } catch {
      value = ESTIMATE_DEFAULT_ITEM_SEC;
    }
    budget.renders++;
    budget.sum += value;
    budget.count++;
  } else {
    value = budget.count > 0 ? budget.sum / budget.count : ESTIMATE_DEFAULT_ITEM_SEC;
  }
  latinDurationCache.set(key, value);
  return value;
}

/**
 * Estimated file duration for the queue as configured: each item's estimated
 * render length plus the profile pause before every item except the first
 * (playback's exact pacing). Latin items are measured with the real in-house
 * renderer (cached per text+mode+rate); English items use a constant gloss
 * estimate. Pure apart from that cached synth work — Bun-testable.
 */
export function estimateListenWavDurationSec(items: AudioLoopItem[], cadence: ListenExportCadence): number {
  const rate = clampRate(cadence.rate);
  const mode = cadence.pronMode ?? "ecclesiastical";
  const budget = { renders: 0, sum: 0, count: 0 };
  let sec = 0;
  for (const item of items) {
    sec +=
      item.language === "english"
        ? ENGLISH_EXPORT_ESTIMATE_SEC / rate
        : latinItemSec(item.text, mode, rate, budget);
  }
  sec += Math.max(0, items.length - 1) * (Math.max(0, cadence.pauseMs) / 1000);
  return sec;
}

/** Bytes of a 16-bit PCM mono WAV holding `durationSec` at `sampleRate`. */
export function wavBytesForDuration(durationSec: number, sampleRate: number): number {
  return 44 + Math.round(durationSec * sampleRate) * 2;
}

/** Human file size for the quality buttons ("≈ 3.4 MB"). */
export function formatWavSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── The renderer (same renderers that play the queue) ───────────────

interface RenderedAudio {
  samples: Float32Array;
  sampleRate: number;
}

/**
 * ONE queue item → Float32 (or null when nothing available can render it).
 * Latin: the neural voice when loaded (the same render playback uses, onset
 * guard included), the in-house synth otherwise — the synth is pure compute
 * and always available, so a Latin item NEVER exports as silence.
 * English: the neural English voice (native capability) — reached only after
 * the on-demand load has had its chance (see renderListenQueueSamples), so
 * null here means the load failed or the platform cannot load the model.
 */
async function renderItemSamples(
  item: AudioLoopItem,
  cadence: ListenExportCadence,
): Promise<RenderedAudio | null> {
  const rate = clampRate(cadence.rate);
  const mode = cadence.pronMode ?? "ecclesiastical";
  if (item.language === "latin") {
    // NOT-PARSABLE LATIN (owner 12-28, report A): text the planner parses
    // nowhere takes the ENGLISH voice stage when it is loaded — the same
    // dispatch playback makes. Checked FIRST: even a commas-only string would
    // otherwise "render" through the Latin path as model silence.
    if (!hasParsableLatin(item.text, mode)) {
      if (isNeuralVoiceReady()) {
        try {
          const audio = await renderNeuralEnglish(item.text, rate);
          if (audio.samples.length > 0) return { samples: audio.samples, sampleRate: audio.sampleRate };
        } catch {
          /* placeholder silence */
        }
      }
      return null;
    }
    if (isNeuralVoiceReady()) {
      try {
        const audio = await renderNeuralLatin(item.text, mode, rate);
        if (audio.samples.length > 0) return { samples: audio.samples, sampleRate: audio.sampleRate };
      } catch {
        /* silent fallback: the in-house synth still renders the item */
      }
    }
    try {
      const result = synthesizeLatin(item.text, mode, { rate });
      if (result.samples.length > 0) return { samples: result.samples, sampleRate: result.sampleRate };
    } catch {
      /* nothing renderable → placeholder */
    }
    return null;
  }
  if (isNeuralVoiceReady()) {
    try {
      const audio = await renderNeuralEnglish(item.text, rate);
      if (audio.samples.length > 0) return { samples: audio.samples, sampleRate: audio.sampleRate };
    } catch {
      /* placeholder silence */
    }
  }
  return null;
}

export interface ListenWavRenderResult {
  /** The assembled, resampled queue — encodeWavBlob-ready. */
  samples: Float32Array;
  /** The file's sample rate (the chosen quality). */
  sampleRate: number;
  durationSec: number;
  renderedItems: number;
  placeholderItems: number;
}

/**
 * Render the WHOLE flat queue (expandListenQueue output — repeats,
 * alternation, language order included) into one Float32Array at the chosen
 * quality: per item render → resample → pause silence between items. Yields
 * to the event loop between items so a long export never freezes the UI.
 *
 * Owner 12-28 ("Yes English download"): a queue holding English items first
 * loads the neural English voice on demand (the same lazy load playback uses,
 * one-time ~92 MB) — `onProgress` reports the "loading-voice" phase while it
 * runs; then "rendering" progress per item. If the load fails, English items
 * fall back to the placeholder silence (rhythm preserved) and Latin is
 * unaffected — the in-house synth always renders Latin.
 */
export async function renderListenQueueSamples(
  items: AudioLoopItem[],
  opts: ListenWavOptions,
): Promise<ListenWavRenderResult> {
  const pauseSamples = silenceSamples(Math.max(0, opts.pauseMs), opts.sampleRate).length;
  const placeholder = silenceSamples(opts.unrenderableSilenceMs ?? 700, opts.sampleRate);
  // Owner 12-28: the export voices English glosses — load the model on demand
  // BEFORE rendering so the neural English voice is ready for every English
  // item. No English in the queue, voice already ready, or the platform
  // cannot load (server/tests) → straight to rendering.
  if (items.some((item) => item.language === "english") && !isNeuralVoiceReady()) {
    opts.onProgress?.({ phase: "loading-voice" });
    await ensureNeuralVoiceLoaded();
  }
  const parts: Float32Array[] = [];
  let renderedItems = 0;
  let placeholderItems = 0;
  let done = 0;
  for (const item of items) {
    const audio = await renderItemSamples(item, opts);
    if (audio) {
      parts.push(resampleLinear(audio.samples, audio.sampleRate, opts.sampleRate));
      renderedItems++;
    } else {
      parts.push(placeholder);
      placeholderItems++;
    }
    done++;
    opts.onProgress?.({ phase: "rendering", done, total: items.length });
    // Keep the page responsive across long queues (0 ms macrotask yield).
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  const samples = assembleWavSamples(parts, pauseSamples);
  return {
    samples,
    sampleRate: opts.sampleRate,
    durationSec: samples.length / opts.sampleRate,
    renderedItems,
    placeholderItems,
  };
}

// ── Browser half: render + download ─────────────────────────────────

let EXPORT_GEN = 0;

export interface ListenWavExportResult {
  sampleRate: number;
  durationSec: number;
  renderedItems: number;
  placeholderItems: number;
}

/**
 * STREAMED export (owner bug 2026-12-28, report C — the tab crashed while
 * exporting). Renders the queue item by item and encodes each rendered item
 * to its 16-bit WAV chunk IMMEDIATELY, composing the file's Blob from
 * per-chunk parts — the whole queue's float image is never held at once
 * (the old path materialized it four times over: parts, assembly, encode,
 * Blob). Each part's float references are dropped right after its chunk is
 * taken, so peak memory is one item's render + resample + its own chunk.
 *
 * Same queue semantics as renderListenQueueSamples: the same renderers, the
 * profile pause as silence before every item except the first, everything at
 * the chosen quality; the loading-voice phase for English-bearing queues is
 * identical. The header is written once the total is known (sum of chunks +
 * pauses). Pure enough for Bun (Blob exists there) — the test suite asserts
 * the streamed file is byte-identical to the assembled-samples encode.
 */
export async function renderListenQueueWavBlob(
  items: AudioLoopItem[],
  opts: ListenWavOptions,
): Promise<{ blob: Blob; summary: ListenWavExportResult }> {
  const sampleRate = opts.sampleRate;
  const pauseSamples = silenceSamples(Math.max(0, opts.pauseMs), sampleRate).length;
  const placeholder = silenceSamples(opts.unrenderableSilenceMs ?? 700, sampleRate);
  if (items.some((item) => item.language === "english") && !isNeuralVoiceReady()) {
    opts.onProgress?.({ phase: "loading-voice" });
    await ensureNeuralVoiceLoaded();
  }
  // One silence chunk is encoded once and reused for every gap.
  const pauseChunk = encodeWavChunkBytes(new Float32Array(pauseSamples));
  const pauseBlob = new Blob([pauseChunk.buffer as ArrayBuffer]);
  const placeholderChunk = encodeWavChunkBytes(placeholder);
  const placeholderBlob = new Blob([placeholderChunk.buffer as ArrayBuffer]);

  const parts: Blob[] = [];
  let totalSamples = 0;
  let renderedItems = 0;
  let placeholderItems = 0;
  let done = 0;
  for (const item of items) {
    const audio = await renderItemSamples(item, opts);
    let chunk: Uint8Array;
    if (audio) {
      renderedItems++;
      chunk = encodeWavChunkBytes(resampleLinear(audio.samples, audio.sampleRate, sampleRate));
    } else {
      placeholderItems++;
      chunk = placeholderChunk;
    }
    // The pause precedes every item except the first (playback's pacing).
    if (done > 0 && pauseSamples > 0) {
      parts.push(pauseBlob);
      totalSamples += pauseSamples;
    }
    if (audio) {
      // Each chunk owns its ArrayBuffer exactly — the blob part carries the
      // buffer, not the typed-array view (lib.dom BlobPart typing).
      parts.push(new Blob([chunk.buffer as ArrayBuffer]));
    } else {
      parts.push(placeholderBlob);
    }
    totalSamples += chunk.length / 2;
    // Drop this item's float references promptly (report C: free per-item
    // buffers as the file grows).
    void chunk;
    done++;
    opts.onProgress?.({ phase: "rendering", done, total: items.length });
    // Keep the page responsive across long queues (0 ms macrotask yield).
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  const header = encodeWavHeader(totalSamples, sampleRate);
  const headerBuf = header.buffer.slice(header.byteOffset, header.byteOffset + header.byteLength) as ArrayBuffer;
  const blob = new Blob([headerBuf, ...parts], { type: "audio/wav" });
  return {
    blob,
    summary: {
      sampleRate,
      durationSec: totalSamples / sampleRate,
      renderedItems,
      placeholderItems,
    },
  };
}

/**
 * Render the queue and download `<filename>.wav`. Returns the render summary,
 * or null on the server (no document) or when a newer export superseded this
 * one (double-click guard — only the newest click downloads). The file is
 * composed by the STREAMED path (renderListenQueueWavBlob) — the whole
 * queue's samples are never materialized (owner 12-28, report C).
 */
export async function exportListenQueueWav(
  items: AudioLoopItem[],
  opts: ListenWavOptions,
  filename = "eloqui-listen.wav",
): Promise<ListenWavExportResult | null> {
  if (typeof document === "undefined") return null;
  const gen = ++EXPORT_GEN;
  const { blob, summary } = await renderListenQueueWavBlob(items, opts);
  if (gen !== EXPORT_GEN) return null; // superseded — the newer click owns the download
  downloadWavBlob(blob, filename);
  return summary;
}

/** TEST-ONLY: invalidate any in-flight export (module-level state). */
export function __cancelListenExportsForTests(): void {
  EXPORT_GEN++;
}

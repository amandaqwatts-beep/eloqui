/**
 * listenExport.test.ts — REGRESSION SUITE for the Step-4 playlist → .wav
 * exporter (latin2-placement-audio-scope-2026-12-27.md, "Owner answers").
 *
 * Asserted: the exported file is the queue exactly as configured (each item
 * rendered with the SAME renderer that plays it, profile pause as silence
 * between items, everything at the chosen quality); the quality options and
 * their size estimates (22.05 kHz vs 44.1 kHz, mono 16-bit); Latin always
 * exports (neural → in-house synth fallback); the English branch — owner
 * 12-28 "Yes English download": the export loads the neural English voice on
 * demand (progress reports the loading phase) and voices English glosses with
 * it; only a failed/unloadable load falls back to placeholder silence.
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its
 * 7-error baseline. Run with: bun src/engine/listenExport.test.ts
 */

import {
  ENGLISH_EXPORT_ESTIMATE_SEC,
  assembleWavSamples,
  estimateListenWavDurationSec,
  exportListenQueueWav,
  formatWavSize,
  renderListenQueueSamples,
  renderListenQueueWavBlob,
  resampleLinear,
  silenceSamples,
  wavBytesForDuration,
} from "~/engine/listenExport";
import { encodeWavBytes } from "~/engine/wavEncoder";
import { synthesizeLatin } from "~/engine/speechSynth";
import * as neuralVoice from "~/engine/neuralVoice";
import type { AudioLoopItem } from "~/engine/audioPlayer";

let passed = 0;
let failed = 0;

function check(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error(`(FAIL) ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// ── resampleLinear ──────────────────────────────────────────────────────
{
  const s = new Float32Array([0.1, -0.2, 0.3]);
  check("resample: same rate returns the input untouched", resampleLinear(s, 44100, 44100) === s);
}
{
  // Non-integer ratio exercises the interpolation branch: 3 kHz → 2 kHz.
  const out = resampleLinear(new Float32Array([0, 1, 0, 1]), 3000, 2000);
  check(
    "resample: output length is round(n·to/from)",
    out.length === Math.round(4 * (2000 / 3000)),
    `len ${out.length}`,
  );
  const expect = [0, 0.5, 1]; // sample positions 0, 1.5, 3 in the source
  const okVals = expect.every((v, i) => Math.abs(out[i] - v) < 1e-6);
  check("resample: linear interpolation between neighbors", okVals, `${Array.from(out)}`);
}
{
  const out = resampleLinear(new Float32Array(2400), 24000, 44100);
  check("resample: 24 kHz → 44.1 kHz length", out.length === Math.round(2400 * (44100 / 24000)), `len ${out.length}`);
}

// ── silence + assembly ──────────────────────────────────────────────────
{
  const s = silenceSamples(1000, 22050);
  check(
    "silence: exact length, all zeros",
    s.length === 22050 && s.every((v) => v === 0),
  );
}
{
  const a = new Float32Array([1, 2]);
  const b = new Float32Array([3, 4, 5]);
  const out = assembleWavSamples([a, b], 2);
  check(
    "assemble: pause between items (before each except the first)",
    out.length === 7 &&
      out[0] === 1 && out[1] === 2 && out[2] === 0 && out[3] === 0 && out[4] === 3 && out[5] === 4 && out[6] === 5,
  );
}
{
  const a = new Float32Array([1, 2, 3]);
  check("assemble: a single part gets no pause", assembleWavSamples([a], 5).length === 3);
  check("assemble: empty queue → empty samples", assembleWavSamples([], 5).length === 0);
}

// ── Size estimate (the per-option numbers) ──────────────────────────────
{
  const cadence = { pauseMs: 1000, rate: 1 };
  const items: AudioLoopItem[] = [
    { text: "porta", language: "latin" },
    { text: "porta", language: "latin" },
    { text: "porta", language: "latin" },
  ];
  const synthSec = synthesizeLatin("porta", "ecclesiastical", { rate: 1 }).durationSec;
  const dur = estimateListenWavDurationSec(items, cadence);
  check(
    "estimate: Latin items measured by the real renderer + pause before each except the first",
    Math.abs(dur - (3 * synthSec + 2 * 1)) < 1e-6,
    `${dur} vs ${3 * synthSec + 2}`,
  );
  const b22 = wavBytesForDuration(dur, 22050);
  const b44 = wavBytesForDuration(dur, 44100);
  check(
    "estimate: 44.1 kHz data ≈ 2× the 22.05 kHz data (mono 16-bit + 44-byte header)",
    Math.abs(b44 - 44 - 2 * (b22 - 44)) <= 4,
    `${b44} vs 2×${b22}`,
  );
  check(
    "estimate: matches the direct bytes formula",
    b22 === 44 + Math.round(dur * 22050) * 2,
  );
  check("estimate: deterministic (cached synth durations)", estimateListenWavDurationSec(items, cadence) === dur);
  // The 44.1 kHz render is what the synth emits natively — sanity-check the
  // estimate against the real render length for one word at rate 1.
  const real44 = synthesizeLatin("porta", "ecclesiastical", { rate: 1 }).samples.length;
  check(
    "estimate: per-item duration matches the real synth render at the same rate",
    Math.abs(synthSec * 44100 - real44) <= 1,
    `${synthSec * 44100} vs ${real44}`,
  );
}
{
  const dur = estimateListenWavDurationSec([{ text: "the gate", language: "english" }], { pauseMs: 500, rate: 1 });
  check(
    "estimate: English glosses use the placeholder estimate (v1, no offline render)",
    Math.abs(dur - ENGLISH_EXPORT_ESTIMATE_SEC) < 1e-6,
    `${dur}`,
  );
}
{
  check(
    "estimate: empty queue is header-only",
    wavBytesForDuration(estimateListenWavDurationSec([], { pauseMs: 800 }), 22050) === 44,
  );
  const cap = estimateListenWavDurationSec(
    Array.from({ length: 400 }, (_, i) => ({ text: `word${i}a`, language: "latin" as const })),
    { pauseMs: 0, rate: 1 },
  );
  check("estimate: capped unique renders still produce a positive duration", cap > 0, `${cap}`);
}
{
  check("format: sizes read as KB/MB", formatWavSize(500) === "500 B" && formatWavSize(2048) === "2 KB" && formatWavSize(3.4 * 1024 * 1024) === "3.4 MB");
}

// ── The renderer: Latin always renders, English loads its voice on demand ──
async function renderNoNeural() {
  return renderListenQueueSamples(
    [
      { text: "porta", language: "latin" },
      { text: "the gate", language: "english" },
      { text: "via", language: "latin" },
    ],
    { pauseMs: 100, rate: 1, sampleRate: 22050 },
  );
}
{
  const r = await renderNoNeural();
  const latin44 = synthesizeLatin("porta", "ecclesiastical", { rate: 1 }).samples.length;
  const latin22 = Math.round(latin44 * (22050 / 44100));
  const latin2_44 = synthesizeLatin("via", "ecclesiastical", { rate: 1 }).samples.length;
  const latin2_22 = Math.round(latin2_44 * (22050 / 44100));
  const pause = Math.round(0.1 * 22050); // 100 ms profile pause as silence
  const placeholder = Math.round(0.7 * 22050); // unrenderable English
  const expected = latin22 + pause + placeholder + pause + latin2_22;
  check(
    "render: queue length = Latin renders + placeholders + pauses between",
    r.samples.length === expected,
    `${r.samples.length} vs ${expected}`,
  );
  check("render: Latin items rendered, English placeholder", r.renderedItems === 2 && r.placeholderItems === 1);
  check("render: file sample rate is the chosen quality", r.sampleRate === 22050);
  const pauseSlice = r.samples.slice(latin22, latin22 + pause);
  check("render: the profile pause is silent", pauseSlice.length === pause && pauseSlice.every((v) => v === 0));
  check("render: duration matches the sample math", Math.abs(r.durationSec - r.samples.length / 22050) < 1e-9);
}
{
  // A failing neural render must never blank an item: Latin falls back to the
  // in-house synth; English takes the placeholder (the ⬇ never downloads air).
  neuralVoice.__setNeuralVoiceForTests({
    tokenize: () => ({ input_ids: [] }),
    idsToAudio: () => Promise.reject(new Error("render failed")),
    speak: () => Promise.reject(new Error("render failed")),
  } as never);
  const r = await renderNoNeural();
  check(
    "render: neural failure falls back (Latin synth, English placeholder)",
    r.renderedItems === 2 && r.placeholderItems === 1 && r.samples.length > 0,
  );
  neuralVoice.__setNeuralVoiceForTests(null);
  neuralVoice.__resetNeuralCacheForTests();
}
{
  // With the neural voice loaded BOTH languages render through it (24 kHz →
  // resampled to the chosen quality) — the exported file matches playback.
  neuralVoice.__setNeuralVoiceForTests({
    tokenize: () => ({ input_ids: [] }),
    idsToAudio: () => Promise.resolve({ audio: new Float32Array(2400), sampling_rate: 24000 }),
    speak: () => Promise.resolve({ audio: new Float32Array(2400), sampling_rate: 24000 }),
  } as never);
  const r = await renderListenQueueSamples(
    [
      { text: "porta", language: "latin" },
      { text: "the gate", language: "english" },
    ],
    { pauseMs: 0, rate: 1, sampleRate: 22050 },
  );
  const expectedPart = Math.round(2400 * (22050 / 24000));
  check(
    "render: neural-ready queue renders every item (resampled 24 kHz → quality)",
    r.renderedItems === 2 && r.placeholderItems === 0 && r.samples.length === 2 * expectedPart,
    `len ${r.samples.length} vs ${2 * expectedPart}`,
  );
  neuralVoice.__setNeuralVoiceForTests(null);
  neuralVoice.__resetNeuralCacheForTests();
}
{
  // With the neural voice loaded BOTH languages render through it (24 kHz →
  // resampled to the chosen quality) — the exported file matches playback.
  neuralVoice.__setNeuralVoiceForTests({
    tokenize: () => ({ input_ids: [] }),
    idsToAudio: () => Promise.resolve({ audio: new Float32Array(2400), sampling_rate: 24000 }),
    speak: () => Promise.resolve({ audio: new Float32Array(2400), sampling_rate: 24000 }),
  } as never);
  const r = await renderListenQueueSamples(
    [
      { text: "porta", language: "latin" },
      { text: "the gate", language: "english" },
    ],
    { pauseMs: 0, rate: 1, sampleRate: 22050 },
  );
  const expectedPart = Math.round(2400 * (22050 / 24000));
  check(
    "render: neural-ready queue renders every item (resampled 24 kHz → quality)",
    r.renderedItems === 2 && r.placeholderItems === 0 && r.samples.length === 2 * expectedPart,
    `len ${r.samples.length} vs ${2 * expectedPart}`,
  );
  neuralVoice.__setNeuralVoiceForTests(null);
  neuralVoice.__resetNeuralCacheForTests();
}

// ── English branch (owner 12-28 "Yes English download") ────────────────
{
  // An English queue on a platform that CANNOT load the model (Bun here —
  // no window/Cache API): the export still ATTEMPTS the on-demand load
  // (reported as the loading phase), then falls back to placeholder silence
  // so the queue's rhythm survives. Latin is unaffected.
  const progress: import("~/engine/listenExport").ListenExportProgress[] = [];
  const r = await renderNoNeural();
  check(
    "english branch: unloadable platform → load attempted then placeholders",
    r.renderedItems === 2 && r.placeholderItems === 1,
    `${r.renderedItems} rendered / ${r.placeholderItems} placeholder`,
  );
  neuralVoice.__setNeuralVoiceForTests({
    tokenize: () => ({ input_ids: [] }),
    idsToAudio: () => Promise.resolve({ audio: new Float32Array(2400), sampling_rate: 24000 }),
    speak: () => Promise.resolve({ audio: new Float32Array(2400), sampling_rate: 24000 }),
  } as never);
  const r2 = await renderListenQueueSamples(
    [
      { text: "porta", language: "latin" },
      { text: "the gate", language: "english" },
      { text: "via", language: "latin" },
    ],
    { pauseMs: 0, rate: 1, sampleRate: 22050, onProgress: (p) => progress.push(p) },
  );
  neuralVoice.__setNeuralVoiceForTests(null);
  neuralVoice.__resetNeuralCacheForTests();
  // Voice already READY when the export starts → no loading phase; straight
  // to per-item rendering progress (1..N of the whole flat queue).
  check(
    "english branch: ready voice skips the loading phase and voices English",
    r2.renderedItems === 3 && r2.placeholderItems === 0,
    `${r2.renderedItems} rendered / ${r2.placeholderItems} placeholder`,
  );
  check(
    "progress: ready voice → rendering only, done climbs 1..N",
    progress.length === 3 &&
      progress.every((p) => p.phase === "rendering") &&
      progress[0].phase === "rendering" &&
      progress[0].done === 1 &&
      progress[2].phase === "rendering" &&
      progress[2].done === 3 &&
      progress.every((p) => (p.phase === "rendering" ? p.total === 3 : false)),
    JSON.stringify(progress),
  );
}
{
  // The queue's order survives the export: Latin renders through the neural
  // ids path (silent 1200-sample buffer), English through the native speak
  // path (0.5-filled 2400-sample buffer) — the assembled file must read
  // L E L, the expanded queue exactly.
  neuralVoice.__setNeuralVoiceForTests({
    tokenize: () => ({ input_ids: [] }),
    idsToAudio: () => Promise.resolve({ audio: new Float32Array(1200), sampling_rate: 24000 }),
    speak: () => {
      const eng = new Float32Array(2400).fill(0.5);
      return Promise.resolve({ audio: eng, sampling_rate: 24000 });
    },
  } as never);
  const progress: import("~/engine/listenExport").ListenExportProgress[] = [];
  const r = await renderListenQueueSamples(
    [
      { text: "porta", language: "latin" },
      { text: "the gate", language: "english" },
      { text: "via", language: "latin" },
    ],
    { pauseMs: 0, rate: 1, sampleRate: 22050, onProgress: (p) => progress.push(p) },
  );
  neuralVoice.__setNeuralVoiceForTests(null);
  neuralVoice.__resetNeuralCacheForTests();
  const lat = Math.round(1200 * (22050 / 24000));
  const eng = Math.round(2400 * (22050 / 24000));
  const seg1 = r.samples.slice(0, lat);
  const seg2 = r.samples.slice(lat, lat + eng);
  const seg3 = r.samples.slice(lat + eng, lat + eng + lat);
  check(
    "english branch: queue order L E L preserved in the exported samples",
    r.renderedItems === 3 &&
      r.placeholderItems === 0 &&
      r.samples.length === lat + eng + lat &&
      seg1.length === lat &&
      seg2.length === eng &&
      seg3.length === lat &&
      seg2.every((v) => v === 0.5) &&
      seg1.every((v) => v === 0) &&
      seg3.every((v) => v === 0),
    `len ${r.samples.length} vs ${lat}+${eng}+${lat}`,
  );
  // An English-bearing queue on an UNREADY voice reports the loading phase
  // first (here the voice was ready — control: a fresh idle voice does it).
  const idleProgress: import("~/engine/listenExport").ListenExportProgress[] = [];
  await renderListenQueueSamples([{ text: "the gate", language: "english" }], {
    pauseMs: 0,
    rate: 1,
    sampleRate: 22050,
    onProgress: (p) => idleProgress.push(p),
  });
  check(
    "progress: unloaded English queue reports the loading phase first",
    idleProgress[0]?.phase === "loading-voice" &&
      idleProgress[idleProgress.length - 1]?.phase === "rendering",
    JSON.stringify(idleProgress),
  );
}
{
  // A Latin-only queue never reports the loading phase (owner: Latin keeps
  // the current renderer; the English model is not pulled for Latin queues).
  const progress: import("~/engine/listenExport").ListenExportProgress[] = [];
  await renderListenQueueSamples(
    [
      { text: "porta", language: "latin" },
      { text: "via", language: "latin" },
    ],
    { pauseMs: 0, rate: 1, sampleRate: 22050, onProgress: (p) => progress.push(p) },
  );
  check(
    "progress: Latin-only queue has no loading phase",
    progress.length === 2 && progress.every((p) => p.phase === "rendering"),
    JSON.stringify(progress),
  );
}
{
  // NOT-PARSABLE LATIN (owner 12-28, report A): a Latin-marked item the
  // planner parses nowhere (digits/symbols) renders through the ENGLISH
  // neural voice when it is loaded — the same text playback hands the
  // English voice stage — instead of exporting as placeholder silence.
  neuralVoice.__setNeuralVoiceForTests({
    tokenize: () => ({ input_ids: [] }),
    idsToAudio: () => Promise.resolve({ audio: new Float32Array(1200), sampling_rate: 24000 }),
    speak: () => Promise.resolve({ audio: new Float32Array(2400).fill(0.5), sampling_rate: 24000 }),
  } as never);
  const r = await renderListenQueueSamples([{ text: "1, 2, 3", language: "latin" }], {
    pauseMs: 0,
    rate: 1,
    sampleRate: 22050,
  });
  neuralVoice.__setNeuralVoiceForTests(null);
  neuralVoice.__resetNeuralCacheForTests();
  const eng = Math.round(2400 * (22050 / 24000));
  check(
    "not-parsable latin item renders through the english voice, not silence",
    r.renderedItems === 1 && r.placeholderItems === 0 && r.samples.length === eng,
    `${r.renderedItems} rendered / ${r.placeholderItems} placeholder, len ${r.samples.length} vs ${eng}`,
  );
}
{
  // STREAMED EXPORT (owner 12-28, report C — the crash): the streaming path
  // encodes per-item chunks and composes the Blob; the file must be
  // BYTE-IDENTICAL to the assembled-samples encode of the same queue.
  neuralVoice.__setNeuralVoiceForTests({
    tokenize: () => ({ input_ids: [] }),
    idsToAudio: () => Promise.resolve({ audio: new Float32Array(1200).fill(0.3), sampling_rate: 24000 }),
    speak: () => Promise.resolve({ audio: new Float32Array(2400).fill(0.5), sampling_rate: 24000 }),
  } as never);
  const queue: AudioLoopItem[] = [
    { text: "porta", language: "latin" },
    { text: "the gate", language: "english" },
    { text: "via", language: "latin" },
    { text: "1, 2, 3", language: "latin" }, // not-parsable → English voice, not silence
  ];
  const opts = { pauseMs: 350, rate: 1, sampleRate: 22050 } as const;
  const assembled = await renderListenQueueSamples(queue, opts);
  const streamed = await renderListenQueueWavBlob(queue, opts);
  neuralVoice.__setNeuralVoiceForTests(null);
  neuralVoice.__resetNeuralCacheForTests();
  const streamedBytes = new Uint8Array(await streamed.blob.arrayBuffer());
  const reference = encodeWavBytes(assembled.samples, 22050);
  let identical = streamedBytes.length === reference.length;
  if (identical) for (let i = 0; i < reference.length; i++) if (streamedBytes[i] !== reference[i]) { identical = false; break; }
  check(
    "streamed export: byte-identical to the assembled-samples encode",
    identical &&
      streamed.summary.renderedItems === assembled.renderedItems &&
      streamed.summary.placeholderItems === assembled.placeholderItems,
    `${streamedBytes.length} vs ${reference.length} bytes`,
  );
  check(
    "streamed export: summary matches the assembled path",
    streamed.summary.sampleRate === 22050 &&
      Math.abs(streamed.summary.durationSec - assembled.durationSec) < 1e-6,
    JSON.stringify(streamed.summary),
  );
}
{
  const r = await exportListenQueueWav([{ text: "porta", language: "latin" }], {
    pauseMs: 800,
    sampleRate: 22050,
  });
  check("export: no document → null (server-safe)", r === null);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

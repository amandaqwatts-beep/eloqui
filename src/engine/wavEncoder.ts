/**
 * wavEncoder.ts — Engine department: Float32Array → 16-bit PCM WAV.
 *
 * The EXPORT half of the owner's 2026-12-13 audio ruling: because the
 * synthesis is ours, exporting to file works and costs nothing — the same
 * renderer that plays a word/sentence produces the downloadable .wav
 * (same Float32Array → encode → Blob). No server, no key, offline.
 *
 * `encodeWavBytes` is pure (Bun-testable: header fields asserted in
 * wavEncoder.test.ts); `encodeWavBlob`/`downloadWav` are the browser side.
 *
 * STREAMED ENCODING (owner bug 2026-12-28, report C — "crashed while I was
 * exporting"): a long queue used to be materialized FOUR times over — per-item
 * float parts, one assembled Float32Array, one 16-bit copy, and the Blob's own
 * copy — minutes of audio at float precision spiked past the tab's heap. The
 * encoder is now chunk-shaped: `encodeWavHeader(numSamples, rate)` writes the
 * 44-byte RIFF header from a KNOWN total, and `encodeWavChunkBytes(samples)`
 * quantizes ONE chunk at a time, so a caller can feed items as they render and
 * compose the Blob from per-chunk parts without ever holding the whole file's
 * float image. `encodeWavBytes` stays byte-identical over the same helpers.
 */

/**
 * The 44-byte PCM WAV header for `numSamples` mono 16-bit frames at
 * `sampleRate`. Pure — call it once the total is known, then append
 * `encodeWavChunkBytes` payloads.
 */
export function encodeWavHeader(numSamples: number, sampleRate = 44100): Uint8Array {
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  // RIFF header — PCM mono, 16-bit.
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // audio format: PCM
  view.setUint16(22, 1, true); // channels: mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate = rate × blockAlign
  view.setUint16(32, 2, true); // blockAlign = channels × bytes/sample
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  return new Uint8Array(buffer);
}

/**
 * One chunk of samples → its little-endian int16 WAV payload (NO header).
 * Same quantization as `encodeWavBytes` has always used: little-endian int16;
 * standard asymmetric mapping (negative full scale reaches -32768); clamped;
 * NaN/Inf → 0. Pure.
 */
export function encodeWavChunkBytes(samples: Float32Array): Uint8Array {
  const numSamples = samples.length;
  const bytes = new Uint8Array(numSamples * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < numSamples; i++) {
    let s = samples[i];
    if (!Number.isFinite(s)) s = 0;
    s = Math.max(-1, Math.min(1, s));
    view.setInt16(i * 2, Math.round(s <= 0 ? s * 32768 : s * 32767), true);
  }
  return bytes;
}

/** Encode mono Float32 samples (-1..1) as a complete 16-bit PCM WAV file. Pure. */
export function encodeWavBytes(samples: Float32Array, sampleRate = 44100): Uint8Array {
  const header = encodeWavHeader(samples.length, sampleRate);
  const data = encodeWavChunkBytes(samples);
  const out = new Uint8Array(header.length + data.length);
  out.set(header, 0);
  out.set(data, header.length);
  return out;
}

/** Browser: encode to a downloadable Blob (audio/wav). */
export function encodeWavBlob(samples: Float32Array, sampleRate = 44100): Blob {
  const bytes = encodeWavBytes(samples, sampleRate);
  return new Blob([bytes.buffer as ArrayBuffer], { type: "audio/wav" });
}

/**
 * Browser: trigger a download of an ALREADY-ENCODED blob as `<filename>`.
 * The streaming export path composes its Blob from per-chunk parts (memory)
 * and lands it here.
 */
export function downloadWavBlob(blob: Blob, filename: string): void {
  if (typeof document === "undefined") return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Browser: encode + trigger a download of `<filename>.wav`. */
export function downloadWav(samples: Float32Array, filename: string, sampleRate = 44100): void {
  if (typeof document === "undefined") return;
  downloadWavBlob(encodeWavBlob(samples, sampleRate), filename);
}

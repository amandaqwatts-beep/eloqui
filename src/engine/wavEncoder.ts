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
 */

/** Encode mono Float32 samples (-1..1) as a 16-bit PCM WAV file. Pure. */
export function encodeWavBytes(samples: Float32Array, sampleRate = 44100): Uint8Array {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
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
  // Samples: little-endian int16; standard asymmetric mapping (negative full
  // scale reaches -32768); clamped; NaN/Inf → 0.
  for (let i = 0; i < numSamples; i++) {
    let s = samples[i];
    if (!Number.isFinite(s)) s = 0;
    s = Math.max(-1, Math.min(1, s));
    view.setInt16(44 + i * 2, Math.round(s <= 0 ? s * 32768 : s * 32767), true);
  }
  return new Uint8Array(buffer);
}

/** Browser: encode to a downloadable Blob (audio/wav). */
export function encodeWavBlob(samples: Float32Array, sampleRate = 44100): Blob {
  const bytes = encodeWavBytes(samples, sampleRate);
  return new Blob([bytes.buffer as ArrayBuffer], { type: "audio/wav" });
}

/** Browser: encode + trigger a download of `<filename>.wav`. */
export function downloadWav(samples: Float32Array, filename: string, sampleRate = 44100): void {
  if (typeof document === "undefined") return;
  const blob = encodeWavBlob(samples, sampleRate);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

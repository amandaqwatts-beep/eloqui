/**
 * wavEncoder.test.ts — WAV header/data tests for the free .wav export
 * (owner ruling 2026-12-13: the same Float32Array that plays also exports,
 * offline, no key). Header fields asserted per standard PCM WAV layout.
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its 7-error
 * baseline. Run with: bun src/engine/wavEncoder.test.ts
 */
import { encodeWavBytes } from "~/engine/wavEncoder";

let pass = 0;
let fail = 0;
function ok(cond: boolean, label: string): void {
  if (cond) { pass++; console.log(`(pass) ${label}`); }
  else { fail++; console.log(`(FAIL) ${label}`); }
}

/** Little-endian readers over the encoded bytes. */
function u16(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}
function u32(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] * 0x1000000);
}
function i16(bytes: Uint8Array, offset: number): number {
  const v = u16(bytes, offset);
  return v >= 0x8000 ? v - 0x10000 : v;
}
function ascii(bytes: Uint8Array, offset: number, len: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + len));
}

{
  const samples = new Float32Array([0, 0.5, -0.5, 1]);
  const bytes = encodeWavBytes(samples, 44100);
  ok(
    bytes.length === 44 + samples.length * 2 &&
      ascii(bytes, 0, 4) === "RIFF" &&
      u32(bytes, 4) === 36 + samples.length * 2 &&
      ascii(bytes, 8, 4) === "WAVE" &&
      ascii(bytes, 12, 4) === "fmt " &&
      u32(bytes, 16) === 16 &&
      u16(bytes, 20) === 1 &&
      u16(bytes, 22) === 1 &&
      u32(bytes, 24) === 44100 &&
      u32(bytes, 28) === 88200 &&
      u16(bytes, 32) === 2 &&
      u16(bytes, 34) === 16 &&
      ascii(bytes, 36, 4) === "data" &&
      u32(bytes, 40) === samples.length * 2,
    "header: RIFF/WAVE, PCM mono 16-bit, 44.1 kHz, correct byte rate/block align/data size",
  );
}
{
  const samples = new Float32Array([0, 0.5, -0.5, 1]);
  const bytes = encodeWavBytes(samples, 44100);
  ok(
    i16(bytes, 44) === 0 &&
      i16(bytes, 46) === Math.round(0.5 * 32767) &&
      i16(bytes, 48) === -Math.round(0.5 * 32768) &&
      i16(bytes, 50) === 32767,
    "data: little-endian int16 quantization (asymmetric full scale)",
  );
}
{
  const samples = new Float32Array([2, -2, Number.NaN]);
  const bytes = encodeWavBytes(samples, 22050);
  ok(
    i16(bytes, 44) === 32767 && i16(bytes, 46) === -32768 && i16(bytes, 48) === 0 && u32(bytes, 24) === 22050,
    "edge: clamps out-of-range, zeroes non-finite, honors custom sample rate",
  );
}
{
  const bytes = encodeWavBytes(new Float32Array(0), 44100);
  ok(bytes.length === 44 && u32(bytes, 40) === 0, "edge: empty input → header-only file");
}
{
  const samples = new Float32Array([0.1, -0.2, 0.3]);
  const a = encodeWavBytes(samples, 44100);
  const b = encodeWavBytes(samples, 44100);
  let same = a.length === b.length;
  if (same) for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) same = false;
  ok(same, "determinism: identical input → identical bytes");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);

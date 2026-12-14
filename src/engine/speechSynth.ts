/**
 * speechSynth.ts — Engine department: the IN-HOUSE Latin speech synthesizer
 * (owner ruling 2026-12-13: word → IPA(accent) → speech synthesized OURSELVES;
 * no borrowed voice, no server TTS, no paid API — audio-synthesis-spec-2026-12-14.md).
 *
 * Pure TypeScript: ALL audio is sample-level arithmetic on a Float32Array.
 * No Web Audio objects live here (the browser wrapper is speech.ts), so
 * `bun test` can assert determinism, durations, and phoneme boundaries.
 *
 * Pipeline (captured, not hand-tuned):
 *   1. Segment the text into words + punctuation pauses.
 *   2. Each word → planLatinWord (ipaConverter.ts): phonemes, syllables,
 *      vowel length (macrons), and stress (Henle Grammar §§9–13 accent law
 *      derived from the captured length data). The synth NEVER re-derives
 *      syllable structure or stress.
 *   3. Lay out a timeline: each phoneme gets a duration (long vowels longer,
 *      stressed nuclei slightly stretched), pauses between words/sentences.
 *   4. Render: vowels/diphthongs = harmonic voice source shaped by formant
 *      targets (standard classical-Latin vowel values); consonants = stop
 *      bursts, fricative noise, nasal murmur, liquid/glide voicing as
 *      appropriate. Stress = intensity rise + slight pitch rise + slight
 *      duration stretch on the stressed nucleus (accent timing, v1).
 *
 * Determinism: the only stochastic element is white noise for fricatives and
 * bursts, drawn from a fixed-seed LCG per phoneme — identical input always
 * yields a byte-identical Float32Array (asserted in speechSynth.test.ts).
 *
 * Start simple and honest: recognizably correct vowels, correct lengths,
 * correct stress. Warmness/realism iterates AFTER the owner hears v1.
 */

import type { LatinMode } from "~/engine/ipaConverter";
import { planLatinWord } from "~/engine/ipaConverter";

export const SYNTH_SAMPLE_RATE = 44100;

// ── Voice + timing constants (v1 defaults; realism iterates later) ──
const F0_BASE = 112; // Hz — average recitation pitch
const F0_DECLINE = 0.06; // gentle sentence-final declination
const VIBRATO_RATE = 5.5; // Hz
const VIBRATO_DEPTH = 0.004;

const VOWEL_SHORT_MS = 115;
const VOWEL_LONG_MS = 185;
const STRESS_DUR_SCALE = 1.12;
const STRESS_AMP_SCALE = 1.35;
const STRESS_PITCH_SCALE = 1.12;

const PAUSE_SPACE_MS = 90;
const PAUSE_COMMA_MS = 200;
const PAUSE_SENTENCE_MS = 350;

const ENVELOPE_MS = 6; // raised-cosine attack/release per segment (click guard)
const MAX_HARMONICS = 52; // covers f0 ≥ 100 Hz up to ~5.2 kHz
const PEAK_TARGET = 0.88; // final deterministic peak normalization

function msToSamples(ms: number): number {
  return Math.max(1, Math.round((ms * SYNTH_SAMPLE_RATE) / 1000));
}

// ── Vowel formant targets (F1/F2/F3 Hz, standard male values) ─────
type VowelKey = "a" | "ɛ" | "e" | "i" | "ɔ" | "o" | "u" | "ɪ" | "ʊ";

const VOWEL_FORMANTS: Record<VowelKey, [number, number, number]> = {
  a: [730, 1090, 2440],
  ɛ: [660, 1720, 2410],
  e: [420, 2100, 2600], // long eː — tenser/closer than short ɛ
  i: [300, 2280, 3000],
  ɔ: [570, 840, 2410],
  o: [420, 780, 2500], // long oː — tenser than short ɔ
  u: [320, 800, 2300],
  ɪ: [400, 1920, 2560], // diphthong offglide
  ʊ: [380, 760, 2300], // au offglide
};
const FORMANT_AMPS = [1.0, 0.5, 0.22];
const FORMANT_BWS = [90, 110, 170];

/** Nucleus token IPA → static target, or from→to glide (diphthong). */
interface NucleusSpec {
  from: VowelKey;
  to?: VowelKey;
  /** Fraction of the segment where the glide begins (diphthongs only). */
  glideAt?: number;
}
const NUCLEUS_SPECS: Record<string, NucleusSpec> = {
  a: { from: "a" },
  "aː": { from: "a" },
  ɛ: { from: "ɛ" },
  "eː": { from: "e" },
  i: { from: "i" },
  "iː": { from: "i" },
  ɔ: { from: "ɔ" },
  "oː": { from: "o" },
  u: { from: "u" },
  "uː": { from: "u" },
  "aɪ̯": { from: "a", to: "ɪ", glideAt: 0.5 },
  "ɔɪ̯": { from: "ɔ", to: "ɪ", glideAt: 0.45 },
  "au̯": { from: "a", to: "ʊ", glideAt: 0.5 },
  "ɛi̯": { from: "ɛ", to: "ɪ", glideAt: 0.5 },
};

// ── Consonant recipes ─────────────────────────────────────────────
type ConsFamily =
  | "stop" // closure silence (+ voiced murmur) then a burst
  | "aspirate" // stop burst then a longer aspiration noise
  | "labiovelar" // k burst then a short rounding glide (kʷ/kw)
  | "affricate" // stop burst then a fricative tail
  | "fric" // unvoiced fricative noise
  | "voiced-fric" // voiced murmur + fricative noise
  | "nasal" // voiced murmur with nasal formants
  | "liquid" // voiced with formants (r adds a trill tremolo)
  | "glide" // voiced, vowel-like formants, short
  | "cluster"; // split into sub-parts (classical "gn")

interface ConsSpec {
  family: ConsFamily;
  voiced?: boolean;
  /** Burst noise tint: moving-average tap count (0 = highpass emphasis). */
  burstTaps?: number;
  /** Fricative tail recipe (affricates). */
  fricTaps?: number;
  fricHighpass?: boolean;
  /** Static fricative recipe (fric/voiced-fric). */
  noiseTaps?: number;
  noiseHighpass?: boolean;
  noiseAmp?: number;
  /** Voiced resonant families: F1/F2/F3 targets. */
  forms?: [number, number, number];
  tremolo?: number; // trill rate for r
}

const CONS_SPECS: Record<string, ConsSpec> = {
  p: { family: "stop", burstTaps: 8 },
  t: { family: "stop", burstTaps: 0 },
  k: { family: "stop", burstTaps: 3 },
  b: { family: "stop", voiced: true, burstTaps: 8 },
  d: { family: "stop", voiced: true, burstTaps: 0 },
  g: { family: "stop", voiced: true, burstTaps: 3 },
  "kʰ": { family: "aspirate", burstTaps: 3 },
  "pʰ": { family: "aspirate", burstTaps: 8 },
  "tʰ": { family: "aspirate", burstTaps: 0 },
  "kʷ": { family: "labiovelar", burstTaps: 3 },
  kw: { family: "labiovelar", burstTaps: 3 },
  "tʃ": { family: "affricate", fricTaps: 0, fricHighpass: false },
  "dʒ": { family: "affricate", voiced: true, fricTaps: 0, fricHighpass: false },
  ts: { family: "affricate", fricTaps: 0, fricHighpass: true },
  ʃ: { family: "fric", noiseTaps: 0, noiseAmp: 0.45 },
  s: { family: "fric", noiseHighpass: true, noiseAmp: 0.45 },
  f: { family: "fric", noiseTaps: 2, noiseAmp: 0.22 },
  h: { family: "fric", noiseTaps: 1, noiseAmp: 0.26 },
  v: { family: "voiced-fric", noiseTaps: 2, noiseAmp: 0.14 },
  z: { family: "voiced-fric", noiseHighpass: true, noiseAmp: 0.18 },
  m: { family: "nasal", voiced: true, forms: [280, 1100, 2200] },
  n: { family: "nasal", voiced: true, forms: [280, 1700, 2600] },
  ɲ: { family: "nasal", voiced: true, forms: [300, 2100, 3000] },
  l: { family: "liquid", voiced: true, forms: [350, 1250, 2600] },
  r: { family: "liquid", voiced: true, forms: [450, 1350, 2500], tremolo: 28 },
  j: { family: "glide", voiced: true, forms: [260, 2300, 3000] },
  w: { family: "glide", voiced: true, forms: [300, 700, 2200] },
  gn: { family: "cluster" }, // classical gn = [gn] cluster
};

const NASAL_AMP = 0.55;
const LIQUID_AMP = 0.65;
const GLIDE_AMP = 0.6;
const MURMUR_AMP = 0.12; // voiced-stop closure voice bar
const VOICED_FRIC_MURMUR_AMP = 0.3;
const BURST_AMP = 0.85;
const ASPIRATION_AMP = 0.3;

function consDurationMs(ipa: string): number {
  const spec = CONS_SPECS[ipa];
  if (!spec) return 50; // unknown consonant: short neutral gap
  switch (spec.family) {
    case "stop":
      return spec.voiced ? 40 : 57; // closure + burst
    case "aspirate":
      return 92; // closure + burst + aspiration
    case "labiovelar":
      return 85; // closure + burst + rounding glide
    case "affricate":
      return 110; // closure + burst + fricative tail
    case "fric":
    case "voiced-fric":
      return 70;
    case "nasal":
      return 65;
    case "liquid":
      return 60;
    case "glide":
      return 55;
    case "cluster":
      return 90; // g (40) + n (50)
  }
}

// ── Text segmentation ─────────────────────────────────────────────
type Piece = { kind: "word"; text: string } | { kind: "pause"; ms: number };

function isLatinLetter(ch: string): boolean {
  return /[a-zA-Z]/.test(ch) || "āēīōūȳĀĒĪŌŪȲ".includes(ch);
}

/** Words + punctuation pauses; non-letter, non-punctuation chars are dropped. */
function segmentText(text: string): Piece[] {
  const pieces: Piece[] = [];
  let word = "";
  let pendingSpace = false;
  const flush = () => {
    if (word.length > 0) {
      pieces.push({ kind: "word", text: word });
      word = "";
    }
  };
  for (const ch of text) {
    if (isLatinLetter(ch)) {
      if (pendingSpace && word.length === 0 && pieces.length > 0) {
        pieces.push({ kind: "pause", ms: PAUSE_SPACE_MS });
      }
      pendingSpace = false;
      word += ch;
    } else if (/\s/.test(ch)) {
      flush();
      pendingSpace = true;
    } else if (",;:".includes(ch)) {
      flush();
      pieces.push({ kind: "pause", ms: PAUSE_COMMA_MS });
      pendingSpace = false;
    } else if (".!?".includes(ch)) {
      flush();
      pieces.push({ kind: "pause", ms: PAUSE_SENTENCE_MS });
      pendingSpace = false;
    }
    // every other character (quotes, dashes, digits, …) is dropped
  }
  flush();
  return pieces;
}

// ── Timeline layout (pass 1) ──────────────────────────────────────
interface Seg {
  phoneme: string; // token IPA; "" for pauses
  kind: "vowel" | "cons" | "pause";
  start: number; // sample index
  end: number;
  syllableIndex: number; // word-local
  stressed: boolean;
  long: boolean;
}

interface Layout {
  segs: Seg[];
  totalSamples: number;
}

function layout(text: string, mode: LatinMode, durScale: number): Layout {
  const segs: Seg[] = [];
  let cursor = 0;
  for (const piece of segmentText(text)) {
    if (piece.kind === "pause") {
      const dur = msToSamples(piece.ms * durScale);
      segs.push({ phoneme: "", kind: "pause", start: cursor, end: cursor + dur, syllableIndex: 0, stressed: false, long: false });
      cursor += dur;
      continue;
    }
    const plan = planLatinWord(piece.text, mode);
    if (!plan) continue; // unparsable word (no vowels, etc.) → silence
    for (let si = 0; si < plan.syllables.length; si++) {
      const syll = plan.syllables[si];
      for (let pi = 0; pi < syll.phonemes.length; pi++) {
        const ipa = syll.phonemes[pi];
        const isNucleus = pi === syll.nucleusIndex;
        const kind: "vowel" | "cons" = isNucleus ? "vowel" : "cons";
        let ms = kind === "vowel" ? (syll.nucleusLong ? VOWEL_LONG_MS : VOWEL_SHORT_MS) : consDurationMs(ipa);
        if (isNucleus && syll.stressed) ms *= STRESS_DUR_SCALE;
        const dur = msToSamples(ms * durScale);
        segs.push({
          phoneme: ipa,
          kind,
          start: cursor,
          end: cursor + dur,
          syllableIndex: si,
          stressed: isNucleus && syll.stressed,
          long: kind === "vowel" ? syll.nucleusLong : false,
        });
        cursor += dur;
      }
    }
  }
  return { segs, totalSamples: cursor };
}

// ── Deterministic noise (LCG — Math.random is banned here) ───────
function noiseSource(seed: number): () => number {
  let s = seed >>> 0 || 0x9e3779b9;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
}

function segSeed(seg: Seg, index: number): number {
  let h = 2166136261;
  for (const c of seg.phoneme) h = ((h ^ c.charCodeAt(0)) * 16777619) >>> 0;
  return (h ^ (index * 7919)) >>> 0;
}

// ── Pitch contour ────────────────────────────────────────────────
function makeF0Fn(seg: Seg, totalSamples: number): (tSec: number) => number {
  const totalSec = totalSamples / SYNTH_SAMPLE_RATE;
  return (tSec: number) => {
    const decline = totalSec > 0 ? 1 - F0_DECLINE * (tSec / totalSec) : 1;
    const vibrato = 1 + VIBRATO_DEPTH * Math.sin(2 * Math.PI * VIBRATO_RATE * tSec);
    const stress = seg.kind === "vowel" && seg.stressed ? STRESS_PITCH_SCALE : 1;
    return F0_BASE * decline * vibrato * stress;
  };
}

// ── Renderers (pass 2) ───────────────────────────────────────────
interface FormantTriple {
  f1: number;
  f2: number;
  f3: number;
}

/** Harmonic voice source shaped by time-varying formant targets. */
function renderVoiced(
  out: Float32Array,
  start: number,
  end: number,
  formsAt: (u: number) => FormantTriple,
  f0Fn: (tSec: number) => number,
  amp: number,
  tremoloHz?: number,
): void {
  const dur = end - start;
  if (dur <= 0) return;
  const ramp = Math.min(msToSamples(ENVELOPE_MS), dur >> 2);
  const phases = new Float64Array(MAX_HARMONICS);
  let amps: Float64Array = new Float64Array(MAX_HARMONICS);
  let nh = MAX_HARMONICS;
  let blockEnd = -1;
  for (let n = start; n < end; n++) {
    if (n >= blockEnd) {
      // Per-16-sample block: refresh formant gains (targets move slowly).
      const u = dur > 0 ? (n - start) / dur : 0;
      const { f1, f2, f3 } = formsAt(u);
      const f0 = f0Fn(n / SYNTH_SAMPLE_RATE);
      nh = Math.min(MAX_HARMONICS, Math.max(2, Math.floor(5200 / f0)));
      amps.fill(0);
      for (let k = 1; k <= nh; k++) {
        const freq = k * f0;
        const g =
          FORMANT_AMPS[0] / (1 + ((freq - f1) / FORMANT_BWS[0]) ** 2) +
          FORMANT_AMPS[1] / (1 + ((freq - f2) / FORMANT_BWS[1]) ** 2) +
          FORMANT_AMPS[2] / (1 + ((freq - f3) / FORMANT_BWS[2]) ** 2);
        amps[k] = g / Math.pow(k, 0.85); // glottal-ish spectral rolloff
      }
      blockEnd = Math.min(end, n + 16);
    }
    const tSec = (n - start) / SYNTH_SAMPLE_RATE;
    const f0 = f0Fn(n / SYNTH_SAMPLE_RATE);
    let s = 0;
    for (let k = 1; k <= nh; k++) {
      phases[k] += (2 * Math.PI * k * f0) / SYNTH_SAMPLE_RATE;
      s += amps[k] * Math.sin(phases[k]);
    }
    // Raised-cosine attack/release click guard.
    let env = 1;
    if (n - start < ramp) env = 0.5 - 0.5 * Math.cos(Math.PI * ((n - start) / ramp));
    else if (end - n <= ramp) env = 0.5 - 0.5 * Math.cos(Math.PI * ((end - n) / ramp));
    if (tremoloHz !== undefined) env *= 1 + 0.4 * Math.sin(2 * Math.PI * tremoloHz * tSec);
    out[n] += amp * env * s;
  }
}

interface NoiseOpts {
  amp: number;
  /** Moving-average tap count (0/absent = flat, highpass overrides). */
  lowpass?: number;
  highpass?: boolean;
  /** Exponential burst decay (1 = none). */
  decay?: number;
  seed: number;
}

/** Shaped white noise: fricatives, bursts, aspiration. Deterministic LCG. */
function renderNoise(out: Float32Array, start: number, end: number, opts: NoiseOpts): void {
  const dur = end - start;
  if (dur <= 0) return;
  const noise = noiseSource(opts.seed);
  const taps = opts.lowpass ?? 0;
  const buf = new Float64Array(Math.max(1, taps));
  let bi = 0;
  let prev = 0;
  const ramp = Math.min(msToSamples(ENVELOPE_MS), dur >> 2);
  for (let n = start; n < end; n++) {
    let x = noise();
    if (opts.highpass) {
      const d = x - prev;
      prev = x;
      x = d * 0.85;
    } else if (taps > 0) {
      buf[bi] = x;
      bi = (bi + 1) % taps;
      let sum = 0;
      for (let j = 0; j < taps; j++) sum += buf[j];
      x = sum / taps;
    }
    let env = 1;
    if (n - start < ramp) env *= (n - start) / ramp;
    else if (end - n <= ramp) env *= (end - n) / ramp;
    if (opts.decay !== undefined) {
      const u = (n - start) / dur;
      env *= Math.exp(-opts.decay * u);
    }
    out[n] += opts.amp * env * x;
  }
}

function lerpForms(from: [number, number, number], to: [number, number, number], u: number): FormantTriple {
  const c = Math.max(0, Math.min(1, u));
  return { f1: from[0] + (to[0] - from[0]) * c, f2: from[1] + (to[1] - from[1]) * c, f3: from[2] + (to[2] - from[2]) * c };
}

function renderVowelSeg(out: Float32Array, seg: Seg, f0Fn: (tSec: number) => number): void {
  const spec = NUCLEUS_SPECS[seg.phoneme] ?? { from: "a" };
  const glide = spec.to !== undefined && spec.glideAt !== undefined;
  const formsAt = glide
    ? (u: number) => lerpForms(VOWEL_FORMANTS[spec.from], VOWEL_FORMANTS[spec.to!], (u - spec.glideAt!) / (1 - spec.glideAt!))
    : (u: number) => lerpForms(VOWEL_FORMANTS[spec.from], VOWEL_FORMANTS[spec.from], u * 0);
  renderVoiced(out, seg.start, seg.end, formsAt, f0Fn, seg.stressed ? STRESS_AMP_SCALE : 1.0);
}

function renderConsSeg(out: Float32Array, seg: Seg, f0Fn: (tSec: number) => number, seed: number): void {
  const spec = CONS_SPECS[seg.phoneme];
  const span = seg.end - seg.start;
  if (!spec || span <= 0) return; // unknown consonant → neutral silence
  const burstMs = 12;
  switch (spec.family) {
    case "stop": {
      const closure = span - msToSamples(burstMs);
      if (spec.voiced) {
        renderVoiced(out, seg.start, seg.start + closure, () => ({ f1: 250, f2: 1200, f3: 2200 }), f0Fn, MURMUR_AMP);
      }
      renderNoise(out, seg.start + closure, seg.end, { amp: BURST_AMP, lowpass: spec.burstTaps, decay: 2.5, seed });
      return;
    }
    case "aspirate": {
      const asp = msToSamples(35);
      const burst = msToSamples(burstMs);
      const closure = span - burst - asp;
      renderNoise(out, seg.start + closure, seg.start + closure + burst, { amp: BURST_AMP, lowpass: spec.burstTaps, decay: 2.5, seed });
      renderNoise(out, seg.start + closure + burst, seg.end, { amp: ASPIRATION_AMP, lowpass: 4, seed: seed + 1 });
      return;
    }
    case "labiovelar": {
      const glide = msToSamples(28);
      const burst = msToSamples(burstMs);
      const closure = span - burst - glide;
      renderNoise(out, seg.start + closure, seg.start + closure + burst, { amp: BURST_AMP, lowpass: spec.burstTaps, decay: 2.5, seed });
      renderVoiced(out, seg.start + closure + burst, seg.end, () => ({ f1: 300, f2: 700, f3: 2200 }), f0Fn, GLIDE_AMP);
      return;
    }
    case "affricate": {
      const tail = msToSamples(55);
      const burst = msToSamples(10);
      const closure = span - burst - tail;
      if (spec.voiced) {
        renderVoiced(out, seg.start, seg.start + closure, () => ({ f1: 250, f2: 1300, f3: 2300 }), f0Fn, MURMUR_AMP);
      }
      renderNoise(out, seg.start + closure, seg.start + closure + burst, { amp: BURST_AMP, decay: 2.5, seed });
      renderNoise(out, seg.start + closure + burst, seg.end, {
        amp: 0.4,
        lowpass: spec.fricTaps,
        highpass: spec.fricHighpass,
        seed: seed + 1,
      });
      return;
    }
    case "fric":
      renderNoise(out, seg.start, seg.end, {
        amp: spec.noiseAmp ?? 0.3,
        lowpass: spec.noiseTaps,
        highpass: spec.noiseHighpass,
        seed,
      });
      return;
    case "voiced-fric":
      renderVoiced(out, seg.start, seg.end, () => ({ f1: 300, f2: 1500, f3: 2400 }), f0Fn, VOICED_FRIC_MURMUR_AMP);
      renderNoise(out, seg.start, seg.end, {
        amp: spec.noiseAmp ?? 0.15,
        lowpass: spec.noiseTaps,
        highpass: spec.noiseHighpass,
        seed,
      });
      return;
    case "nasal":
      renderVoiced(out, seg.start, seg.end, () => triple(spec.forms!), f0Fn, NASAL_AMP);
      return;
    case "liquid":
      renderVoiced(out, seg.start, seg.end, () => triple(spec.forms!), f0Fn, LIQUID_AMP, spec.tremolo);
      return;
    case "glide":
      renderVoiced(out, seg.start, seg.end, () => triple(spec.forms!), f0Fn, GLIDE_AMP);
      return;
    case "cluster": {
      // classical "gn": [g] stop (~40 ms) then [n] nasal (remainder)
      const gSpan = Math.min(msToSamples(40), span >> 1);
      renderVoiced(out, seg.start, seg.start + gSpan - msToSamples(10), () => ({ f1: 250, f2: 1200, f3: 2200 }), f0Fn, MURMUR_AMP);
      renderNoise(out, seg.start + gSpan - msToSamples(10), seg.start + gSpan, { amp: BURST_AMP, lowpass: 3, decay: 2.5, seed });
      renderVoiced(out, seg.start + gSpan, seg.end, () => ({ f1: 280, f2: 1700, f3: 2600 }), f0Fn, NASAL_AMP);
      return;
    }
  }
}

function triple(forms: [number, number, number]): FormantTriple {
  return { f1: forms[0], f2: forms[1], f3: forms[2] };
}

// ── Public API ────────────────────────────────────────────────────
export interface SynthPhoneme {
  /** Token IPA string (e.g. "aː", "kʷ", "tʃ"); pauses are not recorded. */
  phoneme: string;
  kind: "vowel" | "cons";
  /** Word-local syllable index. */
  syllableIndex: number;
  stressed: boolean;
  /** True for macron vowels and diphthongs. */
  long: boolean;
  startSec: number;
  endSec: number;
}

export interface SynthResult {
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
  phonemes: SynthPhoneme[];
}

export interface SynthOptions {
  /** Speech rate multiplier (1 = native pace; Web-Speech-style 0.85 slows). */
  rate?: number;
}

/**
 * Synthesize Latin (with macrons) into a mono Float32Array at 44.1 kHz.
 * Deterministic: identical (text, mode, rate) → identical samples.
 */
export function synthesizeLatin(text: string, mode: LatinMode, opts: SynthOptions = {}): SynthResult {
  const rate = typeof opts.rate === "number" && opts.rate > 0 ? Math.min(2.2, Math.max(0.55, opts.rate)) : 1;
  const { segs, totalSamples } = layout(text, mode, 1 / rate);
  const out = new Float32Array(totalSamples);
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (seg.kind === "pause") continue;
    const f0Fn = makeF0Fn(seg, totalSamples);
    if (seg.kind === "vowel") renderVowelSeg(out, seg, f0Fn);
    else renderConsSeg(out, seg, f0Fn, segSeed(seg, i));
  }
  // Deterministic peak normalization (protect ears + WAV clipping).
  let peak = 0;
  for (let n = 0; n < out.length; n++) {
    const a = Math.abs(out[n]);
    if (a > peak) peak = a;
  }
  if (peak > PEAK_TARGET) {
    const scale = PEAK_TARGET / peak;
    for (let n = 0; n < out.length; n++) out[n] *= scale;
  }
  const phonemes: SynthPhoneme[] = segs
    .filter((s) => s.kind !== "pause")
    .map((s) => ({
      phoneme: s.phoneme,
      kind: s.kind as "vowel" | "cons",
      syllableIndex: s.syllableIndex,
      stressed: s.stressed,
      long: s.long,
      startSec: s.start / SYNTH_SAMPLE_RATE,
      endSec: s.end / SYNTH_SAMPLE_RATE,
    }));
  return { samples: out, sampleRate: SYNTH_SAMPLE_RATE, durationSec: totalSamples / SYNTH_SAMPLE_RATE, phonemes };
}

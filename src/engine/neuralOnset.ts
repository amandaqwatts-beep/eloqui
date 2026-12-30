/**
 * neuralOnset.ts — Engine department: the NEURAL RENDER ONSET GUARD
 * (owner bug 2026-12-24, sleep-audio: "has an extra syllable at the beginning
 * now (r-earth, rgate, rMaria)" — terra "earth", porta "gate", Maria).
 *
 * What the model does: Kokoro-82M sometimes renders a word-initial VOICELESS
 * stop with a spurious VOICED lead — ~100–200 ms of voiced sound before the
 * stop's release burst (verified in the live model, 2026-12-27: "pˈɔɹta" and
 * even unstressed "pɔɹta" open with ~180 ms of voiced audio before any burst,
 * while the model's own espeak path for the same word opens on the burst).
 * The lead is heard as an extra syllable before the word ("r-gate"). It is the
 * same defect class the owner reported on 12-21 ("eliterra"/"eporta", PR #162):
 * a spurious sound before the word's first consonant — but this manifestation
 * is independent of the ˈ placement, so it cannot be fixed by re-anchoring
 * stress: it has to be corrected in the RENDER.
 *
 * The guard is plan-driven (owner doctrine: OUR planner drives the voice, the
 * model never guesses). When OUR plan says the word's first sound is VOICELESS
 * (p/t/k + aspirates, f/s/h/ʃ, the affricates ts/tʃ — ʣ/ʤ/ʤ are voiced and
 * exempt), any voiced audio that precedes the first burst cannot be part of
 * the word: it is trimmed. A voiced lead shorter than MIN_LEAD_MS is ordinary
 * pre-voicing and is left alone; if no burst is found inside SEARCH_MS the
 * word start cannot be located and the render is left untouched (fail-safe).
 * Words whose plan starts with a vowel, a nasal, or any other voiced onset are
 * never touched — their audio legitimately opens voiced.
 *
 * Pure TypeScript: zero browser imports, so Bun tests can drive it with
 * synthetic waveforms.
 */

import { planLatinText } from "~/engine/ipaConverter";
import type { LatinMode } from "~/engine/ipaConverter";

/** Planner IPA tokens that BEGIN with a voiceless sound. The first phoneme of
 *  a planned word from this set must never open with voiced audio. */
const VOICELESS_ONSET_TOKENS: ReadonlySet<string> = new Set([
  "p", "t", "k", "kʰ", "pʰ", "tʰ", "f", "s", "h", "ʃ", "ts", "tʃ",
]);

/**
 * True when OUR plan for `text` starts with a voiceless onset — i.e. the
 * rendered audio must not open with voiced sound. The first parsable word's
 * first phoneme decides; unparsable text (no plan) is never guarded.
 */
export function plannedVoicelessOnset(text: string, mode: LatinMode): boolean {
  const plans = planLatinText(text, mode);
  for (const plan of plans) {
    const first = plan?.syllables[0]?.phonemes[0];
    if (first) return VOICELESS_ONSET_TOKENS.has(first);
  }
  return false;
}

// ── ENGLISH onset guard (owner bug 2026-12-28, report D) ────────────

/**
 * True when the FIRST English word's spelling starts with a VOICELESS sound —
 * the guard condition for English renders. English rides the model's NATIVE
 * path (Part-3 ruling; the Listen/Sleep glosses), where no OUR-plan phoneme
 * plan exists — so the guard reads the orthography, which is a reliable signal
 * for word starts:
 *
 *   voiceless always: p t k q f s h, c (English c is /k/ or /s/ — both
 *     voiceless), and the digraphs ch /tʃ/, sh /ʃ/, ph /f/ (their first
 *     letters are already in the set);
 *   voiced exceptions, never guarded: b d g j l m n r v w y z, and the
 *     silent-letter spellings kn-/wr-/gn- (knee, write, gnome — the first
 *     SOUND is voiced), wh- (when — /w/ is voiced), gh- (ghost — /g/);
 *   "th" is voiceless /θ/ EXCEPT the function words below (/ð/).
 *
 * Only the FIRST word decides (the reported defect is the item's opening
 * syllable). A wrongly-voiced flag is harmless on real voiced stops, which
 * pre-voice far under the trimmer's 40 ms floor, and every other fail-safe
 * (burst required, 300 ms window) still applies.
 */
const ENGLISH_VOICED_TH: ReadonlySet<string> = new Set([
  "the", "thee", "this", "that", "these", "those", "they", "them", "then",
  "there", "though", "than", "thus", "their", "theirs", "thy", "thine", "thou",
]);

export function englishVoicelessOnset(text: string): boolean {
  const firstWord = text.match(/[A-Za-z]+/)?.[0]?.toLowerCase();
  if (!firstWord) return false;
  if (ENGLISH_VOICED_TH.has(firstWord)) return false;
  if (/^(kn|wr|gn|wh|gh)/.test(firstWord)) return false;
  return /^[ptkqfshc]/.test(firstWord);
}

/** Analysis frame length. */
const FRAME_MS = 5;
/** Voiced leads shorter than this are ordinary pre-voicing — inaudible. */
const MIN_LEAD_MS = 40;
/** Never search further than this for the word's first burst. */
const SEARCH_MS = 300;

/** Frame classes: s=silent, n=noise (burst/frication), v=voiced, m=mixed. */
type FrameClass = "s" | "n" | "v" | "m";

function classifyFrames(samples: Float32Array, sampleRate: number): FrameClass[] {
  const frame = Math.max(1, Math.round((sampleRate * FRAME_MS) / 1000));
  const classes: FrameClass[] = [];
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let rms = 0;
    let zc = 0;
    let prev = samples[i] >= 0;
    for (let j = i; j < i + frame; j++) {
      const s = samples[j];
      rms += s * s;
      const cur = s >= 0;
      if (cur !== prev) zc++;
      prev = cur;
    }
    rms = Math.sqrt(rms / frame);
    const zcr = zc / frame;
    classes.push(rms < 0.004 ? "s" : zcr > 0.32 ? "n" : zcr < 0.22 && rms > 0.01 ? "v" : "m");
  }
  return classes;
}

export interface OnsetTrim {
  /** The (possibly trimmed) samples. The SAME reference when nothing was cut. */
  samples: Float32Array;
  /** Milliseconds removed from the front; 0 when untouched. */
  trimmedMs: number;
}

/**
 * The onset guard. When `voicelessOnset` is true and the render opens with a
 * voiced lead (≥ MIN_LEAD_MS of voiced frames) before the word's first burst,
 * everything before the burst's closure is removed. Returns the input
 * reference untouched in every other case — clean onsets, voiced onsets,
 * no burst found, or leads under the threshold.
 */
export function trimSpuriousVoicedOnset(
  samples: Float32Array,
  sampleRate: number,
  voicelessOnset: boolean,
): OnsetTrim {
  if (!voicelessOnset || samples.length === 0) return { samples, trimmedMs: 0 };
  const frame = Math.max(1, Math.round((sampleRate * FRAME_MS) / 1000));
  const classes = classifyFrames(samples, sampleRate);
  const firstSound = classes.findIndex((c) => c !== "s");
  if (firstSound === -1) return { samples, trimmedMs: 0 };
  // The word's first voiceless sound is the first BURST (frication for the
  // continuants, the release transient for the stops). Voiced frames before
  // it are the model's hallucinated lead-in.
  let burst = -1;
  let voicedLeadFrames = 0;
  const limit = Math.min(classes.length, firstSound + Math.round(SEARCH_MS / FRAME_MS));
  for (let i = firstSound; i < limit; i++) {
    if (classes[i] === "n") {
      burst = i;
      break;
    }
    if (classes[i] === "v") voicedLeadFrames++;
  }
  if (burst === -1 || voicedLeadFrames * FRAME_MS < MIN_LEAD_MS) {
    return { samples, trimmedMs: 0 };
  }
  // Cut back over silent frames so a real stop closure (the silence before
  // the release) is kept when the model rendered one.
  let cut = burst;
  while (cut > 0 && classes[cut - 1] === "s") cut--;
  const cutSample = cut * frame;
  return { samples: samples.slice(cutSample), trimmedMs: Math.round((cutSample * 1000) / sampleRate) };
}

// ── EDGE-SILENCE TRIM (owner bug 2026-12-28, reports A/B) ───────────

/** Trims are capped at this per edge — fail-safe, like the onset guard: a
 *  render that is MOSTLY dead air keeps it rather than being eaten whole. */
const MAX_EDGE_TRIM_MS = 1_200;
/** A little head/tail is always kept so attacks are not shaved and buffers
 *  never open/end on an exact sample edge (click guard). */
const KEEP_HEAD_MS = 15;
const KEEP_TAIL_MS = 40;

export interface EdgeTrim {
  /** The (possibly trimmed) samples. The SAME reference when nothing was cut. */
  samples: Float32Array;
  /** Milliseconds removed from the head/tail; 0 when untouched. */
  trimmedHeadMs: number;
  trimmedTailMs: number;
}

/**
 * Trim the model's dead air from a render's edges. Kokoro renders carry
 * leading and trailing silence (typically ~0.1–0.5 s per edge); between a
 * 0.8 s configured gap that is a "takes forever between words" dead stretch
 * the owner hears on every item. Contiguous silent frames (the SAME rms
 * threshold the onset guard uses for "silent") are removed from each edge,
 * capped, keeping a small head/tail floor. Pure and deterministic: byte-level
 * sample arithmetic, asserted against synthetic waveforms.
 *
 * Applied to BOTH neural paths (Latin + English) in toNeuralAudio, so
 * playback, repeats and the .wav export all get the tighter pacing.
 */
export function trimNeuralEdgeSilence(samples: Float32Array, sampleRate: number): EdgeTrim {
  if (samples.length === 0) return { samples, trimmedHeadMs: 0, trimmedTailMs: 0 };
  const frame = Math.max(1, Math.round((sampleRate * FRAME_MS) / 1000));
  const classes = classifyFrames(samples, sampleRate);
  const firstSound = classes.findIndex((c) => c !== "s");
  if (firstSound === -1) return { samples, trimmedHeadMs: 0, trimmedTailMs: 0 }; // all-silence fail-safe
  const lastSound = classes.length - 1 - [...classes].reverse().findIndex((c) => c !== "s");
  const maxHeadFrames = Math.floor(MAX_EDGE_TRIM_MS / FRAME_MS);

  const headFrames = Math.min(
    Math.max(0, firstSound - Math.round(KEEP_HEAD_MS / FRAME_MS)),
    maxHeadFrames,
  );
  const tailFrames = Math.min(
    Math.max(0, classes.length - 1 - lastSound - Math.round(KEEP_TAIL_MS / FRAME_MS)),
    maxHeadFrames,
  );
  const headCut = headFrames * frame;
  const tailCut = tailFrames * frame;
  if (headCut === 0 && tailCut === 0) {
    return { samples, trimmedHeadMs: 0, trimmedTailMs: 0 };
  }
  const end = samples.length - tailCut;
  const out = samples.slice(headCut, Math.max(headCut, end));
  return {
    samples: out,
    trimmedHeadMs: Math.round((headCut * 1000) / sampleRate),
    trimmedTailMs: Math.round((tailCut * 1000) / sampleRate),
  };
}

// ── NOT-PARSABLE-LATIN GUARD (owner bug 2026-12-28, report A) ───────

/**
 * True when the OUR-planner parses at least one word of `text` — i.e. the
 * Latin voice stage has something of its own to speak. Text it parses
 * NOWHERE (numbers, symbols, non-Latin scripts) has nothing for the in-house
 * synth or the Latin ladder: the synth produced nothing and the old ladder
 * then read the raw string through the mode's Italian browser voice — one
 * face of the "old bad voice" the owner heard "sometimes reverts". Unparsable
 * text now takes the ENGLISH voice stage instead (the neural voice reads it
 * natively; the ladder picks an English voice), while every parsable string —
 * real Latin and English chart labels alike, which DO parse as pseudo-Latin
 * and stay on the Latin stage — is untouched.
 */
export function hasParsableLatin(text: string, mode: LatinMode): boolean {
  for (const plan of planLatinText(text, mode)) {
    if (plan && plan.syllables.length > 0) return true;
  }
  return false;
}

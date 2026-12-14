/**
 * speechSynth.test.ts — accent + determinism + boundary tests for the
 * in-house Latin synthesizer (owner ruling 2026-12-13; spec §4). The accent
 * law itself is NEVER re-derived here — it is asserted through the captured
 * pipeline (ipaConverter.ts plan → speechSynth.ts layout/render).
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its 7-error
 * baseline. Run with: bun src/engine/speechSynth.test.ts
 */
import { synthesizeLatin, SYNTH_SAMPLE_RATE, type SynthResult } from "~/engine/speechSynth";
import { planLatinWord, latinToIPA } from "~/engine/ipaConverter";

let pass = 0;
let fail = 0;
function ok(cond: boolean, label: string): void {
  if (cond) { pass++; console.log(`(pass) ${label}`); }
  else { fail++; console.log(`(FAIL) ${label}`); }
}

type Mode = "ecclesiastical" | "classical";

function nucleusOf(word: string, mode: Mode, syllable: number): string {
  const plan = planLatinWord(word, mode);
  if (!plan) return "?";
  const s = plan.syllables[syllable];
  return s.phonemes[s.nucleusIndex];
}

/** Duration (seconds) of the first boundary matching (phoneme, syllable). */
function nucleusDuration(result: SynthResult, phoneme: string, syllableIndex: number): number {
  const b = result.phonemes.find((p) => p.phoneme === phoneme && p.syllableIndex === syllableIndex);
  if (!b) return -1;
  return b.endSec - b.startSec;
}

function sameArray(a: Float32Array, b: Float32Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// ── captured pipeline → structured plans ─────────────────────────
ok(
  JSON.stringify(planLatinWord("dein", "classical")!.syllables[0].phonemes) === JSON.stringify(["d", "ɛi̯", "n"]),
  "plan: dein (classical) → [d, ɛi̯, n] — ei joins ae/oe/au as one diphthong",
);
ok(
  planLatinWord("eius", "classical")!.syllables[0].phonemes[0] === "ɛi̯" &&
    JSON.stringify(planLatinWord("eius", "classical")!.syllables[1].phonemes) === JSON.stringify(["u", "s"]),
  "plan: eius → ɛi̯ nucleus + maximal-onset u-s (captured syllabify)",
);
ok(latinToIPA("deinde", "classical") === "ˈdɛi̯n.dɛ", "latinToIPA(deinde) reflects the ei diphthong");
{
  const plan = planLatinWord("magistrātus", "classical")!;
  ok(
    JSON.stringify(plan.syllables.map((s) => s.phonemes.join(""))) === JSON.stringify(["ma", "gis", "traː", "tus"]) &&
      plan.syllables[2].nucleusLong === true &&
      plan.syllables[2].stressed === true,
    "plan: magistrātus → ma-gis-trā-tus with the long penult trā stressed",
  );
}

// ── determinism (spec: pure TS, no Web Audio in the core) ────────
{
  const a = synthesizeLatin("Ārma virumque canō", "classical");
  const b = synthesizeLatin("Ārma virumque canō", "classical");
  ok(
    a.samples.length === b.samples.length &&
      sameArray(a.samples, b.samples) &&
      JSON.stringify(a.phonemes) === JSON.stringify(b.phonemes) &&
      a.durationSec === b.durationSec,
    "determinism: identical input → identical samples, boundaries, duration",
  );
}
{
  const r = synthesizeLatin("Gallia est omnis dīvīsa in partēs trēs", "ecclesiastical");
  let finite = true;
  let bounded = true;
  for (const s of r.samples) {
    if (!Number.isFinite(s)) finite = false;
    if (Math.abs(s) > 1) bounded = false;
  }
  ok(
    r.sampleRate === SYNTH_SAMPLE_RATE &&
      Math.abs(r.samples.length - r.durationSec * SYNTH_SAMPLE_RATE) <= 1 &&
      finite &&
      bounded,
    "render: sample rate 44.1 kHz, length consistent with durationSec, finite and bounded samples",
  );
}
{
  const r = synthesizeLatin("terra, porta, magistrātus", "classical");
  let ordered = true;
  let prevEnd = 0;
  for (const p of r.phonemes) {
    if (p.startSec < prevEnd - 1e-9) ordered = false;
    if (p.endSec <= p.startSec) ordered = false;
    prevEnd = p.endSec;
  }
  ok(ordered, "boundaries: ordered and non-overlapping");
}
{
  const fast = synthesizeLatin("terra", "classical");
  const slow = synthesizeLatin("terra", "classical", { rate: 0.6 });
  ok(slow.durationSec > fast.durationSec * 1.5, "rate: 0.6 rate scales durations ~1.67× (inside the clamp)");
}
{
  const empty = synthesizeLatin("", "classical");
  const mp = synthesizeLatin("mp", "classical");
  let finite = true;
  for (const s of mp.samples) if (!Number.isFinite(s)) finite = false;
  ok(empty.durationSec === 0 && finite, "edge: empty input → 0 s; vowel-less input renders silence without NaN");
}

// ── accent law (Henle Grammar §§9–13 via the captured plan) ──────
{
  const r = synthesizeLatin("ūna", "ecclesiastical");
  const stressed = r.phonemes.filter((p) => p.kind === "vowel" && p.stressed);
  ok(
    stressed.length === 1 && stressed[0].phoneme === "uː" && stressed[0].syllableIndex === 0,
    "accent: ūna — penult short → stress on the ū (first syllable)",
  );
}
{
  const r = synthesizeLatin("terra", "ecclesiastical");
  const stressed = r.phonemes.filter((p) => p.kind === "vowel" && p.stressed);
  ok(
    stressed.length === 1 && stressed[0].phoneme === "ɛ" && stressed[0].syllableIndex === 0,
    "accent: terra — penult heavy (closed syllable) → penult stress",
  );
}
{
  const r = synthesizeLatin("magistrātus", "ecclesiastical");
  const tra = r.phonemes.find((p) => p.phoneme === "aː" && p.syllableIndex === 2);
  const tus = r.phonemes.find((p) => p.phoneme === "u" && p.syllableIndex === 3);
  ok(tra !== undefined && tra.stressed === true && tus !== undefined && tus.stressed === false,
    "accent: magistrātus — stress on the long penult trā, never the final -tus");
}
{
  const r = synthesizeLatin("tabula", "classical");
  const ta = r.phonemes.find((p) => p.phoneme === "a" && p.syllableIndex === 0);
  const bu = r.phonemes.find((p) => p.phoneme === "u" && p.syllableIndex === 1);
  ok(ta !== undefined && ta.stressed === true && bu !== undefined && bu.stressed === false,
    "accent: tabula — penult light → antepenult stress (ta, not bu)");
}

// ── macron length honored in the rendered audio ──────────────────
{
  const long = synthesizeLatin("mālus", "classical");
  const short = synthesizeLatin("malus", "classical");
  const longDur = nucleusDuration(long, "aː", 0);
  const shortDur = nucleusDuration(short, "a", 0);
  ok(longDur > shortDur * 1.4, "length: stressed ā (mālus) renders markedly longer than stressed a (malus)");
}
{
  const long = synthesizeLatin("mūtāre", "classical");
  const short = synthesizeLatin("mutāre", "classical");
  const firstUnstressed = (r: SynthResult): boolean => {
    const p = r.phonemes.find((x) => x.syllableIndex === 0 && x.kind === "vowel");
    return p !== undefined && p.stressed === false;
  };
  const longDur = nucleusDuration(long, nucleusOf("mūtāre", "classical", 0), 0);
  const shortDur = nucleusDuration(short, nucleusOf("mutāre", "classical", 0), 0);
  ok(
    firstUnstressed(long) && firstUnstressed(short) && longDur > shortDur * 1.4,
    "length: mūtāre vs mutāre — the UNSTRESSED first vowel carries the length contrast",
  );
}

// ── diphthongs stay single segments ──────────────────────────────
{
  const r = synthesizeLatin("caelum", "classical");
  const vowels0 = r.phonemes.filter((p) => p.kind === "vowel" && p.syllableIndex === 0);
  ok(
    vowels0.length === 1 && vowels0[0].phoneme === "aɪ̯" && vowels0[0].long === true,
    "diphthong: caelum (classical) — one ae nucleus, marked long",
  );
}
{
  const r = synthesizeLatin("aurum", "classical");
  const vowels0 = r.phonemes.filter((p) => p.kind === "vowel" && p.syllableIndex === 0);
  ok(vowels0.length === 1 && vowels0[0].phoneme === "au̯", "diphthong: aurum — au is one nucleus; r begins the next syllable");
}
{
  let allOne = true;
  for (const mode of ["classical", "ecclesiastical"] as const) {
    const r = synthesizeLatin("dein", mode);
    const vowels = r.phonemes.filter((p) => p.kind === "vowel");
    if (vowels.length !== 1 || vowels[0].phoneme !== "ɛi̯") allOne = false;
  }
  ok(allOne, "diphthong: dein (both modes) — ei is one nucleus, not e + i");
}

// ── mode-aware phonemes ──────────────────────────────────────────
{
  const cls = synthesizeLatin("veni", "classical");
  const ecc = synthesizeLatin("veni", "ecclesiastical");
  ok(cls.phonemes[0].phoneme === "w" && ecc.phonemes[0].phoneme === "v", "mode: veni — classical v→w, ecclesiastical v");
}
{
  const r = synthesizeLatin("quis", "classical");
  let finite = true;
  for (const s of r.samples) if (!Number.isFinite(s)) finite = false;
  ok(r.phonemes[0].phoneme === "kʷ" && finite, "mode: quis — labiovelar kʷ renders without crashing");
}
{
  const r = synthesizeLatin("iesus", "ecclesiastical");
  const eps = r.phonemes.find((p) => p.phoneme === "ɛ");
  ok(
    JSON.stringify(r.phonemes.map((p) => p.phoneme)) === JSON.stringify(["j", "ɛ", "z", "u", "s"]) &&
      eps !== undefined && eps.stressed === true,
    "special: iesus uses the captured special plan (ˈjɛ.zus, stressed ɛ)",
  );
}

// ── punctuation → pauses ─────────────────────────────────────────
{
  const plain = synthesizeLatin("Gallia est omnis", "ecclesiastical");
  const punct = synthesizeLatin("Gallia, est omnis.", "ecclesiastical");
  let finite = true;
  for (const s of punct.samples) if (!Number.isFinite(s)) finite = false;
  ok(punct.durationSec > plain.durationSec && finite, "prosody: comma + period lengthen the utterance, no NaN");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);

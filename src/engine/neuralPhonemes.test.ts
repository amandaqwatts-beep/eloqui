/**
 * neuralPhonemes.test.ts — AUDIO OVERHAUL v2 Part 3: OUR planner drives the
 * neural voice (audio-overhaul-v2-2026-12-14.md).
 *
 * What is pinned here (pure TypeScript — no browser, no model):
 * 1. COVERAGE: every phoneme the planner can emit, in BOTH pronunciation
 *    modes, maps into the model's phoneme alphabet (onnx-community/
 *    Kokoro-82M-v1.0-ONNX tokenizer.json, captured 2026-12-14). The words
 *    below are constructed so the planned token set covers the FULL Latin
 *    inventory: short + macron vowels, all four diphthongs, every consonant
 *    including the classical aspirates, labiovelar qu, palatalized c/g/ti/sc
 *    (ecclesiastical), and the gn cluster.
 * 2. PROSODY: the stressed syllable's VOWEL carries the model's ˈ mark, macron
 *    syllables carry ː — i.e. macron length + §§9–13 stress travel through
 *    the mapping, so the model renders OUR plan, never its own guess.
 * 3. HYGIENE: only alphabet chars reach the model string; punctuation rides
 *    the model's own pause symbols; words are space-separated; unparsable
 *    words are skipped, not invented.
 * 4. DETERMINISM of the mapping (same input → same string).
 *
 * Run with: bun src/engine/neuralPhonemes.test.ts
 */
//
// Self-contained (no bun:test import) so `tsc --noEmit` stays at its
// 7-error baseline — same pattern as audioCore.test.ts.
export {}; // module marker — top-level await requires it

import { KOKORO_PHONEME_ALPHABET, LATIN_TOKEN_TO_KOKORO, latinTextToKokoroIpa } from "~/engine/neuralPhonemes";
import { planLatinWord, planLatinText } from "~/engine/ipaConverter";

let passed = 0;
let failed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`(pass) ${name}`);
  } catch (e) {
    failed++;
    console.error(`(fail) ${name}`);
    console.error(e);
  }
}
function expect(actual: unknown) {
  const fail = (kind: string, expected: unknown) =>
    new Error(`${kind}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  return {
    toBe: (expected: unknown) => {
      if (actual !== expected) throw fail("toBe", expected);
    },
    toBeTruthy: () => {
      if (!actual) throw fail("toBeTruthy", true);
    },
    toContain: (needle: string) => {
      if (typeof actual !== "string" || !actual.includes(needle)) throw fail("toContain", needle);
    },
  };
}

const ALPHABET = new Set(KOKORO_PHONEME_ALPHABET);

/** Every IPA token the planner can emit for either mode, from real words. */
function collectPlannerTokens(mode: "ecclesiastical" | "classical"): Set<string> {
  // Words chosen so the token stream exercises every mapping-table row:
  // pāter (p,t,aː,r) bēne (b,eː,n) cāra (k,aː,r) gaudia — gn: dignus / gnarus;
  // ecclesiastical palatals: cēna (tʃ), gerit (dʒ), gratia (ts), scīre (ʃ);
  // classical aspirates: philosophia (pʰ,f), thronus (tʰ), chorus (kʰ), quī (kʷ);
  // diphthongs: caelum (aɪ̯ classical / ɛ ecclesiastical), poena, aura, deinde;
  // macrons: māter, sē, vīta, mōs, ūnus; v/j: vēnit (w classical), iānua;
  // z: zēlus. ȳ: fȳmus → iː.
  const words = [
    "pāter", "bēne", "cāra", "dare", "dat", "et", "fīlius", "gaudium",
    "habet", "iānua", "kantāre", "lūna", "māter", "nōmen", "pōrtam",
    "quī", "rēgīna", "silva", "tērra", "ūnus", "vēnit", "xps", "zēlus",
    "cēna", "gerit", "gratia", "scīre", "dignus", "philosophia", "thronus",
    "chorus", "caelum", "poena", "aura", "deinde", "fȳmus", "Iesus",
  ];
  const tokens = new Set<string>();
  for (const w of words) {
    const plan = planLatinWord(w, mode);
    if (!plan) continue;
    for (const syll of plan.syllables) for (const p of syll.phonemes) tokens.add(p);
  }
  return tokens;
}

await test("coverage: every planner token maps into the model alphabet (both modes)", () => {
  for (const mode of ["ecclesiastical", "classical"] as const) {
    for (const token of collectPlannerTokens(mode)) {
      const mapped = LATIN_TOKEN_TO_KOKORO[token];
      // Unmapped → fail with the token named; mapped → true passes.
      expect(mapped === undefined ? `token ${token} (${mode}) unmapped` : true).toBe(true);
      for (const ch of mapped ?? "") {
        expect(ALPHABET.has(ch) ? true : `char ${ch} of ${token} not in alphabet`).toBe(true);
      }
    }
  }
});

await test("prosody: ˈ marks the stressed syllable's vowel and ː marks macron vowels", () => {
  // māter → MA-ter: first syllable heavy → stress 1 (§§9–13); long a → aː.
  // ˈ rides the stressed VOWEL (espeak convention — never the onset).
  const ecc = latinTextToKokoroIpa("māter", "ecclesiastical");
  expect(ecc.startsWith("mˈ")).toBe(true);
  expect(ecc.includes("aː")).toBe(true);
  // Classical īnsula: stress falls on IN (penult closed by ns → heavy); the
  // stressed nucleus is word-initial, so ˈ still opens the string.
  const cls = latinTextToKokoroIpa("īnsula", "classical");
  expect(cls).toContain("ˈiːns");
});

await test("onset: ˈ never opens the sequence before a consonant (owner bugs 2026-12-21)", () => {
  // The owner heard "eliterra" / "eporta": the old mapping emitted "ˈtɛrra" /
  // "ˈpɔrta" — a sequence-leading ˈ + consonant is outside the model's
  // espeak-style training distribution, and it hallucinated a leading voiced
  // vowel (~70–80 ms of voicing before the first burst) and mangled the onset.
  // The fix anchors ˈ to the stressed syllable's vowel.
  const terra = latinTextToKokoroIpa("terra", "ecclesiastical");
  expect(terra).toBe("tˈɛɹɹa"); // r → ɹ, the model's trained rhotic
  const porta = latinTextToKokoroIpa("porta", "ecclesiastical");
  expect(porta).toBe("pˈɔɹta");
  expect(porta.startsWith("ˈp")).toBe(false);
  expect(terra.startsWith("ˈt")).toBe(false);
});

await test("hygiene: only alphabet chars + pause symbols reach the model", () => {
  const out = latinTextToKokoroIpa("Rosā, terra. qvid? Scīs; hōs!", "ecclesiastical");
  for (const ch of out) {
    expect(ALPHABET.has(ch) ? true : `char ${ch} leaked`).toBe(true);
  }
  expect(out).toContain(",");
  expect(out).toContain(".");
  expect(out).toContain("!");
  expect(out).toContain("?");
  expect(out).toContain(";");
  expect(out.includes("  ")).toBe(false); // no double gaps
});

await test("unparsable words are skipped, not invented", () => {
  // digits/symbols alone → nothing speakable → empty string (chain falls back)
  expect(latinTextToKokoroIpa("42 — §", "classical")).toBe("");
});

await test("determinism: same text+mode → identical string", () => {
  const a = latinTextToKokoroIpa("Gallia est omnis dīvīsa in partēs trēs", "ecclesiastical");
  const b = latinTextToKokoroIpa("Gallia est omnis dīvīsa in partēs trēs", "ecclesiastical");
  expect(a).toBe(b);
});

await test("the Jesus special plan flows through the mapping", () => {
  const out = latinTextToKokoroIpa("Iesus", "ecclesiastical");
  expect(out.startsWith("jˈ")).toBe(true); // jˈɛzus — stressed ɛ per the captured special
  expect(out).toContain("j");
});

await test("planner token set really covers the table rows", () => {
  // Guard the guard: the collected tokens (from the constructed corpus) must
  // cover every KEY of the mapping table — otherwise the coverage test above
  // is vacuous.
  const covered = new Set<string>();
  for (const mode of ["ecclesiastical", "classical"] as const) {
    for (const t of collectPlannerTokens(mode)) covered.add(t);
  }
  const table = Object.keys(LATIN_TOKEN_TO_KOKORO);
  // rows reachable only via pass-through (none today) would fail here loudly.
  for (const row of table) {
    expect(covered.has(row) ? true : `table row ${row} never emitted by the corpus`).toBe(true);
  }
});

await test("planLatinText integration: multi-word text keeps word boundaries", () => {
  const plans = planLatinText("amāveris amāveris", "classical");
  expect(plans.length).toBe(2);
  const out = latinTextToKokoroIpa("amāveris amāveris", "classical");
  expect(out.includes(" ")).toBe(true);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

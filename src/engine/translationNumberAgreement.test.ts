/**
 * translationNumberAgreement.test.ts — Engine verification for owner bugs
 * 2026-12-23, root cause 1: translationGen frames declared the VERB's number
 * but never the subject's, so plural nominatives filled singular-verb slots —
 * "grātiae litterae est", "grātiae audīvit", "cōpiae erat" — and the English
 * template inherited the break ("the troops was", "Thanks is the letter").
 *
 * The fix constrains the noun slots the verb AGREES with (single subject,
 * predicate-nominative) to the frame's finite-verb number, and classifies
 * plural-form dictionary entries (grātiae, cōpiae, litterae, arma, auxilia,
 * impedimenta, mīlitēs) so they never fill a singular slot.
 *
 * The generator tests forbid plural-subject + singular-verb output over BOTH
 * synthetic bug-repro universes and the real Book-1 universe at the lessons
 * where the owner saw the defects (88 quizzed, 134 incorporated).
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its baseline.
 * Run with: bun src/engine/translationNumberAgreement.test.ts
 */

import latinLessons, { type Lesson, type VocabularyItem } from "~/data/latinLessons";
import { buildLearnedUniverse, type LearnedUniverse } from "~/engine/learnedUniverse";
import {
  classifyNounNumber,
  generateCompoundExercises,
  generateTranslationExercises,
  STARTER_FRAMES,
} from "~/engine/translationGen";

// ── Tiny harness (mirrors other engine tests) ────────────────────────────
let passed = 0;
let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`(pass) ${name}`);
  } catch (e) {
    failed++;
    console.error(`(fail) ${name}`);
    console.error(e);
  }
}
function ok(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

// ── The plural-form lemma set (must match classifyNounNumber's verdicts) ──
const PLURAL_FORM_LEMMAS = new Set([
  "grātiae", "cōpiae", "litterae", "arma", "auxilia", "impedimenta", "mīlitēs",
]);

function pluralLemmasIn(sentence: string): string[] {
  return sentence.split(/\s+/).filter((t) => PLURAL_FORM_LEMMAS.has(t));
}

// ── 1. classifyNounNumber: the seven plural-form entries + singular guards ─

test("classifyNounNumber: plural-form dictionary entries", () => {
  const plurals: [string, string, string, string?][] = [
    ["grātiae", "f.", "1st decl.", "thanks"],
    ["cōpiae", "f.", "1st decl.", "troops"],
    ["litterae", "f.", "1st decl.", "letter, dispatch"],
    ["arma", "n. pl.", "2nd decl.", "arms, weapons"],
    ["auxilia", "n. pl.", "2nd decl.", "auxiliary troops"],
    ["impedimenta", "n. pl.", "2nd decl. (pl. only)", "baggage, baggage train"],
    ["mīlitēs", "m.", "3rd decl.", "soldiers (pl.)"],
  ];
  for (const [latin, gender, type] of plurals) {
    ok(
      classifyNounNumber({ latin, english: "x", gender, type }) === "pl",
      `expected "pl" for ${latin}`,
    );
  }
});

test("classifyNounNumber: singular dictionary forms stay singular", () => {
  const singulars: [string, string, string][] = [
    ["puella", "f.", "1st decl."], // -a, not -ae
    ["eques", "m.", "3rd decl."], // "(pl., cavalry)" is a SECONDARY sense, not the entry's number
    ["mīles", "m.", "3rd decl."],
    ["caedēs", "f.", "3rd decl."], // 3rd-decl -ēs can be singular
    ["portus", "m.", "4th decl."], // 4th-decl -us IS the singular nominative
    ["exercitus", "m.", "4th decl."],
    ["mōtus", "m.", "4th decl."],
    ["diēs", "m.", "5th decl."],
    ["iugum", "n.", "2nd decl."], // 2nd-decl neuters end -um in the singular
    ["cōnsilium", "n.", "2nd decl."],
    ["Rōma", "f.", "1st decl."],
  ];
  for (const [latin, gender, type] of singulars) {
    ok(
      classifyNounNumber({ latin, english: "x", gender, type }) === "sg",
      `expected "sg" for ${latin}`,
    );
  }
});

// ── 2. Owner-bug repros (synthetic universes, deterministic seeds) ────────

function syntheticLesson(id: number, words: VocabularyItem[]): Lesson {
  return { id, title: "Fixture", concept: "fixture", exercises: [], vocabulary: words };
}
function syntheticUniverse(words: VocabularyItem[]): LearnedUniverse {
  return buildLearnedUniverse({
    lessons: [syntheticLesson(1, words)],
    completedLessonIds: [1],
    currentLessonId: 1,
  });
}
function frameById(id: string) {
  const f = STARTER_FRAMES.find((x) => x.id === id);
  if (!f) throw new Error(`unknown frame ${id}`);
  return f;
}

test("B2/B4: pred-nom frame never emits 'grātiae litterae est'", () => {
  const items = generateTranslationExercises({
    universe: syntheticUniverse([
      { latin: "grātiae", english: "thanks", gender: "f.", type: "1st decl." },
      { latin: "litterae", english: "letter, dispatch", gender: "f.", type: "1st decl." },
    ]),
    lesson: syntheticLesson(1, []),
    count: 40,
    direction: "english-to-latin",
    seed: "num|prednom",
    frames: [frameById("pred-nom-1st-decl"), frameById("pred-nom-any-decl")],
  });
  ok(items.length === 0, `plural-only universe must drop the sg pred-nom frames, got ${items.length}`);
});

test("B6: sv frame never emits 'grātiae audīvit'; the sg subject still generates", () => {
  const items = generateTranslationExercises({
    universe: syntheticUniverse([
      { latin: "grātiae", english: "thanks", gender: "f.", type: "1st decl." },
      { latin: "puella", english: "girl", gender: "f.", type: "1st decl." },
      { latin: "audīvit", english: "he/she heard", type: "verb" },
    ]),
    lesson: syntheticLesson(1, []),
    count: 40,
    direction: "english-to-latin",
    seed: "num|sv",
    frames: [frameById("sv-1st-decl")],
  });
  ok(items.length >= 1, "expected the agreeing 'puella audīvit' item");
  for (const it of items) {
    ok(!/grātiae/i.test(it.answer), `plural subject leaked into a sg-verb frame: ${it.answer}`);
  }
  ok(
    items.every((it) => it.answer === "puella audīvit"),
    `unexpected fillers: ${items.map((i) => i.answer).join(" | ")}`,
  );
});

test("B7: sv frame never emits 'cōpiae erat' (nor English 'the troops was')", () => {
  const words: VocabularyItem[] = [
    { latin: "cōpiae", english: "troops", gender: "f.", type: "1st decl." },
    { latin: "puella", english: "girl", gender: "f.", type: "1st decl." },
    { latin: "erat", english: "he/she was", type: "verb" },
    { latin: "erant", english: "they were", type: "verb" },
  ];
  const e2l = generateTranslationExercises({
    universe: syntheticUniverse(words),
    lesson: syntheticLesson(1, []),
    count: 40,
    direction: "english-to-latin",
    seed: "num|sv-cop",
    frames: [frameById("sv-1st-decl"), frameById("sv-neg-1st-decl")],
  });
  ok(e2l.length >= 1, "expected the agreeing 'puella erat' item");
  for (const it of e2l) {
    ok(!/cōpiae/i.test(it.answer), `plural subject leaked into a sg-verb frame: ${it.answer}`);
    ok(!/\bgrātiae\b/.test(it.answer), `unexpected filler: ${it.answer}`);
  }
  ok(e2l.every((it) => it.answer === "puella erat"), `unexpected: ${e2l.map((i) => i.answer).join(" | ")}`);

  const l2e = generateTranslationExercises({
    universe: syntheticUniverse(words),
    lesson: syntheticLesson(1, []),
    count: 40,
    direction: "latin-to-english",
    seed: "num|sv-cop-l2e",
    frames: [frameById("sv-1st-decl"), frameById("sv-neg-1st-decl")],
  });
  for (const it of l2e) {
    ok(!/\btroops\s+(was|is)\b/i.test(it.answer), `broken English: ${it.answer}`);
    ok(!/\btroops\b/i.test(it.answer), `plural-only noun leaked into a sg-verb frame: ${it.answer}`);
  }
});

test("et-frames: conjoined subjects take singular entries only", () => {
  const items = generateTranslationExercises({
    universe: syntheticUniverse([
      { latin: "cōpiae", english: "troops", gender: "f.", type: "1st decl." },
      { latin: "grātiae", english: "thanks", gender: "f.", type: "1st decl." },
      { latin: "puella", english: "girl", gender: "f.", type: "1st decl." },
      { latin: "nauta", english: "sailor", gender: "m.", type: "1st decl." },
      { latin: "orant", english: "they pray", type: "verb" },
    ]),
    lesson: syntheticLesson(1, []),
    count: 40,
    direction: "english-to-latin",
    seed: "num|et3pl",
    frames: [frameById("et-3pl-any-decl"), frameById("et-sunt-any-decl")],
  });
  ok(items.length >= 1, "expected the agreeing conjoined-subject items");
  for (const it of items) {
    const bad = pluralLemmasIn(it.answer);
    ok(bad.length === 0, `plural-form entry in a conjoined-subject frame: ${it.answer} [${bad.join(",")}]`);
  }
});

// ── 3. Real-data sweeps (the owner's lessons: 88 quizzed, 134 incorporated) ─

/** No plural-form nominative may fill a subject/predicate slot of a singular
 *  verb. Positional rule per frameId: sov frames free the OBJECT (tokens[1] —
 *  "arma videt" is correct Latin); every other frame bans plural-form lemmas
 *  outright (their subject/conjunct/predicate slots all agree with the verb). */
function assertLatinAgreement(latin: string, frameId: string, label: string) {
  const s = latin.replace(/\.$/, "").trim();
  const bad = pluralLemmasIn(s);
  if (bad.length === 0) return;
  ok(
    /^sov/.test(frameId),
    `${label}: plural-form lemma in non-object slots of ${frameId}: "${s}" [${bad.join(",")}]`,
  );
  const tokens = s.split(/\s+/);
  ok(
    !PLURAL_FORM_LEMMAS.has(tokens[0]),
    `${label}: plural-form SUBJECT in ${frameId}: "${s}"`,
  );
}

/** Compound passages: sentence-level rules. sov frames can never pick the
 *  copula (intransitive verbs are barred from accusative frames), so a
 *  sentence ending in "est"/"erat" is a pred-nom shape — plural-form lemmas
 *  are banned outright there; otherwise the subject position (tokens[0], and
 *  the token after a standalone "et") must not be plural-form. */
function assertPassageAgreement(latin: string, label: string) {
  for (const sentence of latin.replace(/\.$/, "").split(/\. /)) {
    const s = sentence.trim();
    if (!s) continue;
    if (/\b(est|erat)$/.test(s)) {
      const bad = pluralLemmasIn(s);
      ok(bad.length === 0, `${label}: plural-form lemma in a copular sentence: "${s}" [${bad.join(",")}]`);
    } else {
      const tokens = s.split(/\s+/);
      ok(!PLURAL_FORM_LEMMAS.has(tokens[0]), `${label}: plural-form subject: "${s}"`);
      const etIdx = tokens.indexOf("et");
      if (etIdx >= 0 && etIdx + 1 < tokens.length) {
        ok(
          !PLURAL_FORM_LEMMAS.has(tokens[etIdx + 1]),
          `${label}: plural-form conjunct after "et": "${s}"`,
        );
      }
    }
  }
}

const BROKEN_ENGLISH = /\b(thanks|troops|forces)\s+(is|was|heard|prays|hears|does)\b/i;

const SWEEP_LESSON_IDS = [30, 60, 88, 120, 134, 158, 179];

for (const lessonId of SWEEP_LESSON_IDS) {
  test(`real universe L${lessonId}: no plural-subject + singular-verb output`, () => {
    const lesson = latinLessons.find((l) => l.id === lessonId);
    ok(!!lesson, `lesson ${lessonId} not found`);
    const idx = latinLessons.indexOf(lesson!);
    const completed = latinLessons.slice(0, idx + 1).map((l) => l.id);
    const universe = buildLearnedUniverse({
      lessons: latinLessons,
      completedLessonIds: completed,
      currentLessonId: lesson!.id,
    });

    // Single sentences (E→L: the answer IS the Latin sentence).
    const e2l = generateTranslationExercises({
      universe,
      lesson: lesson!,
      count: 80,
      direction: "english-to-latin",
      seed: `num|e2l|${lessonId}`,
      frames: STARTER_FRAMES,
    });
    ok(e2l.length > 0, `L${lessonId}: generation starved — no agreeing sentences`);
    for (const it of e2l) assertLatinAgreement(it.answer, it.frameId, `L${lessonId} E→L`);

    // Single sentences (L→E: the Latin rides the prompt; distractors included).
    const l2e = generateTranslationExercises({
      universe,
      lesson: lesson!,
      count: 80,
      direction: "latin-to-english",
      seed: `num|l2e|${lessonId}`,
      frames: STARTER_FRAMES,
      withDistractors: true,
    });
    for (const it of l2e) {
      const latin = it.prompt.replace(/^Translate into English: /, "");
      assertLatinAgreement(latin, it.frameId, `L${lessonId} L→E`);
      for (const d of it.distractors ?? []) assertLatinAgreement(d, it.frameId, `L${lessonId} distractor`);
      ok(!BROKEN_ENGLISH.test(it.answer), `L${lessonId}: broken English answer: "${it.answer}"`);
    }

    // Compound passages (the "incorporated" phase).
    const comp = generateCompoundExercises({
      universe,
      lesson: lesson!,
      count: 40,
      direction: "english-to-latin",
      seed: `num|comp|${lessonId}`,
    });
    for (const it of comp) assertPassageAgreement(it.answer, `L${lessonId} compound`);
    const compL2e = generateCompoundExercises({
      universe,
      lesson: lesson!,
      count: 40,
      direction: "latin-to-english",
      seed: `num|comp-l2e|${lessonId}`,
    });
    for (const it of compL2e) {
      const latin = it.prompt.replace(/^Translate this passage into English: /, "");
      assertPassageAgreement(latin, `L${lessonId} compound L→E`);
      ok(!BROKEN_ENGLISH.test(it.answer), `L${lessonId}: broken English passage: "${it.answer}"`);
    }
  });
}

console.log(`\ntranslationNumberAgreement.test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

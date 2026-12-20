/**
 * glossPromptHygiene.test.ts — Engine verification for the P1 bug family
 * (owner playtest 2026-12-20, bugs 5/6/7): no assembly site renders articles
 * glued onto proper-noun lemmas ("the Caesar", "the Italy", "the God") or
 * dictionary parentheticals/alternates ("horseman (pl., cavalry)", "plan,
 * counsel") into a prompt, an exercise surface, or the most-correct form.
 *
 * Covers every assembly site: translationGen (single + compound), the
 * fallback builders (vocab MC, matching), and the unit-review composer.
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its baseline.
 * Run with: bun src/engine/glossPromptHygiene.test.ts
 */

import latinLessons, { type Lesson, type VocabularyItem } from "~/data/latinLessons";
import { buildLearnedUniverse, type LearnedUniverse } from "~/engine/learnedUniverse";
import { generateFallbackExercises } from "~/engine/fallbackGenerator";
import {
  generateCompoundExercises,
  generateTranslationExercises,
  STARTER_FRAMES,
} from "~/engine/translationGen";
import { composeUnitReview } from "~/engine/reviewSession";
import type { LessonProgress } from "~/engine/progress";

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

/** Every display string of a generated item — prompt, answer, variants,
 *  options, pairs, explanation. */
function displayStrings(ex: {
  prompt: string;
  answer?: string;
  acceptableAnswers?: string[];
  options?: string[];
  explanation?: string;
  pairs?: { left: string; right: string }[];
}): string[] {
  const out: string[] = [ex.prompt, ex.explanation ?? "", ex.answer ?? ""];
  for (const a of ex.acceptableAnswers ?? []) out.push(a);
  for (const o of ex.options ?? []) out.push(o);
  for (const p of ex.pairs ?? []) out.push(p.right);
  return out.filter((s) => s.length > 0);
}

/** The defect regexes: an article glued onto a proper noun; a dictionary
 *  parenthetical; a comma/slash alternate inside an English surface. */
const PROPER_NOUN_ARTICLE = /\bthe\s+(Caesar|Italy|Gaul|Rome|God|Mary|Jesus|Christ|Sicily|Athens|Rhodes)\b/i;
const PAREN_ANNOTATION = /\((?:pl\.|pl,|cavalry|a large island|a small island)/i;
const ENGLISH_ALTERNATE = /, counsel|, cavalryman|, reputation|\/ authority/;

function assertHygiene(strings: string[], label: string) {
  for (const s of strings) {
    ok(
      !PROPER_NOUN_ARTICLE.test(s),
      `${label}: proper-noun article leaked — "${s}"`,
    );
    ok(!PAREN_ANNOTATION.test(s), `${label}: parenthetical leaked — "${s}"`);
    ok(!ENGLISH_ALTERNATE.test(s), `${label}: alternate leaked — "${s}"`);
  }
}

// ── A fixture universe holding the owner's exact sightings ────────────────
// Proper nouns (Caesar l15, Italia l56) + annotated glosses (eques l32,
// cōnsilium's alternates) + plain common nouns, all noun-slot eligible, with
// 3sg verbs for the frames. Mirrors what the learned universe through lesson
// 56 actually contains.
const fixtureWords: VocabularyItem[] = [
  { latin: "Caesar", english: "Caesar", pronunciation: "CHAY-zar", gender: "m.", type: "3rd decl." },
  { latin: "Gallia", english: "Gaul", pronunciation: "GAHL-lee-ah", gender: "f.", type: "1st decl." },
  { latin: "Italia", english: "Italy", pronunciation: "ee-TAH-lee-ah", gender: "f.", type: "1st decl." },
  { latin: "Deus", english: "God", pronunciation: "DAY-oos", gender: "m.", type: "2nd decl." },
  { latin: "eques", english: "horseman (pl., cavalry)", pronunciation: "EH-kwes", gender: "m.", type: "3rd decl." },
  { latin: "cōnsilium", english: "plan, counsel", pronunciation: "kohn-SIL-ee-oom", gender: "n.", type: "2nd decl." },
  { latin: "poēta", english: "poet", pronunciation: "poh-AY-tah", gender: "m.", type: "1st decl." },
  { latin: "signum", english: "sign", pronunciation: "SEE-nyoom", gender: "n.", type: "2nd decl." },
  { latin: "orat", english: "he/she prays", type: "verb" },
  { latin: "audīvit", english: "he/she heard", type: "verb" },
];

function fixtureLesson(id: number): Lesson {
  return {
    id,
    title: "Fixture",
    concept: "fixture",
    exercises: [],
    vocabulary: fixtureWords,
  };
}

const fixtureLessons: Lesson[] = [fixtureLesson(1)];
function fixtureUniverse(): LearnedUniverse {
  return buildLearnedUniverse({
    lessons: fixtureLessons,
    completedLessonIds: [1],
    currentLessonId: 1,
  });
}

// ── 1. translationGen: single sentences (bugs 5 + 6) ──────────────────────

test("translationGen: no article on proper nouns, no annotations (L→E)", () => {
  const items = generateTranslationExercises({
    universe: fixtureUniverse(),
    lesson: fixtureLesson(1),
    count: 60,
    direction: "latin-to-english",
    seed: "hygiene|l2e",
    frames: STARTER_FRAMES,
  });
  ok(items.length >= 20, `expected a full generation, got ${items.length}`);
  for (const it of items) assertHygiene(displayStrings(it), "translationGen L→E");
  // The generator must actually have exercised proper-noun slots (the
  // fixture universe is mostly proper nouns).
  ok(
    items.some((it) => /Caesar|Italy|Gaul|God/i.test(it.answer)),
    "expected proper-noun fillers in the generation",
  );
});

test("translationGen: same hygiene on E→L prompts built from glosses", () => {
  const items = generateTranslationExercises({
    universe: fixtureUniverse(),
    lesson: fixtureLesson(1),
    count: 60,
    direction: "english-to-latin",
    seed: "hygiene|e2l",
    frames: STARTER_FRAMES,
  });
  ok(items.length >= 20, `expected a full generation, got ${items.length}`);
  for (const it of items) assertHygiene(displayStrings(it), "translationGen E→L");
});

test("translationGen: the bug-6 shape renders clean ('Italia et poēta sunt')", () => {
  // Deterministic: the et-sunt frame over the fixture with a frozen seed.
  const etFrame = STARTER_FRAMES.filter((f) => f.id === "et-sunt-any-decl");
  const items = generateTranslationExercises({
    universe: fixtureUniverse(),
    lesson: fixtureLesson(1),
    count: 30,
    direction: "latin-to-english",
    seed: "hygiene|etsunt",
    frames: etFrame,
  });
  ok(items.length > 0, "expected et-sunt items");
  for (const it of items) {
    ok(!/\bthe\s+(Italy|Caesar|Gaul|God)\b/i.test(it.answer), `article leak: ${it.answer}`);
    ok(!/\((?:pl)/i.test(it.answer), `annotation leak: ${it.answer}`);
  }
});

// ── 2. translationGen: compound passages (bug 7) ──────────────────────────

test("generateCompoundExercises: passage prompts carry no annotations or articles", () => {
  const items = generateCompoundExercises({
    universe: fixtureUniverse(),
    lesson: fixtureLesson(1),
    count: 40,
    direction: "latin-to-english",
    seed: "hygiene|compound",
  });
  ok(items.length >= 10, `expected compound items, got ${items.length}`);
  for (const it of items) assertHygiene(displayStrings(it), "compound L→E");

  const e2l = generateCompoundExercises({
    universe: fixtureUniverse(),
    lesson: fixtureLesson(1),
    count: 40,
    direction: "english-to-latin",
    seed: "hygiene|compound-e2l",
  });
  for (const it of e2l) assertHygiene(displayStrings(it), "compound E→L");
});

// ── 3. fallback builders: vocab MC + matching surfaces ────────────────────

test("fallbackGenerator: vocab MC options and prompts are annotation-free", () => {
  const lesson: Lesson = {
    ...fixtureLesson(2),
    exercises: [],
  };
  const items = generateFallbackExercises(lesson, 24, "mc", "latin", undefined, "hygiene|mc");
  ok(items.length === 24, "expected the full count");
  for (const ex of items) {
    if (ex.type === "multiple-choice") {
      assertHygiene(displayStrings(ex), "fallback MC");
    }
  }
});

test("fallbackGenerator: matching pair rights are annotation-free and unique", () => {
  const lesson: Lesson = { ...fixtureLesson(3), exercises: [] };
  const items = generateFallbackExercises(lesson, 24, "mixed", "latin", undefined, "hygiene|match");
  let sawMatching = false;
  for (const ex of items) {
    if (ex.type === "matching") {
      sawMatching = true;
      assertHygiene(displayStrings(ex), "fallback matching");
      const rights = (ex.pairs ?? []).map((p) => p.right);
      ok(new Set(rights).size === rights.length, `duplicate pair rights: ${rights.join(", ")}`);
    }
  }
  ok(sawMatching, "expected at least one matching item");
});

// ── 4. the unit-review composer (real data) ───────────────────────────────

test("composeUnitReview: vocab items are annotation-free over the real Book 1", () => {
  const completed = new Set<number>([15, 32, 56]);
  const progress: LessonProgress[] = [...completed].map((id) => ({
    lessonId: id,
    completed: true,
  })) as LessonProgress[];
  const universe = buildLearnedUniverse({
    lessons: latinLessons,
    completedLessonIds: [...completed],
    currentLessonId: 56,
  });
  const unit = {
    unitNumber: 99,
    title: "Hygiene fixture",
    lessonIds: [...completed],
    focusTopicIds: [],
  };
  const items = composeUnitReview({
    unit,
    lessons: latinLessons,
    universe,
    progress,
    seed: "hygiene|review",
  });
  ok(items.length > 0, "expected review items");
  let sawVocab = false;
  for (const item of items) {
    if (!item.conceptId.startsWith("vocab:")) continue; // grammar/anchor lanes carry authored text
    sawVocab = true;
    assertHygiene(
      displayStrings({
        prompt: item.prompt,
        answer: item.expected,
        acceptableAnswers: (item as { acceptableAnswers?: string[] }).acceptableAnswers,
        options: (item as { options?: string[] }).options,
        explanation: (item as { explanation?: string }).explanation,
        pairs: (item as { pairs?: { left: string; right: string }[] }).pairs,
      }),
      "unit review",
    );
  }
  ok(sawVocab, "expected vocab items in the review");
});

console.log(`\nglossPromptHygiene.test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

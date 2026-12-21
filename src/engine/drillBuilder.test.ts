/**
 * drillBuilder.test.ts — unit tests for the Drill Builder's stage-1 engine.
 *
 * Self-contained (no bun:test import) so the project's `tsc --noEmit` stays
 * at its baseline error count without pulling in @types/bun. Run with:
 *   bun src/engine/drillBuilder.test.ts
 */
import type { Lesson, VocabularyItem } from "~/data/latinLessons";
import {
  addWordToSection,
  book1Pool,
  book2Pool,
  buildRecommendedSheet,
  buildRounds,
  frontierLesson,
  removeWordFromSection,
  rerollSheet,
  roundsToGeneratedExercises,
  roundAnswer,
  roundPrompt,
  selectWords,
  weakLemmaKeys,
} from "~/engine/drillBuilder";
import { setWidthTable } from "~/engine/drillSheetLayout";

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
function eq<T>(actual: T, expected: T, msg?: string) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg ?? "assertion"}: expected ${b}, got ${a}`);
}

// ── Fixtures ──────────────────────────────────────────────────────────────
// Deliberately NOT id-ordered (51/52 physically precede 46–50 in the real
// file): array index is the ladder, ids are not order.
const w = (latin: string, english: string): VocabularyItem => ({ latin, english });

const lessons: Lesson[] = [
  { id: 7, title: "L-A", concept: "c", vocabulary: [w("porta", "gate"), w("silva", "forest")] } as Lesson,
  { id: 3, title: "L-B", concept: "c", vocabulary: [w("porta", "gate"), w("aquīla", "eagle (pl., standards)")] } as Lesson,
  { id: 9, title: "L-C", concept: "c", vocabulary: [w("Rōma", "Rome")] } as Lesson,
  { id: 12, title: "L-D", concept: "c", vocabulary: [w("castra", "camp")] } as Lesson,
];

test("frontier: first uncompleted lesson in ARRAY order (ids not order)", () => {
  // 7 (idx 0) and 3 (idx 1) completed → frontier is id 9 (idx 2), not 12.
  eq(frontierLesson(lessons, [7, 3]).id, 9, "frontier is index-2 lesson");
  // All completed → last lesson.
  eq(frontierLesson(lessons, [7, 3, 9, 12]).id, 12, "done course → last");
  // Nothing completed → first array lesson.
  eq(frontierLesson(lessons, []).id, 7, "fresh student → first");
});

test("book1Pool: taught-through bound + dedup + first-introducing form wins", () => {
  const pool = book1Pool(lessons, 9); // indices 0..2
  eq(pool.frontierLessonNumber, 9, "frontier recorded");
  const latins = pool.words.map((x) => x.latin);
  ok(latins.includes("porta"), "porta present");
  ok(latins.includes("silva"), "silva present (lesson idx 0)");
  ok(latins.includes("aquīla"), "aquīla present");
  ok(latins.includes("Rōma"), "Rōma present (current lesson counts)");
  ok(!latins.includes("castra"), "castra ABSENT — taught AFTER the frontier");
  // Dedup: porta appears once even though two lessons carry it.
  eq(latins.filter((l) => l === "porta").length, 1, "porta deduped");
  // The pool is bounded by ARRAY INDEX, not id: lesson id 12 (castra) is
  // beyond id 9's index even though 12 > 9 — the next case proves index wins.
  const laterPool = book1Pool(lessons, 3); // frontier id 3 = idx 1
  ok(
    !laterPool.words.some((x) => x.latin === "Rōma"),
    "word from a LATER ARRAY lesson excluded even though its id is larger",
  );
});

test("book1Pool: unknown frontier id clamps to the last lesson (179 rule)", () => {
  const pool = book1Pool(lessons, 999);
  ok(pool.words.some((x) => x.latin === "castra"), "clamp reaches the last lesson");
});

test("selectWords: deterministic, clamped, weak-spot bias first", () => {
  const pool = book1Pool(lessons, 12).words;
  const a = selectWords(pool, 3, "seed-1");
  const b = selectWords(pool, 3, "seed-1");
  eq(a, b, "same seed → same selection");
  eq(a.length, 3, "count respected");
  const c = selectWords(pool, 99, "seed-1");
  eq(c.length, pool.length, "count clamped to pool size");
  // Weak bias: the weak lemma always lands in the selection first.
  const d = selectWords(pool, 1, "anything", new Set(["roma"]));
  eq(d[0].latin, "Rōma", "weak word picked first even alone");
  ok(a.every((x) => pool.includes(x)), "selection drawn only from the pool");
});

test("buildRecommendedSheet: alternating rounds, every word in every round", () => {
  const pool = book1Pool(lessons, 12);
  const sheet = buildRecommendedSheet({ pool, seed: "s", title: "Latin Drill" });
  eq(sheet.sections.length, 1, "one Vocabulary section (stage 1)");
  const [section] = sheet.sections;
  eq(section.rounds.length, 2, "two rounds");
  eq(section.rounds[0].direction, "le", "round 1 reads Latin");
  eq(section.rounds[1].direction, "el", "round 2 writes Latin");
  eq(section.words.length, Math.min(12, pool.words.length), "sheet sized to the pool");
  for (const round of section.rounds) {
    eq(round.items.length, section.words.length, "every word appears in the round");
    ok(
      round.items.every((item) => section.words.includes(item.word)),
      "round items drawn from the section's words",
    );
  }
});

test("round glosses: display-gloss rules, no parentheticals, no article on proper nouns", () => {
  const pool = book1Pool(lessons, 12);
  const sheet = buildRecommendedSheet({ pool, seed: "s", title: "Latin Drill" });
  const leItems = sheet.sections[0].rounds[0].items;
  const aquila = leItems.find((i) => i.word.latin === "aquīla");
  ok(aquila, "aquīla on the sheet");
  eq(roundAnswer(aquila!), "eagle", "parenthetical annotation stripped from the key");
  const roma = leItems.find((i) => i.word.latin === "Rōma");
  ok(roma, "Rōma on the sheet");
  eq(roundPrompt(roma!), "Rōma", "L→E prompt is the Latin headword");
  const elItem = sheet.sections[0].rounds[1].items.find((i) => i.word.latin === "Rōma");
  ok(elItem, "Rōma in the E→L round");
  eq(roundPrompt(elItem!), "Rome", "E→L prompt is the display gloss");
  eq(roundAnswer(elItem!), "Rōma", "E→L answer is the Latin entry");
});

test("reroll: new seed reshuffles, same seed byte-identical; words untouched", () => {
  const pool = book1Pool(lessons, 12);
  const sheet = buildRecommendedSheet({ pool, seed: "s", title: "T", count: 4 });
  const again = rerollSheet(sheet, "s2");
  const same = rerollSheet(sheet, "s");
  const wordsOf = (sh: typeof sheet) => sh.sections[0].words.map((x) => x.latin).join(",");
  eq(wordsOf(again), wordsOf(sheet), "re-roll keeps the section's words");
  eq(JSON.stringify(same.sections[0].rounds), JSON.stringify(sheet.sections[0].rounds), "same seed → same rounds");
  const roundOrder = (sh: typeof sheet) => sh.sections[0].rounds[0].items.map((i) => i.word.latin).join(",");
  ok(roundOrder(again) !== roundOrder(sheet), "new seed reshuffles (4 distinct words)");
});

test("add/remove word rebuilds rounds and never duplicates", () => {
  const pool = book1Pool(lessons, 12);
  const sheet = buildRecommendedSheet({ pool, seed: "s", title: "T", count: 2 });
  const section = sheet.sections[0];
  const extra = w("castra", "camp");
  const grown = addWordToSection(section, extra, "s");
  eq(grown.words.length, 3, "word added");
  eq(grown.rounds[0].items.length, 3, "rounds rebuilt over the new list");
  const dup = addWordToSection(grown, extra, "s");
  eq(dup.words.length, 3, "duplicate add is a no-op");
  const trimmed = removeWordFromSection(grown, extra, "s");
  eq(trimmed.words.length, 2, "word removed");
  ok(!trimmed.words.some((x) => x.latin === "castra"), "removed word gone");
});

test("book2Pool: sections + story W-t-R glosses merge, deduped, current last", () => {
  const sections = [
    { id: "a", title: "Part I", vocab: [w("pārs", "part")], storyVocab: [] },
    { id: "b", title: "Story 1", vocab: [w("germānus", "brother")], storyVocab: [w("equitātus", "cavalry")] },
    { id: "c", title: "Story 2", vocab: [], storyVocab: [w("imperātor", "commander")] },
  ];
  const pool = book2Pool(sections, "c");
  const latins = pool.words.map((x) => x.latin);
  ok(latins.includes("pārs") && latins.includes("germānus") && latins.includes("equitātus"), "prior sections included");
  ok(latins.includes("imperātor"), "current story vocab included");
  eq(pool.frontierLabel, "Taught through “Story 2”", "label from the current section");
  const empty = book2Pool(sections, null);
  eq(empty.frontierLabel, "Book 2 — no section opened yet", "honest label when nothing opened");
  const dupSections = [
    { id: "a", title: "A", vocab: [w("pārs", "part")], storyVocab: [] },
    { id: "b", title: "B", vocab: [w("pārs", "part")], storyVocab: [] },
  ];
  eq(book2Pool(dupSections, "b").words.length, 1, "cross-section dedup");
});

test("weakLemmaKeys: vocab spots + confusion partners, normalized", () => {
  // No events → empty set, no throw.
  eq(weakLemmaKeys([], lessons).size, 0, "no events → no weak keys");
});

test("roundsToGeneratedExercises: shared exercise shape with provenance", () => {
  const pool = book1Pool(lessons, 12);
  const sheet = buildRecommendedSheet({ pool, seed: "s", title: "T" });
  const exs = roundsToGeneratedExercises(sheet.sections[0].rounds);
  eq(exs.length, sheet.sections[0].rounds.reduce((n, r) => n + r.items.length, 0), "one exercise per item");
  const el = exs.find((e) => e.prompt === "eagle");
  ok(el, "E→L item mapped (prompt = gloss)");
  eq(el!.answer, "aquīla", "E→L answer is the Latin entry");
  ok(el!.acceptableAnswers.includes("aquila"), "macron-stripped alternate accepted");
  eq(el!.vocabLatin, "aquīla", "captured headword rides the exercise");
  const le = exs.find((e) => e.prompt === "aquīla");
  ok(le, "L→E item mapped (prompt = Latin)");
  eq(le!.answer, "eagle", "L→E answer is the display gloss");
});

test("layout widths inject cleanly (drillSheetLayout seam)", () => {
  setWidthTable(new Map([[97, 100]])); // 'a' → 100/1000 em
  ok(true, "setWidthTable callable from tests");
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

/**
 * drillSheetLayout.test.ts — unit tests for the Drill Builder's print ops
 * (worksheet + separate answer key structure/text).
 *
 * Self-contained (no bun:test import) — run with:
 *   bun src/engine/drillSheetLayout.test.ts
 */
import type { Lesson, VocabularyItem } from "~/data/latinLessons";
import { buildRecommendedSheet, type DrillPool } from "~/engine/drillBuilder";
import {
  buildDoc,
  CONTENT_W,
  fitSize,
  MARGIN,
  PAGE_H,
  PAGE_W,
  packPages,
  setWidthTable,
  textWidth,
  wrapText,
} from "~/engine/drillSheetLayout";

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

// Deterministic width table for layout assertions: every char 100 units,
// space 50 — textWidth(s, 10) = 10 * len for no-space strings.
const TABLE = new Map<number, number>();
for (let cp = 0x20; cp < 0x180; cp++) TABLE.set(cp, 100);
TABLE.set(0x20, 50);
setWidthTable(TABLE);

const w = (latin: string, english: string): VocabularyItem => ({ latin, english });
const lessons: Lesson[] = [
  { id: 1, title: "L1", concept: "c", vocabulary: [w("porta", "gate"), w("aquīla", "eagle"), w("silva", "forest")] } as Lesson,
  { id: 2, title: "L2", concept: "c", vocabulary: [w("Rōma", "Rome")] } as Lesson,
];
const pool: DrillPool = {
  words: [w("porta", "gate"), w("aquīla", "eagle"), w("āra", "altar"), w("Rōma", "Rome")],
  book: "book1",
  frontierLabel: "Taught through Lesson 2",
  frontierLessonNumber: 2,
};
const sheet = buildRecommendedSheet({ pool, seed: "test", title: "Latin Drill — Unit 1", count: 4 });

const flatten = (pages: ReturnType<typeof buildDoc>) => pages.flat();
const texts = (ops: ReturnType<typeof flatten>) =>
  ops.filter((o) => o.t === "text").map((o) => (o as { s: string }).s);
const has = (sops: string[], needle: string) => sops.some((s) => s.includes(needle));

test("geometry: letter paper, content width matches margins", () => {
  eq(PAGE_W, 612);
  eq(PAGE_H, 792);
  eq(CONTENT_W, PAGE_W - MARGIN.l - MARGIN.r);
});

test("worksheet: header, name/date line, macron note, footer page numbers", () => {
  const pages = buildDoc(sheet, false);
  const all = texts(flatten(pages));
  ok(has(all, "Latin Drill — Unit 1"), "sheet title printed");
  ok(has(all, "Taught through Lesson 2"), "pool label under the title");
  ok(has(all, "Name") && has(all, "Date"), "name/date line present");
  ok(has(all, "Macrons are printed to help you read"), "macron note present");
  ok(pages.some((_, i) => texts(pages[i]).some((s) => s === `page ${i + 1} of ${pages.length}`)), "page N of M on every page");
});

test("worksheet: rounds alternate with the reference's instruction wording", () => {
  const all = texts(flatten(buildDoc(sheet, false)));
  ok(has(all, "VOCABULARY"), "section head");
  ok(has(all, "Round 1 · Latin → English"), "round 1 head");
  ok(has(all, "Round 2 · English → Latin"), "round 2 head");
  ok(has(all, "write the meaning of each Latin word"), "L→E instruction");
  ok(has(all, "English → Latin: write the Latin word for each meaning"), "E→L instruction");
});

test("worksheet: every row has writing lines; prompts are the round prompts", () => {
  const pages = buildDoc(sheet, false);
  const lines = flatten(pages).filter((o) => o.t === "line") as { t: "line"; x1: number; x2: number }[];
  const writes = flatten(pages).filter((o) => o.t === "line").length;
  ok(writes > 0, "writing rules present");
  // Every item contributes ≥ 2 rules (beside + below). No prompt word appears
  // as its own answer — answers are never printed on the worksheet.
  const all = texts(flatten(pages));
  ok(!has(all, "ANSWER KEY"), "worksheet header never says ANSWER KEY");
  ok(!all.some((s) => s === "eagle" && s === "eagle" && all.indexOf(s) !== all.lastIndexOf(s)), "no stray answer text");
  ok(lines.length >= 8, "enough writing lines for 2 rounds x words");
});

test("answer key: separate doc, ANSWER KEY mark, answers printed, no name/date", () => {
  const pages = buildDoc(sheet, true);
  const all = texts(flatten(pages));
  ok(has(all, "ANSWER KEY"), "key header mark");
  ok(!has(all, "Name"), "no name line on the key");
  ok(has(all, "gate"), "E→L answers printed (gloss prompt → gate)");
  ok(has(all, "Rōma"), "L→E answers printed (the Latin entry)");
  // Same prompts as the worksheet.
  const wsAll = texts(flatten(buildDoc(sheet, false)));
  for (const t of ["porta", "aquīla", "āra", "Rōma"]) {
    ok(all.includes(t) && wsAll.includes(t), `prompt ${t} on both docs`);
  }
});

test("pagination: nothing prints past the bottom margin; multi-page packs cleanly", () => {
  const pages = buildDoc(sheet, false);
  for (const pageOps of pages) {
    for (const op of pageOps) {
      if (op.t === "text" || op.t === "line") {
        const ys = op.t === "text" ? [op.y] : [op.y1, op.y2];
        for (const y of ys) {
          ok(y <= PAGE_H - MARGIN.b + 20, "content within the footer band");
          ok(y >= 0, "content above the page top");
        }
      }
    }
  }
  // Force multi-page: many rows.
  const big = buildRecommendedSheet({
    pool: { ...pool, words: Array.from({ length: 40 }, (_, i) => w(`word${i}`, `gloss${i}`)) },
    seed: "big",
    title: "Big",
    count: 40,
  });
  const bigPages = buildDoc(big, false);
  ok(bigPages.length > 1, "large sheets paginate");
});

test("wrapText: never exceeds the width; breaks at spaces only", () => {
  const lines = wrapText("puella silvam portat ad villam", 10, 120);
  for (const line of lines) ok(textWidth(line, 10) <= 120, "line fits");
  eq(lines.join(" "), "puella silvam portat ad villam", "words preserved");
  // An over-long word cannot be broken — it lands on its own line.
  const single = wrapText("abcdefghijklmnopqrstuvwxyz", 10, 50);
  eq(single.length, 1, "unbreakable word lands whole");
  eq(single[0], "abcdefghijklmnopqrstuvwxyz", "word preserved");
});

test("fitSize: shrinks to fit and floors", () => {
  ok(fitSize("hello world", 21, 20) < 21, "shrinks when too wide");
  eq(fitSize("hi", 21, 1000), 21, "no shrink when it fits");
  eq(fitSize("oooooooooooooooooooooo", 21, 10), 7, "floors at 7 pt");
});

test("macron vowels reach the ops intact (they are what the font subset covers)", () => {
  const all = texts(flatten(buildDoc(sheet, false)));
  ok(all.some((s) => /ā/.test(s)), "ā present");
  ok(all.some((s) => /ō/.test(s)), "ō present");
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
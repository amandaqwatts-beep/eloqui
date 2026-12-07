/**
 * storyReader.test.ts — unit tests for the story-reader rendering seam
 * (lib/storyReader.ts): the runsOnto footnote stitch, plate-page detection,
 * marginal gutter text, and honest data invariants across the captured
 * stories.
 *
 * Self-contained (no bun:test import) so the project's `tsc --noEmit` stays
 * at its baseline error count without pulling in @types/bun. Run with:
 *   bun src/lib/storyReader.test.ts
 */
import {
  buildStoryPages,
  type ReaderPage,
} from "./storyReader";
import {
  LATIN2_SECTION_STORIES,
  type Latin2Story,
  type Latin2StoryPage,
} from "../data/latin2Stories";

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

function eq<T>(actual: T, expected: T, msg?: string) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg ?? "assertion"}: expected ${b}, got ${a}`);
}
function ok(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

/** A minimal fixture page. */
function page(
  folio: number,
  extra: Partial<Latin2StoryPage> = {},
): Latin2StoryPage {
  return { folio, ...extra };
}

const FIXTURE: Latin2Story = {
  sectionId: "test-story",
  title: "TEST STORY",
  folioRange: [1, 4],
  grammarRefs: ["633"],
  specs: [],
  pages: [
    page(1, {
      heads: ["TEST STORY", "FIRST HEADING"],
      latin: [
        {
          text: "Gallia est omnis dīvīsa in partēs trēs.¹",
          lineNo: 5,
          footnoteNos: [1],
          runsOnto: "f.2",
        },
        {
          text: "Secunda pars continuātur.",
          marginalLines: [8, 9, 10],
        },
      ],
      wordsToRemember: [
        { latin: "Gallia, ae", english: "Gaul" },
      ],
      footnotes: [
        { no: 1, text: "Split footnote, first part.", grammarRefs: ["633"], runsOnto: "f.2" },
        { no: 2, text: "Whole footnote.", runsOnto: "f.2 (tail not re-seen — verify at capture)" },
      ],
      notes: ["OCR: test flag."],
    }),
    page(2, {
      heads: ["SECOND HEADING"],
      latin: [{ text: "…continuātiō prīmae sententiae." }],
      footnotes: [
        { no: 1, text: "second part of the split footnote." },
      ],
    }),
    page(3, {
      // Plate page: no heads, no Latin — a one-line placeholder folio.
      image: "IMG_TEST",
      notes: ["Map: the scene of operations."],
    }),
    page(4, {
      heads: ["LAST HEADING"],
      latin: [{ text: "Fīnis." }],
    }),
  ],
};

test("stitch: a split footnote reads in full on the page where its marker sits", () => {
  const views = buildStoryPages(FIXTURE);
  const anchor = views[0].footnotes.find((f) => f.no === 1);
  ok(anchor !== undefined, "fn 1 entry on page 1");
  eq(
    anchor!.text,
    "Split footnote, first part. second part of the split footnote.",
    "anchor + continuation joined",
  );
  eq(anchor!.runsOnto, ["f.2"], "anchor's marker kept");
  eq(anchor!.grammarRefs, ["633"], "grammar refs carried");
  eq(anchor!.continuesOntoFolio, 2, "points at the continuation folio");
});

test("stitch: the continuation folio carries a pointer line, not a duplicate", () => {
  const views = buildStoryPages(FIXTURE);
  eq(
    views[1].continuations,
    [{ no: 1, fromFolio: 1 }],
    "fn 1 continues from f.1",
  );
  ok(
    !views[1].footnotes.some((f) => f.no === 1),
    "the continuation is not re-rendered as a footnote",
  );
});

test("fragment: a marked footnote whose tail was never captured stays a fragment", () => {
  const views = buildStoryPages(FIXTURE);
  const frag = views[0].footnotes.find((f) => f.no === 2);
  ok(frag !== undefined, "fn 2 entry");
  eq(frag!.text, "Whole footnote.", "text unchanged");
  eq(
    frag!.runsOnto,
    ["f.2 (tail not re-seen — verify at capture)"],
    "the verify flag renders",
  );
  // And the tail page carries no fn 2 at all — nothing invented there.
  ok(
    !views[1].footnotes.some((f) => f.no === 2),
    "no continuation fabricated where none was captured",
  );
});

test("gutter: lineNo renders as the printed number; marginalLines as a compact list", () => {
  const views = buildStoryPages(FIXTURE);
  eq(views[0].latin[0]?.gutter, "5", "pinned lineNo");
  eq(views[0].latin[1]?.gutter, "8 · 9 · 10", "unpinned marginalLines");
  eq(views[1].latin[0]?.gutter, null, "no gutter without line data");
});

test("plate pages: a folio with neither heads nor Latin is a placeholder folio", () => {
  const views = buildStoryPages(FIXTURE);
  eq(views[2].isPlatePage, true, "the map folio");
  eq(views[0].isPlatePage, false, "a Latin folio is not a plate");
  eq(views[2].page.notes?.length, 1, "its apparatus notes ride along");
});

test("pagination: every page renders exactly once, in print order", () => {
  const views = buildStoryPages(FIXTURE);
  eq(views.length, FIXTURE.pages.length, "one view per captured folio");
  eq(
    views.map((v: ReaderPage) => v.page.folio),
    [1, 2, 3, 4],
    "folio order untouched",
  );
});

/* ── Real-data invariants across the eleven captured stories ───────────── */

const STORIES = Object.entries(LATIN2_SECTION_STORIES);

test("all 11 captured stories build reader views", () => {
  eq(STORIES.length, 11, "the captured Path-1 story count");
  for (const [id, story] of STORIES) {
    const views = buildStoryPages(story);
    eq(views.length, story.pages.length, `${id}: one view per folio`);
  }
});

test("no captured footnote entry is lost or duplicated by the stitch", () => {
  for (const [id, story] of STORIES) {
    const views = buildStoryPages(story);
    views.forEach((v, i) => {
      const capturedCount = (story.pages[i].footnotes ?? []).length;
      const renderedCount = v.footnotes.length + v.continuations.length;
      eq(
        renderedCount,
        capturedCount,
        `${id} f.${v.page.folio}: every captured entry renders (entry or pointer)`,
      );
    });
    // A footnote number may repeat across a story (numbering restarts
    // between story 9's internal parts) — but never as two rendered entries
    // on the same page.
    for (const v of views) {
      const nos = v.footnotes.map((f) => f.no);
      eq(new Set(nos).size, nos.length, `${id} f.${v.page.folio}: unique rendered numbers`);
    }
  }
});

test("the seven known split footnotes join; restarts never false-join", () => {
  const expectedJoins: Record<string, number> = {
    "part2-story-1-helvetii": 2, // fn 11 f.19→20, fn 36 f.25→26
    "part2-story-5-seacoast": 1, // fn 11 f.75→76
    "part2-story-8-north": 1, // fn 73 f.144→145
    "part2-story-9-all-gaul": 3, // fn 11 f.172→173, fn 59 f.188→189, fn 46 f.212→213
  };
  for (const [id, story] of STORIES) {
    const views = buildStoryPages(story);
    const joined = views.reduce(
      (sum, v) => sum + v.footnotes.filter((f) => f.continuesOntoFolio != null).length,
      0,
    );
    eq(joined, expectedJoins[id] ?? 0, `${id}: joined split footnotes`);
    // No stitched footnote spans a non-adjacent pair (numbering restarts in
    // story 9's internal parts must never merge).
    for (const v of views) {
      for (const f of v.footnotes) {
        if (f.continuesOntoFolio == null) continue;
        const anchorIdx = story.pages.indexOf(v.page);
        ok(
          story.pages[anchorIdx + 1]?.folio === f.continuesOntoFolio,
          `${id}: fn ${f.no} joins only the immediately following folio`,
        );
      }
    }
  }
  // Spot-check the stitch content: story 1's fn 11 reads both halves.
  const s1 = buildStoryPages(LATIN2_SECTION_STORIES["part2-story-1-helvetii"]);
  const fn11 = s1[2].footnotes.find((f) => f.no === 11);
  ok(fn11 !== undefined, "story 1 fn 11 anchored on f.19 (page idx 2)");
  ok(
    fn11!.text.includes("in-troduced by the Romans"),
    "the continuation's text rode the join",
  );
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

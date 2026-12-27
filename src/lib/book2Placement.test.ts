/**
 * book2Placement.test.ts — verification for Latin 2's own placement (owner
 * request 2026-12-27; scope design/latin2-placement-audio-scope-2026-12-27.md
 * steps 1–2).
 *
 * Covers: the pl2 probe bank's shape and grounding (16 spine sections × 2
 * questions, distinct id namespace, every item's correct index inside range),
 * the Book-2-only result key (never Book 1's), the adaptive engine's pure
 * search running over the Book-2 bank (16 units → ≤ 5 questions), and the
 * seeding helper (prior spine sections completed in book2Progress, the
 * placed-into section never marked, idempotent, unknown id a no-op).
 *
 * Self-contained (no bun:test import) so the project's `tsc --noEmit` stays
 * at its 7-error baseline. Run with:
 *   bun src/lib/book2Placement.test.ts
 */
import {
  LATIN2_PLACEMENT_PROBE_INDEX,
  LATIN2_PLACEMENT_RESULT_KEY,
  latin2PlacementProbes,
  latin2PlacementQuestions,
} from "~/data/latin2PlacementTest";
import { LATIN2_EXERCISES_SPINE } from "~/data/latin2";
import { latin2SectionLessonNumber } from "~/lib/latin2Sections";
import {
  BOOK2_PROGRESS_KEY,
  loadBook2Progress,
  seedBook2PlacementProgress,
  type StorageLike,
} from "~/lib/book2Progress";
import {
  applyUnitAnswer,
  maxSearchQuestions,
  nextProbeUnit,
  resultUnit,
  startUnitSearch,
} from "~/engine/placementSearch";
import { STORAGE_KEYS } from "~/engine/storage";

let pass = 0;
let fail = 0;
function ok(cond: boolean, label: string): void {
  if (cond) { pass++; console.log(`(pass) ${label}`); }
  else { fail++; console.log(`(FAIL) ${label}`); }
}

/** In-memory localStorage stub (house book2Progress pattern). */
function memoryStorage(initial?: Record<string, string>): StorageLike {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}

// ── 1. Result key: Book 2's own, never Book 1's ────────────────────
{
  // String-typed copies so the comparisons stay runtime checks (both keys are
  // literal types — a direct !== would be flagged TS2367, no-overlap).
  const book1Key: string = STORAGE_KEYS.PLACEMENT_RESULT;
  const book1Latin: string = `${STORAGE_KEYS.PLACEMENT_RESULT}-latin`;
  ok(LATIN2_PLACEMENT_RESULT_KEY === "verbum-placement-result-latin2",
    "Book 2 result key = verbum-placement-result-latin2");
  ok(LATIN2_PLACEMENT_RESULT_KEY !== book1Key,
    "Book 2 result key is NOT the shared PLACEMENT_RESULT base");
  ok(LATIN2_PLACEMENT_RESULT_KEY !== book1Latin,
    "Book 2 result key ≠ Book 1's verbum-placement-result-latin");
  ok(STORAGE_KEYS.PLACEMENT_RESULT_LATIN2 === LATIN2_PLACEMENT_RESULT_KEY,
    "STORAGE_KEYS lists the Book 2 key verbatim (clearAllData wipes it)");
}

// ── 2. Probe bank shape: 2 questions per spine section, pl2 namespace ──
{
  const spine = LATIN2_EXERCISES_SPINE.sectionIds;
  ok(spine.length === 16, `spine has 16 sections (got ${spine.length})`);
  ok(latin2PlacementQuestions.length === 32, `bank has 2 per section (got ${latin2PlacementQuestions.length})`);
  ok(latin2PlacementProbes.length === 16, `probe list has one per section (got ${latin2PlacementProbes.length})`);

  const byUnit = new Map<number, typeof latin2PlacementQuestions>();
  for (const q of latin2PlacementQuestions) {
    const m = /^pl2-(\d+)-(\d+)$/.exec(q.id);
    if (!m) { ok(false, `id off-namespace: ${q.id}`); continue; }
    const unit = Number(m[1]);
    const list = byUnit.get(unit) ?? [];
    list.push(q);
    byUnit.set(unit, list);
  }
  ok(byUnit.size === 16 && [...byUnit.keys()].every((u) => u >= 1 && u <= 16),
    "units 1–16, ids pl2-<unit>-<n> (pl2 namespace, disjoint from Book 1's p-)");
  ok([...byUnit.entries()].every(([, list]) => list.length === 2),
    "exactly 2 questions per section");
  ok(
    latin2PlacementQuestions.every(
      (q) => q.type === "multiple-choice" && q.options.length === 4 && q.correctIndex >= 0 && q.correctIndex < q.options.length && new Set(q.options).size === q.options.length && !!q.explanation,
    ),
    "every question: 4 unique options, correctIndex in range, an explanation (the captured-spec citation)",
  );
  ok(
    latin2PlacementQuestions.every((q) => /^pl2-/.test(q.id)) &&
      new Set(latin2PlacementQuestions.map((q) => q.id)).size === latin2PlacementQuestions.length,
    "all ids in the pl2 namespace, no duplicates",
  );
  // The probe pick: index n per unit, and the probe list = those picks in unit order.
  const probeIds = latin2PlacementProbes.map((q) => q.id);
  const expected = Object.keys(LATIN2_PLACEMENT_PROBE_INDEX).map(Number).sort((a, b) => a - b)
    .map((u) => `pl2-${u}-${LATIN2_PLACEMENT_PROBE_INDEX[u]}`);
  ok(JSON.stringify(probeIds) === JSON.stringify(expected),
    "probe list = the probe-index picks, in spine order");
  ok(
    latin2PlacementProbes.every((q) => q.level >= 1 && q.level <= 16),
    "every probe's level field names its spine section",
  );
}

// ── 3. Grounding spot-checks (captured-spec answers) ───────────────
{
  const answer = (id: string) => latin2PlacementQuestions.find((q) => q.id === id)?.options[latin2PlacementQuestions.find((q) => q.id === id)!.correctIndex];
  ok(answer("pl2-1-2") === "montium", "pl2-1-2: gen. pl. of mōns = montium (Ex. 1.20, §61)");
  ok(answer("pl2-2-2") === "genitive", "pl2-2-2: cupidus takes the genitive (Ex. 10.1)");
  ok(answer("pl2-3-2")?.startsWith("3rd pl. imperfect") === true, "pl2-3-2: capiēbant = imperfect (Ex. 13.A.3)");
  ok(answer("pl2-4-2")?.startsWith("present subjunctive") === true, "pl2-4-2: pācet = subjunctive (Ex. 19.3)");
  ok(answer("pl2-5-2")?.startsWith("imperfect subjunctive") === true, "pl2-5-2: esset = imperfect subj. (Ex. 26.A.3)");
  ok(answer("pl2-6-1") === "mihi", "pl2-6-1: dative of ego = mihi (Ex. 32.1)");
  ok(answer("pl2-7-2")?.startsWith("they are being hurled down") === true, "pl2-7-2: dējiciuntur = passive (Ex. 42.A.1)");
  ok(answer("pl2-8-2") === "eō", "pl2-8-2: in eō itinere (Ex. 47.11)");
  ok(answer("pl2-9-2") === "quō", "pl2-9-2: quō + comparative = purpose (Ex. 52.3)");
  ok(answer("pl2-10-2") === "dative", "pl2-10-2: resistō + dative (Ex. 59.2)");
  ok(answer("pl2-11-2")?.startsWith("we were attacking") === true, "pl2-11-2: aggrediēbāmur deponent (Ex. 63.B.8)");
  ok(answer("pl2-12-2")?.startsWith("ablative of comparison") === true, "pl2-12-2: virtūte = abl. of comparison (Ex. 73.1)");
  ok(answer("pl2-13-2")?.includes("case comes from its own clause") === true, "pl2-13-2: relative agreement (Ex. 80/81)");
  ok(answer("pl2-14-2") === "pessimus", "pl2-14-2: superlative of malus = pessimus (Ex. 83.15)");
  ok(answer("pl2-15-2")?.includes("extent of time") === true, "pl2-15-2: quattuor hōrās = acc. of extent (Ex. 89.1)");
  ok(answer("pl2-16-2") === "breviter", "pl2-16-2: brevis → breviter (Ex. 93.2)");
}

// ── 4. The pure search runs over the Book-2 bank (16 units) ────────
{
  ok(maxSearchQuestions(16) === 5, "16 sections → at most 5 questions (⌈log₂ 16⌉ + 1)");
  // All-wrong: probes 8, 4, 2, 1 → boundary 1 (placed into spine section 1).
  let s = startUnitSearch(16);
  let steps = 0;
  while (nextProbeUnit(s) !== null && steps < 10) { s = applyUnitAnswer(s, false); steps++; }
  ok(resultUnit(s) === 1 && steps === 4, `all-wrong search converges to section 1 in 4 questions (got ${resultUnit(s)} in ${steps})`);
  // All-correct: 8, 12, 14, 15, 16 → past the end → allMastered (the 16th
  // unit is still probed while lo ≤ hi — the search's own bound, 5 max).
  s = startUnitSearch(16);
  steps = 0;
  while (nextProbeUnit(s) !== null && steps < 10) { s = applyUnitAnswer(s, true); steps++; }
  ok(resultUnit(s) === 17 && steps === 5, `all-correct search converges past section 16 in 5 questions (got ${resultUnit(s)} in ${steps})`);
  // Wrong at the mid probe only: 8 wrong → boundary 8 = placed into spine section 8.
  s = startUnitSearch(16);
  const firstProbe = nextProbeUnit(s)!;
  s = applyUnitAnswer(s, false); // wrong at 8
  s = applyUnitAnswer(s, true);  // correct at 4
  s = applyUnitAnswer(s, true);  // correct at 6
  s = applyUnitAnswer(s, true);  // correct at 7
  ok(firstProbe === 8 && resultUnit(s) === 8, `mid-probe wrong search: first probe 8, boundary 8 (got ${resultUnit(s)})`);
}

// ── 5. Seeding: prior spine sections completed, placed-into not ────
{
  const spine = LATIN2_EXERCISES_SPINE.sectionIds;
  // Placed into section 5 → sections 1–4 completed, 5 not, resume = 5.
  {
    const store = memoryStorage();
    const next = seedBook2PlacementProgress(spine[4], store);
    const completed = new Set(next.completedSectionIds);
    ok(completed.size === 4, `placed at Lesson 5 seeds exactly 4 (got ${completed.size})`);
    ok(spine.slice(0, 4).every((id) => completed.has(id)), "sections 1–4 completed");
    ok(!completed.has(spine[4]), "the placed-into section is NOT marked (starts fresh)");
    ok(next.lastSectionId === spine[4], "resume seam points at the placed-into section");
    const reloaded = loadBook2Progress(store);
    ok(reloaded.completedSectionIds.length === 4 && reloaded.lastSectionId === spine[4], "seeding persisted to eloqui:latin2:progress");
  }
  // Placed into section 1 → nothing completed, resume = 1.
  {
    const next = seedBook2PlacementProgress(spine[0], memoryStorage());
    ok(next.completedSectionIds.length === 0 && next.lastSectionId === spine[0], "placed at Lesson 1: nothing seeded, resume = Lesson 1");
  }
  // Placed into section 16 → 15 completed.
  {
    const next = seedBook2PlacementProgress(spine[15], memoryStorage());
    ok(next.completedSectionIds.length === 15, `placed at Lesson 16 seeds 15 (got ${next.completedSectionIds.length})`);
  }
  // Idempotent + preserves the path choice and existing completions.
  {
    const store = memoryStorage({
      [BOOK2_PROGRESS_KEY]: JSON.stringify({
        path: "caesar",
        completedSectionIds: ["part4-l01-nouns-sum"],
        lastSectionId: "part2-story-3-belgians",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    });
    const first = seedBook2PlacementProgress(spine[3], store); // place at Lesson 4 → 1–3
    ok(first.path === "caesar", "path choice preserved");
    ok(first.completedSectionIds.includes("part4-l01-nouns-sum"), "pre-existing completion preserved");
    ok(first.completedSectionIds.filter((id) => id.startsWith("part4-l")).length === 3, "sections 1–3 completed (1 pre-existing + 2 new)");
    const again = seedBook2PlacementProgress(spine[3], store);
    ok(again.completedSectionIds.length === first.completedSectionIds.length && again.lastSectionId === spine[3], "re-run is idempotent");
    const reloaded = loadBook2Progress(store);
    ok(
      reloaded.path === first.path &&
        reloaded.lastSectionId === first.lastSectionId &&
        JSON.stringify(reloaded.completedSectionIds) === JSON.stringify(first.completedSectionIds),
      "storage round-trips the seeded record (path, resume, completions)",
    );
  }
  // Unknown / non-spine id → no-op (never fabricate).
  {
    const store = memoryStorage();
    const next = seedBook2PlacementProgress("part4-l20-aci", store); // captured ladder, NOT spine
    ok(next.completedSectionIds.length === 0 && next.lastSectionId === null, "a non-spine section id is a no-op");
    const next2 = seedBook2PlacementProgress("not-a-section", store);
    ok(next2.completedSectionIds.length === 0 && next2.lastSectionId === null, "an unknown id is a no-op");
  }
}

// ── 6. Probe↔spine alignment: unit i ↔ spine section i ────────────
{
  const spine = LATIN2_EXERCISES_SPINE.sectionIds;
  const numbers = spine.map((id) => latin2SectionLessonNumber(id));
  ok(
    numbers.every((n) => n !== null) && numbers[0] === 1 && numbers[15] === 16 &&
      numbers.every((n, i) => n === i + 1),
    "spine order = Part IV Lessons 1–16 (probe unit i = spine section i)",
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);

/**
 * latin2Audio.test.ts — engine/lib verification for the placement-audio scope
 * (2026-12-27, step 3: "audio follows the placed position"):
 *
 *   • buildLatin2AudioLessons — the 16 captured spine sections composed as
 *     vocab-bearing pseudo-Lessons in spine order, whose cumulative prefix IS
 *     latin2SpineVocabThrough (the scope's stated Book-2 pool source).
 *   • latin2AudioFrontierSectionId — the "current-or-last" spine section the
 *     Book-2 audio pools play through: furthest of (last-opened spine section,
 *     furthest completed spine section), spine[0] when neither; stories never
 *     move or regress the frontier; unknown ids ignored.
 *
 * Self-contained (no bun:test import) so the project's `tsc --noEmit` stays
 * at its baseline. Run with: bun src/lib/latin2Audio.test.ts
 */
import { LATIN2_EXERCISES_SPINE, LATIN2_SECTION_VOCAB } from "~/data/latin2";
import {
  buildLatin2AudioLessons,
  latin2SectionLessonId,
} from "~/lib/latin2Sections";
import { latin2SpineVocabThrough } from "~/engine/latin2SectionSpecs";
import {
  latin2AudioFrontierSectionId,
  seedBook2PlacementProgress,
  type Latin2PathProgress,
  type StorageLike,
} from "~/lib/book2Progress";

let pass = 0;
let fail = 0;
function ok(cond: boolean, label: string): void {
  if (cond) { pass++; console.log(`(pass) ${label}`); }
  else { fail++; console.log(`(FAIL) ${label}`); }
}

const spine = LATIN2_EXERCISES_SPINE.sectionIds;

// ── buildLatin2AudioLessons ──────────────────────────────────────────────
const audio = buildLatin2AudioLessons();
ok(audio.length === spine.length, `audio lessons cover the whole spine (${audio.length}/${spine.length})`);
ok(
  audio.every((l, i) => l.id === latin2SectionLessonId(spine[i])),
  "audio lesson i is spine section i (id order)",
);
ok(
  audio.every((l) => (l.vocabulary ?? []).length > 0),
  "every audio lesson carries its section's printed vocab",
);
ok(
  audio.every((l, i) => l.vocabulary?.[0]?.latin === LATIN2_SECTION_VOCAB[spine[i]]?.[0]?.latin),
  "audio lesson vocab is the section's own vocab (verbatim, not invented)",
);
// The scope's pool source: cumulative prefix == latin2SpineVocabThrough.
{
  const at = Math.min(9, spine.length - 1);
  const through = latin2SpineVocabThrough(spine[at]);
  const prefix = audio.slice(0, at + 1).flatMap((l) => l.vocabulary ?? []);
  ok(
    prefix.length === through.sectionVocab.length + through.priorVocab.length &&
      prefix.every((v, i) => v.latin === [...through.priorVocab, ...through.sectionVocab][i].latin),
    `audio prefix through section ${at + 1} equals latin2SpineVocabThrough`,
  );
}

// ── latin2AudioFrontierSectionId ─────────────────────────────────────────
const emptyProgress: Latin2PathProgress = {
  path: null,
  completedSectionIds: [],
  lastSectionId: null,
  updatedAt: null,
};
ok(
  latin2AudioFrontierSectionId(emptyProgress) === spine[0],
  "no progress → the book's own beginning (spine[0])",
);

// Placement seeding: completed = everything before, last = placed-into →
// the frontier IS the placed-into section (the owner's "where I actually am").
{
  const stub: StorageLike = {
    getItem: () => null,
    setItem: () => {},
  };
  const placed = seedBook2PlacementProgress(spine[9], stub);
  ok(
    latin2AudioFrontierSectionId(placed) === spine[9],
    "placed into spine[10] → frontier = spine[10] (the placed-into section)",
  );
  ok(
    placed.completedSectionIds.length === 9,
    "placement seeding marked exactly the 9 sections before it",
  );
}

// Last-open further than completion: opening a section (never marked done)
// moves the frontier WITH the student.
{
  const p: Latin2PathProgress = {
    ...emptyProgress,
    completedSectionIds: [spine[0], spine[1]],
    lastSectionId: spine[5],
  };
  ok(latin2AudioFrontierSectionId(p) === spine[5], "last-opened spine section is the current frontier");
}

// A story last-open neither advances nor regresses the frontier: the Exercises
// spine runs simultaneous with the reading; the furthest completed spine
// section stands.
{
  const p: Latin2PathProgress = {
    ...emptyProgress,
    completedSectionIds: [spine[0], spine[1], spine[2]],
    lastSectionId: "part2-story-1",
  };
  ok(
    latin2AudioFrontierSectionId(p) === spine[2],
    "story last-open → frontier stays at the furthest completed spine section",
  );
}

// Unknown / non-spine ids are ignored (never fabricate a position).
{
  const p: Latin2PathProgress = {
    ...emptyProgress,
    completedSectionIds: ["garbage-id"],
    lastSectionId: "also-garbage",
  };
  ok(latin2AudioFrontierSectionId(p) === spine[0], "unknown ids ignored → beginning");
}

// Out-of-order completed ids: position comes from spine order, never insert order.
{
  const p: Latin2PathProgress = {
    ...emptyProgress,
    completedSectionIds: [spine[7], spine[2]],
    lastSectionId: null,
  };
  ok(latin2AudioFrontierSectionId(p) === spine[7], "furthest in BOOK order wins (id order never used)");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);

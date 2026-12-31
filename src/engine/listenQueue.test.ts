/**
 * listenQueue.test.ts — REGRESSION SUITE for the owner 12-27/28 Listen
 * toggles (latin2-placement-audio-scope-2026-12-27.md "Owner answers").
 *
 * The three controls change ONLY the order entries play in:
 *   (1) alternateEnglishLatin — E L E L across repeat cycles vs today's
 *       block order (Latin×N then English×N);
 *   (2) englishFirst — which language leads, BOTH modes;
 *   (3) includeEnglish — upstream: a unit without `english` is Latin-only.
 *
 * Defaults (alternate OFF, English first OFF) must reproduce today's exact
 * playback shape — L L L E E E with cycle counts [1,2,3,1,2,3] — so the
 * screens' behavior is unchanged until the owner touches a toggle.
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its
 * 7-error baseline. Run with:
 *   bun src/engine/listenQueue.test.ts
 */

import { expandListenQueue, listenShuffleWeights, shuffleListenQueue, type ListenUnit } from "~/engine/listenQueue";
import { hashString, mulberry32 } from "~/engine/seededRandom";

let passed = 0;
let failed = 0;

function check(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error(`(FAIL) ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function sig(items: { text: string; language: string }[]): string {
  return items.map((i) => `${i.text}:${i.language[0].toUpperCase()}`).join(" ");
}

const WORD: ListenUnit = { latin: "portam", english: "gate" };
const LONE: ListenUnit = { latin: "sailor" };

// ── Defaults = today's block order, Latin leads ─────────────────────────
const def = expandListenQueue([WORD], { repeatEach: 3 });
check("default order is Latin×3 then English×3", sig(def.items) === "portam:L portam:L portam:L gate:E gate:E gate:E", sig(def.items));
check("default cycles are [1,2,3,1,2,3]", JSON.stringify(def.cycles) === "[1,2,3,1,2,3]", JSON.stringify(def.cycles));

// ── Toggle 2 alone: English-first block ─────────────────────────────────
const eFirstBlock = expandListenQueue([WORD], { repeatEach: 3, englishFirst: true });
check("english-first block is English×3 then Latin×3", sig(eFirstBlock.items) === "gate:E gate:E gate:E portam:L portam:L portam:L", sig(eFirstBlock.items));
check("english-first block cycles are [1,2,3,1,2,3]", JSON.stringify(eFirstBlock.cycles) === "[1,2,3,1,2,3]");

// ── Toggle 1: alternation interleaves the pair each cycle ───────────────
const altLatin = expandListenQueue([WORD], { repeatEach: 3, alternateEnglishLatin: true });
check("alternate + Latin first is L E L E L E", sig(altLatin.items) === "portam:L gate:E portam:L gate:E portam:L gate:E", sig(altLatin.items));
check("alternate cycles are [1,1,2,2,3,3]", JSON.stringify(altLatin.cycles) === "[1,1,2,2,3,3]", JSON.stringify(altLatin.cycles));

const altEnglish = expandListenQueue([WORD], { repeatEach: 3, alternateEnglishLatin: true, englishFirst: true });
check("alternate + English first is E L E L E L", sig(altEnglish.items) === "gate:E portam:L gate:E portam:L gate:E portam:L", sig(altEnglish.items));
check("alternate + English first cycles are [1,1,2,2,3,3]", JSON.stringify(altEnglish.cycles) === "[1,1,2,2,3,3]");

// ── Toggle 3: English OFF is Latin only in every configuration ──────────
for (const opts of [
  { repeatEach: 3 },
  { repeatEach: 3, englishFirst: true },
  { repeatEach: 3, alternateEnglishLatin: true },
  { repeatEach: 3, alternateEnglishLatin: true, englishFirst: true },
] as const) {
  const q = expandListenQueue([LONE], opts);
  check(
    `Latin-only unit stays Latin×N (${JSON.stringify(opts)})`,
    sig(q.items) === "sailor:L sailor:L sailor:L" && JSON.stringify(q.cycles) === "[1,2,3]",
    sig(q.items),
  );
}

// Empty-english-string gloss behaves as OFF (charts rows, blank cells).
const blank = expandListenQueue([{ latin: "portam", english: "" }], { repeatEach: 2 });
check("empty-string gloss is dropped", sig(blank.items) === "portam:L portam:L", sig(blank.items));

// ── Unit boundaries never mix ───────────────────────────────────────────
const two = expandListenQueue([WORD, LONE], { repeatEach: 2, alternateEnglishLatin: true });
check(
  "second unit starts after the first unit's last entry",
  sig(two.items) === "portam:L gate:E portam:L gate:E sailor:L sailor:L",
  sig(two.items),
);
check("cycles restart per unit", JSON.stringify(two.cycles) === "[1,1,2,2,1,2]", JSON.stringify(two.cycles));

// ── Degenerate repeat values still play each unit at least once ─────────
const once = expandListenQueue([WORD], { repeatEach: 1 });
check("repeat 1 is one Latin then one English", sig(once.items) === "portam:L gate:E", sig(once.items));
const zero = expandListenQueue([WORD], { repeatEach: 0 });
check("repeat 0 clamps to one cycle", sig(zero.items) === "portam:L gate:E", sig(zero.items));

// ── Structural invariants ───────────────────────────────────────────────
const mixed = expandListenQueue([WORD, LONE, { latin: "ansa", english: "handle" }], {
  repeatEach: 5,
  alternateEnglishLatin: true,
  englishFirst: true,
});
check("items and cycles stay parallel", mixed.items.length === mixed.cycles.length);
check(
  "every entry's cycle is within 1..N",
  mixed.cycles.every((c) => c >= 1 && c <= 5),
);
check("empty units → empty queue", expandListenQueue([], { repeatEach: 3 }).items.length === 0);
check(
  "unitIndices stay parallel and identify each entry's unit",
  mixed.unitIndices.length === mixed.items.length &&
    JSON.stringify(mixed.unitIndices) === "[0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2]",
  JSON.stringify(mixed.unitIndices),
);

// ── Intelligent shuffle (owner report #9, 12-27) ────────────────────────

function entrySig(q: { items: { text: string; language: string }[]; cycles: number[] }): string[] {
  return q.items.map((i, k) => `${i.text}:${i.language[0].toUpperCase()}:${q.cycles[k]}`);
}

// No history (no weights) → uniform shuffle that still keeps every promise.
const sh = shuffleListenQueue(mixed, { rng: mulberry32(hashString("seed-a")) });
check("shuffle keeps the entry multiset (text:lang:cycle)", JSON.stringify(entrySig(sh).slice().sort()) === JSON.stringify(entrySig(mixed).slice().sort()));
check("shuffle keeps items/cycles/unitIndices parallel", sh.items.length === sh.cycles.length && sh.cycles.length === sh.unitIndices.length);
let adjacencyClean = true;
for (let i = 1; i < sh.unitIndices.length; i++) {
  if (sh.unitIndices[i] === sh.unitIndices[i - 1]) adjacencyClean = false;
}
check("the same item never comes twice in a row", adjacencyClean);
check("shuffle leaves an empty queue empty", shuffleListenQueue(expandListenQueue([], { repeatEach: 2 })).items.length === 0);

// Same seed → same order (reproducible); different seed → different order.
const shAgain = shuffleListenQueue(mixed, { rng: mulberry32(hashString("seed-a")) });
check("same seed reproduces the exact order", JSON.stringify(sh.items) === JSON.stringify(shAgain.items));
const shB = shuffleListenQueue(mixed, { rng: mulberry32(hashString("seed-b")) });
check("a different seed gives a different order", JSON.stringify(sh.items) !== JSON.stringify(shB.items));

// Default RNG path runs (Math.random) and keeps the no-adjacency promise.
const shRandom = shuffleListenQueue(mixed);
let randomClean = true;
for (let i = 1; i < shRandom.unitIndices.length; i++) {
  if (shRandom.unitIndices[i] === shRandom.unitIndices[i - 1]) randomClean = false;
}
check("Math.random default also never repeats an item", randomClean && shRandom.unitIndices.length === mixed.items.length);

// Missed units come earlier: weight unit 0 at 5 (capped misses), the rest 1.
// Over a fixed, deterministic seed set the weighted unit must land earlier
// on average than the unweighted ones.
let weightedMean = 0;
let plainMean = 0;
const seedCount = 40;
for (let s = 0; s < seedCount; s++) {
  const q = shuffleListenQueue(mixed, {
    weights: [5, 1, 1, 1],
    rng: mulberry32(hashString(`weight-${s}`)),
  });
  let sum0 = 0;
  let sumAll = 0;
  for (let i = 0; i < q.unitIndices.length; i++) {
    sumAll += i;
    if (q.unitIndices[i] === 0) sum0 += i;
  }
  weightedMean += sum0 / 10; // unit 0 has 10 entries (5 cycles × L+E)
  plainMean += sumAll / q.unitIndices.length;
}
weightedMean /= seedCount;
plainMean /= seedCount;
check("missed items surface earlier (mean position below queue mean)", weightedMean < plainMean, `weighted ${weightedMean.toFixed(2)} vs plain ${plainMean.toFixed(2)}`);

// No weights array at all ⇒ weights default to 1 for every unit.
const shNoWeights = shuffleListenQueue(mixed, { rng: mulberry32(hashString("weight-0")) });
check("missing weights still shuffle cleanly", shNoWeights.unitIndices.length === mixed.items.length);

// A single unit can never avoid adjacency — order is preserved untouched.
const solo = expandListenQueue([WORD], { repeatEach: 3 });
const soloSh = shuffleListenQueue(solo, { rng: mulberry32(hashString("solo")) });
check("single-unit queue keeps its original order", JSON.stringify(soloSh.items) === JSON.stringify(solo.items));
check("single-unit cycles untouched", JSON.stringify(soloSh.cycles) === JSON.stringify(solo.cycles));

// Missing unitIndices (defensive) → conservative no-op, never a crash.
const bare = { items: mixed.items, cycles: mixed.cycles, unitIndices: undefined as unknown as number[] };
check(
  "missing unitIndices falls back to the input order",
  JSON.stringify(shuffleListenQueue(bare).items) === JSON.stringify(mixed.items),
);

// listenShuffleWeights: wrong answers push a unit's weight up (capped),
// clean/unseen units stay at 1, and normalization matches the engine's
// concept convention (macrons/case folded, vocab:<normalized lemma>).
const evts = [
  { id: "1", ts: "2026-12-27T10:00:00Z", conceptId: "vocab:porta", kind: "vocab" as const, ok: false, source: "lesson" as const },
  { id: "2", ts: "2026-12-27T10:01:00Z", conceptId: "vocab:porta", kind: "vocab" as const, ok: false, source: "lesson" as const },
  { id: "3", ts: "2026-12-27T10:02:00Z", conceptId: "vocab:porta", kind: "vocab" as const, ok: true, source: "lesson" as const },
  { id: "4", ts: "2026-12-27T10:03:00Z", conceptId: "lesson:3", kind: "lesson" as const, ok: false, source: "lesson" as const },
];
const wUnits: ListenUnit[] = [{ latin: "Portā" }, { latin: "nauta", english: "sailor" }];
const w = listenShuffleWeights(evts, wUnits);
check("two misses ⇒ weight 3 (1 + capped misses)", w[0] === 3, JSON.stringify(w));
check("no history ⇒ weight 1 (uniform)", w[1] === 1);
const capEvts = Array.from({ length: 9 }, (_, i) => ({
  id: `c${i}`, ts: "2026-12-27T10:00:00Z", conceptId: "vocab:porta", kind: "vocab" as const, ok: false, source: "lesson" as const,
}));
check("miss weighting caps at 4 extra", listenShuffleWeights(capEvts, wUnits)[0] === 5);

// Stress: across many queue shapes and seeds, adjacency occurs ONLY where it
// is mathematically unavoidable (max unit count > ceil(n/2)).
let stressBad = 0;
for (let s = 0; s < 60; s++) {
  const rng = mulberry32(hashString(`stress-${s}`));
  const unitCount = 1 + Math.floor(rng() * 6);
  const perUnit = 1 + Math.floor(rng() * 4);
  const units: ListenUnit[] = Array.from({ length: unitCount }, (_, u) => ({
    latin: `u${u}`,
    english: `e${u}`,
  }));
  const q = shuffleListenQueue(expandListenQueue(units, { repeatEach: perUnit }), {
    weights: units.map(() => 1 + Math.floor(rng() * 4)),
    rng: mulberry32(hashString(`stress-run-${s}`)),
  });
  const n = q.unitIndices.length;
  const counts = new Map<number, number>();
  for (const u of q.unitIndices) counts.set(u, (counts.get(u) ?? 0) + 1);
  const maxCount = Math.max(...counts.values());
  const unavoidable = maxCount > Math.ceil(n / 2);
  for (let i = 1; i < n; i++) {
    if (q.unitIndices[i] === q.unitIndices[i - 1] && !unavoidable) stressBad++;
  }
}
check("no adjacency across 60 random shapes × weights (except the unavoidable)", stressBad === 0, `${stressBad} violations`);
// Skewed-but-feasible (4+4): a perfect interleave exists — the shuffle finds it.
const skewQ = shuffleListenQueue(
  {
    items: Array.from({ length: 8 }, (_, i) => ({ text: `t${i % 2}`, language: "latin" as const })),
    cycles: Array.from({ length: 8 }, () => 1),
    unitIndices: [0, 0, 0, 0, 1, 1, 1, 1],
  },
  { weights: [3, 1], rng: mulberry32(hashString("skew")) },
);
check("skewed feasible queue interleaves without adjacency", skewQ.unitIndices.every((u, i) => i === 0 || u !== skewQ.unitIndices[i - 1]), JSON.stringify(skewQ.unitIndices));

// ── Owner 12-30: Shuffle + Alternate speaks both languages every time ───
// bug-1798656834499-1: the entry-scattering shuffle reordered ACROSS units, so
// the alternate queue's per-unit L E interlace broke into same-language runs
// (measured: 8 Latins in a row) — "only plays the first language". With
// `alternateLanguages` the shuffle permutes the UNIT BLOCKS instead: each
// word keeps its Latin/English pair together and the stream stays a perfect
// interlace.

const altUnits: ListenUnit[] = Array.from({ length: 10 }, (_, u) => ({
  latin: `w${u}`,
  english: `e${u}`,
}));
const altQ = expandListenQueue(altUnits, { repeatEach: 3, alternateEnglishLatin: true });
const altSh = shuffleListenQueue(altQ, { alternateLanguages: true, rng: mulberry32(hashString("alt-1")) });

check(
  "shuffle+alternate keeps every entry (multiset text:lang:cycle)",
  JSON.stringify(entrySig(altSh).slice().sort()) === JSON.stringify(entrySig(altQ).slice().sort()),
);

let altClean = true;
for (let i = 1; i < altSh.items.length; i++) {
  if (altSh.items[i].language === altSh.items[i - 1].language) altClean = false;
}
check("shuffle+alternate stream alternates languages with no exceptions", altClean);

// Pair integrity: each block is one unit's full run of entries in natural
// order — no unit's entries are scattered across the stream.
function blocksSplit(q: { unitIndices: number[] }): number {
  let splits = 0;
  let i = 0;
  while (i < q.unitIndices.length) {
    let j = i;
    while (j < q.unitIndices.length && q.unitIndices[j] === q.unitIndices[i]) j++;
    const u = q.unitIndices[i];
    for (let k = j; k < q.unitIndices.length; k++) {
      if (q.unitIndices[k] === u) splits++;
    }
    i = j;
  }
  return splits;
}
check("each word's Latin/English pair stays together (no split blocks)", blocksSplit(altSh) === 0);
check(
  "shuffle+alternate cycles stay parallel",
  altSh.items.length === altSh.cycles.length && altSh.cycles.length === altSh.unitIndices.length,
);
// The order IS shuffled: the unit sequence differs from the natural order.
const natOrder = altQ.unitIndices.filter((u, i) => i === 0 || u !== altQ.unitIndices[i - 1]).join(",");
const shOrder = altSh.unitIndices.filter((u, i) => i === 0 || u !== altSh.unitIndices[i - 1]).join(",");
check("shuffle+alternate still changes the word order", shOrder !== natOrder, `${shOrder} vs ${natOrder}`);
const altShSame = shuffleListenQueue(altQ, { alternateLanguages: true, rng: mulberry32(hashString("alt-1")) });
const altShDiff = shuffleListenQueue(altQ, { alternateLanguages: true, rng: mulberry32(hashString("alt-2")) });
check("same seed reproduces the block order", JSON.stringify(altSh.items) === JSON.stringify(altShSame.items));
check("a different seed re-rolls the block order", JSON.stringify(altSh.items) !== JSON.stringify(altShDiff.items));

// English-first alternate blocks open on English: the stream runs E L E L …
const altE = expandListenQueue(altUnits, {
  repeatEach: 2,
  alternateEnglishLatin: true,
  englishFirst: true,
});
const altESh = shuffleListenQueue(altE, { alternateLanguages: true, rng: mulberry32(hashString("alt-e")) });
check(
  "english-first shuffle opens on English and alternates",
  altESh.items[0].language === "english" &&
    altESh.items.every((it, i) => i === 0 || it.language !== altESh.items[i - 1].language),
  altESh.items.slice(0, 6).map((i) => `${i.text}:${i.language[0]}`).join(" "),
);

// Weak units first: a heavily-missed unit's block leads on average.
let weakMean = 0;
let blockPlainMean = 0;
const RUNS = 40;
for (let s = 0; s < RUNS; s++) {
  const q = shuffleListenQueue(altQ, {
    alternateLanguages: true,
    weights: altUnits.map((_, u) => (u === 0 ? 5 : 1)),
    rng: mulberry32(hashString(`block-w-${s}`)),
  });
  let sum0 = 0;
  let sumAll = 0;
  for (let i = 0; i < q.unitIndices.length; i++) {
    sumAll += i;
    if (q.unitIndices[i] === 0) sum0 += i;
  }
  weakMean += sum0 / 10; // unit 0: 10 entries (3 cycles × L+E … 6+ repeat tail)
  blockPlainMean += sumAll / q.unitIndices.length;
}
check(
  "shuffle+alternate surfaces missed words earlier (mean position below queue mean)",
  weakMean / RUNS < blockPlainMean / RUNS,
  `weak ${(weakMean / RUNS).toFixed(2)} vs plain ${(blockPlainMean / RUNS).toFixed(2)}`,
);

// A word without a gloss plays as a Latin-only block — the interlace degrades
// exactly there, never dropping a language the data has.
const mixedUnits: ListenUnit[] = [
  { latin: "porta", english: "gate" },
  { latin: "sailor" },
  { latin: "ansa", english: "handle" },
];
const mixedAlt = expandListenQueue(mixedUnits, { repeatEach: 2, alternateEnglishLatin: true });
const mixedSh = shuffleListenQueue(mixedAlt, { alternateLanguages: true, rng: mulberry32(hashString("alt-m")) });
check(
  "gloss-less unit plays as its own Latin block (both languages still present)",
  JSON.stringify(entrySig(mixedSh).slice().sort()) === JSON.stringify(entrySig(mixedAlt).slice().sort()),
  entrySig(mixedSh).join(" "),
);
check("gloss-less unit's block stays contiguous", blocksSplit(mixedSh) === 0);

// A single unit's alternate queue is unchanged by the block permutation.
const altSolo = expandListenQueue([WORD], { repeatEach: 3, alternateEnglishLatin: true });
const altSoloSh = shuffleListenQueue(altSolo, { alternateLanguages: true, rng: mulberry32(hashString("alt-s")) });
check("single-unit alternate queue keeps its order", JSON.stringify(altSoloSh.items) === JSON.stringify(altSolo.items));

// Across many seeds and shapes the alternation never breaks when every unit
// has a gloss, and the entry multiset is always preserved.
let stressRun = 0;
let stressMulti = 0;
for (let s = 0; s < 60; s++) {
  const rng = mulberry32(hashString(`alt-stress-${s}`));
  const unitCount = 1 + Math.floor(rng() * 8);
  const unitsStress: ListenUnit[] = Array.from({ length: unitCount }, (_, u) => ({
    latin: `u${u}`,
    english: `e${u}`,
  }));
  const q = expandListenQueue(unitsStress, { repeatEach: 1 + Math.floor(rng() * 4), alternateEnglishLatin: true });
  const sh = shuffleListenQueue(q, {
    alternateLanguages: true,
    weights: unitsStress.map(() => 1 + Math.floor(rng() * 4)),
    rng: mulberry32(hashString(`alt-stress-run-${s}`)),
  });
  if (
    JSON.stringify(entrySig(sh).slice().sort()) !== JSON.stringify(entrySig(q).slice().sort())
  ) {
    stressMulti++;
  }
  for (let i = 1; i < sh.items.length; i++) {
    if (sh.items[i].language === sh.items[i - 1].language) stressRun++;
  }
}
check(
  "alternation holds across 60 weighted shapes with full glosses",
  stressRun === 0 && stressMulti === 0,
  `${stressRun} interlace breaks, ${stressMulti} multiset breaks`,
);

// ── Summary ─────────────────────────────────────────────────────────────
console.log(`listenQueue.test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

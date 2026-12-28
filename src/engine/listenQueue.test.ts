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

import { expandListenQueue, type ListenUnit } from "~/engine/listenQueue";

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

// ── Summary ─────────────────────────────────────────────────────────────
console.log(`listenQueue.test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

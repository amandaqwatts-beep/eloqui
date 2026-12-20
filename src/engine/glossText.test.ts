/**
 * glossText.test.ts — Engine verification for the shared gloss-display rules
 * (owner playtest bugs 2026-12-20, P1 family bugs 5/6/7): dictionary
 * parentheticals/alternates never render in a prompt surface, and proper-noun
 * lemmas never take a template article.
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its baseline.
 * Run with: bun src/engine/glossText.test.ts
 */

import {
  displayGloss,
  fillEnglishTemplate,
  isProperNounEntry,
  stripGlossAnnotations,
} from "~/engine/glossText";
import { dedupeArticles } from "~/engine/translationGen";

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
function eq<T>(actual: T, expected: T, msg?: string) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg ?? "assertion"}: expected ${b}, got ${a}`);
}

// ── stripGlossAnnotations ─────────────────────────────────────────────────

test("stripGlossAnnotations: plain parenthetical", () => {
  eq(stripGlossAnnotations("horseman (pl., cavalry)"), "horseman ");
});

test("stripGlossAnnotations: parenthetical with commas inside", () => {
  eq(stripGlossAnnotations("Sicily (a large island)"), "Sicily ");
});

test("stripGlossAnnotations: nested parentheses", () => {
  eq(stripGlossAnnotations("full (of a (small) kind) later"), "full  later");
});

// ── displayGloss (the owner's exact captured strings) ─────────────────────

test("displayGloss: bug-7 annotation 'horseman (pl., cavalry)' → horseman", () => {
  eq(displayGloss("horseman (pl., cavalry)"), "horseman");
});

test("displayGloss: 'Athens (pl.)' → Athens", () => {
  eq(displayGloss("Athens (pl.)"), "Athens");
});

test("displayGloss: alternate meanings keep the primary ('plan, counsel' → plan)", () => {
  eq(displayGloss("plan, counsel"), "plan");
});

test("displayGloss: 'the state, the republic' keeps its own article", () => {
  eq(displayGloss("the state, the republic"), "the state");
});

test("displayGloss: slash alternates ('power / authority' → power)", () => {
  eq(displayGloss("power / authority"), "power");
});

test("displayGloss: semicolon + dash construction notes drop", () => {
  eq(displayGloss("I set up; I determine — ; infin."), "I set up");
  eq(displayGloss("I desire — ; infin."), "I desire");
});

test("displayGloss: in-word hyphen survives, spaced dash splits", () => {
  eq(displayGloss("well-being"), "well-being");
});

test("displayGloss: braces and footnote digits strip", () => {
  eq(displayGloss("{consul}²"), "consul");
});

test("displayGloss: 'I (pl., we)' → I (Book-2 pronoun annotation)", () => {
  eq(displayGloss("I (pl., we)"), "I");
});

test("displayGloss: 'part (noun)' → part", () => {
  eq(displayGloss("part (noun)"), "part");
});

test("displayGloss: nothing displayable → empty (caller falls back)", () => {
  eq(displayGloss("— ; infin."), "");
});

// ── isProperNounEntry ─────────────────────────────────────────────────────

test("isProperNounEntry: the owner's proper nouns", () => {
  ok(isProperNounEntry("Caesar"), "Caesar");
  ok(isProperNounEntry("Italia"), "Italia");
  ok(isProperNounEntry("Gallia"), "Gallia");
  ok(isProperNounEntry("Rōma, ae"), "Rōma, ae");
  ok(isProperNounEntry("Deus"), "Deus");
  ok(isProperNounEntry("Maria"), "Maria");
  ok(isProperNounEntry("Iēsūs"), "Iēsūs");
  ok(isProperNounEntry("Athēnae, Athēnārum"), "Athēnae, Athēnārum");
});

test("isProperNounEntry: common nouns, verbs and paradigms are not proper", () => {
  ok(!isProperNounEntry("urbs"), "urbs");
  ok(!isProperNounEntry("orat"), "orat");
  ok(!isProperNounEntry("eques, equitis"), "eques, equitis");
  ok(!isProperNounEntry("turpis, -e (gen. turpis)"), "turpis");
  ok(!isProperNounEntry("cōnsilium"), "cōnsilium");
});

// ── fillEnglishTemplate (+ dedupeArticles at the frame sites) ─────────────

test("fillEnglishTemplate: proper-noun subject drops the template article (bug 5)", () => {
  eq(
    fillEnglishTemplate(
      "the {subject} {verb}",
      { subject: "Caesar", verb: "heard" },
      new Set(["subject"]),
    ),
    "Caesar heard",
  );
});

test("fillEnglishTemplate: common-noun subject keeps the article", () => {
  eq(
    fillEnglishTemplate(
      "the {subject} {verb}",
      { subject: "horseman", verb: "heard" },
      new Set(),
    ),
    "the horseman heard",
  );
});

test("fillEnglishTemplate: bug-6 'Italia et poēta sunt' renders article-free", () => {
  eq(
    dedupeArticles(
      fillEnglishTemplate(
        "the {subject1} and the {subject2} are",
        { subject1: "Italy", subject2: "poet" },
        new Set(["subject1"]),
      ),
    ),
    "Italy and the poet are",
  );
});

test("fillEnglishTemplate: bug-7 pred-nom renders primary senses only", () => {
  eq(
    dedupeArticles(
      fillEnglishTemplate(
        "the {subject} is the {predicate}",
        { subject: "plan", predicate: "horseman" },
        new Set(),
      ),
    ),
    "the plan is the horseman",
  );
  eq(
    dedupeArticles(
      fillEnglishTemplate(
        "the {subject} is the {predicate}",
        { subject: "Caesar", predicate: "horseman" },
        new Set(["subject"]),
      ),
    ),
    "Caesar is the horseman",
  );
});

test("fillEnglishTemplate: a gloss carrying its own article collapses (owner bug 2026-12-07)", () => {
  eq(
    dedupeArticles(
      fillEnglishTemplate(
        "the {subject} {verb}",
        { subject: "a Roman", verb: "prays" },
        new Set(["subject"]),
      ),
    ),
    "a Roman prays",
  );
  eq(
    dedupeArticles(
      fillEnglishTemplate(
        "the {subject} {verb}",
        { subject: "the Calends", verb: "come" },
        new Set(["subject"]),
      ),
    ),
    "the Calends come",
  );
});

test("fillEnglishTemplate: distinct role tokens never collide", () => {
  eq(
    fillEnglishTemplate(
      "the {subject} and the {subject2} are",
      { subject: "poet", subject2: "gate" },
      new Set(),
    ),
    "the poet and the gate are",
  );
});

console.log(`\nglossText.test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

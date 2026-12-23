/**
 * latinSemantics.test.ts — Data department: verification for the ported
 * Drill-Builder semantic tables (smartening tranche 1, scoping
 * design/smartening-tranche1-scoping-2026-12-21.md §a) and their wiring into
 * translationGen (nonsense pairings like "the war is the water" and "the
 * sword prays" stop generating; uncatalogued words keep today's behaviour).
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its baseline.
 * Run with: bun src/data/latinSemantics.test.ts
 */

import latinLessons, { type Lesson, type VocabularyItem } from "~/data/latinLessons";
import { normalizeAnswer } from "~/engine/answers";
import {
  FORM_LEMMA,
  PREP_FIT,
  SEM_A,
  SEM_N,
  SEM_V,
  fitsKind,
  narrowObjAllows,
  nounKindsFor,
  verbFrameFor,
} from "~/data/latinSemantics";
import {
  STARTER_FRAMES,
  generateTranslationExercises,
} from "~/engine/translationGen";
import {
  boundUniverseForLesson,
  buildLearnedUniverse,
} from "~/engine/learnedUniverse";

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
function eq(a: unknown, b: unknown, msg: string) {
  const ja = JSON.stringify(a);
  const jb = JSON.stringify(b);
  if (ja !== jb) throw new Error(`${msg}: ${ja} !== ${jb}`);
}
function ok(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

// ── 1. Table fidelity (the port must match the HTML's tables) ────────────
// Scoping census: "152 nouns by fine kind (P 37, G 13, L 9, F 4, C 6, S 5,
// O 10, E 4, T 5, A 42, M 2, U 15); 168 verb frames; 48 adjectives; 25
// prepositions". The scoping's L-count was off by one — the HTML's L list
// ("gallia italia provincia silva terra via ager locus regnum fines") holds
// 10 words, so the true table is 153 nouns. The HTML is the source of truth.

test("SEM_N: 153 nouns with the HTML's per-kind counts", () => {
  const byKind: Record<string, number> = {};
  for (const ks of Object.values(SEM_N)) byKind[ks[0]] = (byKind[ks[0]] ?? 0) + 1;
  eq(byKind, {
    person: 37, group: 13, place: 10, feature: 4, settlement: 6,
    structure: 5, object: 10, event: 4, time: 5, abstract: 42,
    mass: 2, measure: 15,
  }, "per-kind counts");
  eq(Object.keys(SEM_N).length, 153, "total distinct noun lemmas");
});

test("SEM_V: 168 verb frames, idioms keyed whole; blank subject = person", () => {
  eq(Object.keys(SEM_V).length, 168, "total verb frames");
  eq(SEM_V["oro"], { subj: ["person"], obj: ["person"] }, "oro p/P");
  ok(SEM_V["video"]!.obj.includes("object"), "video takes objects");
  eq(SEM_V["facio"], { subj: ["person"], obj: ["structure"] }, "facio /S");
  ok("in fugam do" in SEM_V, "multi-word idiom keyed whole");
  ok("certiorem facio" in SEM_V, "second idiom keyed whole");
  ok("pedem refero" in SEM_V, "third idiom keyed whole");
  eq(SEM_V["compleo"]!.subj, ["none"], "X = no sensible subject");
  eq(SEM_V["venio"]!.obj.length, 0, "intransitive: no sensible object");
});

test("SEM_A: 48 adjectives; SEM_A kinds decode", () => {
  eq(Object.keys(SEM_A).length, 48, "total adjectives");
  eq(
    SEM_A["magnus"],
    ["person", "group", "place", "settlement", "structure", "object", "event", "abstract", "mass"],
    "magnus code pLCSOEAM (p → person group)",
  );
  eq(SEM_A["barbarus"], ["person", "group", "place"], "barbarus pL (p → person group)");
});

test("PREP_FIT: 25 prepositions; every place-list also takes feature (HTML post-pass)", () => {
  eq(Object.keys(PREP_FIT).length, 25, "total prepositions");
  for (const o of Object.values(PREP_FIT)) {
    for (const ks of Object.values(o)) {
      if (ks?.includes("place")) ok(ks.includes("feature"), "place ⇒ feature");
    }
  }
  ok(PREP_FIT["apud"]!.acc!.includes("person"), "apud takes persons");
});

// ── 2. Lookup helpers ─────────────────────────────────────────────────────

test("nounKindsFor keys by normalizeAnswer (macrons stripped)", () => {
  eq(nounKindsFor("bellum"), ["event"], "plain");
  eq(nounKindsFor("proelium"), ["event"], "plain 2");
  ok(nounKindsFor("nauta")![0] === "person", "person kind");
  ok(nounKindsFor("agricola") === undefined, "uncatalogued → undefined");
});

test("fitsKind: HTML fits() semantics — empty list fits anything, uncatalogued fits anything, thing matches coarse-thing", () => {
  ok(fitsKind(["event"], []), "empty allowed list");
  ok(fitsKind(undefined, ["person"]), "uncatalogued noun");
  ok(!fitsKind(["event"], ["person"]), "event is not a person");
  ok(fitsKind(["mass"], ["thing"]), "thing matches coarse-thing (mass)");
  ok(fitsKind(["structure"], ["structure"]), "exact fine-kind match");
  ok(!fitsKind(["person"], ["thing"]), "person is not a thing");
});

test("verbFrameFor resolves inflected FORMS via FORM_LEMMA", () => {
  eq(verbFrameFor("orat"), SEM_V["oro"], "orat → oro");
  eq(verbFrameFor("vicerunt"), SEM_V["vinco"], "vicerunt → vinco");
  eq(verbFrameFor("dederunt"), SEM_V["do"], "dederunt → do");
  eq(verbFrameFor("est"), undefined, "copula: no SEM_V frame");
  eq(verbFrameFor("inquit"), undefined, "inquit uncatalogued");
});

test("narrowObjAllows: OBJ_LEM lemmas gate, uncatalogued verbs allow", () => {
  ok(narrowObjAllows("infero", "bellum"), "infero takes bellum");
  ok(!narrowObjAllows("infero", "aqua"), "infero does not take aqua");
  ok(narrowObjAllows("orat", "anything"), "uncatalogued verb allows");
});

// ── 3. Keying: SEM keys unmatched in the pool (the capture-pass worklist) ─
// Step-0 census (scripts/semantics-census.ts, run over the whole
// latinLessons pool, deduped by normalizeAnswer). A capture pass (scoping
// step 2) will classify these from Henle's printed glosses — when it does,
// move them out of the pinned list HERE.

const KNOWN_UNMATCHED_NOUNS = new Set([
  // Book-table words the captured pool never carries as an entry headword:
  "consul", "majores", "di", "angustiae", "crux", "pilum",
  "libertas", "vis", "vires", "caritas",
  // Spelling variant: the HTML keys "jesus", the pool's entry is "Iēsus":
  "jesus",
]);

test("every SEM_N key is in the pool except the pinned census remainder", () => {
  // The pool's noun headwords often carry the genitive ("consul, consulis") —
  // re-key by the first comma segment, the HTML's own lemKey convention.
  const pool = new Set<string>();
  for (const lesson of latinLessons) {
    for (const item of lesson.vocabulary ?? []) {
      const key = normalizeAnswer(item.latin.split(",")[0]);
      if (key) pool.add(key);
    }
  }
  const unmatched: string[] = [];
  for (const key of Object.keys(SEM_N)) {
    if (!pool.has(key)) unmatched.push(key);
  }
  console.log(
    `  SEM_N unmatched in pool (${unmatched.length}): ${unmatched.join(" ")}`,
  );
  for (const key of unmatched) {
    ok(KNOWN_UNMATCHED_NOUNS.has(key), `unexpected SEM_N key missing from the pool: ${key}`);
  }
  eq(unmatched.length, KNOWN_UNMATCHED_NOUNS.size, "pinned census remainder size");
});

test("SEM_V keys reachable from the pool are reported (registry spare capacity is fine)", () => {
  const pool = new Set<string>();
  for (const lesson of latinLessons) {
    for (const item of lesson.vocabulary ?? []) {
      const key = normalizeAnswer(item.latin);
      if (key) pool.add(key);
    }
  }
  const unmatched: string[] = [];
  for (const key of Object.keys(SEM_V)) {
    const direct = pool.has(key);
    const viaForm = Object.entries(FORM_LEMMA).some(
      ([form, lemma]) => lemma === key && pool.has(form),
    );
    if (!direct && !viaForm) unmatched.push(key);
  }
  // The HTML's tables cover the BOOK's full verb set; our pool carries only
  // the first-year taught forms. Unreachable SEM_V keys are NOT an error —
  // they are the registry's spare capacity — so this only reports.
  console.log(
    `  SEM_V keys unreachable from the pool (${unmatched.length}): ${unmatched.join(" ")}`,
  );
});

test("SEM_A: report the keys reachable from pool adjective entries (step-2 worklist)", () => {
  // Pool adjectives are comma-triples ("magnus, magna, magnum") — re-key by
  // the first comma segment, the HTML's own lemKey convention.
  const firstSegs = new Set<string>();
  for (const lesson of latinLessons) {
    for (const item of lesson.vocabulary ?? []) {
      if (item.latin.includes(",")) firstSegs.add(normalizeAnswer(item.latin.split(",")[0]));
    }
  }
  const matched = Object.keys(SEM_A).filter((k) => firstSegs.has(k));
  const worklist = Object.keys(SEM_A).filter((k) => !firstSegs.has(k));
  console.log(
    `  SEM_A reachable from pool entries: ${matched.length}/${Object.keys(SEM_A).length}; worklist (${worklist.length}): ${worklist.join(" ")}`,
  );
});

// ── 4. Generator wiring: the nonsense pairings die ────────────────────────

const N = (latin: string, english: string, gender?: string, type?: string): VocabularyItem => ({
  latin,
  english,
  ...(gender ? { gender } : {}),
  ...(type ? { type } : {}),
});

const wireLesson: Lesson = {
  id: 500,
  title: "Wire fixture",
  concept: "fixture",
  exercises: [],
  vocabulary: [
    N("nauta", "sailor", "m.", "1st decl."), // person
    N("agricola", "farmer", "m.", "1st decl."), // UNCATALOGUED noun
    N("bellum", "war", "n.", "2nd decl."), // event
    N("gladius", "sword", "m.", "2nd decl."), // object
    N("signum", "sign", "n.", "2nd decl."), // object (neuter)
    N("frumentum", "grain", "n.", "2nd decl."), // mass (neuter)
    N("porta", "gate", "f.", "1st decl."), // structure
    N("italia", "Italy", "f.", "1st decl."), // place
    N("orat", "he/she prays", undefined, "verb"), // oro: subj P, obj P
    N("videt", "he/she sees", undefined, "verb"), // video: subj P, obj pLCSO
    N("dedit", "he/she gave", undefined, "verb"), // do: subj P, obj OMA
    N("venit", "he/she came", undefined, "verb"), // venio: subj P, obj ∅
  ],
};
const wireUniverse = buildLearnedUniverse({
  lessons: [wireLesson],
  completedLessonIds: [500],
  currentLessonId: 500,
});

function wireGeneration(seed: string) {
  return generateTranslationExercises({
    universe: wireUniverse,
    lesson: wireLesson,
    count: 40,
    seed,
    direction: "latin-to-english",
    frames: STARTER_FRAMES,
  });
}

function collectPrompts(seeds: string[]): string[] {
  const out: string[] = [];
  for (const seed of seeds) for (const ex of wireGeneration(seed)) out.push(ex.prompt);
  return out;
}

test("wiring: no person-only verb takes a thing subject ('the sword prays' dies)", () => {
  const prompts = collectPrompts(["wire-1", "wire-2", "wire-3", "wire-4", "wire-5"]);
  ok(prompts.length > 0, `generation produced items (${prompts.length})`);
  for (const p of prompts) {
    for (const thing of ["bellum", "gladius", "signum", "frumentum", "porta", "italia"]) {
      ok(
        !new RegExp(`^Translate into English: ${thing} (non )?(orat|videt|dedit)`).test(p),
        `thing subject on a person verb: ${p}`,
      );
    }
  }
  ok(
    prompts.some((p) => / nauta (orat|videt)/.test(p)),
    "sensible subject-verb pairs still emit",
  );
});

test("wiring: pred-nom never pairs two catalogued nouns of different fine kinds", () => {
  // The "the war is the water" class: bellum (event) may not pair with a
  // person/place/structure noun. Uncatalogued nouns impose no restriction.
  const bad: string[] = [];
  for (const p of collectPrompts(["pn-1", "pn-2", "pn-3", "pn-4", "pn-5", "pn-6"])) {
    const m = /Translate into English: (\S+) (\S+) (?:non )?est/.exec(p);
    if (!m) continue;
    const ka = nounKindsFor(normalizeAnswer(m[1]));
    const kb = nounKindsFor(normalizeAnswer(m[2]));
    if (ka && kb && !fitsKind(kb, ka)) bad.push(p);
  }
  eq(bad, [], `fine-kind mismatches emitted: ${bad.join(" | ")}`);
});

test("wiring: no sov object violates the verb's object kinds ('gave the war' dies)", () => {
  const bad: string[] = [];
  let sawSov = false;
  for (const p of collectPrompts(["sov-1", "sov-2", "sov-3", "sov-4", "sov-5", "sov-6"])) {
    // "{subject} {object} {verb}" — the SOV neuter-object frame only.
    const m = /Translate into English: (\S+) (\S+) (videt|dedit)/.exec(p);
    if (!m) continue;
    sawSov = true;
    const obj = normalizeAnswer(m[2]);
    const vf = verbFrameFor(normalizeAnswer(m[3]));
    ok(vf !== undefined, `sov verb should be catalogued: ${p}`);
    if (!fitsKind(nounKindsFor(obj), vf!.obj)) bad.push(p);
  }
  eq(bad, [], `bad sov objects: ${bad.join(" | ")}`);
  ok(sawSov, "sov frames emitted at least once in the fixture");
});

test("wiring: uncatalogued words keep today's behaviour (agricola fills slots freely)", () => {
  const prompts = collectPrompts(["unc-1", "unc-2", "unc-3", "unc-4"]);
  ok(
    prompts.some((p) => / agricola /.test(p) && / (orat|videt|dedit)/.test(p)),
    `uncatalogued agricola still acts as a person-verb subject: ${prompts.filter((p) => p.includes("agricola")).join(" | ")}`,
  );
});

test("wiring: determinism survives the semantic re-roll (same seed → byte-identical)", () => {
  const a = wireGeneration("det");
  const b = wireGeneration("det");
  eq(a, b, "same seed byte-identical");
});

console.log(`\nlatinSemantics: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

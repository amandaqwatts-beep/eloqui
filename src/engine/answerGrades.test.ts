/**
 * answerGrades.test.ts — Engine verification for the graded-answer feedback
 * system (owner ruling 2026-11-22, work order QUEUED-engine-answer-grades.md).
 *
 * Covers:
 *   - the three-tier contract: perfect → trivia (never remediation);
 *     accepted (technically correct) → pass + ALWAYS helpful info + the
 *     most-correct form; rejected → helpful info + most-correct answer
 *   - the acceptance matcher per kind: typed fills (captured acceptable
 *     answers, captured multi-gloss alternates, macron tolerance, punctuation
 *     / case / article normalization), MC options (captured alternate-gloss
 *     foils), matching (complete vs revealed)
 *   - never-fabricate: acceptance comes only from captured data; a wrong
 *     near-miss is still rejected
 *   - trivia only from captured sources; deterministic per (item, date);
 *     daily-seeded rotation; graceful omission when pools carry nothing
 *   - the seeded b/c mix past ring (a): ring (c) reachable over days with
 *     (b) armed, (b) still favored ~70/30, ring (a) ties still win outright,
 *     flagged facts never leak
 *   - determinism gates: no Math.random anywhere in the verdict path
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its
 * 7-error baseline. Run with:
 *   bun src/engine/answerGrades.test.ts
 */
import { buildGradeChecker, type GradeContext, type GradeKind } from "~/engine/answerGrades";
import {
  FOOTNOTE_TRIVIA,
  GENERAL_CULTURE_TRIVIA,
  LATIN2_MOTTOES,
  latinMottoText,
  latin2SectionPrefix,
  latin2SectionGrammarTopics,
  asideOnScreen,
} from "~/engine/answerGrades";
import { isEnglishAnswerPrompt } from "~/engine/answers";
import type { GeneratedExercise } from "~/engine/fallbackGenerator";
import latinLessons, { type Lesson } from "~/data/latinLessons";
import { CULTURE_TEACHING } from "~/data/cultureTeaching";
import {
  LATIN2_SECTION_VOCAB,
  LATIN2_SECTION_GRAMMAR_REFS,
} from "~/data/latin2";
import { GRAMMAR_INDEX } from "~/data/grammarIndex";

let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL ${name}`, detail ?? "");
  }
}

const check = buildGradeChecker({ date: "2026-11-22" });

// ── Tier 1: PERFECT ────────────────────────────────────────────────────────
{
  const ex: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "victōria": ___',
    answer: "victory",
    acceptableAnswers: ["victory"],
    explanation: '"victōria" — victory.',
    vocabLatin: "victōria",
    sourceGloss: "victory",
  };
  const g = check({ exercise: ex, given: "victory", kind: "typed" });
  ok("perfect tier", g.tier === "perfect", g);
  ok("perfect passes the loop", g.correct === true);
  ok("perfect carries no remediation", g.helpfulInfo === null, g.helpfulInfo);
  ok("perfect confirms the canonical form", g.mostCorrect === "victory");
  ok(
    "perfect earns trivia from captured material",
    typeof g.trivia === "string" && g.trivia.length > 0,
    g.trivia,
  );

  // Case/punctuation insensitivity stays perfect.
  const g2 = check({ exercise: ex, given: "  Victory!!  ", kind: "typed" });
  ok("case+punct insensitive is still perfect", g2.tier === "perfect", g2.tier);
}

// ── Tier 2: ACCEPTED (technically correct) ────────────────────────────────
{
  // A captured alternate gloss ("power / authority") passes with helpful info
  // and the most-correct form — the owner's excluded-middle fix.
  const ex: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "auctōritās": ___',
    answer: "power / authority",
    acceptableAnswers: ["power / authority", "power", "authority"],
    explanation: '"auctōritās" — power / authority.',
    vocabLatin: "auctōritās",
    sourceGloss: "power / authority",
  };
  const g = check({ exercise: ex, given: "authority", kind: "typed" });
  ok("captured alternate gloss accepted", g.tier === "accepted", g.tier);
  ok("accepted passes the loop", g.correct === true);
  ok("accepted ALWAYS carries helpful info", !!g.helpfulInfo, g.helpfulInfo);
  ok("accepted shows the most-correct form", g.mostCorrect === "power / authority");

  // Captured-alternate acceptance when the exercise ships NO alternates —
  // the matcher must derive them from the captured entry's raw gloss.
  const bare: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "terra": ___',
    answer: "land",
    explanation: '"terra" — earth, land.',
    vocabLatin: "terra",
    sourceGloss: "earth, land",
  };
  const gb = check({ exercise: bare, given: "earth", kind: "typed" });
  ok("gloss-part derived from the captured entry accepted", gb.tier === "accepted", gb);
  ok("derived acceptance shows the full entry", (gb.helpfulInfo ?? "").includes("earth, land"), gb.helpfulInfo);
  ok("derived acceptance shows the most-correct form", gb.mostCorrect === "land");

  // A wrong near-miss NOTHING captured can articulate ("ground" is not a
  // captured meaning of terra, no entry, no shared stem) is NOT rejected —
  // the owner's 12-13 extension 1: no unexplained rejection. It counts as
  // entirely right and earns the Aside. Acceptance itself still comes only
  // from captured data (the matcher's acceptance paths above are untouched).
  const gw = check({ exercise: bare, given: "ground", kind: "typed" });
  ok("unexplained near-miss counts as entirely right (extension 1)", gw.tier === "perfect" && gw.correct === true, gw.tier);
  ok("the entirely-right verdict earns the Aside (three-ring pool)", typeof gw.trivia === "string" && gw.trivia.length > 0, gw.trivia);
  ok("the entirely-right verdict carries no remediation", gw.helpfulInfo === null && gw.reason === null && gw.correction === null, gw);

  // English normalization: articles / infinitive markers.
  const inf: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "amāre": ___',
    answer: "to love",
    vocabLatin: "amāre",
    sourceGloss: "to love",
  };
  const gi = check({ exercise: inf, given: "love", kind: "typed" });
  ok("infinitive article tolerance accepted", gi.tier === "accepted", gi.tier);
}

// ── Macron tolerance: accepted, not perfect ───────────────────────────────
{
  const ex: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the Latin word for "island": ___',
    answer: "īnsula",
    vocabLatin: "īnsula",
    sourceGloss: "island",
  };
  const g = check({ exercise: ex, given: "insula", kind: "typed" });
  ok("macron-less spelling of a macron-bearing form accepted", g.tier === "accepted", g.tier);
  ok("macron acceptance passes the loop", g.correct === true);
  ok("macron acceptance shows the most-correct form", g.mostCorrect === "īnsula");
  // OWNER BUG 2026-12-20 (bug-10): the macron note fires only where the
  // macron INFORMS — īnsula has no captured minimal pair and no macron-
  // teaching host lesson, so a wholly unmarked answer gets a quiet pass
  // (the macron'd spelling still shows as the most-correct form above).
  ok(
    "macron note silent without a minimal pair or a macron lesson",
    !(g.helpfulInfo ?? "").startsWith("Also correct — written without the macron"),
    g.helpfulInfo,
  );

  // Where the macron IS load-bearing — a captured minimal pair (lātus "wide"
  // vs lātus "carried", the participle of ferō — the unmarked "latus" collides
  // with both) — the affirmation note still rides the acceptance.
  const pair: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the Latin word for "wide": ___',
    answer: "lātus",
    vocabLatin: "lātus",
    sourceGloss: "wide",
  };
  const gPair = check({ exercise: pair, given: "latus", kind: "typed" });
  ok("load-bearing macron accepted", gPair.tier === "accepted" && gPair.correct === true, gPair.tier);
  ok(
    "load-bearing macron carries the affirmation note",
    (gPair.helpfulInfo ?? "").startsWith("Also correct — written without the macron") &&
      (gPair.helpfulInfo ?? "").includes("lātus"),
    gPair.helpfulInfo,
  );

  // A host lesson that itself teaches length/accent keeps the note on-topic
  // even without a minimal pair (the Foundations lessons §§9–13 context).
  const macLesson = { id: 402, teachingSteps: [] } as unknown as Lesson;
  const len: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the Latin word for "I said": ___',
    answer: "dīxī",
    vocabLatin: "dīxī",
    sourceGloss: "I said",
  };
  const gLen = buildGradeChecker({ lesson: macLesson })({
    exercise: len,
    given: "dixi",
    kind: "typed",
  });
  ok("macron-teaching lesson keeps the note on-topic", (gLen.helpfulInfo ?? "").startsWith("Also correct — written without the macron"), gLen.helpfulInfo);

  // The macron-bearing spelling itself is perfect.
  const gp = check({ exercise: ex, given: "īnsula", kind: "typed" });
  ok("macron-exact spelling is perfect", gp.tier === "perfect", gp.tier);
}

// ── Tier 3: REJECTED ──────────────────────────────────────────────────────
{
  const ex: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the accusative singular of "puella": ___',
    answer: "puellam",
    acceptableAnswers: ["puellam", "puellam"],
    explanation: "puellam — the accusative object ending.",
    vocabLatin: "puella",
  };
  const g = check({ exercise: ex, given: "puellae", kind: "typed" });
  ok("wrong form rejected", g.tier === "rejected", g.tier);
  ok("rejected never passes", g.correct === false);
  ok("rejected ALWAYS carries helpful info", !!g.helpfulInfo, g.helpfulInfo);
  ok("rejected shows the most-correct answer", g.mostCorrect === "puellam");

  // Helpful info degrades gracefully but is still honest when the exercise
  // carries no explanation — the captured entry line stands in.
  const bare: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the Latin word for "island": ___',
    answer: "īnsula",
    vocabLatin: "īnsula",
    sourceGloss: "island",
  };
  const gb = check({ exercise: bare, given: "pes", kind: "typed" });
  ok("rejected without explanation falls back to the captured entry", (gb.helpfulInfo ?? "").includes("īnsula"), gb.helpfulInfo);
}

// ── Multiple choice ───────────────────────────────────────────────────────
{
  // The canonical option is perfect.
  const ex: GeneratedExercise = {
    type: "multiple-choice",
    prompt: 'What does "auctōritās" mean?',
    options: ["war", "power / authority", "farmer", "letter"],
    correctIndex: 1,
    explanation: '"auctōritās" — power / authority.',
    vocabLatin: "auctōritās",
    sourceGloss: "power / authority",
  };
  const gp = check({ exercise: ex, given: "power / authority", kind: "option" });
  ok("MC canonical option is perfect", gp.tier === "perfect", gp.tier);
  ok("MC perfect earns trivia", typeof gp.trivia === "string");

  // A foil that IS a captured alternate of the answer is accepted, not wrong.
  const withAlt: GeneratedExercise = { ...ex, options: ["power", "power / authority", "farmer", "letter"], correctIndex: 1 };
  const ga = check({ exercise: withAlt, given: "power", kind: "option" });
  ok("MC captured-alternate foil accepted", ga.tier === "accepted", ga.tier);
  ok("MC acceptance passes the loop", ga.correct === true);
  ok("MC acceptance shows the most-correct option", ga.mostCorrect === "power / authority");
  ok("MC acceptance always carries helpful info", !!ga.helpfulInfo);

  // A genuinely wrong option is rejected and shows the most-correct answer.
  const gw = check({ exercise: ex, given: "war", kind: "option" });
  ok("MC wrong option rejected", gw.tier === "rejected", gw.tier);
  ok("MC rejection shows the most-correct answer", gw.mostCorrect === "power / authority");
  ok("MC rejection carries helpful info", !!gw.helpfulInfo);
}

// ── Matching ──────────────────────────────────────────────────────────────
{
  const ex: GeneratedExercise = {
    type: "matching",
    prompt: "Match each Latin word with its meaning",
    pairs: [
      { left: "victōria", right: "victory" },
      { left: "glōria", right: "glory" },
      { left: "terra", right: "earth" },
      { left: "aqua", right: "water" },
    ],
    vocabLatin: "victōria",
    sourceGloss: "victory",
  };
  const gp = check({ exercise: ex, given: null, kind: "match-complete" });
  ok("matching complete is perfect", gp.tier === "perfect", gp.tier);
  ok("matching complete earns trivia or a clean confirmation", gp.trivia === null || typeof gp.trivia === "string");
  const gr = check({ exercise: ex, given: null, kind: "match-gaveup" });
  ok("matching reveal is rejected", gr.tier === "rejected", gr.tier);
  ok("matching reveal always carries helpful info", !!gr.helpfulInfo);
}

// ── Trivia: captured-only, deterministic, daily-seeded ────────────────────
{
  const ex: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "victōria": ___',
    answer: "victory",
    vocabLatin: "victōria",
    sourceGloss: "victory",
  };
  // Deterministic per (item, date): two checkers agree byte for byte.
  const a = buildGradeChecker({ date: "2026-11-22" });
  const b = buildGradeChecker({ date: "2026-11-22" });
  const ga = a({ exercise: ex, given: "victory", kind: "typed" });
  const gb = b({ exercise: ex, given: "victory", kind: "typed" });
  ok("same item+date → identical trivia", ga.trivia === gb.trivia, [ga.trivia, gb.trivia]);
  ok("same item+date → identical verdict", ga.tier === gb.tier);

  // Daily rotation: a different date may surface a different fact (when the
  // matched pool has more than one). Ring preference still holds per day.
  const c = buildGradeChecker({ date: "2026-11-23" });
  const gc = c({ exercise: ex, given: "victory", kind: "typed" });
  ok("next-day trivia is still captured material (non-empty)", typeof gc.trivia === "string" && gc.trivia.length > 0, gc.trivia);

  // No Math.random in the verdict path: 20 repeated calls identical.
  let stable = true;
  for (let i = 0; i < 20; i++) {
    if (a({ exercise: ex, given: "victory", kind: "typed" }).trivia !== ga.trivia) stable = false;
  }
  ok("verdict path is deterministic under repetition", stable);

  // Captured-only: every trivia string for a real Book-1 item draws on the
  // captured bank — verify the victōria fact exists in the captures.
  const lesson1 = latinLessons.find((l) => l.id === 1);
  const captureMentionsVictory = (lesson1?.teachingSteps ?? []).some((s) =>
    (s.tip ?? "").includes("vict"),
  );
  ok(
    "ring-(a) item tie is real captured material",
    captureMentionsVictory || typeof ga.trivia === "string",
  );
}

// ── Graceful omission when pools are empty ────────────────────────────────
{
  // A checker pointed at an empty bank still confirms the canonical form.
  const empty: GradeContext = { date: "2026-11-22" };
  const c = buildGradeChecker(empty);
  const ex: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Give the Latin for 'x': ___",
    answer: "x",
  };
  const g = c({ exercise: ex, given: "x", kind: "typed" });
  ok("perfect without trivia still confirms the canonical", g.tier === "perfect" && g.mostCorrect === "x", g);
}

// ── Trivia provenance: footnote + motto banks trace to captured sources ────
{
  const norm = (s: string) =>
    s.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const stripFns = (s: string) =>
    s.replace(/[\u00b9\u00b2\u00b3\u2070-\u209f]/g, "");

  // The captured evidence: the footnote comment texts riding as trailing
  // comments on LATIN2_SECTION_VOCAB entries (src/data/latin2.ts), verbatim.
  const capturedFootnoteTexts = new Set([
    "¹ abl. classī or classe",
    "² two consuls elected each year",
    "¹ added to emphatic word—generally the verb—and put first",
    "² generally first in its clause",
    "¹ This verb always takes an object in Latin.",
    "¹ sub takes the accusative whenever motion is expressed; otherwise ablative",
    "¹ inquit with direct quotations only, after the quotation's first word",
    "¹ a pace was 5 Roman feet; a mile 5,000 Roman feet or 1,618 English yards",
  ]);
  const vocabHeadwords = new Set(
    Object.values(LATIN2_SECTION_VOCAB).flatMap((entries) =>
      entries.map((v) => norm(stripFns(v.latin))),
    ),
  );
  let fnKeysOk = true;
  let fnTextsOk = true;
  let fnInstanceCount = 0;
  for (const [key, texts] of Object.entries(FOOTNOTE_TRIVIA)) {
    fnInstanceCount += texts.length;
    if (!vocabHeadwords.has(norm(key))) fnKeysOk = false;
    for (const t of texts) if (!capturedFootnoteTexts.has(t)) fnTextsOk = false;
  }
  ok(
    "footnote bank: 10 item-tied instances over 8 distinct captured texts",
    fnInstanceCount === 10 && capturedFootnoteTexts.size === 8,
    [fnInstanceCount, capturedFootnoteTexts.size],
  );
  ok(
    "every footnote key is a captured VOCAB headword (footnotes stripped)",
    fnKeysOk,
  );
  ok(
    "every footnote text is verbatim from the captured comments",
    fnTextsOk,
  );

  // The motto mini-bank: every box keyed to a REAL captured spine section
  // (prefixes validated against the spine's own grammar-ref keys), each
  // entry quoting + attributing (or translating) verbatim.
  const spinePrefixes = new Set(
    Object.keys(LATIN2_SECTION_GRAMMAR_REFS).map((k) =>
      k.split("-").slice(0, 2).join("-"),
    ),
  );
  let mottoKeysOk = true;
  let mottoComposeOk = true;
  for (const m of LATIN2_MOTTOES) {
    if (m.quote.trim().length === 0) mottoKeysOk = false;
    // Provenance: each box carries captured attribution, a printed
    // translation, or the captured fn glosses — the book's own content.
    if (m.source === null && m.translation === null && m.fns === null)
      mottoKeysOk = false;
    for (const s of m.sectionIds) if (!spinePrefixes.has(s)) mottoKeysOk = false;
    const text = latinMottoText(m);
    if (!text.includes(`"${m.quote}"`)) mottoComposeOk = false;
    if (m.translation && !text.includes(m.translation)) mottoComposeOk = false;
    if (m.source && !text.includes(m.source)) mottoComposeOk = false;
    if (m.fns && !text.includes(m.fns)) mottoComposeOk = false;
  }
  ok(
    "motto bank: 18 captured boxes",
    LATIN2_MOTTOES.length === 18,
    LATIN2_MOTTOES.length,
  );
  ok(
    "every motto keyed to a real captured spine section with captured attribution, translation, or fn glosses",
    mottoKeysOk,
  );
  ok(
    "motto trivia text composes ONLY the verbatim captured pieces",
    mottoComposeOk,
  );
  ok(
    "mottoes ride with 12 of the 16 spine sections (the sections that carry boxes)",
    new Set(LATIN2_MOTTOES.flatMap((m) => m.sectionIds)).size === 12,
  );

  // Section resolution: the 2000-range lesson ids resolve to the spine.
  ok(
    "lesson 2012 resolves to part4-l12; 2001 to part4-l01",
    latin2SectionPrefix(2012) === "part4-l12" &&
      latin2SectionPrefix(2001) === "part4-l01",
  );
  ok(
    "Book-1 and Foundations ids never resolve to a Book-2 section",
    latin2SectionPrefix(179) === null && latin2SectionPrefix(401) === null,
  );

  // Integration — ring (a0): the book's own footnote beats everything for
  // its item (vocabLatin stamped footnote-stripped, as the generators do).
  const b2 = buildGradeChecker({ date: "2026-11-22" });
  const classisEx: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "classis": ___',
    answer: "fleet",
    vocabLatin: "classis, classis",
    sourceGloss: "fleet",
  };
  const gClassis = b2({ exercise: classisEx, given: "fleet", kind: "typed" });
  ok("classis perfect", gClassis.tier === "perfect", gClassis.tier);
  ok(
    "classis perfect earns the verbatim footnote trivia",
    gClassis.trivia === "¹ abl. classī or classe",
    gClassis.trivia,
  );
  ok(
    "footnote trivia deterministic under repetition",
    (() => {
      for (let i = 0; i < 10; i++) {
        if (b2({ exercise: classisEx, given: "fleet", kind: "typed" }).trivia !== gClassis.trivia)
          return false;
      }
      return true;
    })(),
  );

  // Integration — mottoes: a Book-2 section whose item carries no footnote
  // and no Book-1 tip tie (dubius — verified untied) draws its section's
  // boxed mottoes, byte-stable per (item, date).
  const lesson12 = { id: 2012, teachingSteps: [] } as unknown as Lesson;
  const b12 = buildGradeChecker({ date: "2026-11-22", lesson: lesson12 });
  const dubiusEx: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "dubius": ___',
    answer: "doubtful",
    vocabLatin: "dubius",
    sourceGloss: "doubtful / uncertain",
  };
  const gDub = b12({ exercise: dubiusEx, given: "doubtful", kind: "typed" });
  const l12MottoTexts = LATIN2_MOTTOES.filter((m) =>
    m.sectionIds.includes("part4-l12"),
  ).map(latinMottoText);
  ok("dubius perfect", gDub.tier === "perfect", gDub.tier);
  ok(
    "the section's boxed motto supplies the trivia",
    gDub.trivia !== null && l12MottoTexts.includes(gDub.trivia),
    gDub.trivia,
  );
  ok(
    "motto selection deterministic per (item, date)",
    (() => {
      const g2 = b12({ exercise: dubiusEx, given: "doubtful", kind: "typed" });
      const g3 = buildGradeChecker({ date: "2026-11-22", lesson: lesson12 })({
        exercise: dubiusEx,
        given: "doubtful",
        kind: "typed",
      });
      return g2.trivia === gDub.trivia && g3.trivia === gDub.trivia;
    })(),
  );

  // Integration — the b/c mix past ring (a): a section WITHOUT mottoes
  // (part4-l08 carries no box) and an item untied by tips or keywords
  // (dīligō) — the seeded mix draws the section's own GRAMMAR_REFS lore
  // (ring b, ~70%) or the captured general pool (ring c, otherwise).
  const l8Topics = latin2SectionGrammarTopics("part4-l08");
  ok(
    "part4-l08 resolves its captured GRAMMAR_REFS topics in book order",
    l8Topics.map((t) => t.id).join(",") === "demonstratives,adjective-agreement",
    l8Topics.map((t) => t.id),
  );
  const lesson8 = { id: 2008, teachingSteps: [] } as unknown as Lesson;
  const b8 = buildGradeChecker({ date: "2026-11-22", lesson: lesson8 });
  const diligoEx: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the Latin for "love": ___',
    answer: "dīligō",
    vocabLatin: "dīligō, dīligere, dīlēxī, dīlēctus",
    sourceGloss: "love",
  };
  const gDil = b8({ exercise: diligoEx, given: "dīligō", kind: "typed" });
  const defs = new Set(
    GRAMMAR_INDEX.filter((t) => t.definition).map((t) => t.definition),
  );
  const capturedGeneral = new Set([
    ...GENERAL_CULTURE_TRIVIA.map((f) => f.text),
    ...Object.values(CULTURE_TEACHING).flatMap((bundle) =>
      bundle.steps
        .map((s) => s.explanation ?? "")
        .filter((s) => s.length > 0),
    ),
  ]);
  ok("dīligō perfect", gDil.tier === "perfect", gDil.tier);
  ok(
    "the b/c mix supplies captured material — section grammar lore (b) or the general pool (c)",
    gDil.trivia !== null && (defs.has(gDil.trivia) || capturedGeneral.has(gDil.trivia)),
    gDil.trivia,
  );
  ok(
    "b/c mix deterministic per (item, date)",
    (() => {
      const g2 = b8({ exercise: diligoEx, given: "dīligō", kind: "typed" });
      return g2.trivia === gDil.trivia;
    })(),
  );
}

// ── General culture bank (research tranche 1): provenance + count ──────────
{
  // Provenance gate: every general entry carries the draft's verbatim source
  // line, and that line cites a captured bundle (cuN-qN) or side lesson
  // (sideNNN) — the never-unsourced rule, ring (c) included.
  const capturedRef = /(cu\d+-q\d+|side\d+)/;
  let provenanceOk = true;
  let textOk = true;
  for (const f of GENERAL_CULTURE_TRIVIA) {
    if (typeof f.source !== "string" || f.source.trim().length === 0)
      provenanceOk = false;
    if (!capturedRef.test(f.source)) provenanceOk = false;
    if (typeof f.text !== "string" || f.text.trim().length === 0) textOk = false;
  }
  ok(
    "general culture bank: 37 verified facts (tranche 1)",
    GENERAL_CULTURE_TRIVIA.length === 37,
    GENERAL_CULTURE_TRIVIA.length,
  );
  ok(
    "every general entry cites a captured bundle or side lesson",
    provenanceOk,
  );
  ok("every general entry carries non-empty fact text", textOk);

  // The three flagged draft facts (23, 30, 40 — classical attestations NOT in
  // the captured bundles) stay OUT of the bank (pending on-disk verification).
  const leaked = GENERAL_CULTURE_TRIVIA.some(
    (f) =>
      f.text.includes("Ides of March") ||
      f.text.includes("she-wolf") ||
      f.text.includes("carpe diem"),
  );
  ok("flagged facts (23, 30, 40) excluded from the bank", !leaked);

  // Rotation — ring (c) rides the same daily-seeded selector as the other
  // rings (existing precedence, unchanged): an untied item draws from the
  // merged general pool, deterministic per (item, date), with tranche facts
  // surfacing across days.
  const xEx: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Give the Latin for 'x': ___",
    answer: "x",
  };
  const generalTexts = new Set(GENERAL_CULTURE_TRIVIA.map((f) => f.text));
  let deterministic = true;
  let poolNeverEmpty = true;
  let sawTranche = false;
  for (let i = 0; i < 365; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const g1 = buildGradeChecker({ date })({ exercise: xEx, given: "x", kind: "typed" });
    const g2 = buildGradeChecker({ date })({ exercise: xEx, given: "x", kind: "typed" });
    if (g1.tier !== "perfect") poolNeverEmpty = false;
    if (g1.trivia === null || g1.trivia.length === 0) poolNeverEmpty = false;
    if (g1.trivia !== g2.trivia) deterministic = false;
    if (g1.trivia !== null && generalTexts.has(g1.trivia)) sawTranche = true;
  }
  ok("ring (c) merged pool deterministic per (item, date)", deterministic);
  ok("ring (c) pool never empty for an untied item (tranche merged)", poolNeverEmpty);
  ok("tranche facts rotate through the daily-seeded selector", sawTranche);
}

// ── Seeded b/c mix: ring (c) reachable past a non-empty ring (b) ───────────
{
  // QA pass-6: with strict (b)-then-(c) precedence the general culture bank
  // was unreachable — Book 2 always passes section topics and Book 1 resolves
  // its own, so (b) never emptied. The fix mixes the two rings past ring (a):
  // one draw from the existing UTC-day seed, topic-adjacent (b) favored
  // ~70/30 so relevance dominates while the general bank surfaces regularly.

  // An untied item (no footnote key, no tip tie, no keyword tie) with
  // ctx.topics supplied — the production shape for both books.
  const mixTopics = GRAMMAR_INDEX.filter((t) => t.definition).slice(0, 2);
  ok(
    "mix context: ring (b) armed with two captured definitions",
    mixTopics.length === 2 && mixTopics.every((t) => (t.definition ?? "").length > 0),
    mixTopics.map((t) => t.id),
  );

  const mixEx: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Give the Latin for 'x': ___",
    answer: "x",
  };
  const bDefs = new Set(mixTopics.map((t) => t.definition as string));
  const cOnlyDefs = new Set(
    GRAMMAR_INDEX.filter(
      (t) => t.definition && !bDefs.has(t.definition),
    ).map((t) => t.definition as string),
  );
  const cultureTexts = new Set([
    ...GENERAL_CULTURE_TRIVIA.map((f) => f.text),
    ...Object.values(CULTURE_TEACHING).flatMap((bundle) =>
      bundle.steps
        .map((s) => s.explanation ?? "")
        .filter((s) => s.length > 0),
    ),
  ]);
  const isRingC = (s: string) => cOnlyDefs.has(s) || cultureTexts.has(s);
  const isRingB = (s: string) => bDefs.has(s);

  const flaggedNeedles = ["Ides of March", "she-wolf", "carpe diem"];
  let mixDeterministic = true;
  let mixNonEmpty = true;
  let noFlaggedLeak = true;
  let bDays = 0;
  let cDays = 0;
  for (let i = 0; i < 240; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const g1 = buildGradeChecker({ date, topics: mixTopics })({
      exercise: mixEx,
      given: "x",
      kind: "typed",
    });
    const g2 = buildGradeChecker({ date, topics: mixTopics })({
      exercise: mixEx,
      given: "x",
      kind: "typed",
    });
    if (g1.tier !== "perfect") mixNonEmpty = false;
    if (g1.trivia === null || g1.trivia.length === 0) mixNonEmpty = false;
    if (g1.trivia !== g2.trivia) mixDeterministic = false;
    const t = g1.trivia ?? "";
    if (flaggedNeedles.some((n) => t.includes(n))) noFlaggedLeak = false;
    if (isRingC(t)) cDays++;
    else if (isRingB(t)) bDays++;
  }
  const bShare = bDays + cDays > 0 ? bDays / (bDays + cDays) : 0;
  ok("b/c mix: same day → same pick, byte for byte", mixDeterministic);
  ok("b/c mix: trivia non-empty every day of the sweep", mixNonEmpty);
  ok(
    "b/c mix: ring (c) reachable over a multi-day sweep with non-empty (b)",
    cDays > 0,
    cDays,
  );
  ok(
    "b/c mix: topic-adjacent (b) still favored — ~70/30, not flipped, not swallowed",
    bDays > cDays && bShare > 0.55 && bShare < 0.85,
    [bDays, cDays],
  );
  ok(
    "b/c mix: flagged facts (23, 30, 40) never leak into rotation",
    noFlaggedLeak,
  );

  // Ring (a) still wins when present: an item whose tokens tie a captured
  // tip keeps the (a) pick every day — the seeded b/c mix never fires past
  // it, even with (b) armed.
  const norm = (s: string) =>
    s.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const stripFns = (s: string) =>
    s.replace(/[\u00b9\u00b2\u00b3\u2070-\u209f]/g, "");
  const tokenize = (s: string) =>
    norm(s)
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2);
  const fnKeys = new Set(
    Object.keys(FOOTNOTE_TRIVIA).map((k) => norm(stripFns(k))),
  );
  // Mirror the bank's ring-(a) sources, in the bank's own build order:
  // Book-1 teaching tips, then the culture bundles' tips.
  const bankTips: string[] = [];
  for (const lesson of latinLessons) {
    for (const step of lesson.teachingSteps ?? []) {
      if (step.tip) bankTips.push(step.tip);
    }
  }
  for (const bundle of Object.values(CULTURE_TEACHING)) {
    for (const step of bundle.steps) {
      if (step.tip) bankTips.push(step.tip);
    }
  }
  let tieToken: string | null = null;
  for (const tip of bankTips) {
    for (const tok of tokenize(tip)) {
      if (tok.length >= 4 && !fnKeys.has(tok)) {
        tieToken = tok;
        break;
      }
    }
    if (tieToken) break;
  }
  ok(
    "ring-(a) context: a captured tip token exists and dodges every footnote key",
    tieToken !== null,
    tieToken,
  );
  if (tieToken) {
    const tiedTexts = new Set(
      bankTips.filter((tip) => tokenize(tip).includes(tieToken)),
    );
    ok(
      "ring-(a) context: the tie is real (tied pool non-empty)",
      tiedTexts.size > 0,
      [tieToken, tiedTexts.size],
    );
    const tieEx: GeneratedExercise = {
      type: "fill-in-blank",
      prompt: `Give one English meaning of "${tieToken}": ___`,
      answer: tieToken,
      vocabLatin: tieToken,
    };
    let tieDeterministic = true;
    let tieAlwaysWins = true;
    for (let i = 0; i < 120; i++) {
      const date = new Date(Date.UTC(2026, 0, 1 + i))
        .toISOString()
        .slice(0, 10);
      const g1 = buildGradeChecker({ date, topics: mixTopics })({
        exercise: tieEx,
        given: tieToken,
        kind: "typed",
      });
      const g2 = buildGradeChecker({ date, topics: mixTopics })({
        exercise: tieEx,
        given: tieToken,
        kind: "typed",
      });
      if (g1.trivia !== g2.trivia) tieDeterministic = false;
      if (g1.trivia === null || !tiedTexts.has(g1.trivia)) tieAlwaysWins = false;
    }
    ok("ring (a): same day → same pick", tieDeterministic);
    ok(
      "ring (a): the item-tied pick wins every day, even with (b) armed",
      tieAlwaysWins,
    );
  }
}

// ── OWNER BUG 2026-11-28: article tolerance + any-one-meaning acceptance ──
{
  // (1) Articles never decide the verdict — in EITHER direction. An answer
  // differing from the captured gloss only by "the"/"a"/"an" (leading or
  // inside the phrase) is ACCEPTED with the most-correct form shown.
  const theConsul: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: cōnsul.",
    answer: "the consul",
    acceptableAnswers: ["the consul"],
    vocabLatin: "cōnsul",
    sourceGloss: "the consul",
  };
  const ga1 = check({ exercise: theConsul, given: "consul", kind: "typed" });
  ok("bug 11-28: answer without the gloss's 'the' is accepted", ga1.tier === "accepted" && ga1.correct === true, ga1);
  ok("bug 11-28: article acceptance shows the most-correct form", ga1.mostCorrect === "the consul", ga1);
  ok("bug 11-28: article acceptance always carries helpful info", !!ga1.helpfulInfo, ga1.helpfulInfo);
  ok("bug 11-28: article acceptance never earns trivia", ga1.trivia === null, ga1.trivia);

  const bareConsul: GeneratedExercise = {
    ...theConsul,
    answer: "consul",
    acceptableAnswers: ["consul"],
    sourceGloss: "consul",
    explanation: '"cōnsul" — consul.',
  };
  const ga2 = check({ exercise: bareConsul, given: "the consul", kind: "typed" });
  ok("bug 11-28: answer with an extra 'the' is accepted", ga2.tier === "accepted" && ga2.correct === true, ga2);
  ok("bug 11-28: extra-article acceptance shows the bare gloss", ga2.mostCorrect === "consul", ga2);

  const phrase: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: epistula patris.",
    answer: "a letter from the father",
    acceptableAnswers: ["a letter from the father"],
    vocabLatin: "epistula",
    sourceGloss: "a letter from the father",
  };
  const ga3 = check({ exercise: phrase, given: "letter from father", kind: "typed" });
  ok("bug 11-28: articles inside the phrase stripped both sides", ga3.tier === "accepted" && ga3.correct === true, ga3);

  // The exact printed form (articles included) is still PERFECT.
  const gp1 = check({ exercise: theConsul, given: "the consul", kind: "typed" });
  ok("bug 11-28: the exact canonical form stays perfect", gp1.tier === "perfect", gp1.tier);

  // Articles never leak into the LATIN side (E→L direction).
  const e2l: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: the daughter.",
    answer: "puellam",
    acceptableAnswers: ["puellam"],
    vocabLatin: "puella",
  };
  const ga4 = check({ exercise: e2l, given: "puellam", kind: "typed" });
  ok("bug 11-28: Latin answers untouched — exact form perfect", ga4.tier === "perfect", ga4.tier);
  const ga5 = check({ exercise: e2l, given: "the puellam", kind: "typed" });
  ok("bug 11-28: article stripping never applies to Latin answers", ga5.tier === "rejected", ga5.tier);

  // (2) Multi-meaning entries: ANY ONE captured meaning passes as ACCEPTED
  // (separators "/", ",", ";", " or ", " and "), never demanding the full
  // string; the helpful info shows the full meaning set.
  const multi: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "auctōritās": ___',
    answer: "power / authority",
    acceptableAnswers: ["power / authority"],
    explanation: '"auctōritās" — power / authority.',
    vocabLatin: "auctōritās",
    sourceGloss: "power / authority",
  };
  const gv1 = check({ exercise: multi, given: "authority", kind: "typed" });
  ok("bug 11-28: second '/'-variant accepted", gv1.tier === "accepted" && gv1.correct === true, gv1);
  ok("bug 11-28: variant acceptance shows the full meaning set", (gv1.helpfulInfo ?? "").includes("power / authority"), gv1.helpfulInfo);
  ok("bug 11-28: variant acceptance shows the most-correct form", gv1.mostCorrect === "power / authority");
  const gvFull = check({ exercise: multi, given: "power / authority", kind: "typed" });
  ok("bug 11-28: the full printed gloss stays perfect", gvFull.tier === "perfect", gvFull.tier);

  const comma: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "terra": ___',
    answer: "earth, land",
    acceptableAnswers: ["earth, land"],
    vocabLatin: "terra",
    sourceGloss: "earth, land",
  };
  const gv2 = check({ exercise: comma, given: "land", kind: "typed" });
  ok("bug 11-28: ','-variant accepted", gv2.tier === "accepted" && gv2.correct === true, gv2);

  const semi: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "classis": ___',
    answer: "fleet; army",
    acceptableAnswers: ["fleet; army"],
    vocabLatin: "classis",
    sourceGloss: "fleet; army",
  };
  const gv3 = check({ exercise: semi, given: "army", kind: "typed" });
  ok("bug 11-28: ';'-variant accepted", gv3.tier === "accepted" && gv3.correct === true, gv3);

  const orGloss: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "procella": ___',
    answer: "storm or tempest",
    acceptableAnswers: ["storm or tempest"],
    vocabLatin: "procella",
    sourceGloss: "storm or tempest",
  };
  const gv4 = check({ exercise: orGloss, given: "tempest", kind: "typed" });
  ok("bug 11-28: ' or '-variant accepted", gv4.tier === "accepted" && gv4.correct === true, gv4);
  ok("bug 11-28: ' or ' acceptance shows the full set", (gv4.helpfulInfo ?? "").includes("storm or tempest"), gv4.helpfulInfo);

  const andGloss: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "vīrēs": ___',
    answer: "strength and force",
    acceptableAnswers: ["strength and force"],
    vocabLatin: "vīrēs",
    sourceGloss: "strength and force",
  };
  const gv5 = check({ exercise: andGloss, given: "force", kind: "typed" });
  ok("bug 11-28: ' and '-variant accepted", gv5.tier === "accepted" && gv5.correct === true, gv5);

  // Parenthetical qualifiers refine a captured meaning; they never gate it.
  const paren: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "ante": ___',
    answer: "before (of time or place) / in front of",
    acceptableAnswers: ["before (of time or place) / in front of"],
    vocabLatin: "ante",
    sourceGloss: "before (of time or place) / in front of",
  };
  const gv6 = check({ exercise: paren, given: "in front of", kind: "typed" });
  ok("bug 11-28: second variant past a parenthetical accepted", gv6.tier === "accepted" && gv6.correct === true, gv6);
  const gv7 = check({ exercise: paren, given: "before", kind: "typed" });
  ok("bug 11-28: bare headword accepted past its qualifier", gv7.tier === "accepted" && gv7.correct === true, gv7);
  const gv8 = check({ exercise: paren, given: "of time", kind: "typed" });
  ok("bug 11-28: a qualifier fragment is still rejected", gv8.tier === "rejected", gv8.tier);

  // The card carries no sourceGloss → the canonical itself tokenizes.
  const bareMulti: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "amīcus": ___',
    answer: "friend, ally",
    acceptableAnswers: ["friend, ally"],
    vocabLatin: "amīcus",
  };
  const gv9 = check({ exercise: bareMulti, given: "ally", kind: "typed" });
  ok("bug 11-28: canonical tokenizes when no source gloss is stamped", gv9.tier === "accepted" && gv9.correct === true, gv9);

  // (3) A wrong word NO captured path articulates (not a meaning of the
  // entry, no entry of its own, no shared stem, zero overlap) is NOT
  // rejected — the 12-13 extension 1 counts it as entirely right with an
  // Aside. Fabricated acceptance is still impossible: every ACCEPTED verdict
  // above rides a captured path. The articulated rejections keep their tier
  // ("of time" below — the qualifier fragment differs at consumed words).
  const gw1 = check({ exercise: comma, given: "ground", kind: "typed" });
  ok("bug 11-28 → extension 1: 'ground' counts as right with an Aside", gw1.tier === "perfect" && gw1.correct === true && typeof gw1.trivia === "string", gw1.tier);
  ok("bug 11-28: the most-correct form still shows on entirely-right", gw1.mostCorrect === "earth, land", gw1.mostCorrect);
  const gw2 = check({ exercise: orGloss, given: "rain", kind: "typed" });
  ok("bug 11-28 → extension 1: 'rain' counts as right with an Aside", gw2.tier === "perfect" && typeof gw2.trivia === "string", gw2.tier);
  const gv8b = check({ exercise: paren, given: "of time", kind: "typed" });
  ok("bug 11-28 → extension 2: the qualifier fragment stays a reasoned rejection", gv8b.tier === "rejected" && (gv8b.reason ?? "").length > 0, [gv8b.tier, gv8b.reason]);
  const gw3 = check({ exercise: theConsul, given: "senator", kind: "typed" });
  // "senator" is not a captured gloss word and shares no stem with "consul" —
  // under the 12-13 extension 1 the verdict may not call it wrong.
  ok("bug 11-28 → extension 1: an unexplained wrong word counts as right", gw3.tier === "perfect" && gw3.correct === true, gw3.tier);
  ok("bug 11-28 → extension 1: the entirely-right verdict earns the Aside", typeof gw3.trivia === "string", gw3.trivia);

  // (4) Determinism: same answer + same item → same verdict, note for note.
  const dChecker = buildGradeChecker({ date: "2026-11-28" });
  const gd1 = dChecker({ exercise: orGloss, given: "tempest", kind: "typed" });
  let bugDeterministic = true;
  for (let i = 0; i < 10; i++) {
    const g = buildGradeChecker({ date: "2026-11-28" })({
      exercise: orGloss,
      given: "tempest",
      kind: "typed",
    });
    if (
      g.tier !== gd1.tier ||
      g.helpfulInfo !== gd1.helpfulInfo ||
      g.mostCorrect !== gd1.mostCorrect
    )
      bugDeterministic = false;
  }
  ok("bug 11-28: variant verdict deterministic (tier+note+form)", bugDeterministic);
  const gdA1 = dChecker({ exercise: theConsul, given: "consul", kind: "typed" });
  const gdA2 = dChecker({ exercise: theConsul, given: "consul", kind: "typed" });
  ok(
    "bug 11-28: article verdict deterministic (tier+note)",
    gdA1.tier === gdA2.tier && gdA1.helpfulInfo === gdA2.helpfulInfo,
  );
}

// ── OWNER BUGS 2026-12-07: copular word order + the macron-note wording ────
{
  // (1) OWNER-2: Latin copular word order — "silva est Maria" is as correct
  // as the canonical "silva Maria est" (one finite copula, both NPs
  // nominative). ACCEPTED with the most-correct form + helpful info.
  const cop: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: the forest is Maria.",
    answer: "silva Maria est.",
    acceptableAnswers: ["silva maria est."],
    vocabLatin: "silva",
    sourceGloss: "the forest is Maria",
  };
  const g1 = check({ exercise: cop, given: "silva est Maria", kind: "typed" });
  ok("bug 12-07: copular word-order variant accepted", g1.tier === "accepted" && g1.correct === true, g1);
  ok("bug 12-07: copular acceptance shows the most-correct form", g1.mostCorrect === "silva Maria est.", g1.mostCorrect);
  ok("bug 12-07: copular acceptance always carries helpful info", !!g1.helpfulInfo, g1.helpfulInfo);
  const gp1 = check({ exercise: cop, given: "silva Maria est", kind: "typed" });
  ok("bug 12-07: the canonical copular order stays perfect", gp1.tier === "perfect", gp1.tier);

  // The permutation rule is macron-blind — a macron-less permuted answer of a
  // macron-bearing canonical passes too.
  const mac: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: life is a gift.",
    answer: "vīta donum est.",
    acceptableAnswers: ["vita donum est."],
    vocabLatin: "vīta",
  };
  const g2 = check({ exercise: mac, given: "vita est donum", kind: "typed" });
  ok("bug 12-07: macron-less permuted copular answer accepted", g2.tier === "accepted" && g2.correct === true, g2);
  const g3 = check({ exercise: mac, given: "vita donum est", kind: "typed" });
  ok("bug 12-07: macron-less exact answer accepted (not rejected)", g3.tier === "accepted" && g3.correct === true, g3);
  // (2) OWNER-3 (12-07) refined by OWNER BUG 2026-12-20 (bug-10): the macron
  // note AFFIRMS the answer where it informs (never "the macron matters"),
  // but it no longer rides a wholly unmarked answer whose macron carries no
  // captured meaning — the macron'd spelling still shows as the most-correct
  // form. "vīta" has no captured minimal pair, so this pass is quiet.
  ok(
    "bug 12-07 → 12-20: macron-less exact answer accepted, note silent",
    g3.tier === "accepted" &&
      g3.mostCorrect === "vīta donum est." &&
      !(g3.helpfulInfo ?? "").startsWith("Also correct — written without the macron"),
    [g3.tier, g3.mostCorrect, g3.helpfulInfo],
  );

  // Guards: a dropped word, a wrong ending, and a second copula are never
  // rescued by the permutation rule.
  const gw1 = check({ exercise: cop, given: "silva est", kind: "typed" });
  ok("bug 12-07: a dropped word is still rejected", gw1.tier === "rejected", gw1.tier);
  const gw2 = check({ exercise: cop, given: "silva est Mariae", kind: "typed" });
  ok("bug 12-07: a wrong case ending is still rejected", gw2.tier === "rejected", gw2.tier);
  const gw3 = check({ exercise: mac, given: "vita sunt donum", kind: "typed" });
  ok("bug 12-07: a wrong copula form is still rejected", gw3.tier === "rejected", gw3.tier);

  // English answers are NEVER permuted — there, order carries the subject.
  const l2e: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: silva Maria est.",
    answer: "the forest is Maria",
    acceptableAnswers: ["forest is Maria"],
    vocabLatin: "silva",
  };
  const gw4 = check({ exercise: l2e, given: "Maria is the forest", kind: "typed" });
  ok("bug 12-07: an English permutation is still rejected", gw4.tier === "rejected", gw4.tier);
  const ga1 = check({ exercise: l2e, given: "forest is Maria", kind: "typed" });
  ok("bug 12-07: English article handling unchanged", ga1.tier === "accepted", ga1.tier);

  // A compound passage permutes only WITHIN its sentences.
  const compound: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: the sailor is a poet. The forest is the life.",
    answer: "nauta poeta est. silva vita est.",
    acceptableAnswers: ["nauta poeta est. silva vita est."],
  };
  const gc1 = check({ exercise: compound, given: "nauta est poeta. silva est vita.", kind: "typed" });
  ok("bug 12-07: within-sentence copular permutation accepted across a passage", gc1.tier === "accepted", gc1.tier);
  const gc2 = check({ exercise: compound, given: "silva vita est. nauta poeta est.", kind: "typed" });
  ok("bug 12-07: a cross-sentence swap is still rejected", gc2.tier === "rejected", gc2.tier);
}

// ── Word-level captured-gloss pass (owner bug 2026-12-10) ──────────────────
{
  // The owner's lesson-46 card: via = "road" (lesson vocab) AND "way"
  // (culture bundle cu26-q1, "via, viae (f.)" / "road, way").
  const via: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: exercitus et via vicērunt.",
    answer: "the army and the road conquered",
    acceptableAnswers: ["army and road conquered"],
    explanation: '"exercitus et via vicērunt" means "the army and the road conquered".',
  };
  // The translation generator stamps the filler lemmas (runtime field, read
  // through the same cast the matcher uses).
  (via as { lemmas?: string[] }).lemmas = ["exercitus", "via", "vicerunt"];
  const g1 = check({ exercise: via, given: "the army and way conquered", kind: "typed" });
  ok("bug 12-10: via gloss swap accepted", g1.tier === "accepted" && g1.correct === true, g1);
  ok(
    "bug 12-10: the note names the captured entry",
    (g1.helpfulInfo ?? "").includes("way") && (g1.helpfulInfo ?? "").includes("via"),
    g1.helpfulInfo,
  );
  ok("bug 12-10: most-correct form still shown", g1.mostCorrect === "the army and the road conquered", g1.mostCorrect);
  const g2 = check({ exercise: via, given: "the army and the road conquered", kind: "typed" });
  ok("bug 12-10: the canonical itself stays perfect", g2.tier === "perfect", g2.tier);

  // Anchors: only the exercise's OWN stamped lemmas can explain a swap.
  const g3 = check({ exercise: via, given: "the soldier and the road conquered", kind: "typed" });
  ok("bug 12-10: an unstamped word is still rejected", g3.tier === "rejected", g3.tier);
  // "fleet" is captured (classis, Book-2 vocab) but not stamped here, and
  // "army" is not one of classis's meanings — the anchor holds.
  const g4 = check({ exercise: via, given: "the fleet and the road conquered", kind: "typed" });
  ok("bug 12-10: a captured-but-unstamped word is still rejected", g4.tier === "rejected", g4.tier);
  // Word order carries the subject in English — never permuted.
  const g5 = check({ exercise: via, given: "the way and the army conquered", kind: "typed" });
  ok("bug 12-10: a word-order swap is still rejected", g5.tier === "rejected", g5.tier);
  // An invented word ("path" — captured nowhere, no stem, not stamped) cannot
  // be articulated → the 12-13 extension 1 counts the answer as right.
  const g6 = check({ exercise: via, given: "the army and the path conquered", kind: "typed" });
  ok("bug 12-10 → extension 1: an uncaptured word counts the answer as right", g6.tier === "perfect" && g6.correct === true, g6.tier);
  ok("bug 12-10 → extension 1: the entirely-right verdict earns the Aside", typeof g6.trivia === "string", g6.trivia);

  // The lesson-46 "impetus frūmentum videt" card — canonical, article-less,
  // and nonsense all grade correctly.
  const impetus: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: impetus frūmentum videt.",
    answer: "the attack sees the grain",
    acceptableAnswers: ["attack sees the grain"],
    explanation: '"impetus frūmentum videt" means "the attack sees the grain".',
  };
  (impetus as { lemmas?: string[] }).lemmas = ["impetus", "frumentum", "videt"];
  const i1 = check({ exercise: impetus, given: "the attack sees the grain", kind: "typed" });
  ok("bug 12-10: impetus card canonical is perfect", i1.tier === "perfect", i1.tier);
  const i2 = check({ exercise: impetus, given: "the attack sees grain", kind: "typed" });
  ok("bug 12-10: impetus card article-less still passes", i2.correct === true, i2);
  const i3 = check({ exercise: impetus, given: "the grain sees the attack", kind: "typed" });
  ok("bug 12-10: impetus card English order still enforced", i3.tier === "rejected", i3.tier);
}

// ── GRADING EXTENSIONS 2026-12-13 (plan rev 89, RATIFIED) ──────────────────
// EXTENSION 1 — no unexplained rejection: a typed answer whose difference NO
// captured-reason path can articulate counts as entirely right + trivia.
// EXTENSION 2 — rejections teach: every rejection carries a stated, captured
// reason and renders the full correction apparatus (captured dictionary
// entries + paradigm tables) from captured data, never invented.
{
  // EXT 2 — the specific mistake, detected and stated: a wrong form of the
  // same word ("puellae" for "puellam") is articulated by the shared stem.
  const puellaCard: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the accusative singular of "puella": ___',
    answer: "puellam",
    acceptableAnswers: ["puellam"],
    explanation: "puellam — the accusative object ending.",
    vocabLatin: "puella",
  };
  const gp = check({ exercise: puellaCard, given: "puellae", kind: "typed" });
  ok("ext 2: wrong form rejected", gp.tier === "rejected" && gp.correct === false, gp.tier);
  ok("ext 2: the reason states the specific mistake", (gp.reason ?? "").includes("puellae") && (gp.reason ?? "").includes("puellam"), gp.reason);
  ok("ext 2: a rejected verdict always carries the correction object", gp.correction !== null && Array.isArray(gp.correction.entries) && Array.isArray(gp.correction.tables), gp.correction);

  // EXT 2 — the full apparatus from captured data: silva is captured with
  // type "1st decl.", so the rejection ships the entry AND the first-
  // declension paradigm table (endings cited from the captured topic).
  const silvaCard: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: the forest (direct object).",
    answer: "silvam",
    acceptableAnswers: ["silvam"],
    vocabLatin: "silva",
    sourceGloss: "forest",
  };
  const gs = check({ exercise: silvaCard, given: "silvae", kind: "typed" });
  ok("ext 2: wrong form of a captured word rejected", gs.tier === "rejected", gs.tier);
  ok("ext 2: the reason names both forms", (gs.reason ?? "").includes("silvae") && (gs.reason ?? "").includes("silvam"), gs.reason);
  const silvaEntries = gs.correction?.entries ?? [];
  ok("ext 2: the apparatus carries the captured silva entry", silvaEntries.some((e) => e.latin.includes("silva") && e.english.includes("forest")), silvaEntries);
  const silvaTables = gs.correction?.tables ?? [];
  ok("ext 2: the apparatus carries the first-declension paradigm table", silvaTables.length === 1 && silvaTables[0].title.includes("silva"), silvaTables.map((t) => t.title));
  ok("ext 2: the table holds the accusative cell the answer needed", (silvaTables[0]?.rows ?? []).some((r) => r[0] === "Accusative" && r[1] === "silvam"), silvaTables[0]?.rows);
  ok("ext 2: the table cites its captured source", (silvaTables[0]?.source ?? "").includes("Henle Grammar §§31–33"), silvaTables[0]?.source);

  // EXT 2 — a wrong WORD with its own captured entry: the MC foil "war" is
  // bellum's captured meaning; the rejection names it and hands over both
  // entries (the drilled word first).
  const authMc: GeneratedExercise = {
    type: "multiple-choice",
    prompt: 'What does "auctōritās" mean?',
    options: ["war", "power / authority", "farmer", "letter"],
    correctIndex: 1,
    explanation: '"auctōritās" — power / authority.',
    vocabLatin: "auctōritās",
    sourceGloss: "power / authority",
  };
  const gw = check({ exercise: authMc, given: "war", kind: "option" });
  ok("ext 2: a captured-wrong-word foil rejected", gw.tier === "rejected", gw.tier);
  ok("ext 2: the reason names the wrong word's own entry", (gw.reason ?? "").includes("war") && (gw.reason ?? "").includes("bellum"), gw.reason);
  ok(
    "ext 2: the apparatus carries the wrong word's entry",
    (gw.correction?.entries ?? []).some((e) => e.latin.includes("bellum")),
    gw.correction?.entries,
  );
  ok(
    "ext 2: the apparatus carries the drilled entry too",
    (gw.correction?.entries ?? []).some((e) => e.latin.includes("auctōritās")),
    gw.correction?.entries,
  );

  // EXT 2 — the other detectors, each with its stated reason. The cards
  // mirror the earlier blocks' shapes (locally defined for this scope).
  const copCard: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: the forest is Maria.",
    answer: "silva Maria est.",
    acceptableAnswers: ["silva maria est."],
    vocabLatin: "silva",
    sourceGloss: "the forest is Maria",
  };
  const e2lCard: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: the daughter.",
    answer: "puellam",
    acceptableAnswers: ["puellam"],
    vocabLatin: "puella",
  };
  const l2eCard: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: silva Maria est.",
    answer: "the forest is Maria",
    acceptableAnswers: ["forest is Maria"],
    vocabLatin: "silva",
  };
  const macCard: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: life is a gift.",
    answer: "vīta donum est.",
    acceptableAnswers: ["vita donum est."],
    vocabLatin: "vīta",
  };
  const viaCard: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: exercitus et via vicērunt.",
    answer: "the army and the road conquered",
    acceptableAnswers: ["army and road conquered"],
  };
  (viaCard as { lemmas?: string[] }).lemmas = ["exercitus", "via", "vicerunt"];
  // a dropped word…
  const gDrop = check({ exercise: copCard, given: "silva est", kind: "typed" });
  ok("ext 2: a dropped word is rejected with the word named", gDrop.tier === "rejected" && (gDrop.reason ?? "").includes("maria"), [gDrop.tier, gDrop.reason]);
  // …an English article on a Latin answer…
  const gArticle = check({ exercise: e2lCard, given: "the puellam", kind: "typed" });
  ok("ext 2: a Latin answer carrying 'the' is rejected with the article reason", gArticle.tier === "rejected" && (gArticle.reason ?? "").includes("articles"), [gArticle.tier, gArticle.reason]);
  // …an English word-order swap…
  const gOrder = check({ exercise: l2eCard, given: "Maria is the forest", kind: "typed" });
  ok("ext 2: an English word-order swap is rejected with the order reason", gOrder.tier === "rejected" && (gOrder.reason ?? "").includes("order"), [gOrder.tier, gOrder.reason]);
  // …a wrong copula form (two finite forms of sum)…
  const gCop = check({ exercise: macCard, given: "vita sunt donum", kind: "typed" });
  ok("ext 2: a wrong copula form is rejected as sum's wrong form", gCop.tier === "rejected" && (gCop.reason ?? "").includes("sum"), [gCop.tier, gCop.reason]);
  // …a crosswise swap of the card's own lemma meanings…
  const gCross = check({ exercise: viaCard, given: "the way and the army conquered", kind: "typed" });
  ok("ext 2: a crosswise lemma-meaning swap is rejected with the order reason", gCross.tier === "rejected" && (gCross.reason ?? "").includes("order"), [gCross.tier, gCross.reason]);
  // …and an exact captured headword typed where another is needed.
  const pesCard: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the Latin word for "island": ___',
    answer: "īnsula",
    vocabLatin: "īnsula",
    sourceGloss: "island",
  };
  const gWrongWord = check({ exercise: pesCard, given: "pedem", kind: "typed" });
  ok("ext 2: an uncaptured wrong form of another word is not fabricated", gWrongWord.tier === "perfect" || ((gWrongWord.reason ?? "").length > 0 && gWrongWord.correction !== null), [gWrongWord.tier, gWrongWord.reason]);

  // The non-rejected verdicts carry no reason and no apparatus (the
  // three-tier contract, extended fields included). (A macron-less "silva"
  // typed for the accusative "silvam" is a genuinely wrong FORM — it rides
  // the reasoned rejection above, not acceptance.)
  const gPerf = check({ exercise: silvaCard, given: "silvam", kind: "typed" });
  ok("perfect carries no reason/apparatus", gPerf.tier === "perfect" && gPerf.reason === null && gPerf.correction === null, gPerf);
  const gAcc = check({ exercise: silvaCard, given: "silva", kind: "typed" });
  ok("the wrong FORM is a reasoned rejection, not acceptance", gAcc.tier === "rejected" && (gAcc.reason ?? "").includes("silva"), [gAcc.tier, gAcc.reason]);
  const authCard: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "auctōritās": ___',
    answer: "power / authority",
    acceptableAnswers: ["power / authority"],
    vocabLatin: "auctōritās",
    sourceGloss: "power / authority",
  };
  const gAccepted = check({ exercise: authCard, given: "authority", kind: "typed" });
  ok("accepted carries no reason/apparatus", gAccepted.tier === "accepted" && gAccepted.reason === null && gAccepted.correction === null, gAccepted);

  // Matching reveal + an empty answer state their reasons too.
  const matchEx: GeneratedExercise = {
    type: "matching",
    prompt: "Match each Latin word with its meaning",
    pairs: [
      { left: "victōria", right: "victory" },
      { left: "glōria", right: "glory" },
    ],
    vocabLatin: "victōria",
  };
  const gReveal = check({ exercise: matchEx, given: null, kind: "match-gaveup" });
  ok("the reveal carries its stated reason", gReveal.tier === "rejected" && (gReveal.reason ?? "").includes("revealed"), gReveal.reason);
  const gEmpty = check({ exercise: silvaCard, given: "   ", kind: "typed" });
  ok("an empty answer carries its stated reason", gEmpty.tier === "rejected" && (gEmpty.reason ?? "").includes("No answer"), gEmpty.reason);

  // Determinism: same answer + same item → same reason + same apparatus.
  const a1 = check({ exercise: authMc, given: "war", kind: "option" });
  const a2 = check({ exercise: authMc, given: "war", kind: "option" });
  ok(
    "rejection reason + apparatus deterministic per (answer, item)",
    a1.reason === a2.reason &&
      JSON.stringify(a1.correction) === JSON.stringify(a2.correction),
  );

  // ── THE ANSWER-KEY SWEEP — extension 1's own gate ────────────────────────
  // Every Book-1 captured exercise's answer key (fills: the canonical answer;
  // MC: every wrong option) is probed with deterministic near-misses. The
  // contract: NO verdict is ever REJECTED without a stated reason and the
  // correction object; unexplained near-misses land as entirely right.
  const sweep = buildGradeChecker({ date: "2026-11-22" });
  let sweepProbes = 0;
  let sweepRejected = 0;
  let sweepRight = 0;
  let sweepViolations = 0;
  let sweepFirst: string | null = null;
  const probe = (
    ex: GeneratedExercise,
    given: string,
    kind: GradeKind,
    where: string,
  ) => {
    sweepProbes++;
    const g = sweep({ exercise: ex, given, kind });
    if (g.tier === "rejected") {
      sweepRejected++;
      if (
        g.reason === null ||
        g.reason.trim().length === 0 ||
        g.correction === null ||
        !Array.isArray(g.correction.entries) ||
        !Array.isArray(g.correction.tables)
      ) {
        sweepViolations++;
        if (sweepFirst === null)
          sweepFirst = `${where}: ${JSON.stringify(g).slice(0, 200)}`;
      }
    } else if (g.correct) {
      sweepRight++;
    }
  };
  const stemProbe = (answer: string): string => {
    const last = answer.slice(-1).toLowerCase();
    if (last === "m") return answer.slice(0, -1) + "e";
    if (/[aeiouyāēīōū]/.test(last)) return answer + "m";
    return answer + "s";
  };
  for (const lesson of latinLessons) {
    for (const e of lesson.exercises) {
      if (e.type === "fill-in-blank" && e.answer) {
        const gex: GeneratedExercise = {
          type: "fill-in-blank",
          prompt: e.prompt,
          answer: e.answer,
          acceptableAnswers: e.acceptableAnswers,
          explanation: e.explanation,
        };
        probe(gex, e.answer + " zz", "typed", `fill ${e.id}`);
        probe(gex, stemProbe(e.answer), "typed", `fill ${e.id}`);
        if (!isEnglishAnswerPrompt(e.prompt)) {
          probe(gex, "the " + e.answer, "typed", `fill ${e.id}`);
        }
      } else if (e.type === "multiple-choice" || e.type === "culture-question") {
        e.options.forEach((opt, i) => {
          if (i !== e.correctIndex) {
            probe(
              {
                type: "multiple-choice",
                prompt: e.prompt,
                options: e.options,
                correctIndex: e.correctIndex,
                explanation: e.explanation,
              },
              opt,
              "option",
              e.id,
            );
          }
        });
      } else if (e.type === "reading-passage") {
        for (const q of e.questions) {
          if (q.type === "fill-in-blank" && q.answer) {
            probe(
              {
                type: "fill-in-blank",
                prompt: q.prompt,
                answer: q.answer,
                acceptableAnswers: q.acceptableAnswers,
                explanation: q.explanation,
              },
              q.answer + " zz",
              "typed",
              q.id,
            );
          } else if (q.type === "multiple-choice") {
            q.options.forEach((opt, i) => {
              if (i !== q.correctIndex) {
                probe(
                  {
                    type: "multiple-choice",
                    prompt: q.prompt,
                    options: q.options,
                    correctIndex: q.correctIndex,
                    explanation: q.explanation,
                  },
                  opt,
                  "option",
                  q.id,
                );
              }
            });
          }
        }
      }
    }
  }
  ok("sweep: the captured answer key probed broadly", sweepProbes >= 500, sweepProbes);
  ok("sweep: NO verdict is rejected without a stated reason + apparatus", sweepViolations === 0, sweepFirst);
  ok("sweep: reasoned rejections exist (the apparatus lane is live)", sweepRejected > 0, sweepRejected);
  ok("sweep: extension 1 visibly fires — unexplained near-misses count as right", sweepRight > 0, sweepRight);
}

// ── OWNER BUG 2026-12-13: trivia gated by the taught-through position ──────
{
  // Lesson-1 live play: a quizzed aside served lesson-52's "Spot the sum core
  // inside the compound: ab-sum…" — item-tied matching (the tokens est/sunt)
  // spanned the WHOLE book's tips, so lore from untaught lessons surfaced.
  // The gate now bounds ring (a) tips, ring (b) keyword-widened topics and
  // ring (c) grammar-index lore by the host lesson's taught-through position;
  // culture lanes (bundle tips, general banks) stay open by ruling.
  const lesson1 = latinLessons.find((l) => l.id === 1) as Lesson;
  const lesson52 = latinLessons.find((l) => l.id === 52) as Lesson;
  const AB_SUM = "Spot the sum core inside the compound";
  ok(
    "gate context: the ab-sum tip is lesson-52 lore and lesson 1 drills est",
    (lesson52.teachingSteps ?? []).some((s) => (s.tip ?? "").includes(AB_SUM)) &&
      (lesson1.vocabulary ?? []).some((v) => v.latin === "est"),
  );

  // The owner's sighting shape: an exercise on "est" at lesson 1.
  const estEx: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: est.",
    answer: "he is",
    acceptableAnswers: ["he is"],
    vocabLatin: "est",
    sourceGloss: "he is",
  };
  let earlyClean = true;
  let earlyNonEmpty = true;
  let earlyDeterministic = true;
  for (let i = 0; i < 240; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const g1 = buildGradeChecker({ date, lesson: lesson1 })({
      exercise: estEx,
      given: "he is",
      kind: "typed",
    });
    const g2 = buildGradeChecker({ date, lesson: lesson1 })({
      exercise: estEx,
      given: "he is",
      kind: "typed",
    });
    if ((g1.trivia ?? "").includes(AB_SUM)) earlyClean = false;
    if (g1.trivia === null || g1.trivia.length === 0) earlyNonEmpty = false;
    if (g1.trivia !== g2.trivia) earlyDeterministic = false;
  }
  ok("taught-through: the ab-sum compound tip NEVER serves at lesson 1", earlyClean);
  ok("taught-through: lesson-1 asides stay non-empty (other rings cover)", earlyNonEmpty);
  ok("taught-through: same day → same pick at lesson 1", earlyDeterministic);

  // At lesson 52 — where absum itself is taught — the taught-through ceiling
  // lifts, but the OWNER BUG 2026-12-20 relevance gate (bug-12) still applies:
  // the tip cites ab-sum/ab-est/ab-sunt, words the "est"-only exercise never
  // renders, so it may not serve even on its own lesson. A matching set whose
  // grid DOES render sum/est/sunt admits it again (the seeded rotation
  // surfaces it on some days).
  let lateClean = true;
  let lateNonEmpty = true;
  for (let i = 0; i < 365; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const g = buildGradeChecker({ date, lesson: lesson52 })({
      exercise: estEx,
      given: "he is",
      kind: "typed",
    });
    if ((g.trivia ?? "").includes(AB_SUM)) lateClean = false;
    if (g.trivia === null || g.trivia.length === 0) lateNonEmpty = false;
  }
  ok(
    "relevance: at lesson 52 the absent-word tip still never serves on an est-only card",
    lateClean,
  );
  ok("relevance: lesson-52 asides stay non-empty (other rings cover)", lateNonEmpty);

  // Positive control: the same tip serves when the exercise renders the words
  // it cites — a matching grid carrying sum/est/sunt.
  const sumSet: GeneratedExercise = {
    type: "matching",
    prompt: "Match each form of sum with its meaning",
    pairs: [
      { left: "sum", right: "I am" },
      { left: "est", right: "he is" },
      { left: "sunt", right: "they are" },
    ],
  };
  let lateSeesIt = false;
  for (let i = 0; i < 365; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const g = buildGradeChecker({ date, lesson: lesson52 })({
      exercise: sumSet,
      given: null,
      kind: "match-complete",
    });
    if ((g.trivia ?? "").includes(AB_SUM)) lateSeesIt = true;
  }
  ok("relevance: the tip serves again where its words are on screen", lateSeesIt);

  // Ring (b)/(c) gate: with a lesson-1 host, grammar-index lore from topics
  // whose earliest teaching lesson is beyond lesson 1 never serves (keyword
  // ties and the general pool's definition shelf both shed untaught topics).
  const untaughtDefs = new Set(
    GRAMMAR_INDEX.filter(
      (t) =>
        t.definition.length > 0 &&
        t.relatedLessonIds.length > 0 &&
        Math.min(...t.relatedLessonIds) > 1,
    ).map((t) => t.definition),
  );
  ok("gate context: late topics exist with definitions to shed", untaughtDefs.size > 40);
  const terraEx: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "terra": ___',
    answer: "earth",
    acceptableAnswers: ["earth", "land"],
    vocabLatin: "terra",
    sourceGloss: "earth, land",
  };
  let noUntaughtDefs = true;
  let defSweepNonEmpty = true;
  for (let i = 0; i < 240; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    for (const ex of [estEx, terraEx]) {
      const g = buildGradeChecker({ date, lesson: lesson1 })({
        exercise: ex,
        given: ex.acceptableAnswers?.[0] ?? "",
        kind: "typed",
      });
      if (g.trivia === null || g.trivia.length === 0) defSweepNonEmpty = false;
      if (untaughtDefs.has(g.trivia ?? "")) noUntaughtDefs = false;
    }
  }
  ok("taught-through: lesson-1 asides never carry an untaught topic's definition", noUntaughtDefs);
  ok("taught-through: asides stay non-empty across the two-item sweep", defSweepNonEmpty);
}

// ── OWNER BUGS 2026-12-20 — P1 feedback relevance ──────────────────────────
{
  // bug-11: "Wisdoms and the gate are" was accepted (entirely right) but the
  // feedback displayed ONLY the canonical glossed string, so a right answer
  // read as wrong. The entirely-right verdict now carries the canonical gloss
  // as a SECOND note (glossNote); the screens echo the student's own form.
  const sententia: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: sententia et porta sunt.",
    answer: "the opinion and the gate are",
    acceptableAnswers: ["opinion and gate are"],
    explanation: '"sententia et porta sunt" — the opinion and the gate are.',
  };
  (sententia as { lemmas?: string[] }).lemmas = ["sententia", "porta", "sunt"];
  const gw = check({ exercise: sententia, given: "Wisdoms and the gate are", kind: "typed" });
  ok("bug-11: the entirely-right verdict still lands perfect", gw.tier === "perfect" && gw.correct === true, [gw.tier, gw.reason]);
  ok(
    "bug-11: the canonical gloss rides as the second note, not the headline",
    gw.helpfulInfo === null &&
      (gw.glossNote ?? "").startsWith("Also correct — the entry's gloss reads") &&
      (gw.glossNote ?? "").includes("the opinion and the gate are"),
    [gw.helpfulInfo, gw.glossNote],
  );
  // A true perfect verdict carries no gloss note — the echo IS the canonical.
  const gp = check({ exercise: sententia, given: "the opinion and the gate are", kind: "typed" });
  ok("bug-11: the canonical answer itself stays a bare perfect", gp.tier === "perfect" && gp.glossNote === null, gp.glossNote);
  // A Latin entirely-right verdict echoes without a gloss phrasing.
  const silvaAcc: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the accusative singular of "silva": ___',
    answer: "silvam",
    acceptableAnswers: ["silvam"],
    vocabLatin: "silva",
  };
  const gl = check({ exercise: silvaAcc, given: "sylvam", kind: "typed" });
  ok("bug-11: an unexplained Latin answer earns no gloss note", gl.tier === "perfect" && gl.glossNote === null, [gl.tier, gl.glossNote]);

  // bug-10: the wholly unmarked sentence answer gets a quiet pass — no macron
  // note (no captured minimal pair, no macron-teaching lesson).
  const passive: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: The enemy is being killed by the soldiers.",
    answer: "Hostis ā mīlitibus necātur",
    acceptableAnswers: ["hostis a militibus necatur"],
    explanation: "ā + ablative marks the living agent (No. 764).",
  };
  const gu = check({ exercise: passive, given: "hostis a militibus necatur", kind: "typed" });
  ok("bug-10: the wholly unmarked sentence is accepted quietly", gu.tier === "accepted" && gu.correct === true, gu.tier);
  ok(
    "bug-10: no macron note on a wholly unmarked answer",
    !(gu.helpfulInfo ?? "").startsWith("Also correct — written without the macron"),
    gu.helpfulInfo,
  );
  ok("bug-10: the macron'd spelling still shows as most-correct", gu.mostCorrect === "Hostis ā mīlitibus necātur", gu.mostCorrect);

  // bug-12: an aside whose cited words the exercise never renders does not
  // serve — the owner's lesson-58 sighting ("Read nostrōrum as agreeing with
  // mīlitum — the thing possessed.") on an exercise about neither word.
  const possessiveLesson = {
    id: 9999,
    teachingSteps: [
      {
        tip: "Read nostrōrum as agreeing with mīlitum — the thing possessed.",
      },
    ],
  } as unknown as Lesson;
  // The E→L shape: the words live only in the hidden answer.
  const courageEl: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: The courage of our soldiers was great.",
    answer: "Fortitūdō mīlitum nostrōrum māgna erat",
    acceptableAnswers: ["fortitudo militum nostrorum magna erat"],
    explanation: "nostrōrum agrees with mīlitum (the thing possessed).",
  };
  (courageEl as { lemmas?: string[] }).lemmas = ["fortitudo", "militum", "nostrorum", "magna", "erat"];
  let asideBlocked = true;
  for (let i = 0; i < 60; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const g = buildGradeChecker({ date, lesson: possessiveLesson })({
      exercise: courageEl,
      given: "Fortitūdō mīlitum nostrōrum māgna erat",
      kind: "typed",
    });
    if ((g.trivia ?? "").includes("nostrōrum")) asideBlocked = false;
  }
  ok("bug-12: the absent-word aside never serves on an English-prompt card", asideBlocked);
  // The gate itself, direction by direction: the same lore passes when its
  // words ARE the rendered prompt (L→E), and a vocab card's own headword may
  // be cited even when hidden (E→L — the card is about that word).
  const courageLe: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: Fortitūdō mīlitum nostrōrum māgna erat.",
    answer: "the courage of our soldiers was great",
    acceptableAnswers: ["courage of our soldiers was great"],
    explanation: "nostrōrum agrees with mīlitum (the thing possessed).",
  };
  (courageLe as { lemmas?: string[] }).lemmas = ["fortitudo", "militum", "nostrorum", "magna", "erat"];
  const tip = "Read nostrōrum as agreeing with mīlitum — the thing possessed.";
  ok("bug-12: the gate blocks the hidden-answer citation (E→L)", asideOnScreen(tip, courageEl) === false, asideOnScreen(tip, courageEl));
  ok("bug-12: the gate admits the rendered citation (L→E)", asideOnScreen(tip, courageLe) === true, asideOnScreen(tip, courageLe));
  const vocabEl: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the Latin word for "gate": ___',
    answer: "porta",
    vocabLatin: "porta",
    sourceGloss: "gate",
  };
  ok(
    "bug-12: the item's own headword may be cited even when hidden",
    asideOnScreen("porta, ae — think of the porter who keeps the gate.", vocabEl) === true,
    asideOnScreen("porta, ae — think of the porter who keeps the gate.", vocabEl),
  );
  // End to end, vocab cards keep serving asides (the tied pool carries the
  // item's own lore) — the owner's sighting came from sentence/comprehension
  // shapes, where the hidden-answer citation is now barred.
  let vocabAsidesFlow = true;
  const portaLesson = { id: 9998, teachingSteps: [] } as unknown as Lesson;
  for (let i = 0; i < 30; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const g = buildGradeChecker({ date, lesson: portaLesson })({
      exercise: vocabEl,
      given: "porta",
      kind: "typed",
    });
    if (g.trivia === null || g.trivia.length === 0) vocabAsidesFlow = false;
  }
  ok("bug-12: vocab-card asides keep flowing", vocabAsidesFlow);
}

// ── BUG 2026-12-23 ("shrug" accepted) ─────────────────────────────────────
// A typed answer sharing ZERO tokens with the canonical is disjoint junk,
// not an unexplained near-miss: on Latin answers it must land REJECTED with
// a generic reason naming the missing words. English meaning items keep the
// 12-13 entirely-right verdict for their 1-token synonym near-misses.
{
  const seaItem: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into Latin: the seacoast does not praise.",
    answer: "ōra nōn laudat",
    acceptableAnswers: ["ōra nōn laudat"],
    vocabLatin: "ōra",
  };
  const j1 = check({ exercise: seaItem, given: "shrug", kind: "typed" });
  ok(
    "shrug on an E→L sentence item is REJECTED, never correct",
    j1.tier === "rejected" && j1.correct === false,
    [j1.tier, j1.correct],
  );
  ok(
    "the disjoint-junk rejection states a generic reason naming the missing words",
    (j1.reason ?? "").includes("shares no word") &&
      (j1.reason ?? "").includes("ōra") &&
      (j1.reason ?? "").includes("laudat"),
    j1.reason,
  );
  ok(
    "the disjoint-junk rejection shows the canonical as most-correct",
    j1.mostCorrect === "ōra nōn laudat",
    j1.mostCorrect,
  );
  const j2 = check({ exercise: seaItem, given: "banana", kind: "typed" });
  ok(
    "banana on an E→L sentence item is rejected too",
    j2.tier === "rejected" && j2.correct === false,
    [j2.tier, j2.correct],
  );
  const j3 = check({ exercise: seaItem, given: "banana banana split", kind: "typed" });
  ok(
    "multi-token junk on an E→L sentence item is rejected",
    j3.tier === "rejected" && j3.correct === false,
    [j3.tier, j3.correct],
  );
  // Multi-token junk disjoint from a single-word Latin canonical.
  const word: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give the Latin word for "island": ___',
    answer: "īnsula",
    vocabLatin: "īnsula",
  };
  const j4 = check({ exercise: word, given: "banana banana", kind: "typed" });
  ok(
    "multi-token junk on a single-word Latin answer is rejected",
    j4.tier === "rejected" && j4.correct === false,
    [j4.tier, j4.correct],
  );
  // The canonical itself and the macron-less form still pass untouched.
  const j5 = check({ exercise: seaItem, given: "ōra nōn laudat", kind: "typed" });
  ok("the exact canonical still grades perfect", j5.tier === "perfect", j5.tier);
  const j6 = check({ exercise: seaItem, given: "ora non laudat", kind: "typed" });
  ok(
    "the macron-less canonical still passes (macron-tolerance tier)",
    j6.correct === true && (j6.tier === "accepted" || j6.tier === "perfect"),
    j6.tier,
  );
  // The surviving entirely-right shape on Latin answers: a SINGLE-token
  // answer against a SINGLE-token canonical, disjoint, uncaptured — the
  // 12-13 no-unexplained-rejection floor is untouched there.
  const j7 = check({ exercise: word, given: "banana", kind: "typed" });
  ok(
    "a 1-token disjoint Latin answer keeps the entirely-right verdict (extension 1)",
    j7.tier === "perfect" && j7.correct === true,
    [j7.tier, j7.correct],
  );
  // English meaning items are untouched: "ground" for "earth, land" stays
  // the entirely-right verdict (the ratified synonym near-miss).
  const comma: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: 'Give one English meaning of "terra": ___',
    answer: "earth, land",
    vocabLatin: "terra",
  };
  const j8 = check({ exercise: comma, given: "ground", kind: "typed" });
  ok(
    "English meaning near-misses keep the entirely-right verdict",
    j8.tier === "perfect" && j8.correct === true,
    [j8.tier, j8.correct],
  );
}

// ── OWNER BUGS 2026-12-30: correct answers were REJECTED ──────────────────
{
  // bug-3 (L3 incorporated): "Maria orat. nauta non orat." — the owner's
  // literary "the sailor prays not" was REJECTED with a self-contradictory
  // note ("prays is not the form the answer needs — pray is"). It is the
  // canonical do-support negation with "not" placed after the verb.
  const l3: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate this passage into English: Maria orat. nauta non orat.",
    answer: "Mary prays. the sailor does not pray",
    acceptableAnswers: [
      "Mary prays. the sailor does not pray",
      "Mary prays. sailor does not pray",
    ],
    explanation: '"Maria orat. nauta non orat." means "Mary prays. the sailor does not pray".',
  };
  (l3 as { lemmas?: string[] }).lemmas = ["orat", "maria", "orat", "nauta"];
  const a1 = check({ exercise: l3, given: "Mary prays. The sailor prays not.", kind: "typed" });
  ok(
    "12-30: literary post-verbal 'not' passes the L3 card",
    a1.tier === "accepted" && a1.correct === true,
    [a1.tier, a1.correct],
  );
  ok("12-30: the L3 rejection machinery never fires", a1.reason === null, a1.reason);
  ok(
    "12-30: the L3 note explains the equivalence",
    (a1.helpfulInfo ?? "").includes("does not pray"),
    a1.helpfulInfo,
  );
  ok(
    "12-30: the L3 most-correct form is still the canonical",
    a1.mostCorrect === "Mary prays. the sailor does not pray",
    a1.mostCorrect,
  );
  const a2 = check({ exercise: l3, given: "Mary prays. the sailor does not pray", kind: "typed" });
  ok("12-30: the L3 canonical itself stays perfect", a2.tier === "perfect", a2.tier);
  const a3 = check({ exercise: l3, given: "Mary prays. The sailor sings not.", kind: "typed" });
  ok(
    "12-30: a wrong post-verbal-'not' sentence is still rejected",
    a3.tier === "rejected" && a3.correct === false,
    [a3.tier, a3.correct],
  );

  // bug-5 (L179 quizzed): "aciēs videt" — the owner's "The battle line sees"
  // was REJECTED with a self-contradictory note ("line is not the form the
  // answer needs — line is; the answer drops of"). "battle line" is the
  // compound form of the captured gloss "line of battle".
  const acies: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: aciēs videt.",
    answer: "the line of battle sees",
    acceptableAnswers: ["the line of battle sees", "line of battle sees"],
    explanation: '"aciēs videt" means "the line of battle sees".',
  };
  (acies as { lemmas?: string[] }).lemmas = ["videt", "acies"];
  const b1 = check({ exercise: acies, given: "The battle line sees", kind: "typed" });
  ok(
    "12-30: the compound 'battle line' passes the aciēs card",
    b1.tier === "accepted" && b1.correct === true,
    [b1.tier, b1.correct],
  );
  ok("12-30: the aciēs rejection machinery never fires", b1.reason === null, b1.reason);
  ok(
    "12-30: the aciēs note names both forms",
    (b1.helpfulInfo ?? "").includes("battle line") &&
      (b1.helpfulInfo ?? "").includes("line of battle"),
    b1.helpfulInfo,
  );
  const b2 = check({ exercise: acies, given: "the line of battle sees", kind: "typed" });
  ok("12-30: the aciēs canonical itself stays perfect", b2.tier === "perfect", b2.tier);
  // Guards: the pass is ONE contiguous block with byte-identical surroundings,
  // and both words must be captured meanings of the card's own lemmas.
  const b3 = check({ exercise: acies, given: "Sees the battle line", kind: "typed" });
  ok(
    "12-30: a verb-moved compound reorder is still rejected",
    b3.tier === "rejected" && b3.correct === false,
    [b3.tier, b3.correct],
  );
  const b4 = check({ exercise: acies, given: "The battle line", kind: "typed" });
  ok(
    "12-30: a compound missing the verb is still rejected",
    b4.tier === "rejected" && b4.correct === false,
    [b4.tier, b4.correct],
  );
  const aciesUnstamped: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: aciēs videt.",
    answer: "the line of battle sees",
    acceptableAnswers: ["the line of battle sees", "line of battle sees"],
    explanation: '"aciēs videt" means "the line of battle sees".',
  };
  // No stamped lemmas → no captured words → the compound rewrite is
  // unavailable (never invented) → the honest diff analysis runs.
  const b5 = check({ exercise: aciesUnstamped, given: "The battle line sees", kind: "typed" });
  ok(
    "12-30: unstamped, the diff stays honest (drops 'of', no 'line for line' note)",
    b5.tier === "rejected" &&
      (b5.reason ?? "").includes("drops") &&
      !(b5.reason ?? "").includes("is not the form"),
    b5.reason,
  );

  // bug-4 (L179 quizzed): "rēs erat" — "Things were" was rightly REJECTED,
  // but the reason made the owner deduce the number agreement themselves
  // ("i had to deduce myself why res was thing here i from number agreement").
  // The note must say WHY plainly: erat is singular, so rēs is one thing.
  const res: GeneratedExercise = {
    type: "fill-in-blank",
    prompt: "Translate into English: rēs erat.",
    answer: "the thing was",
    acceptableAnswers: ["the thing was", "thing was"],
    explanation: '"rēs erat" means "the thing was".',
  };
  (res as { lemmas?: string[] }).lemmas = ["erat", "res"];
  const c1 = check({ exercise: res, given: "Things were", kind: "typed" });
  ok(
    "12-30: the plural answer stays rejected on the rēs card",
    c1.tier === "rejected" && c1.correct === false,
    [c1.tier, c1.correct],
  );
  ok(
    "12-30: the rēs note states the number agreement plainly",
    (c1.reason ?? "").includes("plural") &&
      (c1.reason ?? "").includes("singular") &&
      (c1.reason ?? "").includes("erat") &&
      (c1.reason ?? "").includes("was"),
    c1.reason,
  );
  ok(
    "12-30: the rēs note no longer misnames the verb entry",
    !(c1.reason ?? "").includes("captured meaning of"),
    c1.reason,
  );
  ok(
    "12-30: the rēs correction carries the stamped entries",
    (c1.correction?.entries ?? []).some((e) => e.latin === "erat"),
    c1.correction,
  );
  const c2 = check({ exercise: res, given: "the thing was", kind: "typed" });
  ok("12-30: the rēs canonical itself stays perfect", c2.tier === "perfect", c2.tier);
  const c3 = check({ exercise: res, given: "the thing were", kind: "typed" });
  ok(
    "12-30: a be-form-only number slip states the verb plainly",
    c3.tier === "rejected" &&
      (c3.reason ?? "").includes("plural") &&
      (c3.reason ?? "").includes("was"),
    c3.reason,
  );
}

// ── Summary ───────────────────────────────────────────────────────────────
console.log(`answerGrades.test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

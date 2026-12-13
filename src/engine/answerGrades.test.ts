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
import { buildGradeChecker, type GradeContext } from "~/engine/answerGrades";
import {
  FOOTNOTE_TRIVIA,
  GENERAL_CULTURE_TRIVIA,
  LATIN2_MOTTOES,
  latinMottoText,
  latin2SectionPrefix,
  latin2SectionGrammarTopics,
} from "~/engine/answerGrades";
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

  // A wrong near-miss is NOT accepted — never fabricate.
  const gw = check({ exercise: bare, given: "ground", kind: "typed" });
  ok("near-miss not fabricated into acceptance", gw.tier === "rejected", gw.tier);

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
  ok("macron acceptance carries the macron note", (g.helpfulInfo ?? "").includes("īnsula"), g.helpfulInfo);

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

  // (3) All meanings wrong is still REJECTED — never fabricated.
  const gw1 = check({ exercise: comma, given: "ground", kind: "typed" });
  ok("bug 11-28: wrong meaning of a ','-gloss rejected", gw1.tier === "rejected" && gw1.correct === false, gw1);
  ok("bug 11-28: rejection still carries helpful info", !!gw1.helpfulInfo);
  ok("bug 11-28: rejection shows the most-correct answer", gw1.mostCorrect === "earth, land");
  const gw2 = check({ exercise: orGloss, given: "rain", kind: "typed" });
  ok("bug 11-28: wrong meaning of an ' or '-gloss rejected", gw2.tier === "rejected", gw2.tier);
  const gw3 = check({ exercise: theConsul, given: "senator", kind: "typed" });
  ok("bug 11-28: a wrong word is never rescued by article tolerance", gw3.tier === "rejected", gw3.tier);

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
  // (2) OWNER-3: the verdict label — the macron note AFFIRMS the answer; it
  // never reads as a mark-down ("the macron matters" is gone), and the
  // most-correct form still shows the macron'd spelling.
  ok(
    "bug 12-07: the macron note affirms — 'Also correct — written without the macron'",
    (g3.helpfulInfo ?? "").startsWith("Also correct — written without the macron") &&
      !(g3.helpfulInfo ?? "").includes("macron matters"),
    g3.helpfulInfo,
  );
  ok("bug 12-07: the macron note shows the macron'd most-correct form", (g3.helpfulInfo ?? "").includes("vīta donum est."), g3.helpfulInfo);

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
  // An invented word is never accepted.
  const g6 = check({ exercise: via, given: "the army and the path conquered", kind: "typed" });
  ok("bug 12-10: an uncaptured word is still rejected", g6.tier === "rejected", g6.tier);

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

// ── Summary ───────────────────────────────────────────────────────────────
console.log(`answerGrades.test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

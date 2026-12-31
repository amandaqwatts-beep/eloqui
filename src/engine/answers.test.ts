/**
 * answers.test.ts — Engine verification for the shared answer-matching seam
 * (owner bugs 2026-12-07, live playtesting):
 *
 *   OWNER-2  copular Latin word order ("silva est Maria" ≡ "silva Maria est")
 *            + English article normalization on EVERY grading path — the
 *            answers.ts checker (the legacy ExerciseScreen path + the
 *            diagnostics guard) now matches the answerGrades contract.
 *   OWNER-3  macron tolerance parity on all paths (checked here through
 *            checkFillInBlank; the graded seam's macron note lives in
 *            answerGrades.test.ts).
 *   OWNER-4  the generated double article ("the a Roman") — translationGen's
 *            dedupeArticles collapses the template's "the" into a captured
 *            gloss's own article, verified here by unit rules AND a sweep
 *            over the REAL lesson-9 universe (Rōmānus "a Roman", Gallus
 *            "a Gaul") whose pred-nom frames glue "the" onto every slot.
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its
 * 7-error baseline. Run with:
 *   bun src/engine/answers.test.ts
 */
import {
  checkFillInBlank,
  isCopularPermutation,
  isEnglishAnswerPrompt,
  reorderEnglishNegation,
  stripEnglishArticles,
} from "~/engine/answers";
import {
  dedupeArticles,
  generateCompoundExercises,
  generateTranslationExercises,
} from "~/engine/translationGen";
import { buildLearnedUniverse } from "~/engine/learnedUniverse";
import latinLessons, { type Lesson } from "~/data/latinLessons";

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

// ── Baseline behavior (unchanged): exact, macron, captured alternates ──────
{
  ok("exact match", checkFillInBlank("terra", "terra", []));
  ok("macron tolerance (student types ASCII)", checkFillInBlank("terra", "terrā", []));
  ok("captured alternate accepted", checkFillInBlank("field", "earth", ["field"]));
  ok("wrong answer rejected", !checkFillInBlank("ground", "earth", ["earth, land"]));
  ok("case/whitespace insensitive", checkFillInBlank("  TERRA  ", "terra", []));
}

// ── OWNER-2a: English article normalization (both directions) ──────────────
{
  // The gloss carries "the"; the student drops it — accepted.
  ok(
    "answer without the gloss's 'the' accepted",
    checkFillInBlank("consul", "the consul", [], { isEnglish: true }),
  );
  // The student ADDS an article the gloss lacks — accepted.
  ok(
    "answer with an extra article accepted",
    checkFillInBlank("the consul", "consul", [], { isEnglish: true }),
  );
  // Articles inside the phrase, both sides.
  ok(
    "articles inside the phrase stripped both sides",
    checkFillInBlank("letter from father", "a letter from the father", [], { isEnglish: true }),
  );
  // The infinitive "to" — same contract as the graded matcher.
  ok(
    "infinitive article tolerance",
    checkFillInBlank("love", "to love", [], { isEnglish: true }),
  );
  // Captured alternates participate in the same stripping.
  ok(
    "captured alternate stripped too",
    checkFillInBlank("son of father", "son of the father", ["son of the father"], { isEnglish: true }),
  );
  // A wrong WORD is never rescued by article tolerance.
  ok(
    "a wrong word is still rejected under article tolerance",
    !checkFillInBlank("senator", "the consul", [], { isEnglish: true }),
  );
  // LATIN answers keep their exact-form bar (no isEnglish flag): a typed
  // article does NOT sneak into a Latin form.
  ok(
    "article stripping never applies to Latin answers",
    !checkFillInBlank("the puellam", "puellam", []),
  );
  // Nor when the flag is explicitly false.
  ok(
    "explicit Latin answer rejects the article",
    !checkFillInBlank("the puellam", "puellam", [], { isEnglish: false }),
  );
}

// ── OWNER-2b: copular Latin word order ─────────────────────────────────────
{
  ok(
    "copular permutation accepted",
    checkFillInBlank("silva est Maria", "silva Maria est", []),
  );
  ok(
    "copular permutation accepted (other order)",
    checkFillInBlank("Maria silva est", "silva Maria est", []),
  );
  ok(
    "macron-blind permutation (macron'd canonical)",
    checkFillInBlank("vita est donum", "vīta donum est.", []),
  );
  ok(
    "erat copular permutation",
    checkFillInBlank("aqua erat terra", "aqua terra erat", []),
  );
  // The canonical order itself matches the exact path first.
  ok(
    "canonical copular order still matches",
    checkFillInBlank("silva Maria est", "silva Maria est", []),
  );
  // Guards: dropped word, wrong ending, wrong copula, no copula at all.
  ok(
    "a dropped word is rejected",
    !checkFillInBlank("silva est", "silva Maria est", []),
  );
  ok(
    "a wrong case ending is rejected",
    !checkFillInBlank("silva est Mariae", "silva Maria est", []),
  );
  ok(
    "a wrong copula form is rejected",
    !checkFillInBlank("vita sunt donum", "vita donum est", []),
  );
  ok(
    "a NON-copular permutation is rejected (conservative rule)",
    !checkFillInBlank("puellam nauta videt", "nauta puellam videt", []),
  );
  ok(
    "a different word is rejected",
    !checkFillInBlank("silva est terra", "silva Maria est", []),
  );
  // Sentence boundaries hold: per-sentence permutation, never across.
  ok(
    "permutation within each sentence of a passage",
    checkFillInBlank("nauta est poeta. silva est vita.", "nauta poeta est. silva vita est.", []),
  );
  ok(
    "a cross-sentence swap is rejected",
    !checkFillInBlank("silva vita est. nauta poeta est.", "nauta poeta est. silva vita est.", []),
  );
  ok(
    "two copulas in one sentence never permute-accepts",
    !checkFillInBlank("est silva maria sunt", "silva maria est sunt", []),
  );
  // English answers are NEVER permuted — order carries the subject there.
  ok(
    "English permutation rejected",
    !checkFillInBlank("Maria is the forest", "the forest is Maria", [], { isEnglish: true }),
  );
  // Bare isCopularPermutation contract.
  ok("helper: true for the owner's exact case", isCopularPermutation("silva est Maria", "silva Maria est"));
  ok("helper: false for a non-copular permutation", !isCopularPermutation("maria silva amat", "silva maria amat"));
}

// ── OWNER-3: macron parity on the shared checker ───────────────────────────
{
  // A macron-less typed answer of a macron-bearing canonical matches the
  // exact path (normalizeAnswer strips macrons) — accepted as correct, never
  // marked down on the legacy path either.
  ok(
    "macron-less typed answer accepted on the shared checker",
    checkFillInBlank("auctoritas", "auctōritās", []),
  );
  ok(
    "macron'd exact form accepted",
    checkFillInBlank("auctōritās", "auctōritās", []),
  );
}

// ── isEnglishAnswerPrompt (the shared direction sniffer) ───────────────────
{
  ok("L→E prompt detected", isEnglishAnswerPrompt("Translate into English: silva."));
  ok("vocab L→E prompt detected", isEnglishAnswerPrompt('Give one English meaning of "terra": ___'));
  ok("E→L prompt NOT English", !isEnglishAnswerPrompt("Translate into Latin: the forest."));
  ok("inflection prompt NOT English", !isEnglishAnswerPrompt("The genitive of terra is: ___"));
  ok("declension-ending prompt NOT English", !isEnglishAnswerPrompt("The accusative plural ending is: ___"));
}

// ── stripEnglishArticles (shared contract) ─────────────────────────────────
{
  ok("leading the dropped", stripEnglishArticles("the consul") === "consul");
  ok("leading to dropped", stripEnglishArticles("to love") === "love");
  ok("inner articles dropped", stripEnglishArticles("son of the father") === "son of father");
  ok("possessives untouched", stripEnglishArticles("his letter") === "his letter");
}

// ── OWNER-4: dedupeArticles — no "the a Roman", ever ───────────────────────
{
  ok("the a → the gloss's own a", dedupeArticles("the a Roman is the a Gaul") === "a Roman is a Gaul");
  ok("the the collapses", dedupeArticles("the the Calends are days") === "the Calends are days");
  ok("plain gloss untouched", dedupeArticles("the sailor prays") === "the sailor prays");
  ok("a the collapses", dedupeArticles("a the gift") === "the gift");
  ok("an the collapses", dedupeArticles("an the hour") === "the hour");
  ok("sentence-internal collapse", dedupeArticles("the sword is long. the a leader sees it.") === "the sword is long. a leader sees it.");
  ok("no article at all untouched", dedupeArticles("grain comes to the market") === "grain comes to the market");
}

// ── OWNER-4 regression sweep: no generated string carries a double article ─
{
  const lessons: Lesson[] = latinLessons;
  const l9 = lessons.find((l) => l.id === 9);
  const u9 = buildLearnedUniverse({
    lessons,
    completedLessonIds: lessons.filter((l) => l.id <= 9).map((l) => l.id),
    currentLessonId: 9,
  });
  ok("sweep context: lesson 9 exists with its universe", !!l9 && u9.lessons.length > 0);

  // Lesson 9's own glosses carry articles ("a Roman", "a Gaul") — the bug
  // shape the templates glue "the" onto.
  const articleGlosses = (l9?.vocabulary ?? []).filter((v) => /^(a|an|the)\s/i.test(v.english));
  ok(
    "sweep context: lesson 9 carries article-bearing glosses",
    articleGlosses.length >= 2,
    articleGlosses.map((v) => v.english),
  );

  // The double-article pattern, anywhere a student or screen can read it:
  // answer, prompt, explanation. (\u201c = the curly quote the explanations use)
  const DOUBLE = /(^|[\s.:;\u201c(])the\s+(a|an|the)\b/i;
  const DOUBLE_INDEF = /(^|[\s.:;\u201c(])(a|an)\s+the\b/i;
  let sawArticleGloss = false;
  let clean = true;
  for (let i = 0; i < 12; i++) {
    const seed = `bug-12-07-${i}`;
    for (const it of generateTranslationExercises({
      universe: u9,
      lesson: l9 as Lesson,
      count: 20,
      seed,
      direction: "mixed",
    })) {
      const text = `${it.answer} ${it.prompt} ${it.explanation}`;
      if (DOUBLE.test(text) || DOUBLE_INDEF.test(text)) clean = false;
      if (/\b(a|an|the)\s+(Roman|Gaul)\b/i.test(it.answer) || /\b(a|an|the)\s+(Roman|Gaul)\b/i.test(it.prompt)) {
        sawArticleGloss = true;
      }
    }
    for (const it of generateCompoundExercises({
      universe: u9,
      lesson: l9 as Lesson,
      count: 8,
      seed,
      direction: "mixed",
    })) {
      const text = `${it.answer} ${it.prompt} ${it.explanation}`;
      if (DOUBLE.test(text) || DOUBLE_INDEF.test(text)) clean = false;
    }
  }
  ok(
    "the sweep exercised the bug shape (article-bearing glosses generated)",
    sawArticleGloss,
  );
  ok(
    "no generated translation/passage carries a double article",
    clean,
  );
}

// ── Owner bug 2026-12-30: literary post-verbal "not" ──────────────────────
// L3 incorporated: "Maria orat. nauta non orat." → the owner's "the sailor
// prays not" is the canonical do-support negation ("the sailor does not
// pray") — the rewrite lives here so every grading path shares it.
{
  ok(
    "12-30: negation rewrite prays not → does not pray",
    reorderEnglishNegation("The sailor prays not.") === "the sailor does not pray",
    reorderEnglishNegation("The sailor prays not."),
  );
  ok(
    "12-30: negation rewrite leaves do-support unchanged",
    reorderEnglishNegation("the sailor does not pray") ===
      "the sailor does not pray",
    reorderEnglishNegation("the sailor does not pray"),
  );
  ok(
    "12-30: negation rewrite leaves copular not unchanged",
    reorderEnglishNegation("the sailor was not there") ===
      "the sailor was not there",
    reorderEnglishNegation("the sailor was not there"),
  );
  ok(
    "12-30: negation rewrite handles -es verbs",
    reorderEnglishNegation("she goes not") === "she does not go",
    reorderEnglishNegation("she goes not"),
  );
  ok(
    "12-30: negation rewrite leaves pronouns standing",
    reorderEnglishNegation("this not") === "this not",
    reorderEnglishNegation("this not"),
  );
  ok(
    "12-30: checkFillInBlank accepts the literary negation",
    checkFillInBlank("The sailor prays not.", "the sailor does not pray", [], {
      isEnglish: true,
    }),
  );
  ok(
    "12-30: checkFillInBlank still rejects a different verb",
    !checkFillInBlank("The sailor sings not.", "the sailor does not pray", [], {
      isEnglish: true,
    }),
  );
}

// ── Summary ───────────────────────────────────────────────────────────────
console.log(`answers.test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

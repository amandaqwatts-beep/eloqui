/**
 * answers.ts — Engine department: exercise answer scoring utilities.
 *
 * Pure, framework-free string/number comparison helpers consumed by the
 * Screens team's exercise components (fill-in-blank and multiple-choice
 * scoring). `normalizeAnswer` handles macrons and accents (ā → a) so
 * students typing plain ASCII against macron-marked Latin answers still
 * match — e.g. "terra" matches the answer "terrā".
 */

import { TRANSLATION_TOKEN_OVERLAP } from "~/data/settings";

/**
 * Normalize a student answer for comparison:
 * 1. trim surrounding whitespace
 * 2. lowercase
 * 3. decompose to NFD and strip combining marks (macrons, accents)
 */
export function normalizeAnswer(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

// ── Owner bug 2026-12-07: article normalization + copular word order ────────
// OWNER-2/3/4 (live playtesting): typed translations were wrongly rejected for
// (a) missing/extra English articles ("it requires use of 'the' in English"),
// (b) free copular Latin word order ("accepts silva Maria est but not silva
// est Maria"), and (c) a generated double article ("the a Roman"). The fixes
// live HERE so every grading path shares them: answerGrades.ts (the four-phase
// typed-card seam), the legacy FillInBlank checker, and diagnostics.

/**
 * English articles stripped — the answerGrades contract (owner bug 2026-11-28,
 * now shared): typed translations must not turn on the presence or absence of
 * "the"/"a"/"an", in EITHER direction (expected gloss vs student answer). A
 * leading article (incl. the infinitive "to") is dropped, then every
 * standalone article token anywhere in the phrase is dropped — in captured
 * glosses articles never change the meaning ("son of the father" ≈ "son of
 * father"); possessives and every other word are untouched.
 */
export function stripEnglishArticles(s: string): string {
  const bare = s.replace(/^(?:the|a|an|to)\s+/i, "").trim();
  return bare
    .split(/\s+/)
    .filter((t) => !/^(?:the|a|an)$/i.test(t))
    .join(" ");
}

/** True when the exercise's prompt asks for an ENGLISH answer — the same
 *  sniffer the graded matcher uses ("Translate into English", "English
 *  meaning", "what does …"). Article stripping and the no-permutation rule
 *  apply only to English answers; Latin answers keep their exact-form bar. */
export function isEnglishAnswerPrompt(prompt: string): boolean {
  return /into English|English meaning|what does/i.test(prompt ?? "");
}

// ── Owner bug 2026-12-30: literary post-verbal "not" ───────────────────────
// L3 incorporated ("Maria orat. nauta non orat." → canonical "the sailor does
// not pray"): the owner's "the sailor prays not" is literary English for the
// very same negation — post-verbal "not" and do-support say one thing. The
// rewrite lives HERE so every grading path shares it (the graded matcher in
// answerGrades.ts and the legacy checkFillInBlank below).

/** Words that never carry the post-verbal "not" rewrite: auxiliaries and
 *  copulas already stand beside "not" as-is ("does not pray" stays; "was not"
 *  stays). Everything else that ends in a consonant + s is a finite verb. */
const NEGATION_REWRITE_EXCLUDE = new Set([
  "does", "do", "did", "done", "is", "are", "was", "were", "am", "be", "been",
  "being", "has", "have", "had", "can", "could", "will", "would", "shall",
  "should", "may", "might", "must", "not", "this", "that", "its", "his",
  "hers", "as", "us",
]);

/** The verb base behind a finite -s/-es form: prays → pray, goes → go,
 *  carries → carry, watches → watch (the same rules as englishVerbLemma). */
function finiteVerbBase(tok: string): string {
  if (tok.endsWith("ies") && tok.length > 3) return tok.slice(0, -3) + "y";
  if (/(?:ses|shes|ches|xes|zes|oes)$/.test(tok)) return tok.slice(0, -2);
  return tok.slice(0, -1);
}

/**
 * OWNER BUG 2026-12-30 (L3 incorporated): rewrite literary post-verbal "not"
 * into the canonical do-support negation — "the sailor prays not" reads as
 * "the sailor does not pray". Deterministic and pure: each "<finite verb -s>
 * not" pair becomes "does not <verb base>"; auxiliaries, copulas and
 * pronouns are excluded (their "not" is already canonical). Normalized
 * (lowercase, punctuation-stripped) in, normalized out. No match → unchanged.
 */
export function reorderEnglishNegation(s: string): string {
  const toks = normalizeAnswer(s)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const out: string[] = [];
  for (const tok of toks) {
    const prev = out[out.length - 1];
    if (
      tok === "not" &&
      prev &&
      prev.length > 2 &&
      prev.endsWith("s") &&
      !NEGATION_REWRITE_EXCLUDE.has(prev)
    ) {
      out.pop();
      out.push("does", "not", finiteVerbBase(prev));
      continue;
    }
    out.push(tok);
  }
  return out.join(" ");
}

/** Finite indicative forms of the copula sum/esse — normalized (macron-less,
 *  lowercase). A sentence carrying exactly ONE of these is copular, and Latin
 *  word order is free in copular sentences (both noun phrases nominative).
 *  Exported for the graded-answer rejection analysis (owner 12-13): two
 *  differing finite forms of sum articulate as the same verb's wrong shape. */
export const COPULA_FORMS = new Set([
  "sum", "es", "est", "sumus", "estis", "sunt",
  "eram", "eras", "erat", "eramus", "eratis", "erant",
  "ero", "eris", "erit", "erimus", "eritis", "erunt",
  "fui", "fuisti", "fuit", "fuimus", "fuistis", "fuerunt", "fuere",
]);

/** Punctuation-insensitive, macron-insensitive tokens of one string, keeping
 *  sentence boundaries: each sentence's tokens in order. */
function copularSentences(s: string): string[][] {
  return s
    .split(/[.!?;]+/)
    .map((sent) =>
      normalizeAnswer(sent)
        .split(/[^a-z0-9]+/)
        .filter(Boolean),
    )
    .filter((toks) => toks.length > 0);
}

function sameMultiset(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((t, i) => t === sortedB[i]);
}

/**
 * True when `input` is a token permutation of `answer` sentence-for-sentence
 * AND every sentence carries exactly one finite copula form — Latin word
 * order is free in copular sentences ("silva Maria est" ≡ "silva est Maria").
 * Deterministic; the case endings stay visible (the token multisets must be
 * byte-identical), so non-copular sentences never slip through: a permutation
 * without a copula, a dropped or extra word, or a permutation ACROSS sentence
 * boundaries all fail.
 */
export function isCopularPermutation(input: string, answer: string): boolean {
  const inSentences = copularSentences(input);
  const outSentences = copularSentences(answer);
  if (inSentences.length === 0 || inSentences.length !== outSentences.length) {
    return false;
  }
  for (let i = 0; i < inSentences.length; i++) {
    const out = outSentences[i];
    if (!sameMultiset(inSentences[i], out)) return false;
    if (out.length < 2) return false;
    const copulas = out.filter((t) => COPULA_FORMS.has(t)).length;
    if (copulas !== 1) return false;
  }
  return true;
}

/**
 * True when the input matches the canonical answer or any acceptable
 * alternative, after normalization on both sides. Empty acceptableAnswers
 * is fine — only `answer` is then considered.
 *
 * opts.isEnglish (answerGrades parity): when the answer is an English gloss,
 * articles never decide the verdict — both sides are compared with
 * stripEnglishArticles. Latin answers (the default) keep their exact-form bar,
 * but a token permutation of the canonical answer with exactly one finite
 * copula is accepted (copular word order is free in Latin — English answers
 * are never permuted: order carries the subject there).
 */
export function checkFillInBlank(
  input: string,
  answer: string,
  acceptableAnswers: string[],
  opts?: { isEnglish?: boolean },
): boolean {
  const normalized = normalizeAnswer(input);
  // Exact / captured-alternate match (macron-insensitive), unchanged.
  if (
    normalizeAnswer(answer) === normalized ||
    acceptableAnswers.some((a) => normalizeAnswer(a) === normalized)
  ) {
    return true;
  }
  // English answers: articles never decide the verdict — both sides compared
  // with the articles stripped ("the consul" ≡ "consul" ≡ "a consul").
  // OWNER BUG 2026-12-30: literary post-verbal "not" ("the sailor prays not")
  // is the canonical do-support negation ("the sailor does not pray") — the
  // rewrite is grammar, applied to both sides.
  if (opts?.isEnglish) {
    const given = stripEnglishArticles(input);
    if (
      stripEnglishArticles(answer) === given ||
      acceptableAnswers.some((a) => stripEnglishArticles(a) === given)
    ) {
      return true;
    }
    return (
      reorderEnglishNegation(stripEnglishArticles(answer)) ===
        reorderEnglishNegation(given) ||
      acceptableAnswers.some(
        (a) =>
          reorderEnglishNegation(stripEnglishArticles(a)) ===
          reorderEnglishNegation(given),
      )
    );
  }
  // Latin answers: copular word order is free — a token permutation of the
  // canonical answer carrying exactly one finite copula passes.
  return isCopularPermutation(input, answer);
}

/** True when the selected option index is the correct one. */
export function checkMultipleChoice(
  selected: number,
  correctIndex: number,
): boolean {
  return selected === correctIndex;
}

// ── Translation scoring (review-system rework, owner direction 2026-08-12) ─
// Lenient sentence check for the universe generator (research/
// review-system-rework-design.md §1.3). Deterministic: the same input always
// scores the same way. Risk 5: a naive 0.6 token overlap false-accepts "the
// sailors pray" against "the sailor prays" (2/3 = 0.67) — so we also require
// a main-verb lemma match: a verb present in the answer must be present in
// the input under the same lemma ("prays" never matches "praises").

const TRANSLATION_STOPWORDS = new Set([
  "the", "a", "an", "of", "to", "for", "with", "by", "in", "on", "at",
  "from", "and", "or", "not", "but", "as", "than",
]);

const TRANSLATION_VERB_IRREGULARS = new Set([
  "is", "are", "was", "were", "am", "be", "been", "being",
  "has", "have", "had", "do", "does", "did", "done",
  "can", "could", "will", "would", "shall", "should", "may", "might", "must",
]);

/** Small English verb lemmatizer for the main-verb gate. */
function englishVerbLemma(tok: string): string {
  const w = tok.toLowerCase();
  if (w === "is" || w === "are" || w === "was" || w === "were" || w === "am" || w === "be" || w === "been" || w === "being") return "be";
  if (w === "has" || w === "have" || w === "had") return "have";
  if (w === "do" || w === "does" || w === "did" || w === "done") return "do";
  if (w.endsWith("ing")) return w.slice(0, -3);
  if (w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.endsWith("ed")) return w.slice(0, -2);
  if (w.endsWith("es")) return w.slice(0, -2);
  if (w.endsWith("s") && w.length > 2) return w.slice(0, -1);
  return w;
}

function isVerbToken(w: string): boolean {
  return (
    TRANSLATION_VERB_IRREGULARS.has(w) ||
    (/(?:ing|ed|ies|es|s)$/.test(w) && !TRANSLATION_STOPWORDS.has(w))
  );
}

/** Normalized, punctuation-stripped tokens of a sentence. */
function sentenceTokens(s: string): string[] {
  return normalizeAnswer(s)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Lenient translation check: normalized equality OR acceptable-variant match
 * OR token-set overlap ≥ TRANSLATION_TOKEN_OVERLAP (handles valid rewordings
 * the template didn't foresee) AND a main-verb lemma match (risk 5).
 */
export function checkTranslation(
  input: string,
  answer: string,
  acceptableAnswers: string[],
): boolean {
  const normalized = normalizeAnswer(input);
  if (normalizeAnswer(answer) === normalized) return true;
  if (acceptableAnswers.some((a) => normalizeAnswer(a) === normalized)) return true;

  const inTokens = sentenceTokens(input);
  const outTokens = sentenceTokens(answer);
  if (inTokens.length === 0 || outTokens.length === 0) return false;

  const inSet = new Set(inTokens);
  const common = outTokens.filter((t) => inSet.has(t)).length;
  if (common / outTokens.length < TRANSLATION_TOKEN_OVERLAP) return false;

  // Main-verb lemma gate: every verb token in the answer must have its lemma
  // present in the input's lemmas. "the sailor prays" vs "the sailor praises":
  // overlap 2/3 ≥ 0.6, but pray ∉ {…, praise} → false.
  const outLemmas = outTokens.map(englishVerbLemma);
  const inLemmas = new Set(inTokens.map(englishVerbLemma));
  const answerVerbLemmas = outLemmas.filter((_, i) => isVerbToken(outTokens[i]));
  if (answerVerbLemmas.length > 0 && !answerVerbLemmas.some((l) => inLemmas.has(l))) {
    return false;
  }
  return true;
}

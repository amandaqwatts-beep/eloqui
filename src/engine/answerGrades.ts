/**
 * answerGrades.ts — Engine department: the graded-answer feedback system
 * (owner ruling 2026-11-22, "remove the law of excluded middle for answers").
 *
 * OWNER RULING (verbatim intent): "let all technically correct answers
 * through, but always give some helpful info and the most correct answer.
 * Perfect answers should just give trivia."
 *
 * The three-tier contract:
 *   1. PERFECT  — the answer equals the canonical/most-correct form:
 *                 feedback = trivia (an enrichment fact), never remediation;
 *                 the canonical form is confirmed.
 *   2. ACCEPTED — technically correct but not canonical (a captured alternate
 *                 gloss, a macron-lacking spelling, a hyphen-less ending):
 *                 PASS the answer, then ALWAYS show helpful info AND the
 *                 most-correct form. Never a bare "Correct!".
 *   3. REJECTED — always helpful info (mandatory, not optional) + the
 *                 most-correct answer.
 *
 * The 12-13 extensions (plan rev 89, RATIFIED):
 *   EXTENSION 1 — NO UNEXPLAINED REJECTION. If no captured-reason path can
 *                 articulate WHY an answer isn't entirely right (full-gloss,
 *                 captured alternates, macron/article normalization, the
 *                 word-level captured-gloss pass, and the rejection analysis
 *                 below all fail to explain the difference), the verdict may
 *                 not call the answer wrong: it lands as entirely right and
 *                 the student receives enrichment (trivia) instead of a
 *                 scolding. Every REJECTED verdict carries a stated reason —
 *                 a rejection without one is a grading bug.
 *   EXTENSION 2 — REJECTIONS TEACH, FULLY. When the answer is genuinely
 *                 wrong and the reason IS articulateable, the feedback
 *                 detects the specific mistake and hands over the full
 *                 correction apparatus from captured data: the captured
 *                 dictionary entries for the words involved and the relevant
 *                 paradigm tables (endings from the captured grammar-index
 *                 topics, declined on the engine's own modeled classes —
 *                 the drill engine's QA-P4-2 discipline). Everything comes
 *                 from captured data; never invented at runtime.
 *
 * Doctrine constraints (work order, owner 11-22):
 *   - Deterministic code only: no LLM calls, no Math.random. Same answer +
 *     same item → same verdict + same feedback. Trivia selection is seeded by
 *     the UTC date (the generators' own daily-seed pattern), so a perfect
 *     answer can surface a different fact each session.
 *   - Never fabricate: acceptance alternates come ONLY from captured data —
 *     the exercise's captured acceptableAnswers, alternate glosses inside the
 *     captured vocab entry (sourceGloss), and the existing macron tolerance.
 *     Trivia comes ONLY from captured/verified material in three rings:
 *       (a) item-tied — captured teaching-step tips and culture-bundle lore
 *           that name the drilled item, the Book-2 VOCAB footnote texts mined
 *           from LATIN2_SECTION_VOCAB's trailing comments (verbatim, keyed to
 *           the drilled item), and the Book-2 boxed Latin-motto mini-bank
 *           (verbatim quote + source keyed to the host spine section);
 *       (b) topic-adjacent — the grammar-index topics the item's lesson or
 *           section trains (captured definitions); for Book-2 sections the
 *           ring widens with the section's own LATIN2_SECTION_GRAMMAR_REFS
 *           topics resolved against GRAMMAR_INDEX;
 *       (c) general enrichment — the curated culture bank (NLE culture
 *           B1–B6 bundles), the generalCulture bank (the research trivia
 *           census tranche 1: 37 verified facts), and the grammar-index
 *           definitions (PD-reference lore). Ring (a) is preferred when it
 *           exists.
 *   - No gimmicks: trivia is enrichment, not reward mechanics.
 *
 * Pure TypeScript — zero JSX, zero rendering, zero storage, zero
 * Math.random. Consumed by the shared phase-drill seam (screens/
 * PhaseDrillScreen → MultipleChoice / FillInBlank / MatchingPairs) so Book 1
 * and Book 2 get the graded feedback at once.
 */

import type { GeneratedExercise } from "~/engine/fallbackGenerator";
import {
  COPULA_FORMS,
  isCopularPermutation,
  isEnglishAnswerPrompt,
  normalizeAnswer,
  reorderEnglishNegation,
  stripEnglishArticles,
} from "~/engine/answers";
import type { Lesson } from "~/data/latinLessons";
import type { VocabularyItem } from "~/data/latinLessons";
import type { GrammarTopic } from "~/data/grammarIndex";
import { GRAMMAR_INDEX } from "~/data/grammarIndex";
import { LATIN2_SECTION_GRAMMAR_REFS, LATIN2_SECTION_VOCAB } from "~/data/latin2";
import { CULTURE_TEACHING } from "~/data/cultureTeaching";
import { hashString, mulberry32 } from "~/engine/seededRandom";
import { utcDateStr } from "~/engine/dailyLesson";
/** The lesson VALUE rides the default export (named exports are types only). */
import LATIN_LESSONS_VALUE from "~/data/latinLessons";

// ── The graded verdict ─────────────────────────────────────────────────────

export type AnswerTier = "perfect" | "accepted" | "rejected";

export interface GradedAnswer {
  /** The tier the answer landed in. */
  tier: AnswerTier;
  /** Loop gating: perfect AND accepted both count as correct (pass through). */
  correct: boolean;
  /** The most-correct (canonical) form — confirmed on perfect, shown on
   *  accepted/rejected. Empty only for a revealed matching set (the grid
   *  itself displays every correct pair). */
  mostCorrect: string;
  /** Mandatory on accepted/rejected: why the answer works, nuance, or the
   *  captured entry note. Null only when the item carries no captured note. */
  helpfulInfo: string | null;
  /** Perfect tier only: an enrichment fact from the captured trivia pool
   *  (daily-seeded). Null when every pool is empty — the canonical
   *  confirmation then stands alone (omit gracefully). Also carries the
   *  Aside for the EXTENSION-1 entirely-right verdicts (an unexplained
   *  difference may not be called wrong). */
  trivia: string | null;
  /** What the student answered (the screens echo it back). */
  given: string | null;
  /** EXTENSION 1 (12-13): the stated, captured reason a rejected verdict
   *  rests on. Mandatory on rejected (null there is a grading bug); null on
   *  perfect/accepted. */
  reason: string | null;
  /** EXTENSION 2 (12-13): the full correction apparatus on rejected — the
   *  captured dictionary entries for the words involved + the relevant
   *  paradigm tables (possibly empty when the captures carry nothing for
   *  the words; never invented). Null on non-rejected verdicts. */
  correction: CorrectionApparatus | null;
  /** OWNER BUG 2026-12-20 (bug-11): on an entirely-right verdict the student's
   *  own form is echoed as correct first, and the canonical glossed string
   *  rides here second — "the entry's gloss reads …" — so the feedback never
   *  displays ONLY the canonical string. Null on true-perfect and Latin
   *  entirely-right verdicts (there the echo is the confirmation). */
  glossNote: string | null;
}

/** One captured dictionary entry of the correction apparatus. */
export interface DictionaryEntry {
  /** The captured latin side of the entry ("silva", "classis, classis"). */
  latin: string;
  /** The captured english glosses, joined ("forest", "fleet; army"). */
  english: string;
}

/** One paradigm table of the correction apparatus — endings from the
 *  captured grammar-index topics, declined for one modeled class. */
export interface ParadigmTable {
  title: string;
  headers: string[];
  rows: string[][];
  /** The captured source of the endings (the grammar-index topic cited). */
  source: string;
}

/** EXTENSION 2's correction apparatus — captured entries + paradigm tables. */
export interface CorrectionApparatus {
  entries: DictionaryEntry[];
  tables: ParadigmTable[];
}

/** How the student answered — the components know their own surface. */
export type GradeKind =
  | "typed" // fill-in-blank text input
  | "option" // multiple-choice selection (given = the option's text)
  | "match-complete" // matching: every pair matched
  | "match-gaveup"; // matching: answers revealed

export interface GradeContext {
  /** The host lesson — trivia pools (teaching tips) and Book-1 topic
   *  resolution. Book 1 passes its real Lesson; Book 2 its composed one. */
  lesson?: Lesson;
  /** The grammar topics the item's section trains (Book 2 wiring). Book 1
   *  resolves topics from the lesson id (GRAMMAR_INDEX relatedLessonIds). */
  topics?: GrammarTopic[];
  /** UTC date for the daily-seeded trivia rotation. Default utcDateStr(). */
  date?: string;
}

export type GradeChecker = (input: GradeCheckerInput) => GradedAnswer;

/** The checker's single argument — the components know their own surface. */
export interface GradeCheckerInput {
  exercise: GeneratedExercise;
  /** The typed answer / chosen option's text; null for matching. */
  given: string | null;
  kind: GradeKind;
}

// ── Normalization (deterministic; macron tolerance is an acceptance path) ──

/** Punctuation-insensitive answer key: the existing answer normalization
 *  (trim/lowercase/strip diacritics) plus punctuation removal. Hyphens are
 *  KEPT — "-ās" (a printed ending cell) and "ās" (typed bare) stay distinct,
 *  so the bare form lands in the ACCEPTED tier via the captured variants. */
function answerKey(s: string): string {
  return normalizeAnswer(s)
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when the string carries combining marks (macrons/accents). */
function hasDiacritics(s: string): boolean {
  return /[\u0300-\u036f]/.test(s.normalize("NFD"));
}

/** English articles stripped — the shared answers.ts contract (owner bug
 *  2026-11-28; answers.ts now owns the implementation so every grading path
 *  strips identically). */
function englishKey(s: string): string {
  return answerKey(stripEnglishArticles(s));
}

/** The captured meaning variants of a gloss ("power / authority",
 *  "earth, land", "storm or tempest") — OWNER BUG 2026-11-28: a multi-meaning
 *  entry tokenizes on "/", ",", ";" and the conjunctions " or " / " and "
 *  into individual acceptable variants. Splits happen at top level only:
 *  parenthetical qualifiers ("(of time or place)") never split and never
 *  fork the entry. Captured data only; order preserved; deduped. */
function glossVariants(gloss: string): string[] {
  const pieces: string[] = [];
  let cur = "";
  let depth = 0;
  let i = 0;
  while (i < gloss.length) {
    const c = gloss[i];
    if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && (c === "/" || c === "," || c === ";")) {
      pieces.push(cur);
      cur = "";
      i++;
      continue;
    }
    if (depth === 0 && c === " ") {
      const m = /^ (?:or|and) /i.exec(gloss.slice(i));
      if (m) {
        pieces.push(cur);
        cur = "";
        i += m[0].length - 1;
        continue;
      }
    }
    cur += c;
    i++;
  }
  pieces.push(cur);
  return pieces
    .map((p) => p.trim().replace(/\s+/g, " "))
    .filter((p) => p.length > 0)
    .filter((p, idx, all) => all.indexOf(p) === idx);
}

/** The match keys of one captured variant — with its parenthetical qualifier
 *  and without it: the qualifier refines the captured meaning ("foot (of an
 *  animal, mountain, etc.)"), it never gates acceptance. */
function variantKeys(variant: string): string[] {
  const keys = [englishKey(variant)];
  const bare = englishKey(variant.replace(/\([^()]*\)/g, " "));
  if (bare.length > 0 && !keys.includes(bare)) keys.push(bare);
  return keys;
}

// ── Word-level captured-gloss acceptance (owner bug 2026-12-10) ─────────────
// Lesson-46 live play: "exercitus et via vicērunt" typed as "the army and way
// conquered" was REJECTED though "way" is one of the captured meanings of via
// ("road, way"). The whole-string matcher cannot see word-level gloss swaps.
// This pass accepts a typed English SENTENCE that differs from the canonical
// only at word positions where the typed word AND the canonical word are BOTH
// captured meanings of one of the exercise's own stamped Latin lemmas —
// sourced ONLY from captured vocab data (the Book-1/Book-2 vocabulary arrays
// and the culture bundles' captured headword/gloss example pairs, e.g.
// "via, viae (f.)" / "road, way"), never invented. Deterministic and pure.

interface CapturedEntry {
  /** The captured latin headword, first spelling seen (for the note). */
  display: string;
  /** The captured english gloss strings. */
  glosses: string[];
}

let GLOSS_MAP: Map<string, CapturedEntry> | null = null;

/** A culture-bundle example pair that reads as a dictionary headword entry
 *  ("via, viae (f.)" / "road, way"), not as a sentence: the latin carries no
 *  trailing period and a single-word headword (first comma part, paren-
 *  theticals stripped); the english carries no trailing period and ≤ 4
 *  words. Everything else ("Rōma condita est." / "Rome was founded.") is
 *  skipped — sentence pairs never enter the gloss map. */
function headwordPair(latin: string, english: string): [string, string] | null {
  const l = latin.replace(/\([^()]*\)/g, " ").trim();
  if (!l || l.endsWith(".")) return null;
  const head = l.split(",")[0].trim();
  if (head.split(/\s+/).length !== 1) return null;
  const g = english.replace(/\([^()]*\)/g, " ").trim();
  if (!g || g.endsWith(".")) return null;
  if (g.split(/\s+/).length > 4) return null;
  return [head, english.replace(/\s+/g, " ").trim()];
}

/** The captured vocabulary items, walked once in file order (the Book-1 and
 *  Book-2 vocabularies + the culture bundles' captured headword/gloss example
 *  pairs). One source of truth for both the acceptance gloss map and the
 *  correction apparatus — never invented, never re-derived twice. */
let VOCAB_STREAM: VocabularyItem[] | null = null;
function capturedVocabStream(): VocabularyItem[] {
  if (VOCAB_STREAM) return VOCAB_STREAM;
  const out: VocabularyItem[] = [];
  for (const lesson of LATIN_LESSONS_VALUE) {
    for (const v of lesson.vocabulary ?? []) out.push(v);
  }
  for (const items of Object.values(LATIN2_SECTION_VOCAB)) {
    for (const v of items) out.push(v);
  }
  for (const bundle of Object.values(CULTURE_TEACHING)) {
    for (const step of bundle.steps) {
      const pair = headwordPair(step.exampleLatin ?? "", step.exampleEnglish ?? "");
      if (pair) out.push({ latin: pair[0], english: pair[1] });
    }
  }
  VOCAB_STREAM = out;
  return out;
}

/** The captured lemma → gloss map, built once from captured data only. */
function capturedGlossMap(): Map<string, CapturedEntry> {
  if (GLOSS_MAP) return GLOSS_MAP;
  const map = new Map<string, CapturedEntry>();
  const add = (v: VocabularyItem | null) => {
    if (!v) return;
    const latin = typeof v.latin === "string" ? v.latin.trim() : "";
    const english = typeof v.english === "string" ? v.english.trim() : "";
    if (!latin || !english) return;
    const key = normKey(latin);
    if (!key) return;
    const entry = map.get(key);
    if (entry) {
      if (!entry.glosses.includes(english)) entry.glosses.push(english);
    } else {
      map.set(key, { display: latin, glosses: [english] });
    }
  };
  for (const v of capturedVocabStream()) add(v);
  GLOSS_MAP = map;
  return map;
}

/** Every captured english WORD a lemma's glosses carry — "road, way" →
 *  {road, way}; "they conquered" → {they, conquered}; "I see" → {see} ("i"
 *  too short). Articles never enter (stripped by englishKey). */
function entryWordSet(glosses: string[]): Set<string> {
  const out = new Set<string>();
  for (const g of glosses) {
    for (const variant of glossVariants(g.replace(/[{}]/g, ""))) {
      for (const t of englishKey(variant).split(" ")) {
        if (t.length >= 2) out.add(t);
      }
    }
  }
  return out;
}

/** The article-free english tokens of one answer (the shared englishKey). */
function sentenceTokens(s: string): string[] {
  return englishKey(s).split(" ").filter((t) => t.length > 0);
}

/** The word-level pass: null (no verdict) unless EVERY differing word
 *  position is explained by one of the exercise's stamped lemmas capturing
 *  both the canonical and the typed word there — then the ACCEPTED note.
 *  Bounded at 3 explained swaps; anything wider is not a gloss swap. */
function capturedSentencePass(
  given: string,
  canonical: string,
  ex: GeneratedExercise,
): string | null {
  const stamped = (ex as { lemmas?: unknown }).lemmas;
  if (!Array.isArray(stamped) || stamped.length === 0) return null;
  const map = capturedGlossMap();
  const sets: { display: string; glosses: string[]; words: Set<string> }[] = [];
  for (const l of stamped) {
    if (typeof l !== "string") continue;
    const e = map.get(normKey(l));
    if (e) sets.push({ display: e.display, glosses: e.glosses, words: entryWordSet(e.glosses) });
  }
  if (sets.length === 0) return null;
  const ct = sentenceTokens(canonical);
  const gt = sentenceTokens(given);
  if (ct.length !== gt.length || ct.length === 0) return null;
  const swaps: string[] = [];
  if (ct.length === gt.length) {
    for (let i = 0; i < ct.length; i++) {
      if (ct[i] === gt[i]) continue;
      const hit = sets.find((s) => s.words.has(ct[i]) && s.words.has(gt[i]));
      if (!hit) return null; // an unexplained difference — never this pass
      swaps.push(
        `"${gt[i]}" is one of the captured meanings of "${hit.display}": ${hit.glosses.join("; ")}`,
      );
    }
  } else {
    // BUG-9 (2026-12-20): a gloss swap can shift the word COUNT (an extra or
    // missing article-word around it). Align the shared words first, then the
    // leftover canonical words must pair one-to-one with leftover answer
    // words under ONE stamped entry's captured meanings — explained swap.
    const pairs = lcsAlign(ct, gt);
    const resC = ct.filter((_, ci) => !pairs[ci].some(Boolean));
    const resG = gt.filter((_, gj) => !pairs.some((row) => row[gj]));
    const used = new Set<number>();
    for (const c of resC) {
      const gi = resG.findIndex(
        (g, k) => !used.has(k) && sets.some((s) => s.words.has(c) && s.words.has(g)),
      );
      if (gi < 0) return null; // unexplained — never this pass
      used.add(gi);
      const hit = sets.find((s) => s.words.has(c) && s.words.has(resG[gi]));
      if (!hit) return null; // unexplained — never this pass
      swaps.push(
        `"${resG[gi]}" is one of the captured meanings of "${hit.display}": ${hit.glosses.join("; ")}`,
      );
    }
    if (used.size !== resG.length) return null; // leftover answer words unexplained
  }
  if (swaps.length === 0 || swaps.length > 3) return null;
  return `Also correct — ${swaps.join("; ")}.`;
}

// ── Compound noun-phrase acceptance (owner bug 2026-12-30) ────────────────
// L179 quizzed ("aciēs videt" → canonical "the line of battle sees"): the
// owner's "the battle line sees" is the same noun phrase — English builds the
// compound ("battle line") and the of-periphrasis ("line of battle") alike.
// The word-count-changing rewrite is accepted ONLY as ONE contiguous block at
// the same sentence position with byte-identical surroundings (the verb and
// the rest of the sentence never move), and every moved word must be a
// captured word of the exercise's own stamped lemmas — never invented.

/** True when a token can carry meaning in a compound block: not a stopword,
 *  not an article, at least two letters. */
function compoundWord(t: string): boolean {
  return t.length >= 2 && !/^(?:of|the|a|an|to|and|or|not)$/.test(t);
}

/** The compound pass: null (no verdict) unless the whole difference between
 *  the canonical and the typed answer is ONE contiguous "A of B" ↔ "B A"
 *  block swap, both content words captured meanings of the exercise's own
 *  stamped lemmas, with the surroundings byte-identical. One block, both
 *  directions — deterministic and pure. */
function capturedCompoundPass(
  given: string,
  canonical: string,
  ex: GeneratedExercise,
): string | null {
  const stamped = (ex as { lemmas?: unknown }).lemmas;
  if (!Array.isArray(stamped) || stamped.length === 0) return null;
  const map = capturedGlossMap();
  const sets = entryWordSet(
    stamped
      .filter((l): l is string => typeof l === "string")
      .flatMap((l) => map.get(normKey(l))?.glosses ?? []),
  );
  if (sets.size === 0) return null;
  const ct = sentenceTokens(canonical);
  const gt = sentenceTokens(given);
  if (ct.length < 3 || gt.length < 2) return null;

  // Canonical carries the of-periphrasis: "line of battle" → "battle line".
  for (let i = 0; i + 2 < ct.length; i++) {
    if (ct[i + 1] !== "of") continue;
    const a = ct[i];
    const b = ct[i + 2];
    if (!compoundWord(a) || !compoundWord(b)) continue;
    if (!sets.has(a) || !sets.has(b)) continue; // never invented
    const variant = [...ct.slice(0, i), b, a, ...ct.slice(i + 3)].join(" ");
    if (gt.join(" ") === variant) {
      return `Also correct — "the ${b} ${a}" is the compound form of the entry's "${a} of ${b}".`;
    }
  }

  // Canonical carries the compound: "battle line" → "line of battle".
  for (let i = 0; i + 1 < ct.length; i++) {
    const a = ct[i];
    const b = ct[i + 1];
    if (!compoundWord(a) || !compoundWord(b)) continue;
    if (!sets.has(a) || !sets.has(b)) continue; // never invented
    const variant = [...ct.slice(0, i), a, "of", b, ...ct.slice(i + 2)].join(" ");
    if (gt.join(" ") === variant) {
      return `Also correct — "the ${a} of ${b}" reads as the compound "the ${a} ${b}" (the entry's own words).`;
    }
  }
  return null;
}

/** The L→E direction of a generated exercise, read off its own prompt (the
 *  generators' fixed phrasings) — English-gloss acceptance applies only when
 *  the answer is an English gloss. The sniffer lives in answers.ts so the
 *  legacy checker and the graded matcher agree byte for byte. */
function isEnglishAnswer(ex: GeneratedExercise): boolean {
  return isEnglishAnswerPrompt(ex.prompt);
}

// ── Item keying (which captured item is this exercise about) ───────────────

function normKey(s: string): string {
  return normalizeAnswer(s).trim();
}

/** The drilled item's stable key, from the generator-stamped fields when
 *  present (vocabLatin / lemmas), else derived from the exercise surface. */
function itemKeyOf(ex: GeneratedExercise): string | null {
  const stamped = (ex as { vocabLatin?: unknown }).vocabLatin;
  if (typeof stamped === "string" && stamped.trim()) return normKey(stamped);
  const lemmas = (ex as { lemmas?: unknown }).lemmas;
  if (Array.isArray(lemmas) && lemmas.length > 0) {
    const joined = lemmas.filter((l): l is string => typeof l === "string").join(" ");
    if (joined.trim()) return normKey(joined);
  }
  if (ex.type === "matching" && ex.pairs?.length) return normKey(ex.pairs[0].left);
  if (ex.type === "multiple-choice" && ex.options && ex.correctIndex != null) {
    return normKey(ex.options[ex.correctIndex] ?? "");
  }
  if (ex.answer) return normKey(ex.answer);
  return null;
}

// ── The trivia bank (three rings, all captured material) ───────────────────

interface TriviaFact {
  text: string;
  /** Normalized alphanumeric tokens — the matcher matches item headwords. */
  tokens: Set<string>;
  /** The source's ladder position, when the fact comes from lesson-sequenced
   *  material: the Book-1 lesson the teaching tip lives in, or a grammar-index
   *  topic's earliest teaching lesson (min relatedLessonIds). Undefined on
   *  culture-bundle lore, footnote facts and mottoes — lanes without a ladder
   *  position (culture is always acceptable per the owner ruling). */
  lessonId?: number;
}

function fact(text: string, lessonId?: number): TriviaFact {
  const tokens = new Set(
    normalizeAnswer(text)
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2),
  );
  return lessonId === undefined ? { text, tokens } : { text, tokens, lessonId };
}

/** Superscript footnote digits the printed headwords carry (the registry
 *  generators strip the same set before stamping vocabLatin). */
function stripFootnotes(s: string): string {
  return s.replace(/[\u00b9\u00b2\u00b3\u2070-\u209f]/g, "");
}

// ── Ring (a) extension 1: the Book-2 VOCAB footnote trivia ─────────────────
// The captured footnote texts ride as trailing comments on LATIN2_SECTION_VOCAB
// entries (src/data/latin2.ts) — copied VERBATIM here, no rephrasing. Keyed to
// the drilled item by the generator-stamped vocabLatin (footnote markers are
// stripped on both sides — the registry's own normalization — and normKey
// removes diacritics, so keys are written pre-normalized). The book's own note
// about the very word drilled: the most item-tied fact in the bank.
export const FOOTNOTE_TRIVIA: Record<string, string[]> = {
  "classis, classis": ["¹ abl. classī or classe"],
  "consul, consulis": ["² two consuls elected each year"],
  "-ne": ["¹ added to emphatic word—generally the verb—and put first"],
  nonne: ["² generally first in its clause"],
  "dedo, dedere, dedidi, deditus": [
    "¹ This verb always takes an object in Latin.",
  ],
  "abdo, abdere, abdidi, abditus": [
    "¹ This verb always takes an object in Latin.",
  ],
  sub: [
    "¹ sub takes the accusative whenever motion is expressed; otherwise ablative",
  ],
  inquit: ["¹ inquit with direct quotations only, after the quotation's first word"],
  "passus, us": [
    "¹ a pace was 5 Roman feet; a mile 5,000 Roman feet or 1,618 English yards",
  ],
  "mille passus": [
    "¹ a pace was 5 Roman feet; a mile 5,000 Roman feet or 1,618 English yards",
  ],
};

// ── Ring (a) extension 2: the Book-2 boxed Latin-motto mini-bank ────────────
// The book's boxed mottoes/quotations, verbatim from the section captures
// (research/henle-owner-notes/latin2-captures/part04-e1-e6.md and
// latin2-e7-16-precapture.md), keyed to the spine sections they ride with.
// quote/translation/source/fns are copied VERBATIM: translation only where the
// capture prints one; fns = the captured footnote glosses (the book's own
// translation aids); source null where the book attributes nothing.
export interface LatinMottoFact {
  quote: string;
  translation: string | null;
  source: string | null;
  fns: string | null;
  /** Book-2 spine section prefixes ("part4-lNN") the box rides with. */
  sectionIds: string[];
}

export const LATIN2_MOTTOES: LatinMottoFact[] = [
  {
    quote: "Pretiōsa¹ in cōnspectū² Deī mors sānctōrum ējus!",
    translation: null,
    source: "The Roman Breviary",
    fns: "¹ pretiōsus, a, um, valuable, precious. ² cōnspectus, ūs, sight.",
    sectionIds: ["part4-l02"],
  },
  {
    quote: "SILENT¹ LĒGĒS INTER ARMA.",
    translation: null,
    source: "Cicero",
    fns: "¹ sileō, silēre, siluī, 2, intr., am silent, keep silent.",
    sectionIds: ["part4-l03"],
  },
  {
    quote: "Dominus det nōbīs suam pācem.",
    translation: "May God give us His peace.",
    source: null,
    fns: null,
    sectionIds: ["part4-l04"],
  },
  {
    quote:
      "VĪVĀS IN DEŌ / VĪVĀS INTER SĀNCTŌS / SOPHRONIA,¹ SOPHRONIA DULCIS² VĪVĀS IN DEŌ",
    translation: null,
    source: "catacomb grave inscriptions",
    fns: "¹ Sophronia, ae, Sophronia, a girl's name. ² dulcis, e, sweet.",
    sectionIds: ["part4-l04"],
  },
  {
    quote:
      "Bonus, etiamsī¹ servus sit,¹ liber est; malus, autem, etiamsī¹ rēx sit,¹ servus est.",
    translation: null,
    source: "Adapted from Dē Cīvitāte Deī, St. Augustine",
    fns: "etiamsī … sit: even if",
    sectionIds: ["part4-l04"],
  },
  {
    quote: "Honōrā² patrem tuum et mātrem tuam.",
    translation: null,
    source: "The Fourth Commandment",
    fns: null,
    sectionIds: ["part4-l06"],
  },
  {
    quote: "JŪSTITIA¹ OMNIBUS",
    translation: null,
    source: "Motto of the District of Columbia",
    fns: "¹ jūstitia, ae, justice.",
    sectionIds: ["part4-l07"],
  },
  {
    quote: "Timeat Dominum omnis terra.",
    translation: null,
    source: "The Roman Breviary",
    fns: null,
    sectionIds: ["part4-l09"],
  },
  {
    quote: "Sī¹ Deus prō nōbīs, quis contrā nōs?",
    translation: null,
    source: "Sānctus Paulus",
    fns: "¹ sī, conj., if.",
    sectionIds: ["part4-l11"],
  },
  {
    quote: "Vīvent nōmina eōrum in aeternum.²",
    translation: null,
    source: "Office of the Martyrs, The Roman Breviary",
    fns: "² in aeternum: unto eternity, forever.",
    sectionIds: ["part4-l11"],
  },
  {
    quote: "Fortī et fidēlī¹ nihil difficile.",
    translation: null,
    source: null,
    fns: "¹ fidēlis, e, faithful.",
    sectionIds: ["part4-l12"],
  },
  {
    quote: "Nil sine magnō / Vīta labōre dedit mortālibus.¹",
    translation: null,
    source: "Horace",
    fns: "¹ mortālibus: to mortals, i.e., to men. ² Quintus Horatius Flaccus, a Roman poet.",
    sectionIds: ["part4-l12"],
  },
  {
    quote: "Benedictus² quī venit in nōmine Dominī.",
    translation: null,
    source: null,
    fns: "² benedictus, a, um, blessed.",
    sectionIds: ["part4-l13"],
  },
  {
    quote: "Quis plūrimum habet? Is quī omnium minimum cupit.",
    translation: null,
    source: "Publīlius Syrus",
    fns: null,
    sectionIds: ["part4-l14"],
  },
  {
    quote:
      "Optima hērēditās⁶ ā patribus liberī⁷ trāditur—glōria virtūtis atque rērum gestārum.⁸",
    translation: null,
    source: "Cicero",
    fns: null,
    sectionIds: ["part4-l14"],
  },
  {
    quote: "Ad Mājōrem Deī Glōriam",
    translation: null,
    source: "Motto of the Jesuits",
    fns: null,
    sectionIds: ["part4-l15"],
  },
  {
    quote: "Nōn quī parum habet sed quī plūs cupit pauper¹ est.",
    translation: null,
    source: "Seneca",
    fns: "¹ pauper, pauperis, a poor man.",
    sectionIds: ["part4-l16"],
  },
  {
    quote: "Quī mājōra cupit — Saepe minōra capit.",
    translation: null,
    source: "A PROVERB",
    fns: null,
    sectionIds: ["part4-l16"],
  },
];

/** The displayed motto line, composed deterministically from the verbatim
 *  fields (quote — translation — source (fns)); a perfect-answer aside. */
export function latinMottoText(m: LatinMottoFact): string {
  let t = `"${m.quote}"`;
  if (m.translation) t += ` — ${m.translation}`;
  if (m.source) t += ` — ${m.source}`;
  if (m.fns) t += ` (${m.fns})`;
  return t;
}

// ── Ring (c) extension: the general culture bank (research tranche 1) ───────
// research/trivia-bank-draft.md (research, 2026-11-23): 40 facts verified
// against the team's own captured sources. The 37 traceable to captured
// bundles (cuN-qN ids) or side lessons (sideNNN) land here — fact text and
// source line VERBATIM from the draft (list indentation stripped). The three
// flagged facts (23, 30, 40 — classical attestations NOT found in the
// captured bundles) stay out per the never-unsourced rule, kept in the
// pending block below for a later research pass. Rotation: the pool merges
// into ring (c) of the daily-seeded selector (pickTrivia), which mixes
// rings (b)/(c) ~70/30 past ring (a) — the general bank surfaces regularly
// while topic-adjacent lore still dominates.

export interface GeneralCultureFact {
  /** The fact, verbatim from research/trivia-bank-draft.md. */
  text: string;
  /** The draft's verbatim source line (bundle id + captured citation) —
   *  the provenance trail, carried in the data. */
  source: string;
}

export const GENERAL_CULTURE_TRIVIA: GeneralCultureFact[] = [
  // Draft fact 1
  {
    text: "The toga — a large, heavy woollen garment worn over the tunica — was the badge of the Roman male citizen, worn for formal occasions, in the Forum, and in court. The stola and palla were the respectable married woman's dress and shawl; the calceus was the shoe.",
    source: "Source: cu90-q1 (OCD s.v. toga; L&S s.v. induō).",
  },
  // Draft fact 2
  {
    text: "The city domus opened onto the ātrium, a central reception hall lit by an opening in the roof, with the cubiculum (bedroom) and trīclīnium (dining room) off it. The poor of Rome lived in tall apartment blocks called īnsulae — literally \"islands.\"",
    source: "Source: cu98-q1 (OCD s.v. domus; Vitruvius, De Architectura 6.4–5).",
  },
  // Draft fact 3
  {
    text: "Romans ate a light breakfast and a light midday prandium; the real meal was the evening cēna, formally served in three courses (tria fercula). A plebeian with no kitchen ate at a taberna.",
    source: "Source: cu108-q1 (OCD s.v. cena; Cato, De Agricultura 156).",
  },
  // Draft fact 4
  {
    text: "Rome had no state schools: elementary schooling was private and fee-paying, run by a magister lūdī in a rented room or shop, with boys usually starting around age seven.",
    source: "Source: cu56-q1 (OCD s.v. education, Roman).",
  },
  // Draft fact 5
  {
    text: "The paterfamilias held patria potestas — legal power over his children and the household's slaves; the household was his to govern.",
    source: "Source: cu57-q1 (OCD s.v. paterfamilias / patria potestas).",
  },
  // Draft fact 6
  {
    text: "In Roman law, familia meant the whole household under the paterfamilias — family and slaves together, more than blood relatives — and was the basic unit of Roman society; domus, by contrast, meant only the physical house.",
    source: "Source: cu60-q1 (OCD s.v. familia).",
  },
  // Draft fact 7
  {
    text: "Manumissiō, the formal freeing of a slave, literally means \"a sending from the hand\" (manus + missiō). The freed person (lībertus/līberta) became a citizen of restricted status, barred from some offices; their children were born full citizens.",
    source: "Sources: cu59-q1, cu65-q1 (OCD s.v. manumission; s.v. freedmen, freedwomen).",
  },
  // Draft fact 8
  {
    text: "Mornings belonged to business and the law-courts; from the afternoon on the city turned to leisure — washing, exercise, and conversation at the great public thermae, or a smaller private balneum.",
    source: "Source: cu111-q1 (OCD s.v. baths/thermae).",
  },
  // Draft fact 9
  {
    text: "The forum was Rome's civic, commercial, and judicial center: shops lined the colonnades, merchants sold their goods, and judges heard cases.",
    source: "Source: side107, latinSideLessons.ts (\"A Forum Mystery\" context).",
  },
  // Draft fact 10
  {
    text: "Romans carved short inscriptions (titulī) on stone and metal to record names, dedications, honors, and ownership.",
    source: "Source: side110, latinSideLessons.ts (\"Mastery Through Roman Inscriptions\" context).",
  },
  // Draft fact 11
  {
    text: "The genius was the protective spirit associated with a Roman man and his household, receiving offerings in household religion — not the modern English sense \"brilliant person.\"",
    source: "Source: side102, latinSideLessons.ts (\"A Roman Household and its Genius\" context).",
  },
  // Draft fact 12
  {
    text: "By the traditional (Varronian) dating Romans counted 753 BC as the city's founding, with Romulus the legendary founder — his twin Remus died in the rivalry before the city was built.",
    source: "Source: cu9-q1 (OCD s.v. Rome (history); Livy 1.6–7).",
  },
  // Draft fact 13
  {
    text: "Lucius Tarquinius Superbus was traditionally the last king, expelled c. 509 BC; the new state called itself rēs pūblica, \"the public thing\" — and Roman hatred of kings ran so deep that calling a man rēx stayed a political charge for centuries, even under the emperors.",
    source: "Source: cu33-q1 (Livy 1.49–60; OCD s.v. Tarquinius Superbus).",
  },
  // Draft fact 14
  {
    text: "The Via Appia, Rome's first great paved road, was begun in 312 BC under the censor Appius Claudius and ran from Rome toward Capua (later extended to Brundisium); Roman roads used layered construction with bridges, drainage, and durable stonework.",
    source: "Sources: cu26-q1 (OCD s.v. via Appia) + side114 (road-engineering context).",
  },
  // Draft fact 15
  {
    text: "Rome's oldest bridge over the Tiber was the wooden Pons Sublicius, built of timber without iron and attributed by tradition to King Ancus Marcius; it was the city's only crossing for centuries and was kept in repair by the priests as a sacred relic.",
    source: "Source: cu32-q1 (Livy 1.33.6; OCD s.v. Pons Sublicius).",
  },
  // Draft fact 16
  {
    text: "Between 58 and 50 BC Caesar conquered Gaul and recounted the war himself in the Commentarii de Bello Gallico — written in the third person, in the plainest style; its opening \"Gallia est omnis divisa in partes tres\" is still many students' first Latin prose.",
    source: "Source: cu27-q1 (OCD s.v. Caesar; Caesar, Bellum Gallicum 1.1).",
  },
  // Draft fact 17
  {
    text: "In 49 BC Caesar brought his army to the Rubicon, the boundary of his province; crossing it with armed force meant civil war against Pompey and the Senate — and \"crossing the Rubicon\" is still our phrase for an irreversible decision.",
    source: "Source: cu37-q1 (Suetonius, Divus Iulius 32; OCD s.v. Rubicon).",
  },
  // Draft fact 18
  {
    text: "A legion of Caesar's day was ten cohorts, nominally about five thousand men, and rarely at full strength on campaign; wherever it stopped for the night it built a fresh fortified camp, digging a ditch (fossa) and raising a rampart (vallum) — a routine Polybius describes in detail.",
    source: "Sources: cu34-q1 + cu35-q1 (OCD s.v. legion; Polybius 6.27–34).",
  },
  // Draft fact 19
  {
    text: "The legionary's standard kit was the pilum — a heavy javelin thrown to break the enemy's shield-wall, designed to bend on impact so it could not be thrown back — and the gladius, the short sword for close work.",
    source: "Source: cu41-q1 (OCD s.v. army, Roman; also pilum, gladius).",
  },
  // Draft fact 20
  {
    text: "In 218 BC, in the Second Punic War, the Carthaginian general Hannibal crossed the Alps with an army that included war elephants — most of the elephants did not survive the crossing.",
    source: "Source: cu53-q1 (Livy 21.31–38; OCD s.v. Hannibal).",
  },
  // Draft fact 21
  {
    text: "Spartacus, a Thracian sold into slavery and trained as a gladiator, led the Third Servile War (73–71 BC) — the largest slave uprising Rome ever faced, finally crushed by Crassus.",
    source: "Source: cu70-q1 (OCD s.v. Spartacus; Appian, Civil Wars 1.116–120).",
  },
  // Draft fact 22
  {
    text: "The triumph was the highest honor a Roman commander could receive: the victorious general rode in a chariot through the city, his soldiers sang, and the procession ended at the temple of Jupiter Optimus Maximus on the Capitoline, where he thanked Jupiter for the victory.",
    source: "Source: cu1-q1 (OCD s.v. triumph; cf. Beard, The Roman Triumph, 2007).",
  },
  // Draft fact 24
  {
    text: "Rome's three chief gods — Iuppiter, Iūnō, and Minerva — were worshipped together in the great temple on the Capitoline Hill (the Capitoline triad), and Romans used their Roman names, not the Greek (Zeus, Hera, Athena).",
    source: "Source: cu120-q1 (OCD s.v. Capitolium; Livy 1.55).",
  },
  // Draft fact 25
  {
    text: "Other gods of the Roman world: Mārs (war), Venus (love), and Neptūnus (the sea).",
    source: "Source: cu120-q1.",
  },
  // Draft fact 26
  {
    text: "Jupiter's Capitoline temple was dedicated to Iuppiter Optimus Maximus — \"Jupiter Best and Greatest.\"",
    source: "Source: cu1-q1/cu120-q1 (OCD s.v. Capitolium).",
  },
  // Draft fact 27
  {
    text: "Before public business, an augur read the gods' will from the flight of birds; the state's chief priest, head of the college of priests, was the pontifex maximus.",
    source: "Source: cu127-q1 (OCD s.v. augures; s.v. pontifex).",
  },
  // Draft fact 28
  {
    text: "Religious rites marked the whole of Roman life — vows (vōta), the wedding (nūptiae), the funeral (fūnus) — and the virtue binding it all was pietās: dutiful love of gods, country, and family.",
    source: "Source: cu127-q1 (OCD s.v. pietas; s.v. marriage/funus).",
  },
  // Draft fact 29
  {
    text: "Every family tended its own household gods, the Larēs and the protecting Genius; the state did on a grander scale what the family did in its house, keeping public cult in temples under its priesthoods.",
    source: "Source: cu127-q1 + side102 (household-religion context).",
  },
  // Draft fact 31
  {
    text: "English \"triumph\" is straight from triumphus, and \"victory\" and \"glorious\" come from victōria and glōria — the vocabulary of a Roman victory parade.",
    source: "Source: cu1-q1 (L&S s.v. triumphus).",
  },
  // Draft fact 32
  {
    text: "Agricola, \"farmer,\" is literally a \"field-tiller\" (ager \"field\" + colō \"I till\"); the same pair gives English \"agriculture\" (ager + cultura).",
    source: "Source: cu2-q1 (L&S s.v. agricola).",
  },
  // Draft fact 33
  {
    text: "Prōvincia \"province\" is literally \"the conquered land\" (prō + vincere), and the same root vincere gives English \"victor\" and \"invincible\"; provinces were governed by Roman magistrates (proconsuls and propraetors) sent out from Rome with imperium.",
    source: "Source: cu4-q1 (OCD s.v. province; L&S s.v. prōvincia).",
  },
  // Draft fact 34
  {
    text: "Caesar's cognomen outlived the Republic: it became \"kaiser\" in German and \"tsar\" in Russian.",
    source: "Source: cu58-q1 (tip; OCD s.v. names, personal, Roman — the tria nomina).",
  },
  // Draft fact 35
  {
    text: "Pōns \"bridge\" survives in English \"pontoon\" — and in Pontifex Maximus, the chief priest's title, literally \"bridge-builder.\"",
    source: "Source: cu32-q1 (L&S s.v. pōns).",
  },
  // Draft fact 36
  {
    text: "Rēs pūblica, \"the public thing,\" gave English \"republic\"; \"public\" itself comes from populus, \"the people\"; and rēx survives in \"regal\" and \"royal.\"",
    source: "Source: cu33-q1 (L&S s.v. rēs pūblica).",
  },
  // Draft fact 37
  {
    text: "Lūdus means \"game, play\" — and by extension \"school\": Roman schooling was literally a \"play-place\" for children (hence magister lūdī).",
    source: "Source: cu56-q1 (L&S s.v. lūdus).",
  },
  // Draft fact 38
  {
    text: "Trīclīnium, the dining room, is built on the same number-root as trēs, \"three\" — named for its three couches arranged around the table.",
    source: "Source: cu108-q1 (OCD s.v. cena context).",
  },
  // Draft fact 39
  {
    text: "Ālea iacta est — \"the die is cast\" — is Suetonius' phrase for Caesar at the Rubicon, still used whenever a gamble is made.",
    source: "Source: cu37-q1 (Suetonius, Divus Iulius 32).",
  },
];

// ── PENDING ON-DISK VERIFICATION — the draft's flagged facts ────────────────
// NOT in the bank: classical attestations the captured bundles do not carry.
// A later research pass either sources them on disk or drops them. Verbatim
// from the draft:
// 23. [FLAGGED — not in captured bundles] The Ides fell on the 15th of March, May, July, and October (the 13th in other months); Caesar was assassinated on the Ides of March, 15 March 44 BC.
// Source: standard Roman-calendar scholarship (classical attestation; flag for the bank).
// 30. [FLAGGED — not in captured bundles] Roman tradition told how the exposed twins Romulus and Remus were suckled by a she-wolf (lupa) beside the Tiber before the founding.
// Source: Livy 1.4 (classical attestation; flag for the bank).
// 40. [FLAGGED — not in captured bundles] Two classical phrases still in modern use: Caesar's report of a swift victory, vēnī, vīdī, vīcī ("I came, I saw, I conquered"), and Horace's carpe diem — carpe literally "pluck," so "pluck the day."
// Sources: Suetonius, Divus Iulius 37; Horace, Odes 1.11.8 (classical attestations; flag for the bank).

interface TriviaBank {
  /** Ring (a) sources: captured tips (Book-1 teaching steps, culture lore). */
  itemFacts: TriviaFact[];
  /** Ring (b)/(c) sources: captured grammar-index definitions. */
  topicDefs: TriviaFact[];
  /** Ring (c) sources: the curated culture bank's step explanations. */
  generalFacts: TriviaFact[];
  /** Ring (a) item-tied footnote facts: normalized item key → verbatim
   *  footnote texts from the Book-2 VOCAB comments. */
  footnoteFacts: Map<string, TriviaFact[]>;
  /** Ring (a) section-tied mottoes: section prefix ("part4-lNN") → the
   *  boxed mottoes that ride with it (verbatim quote + source). */
  mottoesBySection: Map<string, TriviaFact[]>;
  /** Ring (c) general culture bank — the research trivia-census tranche 1
   *  (37 verified facts, GENERAL_CULTURE_TRIVIA); the pool merges it. */
  generalCulture: TriviaFact[];
}

let BANK: TriviaBank | null = null;

function triviaBank(): TriviaBank {
  if (BANK) return BANK;
  const itemFacts: TriviaFact[] = [];
  for (const lesson of LATIN_LESSONS_VALUE) {
    for (const step of lesson.teachingSteps ?? []) {
      // Book-1 tips carry their lesson's ladder position — the taught-through
      // gate in pickTrivia blocks tips from lessons beyond the host lesson.
      if (step.tip) itemFacts.push(fact(step.tip, lesson.id));
    }
  }
  for (const bundle of Object.values(CULTURE_TEACHING)) {
    for (const step of bundle.steps) {
      if (step.tip) itemFacts.push(fact(step.tip));
    }
  }
  // Grammar-index definitions carry their earliest teaching lesson (min
  // relatedLessonIds; empty lists stay untagged — unverifiable, not known
  // untaught) so ring (c) can shed untaught lore the same way.
  const topicDefs = GRAMMAR_INDEX.filter((t) => t.definition).map((t) =>
    fact(
      t.definition,
      t.relatedLessonIds.length > 0 ? Math.min(...t.relatedLessonIds) : undefined,
    ),
  );
  const generalFacts: TriviaFact[] = [];
  for (const bundle of Object.values(CULTURE_TEACHING)) {
    for (const step of bundle.steps) {
      if (step.explanation) generalFacts.push(fact(step.explanation));
    }
  }
  // Ring (a) extension: footnote facts keyed by the drilled item, mottoes
  // keyed by their spine section. Both carry verbatim captured text.
  const footnoteFacts = new Map<string, TriviaFact[]>();
  for (const [key, texts] of Object.entries(FOOTNOTE_TRIVIA)) {
    footnoteFacts.set(
      normKey(key),
      texts.map((t) => fact(t)),
    );
  }
  const mottoesBySection = new Map<string, TriviaFact[]>();
  for (const m of LATIN2_MOTTOES) {
    const composed = fact(latinMottoText(m));
    for (const section of m.sectionIds) {
      const pool = mottoesBySection.get(section) ?? [];
      pool.push(composed);
      mottoesBySection.set(section, pool);
    }
  }
  BANK = {
    itemFacts,
    topicDefs,
    generalFacts,
    footnoteFacts,
    mottoesBySection,
    generalCulture: GENERAL_CULTURE_TRIVIA.map((f) => fact(f.text)),
  };
  return BANK;
}

/** The grammar topics a Book-1 lesson trains (captured mapping). */
function topicsForLesson(lesson: Lesson | undefined): GrammarTopic[] {
  if (!lesson) return [];
  return GRAMMAR_INDEX.filter((t) => t.relatedLessonIds.includes(lesson.id));
}

// ── Book-2 section resolution (the motto / grammar-lore keys) ───────────────
// Book-2 spine lessons ride the 2000-range id namespace (lib/latin2Sections:
// LATIN2_SECTION_BASE_ID + the section's Henle lesson number, e.g.
// part4-l12-comparison-quam → 2012). Resolve that id back to its section
// prefix — validated against the captured spine's own grammar-ref keys — so
// the motto mini-bank and the section's grammar-index lore key off the host
// section without any new screen wiring.

/** The Book-2 synthetic lesson-id base (lib/latin2Sections's own constant). */
const LATIN2_SECTION_BASE_ID = 2000;

/** The section prefix ("part4-lNN") a 2000-range lesson id belongs to — null
 *  for anything that is not a captured Book-2 spine section. */
export function latin2SectionPrefix(lessonId: number): string | null {
  const n = lessonId - LATIN2_SECTION_BASE_ID;
  if (!(n >= 1 && n <= 32)) return null;
  const prefix = `part4-l${String(n).padStart(2, "0")}`;
  for (const key of Object.keys(LATIN2_SECTION_GRAMMAR_REFS)) {
    if (key.startsWith(`${prefix}-`)) return prefix;
  }
  return null;
}

/** The grammar-index topics the section's own GRAMMAR_REFS map to — the
 *  captured topic ids, resolved against GRAMMAR_INDEX in book order. */
export function latin2SectionGrammarTopics(prefix: string): GrammarTopic[] {
  const ids = new Set<string>();
  for (const key of Object.keys(LATIN2_SECTION_GRAMMAR_REFS)) {
    if (!key.startsWith(`${prefix}-`)) continue;
    for (const ref of LATIN2_SECTION_GRAMMAR_REFS[key]) ids.add(ref);
  }
  return GRAMMAR_INDEX.filter((t) => ids.has(t.id));
}

/** Headword tokens of the drilled item — latin headword tokens, then the
 *  English gloss head token, so either direction can tie a fact. */
function itemTokens(ex: GeneratedExercise): Set<string> {
  const out = new Set<string>();
  const add = (s: string) => {
    for (const t of normalizeAnswer(s).split(/[^a-z0-9]+/)) {
      if (t.length > 2) out.add(t);
    }
  };
  const stamped = (ex as { vocabLatin?: unknown }).vocabLatin;
  if (typeof stamped === "string") add(stamped);
  if (ex.type === "multiple-choice" && ex.options && ex.correctIndex != null) {
    add(ex.options[ex.correctIndex] ?? "");
  }
  if (ex.answer) add(ex.answer);
  return out;
}

/**
 * Trivia for a PERFECT answer — three rings, preferred ring (a); deterministic
 * per (item, date): the daily-seeded rotation, same UTC-date pattern the
 * generators use, so a perfect answer can surface a different fact each
 * session. Past ring (a), one seeded draw mixes rings (b) and (c) ~70/30
 * (topic-adjacent favored) — strict (b)-before-(c) precedence never reached
 * the general bank, since both books always supply topics. Returns null only
 * when every pool is empty (omit gracefully).
 */
function pickTrivia(
  ex: GeneratedExercise,
  ctx: GradeContext,
  date: string,
): string | null {
  const bank = triviaBank();
  const item = itemTokens(ex);
  const itemKey = itemKeyOf(ex) ?? "general";
  const rng = mulberry32(hashString(`trivia|${date}|${itemKey}`));
  const pickFrom = (pool: TriviaFact[]): string | null => {
    if (pool.length === 0) return null;
    return pool[Math.floor(rng() * pool.length)].text;
  };

  // ── OWNER BUG 2026-12-13: the taught-through gate ────────────────────────
  // A lesson-1 quizzed aside served lesson-52's "Spot the sum core inside the
  // compound: ab-sum…" — item-tied matching (the token "est"/"sum") spanned
  // the WHOLE book's tips, so lore from untaught lessons surfaced. The
  // selection is now gated by the host lesson's taught-through position:
  // item-tied first (the item is taught by definition), then lesson/topic-
  // SCOPED lore, then general culture — and lore tagged with a ladder
  // position beyond the host lesson never serves. Culture lanes (bundle tips,
  // general banks), footnote facts and mottoes carry no ladder position and
  // are always acceptable. Without a host lesson the gate cannot measure
  // position and stays permissive.
  const ceiling =
    ctx.lesson && Number.isFinite(ctx.lesson.id) ? ctx.lesson.id : null;
  const taughtTip = (f: TriviaFact): boolean =>
    f.lessonId === undefined || ceiling === null || f.lessonId <= ceiling;
  const topicTaught = (t: GrammarTopic): boolean =>
    ceiling === null ||
    t.relatedLessonIds.length === 0 ||
    t.relatedLessonIds.some((id) => id <= ceiling);

  // The Book-2 spine section the drilled item belongs to (mottoes + the
  // section's grammar-index lore key off it); null on Book 1.
  const sectionPrefix =
    ctx.lesson && Number.isFinite(ctx.lesson.id)
      ? latin2SectionPrefix(ctx.lesson.id)
      : null;

  // Ring (a0) — the book's own footnote on the drilled word (Book-2 VOCAB
  // footnote comments, verbatim, keyed by the generator-stamped item). The
  // most item-tied fact in the bank; markers normalized away on both sides.
  const footnotePool =
    bank.footnoteFacts.get(normKey(stripFootnotes(itemKey))) ?? [];
  const a0 = pickFrom(footnotePool);
  if (a0) return a0;

  // Ring (a) — item-tied: captured tips naming the item (taught-through only);
  // then the host lesson's own captured tips (Book 1's teaching-step lore);
  // then the host Book-2 section's boxed mottoes (verbatim quote + source from
  // the captures — the section's stand-in lore, since composed spine lessons
  // carry no teaching steps). Word-citing lore must ALSO pass the on-screen
  // relevance gate (owner bug 2026-12-20): an aside may cite only words the
  // current exercise renders — mottoes are self-contained quotes and stay out
  // of the gate.
  const tied = bank.itemFacts.filter((f) => {
    if (!taughtTip(f)) return false;
    for (const t of item) if (f.tokens.has(t)) return true;
    return false;
  }).filter((f) => asideOnScreen(f.text, ex));
  const lessonTips: TriviaFact[] = [];
  if (ctx.lesson) {
    for (const step of ctx.lesson.teachingSteps ?? []) {
      if (step.tip && asideOnScreen(step.tip, ex)) lessonTips.push(fact(step.tip));
    }
  }
  const mottoes = sectionPrefix
    ? (bank.mottoesBySection.get(sectionPrefix) ?? [])
    : [];
  const ringA =
    tied.length > 0 ? tied : lessonTips.length > 0 ? lessonTips : mottoes;
  const a = pickFrom(ringA);
  if (a) return a;

  // Ring (b) — topic-adjacent: the grammar topics this lesson/section trains
  // (captured definitions), widened by the host Book-2 section's own mapped
  // GRAMMAR_REFS lore and by any topic whose keywords name the item.
  const baseTopics = ctx.topics && ctx.topics.length > 0
    ? ctx.topics
    : topicsForLesson(ctx.lesson);
  const sectionTopics = sectionPrefix
    ? latin2SectionGrammarTopics(sectionPrefix).filter(
        (t) => !baseTopics.includes(t),
      )
    : [];
  const extraTopics = GRAMMAR_INDEX.filter(
    (t) =>
      !baseTopics.includes(t) &&
      !sectionTopics.includes(t) &&
      topicTaught(t) &&
      t.keywords.some((k) => {
        const kt = normKey(k);
        return kt.length > 2 && item.has(kt);
      }),
  );
  const ringB = [...baseTopics, ...sectionTopics, ...extraTopics]
    .map((t) => fact(t.definition))
    .filter((f) => f.text.length > 0);

  // Rings (b)/(c) — the seeded b/c mix (QA pass-6): with strict precedence
  // ring (c) was unreachable, because Book 2 always passes section topics and
  // Book 1 resolves its own, so (b) was never empty. Past ring (a), one draw
  // from the existing UTC-day seed picks the ring — topic-adjacent (b)
  // favored ~70/30, so relevance dominates while the general culture bank
  // still surfaces regularly. Either ring empty falls back to the other; both
  // empty omits gracefully.
  const ringC: TriviaFact[] = [
    ...bank.generalFacts,
    ...bank.generalCulture,
    ...bank.topicDefs.filter((f) => taughtTip(f)),
  ];
  if (rng() < 0.7) {
    const b = pickFrom(ringB);
    if (b) return b;
    return pickFrom(ringC);
  }
  const c = pickFrom(ringC);
  if (c) return c;
  return pickFrom(ringB);
}

// ── Helpful info (mandatory on accepted/rejected) ──────────────────────────

/** The captured entry line for a vocab exercise ("auctōritās — power /
 *  authority") — built only from the generator-stamped captured fields. */
function entryLine(ex: GeneratedExercise): string | null {
  const latin = (ex as { vocabLatin?: unknown }).vocabLatin;
  const gloss = (ex as { sourceGloss?: unknown }).sourceGloss;
  if (typeof latin === "string" && typeof gloss === "string" && latin && gloss) {
    return `"${latin}" — ${gloss.replace(/[{}]/g, "").trim()}.`;
  }
  return null;
}

// ── OWNER BUG 2026-12-20 (bug-10): the macron note fires only where the
// macron is informative ─────────────────────────────────────────────────────
// The 12-07 note ("Also correct — written without the macron") affirmed the
// answer, but it rode EVERY macron-less typing of a macron-bearing canonical
// — and the owner's playtest ear called it "really not related" where the
// whole answer was unmarked anyway (students type without macrons by habit).
// The note now shows only when it informs:
//   (a) the macron is load-bearing — a DIFFERENT captured word shares the
//       unmarked spelling (līber "free" / liber "book"; mālus "apple tree" /
//       malus "bad"), so the unmarked form was otherwise in question; or
//   (b) the host lesson itself teaches vowel length / accent (the captured
//       phonetics topics — macrons are the item at hand).
// Everywhere else the verdict stays a quiet ACCEPTED pass and the macron'd
// spelling still shows as the most-correct form (the 12-07 contract's other
// half, untouched).

/** Captured candidates for macron minimal pairs: macronless head key → every
 *  capture under it, kept macron-DISTINCT (the captures re-record one word
 *  macron-less and macron'd side by side — the glosses decide, see below).
 *  Captured data only, walked once. */
interface MacronCandidate {
  /** The headword's macron-SENSITIVE lowercase spelling. */
  display: string;
  /** The captured meaning words of the entry (stopwords and <3 letters
   *  dropped — "he/she came" must not bridge two captures through "she"). */
  glossWords: Set<string>;
}
const GLOSS_STOPWORDS = new Set([
  "the",
  "and",
  "she",
  "his",
  "her",
  "its",
  "for",
  "with",
  "from",
  "into",
  "one",
]);
let MACRON_PAIRS: Map<string, MacronCandidate[]> | null = null;
function macronPairBank(): Map<string, MacronCandidate[]> {
  if (MACRON_PAIRS) return MACRON_PAIRS;
  const bank = new Map<string, MacronCandidate[]>();
  for (const v of capturedVocabStream()) {
    const latin = typeof v.latin === "string" ? v.latin.trim() : "";
    const english = typeof v.english === "string" ? v.english : "";
    if (!latin) continue;
    const head = latin.replace(/\([^()]*\)/g, " ").split(",")[0].trim();
    if (!head) continue;
    const key = normKey(head);
    if (!key || key.length < 3) continue;
    const display = head.toLowerCase();
    const glossWords = new Set(
      english
        .replace(/[{}]/g, "")
        .toLowerCase()
        .split(/[^a-z]+/)
        .filter((w) => w.length > 2 && !GLOSS_STOPWORDS.has(w)),
    );
    const list = bank.get(key) ?? [];
    if (!list.some((e) => e.display === display && e.glossWords.size === glossWords.size && [...e.glossWords].every((w) => glossWords.has(w)))) {
      list.push({ display, glossWords });
      bank.set(key, list);
    }
  }
  MACRON_PAIRS = bank;
  return bank;
}

/** True when some OTHER captured word shares this word's unmarked spelling
 *  with a genuinely different meaning — the macron carries meaning there, so
 *  the note informs. Two captures count as different words when their
 *  captured glosses share no meaning word (re-captures of ONE word keep an
 *  overlapping gloss even when their macrons disagree). */
function macronLoadBearing(word: string): boolean {
  const key = normKey(word);
  if (!key || key.length < 3) return false;
  const list = macronPairBank().get(key);
  if (!list || list.length < 2) return false;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const shared = [...a.glossWords].some((w) => b.glossWords.has(w));
      if (!shared) return true;
    }
  }
  return false;
}

/** The phonetics topics that teach length/accent themselves — the note is
 *  on-topic in those lessons regardless of any minimal pair. */
const MACRON_TOPIC_IDS = new Set([
  "vowel-pronunciation",
  "accent-rules",
  "syllable-quantity",
]);

/** Whether the note informs for THIS canonical: a load-bearing word anywhere
 *  in it (the entry's own head, or any long-vowel word of a sentence), or a
 *  host lesson that teaches macrons. */
function macronNoteInformative(
  canonical: string,
  lessonTeachesMacrons: boolean,
): boolean {
  if (lessonTeachesMacrons) return true;
  const head = canonical.replace(/\([^()]*\)/g, " ").split(",")[0].trim();
  if (head && macronLoadBearing(head)) return true;
  for (const raw of canonical.split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length >= 3 && hasDiacritics(raw) && macronLoadBearing(raw)) {
      return true;
    }
  }
  return false;
}

// ── OWNER BUG 2026-12-20 (bug-12): asides reference only words on screen ────
// The taught-through ceiling already blocks untaught lore; the playtest then
// caught the RELEVANCE half: an item-tied aside citing nostrōrum/mīlitum on
// an exercise that renders neither word ("really not related"). Ring (a)
// asides (item-tied tips and the host lesson's tips) may now serve only when
// every Latin word they cite is either the item's own drilled headword
// (stamped vocabLatin — the card's own word) or present in the exercise's
// rendered surface (prompt / options / pairs). Citation detection is
// captured-only and deterministic: words carrying macrons are always Latin,
// and macron-stripped tokens matching a captured entry's latin side count.
// The footnote ring (keyed to the drilled word itself) and the boxed mottoes
// (self-contained quotes) are exempt; rings (b)/(c) stay topic-gated.

/** Macron-stripped tokens (≥3 chars) of every captured vocab latin side —
 *  the captured-only detector's word list. */
let CITED_LATIN: Set<string> | null = null;
function citedLatinBank(): Set<string> {
  if (CITED_LATIN) return CITED_LATIN;
  const set = new Set<string>();
  for (const v of capturedVocabStream()) {
    const latin = typeof v.latin === "string" ? v.latin : "";
    for (const t of normKey(latin).split(" ")) {
      if (t.length >= 3) set.add(t);
    }
  }
  CITED_LATIN = set;
  return set;
}

/** The Latin words an aside text cites (macron-stripped keys, deduped). */
function citedLatinWords(text: string): string[] {
  const bank = citedLatinBank();
  const out: string[] = [];
  for (const raw of text.split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 3) continue;
    const key = normKey(raw);
    if (!key || key.length < 3) continue;
    if ((hasDiacritics(raw) || bank.has(key)) && !out.includes(key)) {
      out.push(key);
    }
  }
  return out;
}

/** The exercise's rendered surface — what the student sees on screen. */
function visibleTokens(ex: GeneratedExercise): Set<string> {
  const out = new Set<string>();
  const add = (s: unknown) => {
    if (typeof s !== "string") return;
    for (const t of normKey(s).split(" ")) {
      if (t.length >= 3) out.add(t);
    }
  };
  add(ex.prompt);
  if (Array.isArray(ex.options)) for (const o of ex.options) add(o);
  if (Array.isArray(ex.pairs)) {
    for (const p of ex.pairs) {
      add(p.left);
      add(p.right);
    }
  }
  return out;
}

/** The item's own drilled headword (the stamped vocabLatin only — the hidden
 *  translation lemmas are NOT the card's word and stay out). */
function ownHeadTokens(ex: GeneratedExercise): Set<string> {
  const out = new Set<string>();
  const vl = (ex as { vocabLatin?: unknown }).vocabLatin;
  if (typeof vl === "string" && vl.trim()) {
    for (const t of normKey(vl).split(" ")) {
      if (t.length >= 3) out.add(t);
    }
  }
  return out;
}

/** Same headword family: identical, or one a ≥4-letter prefix of the other
 *  (an inflected form of the drilled word — "classī" of "classis"). */
function sameFamily(cited: string, own: Iterable<string>): boolean {
  for (const t of own) {
    if (t === cited) return true;
    const shared = sameStem(t, cited);
    if (
      shared &&
      (t.startsWith(cited) || cited.startsWith(t)) &&
      Math.min(t.length, cited.length) >= 4
    ) {
      return true;
    }
  }
  return false;
}

/** Whether an aside may serve on THIS exercise: every Latin word it cites is
 *  on screen (prompt/options/pairs) or is the item's own headword. Exported
 *  for the relevance gate's own tests (the same internal-export pattern as
 *  latinMottoText / latin2SectionGrammarTopics). */
export function asideOnScreen(text: string, ex: GeneratedExercise): boolean {
  const cited = citedLatinWords(text);
  if (cited.length === 0) return true;
  const visible = visibleTokens(ex);
  const own = ownHeadTokens(ex);
  for (const c of cited) {
    if (visible.has(c)) continue;
    if (sameFamily(c, own)) continue;
    return false;
  }
  return true;
}

// ── EXTENSION 2: the correction apparatus (rejections teach — owner 12-13) ─
// A rejected verdict must DETECT the specific mistake and hand over
// everything needed to fix it: the captured dictionary entries for the words
// involved and the relevant paradigm tables. All of it is captured data —
// the entries come from the same captured vocabularies the acceptance gloss
// map reads (never invented at runtime); the paradigm tables decline the
// engine's own modeled classes (the drill engine's QA-P4-2 discipline: only
// the classes the tables actually model — 1st-declension nouns and 1st-
// conjugation verbs — with the endings cited from the captured grammar-index
// topics). When the captures carry nothing for the words involved, the
// apparatus is empty — the reason still states the specific mistake.

export interface CorrectionEntry {
  display: string;
  glosses: string[];
  /** First comma part of the display, parentheticals stripped — the
   *  headword alias ("auctōritās, auctōritātis" → "auctōritās"). */
  head: string;
  /** The captured VocabularyItem.type — the paradigm-class gate. */
  type?: string;
}

interface CorrectionIndex {
  /** Latin lookup: the full-entry key AND the bare headword alias. */
  latin: Map<string, CorrectionEntry>;
  /** English reverse lookup: one captured gloss WORD → the entries whose
   *  captured glosses carry it ("war" → bellum; "way" → via). */
  english: Map<string, CorrectionEntry[]>;
}

let CORRECTION_INDEX: CorrectionIndex | null = null;

function correctionIndex(): CorrectionIndex {
  if (CORRECTION_INDEX) return CORRECTION_INDEX;
  const latin = new Map<string, CorrectionEntry>();
  const english = new Map<string, CorrectionEntry[]>();
  const addEnglish = (e: CorrectionEntry, gloss: string) => {
    for (const variant of glossVariants(gloss.replace(/[{}]/g, ""))) {
      for (const key of variantKeys(variant)) {
        for (const t of key.split(" ")) {
          if (t.length < 3) continue;
          const list = english.get(t) ?? [];
          if (!list.includes(e)) list.push(e);
          english.set(t, list);
        }
      }
    }
  };
  for (const v of capturedVocabStream()) {
    const latinStr = typeof v.latin === "string" ? v.latin.trim() : "";
    const englishStr = typeof v.english === "string" ? v.english.trim() : "";
    if (!latinStr || !englishStr) continue;
    const head = latinStr.replace(/\([^()]*\)/g, " ").split(",")[0].trim();
    let e = latin.get(normKey(latinStr));
    if (!e) {
      e = { display: latinStr, glosses: [], head, type: v.type };
      for (const key of new Set([normKey(latinStr), normKey(head)])) {
        if (key && !latin.has(key)) latin.set(key, e);
      }
    }
    if (!e.glosses.includes(englishStr)) {
      e.glosses.push(englishStr);
      addEnglish(e, englishStr);
    }
  }
  CORRECTION_INDEX = { latin, english };
  return CORRECTION_INDEX;
}

/** Two tokens share a stem when their common prefix runs ≥ 3 letters
 *  (normalized) — "puellae"/"puellam", "mariae"/"maria", "vītam"/"vīta".
 *  The given word is then the wrong SHAPE (or simply not the needed form) at
 *  that position — detected without a morphology engine; the note only ever
 *  claims the given word is not the needed form, never that it is the same
 *  lemma. Short function words (est/et, at/atque) never share 3 letters. */
function sameStem(a: string, b: string): boolean {
  const x = normKey(a);
  const y = normKey(b);
  if (x.length < 3 || y.length < 3) return false;
  let shared = 0;
  while (shared < x.length && shared < y.length && x[shared] === y[shared]) {
    shared++;
  }
  return shared >= 3;
}

/** The drill engine's own modeled classes (drill.ts's QA-P4-2 strip tables) —
 *  endings copied from there so the two engines decline identically. */
const FIRST_DECL_ENDINGS: { end: string; len: number }[] = [
  { end: "ārum", len: 4 },
  { end: "īs", len: 2 },
  { end: "ae", len: 2 },
  { end: "am", len: 2 },
  { end: "ās", len: 2 },
  { end: "ā", len: 1 },
  { end: "a", len: 1 },
];
const FIRST_CONJ_ENDINGS: { end: string; len: number }[] = [
  { end: "āmus", len: 4 },
  { end: "ātis", len: 4 },
  { end: "ant", len: 3 },
  { end: "ās", len: 2 },
  { end: "at", len: 2 },
  { end: "ō", len: 1 },
];

function stripModeledEnding(
  word: string,
  endings: { end: string; len: number }[],
): string | null {
  for (const { end, len } of endings) {
    if (word.endsWith(end)) {
      const stem = word.slice(0, -len);
      return stem.length > 0 ? stem : null;
    }
  }
  return null; // no modeled ending — never fabricate a stem
}

function isVerbType(t: string | undefined): boolean {
  if (!t) return false;
  if (t === "verb") return true;
  return /^\d(st|nd|rd|th)\s+(sg|pl)\.?$/i.test(t);
}

/** The paradigm table an entry's captured class models — 1st declension and
 *  1st conjugation only (the drill engine's own gates: the captured type must
 *  name the class AND the headword must carry a modeled ending). Every other
 *  class returns null — the tables never fabricate forms. */
function paradigmTableFor(e: CorrectionEntry): ParadigmTable | null {
  if (/^1st decl\./.test(e.type ?? "")) {
    const stem = stripModeledEnding(e.head, FIRST_DECL_ENDINGS);
    if (stem !== null) {
      const topic = GRAMMAR_INDEX.find((t) => t.id === "first-declension");
      return {
        title: `${e.head} — first declension`,
        headers: ["Case", "Singular", "Plural"],
        rows: [
          ["Nominative", stem + "a", stem + "ae"],
          ["Genitive", stem + "ae", stem + "ārum"],
          ["Dative", stem + "ae", stem + "īs"],
          ["Accusative", stem + "am", stem + "ās"],
          ["Ablative", stem + "ā", stem + "īs"],
        ],
        source: topic
          ? `Endings: the captured ${topic.topic} topic (Henle Grammar §§${topic.henleGrammarRef}).`
          : "Endings: the captured first-declension topic.",
      };
    }
  }
  if (isVerbType(e.type)) {
    const stem = stripModeledEnding(e.head, FIRST_CONJ_ENDINGS);
    if (stem !== null) {
      const topic = GRAMMAR_INDEX.find(
        (t) => t.id === "first-and-second-conjugations",
      );
      return {
        title: `${e.head} — first conjugation, present`,
        headers: ["Person", "Singular", "Plural"],
        rows: [
          ["1st", stem + "ō", stem + "āmus"],
          ["2nd", stem + "ās", stem + "ātis"],
          ["3rd", stem + "at", stem + "ant"],
        ],
        source: topic
          ? `Endings: the captured ${topic.topic} topic (Henle Grammar §§${topic.henleGrammarRef}).`
          : "Endings: the captured first-conjugation topic.",
      };
    }
  }
  return null;
}

/** The exercise's stamped lemma strings (vocabLatin + lemmas) — the words the
 *  card itself teaches, in the generators' own cast-through-the-surface form. */
function stampedLemmas(ex: GeneratedExercise): string[] {
  const out: string[] = [];
  const vl = (ex as { vocabLatin?: unknown }).vocabLatin;
  if (typeof vl === "string" && vl.trim()) out.push(vl);
  const lemmas = (ex as { lemmas?: unknown }).lemmas;
  if (Array.isArray(lemmas)) {
    for (const l of lemmas) {
      if (typeof l === "string" && l.trim()) out.push(l);
    }
  }
  return out;
}

/** The meaning/item the card asks for — the stamped captured gloss when
 *  present, else the canonical answer itself. */
function askedForOf(ex: GeneratedExercise, canonical: string): string {
  const g = (ex as { sourceGloss?: unknown }).sourceGloss;
  return typeof g === "string" && g.trim() ? g.trim() : canonical;
}

/** One array's tokens MINUS one-for-one matches of the other — the
 *  unshared remainder, in order (the copula-pair pre-check's diff). */
function multisetMinus(a: string[], b: string[]): string[] {
  const rest = [...b];
  const out: string[] = [];
  for (const t of a) {
    const i = rest.indexOf(t);
    if (i >= 0) rest.splice(i, 1);
    else out.push(t);
  }
  return out;
}

// ── Number agreement, stated plainly (owner bug 2026-12-30) ───────────────
// "rēs erat" → the owner typed "Things were". The rejection was right, but
// the per-word form notes left the owner deducing WHY themselves ("i had to
// deduce myself why res was thing here i from number agreement"). When the
// whole difference is NUMBER — a be/verb form pair (was/were, is/are …) plus
// same-stem words where one side carries the plural -s — the reason says the
// agreement plainly: the Latin verb fixes the sentence's number, and every
// English word agrees with it.

/** English singular|plural form pairs the number note reads. */
const ENGLISH_NUMBER_FORMS = new Set([
  "was|were", "is|are", "am|are", "has|have", "does|do",
]);

function isEnglishBeFormPair(a: string, b: string): boolean {
  return (
    ENGLISH_NUMBER_FORMS.has(`${a}|${b}`) || ENGLISH_NUMBER_FORMS.has(`${b}|${a}`)
  );
}

/** The number direction of one differing position — "canon-sg" when the
 *  canonical carries the SINGULAR form (the answer went plural), "canon-pl"
 *  the mirror. The suffix rule reads noun plurals (thing/things); it only
 *  ever decides inside the merged note, which never fires without a
 *  be-form pair beside it. */
function englishNumberPairDirection(
  ct: string,
  gt: string,
): "canon-sg" | "canon-pl" | null {
  if (isEnglishBeFormPair(ct, gt)) {
    return ENGLISH_NUMBER_FORMS.has(`${ct}|${gt}`) ? "canon-sg" : "canon-pl";
  }
  if (gt === ct + "s" || gt === ct + "es") return "canon-sg";
  if (ct === gt + "s" || ct === gt + "es") return "canon-pl";
  return null;
}

/** The captured entry (display form) behind an English gloss word among the
 *  exercise's own stamped lemmas — the "rēs" / "erat" names the number note
 *  cites. Null when no stamped entry carries the word (never invented). */
function latinEntryForEnglishWord(
  ex: GeneratedExercise,
  word: string,
): string | null {
  const map = capturedGlossMap();
  for (const l of stampedLemmas(ex)) {
    if (typeof l !== "string") continue;
    const e = map.get(normKey(l));
    if (e && entryWordSet(e.glosses).has(word)) return e.display;
  }
  return null;
}

/** The plain number-agreement reason, or null (the per-position analysis
 *  runs): every differing position must be a number pair with ONE direction,
 *  exactly one be/verb pair and at most one more pair beside it. */
function numberAgreementNote(
  ex: GeneratedExercise,
  canonical: string,
  ct: string[],
  gt: string[],
): string | null {
  const diffs: number[] = [];
  for (let i = 0; i < ct.length; i++) if (ct[i] !== gt[i]) diffs.push(i);
  if (diffs.length < 2) return null;
  let dir: "canon-sg" | "canon-pl" | null = null;
  let beIdx = -1;
  let nounIdx = -1;
  for (const i of diffs) {
    const d = englishNumberPairDirection(ct[i], gt[i]);
    if (!d) return null;
    if (dir && dir !== d) return null; // mixed directions — not one agreement
    dir = d;
    if (isEnglishBeFormPair(ct[i], gt[i])) {
      if (beIdx >= 0) return null; // more than one verb pair
      beIdx = i;
    } else if (nounIdx < 0) {
      nounIdx = i;
    } else {
      return null; // more than one other pair — keep the per-word notes
    }
  }
  if (beIdx < 0) return null;
  const latinVerb = latinEntryForEnglishWord(ex, ct[beIdx]) ?? "the Latin verb";
  const nounDisplay = nounIdx >= 0 ? latinEntryForEnglishWord(ex, ct[nounIdx]) : null;
  const nounClause =
    nounDisplay && nounIdx >= 0
      ? dir === "canon-sg"
        ? `, so ${nounDisplay} is one ${ct[nounIdx]}`
        : `, so ${nounDisplay} is many ${ct[nounIdx]}`
      : "";
  const givenDiff = diffs.map((i) => gt[i]).join(" ");
  if (dir === "canon-sg") {
    return `"${givenDiff}" is plural, but the Latin sentence is singular — the verb ${latinVerb} is the singular "${ct[beIdx]}"${nounClause}. The English must agree: "${canonical}", not "${givenDiff}".`;
  }
  return `"${givenDiff}" is singular, but the Latin sentence is plural — the verb ${latinVerb} is the plural "${ct[beIdx]}"${nounClause}. The English must agree: "${canonical}", not "${givenDiff}".`;
}

/** The stated reason + full correction apparatus for one rejection — the
 *  EXTENSION-2 articulation pass. Deterministic and captured-only; null when
 *  NO captured-reason path can articulate the difference (the verdict then
 *  may not call the answer wrong — EXTENSION 1). Detectors, in order:
 *    1. Latin answers carrying only English articles (the matcher's own
 *       article contract, answers.ts owner-bug 2026-12-07).
 *    2. Word-count differences — an order-preserving alignment that names
 *       the dropped/added words and the same-stem wrong shapes it crosses.
 *       Zero overlap reads as noise, not a detected mistake: the answer is
 *       articulated only when it is ONE captured word (its own entry names
 *       the wrong word), else unexplained.
 *    3. Equal counts, same word set — the word order is not the answer's
 *       (order carries the meaning; copular Latin already accepted above).
 *    4. Equal counts, different words: two differing finite forms of sum are
 *       the wrong person/number of the right verb; the same stem's wrong
 *       form; a crosswise swap of two stamped lemmas' meanings (English
 *       order); a word that IS a captured meaning of another entry (English)
 *       or an exact captured headword (Latin) — the wrong word, named with
 *       its own entry. Anything else is unexplained. */
/** Order-preserving alignment (exact-token LCS) — the honest diff for the
 *  drop/add analysis (bug-9, 2026-12-20). The old greedy one-pass advanced a
 *  single cursor, so ONE mismatch pushed every later canonical word into
 *  `dropped` — a reason claiming drops that are standing in the answer.
 *  LCS matches words that exist later; only the truly absent survive. */
function lcsAlign(ct: string[], gt: string[]): boolean[][] {
  const n = ct.length, m = gt.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = ct[i] === gt[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const pairs: boolean[][] = Array.from({ length: n }, () => new Array(m).fill(false));
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (ct[i] === gt[j]) { pairs[i][j] = true; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

function rejectionAnalysis(
  given: string,
  canonical: string,
  ex: GeneratedExercise,
): { reason: string; correction: CorrectionApparatus } | null {
  const english = isEnglishAnswer(ex);
  const keyOf = english ? englishKey : answerKey;
  const gt = keyOf(given).split(" ").filter((t) => t.length > 0);
  const ct = keyOf(canonical).split(" ").filter((t) => t.length > 0);
  if (gt.length === 0 || ct.length === 0) return null;

  const idx = correctionIndex();
  const stamped = stampedLemmas(ex).map((l) => normKey(l));
  const stampedOwns = (e: CorrectionEntry) =>
    stamped.includes(normKey(e.display)) || stamped.includes(normKey(e.head));
  const entries: CorrectionEntry[] = [];
  const addEntry = (e: CorrectionEntry | undefined) => {
    if (e && !entries.includes(e) && entries.length < 4) entries.push(e);
  };
  const entriesForStamps = () => {
    for (const l of stampedLemmas(ex)) {
      addEntry(idx.latin.get(normKey(l)));
    }
  };
  const notes: string[] = [];

  // 1. Latin answers carrying only English articles.
  if (
    !english &&
    englishKey(given) === answerKey(canonical) &&
    answerKey(given) !== answerKey(canonical)
  ) {
    notes.push(
      "Latin answers never carry the English articles (the / a / an) — answer with the Latin forms alone.",
    );
    entriesForStamps();
  }

  // 2. Word-count differences — the HONEST order-preserving diff (bug-9,
  // 2026-12-20): LCS alignment first, so a word is called dropped only when it
  // truly is not in the answer anywhere; a same-stem pairing is a wrong FORM
  // note, never a drop; and a dropped↔added pairing both owned by one stamped
  // lemma's captured meanings is a gloss swap — the difference is explained,
  // so NO note (the word-level acceptance pass above already accepted it).
  if (notes.length === 0 && gt.length !== ct.length) {
    const pairs = lcsAlign(ct, gt);
    const dropped: string[] = ct.filter((_, ci) => !pairs[ci].some(Boolean));
    const added: string[] = gt.filter(
      (_, gj) => !pairs.some((row) => row[gj]),
    );
    if (dropped.length === ct.length && added.length === gt.length) {
      // ZERO overlap (bug-9 guard, behavior restored): the bare diff
      // ("drops x; adds y") restates the difference instead of detecting a
      // mistake. Articulate only when the answer is ONE captured word (its
      // own entry names the wrong word); otherwise unexplained.
      notes.length = 0;
      if (gt.length === 1) {
        const t0 = gt[0];
        if (english) {
          const hits = (idx.english.get(t0) ?? []).filter((e) => !stampedOwns(e));
          if (hits.length > 0) {
            const e = hits[0];
            notes.push(
              `"${t0}" is a captured meaning of "${e.display}" (${e.glosses.join("; ")}) — this item asks for "${askedForOf(ex, canonical)}".`,
            );
            entriesForStamps();
            addEntry(e);
          }
        } else {
          const hit = idx.latin.get(normKey(t0));
          if (hit && !stampedOwns(hit)) {
            notes.push(
              `"${t0}" is the captured entry "${hit.display}" (${hit.glosses.join("; ")}) — this item asks for "${askedForOf(ex, canonical)}".`,
            );
            entriesForStamps();
            addEntry(hit);
          }
        }
      }
    } else {
      const quoteList = (words: string[]) =>
      words.slice(0, 4).map((w) => `"${w}"`).join(", ") +
      (words.length > 4 ? " …" : "");
    // Byte-identical leftovers first (owner bug 2026-12-30): the LCS greedy
    // cursor can leave a word the answer CARRIES in `dropped` while the same
    // word lands in `added` (its other occurrence matched instead) — pairing
    // those silently kills the self-contradictory ""x" is not the form the
    // answer needs here — "x" is" note. Same-stem pairs after that: the word
    // is present, only its FORM is wrong.
    const residualD: string[] = [];
    const residualA: string[] = [];
    const consumedA = new Set<number>();
    for (const d of dropped) {
      let ai = added.findIndex((a, k) => !consumedA.has(k) && a === d);
      if (ai < 0) {
        ai = added.findIndex((a, k) => !consumedA.has(k) && sameStem(d, a));
        if (ai >= 0) {
          notes.push(`"${added[ai]}" is not the form the answer needs here — "${d}" is.`);
          addEntry(idx.latin.get(normKey(d)) ?? idx.latin.get(normKey(added[ai])));
        }
      }
      if (ai >= 0) {
        consumedA.add(ai);
      } else {
        residualD.push(d);
      }
    }
    added.forEach((a, k) => { if (!consumedA.has(k)) residualA.push(a); });
    if (residualD.length > 0) {
      notes.push(
        `The answer drops ${quoteList(residualD)} — every word of the sentence must be there.`,
      );
    }
    if (residualA.length > 0) {
      notes.push(
        `The answer adds ${quoteList(residualA)} — the sentence does not carry it.`,
      );
    }
      if (notes.length > 0) entriesForStamps();
    }
  }

  // 3. Equal counts, same word set — the order is not the answer's.
  if (notes.length === 0 && gt.length === ct.length) {
    const sortedG = [...gt].sort();
    const sortedC = [...ct].sort();
    const sameSet = sortedG.every((t, i) => t === sortedC[i]);
    if (sameSet) {
      notes.push(
        "Every word is the answer's own word, but the word order is not the answer's — order carries the meaning here.",
      );
      entriesForStamps();
    }
  }

  // 4. Position-by-position word analysis.
  if (notes.length === 0 && gt.length === ct.length) {
    const stampedHit = stampedOwns;
    const swaps: string[] = [];
    let unexplained = 0;
    // Two differing finite forms of sum (the matcher's own captured
    // copula-form set, answers.ts) — the wrong person/number of the right
    // verb, wherever the words sit in the sentence.
    const gLeft = multisetMinus(gt, ct);
    const cLeft = multisetMinus(ct, gt);
    if (
      gLeft.length > 0 &&
      cLeft.length > 0 &&
      gLeft.every((t) => COPULA_FORMS.has(t)) &&
      cLeft.every((t) => COPULA_FORMS.has(t))
    ) {
      notes.push(
        `"${gLeft.join('", "')}" is a form of the verb sum, but not the form this sentence needs — "${cLeft.join('", "')}" is.`,
      );
    } else {
      // OWNER BUG 2026-12-30: the number-agreement pattern is stated PLAINLY
      // (the verb fixes the sentence's number; every English word agrees) in
      // place of the per-word form notes, which made the owner deduce the
      // agreement themselves.
      const numberNote = english
        ? numberAgreementNote(ex, canonical, ct, gt)
        : null;
      if (numberNote) {
        notes.push(numberNote);
        entriesForStamps();
      }
      for (let i = 0; !numberNote && i < ct.length; i++) {
        if (ct[i] === gt[i]) continue;
        // English be/verb form pairs (was/were, is/are …): the number is the
        // mistake, and the note says so.
        const numDir = english ? englishNumberPairDirection(ct[i], gt[i]) : null;
        if (numDir && isEnglishBeFormPair(ct[i], gt[i])) {
          notes.push(
            numDir === "canon-sg"
              ? `"${gt[i]}" is the plural form — the Latin sentence is singular, so the English verb is "${ct[i]}".`
              : `"${gt[i]}" is the singular form — the Latin sentence is plural, so the English verb is "${ct[i]}".`,
          );
          continue;
        }
        if (COPULA_FORMS.has(ct[i]) && COPULA_FORMS.has(gt[i])) {
          notes.push(
            `"${gt[i]}" is a form of the verb sum, but not the form this sentence needs — "${ct[i]}" is.`,
          );
          continue;
        }
        if (sameStem(ct[i], gt[i])) {
          notes.push(
            `"${gt[i]}" is not the form the answer needs here — "${ct[i]}" is.`,
          );
          addEntry(
            idx.latin.get(normKey(ct[i])) ?? idx.latin.get(normKey(gt[i])),
          );
          entriesForStamps();
          continue;
        }
        if (english) {
          const givenHits = (idx.english.get(gt[i]) ?? []).filter(stampedHit);
          const canonHits = (idx.english.get(ct[i]) ?? []).filter(stampedHit);
          if (givenHits.length > 0 && canonHits.length > 0) {
            // Both words are meanings of the card's OWN lemmas, sitting at
            // each other's position — a crosswise gloss swap in English,
            // where order carries the subject.
            swaps.push(`"${gt[i]}" for "${ct[i]}"`);
            continue;
          }
          const otherHits = (idx.english.get(gt[i]) ?? []).filter(
            (e) => !stampedOwns(e),
          );
          if (otherHits.length > 0) {
            const e = otherHits[0];
            notes.push(
              `"${gt[i]}" is a captured meaning of "${e.display}" (${e.glosses.join("; ")}) — this item asks for "${askedForOf(ex, canonical)}".`,
            );
            entriesForStamps();
            addEntry(e);
            continue;
          }
        } else {
          // Latin answers: an EXACT captured headword typed where the answer
          // needs another word ("pes" for īnsula) — the wrong word, named
          // with its own entry. Inflected forms carry no alias and fall to
          // the unexplained count.
          const latinHits = idx.latin.get(normKey(gt[i]));
          if (latinHits && !stampedOwns(latinHits)) {
            notes.push(
              `"${gt[i]}" is the captured entry "${latinHits.display}" (${latinHits.glosses.join("; ")}) — this item asks for "${askedForOf(ex, canonical)}".`,
            );
            entriesForStamps();
            addEntry(latinHits);
            continue;
          }
        }
        unexplained++;
      }
    }
    if (notes.length === 0 && swaps.length > 0 && unexplained === 0) {
      // Every differing position is a crosswise swap of the card's own
      // lemma meanings — the words are right, the order is not.
      notes.push(
        `The swapped words (${swaps.join(", ")}) are the card's own meanings, but each sits at the other's position — English word order is fixed.`,
      );
      entriesForStamps();
    }
    // Partial articulation: the position notes above already stated the
    // specific mistakes; the remaining (unexplained) positions ride along
    // under those stated reasons. All-unexplained → notes stays empty.
  }

  if (notes.length === 0) return null;

  const tables: ParadigmTable[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    const t = paradigmTableFor(e);
    if (t && !seen.has(t.title)) {
      tables.push(t);
      seen.add(t.title);
    }
  }
  return {
    reason: notes.join(" "),
    correction: {
      entries: entries.map((e) => ({
        latin: e.display,
        english: e.glosses.join("; "),
      })),
      tables,
    },
  };
}

// ── The tier matcher ───────────────────────────────────────────────────────

interface TierOutcome {
  tier: AnswerTier;
  /** Why this tier — captured-derived note (macron, entry alternate). */
  note: string | null;
  /** EXTENSION 1/2: on rejected, the articulation pass — null when the
   *  difference could NOT be explained (the verdict then may not call the
   *  answer wrong: entirely right + trivia). */
  rejection?: { reason: string; correction: CorrectionApparatus };
}

/** Grade one typed/chosen answer against the canonical one. Acceptance comes
 *  ONLY from captured data: the exercise's acceptableAnswers, the captured
 *  entry's alternate glosses, and the existing macron tolerance. */
function matchAnswer(
  given: string,
  canonical: string,
  ex: GeneratedExercise,
  lessonTeachesMacrons: boolean,
): TierOutcome {
  const ki = isEnglishAnswer(ex) ? englishKey(given) : answerKey(given);
  const kc = isEnglishAnswer(ex) ? englishKey(canonical) : answerKey(canonical);

  if (ki === kc && ki.length > 0) {
    // Same key — but a macron-bearing canonical typed macron-less is only
    // technically correct: pass it, show the macron. The note AFFIRMS the
    // answer (owner bug 2026-12-07: "no one wants to be marked imperfect for
    // not caring to write a macron") — the most-correct form below shows the
    // macron'd spelling without any mark-down reading. OWNER BUG 2026-12-20
    // (bug-10): the note now fires only where it INFORMS — a load-bearing
    // macron (a captured minimal pair) or a macron-teaching lesson — so a
    // wholly unmarked answer gets a quiet pass, the macron'd spelling still
    // shown as the most-correct form. Likewise an English answer that matches
    // only after article/infinitive stripping ("love" for the canonical
    // "to love") is technically correct, not canonical.
    if (hasDiacritics(canonical) && !hasDiacritics(given)) {
      if (macronNoteInformative(canonical, lessonTeachesMacrons)) {
        return {
          tier: "accepted",
          note: `Also correct — written without the macron: ${canonical}.`,
        };
      }
      return { tier: "accepted", note: null };
    }
    if (isEnglishAnswer(ex) && answerKey(given) !== answerKey(canonical)) {
      return {
        tier: "accepted",
        note: `Also correct — the entry's gloss reads ${canonical}.`,
      };
    }
    return { tier: "perfect", note: null };
  }

  // Captured alternates shipped on the exercise (macron variants, hyphen-less
  // endings, gloss alternates, article-less sentence variants).
  const acceptable = ex.acceptableAnswers ?? [];
  for (const a of acceptable) {
    const ka = isEnglishAnswer(ex) ? englishKey(a) : answerKey(a);
    if (ka === ki && ki.length > 0) return { tier: "accepted", note: null };
  }

  // Copular word order (owner bug 2026-12-07, Latin answers only): word order
  // is free in copular sentences — one finite form of sum and both noun
  // phrases nominative — so "silva est Maria" is as correct as the canonical
  // "silva Maria est". A token permutation carrying exactly one finite copula
  // passes as ACCEPTED with the most-correct form; case endings stay visible
  // to the matcher (the token multisets must be byte-identical), so
  // non-copular sentences never slip through. English answers are never
  // permuted — there, order carries the subject.
  if (!isEnglishAnswer(ex) && isCopularPermutation(given, canonical)) {
    return {
      tier: "accepted",
      note: `Also correct — Latin word order is free in copular sentences: ${canonical}.`,
    };
  }

  // Captured multi-meaning variants (owner bug 2026-11-28): the entry's
  // gloss — canonical AND the captured source gloss — tokenizes into its
  // captured meanings, and ANY ONE meaning passes as ACCEPTED. The printed
  // canonical form alone stays PERFECT (matched above, byte-exact). Never
  // demand the full string; the helpful info always shows the full meaning
  // set, with the most-correct form on the outcome itself.
  if (isEnglishAnswer(ex)) {
    const glossRaw = (ex as { sourceGloss?: unknown }).sourceGloss;
    const fullSet =
      typeof glossRaw === "string" && glossRaw.trim()
        ? glossRaw.replace(/[{}]/g, "").replace(/\s+/g, " ").trim()
        : canonical.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
    const variants = [
      ...glossVariants(canonical.replace(/[{}]/g, "").replace(/\s+/g, " ").trim()),
      ...glossVariants(fullSet),
    ].filter((v, idx, all) => all.indexOf(v) === idx);
    for (const v of variants) {
      if (variantKeys(v).includes(ki) && ki.length > 0) {
        return {
          tier: "accepted",
          note: `Also correct — "${v}" is one of the entry's meanings: ${fullSet}.`,
        };
      }
    }
    if (englishKey(fullSet) === ki && ki.length > 0) {
      return {
        tier: "accepted",
        note: `Also correct — the entry's full gloss is ${fullSet}.`,
      };
    }

    // Word-level captured-gloss pass (owner bug 2026-12-10): a typed sentence
    // that swaps ONE captured meaning per word — "way" for "road" via = way/
    // road — passes as ACCEPTED, anchored to the exercise's own stamped
    // lemmas and the captured gloss map above. Never invented.
    const wordNote = capturedSentencePass(given, canonical, ex);
    if (wordNote) {
      return { tier: "accepted", note: wordNote };
    }

    // OWNER BUG 2026-12-30 (L3 incorporated): literary post-verbal "not" —
    // "the sailor prays not" — is the canonical do-support negation ("does
    // not pray"). Pure grammar rewrite (answers.ts, both sides); the ACCEPTED
    // tier still shows the canonical as the most-correct form.
    if (
      englishKey(given) !== englishKey(canonical) &&
      englishKey(reorderEnglishNegation(given)) ===
        englishKey(reorderEnglishNegation(canonical))
    ) {
      return {
        tier: "accepted",
        note: `Also correct — literary English places "not" after the verb ("prays not" = "does not pray"); the plain form: ${canonical}.`,
      };
    }

    // OWNER BUG 2026-12-30 (L179 quizzed): "the battle line sees" is the
    // canonical "the line of battle sees" — English builds the compound and
    // the of-periphrasis alike, out of the entry's own captured words.
    const compoundNote = capturedCompoundPass(given, canonical, ex);
    if (compoundNote) {
      return { tier: "accepted", note: compoundNote };
    }
  }

  // EXTENSION 1 (12-13) at the matcher's floor: every captured-reason path
  // above has failed to explain the difference. The articulation pass decides
  // the verdict's fate — a stated, captured reason (EXTENSION 2: the full
  // correction apparatus) or, when nothing captured can articulate the
  // difference, the answer may not be called wrong at all.
  const articulated = rejectionAnalysis(given, canonical, ex);
  if (!articulated) {
    // BUG 2026-12-23 ("shrug" accepted, owner-bugs-2026-12-23.md root cause
    // 2): when nothing captured can articulate the difference AND the answer
    // shares NO token with the canonical, it is not a near-miss — it is
    // disjoint noise. On a Latin answer that reads as junk, not as a wrong
    // word: it lands REJECTED with a generic reason naming the missing
    // words. Only a single-token answer against a single-token canonical
    // stays the 12-13 entirely-right verdict (the "ground" for "land"
    // synonym near-miss on English meaning items — those are untouched).
    if (!isEnglishAnswer(ex)) {
      const gk = answerKey(given).split(" ").filter((t) => t.length > 0);
      const ck = answerKey(canonical).split(" ").filter((t) => t.length > 0);
      const disjoint =
        gk.length > 0 &&
        ck.length > 0 &&
        (gk.length > 1 || ck.length > 1) &&
        !lcsAlign(ck, gk).some((row) => row.some(Boolean));
      if (disjoint) {
        const words = canonical.trim().split(/\s+/);
        const missing =
          words.slice(0, 6).map((w) => `"${w}"`).join(", ") +
          (words.length > 6 ? " …" : "");
        return {
          tier: "rejected",
          note: null,
          rejection: {
            reason: `"${given.trim()}" shares no word with the answer this item asks for — the missing words are ${missing}.`,
            correction: { entries: [], tables: [] },
          },
        };
      }
    }
    // OWNER BUG 2026-12-20 (bug-11): the entirely-right verdict must echo the
    // STUDENT's own form as correct (the screen does that) and carry the
    // canonical glossed string only as a second note — displaying the
    // canonical alone made a right answer read as wrong.
    return {
      tier: "perfect",
      note: isEnglishAnswer(ex)
        ? `Also correct — the entry's gloss reads ${canonical}.`
        : null,
    };
  }
  return {
    tier: "rejected",
    note: null,
    rejection: { reason: articulated.reason, correction: articulated.correction },
  };
}

// ── The checker the seam wires in ──────────────────────────────────────────

/**
 * Build the graded checker one loop screen passes down to the shared
 * answer-checker components. Pure and closed over captured data: same
 * (exercise, given, date) → same verdict, byte for byte.
 */
export function buildGradeChecker(ctx: GradeContext = {}): GradeChecker {
  const date = ctx.date ?? utcDateStr();
  // OWNER BUG 2026-12-20 (bug-10): does the host lesson itself teach vowel
  // length / accent? Then the macron note is on-topic there regardless of
  // any captured minimal pair.
  const lessonTeachesMacrons = topicsForLesson(ctx.lesson).some((t) =>
    MACRON_TOPIC_IDS.has(t.id),
  );
  return ({ exercise, given, kind }): GradedAnswer => {
    const canonical = canonicalOf(exercise);

    // Matching: the two-pass surface — all pairs matched (perfect) or the
    // answers revealed (rejected; the grid itself shows every correct pair —
    // the stated reason for the reveal).
    if (kind === "match-complete" || kind === "match-gaveup") {
      const perfect = kind === "match-complete";
      return {
        tier: perfect ? "perfect" : "rejected",
        correct: perfect,
        mostCorrect: perfect ? canonical ?? "" : "",
        helpfulInfo: perfect
          ? null
          : "Every correct match is now revealed above — read the set once, then try it fresh.",
        trivia: perfect
          ? pickTrivia(exercise, ctx, date)
          : null,
        given,
        reason: perfect ? null : "The answers were revealed — every correct match is shown above.",
        correction: null,
        glossNote: null,
      };
    }

    if (given === null || given.trim().length === 0 || !canonical) {
      // Nothing to grade (defensive — the components never call this way).
      // The stated reason: nothing was answered.
      return {
        tier: "rejected",
        correct: false,
        mostCorrect: canonical ?? "",
        helpfulInfo: exercise.explanation ?? entryLine(exercise),
        trivia: null,
        given,
        reason: "No answer was given — the item's answer stands below.",
        correction: null,
        glossNote: null,
      };
    }

    const outcome = matchAnswer(given, canonical, exercise, lessonTeachesMacrons);

    if (outcome.tier === "perfect") {
      // Canonical-exact — or EXTENSION 1's entirely-right verdict: the
      // difference could not be articulated, so the answer may not be called
      // wrong. Both earn trivia (the Aside), never remediation; the
      // entirely-right English verdict additionally carries the canonical
      // gloss as a SECOND note (bug-11), the student's own form being the
      // headline echo.
      return {
        tier: "perfect",
        correct: true,
        mostCorrect: canonical,
        helpfulInfo: null, // never remediation — trivia only
        trivia: pickTrivia(exercise, ctx, date),
        given,
        reason: null,
        correction: null,
        glossNote: outcome.note ?? null,
      };
    }

    if (outcome.tier === "accepted") {
      return {
        tier: "accepted",
        correct: true,
        mostCorrect: canonical,
        helpfulInfo:
          outcome.note ?? exercise.explanation ?? entryLine(exercise),
        trivia: null,
        given,
        reason: null,
        correction: null,
        glossNote: null,
      };
    }

    return {
      tier: "rejected",
      correct: false,
      mostCorrect: canonical,
      helpfulInfo: exercise.explanation ?? entryLine(exercise),
      trivia: null,
      given,
      reason: outcome.rejection?.reason ?? null,
      correction: outcome.rejection?.correction ?? null,
      glossNote: null,
    };
  };
}

/** The exercise's canonical/most-correct answer, per surface. */
function canonicalOf(ex: GeneratedExercise): string | null {
  if (ex.type === "multiple-choice" && ex.options && ex.correctIndex != null) {
    return ex.options[ex.correctIndex] ?? null;
  }
  if (ex.type === "fill-in-blank") return ex.answer ?? null;
  if (ex.type === "matching" && ex.pairs?.length) {
    return ex.pairs.map((p) => `${p.left} — ${p.right}`).join("; ");
  }
  return null;
}

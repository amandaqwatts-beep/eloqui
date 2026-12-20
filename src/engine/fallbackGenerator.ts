/**
 * fallbackGenerator.ts — Engine department: client-side fallback exercise
 * generator for AI Practice Mode.
 *
 * Generates novel Latin exercises purely from lesson data (vocabulary,
 * reference tables/declension charts, grammar concept) — zero AI, zero
 * network, deterministic and instant. Used by the AI Practice screen as the
 * free-tier fallback when AI is disabled or API credits run out.
 *
 * Pure TypeScript — no React, no JSX, no side effects. Content-driven, so it
 * works for any Lesson[] (Latin today, Hebrew/Greek later) as long as the
 * lesson carries vocabulary and/or a reference table.
 */

import latinLessons, {
  type Lesson,
  type VocabularyItem,
} from "~/data/latinLessons";
import englishFallbackBank, {
  type BankFillItem,
  type BankMcItem,
  ROOT_MEANING_ACCEPTABLE_ANSWERS,
} from "~/data/englishFallbackBank";
import { shuffle } from "~/engine/drill";
import { displayGloss } from "~/engine/glossText";
import {
  generateCompoundExercises,
  generateTranslationExercises,
  type CompoundFrame,
  type TranslationDirection,
} from "~/engine/translationGen";
import type { LearnedUniverse } from "~/engine/learnedUniverse";
import { hashString, mulberry32 } from "~/engine/seededRandom";

/** Exercise kinds the fallback generator can produce. */
export type FallbackExerciseType = "multiple-choice" | "fill-in-blank" | "matching";

/**
 * A generated practice exercise. Exactly one field group is populated,
 * matching `type`:
 * - "multiple-choice": options + correctIndex
 * - "fill-in-blank":   answer + acceptableAnswers
 * - "matching":        pairs
 * `explanation` is optional and may appear on any type.
 */
export interface GeneratedExercise {
  type: FallbackExerciseType;
  prompt: string;
  /** MC: the answer options in display order. */
  options?: string[];
  /** MC: 0-based index of the correct option. */
  correctIndex?: number;
  /** Fill: canonical answer. */
  answer?: string;
  /** Fill: alternate spellings (e.g. macron-stripped variants) that also count. */
  acceptableAnswers?: string[];
  /** Matching: left = Latin, right = English (right column may be scrambled by the UI). */
  pairs?: { left: string; right: string }[];
  /** Optional teaching hint shown after answering. */
  explanation?: string;
  /** ── Graded-answer feedback stamps (owner ruling 2026-11-22) ──────────
   *  The drilled item's captured headword and the entry's RAW captured gloss
   *  ("power / authority"), set by the generators when the exercise is built
   *  from a captured vocab entry. Pure provenance for the graded-answer
   *  matcher (engine/answerGrades): captured acceptance alternates + item-keyed
   *  trivia. Never a prompt or answer — the doctrine's SPECS rule is untouched
   *  (these fields carry the entry, not the book's exercise text). Absent on
   *  exercises not built from a captured entry (declension/conjugation cells,
   *  concept fallback). */
  vocabLatin?: string;
  sourceGloss?: string;
}

/** Which exercise kind(s) to generate. */
export type FallbackMode = "mc" | "fill" | "conjugation" | "mixed";

// ── Small utilities ────────────────────────────────────────────

/** Strip HTML tags from concept/teaching text. */
export function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, "");
}

/** Pick a random element (uniform). */
function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Remove macrons/combining marks (ā → a) — same normalization students get. */
function stripMacrons(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Unique acceptable-answer variants for a fill-in-blank answer:
 * the original, the macron-stripped form, and (for ending cells like "-ās")
 * a hyphen-less form.
 */
function answerVariants(answer: string): string[] {
  const variants: string[] = [answer];
  const noMacrons = stripMacrons(answer);
  if (noMacrons !== answer && !variants.includes(noMacrons)) variants.push(noMacrons);
  if (answer.startsWith("-")) {
    const bare = answer.slice(1);
    if (!variants.includes(bare)) variants.push(bare);
    const bareNoMacrons = stripMacrons(bare);
    if (!variants.includes(bareNoMacrons)) variants.push(bareNoMacrons);
  }
  return variants;
}

/**
 * Run a generator under a seeded Math.random so the same seed reproduces the
 * same items byte-for-byte (four-phase design §2 — reproducible re-drill of a
 * weak concept). Restores the real Math.random on return; a `seed === undefined`
 * leaves behavior unchanged (Math.random as today). The generator is
 * synchronous/single-threaded, so the override is fully encapsulated.
 */
function runSeeded<T>(seed: string | undefined, fn: () => T): T {
  if (seed === undefined) return fn();
  const realRandom = Math.random;
  Math.random = mulberry32(hashString(seed));
  try {
    return fn();
  } finally {
    Math.random = realRandom;
  }
}

// ── Strategy builders (each returns null when the lesson lacks the data) ──

/**
 * Vocabulary multiple choice: "What does '{latin}' mean?" (L→E) or
 * "Which Latin word means '{english}'?" (E→L). Options are the correct item
 * plus up to 3 distractor entries drawn from the same lesson's vocabulary.
 * Returns null when the lesson has fewer than 4 vocab items (not enough for
 * a full option set).
 */
function buildVocabMultipleChoice(
  lesson: Lesson,
  language: "latin" | "english" = "latin",
): GeneratedExercise | null {
  const vocab = lesson.vocabulary ?? [];
  if (vocab.length < 4) return null;

  const target = pick(vocab);
  const latinToEnglish = Math.random() < 0.5;

  // OWNER BUGS 2026-12-20 (bug 7 family): the rendered option is the entry's
  // PRIMARY sense — dictionary parentheticals/alternates ("horseman (pl.,
  // cavalry)") never appear in a prompt surface. The raw captured gloss
  // stays on sourceGloss for the grading apparatus.
  const glossOf = (v: VocabularyItem): string => displayGloss(v.english) || v.english;
  const correct = latinToEnglish ? glossOf(target) : target.latin;
  const pool = shuffle(
    vocab
      .map((v) => (latinToEnglish ? glossOf(v) : v.latin))
      .filter((v) => v !== correct),
  );
  // Dedupe (e.g. two items sharing an English gloss), then take 3 distractors.
  const distractors = Array.from(new Set(pool)).slice(0, 3);
  if (distractors.length < 3) return null;

  const options = shuffle([correct, ...distractors]);
  // English E→L copy switches on the book: 2001–2002 are register lessons
  // ("formal word"), 2003+ are root/AWL/SAT/confused-pair words (plain
  // "Which word means"). See research spec §3.1 (A2/A3, O1).
  const englishEToL =
    lesson.id < 2003
      ? {
          prompt: `Which formal word means "${correct}"?`,
          explanation: `"${target.latin}" is the formal word for "${correct}".`,
        }
      : {
          prompt: `Which word means "${correct}"?`,
          explanation: `"${target.latin}" means "${correct}".`,
        };
  return {
    type: "multiple-choice",
    prompt: latinToEnglish
      ? `What does "${target.latin}" mean?`
      : language === "latin"
        ? `Which Latin word means "${correct}"?`
        : englishEToL.prompt,
    options,
    correctIndex: options.indexOf(correct),
    // The explanation QUOTES the gloss, so it shows the primary sense too —
    // the full captured entry rides sourceGloss (the grading apparatus).
    explanation: latinToEnglish
      ? `"${target.latin}" means "${correct}".`
      : language === "latin"
        ? `"${target.latin}" is the Latin word for "${correct}".`
        : englishEToL.explanation,
    // Graded-answer stamps: the captured entry the drill draws from.
    vocabLatin: target.latin,
    sourceGloss: target.english,
  };
}

/** A random declension/chart fill-in-blank. */
function buildFillInBlank(lesson: Lesson): GeneratedExercise | null {
  const table = lesson.referenceTable;
  if (!table) return null;

  // Locate the case / singular / plural columns by header name. Only tables
  // that look like declension charts qualify (e.g. ["Case","Singular","Plural"]).
  const caseIdx = table.headers.findIndex((h) => /case/i.test(h));
  const singIdx = table.headers.findIndex((h) => /singular/i.test(h));
  const plurIdx = table.headers.findIndex((h) => /plural/i.test(h));
  if (singIdx < 0 && plurIdx < 0 && caseIdx < 0) return null;
  if (table.rows.length === 0) return null;

  const row = pick(table.rows);
  const caseName = row[caseIdx >= 0 ? caseIdx : 0]?.trim() ?? "";
  const singular = singIdx >= 0 ? row[singIdx]?.trim() ?? "" : "";
  const plural = plurIdx >= 0 ? row[plurIdx]?.trim() ?? "" : "";

  // Prefer a full word form; fall back to the other number.
  let answer = "";
  let number = "";
  if (singular && plural) {
    if (Math.random() < 0.5) {
      answer = singular;
      number = "singular";
    } else {
      answer = plural;
      number = "plural";
    }
  } else if (singular) {
    answer = singular;
    number = "singular";
  } else if (plural) {
    answer = plural;
    number = "plural";
  } else {
    return null;
  }
  if (!caseName || !answer) return null;

  // Model noun: prefer one named in the table title ("The Declension of terra"),
  // else the lesson's first vocab word.
  const titleNoun = table.title.match(/of\s+([a-zāēīōūĀĒĪŌŪ]+)/i)?.[1];
  const noun =
    (titleNoun &&
      (lesson.vocabulary ?? []).some((v) => v.latin === titleNoun) &&
      titleNoun) ||
    lesson.vocabulary?.[0]?.latin ||
    "";

  const isEnding = answer.startsWith("-");
  const prompt = isEnding
    ? `The ${caseName} ${number} ending is: ___`
    : `The ${caseName} ${number} of "${noun}" is: ___`;

  return {
    type: "fill-in-blank",
    prompt,
    answer,
    acceptableAnswers: answerVariants(answer),
    explanation: isEnding
      ? `The ${caseName} ${number} ending is "${answer}".`
      : `"${answer}" is the ${caseName} ${number} form of "${noun}".`,
  };
}

/**
 * Matching: 4–5 Latin↔English vocab pairs. Left = Latin, right = English;
 * pair order is scrambled (the UI additionally scrambles the right column).
 * Returns null when the lesson has fewer than 4 vocab items.
 */
function buildMatching(
  lesson: Lesson,
  language: "latin" | "english" = "latin",
): GeneratedExercise | null {
  const vocab = lesson.vocabulary ?? [];
  if (vocab.length < 4) return null;

  const count = Math.min(5, vocab.length);
  // OWNER BUGS 2026-12-20 (bug 7 family): the pair's right side is the
  // entry's PRIMARY sense, and two entries whose cleaned glosses coincide
  // would render as identical (unmatchable) pairs — select on the CLEANED
  // value so the grid stays unique.
  const glossOf = (v: VocabularyItem): string => displayGloss(v.english) || v.english;
  const chosen: VocabularyItem[] = [];
  const seenRights = new Set<string>();
  for (const v of shuffle(vocab)) {
    const right = glossOf(v);
    if (seenRights.has(right)) continue;
    seenRights.add(right);
    chosen.push(v);
    if (chosen.length >= count) break;
  }
  if (chosen.length < 4) return null;
  return {
    type: "matching",
    prompt:
      language === "latin"
        ? "Match each Latin word with its meaning"
        : "Match each word with its meaning",
    pairs: shuffle(
      chosen.map((v) => ({ left: v.latin, right: glossOf(v) })),
    ),
    // Graded-answer stamps: item-key trivia rides the set's first entry.
    vocabLatin: chosen[0].latin,
    sourceGloss: chosen[0].english,
  };
}

function buildConjugation(lesson: Lesson): GeneratedExercise | null {
  const table = lesson.conjugationTable;
  if (!table || !table.rows.length) return null;
  const row = pick(table.rows);
  const singular = Math.random() < 0.5;
  const answer = singular ? row.singular : row.plural;
  const number = singular ? "singular" : "plural";
  if (Math.random() < 0.5) return { type: "fill-in-blank", prompt: `The ${row.person} person ${number} of '${table.title.split(':')[1]?.trim() ?? table.title}' is: ___`, answer, acceptableAnswers: answerVariants(answer), explanation: `${answer} is the ${row.person} person ${number}.` };
  return { type: "fill-in-blank", prompt: `${answer} is the ___ person ___`, answer: `${row.person} ${number}`, acceptableAnswers: [`${row.person} ${number}`], explanation: `${answer} is the ${row.person} person ${number}.` };
}

// ── English builders (Phase C — copy bank + data-driven register/root fills) ──

/**
 * Deduplicate a bank pool by prompt so one run can never serve the same stem
 * twice even when the bank carries several items sharing a prompt (R8).
 */
function dedupeByPrompt<T extends { prompt: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (seen.has(item.prompt)) continue;
    seen.add(item.prompt);
    out.push(item);
  }
  return out;
}

function buildBankEnglishMc(item: BankMcItem): GeneratedExercise {
  return {
    type: "multiple-choice",
    prompt: item.prompt,
    options: item.options,
    correctIndex: item.correctIndex,
    explanation: item.explanation,
  };
}

function buildBankEnglishFill(item: BankFillItem): GeneratedExercise {
  return {
    type: "fill-in-blank",
    prompt: item.prompt,
    answer: item.answer,
    acceptableAnswers: item.acceptableAnswers,
    explanation: item.explanation,
  };
}

/** Informal→formal pairs from the lesson's tables (columns named in headers). */
function englishRegisterPairs(lesson: Lesson): { informal: string; formal: string }[] {
  const pairs: { informal: string; formal: string }[] = [];
  for (const table of [lesson.referenceTable, lesson.vocabularyTable]) {
    if (!table) continue;
    const informalIdx = table.headers.findIndex((h) => /^informal$/i.test(h.trim()));
    const formalIdx = table.headers.findIndex((h) => /^formal$/i.test(h.trim()));
    if (informalIdx < 0 || formalIdx < 0) continue;
    for (const row of table.rows) {
      const informal = row[informalIdx]?.trim() ?? "";
      const formal = row[formalIdx]?.trim() ?? "";
      if (informal && formal && informal !== formal) pairs.push({ informal, formal });
    }
  }
  return pairs;
}

/** "Roots of…" table rows (root, meaning, example words) for the root fills. */
function englishRootRows(lesson: Lesson): { root: string; meaning: string; examples: string }[] {
  const table = lesson.referenceTable;
  if (!table || !/^Roots of/i.test(table.title)) return [];
  const rootIdx = table.headers.findIndex((h) => /^root$/i.test(h.trim()));
  const meaningIdx = table.headers.findIndex((h) => /^meaning$/i.test(h.trim()));
  if (rootIdx < 0 || meaningIdx < 0) return [];
  const exampleIdx = table.headers.findIndex((h) => /^example/i.test(h));
  const out: { root: string; meaning: string; examples: string }[] = [];
  for (const row of table.rows) {
    const root = row[rootIdx]?.trim() ?? "";
    const meaning = row[meaningIdx]?.trim() ?? "";
    if (!root || !meaning) continue;
    out.push({ root, meaning, examples: exampleIdx >= 0 ? (row[exampleIdx] ?? "").trim() : "" });
  }
  return out;
}

/**
 * Data-driven register fill for lessons 2001–2002 (W2): "The formal twin of
 * X is: ___" / "The informal partner of Y is: ___" from the lesson's own
 * Informal/Formal rows. Drawn without replacement from a per-call pool.
 */
function buildAppRegisterFill(
  pool: { informal: string; formal: string }[],
): GeneratedExercise | null {
  if (!pool.length) return null;
  const pair = pool[pool.length - 1];
  pool.pop();
  // Reverse direction needs a lowercase single-word answer (R5) — "look at"
  // and the like stay in the formal-twin direction.
  if (Math.random() < 0.5 && /^[a-z]+$/.test(pair.informal)) {
    return {
      type: "fill-in-blank",
      prompt: `The informal partner of "${pair.formal}" is: ___`,
      answer: pair.informal,
      acceptableAnswers: [pair.informal],
      explanation: `"${pair.informal}" is the informal partner of "${pair.formal}".`,
    };
  }
  return {
    type: "fill-in-blank",
    prompt: `The formal twin of "${pair.informal}" is: ___`,
    answer: pair.formal,
    acceptableAnswers: [pair.formal],
    explanation: `"${pair.formal}" is the formal twin of "${pair.informal}".`,
  };
}

/**
 * Data-driven root-meaning fill for lessons 2003–2005 (W3): `"bene-" means:
 * ___` answered by the first word of the Meaning column, with the accepted
 * synonyms from ROOT_MEANING_ACCEPTABLE_ANSWERS. Without replacement per call.
 */
function buildRootFill(
  pool: { root: string; meaning: string; examples: string }[],
): GeneratedExercise | null {
  if (!pool.length) return null;
  const row = pool[pool.length - 1];
  pool.pop();
  const answer = row.meaning.split(",")[0].trim().split(/\s+/)[0];
  const accepted = ROOT_MEANING_ACCEPTABLE_ANSWERS[row.root] ?? [];
  return {
    type: "fill-in-blank",
    prompt: `"${row.root}" means: ___`,
    answer,
    acceptableAnswers: Array.from(new Set([answer, ...accepted])),
    explanation: row.examples
      ? `"${row.root}" = ${row.meaning} — ${row.examples}.`
      : `"${row.root}" = ${row.meaning}.`,
  };
}

/** Dispatcher for the rotation's register-or-root slot (2001–2002 / 2003–2005). */
function buildRegisterOrRootFill(
  lesson: Lesson,
  registerPool: { informal: string; formal: string }[],
  rootPool: { root: string; meaning: string; examples: string }[],
): GeneratedExercise | null {
  if (lesson.id >= 2001 && lesson.id <= 2002) {
    return buildAppRegisterFill(registerPool);
  }
  if (lesson.id >= 2003 && lesson.id <= 2005) {
    return buildRootFill(rootPool);
  }
  return null;
}

// ── Concept fallback (no vocab / no reference table) ───────────

/** Common English words that can appear in concept prose — never used as answers. */
const ENGLISH_STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "which", "what",
  "most", "first", "second", "fourth", "means", "meaning", "marks", "mark",
  "show", "shows", "showing", "their", "them", "they", "she", "his", "her",
  "are", "was", "were", "not", "but", "its", "into", "more", "than", "also",
  "word", "words", "case", "cases", "form", "forms", "ending", "endings",
  "noun", "nouns", "verb", "verbs", "plural", "singular", "have", "has",
  "one", "two", "three", "can", "may", "like", "very", "when", "where",
  "who", "whom", "whose", "will", "would", "should", "could", "does",
]);

/**
 * Distractor words drawn from other lessons (the caller's curriculum), used
 * only as concept-fallback distractors. Latin draws from the Latin
 * curriculum; English draws from the distractor pool passed by the caller
 * (the English route passes `englishLessons`).
 */
function extraDistractors(
  exclude: string,
  count: number,
  language: "latin" | "english" = "latin",
  distractorLessons?: Lesson[],
): string[] {
  if (count <= 0) return [];
  const source =
    language === "english" ? (distractorLessons ?? []) : latinLessons;
  const words = source
    .flatMap((l) => l.vocabulary ?? [])
    .map((v: VocabularyItem) => v.latin)
    .filter((w) => w !== exclude);
  return shuffle(Array.from(new Set(words))).slice(0, count);
}

/**
 * The captured Latin forms of one lesson — vocabulary headwords, declension /
 * conjugation table cells (inflected forms), and the concept's italicized
 * Latin phrases (<em> runs, the concept's Latin-by-convention markup) — keyed
 * macron-insensitively. OWNER BUG 2026-12-13: the concept-recognition card
 * asks "Which LATIN word…", so only words provably Latin in the lesson's own
 * captures may be offered or corrected; English concept prose ("nominative")
 * never qualifies.
 */
function lessonLatinForms(lesson: Lesson): Set<string> {
  const out = new Set<string>();
  const add = (s: string | undefined | null) => {
    if (!s) return;
    for (const w of stripMacrons(s.toLowerCase()).split(/[^a-z]+/)) {
      if (w.length >= 3) out.add(w);
    }
  };
  for (const v of lesson.vocabulary ?? []) add(v.latin);
  // Declension charts: the FORM columns only (Singular/Plural — the same
  // header convention buildFillInBlank keys on). The case-name and Function
  // columns are English labels ("Nominative", "subject") and would leak
  // English into the Latin pool — the exact sighting in owner bug 2026-12-13.
  const ref = lesson.referenceTable;
  if (ref) {
    const formCols: number[] = [];
    ref.headers.forEach((h, i) => {
      if (/singular|plural/i.test(h)) formCols.push(i);
    });
    for (const row of ref.rows) {
      for (const i of formCols) add(row[i]);
    }
  }
  if (lesson.conjugationTable) {
    for (const row of lesson.conjugationTable.rows) {
      add(row.singular);
      add(row.plural);
    }
  }
  for (const em of lesson.concept.match(/<em>([\s\S]*?)<\/em>/gi) ?? []) {
    add(stripHtml(em));
  }
  return out;
}

/**
 * Basic word-order multiple choice built from the lesson's concept text.
 * When the concept contains an italicized Latin phrase (e.g. "<em>nauta non
 * orat</em>"), the question asks which word order is correct. Otherwise it
 * falls back to a recognition question over a Latin word that actually
 * appears in the concept (distractors come from other lessons, so exactly
 * one option is correct).
 *
 * OWNER BUG 2026-12-13: the Latin recognition question promises a LATIN word,
 * but the raw concept scan also lifts English prose ("nominative") into the
 * pool — the correct answer could be an English grammar term, contradicting
 * the question. The pool is therefore qualified against the lesson's captured
 * Latin forms (lessonLatinForms) when language is "latin": the card offers
 * and corrects Latin words only, and when no Latin word qualifies the card is
 * skipped entirely for the honest comprehension fallback below.
 */
function buildConceptFallback(
  lesson: Lesson,
  language: "latin" | "english" = "latin",
  distractorLessons?: Lesson[],
): GeneratedExercise {
  // 1) Word-order MC from the first italicized Latin phrase in the concept.
  // English skips this branch (O4): English word order is rigid, so shuffled
  // sentences read as visibly wrong — recognition below is the real check.
  if (language === "latin") {
    const phrase = lesson.concept.match(/<em>\s*([a-zāēīōūĀĒĪŌŪ][a-zāēīōūĀĒĪŌŪ\s.,]*?)<\/em>/i)?.[1];
    const words = phrase?.trim().split(/\s+/).filter(Boolean);
    if (words && words.length >= 3) {
      const correctOrder = words.join(" ");
      const permutations = new Set<string>([correctOrder]);
      let guard = 0;
      while (permutations.size < 4 && guard < 60) {
        guard++;
        permutations.add(shuffle(words).join(" "));
      }
      const options = shuffle([...permutations]);
      return {
        type: "multiple-choice",
        prompt:
          language === "latin"
            ? "Which shows the correct Latin word order?"
            : "Which shows the correct word order?",
        options,
        correctIndex: options.indexOf(correctOrder),
        explanation: `The correct word order is "${correctOrder}".`,
      };
    }
  }

  // 2) Recognition MC: pick a Latin word from this lesson's concept.
  const ownWords = Array.from(
    new Set(
      (stripHtml(lesson.concept).match(/[a-zāēīōūĀĒĪŌŪ]+/gi) ?? []).filter(
        (w) => w.length >= 3 && !ENGLISH_STOPWORDS.has(w.toLowerCase()),
      ),
    ),
  );
  // Latin qualification (owner bug 2026-12-13): the card asks for a LATIN
  // word, so every offered/corrected word must be a captured Latin form of
  // this lesson. The English track's prompt ("Which word from this lesson
  // appears in its concept?") is honest as-is — its pool stays unfiltered.
  const ownLatinWords =
    language === "latin"
      ? ownWords.filter((w) =>
          lessonLatinForms(lesson).has(stripMacrons(w.toLowerCase())),
        )
      : ownWords;
  if (ownLatinWords.length === 0) {
    // Last resort: comprehension of the lesson's own title/subtitle.
    return {
      type: "multiple-choice",
      prompt: "Which of these best describes this lesson?",
      options:
        language === "latin"
          ? [
              lesson.subtitle ?? lesson.title,
              "Ancient Roman cuisine",
              "Greek mythology",
              "Latin pronunciation",
            ]
          : [
              lesson.subtitle ?? lesson.title,
              "Formal writing conventions",
              "Greek mythology",
              "English pronunciation",
            ],
      correctIndex: 0,
      explanation: `This lesson is about ${lesson.title}.`,
    };
  }
  const correct = pick(ownLatinWords);
  const options = shuffle([
    correct,
    ...extraDistractors(correct, 3, language, distractorLessons),
  ]);
  return {
    type: "multiple-choice",
    prompt:
      language === "latin"
        ? "Which Latin word appears in this lesson's concept?"
        : "Which word from this lesson appears in its concept?",
    options,
    correctIndex: options.indexOf(correct),
    explanation: `"${correct}" is introduced in this lesson's concept.`,
  };
}

// ── Public API ─────────────────────────────────────────────────

/**
 * Generate `count` novel practice exercises from a lesson's own data.
 *
 * @param lesson the Lesson to generate from (vocab + reference table used)
 * @param count  how many exercises to produce
 * @param mode   "mc" → vocabulary multiple choice only;
 *               "fill" → declension/chart fill-in-blank only;
 *               "mixed" (default) → rotate MC / fill / matching
 * @param language "latin" (default) keeps today's exact prompts/distractors;
 *               "english" uses formal-register wording and the caller's
 *               curriculum for distractors
 * @param distractorLessons curriculum array used for concept-fallback
 *               distractors (English passes `englishLessons`; Latin omits it)
 * @param seed optional string seed — same seed reproduces the same items
 *               (deterministic re-drill of a weak concept). When omitted,
 *               generation uses real Math.random exactly as before.
 *
 * Every returned exercise has a valid `type` and the required fields for
 * that type. If the lesson lacks vocabulary and a reference table, exercises
 * fall back to concept-based multiple choice (see buildConceptFallback).
 */
export function generateFallbackExercises(
  lesson: Lesson,
  count: number,
  mode: FallbackMode = "mixed",
  language: "latin" | "english" = "latin",
  distractorLessons?: Lesson[],
  seed?: string,
): GeneratedExercise[] {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return [];

  return runSeeded(seed, () => {
  const builders: Record<FallbackMode, (() => GeneratedExercise | null)[]> = {
    mc: [() => buildVocabMultipleChoice(lesson, language)],
    fill: [() => buildFillInBlank(lesson)],
    conjugation: [() => buildConjugation(lesson)],
    mixed: [
      () => buildVocabMultipleChoice(lesson, language),
      () => buildFillInBlank(lesson),
      () => buildMatching(lesson, language),
      () => buildConjugation(lesson),
    ],
  };
  let rotate = builders[mode];

  // English mixed rotation (Phase C): [vocab MC, bank MC, bank fill, matching,
  // register/root fill, concept]. The bank and data-driven fill pools are
  // shuffled once per call and drawn without replacement (H1), so a 10-run
  // never repeats a bank stem (R8). Each builder returns null when the lesson
  // lacks the data and the slot falls through to concept, as today.
  if (language === "english" && mode === "mixed") {
    const bank = englishFallbackBank[lesson.id];
    const mcPool = bank ? shuffle(dedupeByPrompt(bank.mc)) : [];
    const fillPool = bank ? shuffle(dedupeByPrompt(bank.fill)) : [];
    const registerPool = shuffle(englishRegisterPairs(lesson));
    const rootPool = shuffle(englishRootRows(lesson));
    rotate = [
      () => buildVocabMultipleChoice(lesson, language),
      () => {
        const item = mcPool.pop();
        return item ? buildBankEnglishMc(item) : null;
      },
      () => {
        const item = fillPool.pop();
        return item ? buildBankEnglishFill(item) : null;
      },
      () => buildMatching(lesson, language),
      () => buildRegisterOrRootFill(lesson, registerPool, rootPool),
      () => buildConceptFallback(lesson, language, distractorLessons),
    ];
  }

  // Rotate through the mode's builders; any builder that lacks data for the
  // lesson falls back to a concept-based question, so every slot is filled.
  const out: GeneratedExercise[] = [];
  for (let i = 0; i < n; i++) {
    const build = rotate[i % rotate.length];
    out.push(
      build() ?? buildConceptFallback(lesson, language, distractorLessons),
    );
  }
  return out;
  });
}

// ── Four-phase lesson structure: phase-aware generation (step 1) ─────────
// (Design: research/four-phase-lesson-design.md §2.) The same synthesizers —
// the fallback template builders plus the translation machinery — emit the
// memorized, quizzed, and incorporated items of the four-phase loop. No new
// Exercise shapes: everything maps onto the existing GeneratedExercise union
// so current rendering/scoring consume it unchanged.

/** The four-phase loop's drill modes. */
export type LessonPhase = "memorized" | "quizzed" | "incorporated";

/** Options for the phase-aware generator entry point. */
export interface PhaseGenerationOptions {
  phase: LessonPhase;
  lesson: Lesson;
  count: number;
  /** memorized: which fallback builder(s) to use (default "mixed"). */
  mode?: FallbackMode;
  language?: "latin" | "english";
  /** Same seed reproduces the same items (re-drill a weak concept). */
  seed?: string;
  /** quizzed/incorporated: the learned universe bounding the lesson. */
  universe?: LearnedUniverse;
  /** quizzed/incorporated: translation direction (default "mixed"). */
  direction?: TranslationDirection;
  /** concept-fallback distractors (English passes `englishLessons`). */
  distractorLessons?: Lesson[];
  /** incorporated: compound passages to use (default translationGen's catalog). */
  compoundFrames?: CompoundFrame[];
}

/**
 * Phase-aware generative entry point — the four-phase loop's drill machinery.
 * - "memorized": template inflection/rule/vocab drills over the lesson's OWN
 *   tables/vocab (the classic fallback builders: MC/fill/matching/conjugation).
 * - "quizzed": integration/translation drills drawn from the whole learned
 *   universe (current + prior concepts), bounded by boundUniverseForLesson.
 * - "incorporated": CompoundFrame passages — 2–3 sentences whose `requires`
 *   span current + prior grammarIndex topics (translationGen.generateCompoundExercises).
 * Without a universe, quizzed/incorporated degrade to the lesson's own
 * template builders (they never fabricate unlearned material). Pure, instant,
 * and deterministic per seed — no network, no LLM.
 */
export function generatePhaseExercises(
  opts: PhaseGenerationOptions,
): GeneratedExercise[] {
  const { phase, lesson, count, language = "latin" } = opts;
  const fallback = () =>
    generateFallbackExercises(
      lesson,
      count,
      opts.mode ?? "mixed",
      language,
      opts.distractorLessons,
      opts.seed,
    );
  switch (phase) {
    case "memorized":
      return fallback();
    case "quizzed":
      if (opts.universe) {
        return generateTranslationExercises({
          universe: opts.universe,
          lesson,
          count,
          language,
          direction: opts.direction,
          seed: opts.seed,
          withDistractors: true,
        });
      }
      return fallback();
    case "incorporated":
      if (opts.universe) {
        return generateCompoundExercises({
          universe: opts.universe,
          lesson,
          count,
          language,
          direction: opts.direction,
          seed: opts.seed,
          frames: opts.compoundFrames,
        });
      }
      return fallback();
  }
}

/**
 * drillBuilder.ts — Engine department: the Drill Builder's stage-1 machinery
 * (owner ruling 12-10→12-12, build brief 2026-12-21).
 *
 * Stage 1 = words + sheet + PDF + separate answer key. This module owns the
 * pure, testable half: taught-through word pools (Book 1 ladder / Book 2
 * spine), weak-spot-biased selection, and the vocabulary-round sheet assembly.
 * The screens layer (screens/DrillBuilderScreen.tsx) wires real data in; the
 * print layer (engine/drillSheetLayout.ts + pdf/drillSheetPdf.ts) renders.
 *
 * Rulings honoured here:
 * - Taught-through is OUR ladder: Book 1 = latinLessons ARRAY INDEX (ids are
 *   NOT order — same convention as learnedUniverse.ts); Book 2 = spine
 *   sections + story W-t-R glosses, NEVER shelves.ts (stale for Book 2).
 * - Display glosses go through glossText.displayGloss: primary sense only,
 *   no dictionary parentheticals/alternates; proper nouns keep no article.
 * - No Math.random anywhere: every choice draws through seededRandom, so a
 *   (seed, pool) pair rebuilds the exact same sheet ("pick again" = new seed).
 * - Not a print bolt-on (ruling 4): roundsToGeneratedExercises maps the same
 *   rounds onto the shared GeneratedExercise shape, so the identical
 *   machinery can feed the GENERATORS registry / on-screen drills later.
 *
 * Pure TypeScript — zero JSX, zero rendering, zero storage, no I/O.
 */

import type { Lesson, VocabularyItem } from "~/data/latinLessons";
import { normalizeAnswer } from "~/engine/answers";
import { displayGloss } from "~/engine/glossText";
import { buildLearnedUniverse } from "~/engine/learnedUniverse";
import type { DiagnosticEvent } from "~/engine/types";
import { getConfusionPairs, getWeakSpots } from "~/engine/diagnostics";
import { seededShuffle } from "~/engine/seededRandom";

// ── Types ──────────────────────────────────────────────────────────────────

/** Where the pool came from — drives the pool panel's label only. */
export type DrillBookKey = "book1" | "book2";

export interface DrillPool {
  /** Deduped, taught-through-only words in ladder order. */
  words: VocabularyItem[];
  book: DrillBookKey;
  /** Human label of how far the pool reaches ("through Lesson 34"). */
  frontierLabel: string;
  /** The frontier lesson NUMBER the pool was built to (Book 1 only). */
  frontierLessonNumber: number | null;
}

/** "le" = Latin → English (write the meaning); "el" = English → Latin. */
export type RoundDirection = "le" | "el";

export interface VocabRoundItem {
  word: VocabularyItem;
  direction: RoundDirection;
}

export interface VocabRound {
  direction: RoundDirection;
  items: VocabRoundItem[];
}

export interface DrillSection {
  id: string;
  title: string;
  instructions: string;
  /** The section's words in print order (a round is a seeded view of these). */
  words: VocabularyItem[];
  rounds: VocabRound[];
}

export interface DrillSheet {
  title: string;
  /** Sub-line under the title ("Taught through Lesson 34 · Unit 2"). */
  poolLabel: string;
  sections: DrillSection[];
  seed: string;
}

// ── Book 1: the taught-through ladder pool ────────────────────────────────

/**
 * The student's Book-1 ladder position: the first lesson (ARRAY order —
 * never id order) not yet completed, or the last lesson when the course is
 * done. The current in-flight lesson counts (its words have been met), so
 * "first uncompleted" IS the frontier the pool should reach.
 */
export function frontierLesson(lessons: Lesson[], completedLessonIds: number[]): Lesson {
  const completed = new Set(completedLessonIds);
  for (const lesson of lessons) {
    if (!completed.has(lesson.id)) return lesson;
  }
  return lessons[lessons.length - 1];
}

/**
 * The Book-1 taught-through pool: the cumulative deduped union of
 * Lesson.vocabulary over latinLessons ARRAY INDEX 0…frontier inclusive,
 * deduped by normalizeAnswer(latin) with the first-introducing lesson's
 * canonical form winning (the learnedUniverse identity convention).
 */
export function book1Pool(lessons: Lesson[], frontierLessonId: number): DrillPool {
  const order = new Map<number, number>();
  lessons.forEach((l, i) => order.set(l.id, i));
  const frontierIdx = order.get(frontierLessonId) ?? lessons.length - 1;
  const met = lessons
    .filter((l) => (order.get(l.id) ?? Number.MAX_SAFE_INTEGER) <= frontierIdx)
    .map((l) => l.id);
  const universe = buildLearnedUniverse({
    lessons,
    completedLessonIds: met,
    currentLessonId: frontierLessonId,
  });
  const frontierNumber = lessons[frontierIdx]?.id ?? frontierLessonId;
  return {
    words: universe.words,
    book: "book1",
    frontierLabel: `Taught through Lesson ${frontierNumber}`,
    frontierLessonNumber: frontierNumber,
  };
}

// ── Book 2: the spine-section pool ─────────────────────────────────────────

/** One spine section's vocabulary as the pool needs it (screen wires data). */
export interface DrillSectionVocab {
  id: string;
  title: string;
  /** LATIN2_SECTION_VOCAB[sectionId] (or [] when none captured). */
  vocab: VocabularyItem[];
  /** The section's story W-t-R glosses + footnote headwords, if any. */
  storyVocab?: VocabularyItem[];
}

/**
 * The Book-2 pool: the cumulative deduped union over COMPLETED sections plus
 * the current one (the in-flight section's words have been met), including
 * each section's story W-t-R glosses. Never keyed off shelves.ts (stale for
 * Book 2 — build brief §1).
 */
export function book2Pool(sections: DrillSectionVocab[], currentSectionId: string | null): DrillPool {
  const byId = new Map(sections.map((s) => [s.id, s]));
  const current = currentSectionId ? byId.get(currentSectionId) : undefined;
  const ordered = [
    ...sections.filter((s) => s.id !== current?.id),
    ...(current ? [current] : []),
  ];
  const seen = new Set<string>();
  const words: VocabularyItem[] = [];
  for (const section of ordered) {
    for (const item of [...section.vocab, ...(section.storyVocab ?? [])]) {
      const key = normalizeAnswer(item.latin);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      words.push(item);
    }
  }
  const label = current ? `Taught through “${current.title}”` : "Book 2 — no section opened yet";
  return { words, book: "book2", frontierLabel: label, frontierLessonNumber: null };
}

// ── Weak-spot bias (diagnostics.ts) ────────────────────────────────────────

/**
 * Normalized lemma keys the diagnostics flag as weak: weak vocab spots
 * (`vocab:<lemma>`) plus the partners of confusion pairs. Book-1-keyed only
 * (Book 2 has no vocab-index diagnostics yet); empty when no events.
 */
export function weakLemmaKeys(
  events: DiagnosticEvent[],
  lessons: Lesson[],
  opts?: { limit?: number },
): Set<string> {
  const keys = new Set<string>();
  const vocabSpots = getWeakSpots(events, lessons, { limit: opts?.limit ?? 10 });
  for (const spot of vocabSpots) {
    if (spot.conceptId.startsWith("vocab:")) keys.add(spot.conceptId.slice(6));
  }
  for (const pair of getConfusionPairs(events, lessons, { limit: opts?.limit ?? 10 })) {
    for (const side of [pair.a, pair.b]) {
      if (side.startsWith("vocab:")) keys.add(side.slice(6));
    }
  }
  return keys;
}

// ── Selection ──────────────────────────────────────────────────────────────

/**
 * Pick the sheet's words from the pool: weak-spot words first (diagnostics
 * bias, brief §1), then the rest in seeded-shuffle order. Deterministic per
 * (pool, count, seed, weakKeys); never exceeds the pool; count is clamped to
 * the pool size.
 */
export function selectWords(
  poolWords: VocabularyItem[],
  count: number,
  seed: string,
  weakKeys?: ReadonlySet<string>,
): VocabularyItem[] {
  const n = Math.max(0, Math.min(count, poolWords.length));
  const weak: VocabularyItem[] = [];
  const rest: VocabularyItem[] = [];
  for (const word of poolWords) {
    const key = normalizeAnswer(word.latin);
    if (weakKeys?.has(key)) weak.push(word);
    else rest.push(word);
  }
  const shuffledRest = seededShuffle(rest, `${seed}|rest`);
  return [...weak.slice(0, n), ...shuffledRest].slice(0, n);
}

// ── Rounds ─────────────────────────────────────────────────────────────────

/** Stage-1 instructions: the reference's two-way wording, genitive-free. */
export const VOCAB_ROUND_INSTRUCTIONS =
  "Rounds alternate. Latin → English: write the meaning of each Latin word. " +
  "English → Latin: write the Latin word for each meaning.";

/** Round r's direction: even rounds read Latin, odd rounds write Latin. */
export function roundDirection(roundIndex: number): RoundDirection {
  return roundIndex % 2 === 0 ? "le" : "el";
}

/**
 * Build `roundCount` alternating rounds over `words`. Each round is a seeded
 * shuffle of the SAME words (every word appears in every round — the
 * reference's vocabulary rounds repeat the list, round 1 read, round 2
 * written), so a re-roll reshuffles both.
 */
export function buildRounds(
  words: VocabularyItem[],
  seed: string,
  roundCount = 2,
): VocabRound[] {
  const rounds: VocabRound[] = [];
  for (let r = 0; r < roundCount; r++) {
    const direction = roundDirection(r);
    const shuffled = seededShuffle(words, `${seed}|round:${r}`);
    rounds.push({
      direction,
      items: shuffled.map((word) => ({ word, direction })),
    });
  }
  return rounds;
}

/** The answer a key prints for one round item (display-gloss rules applied). */
export function roundAnswer(item: VocabRoundItem): string {
  if (item.direction === "le") {
    return displayGloss(item.word.english) || item.word.english;
  }
  return item.word.latin;
}

/** The prompt the sheet prints for one round item. */
export function roundPrompt(item: VocabRoundItem): string {
  return item.direction === "le" ? item.word.latin : displayGloss(item.word.english) || item.word.english;
}

// ── Sheet assembly ─────────────────────────────────────────────────────────

/** The per-section round seed: `sheetSeed|sectionId` — the scheme the
 *  re-roller uses, so a same-seed re-roll is byte-identical. */
export function sectionSeed(sheetSeed: string, sectionId: string): string {
  return `${sheetSeed}|${sectionId}`;
}

/**
 * The recommended stage-1 sheet: one Vocabulary section whose words are the
 * selected pool words and whose rounds alternate Latin → English /
 * English → Latin. "Do the recommended" = this, pre-filled at open.
 */
export function buildRecommendedSheet(opts: {
  pool: DrillPool;
  seed: string;
  title: string;
  count?: number;
  weakKeys?: ReadonlySet<string>;
  roundCount?: number;
}): DrillSheet {
  const words = selectWords(
    opts.pool.words,
    opts.count ?? 12,
    opts.seed,
    opts.weakKeys,
  );
  return {
    title: opts.title,
    poolLabel: opts.pool.frontierLabel,
    sections: [
      {
        id: "vocab-1",
        title: "Vocabulary",
        instructions: VOCAB_ROUND_INSTRUCTIONS,
        words,
        rounds: buildRounds(words, sectionSeed(opts.seed, "vocab-1"), opts.roundCount ?? 2),
      },
    ],
    seed: opts.seed,
  };
}

/** Seeded re-roll of one section's rounds (words and title unchanged). */
export function rerollSection(section: DrillSection, seed: string): DrillSection {
  return { ...section, rounds: buildRounds(section.words, seed, section.rounds.length) };
}

/** Seeded re-roll of every section in the sheet. */
export function rerollSheet(sheet: DrillSheet, seed: string): DrillSheet {
  return {
    ...sheet,
    seed,
    sections: sheet.sections.map((section) => rerollSection(section, `${seed}|${section.id}`)),
  };
}

/** Append a word to a section (word pool panel's "add words") and rebuild
 *  its rounds over the new word list. No-op when the word is already there. */
export function addWordToSection(section: DrillSection, word: VocabularyItem, seed: string): DrillSection {
  const key = normalizeAnswer(word.latin);
  if (section.words.some((w) => normalizeAnswer(w.latin) === key)) return section;
  const words = [...section.words, word];
  return { ...section, words, rounds: buildRounds(words, seed, section.rounds.length) };
}

/** Remove a word from a section and rebuild its rounds. */
export function removeWordFromSection(section: DrillSection, word: VocabularyItem, seed: string): DrillSection {
  const key = normalizeAnswer(word.latin);
  const words = section.words.filter((w) => normalizeAnswer(w.latin) !== key);
  return { ...section, words, rounds: buildRounds(words, seed, section.rounds.length) };
}

// ── Shared-GENERATORS seam (ruling 4 — not a print-only bolt-on) ──────────

/** Strip macrons/combining marks (ā → a) — the standard accepted variant. */
function stripMacrons(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Minimal structural echo of fallbackGenerator's GeneratedExercise — the
 *  fields the shared registry/exercise surfaces read. Kept structural (no
 *  import) so the print module stays decoupled from the screen kind union. */
export interface DrillBuilderExercise {
  type: "fill-in-blank";
  prompt: string;
  answer: string;
  acceptableAnswers: string[];
  /** Provenance stamps (answerGrades matcher): the captured entry itself. */
  vocabLatin: string;
  sourceGloss: string;
}

/**
 * Map vocabulary rounds onto the shared exercise shape so the same
 * machinery can feed the GENERATORS registry / on-screen drills later
 * (plan ruling 4). fill-in-blank with macron-stripped alternates and the
 * captured-entry provenance stamps the graded-answer matcher uses.
 */
export function roundsToGeneratedExercises(rounds: readonly VocabRound[]): DrillBuilderExercise[] {
  const out: DrillBuilderExercise[] = [];
  for (const round of rounds) {
    for (const item of round.items) {
      const answer = roundAnswer(item);
      out.push({
        type: "fill-in-blank",
        prompt: roundPrompt(item),
        answer,
        acceptableAnswers: [answer, stripMacrons(answer)],
        vocabLatin: item.word.latin,
        sourceGloss: item.word.english,
      });
    }
  }
  return out;
}

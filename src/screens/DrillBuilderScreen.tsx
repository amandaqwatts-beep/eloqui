/**
 * DrillBuilderScreen.tsx — Screens department: the Drill Builder (stage 1).
 *
 * Owner ruling (12-10→12-12): smart by default — the builder opens with a
 * RECOMMENDED sheet already filled from the student's state (no controls
 * demanded); customization is the free-zone layer below it. Stage-1 scope:
 * taught-through word pool, sheet preview (vocabulary rounds: Latin →
 * English / English → Latin with writing space), client-side PDF worksheet
 * + SEPARATE answer key. Forms tables / constructions / diagrams = stage 2.
 *
 * Engine logic lives in engine/drillBuilder.ts (pools, selection, rounds)
 * and engine/drillSheetLayout.ts (pure print ops); this file wires real
 * student state into it and renders panels. The PDF bridge (pdf/
 * drillSheetPdf.ts) is dynamically imported on Save so the jsPDF + font
 * chunk loads only when needed.
 */

import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import type { VocabularyItem } from "~/data/latinLessons";
import { latinLessons } from "~/data/latinLessons";
import { LATIN2_STRUCTURE, LATIN2_SECTION_VOCAB } from "~/data/latin2";
import { LATIN2_SECTION_STORIES, type Latin2Story } from "~/data/latin2Stories";
import { unitForLesson } from "~/data/unitReviews";
import {
  addWordToSection,
  book1Pool,
  book2Pool,
  buildRecommendedSheet,
  buildRounds,
  frontierLesson,
  removeWordFromSection,
  rerollSection,
  rerollSheet,
  sectionSeed,
  selectWords,
  weakLemmaKeys,
  type DrillPool,
  type DrillSection,
  type DrillSheet,
  type RoundDirection,
} from "~/engine/drillBuilder";
import { displayGloss } from "~/engine/glossText";
import { loadProgress } from "~/engine/progress";
import { loadDiagnostics } from "~/engine/storage";
import { loadBook2Progress } from "~/lib/book2Progress";

const WORD_COUNT = 12;
const BOOK2_RECENT_DAYS = 14;

export default function DrillBuilderScreen() {
  // Prefill is computed AFTER mount (localStorage is a browser concern) — the
  // first frame shows the quiet opening line, then the recommended sheet.
  const [ready, setReady] = useState(false);
  const [book, setBook] = useState<"book1" | "book2">("book1");
  const [pool, setPool] = useState<DrillPool | null>(null);
  const [sheet, setSheet] = useState<DrillSheet | null>(null);
  const [taughtThrough, setTaughtThrough] = useState(1);
  const [book2Section, setBook2Section] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<string>("");

  // The Book-2 spine vocabulary the pool draws from (stable across renders).
  const book2Sections = useMemo(
    () =>
      LATIN2_STRUCTURE.flatMap((part) => part.sections)
        .map((section) => ({
          id: section.id,
          title: section.title,
          vocab: LATIN2_SECTION_VOCAB[section.id] ?? [],
          storyVocab: storyVocabOf(LATIN2_SECTION_STORIES[section.id]),
        }))
        .filter((s) => s.vocab.length > 0 || s.storyVocab.length > 0),
    [],
  );

  useEffect(() => {
    // Smart default (brief §1): pre-fill from the student's own state.
    const completed = loadProgress("latin").filter((p) => p.completed);
    const b2 = loadBook2Progress();
    const b2Recent =
      b2.updatedAt !== null &&
      Date.now() - Date.parse(b2.updatedAt) < BOOK2_RECENT_DAYS * 86_400_000;
    if (b2.lastSectionId && b2Recent && book2Sections.some((s) => s.id === b2.lastSectionId)) {
      const poolB2 = book2Pool(book2Sections, b2.lastSectionId);
      setBook("book2");
      setBook2Section(b2.lastSectionId);
      setPool(poolB2);
      setSheet(
        buildRecommendedSheet({
          pool: poolB2,
          seed: `drill|book2|${b2.lastSectionId}`,
          title: "Latin Drill · Book 2",
          count: WORD_COUNT,
        }),
      );
    } else {
      const frontier = frontierLesson(latinLessons, completed.map((p) => p.lessonId));
      const poolB1 = book1Pool(latinLessons, frontier.id);
      const weakKeys = weakLemmaKeys(loadDiagnostics("latin"), latinLessons);
      const unit = unitForLesson[frontier.id];
      setBook("book1");
      setTaughtThrough(frontier.id);
      setPool(poolB1);
      setSheet(
        buildRecommendedSheet({
          pool: poolB1,
          seed: `drill|book1|${frontier.id}`,
          title: unit ? `Latin Drill · Unit ${unit}` : "Latin Drill",
          count: WORD_COUNT,
          weakKeys,
        }),
      );
    }
    setReady(true);
    // book2Sections is a stable useMemo — computed once on mount.
  }, []);

  /** Rebuild the recommended sheet for a taught-through position (Book 1). */
  function rebuildBook1(lessonNumber: number) {
    setTaughtThrough(lessonNumber);
    const poolB1 = book1Pool(latinLessons, lessonNumber);
    const weakKeys = weakLemmaKeys(loadDiagnostics("latin"), latinLessons);
    const unit = unitForLesson[lessonNumber];
    setBook("book1");
    setPool(poolB1);
    setSheet(
      buildRecommendedSheet({
        pool: poolB1,
        seed: `drill|book1|${lessonNumber}`,
        title: unit ? `Latin Drill · Unit ${unit}` : "Latin Drill",
        count: WORD_COUNT,
        weakKeys,
      }),
    );
  }

  /** Rebuild the recommended sheet for a spine section (Book 2). */
  function rebuildBook2(sectionId: string) {
    const poolB2 = book2Pool(book2Sections, sectionId);
    setBook("book2");
    setBook2Section(sectionId);
    setPool(poolB2);
    setSheet(
      buildRecommendedSheet({
        pool: poolB2,
        seed: `drill|book2|${sectionId}`,
        title: "Latin Drill · Book 2",
        count: WORD_COUNT,
      }),
    );
  }

  /** "Pick again" — re-roll the selection from the pool, seeded. */
  function pickAgain() {
    if (!pool) return;
    const seed = `drill|reroll|${Date.now()}`;
    const words = selectWords(pool.words, WORD_COUNT, seed);
    setSheet((prev) =>
      prev
        ? {
            ...prev,
            seed,
            sections: [{ ...prev.sections[0], words, rounds: buildRounds(words, sectionSeed(seed, prev.sections[0].id), prev.sections[0].rounds.length) }],
          }
        : prev,
    );
  }

  function updateSection(next: DrillSection) {
    setSheet((prev) =>
      prev ? { ...prev, sections: prev.sections.map((s) => (s.id === next.id ? next : s)) } : prev,
    );
  }

  async function save(which: "worksheet" | "key") {
    if (!sheet) return;
    setSaveState("Building the PDF…");
    try {
      const pdf = await import("~/pdf/drillSheetPdf");
      const name =
        which === "worksheet" ? pdf.saveWorksheetPdf(sheet) : pdf.saveAnswerKeyPdf(sheet);
      setSaveState(`Saved ${name}.`);
    } catch (e) {
      setSaveState(`Couldn't save the PDF${e instanceof Error && e.message ? `: ${e.message}` : "."}`);
    }
  }

  const section = sheet?.sections[0];
  const onSheet = new Set((section?.words ?? []).map((w) => w.latin));
  const available = (pool?.words ?? []).filter((w) => !onSheet.has(w.latin));

  return (
    <main className="min-h-screen bg-cream-50 px-4 py-8 text-gray-900 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <Link to="/languages" className="text-sm font-semibold text-burgundy-800">
          ← Languages
        </Link>

        <header className="mt-6">
          <h1 className="font-book text-4xl font-extrabold text-burgundy-900">Drill Builder</h1>
          <p className="mt-2 max-w-xl text-sm text-gray-600">
            A printed drill from your own ladder: words you've been taught, a
            worksheet to write on, and a separate answer key.
          </p>
        </header>

        {!ready || !pool || !sheet || !section ? (
          <p className="mt-10 text-sm text-gray-500">Opening your recommended sheet…</p>
        ) : (
          <>
            {/* Book switch — the prefill default first, manual override second. */}
            <div className="mt-6 flex gap-2">
              {(
                [
                  ["book1", "Book 1 · Henle First Year"],
                  ["book2", "Book 2 · Henle Second Year"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => (key === "book1" ? rebuildBook1(taughtThrough) : rebuildBook2(book2Section ?? book2Sections[0]?.id ?? ""))}
                  className={`rounded-xl border-2 px-4 py-2 text-sm font-semibold transition ${
                    book === key
                      ? "border-burgundy-600 bg-burgundy-50 text-burgundy-900"
                      : "border-cream-300 bg-white text-gray-600 hover:border-burgundy-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* ── Word pool panel ─────────────────────────────────────── */}
            <section className="mt-6 rounded-2xl border border-cream-300 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-book text-xl font-bold text-burgundy-900">Words</h2>
                <span className="text-sm text-gray-500">
                  {section.words.length} of {pool.words.length} taught-through
                </span>
              </div>

              {book === "book1" ? (
                <label className="mt-4 flex items-center gap-3 text-sm text-gray-700">
                  Taught through lesson
                  <input
                    type="number"
                    min={1}
                    max={latinLessons.length}
                    value={taughtThrough}
                    onChange={(e) => {
                      const n = Math.max(1, Math.min(latinLessons.length, Number(e.target.value) || 1));
                      rebuildBook1(n);
                    }}
                    className="w-24 rounded-lg border border-cream-300 px-3 py-1.5 text-sm"
                  />
                  <span className="text-gray-500">{pool.frontierLabel}</span>
                </label>
              ) : (
                <label className="mt-4 flex items-center gap-3 text-sm text-gray-700">
                  Section
                  <select
                    value={book2Section ?? ""}
                    onChange={(e) => rebuildBook2(e.target.value)}
                    className="rounded-lg border border-cream-300 px-3 py-1.5 text-sm"
                  >
                    {book2Sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                  <span className="text-gray-500">{pool.frontierLabel}</span>
                </label>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {section.words.map((word) => (
                  <span
                    key={word.latin}
                    className="flex items-center gap-2 rounded-lg bg-cream-100 px-3 py-1.5 text-sm"
                  >
                    <b className="text-burgundy-900">{word.latin}</b>
                    <span className="text-gray-500">{displayGloss(word.english) || word.english}</span>
                    <button
                      aria-label={`Remove ${word.latin}`}
                      onClick={() => updateSection(removeWordFromSection(section, word, sectionSeed(sheet.seed, section.id)))}
                      className="text-gray-400 transition hover:text-burgundy-700"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {section.words.length === 0 && (
                  <span className="text-sm text-gray-500">No words yet — add some below.</span>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                <select
                  value=""
                  onChange={(e) => {
                    const word = available.find((w) => w.latin === e.target.value);
                    if (word) updateSection(addWordToSection(section, word, sectionSeed(sheet.seed, section.id)));
                  }}
                  className="rounded-lg border border-cream-300 px-3 py-2 text-sm text-gray-700"
                >
                  <option value="">+ Add a word…</option>
                  {available.map((word) => (
                    <option key={word.latin} value={word.latin}>
                      {word.latin} — {displayGloss(word.english) || word.english}
                    </option>
                  ))}
                </select>
                <button
                  onClick={pickAgain}
                  className="rounded-lg border border-burgundy-200 px-4 py-2 text-sm font-semibold text-burgundy-800 transition hover:bg-burgundy-50"
                >
                  ⟳ Pick again
                </button>
              </div>
            </section>

            {/* ── Sheet panel ─────────────────────────────────────────── */}
            <section className="mt-6 rounded-2xl border border-cream-300 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-book text-xl font-bold text-burgundy-900">Sheet</h2>
                <button
                  onClick={() => setSheet(rerollSheet(sheet, `drill|shuffle|${Date.now()}`))}
                  className="rounded-lg border border-burgundy-200 px-4 py-2 text-sm font-semibold text-burgundy-800 transition hover:bg-burgundy-50"
                >
                  ⟳ New shuffle
                </button>
              </div>

              <label className="mt-4 block text-sm text-gray-700">
                Title
                <input
                  value={sheet.title}
                  onChange={(e) => setSheet({ ...sheet, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-cream-300 px-3 py-2 text-sm"
                />
              </label>

              {sheet.sections.map((s, i) => (
                <SectionCard
                  key={s.id}
                  section={s}
                  index={i}
                  count={sheet.sections.length}
                  seed={sheet.seed}
                  onUpdate={updateSection}
                  onMove={(dir) =>
                    setSheet({
                      ...sheet,
                      sections: move(sheet.sections, i, dir),
                    })
                  }
                  onRemove={() =>
                    setSheet({ ...sheet, sections: sheet.sections.filter((x) => x.id !== s.id) })
                  }
                />
              ))}
            </section>

            {/* ── Output panel ────────────────────────────────────────── */}
            <section className="mt-6 rounded-2xl border border-burgundy-200 bg-white p-6 shadow-sm">
              <h2 className="font-book text-xl font-bold text-burgundy-900">Print</h2>
              <p className="mt-1 text-sm text-gray-600">
                The worksheet and its answer key are two separate documents.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  onClick={() => save("worksheet")}
                  disabled={!section.words.length}
                  className="rounded-xl bg-burgundy-700 px-6 py-3 font-bold text-white shadow transition hover:bg-burgundy-800 disabled:opacity-40"
                >
                  Save PDF
                </button>
                <button
                  onClick={() => save("key")}
                  disabled={!section.words.length}
                  className="rounded-xl border-2 border-burgundy-300 px-6 py-3 font-bold text-burgundy-800 transition hover:bg-burgundy-50 disabled:opacity-40"
                >
                  Save answer key
                </button>
              </div>
              {saveState && <p className="mt-3 text-sm text-gray-500">{saveState}</p>}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

// ── Section card (title edit, reorder, remove, re-roll, preview) ──────────

function SectionCard(props: {
  section: DrillSection;
  index: number;
  count: number;
  seed: string;
  onUpdate: (s: DrillSection) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { section, index, count } = props;
  return (
    <div className="mt-4 rounded-xl border border-cream-300 bg-cream-50 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={section.title}
          onChange={(e) => props.onUpdate({ ...section, title: e.target.value })}
          className="min-w-0 flex-1 rounded-lg border border-cream-300 bg-white px-3 py-1.5 text-sm font-semibold text-burgundy-900"
        />
        <button
          aria-label="Move up"
          onClick={() => props.onMove(-1)}
          disabled={index === 0}
          className="rounded-lg border border-cream-300 bg-white px-2 py-1 text-sm text-gray-600 disabled:opacity-30"
        >
          ↑
        </button>
        <button
          aria-label="Move down"
          onClick={() => props.onMove(1)}
          disabled={index === count - 1}
          className="rounded-lg border border-cream-300 bg-white px-2 py-1 text-sm text-gray-600 disabled:opacity-30"
        >
          ↓
        </button>
        <button
          onClick={() =>
            props.onUpdate(rerollSection(section, `${props.seed}|reroll|${Date.now()}`))
          }
          className="rounded-lg border border-cream-300 bg-white px-2 py-1 text-sm text-gray-600"
        >
          ⟳
        </button>
        <button
          aria-label="Remove section"
          onClick={props.onRemove}
          disabled={count === 1}
          className="rounded-lg border border-cream-300 bg-white px-2 py-1 text-sm text-gray-600 disabled:opacity-30"
        >
          ×
        </button>
      </div>
      <p className="mt-2 text-xs italic text-gray-500">{section.instructions}</p>

      {/* Sheet preview: numbered prompts + writing lines, as it prints. */}
      <div className="mt-3 space-y-4 font-book">
        {section.rounds.map((round, r) => (
          <div key={r}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-wood-700">
              Round {r + 1} · {round.direction === "le" ? "Latin → English" : "English → Latin"}
            </p>
            <ol className="mt-1 space-y-1.5">
              {round.items.map((item, k) => (
                <li key={`${item.word.latin}-${k}`} className="flex items-baseline gap-2 text-sm">
                  <span className="w-5 shrink-0 text-right text-gray-400">{k + 1}.</span>
                  <span className={round.direction === "le" ? "font-bold text-burgundy-900" : "text-gray-800"}>
                    {item.direction === "le" ? item.word.latin : displayGloss(item.word.english) || item.word.english}
                  </span>
                  <span className="min-w-8 flex-1 border-b border-cream-300" />
                </li>
              ))}
              {round.items.length === 0 && <li className="text-xs text-gray-400">No words.</li>}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Small helpers ─────────────────────────────────────────────────────────

/** A story's W-t-R glosses + footnote-glossed headwords as pool items. */
function storyVocabOf(story: Latin2Story | undefined): VocabularyItem[] {
  if (!story) return [];
  const seen = new Set<string>();
  const out: VocabularyItem[] = [];
  for (const page of story.pages) {
    for (const item of page.wordsToRemember ?? []) {
      if (!seen.has(item.latin)) {
        seen.add(item.latin);
        out.push(item);
      }
    }
  }
  return out;
}

function move<T>(arr: readonly T[], from: number, dir: -1 | 1): T[] {
  const to = from + dir;
  if (to < 0 || to >= arr.length) return [...arr];
  const out = [...arr];
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x!);
  return out;
}

export type { RoundDirection };

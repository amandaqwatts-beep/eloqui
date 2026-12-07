/**
 * StoryReader.tsx — the Latin 2 story-reader (Path 1, reader-only pass).
 *
 * A quiet page of the book, not a gamified screen (Minimalist Scholarly,
 * plan rev 72): one captured folio at a time, paper window + serif reading
 * type, the book's own heads, marginal line numbers, WORDS TO REMEMBER
 * blocks, footnotes and reader apparatus — everything verbatim as captured
 * (data/latin2Stories.ts). Cross-folio apparatus is joined by the capture's
 * own markers (lib/storyReader): a footnote the book splits across a page
 * break reads IN FULL where its marker sits; Latin text itself is never
 * merged across folios — join flags render instead.
 *
 * Pagination stays true to the book: plates, maps and illustration folios
 * occupy their printed place as one-line placeholder pages.
 *
 * Completion (lead decision, story-reader brief §5): reaching the story's
 * last folio records the section's scoreless completion — the shell owns
 * the recording; this component only reports that the end was reached.
 *
 * The practice lane is deliberately out of scope: story ExerciseSpecs wait
 * on a story generation-context builder (second step of the brief).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Latin2Story } from "~/data/latin2Stories";
import { buildStoryPages } from "~/lib/storyReader";
import NavBar from "~/components/NavBar";

interface Props {
  story: Latin2Story;
  /** The book part the story hangs from ("Part II …"). */
  partTitle: string;
  /** Fired when the story's last folio is reached (the shell records the
   *  scoreless completion; idempotent, so re-reads are safe). */
  onReachEnd: () => void;
  /** Abandon the reader — back to the book page. */
  onExit: () => void;
  /** Beta bug-report affordance: 🪲 on every Book-2 surface. Optional. */
  onReportBug?: () => void;
}

export default function StoryReader({
  story,
  partTitle,
  onReachEnd,
  onExit,
  onReportBug,
}: Props) {
  const pages = useMemo(() => buildStoryPages(story), [story]);
  const last = pages.length - 1;
  const [idx, setIdx] = useState(0);
  const view = pages[idx];

  // Reaching the last folio records completion (once per mount — the write
  // itself is idempotent, so StrictMode and re-reads are safe).
  const reachedEndRef = useRef(false);
  useEffect(() => {
    if (idx === last && !reachedEndRef.current) {
      reachedEndRef.current = true;
      onReachEnd();
    }
  }, [idx, last, onReachEnd]);

  // Each folio is its own page of the book — land at the top of it.
  useEffect(() => {
    try {
      window.scrollTo(0, 0);
    } catch {
      /* no window — nothing to reset */
    }
  }, [idx]);

  const [firstFolio, lastFolio] = story.folioRange;
  // The story's own head repeats as the first folio's first sub-head — the
  // h1 IS that head; don't print it twice on the opening page.
  const heads = (view.page.heads ?? []).filter(
    (h, i) =>
      !(idx === 0 && i === 0 && h.trim().toLowerCase() === story.title.trim().toLowerCase()),
  );
  const isLast = idx === last;

  return (
    <div className="flex min-h-dvh flex-col">
      <NavBar />
      <main className="paper-desk flex-1 px-4 py-10 sm:px-6 sm:py-16">
        <div className="paper-page mx-auto max-w-2xl p-6 sm:p-10">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onExit}
              className="text-sm font-semibold text-burgundy-800 transition hover:text-burgundy-600"
            >
              ← Back to the book
            </button>
            {onReportBug && (
              <button
                type="button"
                onClick={onReportBug}
                className="text-sm text-wood-800 transition hover:text-burgundy-700"
              >
                🪲 Report
              </button>
            )}
          </div>

          <p className="mt-6 text-[10px] font-bold uppercase tracking-wider text-wood-700">
            {partTitle} · f. {firstFolio}–{lastFolio}
          </p>
          {idx === 0 ? (
            <>
              <h1 className="paper-title mt-1 text-3xl">{story.title}</h1>
              <div className="paper-rule mt-4" />
            </>
          ) : (
            <div className="paper-rule mt-4" />
          )}

          {view.isPlatePage ? (
            <p className="paper-reading mt-8 text-center text-sm italic text-gray-500">
              Plate folio — no printed Latin text on this page.
            </p>
          ) : (
            <article className="mt-6 space-y-4">
              {heads.map((head, i) => (
                <h2
                  key={i}
                  className="font-book text-xs font-bold uppercase tracking-[0.18em] text-burgundy-900"
                >
                  {head}
                </h2>
              ))}
              {view.latin.map(({ chunk, gutter }, i) => (
                <div key={i} className="flex items-baseline gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="paper-reading text-[15px] text-burgundy-950">
                      {chunk.text}
                    </p>
                    {chunk.runsOnto && (
                      <p className="mt-1 text-[11px] italic leading-relaxed text-wood-700">
                        ↪ {chunk.runsOnto}
                      </p>
                    )}
                  </div>
                  {gutter && (
                    <span
                      aria-hidden="true"
                      className="w-10 shrink-0 text-right text-[10px] tabular-nums text-gray-400"
                    >
                      {gutter}
                    </span>
                  )}
                </div>
              ))}
              {view.page.wordsToRemember && view.page.wordsToRemember.length > 0 && (
                <section
                  aria-label="Words to remember"
                  className="rounded-lg border border-wood-200 bg-cream-100/70 px-4 py-3"
                >
                  <h3 className="text-[10px] font-bold uppercase tracking-wider text-wood-700">
                    Words to remember
                  </h3>
                  <dl className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                    {view.page.wordsToRemember.map((v, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-baseline gap-x-2 border-b border-wood-100 pb-1.5"
                      >
                        <dt className="font-book text-sm font-semibold text-burgundy-950">
                          {v.latin}
                        </dt>
                        <dd className="text-xs text-gray-600">
                          {v.english}
                          {v.type ? ` · ${v.type}` : ""}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </article>
          )}

          {(view.footnotes.length > 0 || view.continuations.length > 0) && (
            <section className="mt-6 border-t border-wood-200 pt-4" aria-label="Footnotes">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Footnotes
              </h3>
              <ol className="mt-2 space-y-2">
                {view.footnotes.map((fn, i) => (
                  <li key={i} className="flex items-baseline gap-1.5">
                    <sup className="shrink-0 font-book text-[10px] font-bold text-burgundy-700">
                      {fn.no}
                    </sup>
                    <span className="min-w-0 text-xs leading-relaxed text-gray-700">
                      {fn.text}
                      {fn.runsOnto.map((m, j) => (
                        <span
                          key={j}
                          className="mt-1 block text-[10px] italic leading-relaxed text-wood-700"
                        >
                          ↪ {m}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
                {view.continuations.map((c, i) => (
                  <li
                    key={`c${i}`}
                    className="text-[11px] italic text-gray-400"
                  >
                    fn {c.no} — continuation from f. {c.fromFolio} — the
                    footnote reads in full there.
                  </li>
                ))}
              </ol>
            </section>
          )}

          {view.page.notes && view.page.notes.length > 0 && (
            <section className="mt-6 border-t border-wood-200 pt-3" aria-label="Apparatus">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Apparatus
              </h3>
              <ul className="mt-2 space-y-1">
                {view.page.notes.map((note, i) => (
                  <li
                    key={i}
                    className="text-[11px] italic leading-relaxed text-gray-500"
                  >
                    {note}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-wood-200 pt-4">
            <button
              type="button"
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
              disabled={idx === 0}
              className="rounded-lg border border-burgundy-200 bg-white px-4 py-2 text-sm font-semibold text-burgundy-800 transition hover:border-burgundy-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ‹ Previous
            </button>
            <p className="text-[10px] uppercase tracking-wider text-gray-400">
              Folio {view.page.folio} · {idx + 1} of {pages.length}
            </p>
            <button
              type="button"
              onClick={() => setIdx((i) => Math.min(last, i + 1))}
              disabled={isLast}
              className="rounded-lg bg-burgundy-700 px-4 py-2 text-sm font-semibold text-cream-50 shadow transition hover:bg-burgundy-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next ›
            </button>
          </div>
          {isLast && (
            <p className="mt-3 text-center text-[11px] italic text-gray-400">
              End of the story — completion recorded on your path.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}

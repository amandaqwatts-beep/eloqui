/**
 * GradedFeedback.tsx — the tiered feedback box for the graded-answer system
 * (owner ruling 2026-11-22 + the 12-13 extensions; engine/answerGrades builds
 * the verdict).
 *
 * Three tiers, one quiet scholarly voice:
 *   perfect  — the canonical form confirmed + trivia (an enrichment fact);
 *              never remediation. Trivia omitted gracefully when the captured
 *              pool has nothing for the item. Also the EXTENSION-1 verdict:
 *              an answer whose difference nothing captured could articulate
 *              counts as entirely right, with the Aside.
 *   accepted — technically correct, passed: helpful info (why it works /
 *              the captured entry note) + the most-correct form. Never a bare
 *              "Correct!".
 *   rejected — EXTENSION 1: a stated reason (a rejection without one is a
 *              grading bug). EXTENSION 2 — rejections teach, fully: the
 *              specific mistake + the full correction apparatus from
 *              captured data (dictionary entries + paradigm tables), so the
 *              student can fix the error, not merely read the right string.
 *
 * Consumed by the shared answer-checker components when the phase-drill seam
 * supplies a graded checker; absent → the components render their legacy
 * feedback unchanged.
 */
import type { GradedAnswer } from "~/engine/answerGrades";

export default function GradedFeedback({ grade }: { grade: GradedAnswer }) {
  const boxClass = grade.correct
    ? "bg-green-50 border border-green-300 text-green-800"
    : "bg-red-50 border border-red-300 text-red-700";

  return (
    <div className={`rounded-xl p-4 text-sm font-medium leading-relaxed ${boxClass}`}>
      {grade.tier === "perfect" && (
        <p>
          ✅ <span className="font-bold">{grade.mostCorrect}</span> — correct.
        </p>
      )}
      {grade.tier === "accepted" && (
        <>
          <p>✓ Accepted.</p>
          {grade.helpfulInfo && <p>{grade.helpfulInfo}</p>}
          <p>
            Most correct form:{" "}
            <em className="font-bold">{grade.mostCorrect}</em>.
          </p>
        </>
      )}
      {grade.tier === "rejected" && (
        <>
          <p>✗ Not quite.</p>
          {grade.reason && <p>{grade.reason}</p>}
          {grade.helpfulInfo && <p>{grade.helpfulInfo}</p>}
          {grade.mostCorrect && (
            <p>
              Most correct answer:{" "}
              <em className="font-bold">{grade.mostCorrect}</em>.
            </p>
          )}
          {grade.correction &&
            (grade.correction.entries.length > 0 ||
              grade.correction.tables.length > 0) && (
              <div className="mt-3 border-t border-red-200 pt-3">
                <p className="mb-2 font-book text-xs uppercase tracking-wide text-red-900/70">
                  The correction apparatus
                </p>
                {grade.correction.entries.map((e) => (
                  <p key={`entry-${e.latin}`}>
                    <span className="font-bold">{e.latin}</span> — {e.english}
                  </p>
                ))}
                {grade.correction.tables.map((t) => (
                  <div key={`table-${t.title}`} className="mt-2">
                    <p className="font-bold">{t.title}</p>
                    <table className="mt-1 border-collapse font-book text-xs">
                      <thead>
                        <tr>
                          {t.headers.map((h) => (
                            <th
                              key={h}
                              className="border border-red-200 px-2 py-1 text-left text-red-900/80"
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {t.rows.map((row, ri) => (
                          <tr key={ri}>
                            {row.map((cell, ci) => (
                              <td
                                key={ci}
                                className="border border-red-200 px-2 py-1"
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-1 text-xs italic text-red-900/60">
                      {t.source}
                    </p>
                  </div>
                ))}
              </div>
            )}
        </>
      )}
      {grade.trivia && (
        <p className="mt-2 border-t border-green-200 pt-2 font-book text-xs italic leading-relaxed text-green-900/80">
          Aside: {grade.trivia}
        </p>
      )}
    </div>
  );
}

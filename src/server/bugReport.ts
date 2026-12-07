import { createServerFn } from "@tanstack/react-start";
import { sql, ensureBugReportsTable } from "~/db";
/**
 * Server seam for the beta bug-report flow (owner directive 2026-08-23) —
 * built on the existing feedback.ts pattern: createServerFn + validator +
 * ensure-table + sql(). Two functions:
 *
 *  - submitBugReport — fire-and-forget POST target for the client queue
 *    (engine/bugReport.ts). Client-supplied id (Date.now()-seq) makes the
 *    insert exactly-once via ON CONFLICT DO NOTHING, so retries after a
 *    network failure never duplicate a report.
 *  - exportBugReports — the owner's weekly dump: all reports, oldest first,
 *    plain JSON array. No auth, no triage UI (none exists); the owner reads
 *    this by opening the URL in a browser (returns text/plain JSON).
 *
 * Deliberately NOT synced through user_state/diagnostics_events — bug reports
 * are app-level feedback (like the `feedback` table), not per-user learning
 * data, and the weekly review reads them all at once.
 *
 * ── Webhook forwarder (owner directive 2026-12-06, spec
 * shared/research/bugreport-webhook-spec-2026-12-06.md) ──
 * While the database host is unreachable (upstream outage since 2026-10-28),
 * nothing a student files leaves the device except via mailto. The DB write
 * path is therefore wrapped: on DB failure each report is POSTed to the team
 * webhook ($BUG_REPORT_WEBHOOK_URL) as {"event":"team.message",
 * "payload":{"message":<compact Key: value report>}}, authenticated with
 * `Authorization: Bearer $CALL_AGENT_SECRET` and signed with
 * `X-Webhook-Signature: sha256=<hex>` (HMAC-SHA256 over the exact raw body,
 * keyed with the same secret). DB-first when the DB returns. Both vars are
 * read server-side only, at call time, and are never logged or returned.
 * Delivery state: a webhook-delivered id is remembered for the process
 * lifetime so client retries never re-alert, and the ack tells the client
 * queue to mark the report sent (so flushBugReports stops retrying it).
 * A webhook FAILURE rethrows, so the report stays queued client-side and
 * mailto remains — nothing is ever lost to a webhook outage.
 * The forwarder itself lives in bugAlert.ts and is imported DYNAMICALLY
 * inside the handler below — the TanStack client build strips handler
 * bodies, so the forwarder (and its env names) never reach the browser.
 */
/** One bug report as sent by the client (shape mirrors engine BugReport). */
export interface BugReportInput {
  id: string;
  language: string;
  route: string;
  screen: string | null;
  lessonId: number | null;
  lessonNumber: number | null;
  phase: string | null;
  exerciseId: string | null;
  description: string | null;
  createdAt: string;
  attempts: number;
}
/** Row shape returned by exportBugReports (dates coerced to ISO strings). */
export interface BugReportRow {
  id: string;
  language: string;
  route: string;
  screen: string | null;
  lessonId: number | null;
  lessonNumber: number | null;
  phase: string | null;
  exerciseId: string | null;
  description: string | null;
  createdAt: string;
  receivedAt: string;
  attempts: number;
}
const optionalStr = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, 500) : null;
const optionalNum = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

export const submitBugReport = createServerFn()
  .validator((data: unknown): BugReportInput => {
    const d = data as Record<string, unknown>;
    if (typeof d.id !== "string" || !d.id) throw new Error("Invalid id");
    const language = typeof d.language === "string" ? d.language : "latin";
    const route = typeof d.route === "string" ? d.route.slice(0, 500) : "/";
    if (typeof d.createdAt !== "string") throw new Error("Invalid createdAt");
    const attempts = optionalNum(d.attempts) ?? 0;
    return {
      id: d.id.slice(0, 100),
      language: language.slice(0, 30),
      route,
      screen: optionalStr(d.screen),
      lessonId: optionalNum(d.lessonId),
      lessonNumber: optionalNum(d.lessonNumber),
      phase: optionalStr(d.phase),
      exerciseId: optionalStr(d.exerciseId),
      description: optionalStr(d.description),
      createdAt: d.createdAt,
      attempts: Math.max(0, attempts),
    };
  })
  .handler(async ({ data }) => {
    // DB-first: when the database answers, the report lands there and the
    // client marks it sent. Nothing changes from the original path.
    try {
      await ensureBugReportsTable();
      await sql()`
        INSERT INTO bug_reports (
          id, language, route, screen, lesson_id, lesson_number, phase,
          exercise_id, description, created_at, attempts
        ) VALUES (
          ${data.id}, ${data.language}, ${data.route}, ${data.screen},
          ${data.lessonId}, ${data.lessonNumber}, ${data.phase},
          ${data.exerciseId}, ${data.description},
          ${data.createdAt}::timestamptz, ${data.attempts}
        )
        ON CONFLICT (id) DO NOTHING
      `;
      return { success: true, delivery: "database" as const };
    } catch (dbError) {
      // DB unreachable (upstream outage since 2026-10-28) → alert the team
      // webhook instead (bugAlert.ts — dynamically imported so it never
      // enters the client bundle). An id already delivered is acknowledged
      // WITHOUT re-alerting, and the ack marks the report sent client-side.
      const bugAlert = await import("~/server/bugAlert");
      if (bugAlert.alreadyDelivered(data.id)) {
        return { success: true, delivery: "webhook-deduped" as const };
      }
      try {
        await bugAlert.forwardBugToWebhook(data);
        bugAlert.markDelivered(data.id);
        return { success: true, delivery: "webhook" as const };
      } catch (hookError) {
        // Webhook failure must NOT lose the report: rethrow so the client
        // keeps it queued (retry on the next mount) and mailto stays. The
        // failure is logged status-only — no URL, no secret, ever.
        console.error(
          "[bugReport] webhook forward failed:",
          hookError instanceof Error ? hookError.message.slice(0, 160) : hookError,
        );
        throw dbError;
      }
    }
  });
/** The owner's weekly dump: every report, oldest first. */
export const exportBugReports = createServerFn({ method: "GET" }).handler(
  async (): Promise<BugReportRow[]> => {
    await ensureBugReportsTable();
    const rows = await sql()`
      SELECT id, language, route, screen, lesson_id, lesson_number, phase,
             exercise_id, description, created_at, received_at, attempts
      FROM bug_reports
      ORDER BY created_at ASC, id ASC
      LIMIT 2000
    `;
    return rows.map((r) => ({
      id: String(r.id),
      language: String(r.language),
      route: String(r.route),
      screen: r.screen == null ? null : String(r.screen),
      lessonId: r.lesson_id == null ? null : Number(r.lesson_id),
      lessonNumber: r.lesson_number == null ? null : Number(r.lesson_number),
      phase: r.phase == null ? null : String(r.phase),
      exerciseId: r.exercise_id == null ? null : String(r.exercise_id),
      description: r.description == null ? null : String(r.description),
      createdAt: new Date(r.created_at).toISOString(),
      receivedAt: new Date(r.received_at).toISOString(),
      attempts: Number(r.attempts ?? 0),
    }));
  },
);

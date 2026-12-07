import { createServerFn } from "@tanstack/react-start";
import { createHmac } from "node:crypto";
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

// ── Webhook forwarder internals (SERVER ONLY — never client-bundled) ──

/** The endpoint rejects every other event value (verified live 2026-12-06). */
export const WEBHOOK_EVENT = "team.message";

/** Env vars read at call time, server-side only. Never printed, never
 *  returned — the URL embeds a hook id and must stay out of the repo. */
const webhookUrl = (): string => process.env.BUG_REPORT_WEBHOOK_URL ?? "";
const webhookSecret = (): string => process.env.CALL_AGENT_SECRET ?? "";

/** Report ids already delivered to the webhook this process lifetime — a
 *  delivered report is never re-alerted (client retries, double submits and
 *  lost-ack replays all land here and are quietly acknowledged). */
const webhookDelivered = new Set<string>();

/**
 * Compact `Key: value` alert text for one report — multi-line OK (the
 * endpoint accepts it; verified live 2026-12-06). Severity/User-Agent are
 * not captured anywhere in the pipeline, so only real fields appear.
 * Pure; the test suite shares it.
 */
export function buildBugAlertMessage(report: BugReportInput): string {
  const lines: Array<string | null> = [
    `Title: [Eloqui bug] ${report.screen || report.route}`,
    `Route: ${report.route}`,
    `Language: ${report.language}`,
    report.screen ? `Screen: ${report.screen}` : null,
    report.lessonNumber != null ? `Lesson: ${report.lessonNumber}` : null,
    report.lessonNumber == null && report.lessonId != null
      ? `Lesson id: ${report.lessonId}`
      : null,
    report.phase ? `Phase: ${report.phase}` : null,
    report.exerciseId ? `Exercise: ${report.exerciseId}` : null,
    report.description ? `Description: ${report.description}` : null,
    `Submitted: ${report.createdAt}`,
    `Report id: ${report.id}`,
  ];
  return lines
    .filter((l): l is string => l !== null)
    .join("\n");
}

/** The exact raw body posted to the webhook: single `message` payload. */
export function buildWebhookBody(report: BugReportInput): string {
  return JSON.stringify({
    event: WEBHOOK_EVENT,
    payload: { message: buildBugAlertMessage(report) },
  });
}

/** HMAC-SHA256 over the exact raw body, hex, keyed with the same secret the
 *  Bearer header uses (owner-verified contract, 2026-12-06). */
export function signWebhookBody(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body, "utf8").digest("hex");
}

/**
 * One webhook delivery attempt. Throws when unconfigured (so the caller
 * leaves the report queued — no false "delivered") or on any non-2xx /
 * network failure. On success the caller records the id as delivered.
 */
export async function forwardBugToWebhook(report: BugReportInput): Promise<void> {
  const url = webhookUrl();
  const secret = webhookSecret();
  if (!url || !secret) {
    // No-op cleanly when absent: behave exactly as before the forwarder
    // (DB error propagates; client keeps the queue + mailto fallback).
    throw new Error("bug-report webhook not configured");
  }
  const body = buildWebhookBody(report);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${secret}`,
      "X-Webhook-Signature": `sha256=${signWebhookBody(body, secret)}`,
    },
    body,
    // A hanging endpoint must not hang the student's submit RPC.
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    // Status only — never echo the URL, headers or response body.
    throw new Error(`webhook POST failed with status ${res.status}`);
  }
}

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
      // webhook instead. An id already delivered is acknowledged WITHOUT
      // re-alerting, and the ack marks the report sent client-side.
      if (webhookDelivered.has(data.id)) {
        return { success: true, delivery: "webhook-deduped" as const };
      }
      try {
        await forwardBugToWebhook(data);
        webhookDelivered.add(data.id);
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

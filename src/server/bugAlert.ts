/**
 * bugAlert.ts — the bug-report → team-webhook forwarder internals (owner
 * directive 2026-12-06, spec
 * shared/research/bugreport-webhook-spec-2026-12-06.md).
 *
 * Pure server-side helpers with ZERO framework imports (no react-start, no
 * db). src/server/bugReport.ts imports this DYNAMICALLY inside its
 * submitBugReport handler — the TanStack client build strips handler
 * bodies, so none of this (env names, forwarder, webhook constants) reaches
 * the client bundle. Verified by grep over dist/client after build.
 *
 * Contract (verified live by the owner 2026-12-06):
 *   POST $CALL_AGENT_WEBHOOK_URL
 *   Authorization: Bearer $CALL_AGENT_SECRET
 *   X-Webhook-Signature: sha256=<hex>   ← HMAC-SHA256 over the exact raw
 *                                          body, keyed with the same secret
 *   {"event":"team.message","payload":{"message":<compact Key: value lines>}}
 *   2xx → {"received":true}; missing signature → 401; other event → rejected.
 *
 * Both env vars are read at call time, server-side only; values are never
 * logged, returned, or bundled. Failure policy: any forwarder failure
 * THROWS — the caller rethrows the original DB error so the client keeps
 * the report queued (retry on next mount) and mailto stays. Nothing is
 * ever lost to a webhook outage, and a delivered id is never re-alerted
 * (delivered-set, process lifetime).
 */
import { createHmac } from "node:crypto";
import type { BugReportInput } from "~/server/bugReport";

/** The endpoint rejects every other event value (verified live 2026-12-06). */
export const WEBHOOK_EVENT = "team.message";

/** Env vars read at call time, server-side only. Never printed, never
 *  returned — the URL embeds a hook id and must stay out of the repo.
 *  Owner saved the endpoint as CALL_AGENT_WEBHOOK_URL (2026-12-07); the
 *  BUG_REPORT_WEBHOOK_URL name stays as a legacy fallback. */
const webhookUrl = (): string =>
  process.env.CALL_AGENT_WEBHOOK_URL ?? process.env.BUG_REPORT_WEBHOOK_URL ?? "";
const webhookSecret = (): string => process.env.CALL_AGENT_SECRET ?? "";

/** Report ids already delivered to the webhook this process lifetime — a
 *  delivered report is never re-alerted (client retries, double submits and
 *  lost-ack replays all land here and are quietly acknowledged). */
const webhookDelivered = new Set<string>();

export const alreadyDelivered = (id: string): boolean =>
  webhookDelivered.has(id);
export const markDelivered = (id: string): void => {
  webhookDelivered.add(id);
};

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
  return lines.filter((l): l is string => l !== null).join("\n");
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
 * network failure. On success the CALLER records the id as delivered.
 */
export async function forwardBugToWebhook(
  report: BugReportInput,
): Promise<void> {
  const url = webhookUrl();
  const secret = webhookSecret();
  if (!url || !secret) {
    // No-op cleanly when absent: behave exactly as before the forwarder
    // (DB error propagates; client keeps the queue + mailto fallback).
    throw new Error("bug-report webhook not configured");
  }
  const body = buildWebhookBody(report);
  const signature = signWebhookBody(body, secret);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${secret}`,
      "X-Webhook-Signature": `sha256=${signature}`,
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

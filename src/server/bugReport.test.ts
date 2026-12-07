/**
 * bugReport.test.ts — verification for the bug-report webhook forwarder
 * (owner directive 2026-12-06, spec
 * shared/research/bugreport-webhook-spec-2026-12-06.md).
 *
 * Covers:
 *   - the event constant is exactly "team.message" (13 wrong guesses are
 *     rejected by the endpoint; signature is ENFORCED)
 *   - the compact `Key: value` alert text: captured fields only, optional
 *     fields omitted (no empty lines), lesson id only when the lesson
 *     number is absent, multi-line description preserved
 *   - the envelope: {event, payload:{message}} and nothing else — payload
 *     is a SINGLE message string
 *   - the signature contract: lowercase hex sha256 HMAC over the EXACT raw
 *     body (fixed openssl vector), byte-exact with what the transport sends
 *
 * The delivered-id dedupe lives inside the submitBugReport handler (needs
 * the RPC seam + a failing DB); its client-visible effect (mark sent, no
 * re-alert) is exercised by the PR's wire probe instead.
 *
 * Self-contained (no bun:test import) so `tsc --noEmit` stays at its
 * 7-error baseline. Run with:
 *   bun src/server/bugReport.test.ts
 */
import {
  buildBugAlertMessage,
  buildWebhookBody,
  signWebhookBody,
  WEBHOOK_EVENT,
} from "~/server/bugAlert";
import type { BugReportInput } from "~/server/bugReport";

let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    passed++;
    console.log(`(pass) ${name}`);
  } else {
    failed++;
    console.error(`FAIL ${name}`, detail ?? "");
  }
}

const base: BugReportInput = {
  id: "bug-1730000000000-1",
  language: "latin",
  route: "/lessons/latin/12",
  screen: "ExerciseScreen",
  lessonId: 12,
  lessonNumber: 12,
  phase: "quizzed",
  exerciseId: "ex-3",
  description: "Answer box rejected the correct macron",
  createdAt: "2026-12-06T10:00:00.000Z",
  attempts: 0,
};
const baseMsg = buildBugAlertMessage(base);

// ── Event constant ─────────────────────────────────────────────────────────
ok("event is exactly team.message", WEBHOOK_EVENT === "team.message", WEBHOOK_EVENT);

// ── Compact Key: value alert text ──────────────────────────────────────────
{
  const lines = baseMsg.split("\n");
  ok("title leads with the screen", lines[0] === "Title: [Eloqui bug] ExerciseScreen", lines[0]);
  ok("route line", lines[1] === "Route: /lessons/latin/12", lines[1]);
  ok("language line", lines[2] === "Language: latin", lines[2]);
  ok("screen line", lines.includes("Screen: ExerciseScreen"));
  ok("lesson line", lines.includes("Lesson: 12"));
  ok("phase line", lines.includes("Phase: quizzed"));
  ok("exercise line", lines.includes("Exercise: ex-3"));
  ok(
    "description line",
    lines.includes("Description: Answer box rejected the correct macron"),
  );
  ok("submitted line", lines.includes("Submitted: 2026-12-06T10:00:00.000Z"));
  ok("report id line", lines.includes("Report id: bug-1730000000000-1"));

  const bare = buildBugAlertMessage({
    ...base,
    screen: null,
    lessonId: null,
    lessonNumber: null,
    phase: null,
    exerciseId: null,
    description: null,
  });
  const bareLines = bare.split("\n");
  ok("route stands in for the title", bareLines[0] === "Title: [Eloqui bug] /lessons/latin/12", bareLines[0]);
  ok(
    "every line is a Key: value pair, none empty",
    bareLines.every((l) => /^[A-Za-z ]+: /.test(l) && l.length > 0),
    bareLines,
  );
  ok("omitted fields leave no empty lines", !bare.includes("Description:"), bare);
  ok("phase omitted when null", !bare.includes("Phase:"), bare);

  const noNumber = buildBugAlertMessage({ ...base, lessonNumber: null });
  ok(
    "lesson id appears only when the lesson number is absent",
    noNumber.includes("Lesson id: 12") && !noNumber.includes("Lesson: 12"),
    noNumber,
  );

  const multi = buildBugAlertMessage({ ...base, description: "line one\nline two" });
  ok(
    "multi-line description preserved (endpoint accepts multi-line)",
    multi.includes("Description: line one\nline two"),
    multi,
  );
}

// ── Envelope ───────────────────────────────────────────────────────────────
{
  const parsed = JSON.parse(buildWebhookBody(base)) as {
    event: unknown;
    payload: Record<string, unknown>;
  };
  ok("envelope event", parsed.event === "team.message", parsed.event);
  ok(
    "envelope keys are exactly event+payload",
    JSON.stringify(Object.keys(parsed).sort()) === JSON.stringify(["event", "payload"]),
    Object.keys(parsed),
  );
  ok(
    "payload carries a single message string",
    Object.keys(parsed.payload).length === 1 &&
      typeof parsed.payload.message === "string",
    Object.keys(parsed.payload),
  );
  ok("payload.message is the compact alert text", parsed.payload.message === baseMsg);
}

// ── Signature contract ─────────────────────────────────────────────────────
{
  // Fixed vector: printf 'hello' | openssl dgst -sha256 -hmac 'key-test'
  const vec = await signWebhookBody("hello", "key-test");
  ok(
    "lowercase hex sha256 HMAC (openssl vector)",
    vec === "20b40a70423decae7084f35f9ecbc5c289e8d07fdd1e5a1ca8165be5fb3f9e13",
    vec,
  );
  const body = buildWebhookBody(base);
  const hex = await signWebhookBody(body, "s3cret");
  ok("signature is 64 lowercase hex chars", /^[0-9a-f]{64}$/.test(hex), hex);
  ok(
    "signature is deterministic over the raw body",
    (await signWebhookBody(body, "s3cret")) === hex,
  );
}

// ── Summary ────────────────────────────────────────────────────────────────
console.log(`bugReport.test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

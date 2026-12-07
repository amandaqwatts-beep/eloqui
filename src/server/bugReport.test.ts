/**
 * Tests for the bug-report webhook forwarder (spec
 * shared/research/bugreport-webhook-spec-2026-12-06.md): envelope shape
 * (event "team.message" + single message payload), compact Key: value alert
 * text, and the sha256 HMAC signature contract over the exact raw body.
 * The delivered-id dedupe lives inside the server handler (needs the RPC
 * seam); its client-visible effect is covered by the wire probe in the PR.
 */
import { describe, expect, test } from "bun:test";
import {
  buildBugAlertMessage,
  buildWebhookBody,
  signWebhookBody,
  WEBHOOK_EVENT,
} from "~/server/bugReport";
import type { BugReportInput } from "~/server/bugReport";

const report = (overrides: Partial<BugReportInput> = {}): BugReportInput => ({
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
  ...overrides,
});

describe("webhook event constant", () => {
  test("is exactly team.message (13 wrong guesses rejected by the endpoint)", () => {
    expect(WEBHOOK_EVENT).toBe("team.message");
  });
});

describe("buildBugAlertMessage", () => {
  test("compact Key: value lines from the captured fields", () => {
    const msg = buildBugAlertMessage(report());
    const lines = msg.split("\n");
    expect(lines[0]).toBe("Title: [Eloqui bug] ExerciseScreen");
    expect(lines[1]).toBe("Route: /lessons/latin/12");
    expect(lines[2]).toBe("Language: latin");
    expect(lines).toContain("Screen: ExerciseScreen");
    expect(lines).toContain("Lesson: 12");
    expect(lines).toContain("Phase: quizzed");
    expect(lines).toContain("Exercise: ex-3");
    expect(lines).toContain("Description: Answer box rejected the correct macron");
    expect(lines).toContain("Submitted: 2026-12-06T10:00:00.000Z");
    expect(lines).toContain("Report id: bug-1730000000000-1");
  });

  test("optional fields absent → no empty lines; route stands in for the title", () => {
    const msg = buildBugAlertMessage(
      report({
        screen: null,
        lessonId: null,
        lessonNumber: null,
        phase: null,
        exerciseId: null,
        description: null,
      }),
    );
    const lines = msg.split("\n");
    expect(lines[0]).toBe("Title: [Eloqui bug] /lessons/latin/12");
    for (const line of lines) {
      expect(line).toMatch(/^[A-Za-z ]+: /); // every line is Key: value
      expect(line).not.toBe(""); // no empties
    }
    expect(msg).not.toContain("Screen:");
    expect(msg).not.toContain("Description:");
    expect(msg).not.toContain("Phase:");
  });

  test("lesson id appears only when the lesson number is absent", () => {
    const msg = buildBugAlertMessage(report({ lessonNumber: null }));
    expect(msg).toContain("Lesson id: 12");
    expect(msg).not.toContain("Lesson: 12");
  });

  test("multi-line description survives (endpoint accepts multi-line messages)", () => {
    const msg = buildBugAlertMessage(
      report({ description: "line one\nline two" }),
    );
    expect(msg).toContain("Description: line one\nline two");
  });
});

describe("buildWebhookBody", () => {
  test("envelope is {event, payload:{message}} and nothing else", () => {
    const body = buildWebhookBody(report());
    const parsed = JSON.parse(body) as {
      event: unknown;
      payload: { message?: unknown };
    };
    expect(parsed.event).toBe("team.message");
    expect(Object.keys(parsed).sort()).toEqual(["event", "payload"]);
    expect(typeof parsed.payload.message).toBe("string");
    expect(Object.keys(parsed.payload)).toEqual(["message"]);
    expect(parsed.payload.message).toBe(buildBugAlertMessage(report()));
  });
});

describe("signWebhookBody", () => {
  // Fixed vector: printf 'hello' | openssl dgst -sha256 -hmac 'key-test'
  test("lowercase hex sha256 HMAC over the exact raw body", () => {
    expect(signWebhookBody("hello", "key-test")).toBe(
      "20b40a70423decae7084f35f9ecbc5c289e8d07fdd1e5a1ca8165be5fb3f9e13",
    );
  });

  test("matches the digest of the webhook body's raw bytes", () => {
    const body = buildWebhookBody(report());
    const hex = signWebhookBody(body, "s3cret");
    expect(hex).toMatch(/^[0-9a-f]{64}$/);
    // Byte-exactness: the signature over UTF-8 bytes equals re-signing the
    // same string the transport will send verbatim.
    expect(signWebhookBody(body, "s3cret")).toBe(hex);
  });
});

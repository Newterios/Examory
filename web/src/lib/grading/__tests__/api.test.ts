import { describe, expect, it, vi } from "vitest";
import {
  createReviewIdempotencyKey,
  getRisk,
  GradingApiError,
  listRisks,
  submitRiskReview,
} from "../api";
import { DEFAULT_RISK_NOTICE } from "../types";

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...extraHeaders,
    },
  });
}

function problemResponse(status: number, code: string, detail?: string): Response {
  return new Response(
    JSON.stringify({
      type: `urn:examory:problem:${code}`,
      title: code,
      status,
      code,
      detail,
    }),
    {
      status,
      headers: { "Content-Type": "application/problem+json" },
    },
  );
}

describe("grading api client", () => {
  it("calls listRisks with status, course_id, quiz_id, limit, and cursor", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ items: [], next_cursor: null, notice: DEFAULT_RISK_NOTICE }),
      );

    await listRisks(fetcher, {
      status: "open",
      courseId: "c_10",
      quizId: "q_2",
      limit: 20,
      cursor: "cur-1",
    });

    expect(fetcher).toHaveBeenCalledWith(
      "/api/grading/v1/risks?status=open&course_id=c_10&quiz_id=q_2&limit=20&cursor=cur-1",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("extracts ETag header on getRisk and falls back to version when absent", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ id: "r1", version: 3 }, 200, { ETag: '"v3"' }),
      )
      .mockResolvedValueOnce(jsonResponse({ id: "r2", version: 2 }));

    const first = await getRisk(fetcher, "r1");
    expect(first.etag).toBe('"v3"');

    const second = await getRisk(fetcher, "r2");
    expect(second.etag).toBe('"v2"');
  });

  it("sends If-Match, Idempotency-Key, and JSON body on submitRiskReview", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ id: "r1", version: 2, status: "confirmed" }, 200, {
          ETag: '"v2"',
        }),
      );

    const key = createReviewIdempotencyKey("r1");
    expect(key).toMatch(/^[A-Za-z0-9_.:-]{8,128}$/);

    const result = await submitRiskReview(
      fetcher,
      "r1",
      { decision: "confirmed", comment: "Verified fast timing." },
      { ifMatch: '"v1"', idempotencyKey: key },
    );

    expect(result.etag).toBe('"v2"');
    expect(fetcher).toHaveBeenCalledWith(
      "/api/grading/v1/risks/r1/review",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          "If-Match": '"v1"',
          "Idempotency-Key": key,
        }),
        body: JSON.stringify({
          decision: "confirmed",
          comment: "Verified fast timing.",
        }),
      }),
    );
  });

  it.each([
    [403, "forbidden", "You do not have permission to perform this action."],
    [404, "not_found", "This risk signal could not be found."],
    [409, "already_reviewed", "This risk signal has already been reviewed. Reloading the recorded decision."],
    [412, "version_mismatch", "This risk signal was updated elsewhere. Reloading the latest version."],
    [428, "if_match_required", "A version precondition header is required to submit a review. Please reload and try again."],
    [422, "idempotency_key_reused", "Submission key conflict. Please edit your comment or reload and try again."],
    [429, "rate_limited", "Too many requests. Please wait a moment and try again."],
  ])("maps RFC 9457 %i %s error to user message", async (status, code, expected) => {
    const fetcher = vi.fn().mockResolvedValueOnce(problemResponse(status, code));

    await expect(getRisk(fetcher, "r1")).rejects.toMatchObject({
      name: "GradingApiError",
      status,
      code,
      message: expected,
    });
  });

  it("maps network error to GradingApiError with status 0", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new TypeError("Offline"));

    await expect(getRisk(fetcher, "r1")).rejects.toBeInstanceOf(GradingApiError);
  });
});

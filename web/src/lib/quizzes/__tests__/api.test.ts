import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSubmitIdempotencyKey,
  getAttempt,
  getStudentQuiz,
  listAllQuizzes,
  listQuizzes,
  markQuestionShown,
  QuizApiError,
  saveAnswer,
  startAttempt,
  submitAttempt,
} from "../api";
import {
  formatAlmatyDateTime,
  formatCountdown,
  formatDuration,
  sortStudentQuizzes,
} from "../format";
import type { StudentQuizListItem } from "../types";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function problemResponse(status: number, code: string, title = "Error"): Response {
  return new Response(
    JSON.stringify({
      type: `urn:examory:problem:${code}`,
      title,
      status,
      code,
    }),
    {
      status,
      headers: { "Content-Type": "application/problem+json" },
    },
  );
}

function makeQuizItem(
  id: string,
  title: string,
  opensAt: string,
  closesAt: string,
): StudentQuizListItem {
  return {
    id,
    title,
    course_id: "c_se101",
    time_limit_sec: 1200,
    max_attempts: 1,
    assignment: {
      group_id: "g-1",
      opens_at: opensAt,
      closes_at: closesAt,
    },
  };
}

describe("quizzes api client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls listQuizzes with limit and cursor query params", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(jsonResponse({ items: [], next_cursor: null }));

    await listQuizzes(fetcher, { limit: 10, cursor: "abc" });

    expect(fetcher).toHaveBeenCalledWith(
      "/api/quizzes/v1/quizzes?limit=10&cursor=abc",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("loads all pages in listAllQuizzes and sorts open, upcoming, then closed", async () => {
    const page1 = Array.from({ length: 20 }, (_, i) =>
      makeQuizItem(`q-${i + 1}`, `Closed ${i + 1}`, "2026-12-01T09:00:00Z", "2026-12-10T09:00:00Z"),
    );
    const page2 = Array.from({ length: 20 }, (_, i) =>
      makeQuizItem(`q-${i + 21}`, `Upcoming ${i + 1}`, "2027-01-10T09:00:00Z", "2027-01-20T09:00:00Z"),
    );
    const page3 = [
      ...Array.from({ length: 4 }, (_, i) =>
        makeQuizItem(`q-${i + 41}`, `Closed late ${i + 1}`, "2026-12-05T09:00:00Z", "2026-12-12T09:00:00Z"),
      ),
      makeQuizItem("q-45", "Newest Open Quiz", "2026-12-29T09:00:00Z", "2027-01-05T09:00:00Z"),
    ];

    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ items: page1, next_cursor: "q-20" }))
      .mockResolvedValueOnce(jsonResponse({ items: page2, next_cursor: "q-40" }))
      .mockResolvedValueOnce(jsonResponse({ items: page3, next_cursor: null }));

    const result = await listAllQuizzes(fetcher, { pageSize: 20 });
    expect(result.error).toBeNull();
    expect(result.truncated).toBe(false);
    expect(result.items).toHaveLength(45);

    const nowMs = new Date("2026-12-30T12:00:00Z").getTime();
    const sorted = sortStudentQuizzes(result.items, nowMs);
    expect(sorted[0]?.title).toBe("Newest Open Quiz");
    expect(sorted[1]?.title).toContain("Upcoming");
    expect(sorted[44]?.title).toContain("Closed");
  });

  it("returns partial items and error when a subsequent page fails", async () => {
    const page1 = [
      makeQuizItem("q-1", "Quiz 1", "2026-12-20T09:00:00Z", "2027-01-05T09:00:00Z"),
    ];
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ items: page1, next_cursor: "q-1" }))
      .mockResolvedValueOnce(problemResponse(503, "unavailable"));

    const result = await listAllQuizzes(fetcher, { pageSize: 1 });
    expect(result.items).toHaveLength(1);
    expect(result.error).toBeInstanceOf(QuizApiError);
    expect(result.error?.status).toBe(503);
  });

  it("calls getStudentQuiz, startAttempt, getAttempt, and markQuestionShown with exact paths", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id: "q1" }))
      .mockResolvedValueOnce(jsonResponse({ id: "a1" }, 201))
      .mockResolvedValueOnce(jsonResponse({ id: "a1" }))
      .mockResolvedValueOnce(
        jsonResponse({ question_id: "qs1", first_shown_at: "2026-12-26T10:00:00Z" }),
      );

    await getStudentQuiz(fetcher, "q1");
    await startAttempt(fetcher, "q1");
    await getAttempt(fetcher, "a1");
    await markQuestionShown(fetcher, "a1", "qs1");

    expect(fetcher.mock.calls[0]?.[0]).toBe("/api/quizzes/v1/quizzes/q1");
    expect(fetcher.mock.calls[1]?.[0]).toBe("/api/quizzes/v1/quizzes/q1/attempts");
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({ method: "POST" });
    expect(fetcher.mock.calls[2]?.[0]).toBe("/api/quizzes/v1/attempts/a1");
    expect(fetcher.mock.calls[3]?.[0]).toBe("/api/quizzes/v1/attempts/a1/questions/qs1/shown");
    expect(fetcher.mock.calls[3]?.[1]).toMatchObject({ method: "POST" });
  });

  it("sends selected_option_ids on saveAnswer", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        question_id: "qs1",
        saved: true,
        unchanged: false,
        is_change: false,
        saved_at: "2026-12-26T10:00:05Z",
        answers_changed: 1,
      }),
    );

    await saveAnswer(fetcher, "a1", "qs1", ["opt-a", "opt-b"]);

    expect(fetcher).toHaveBeenCalledWith(
      "/api/quizzes/v1/attempts/a1/answers/qs1",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ selected_option_ids: ["opt-a", "opt-b"] }),
      }),
    );
  });

  it("sends Idempotency-Key header on submitAttempt", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        attempt_id: "a1",
        status: "submitted",
        finished_at: "2026-12-26T10:05:00Z",
        score: 4,
        max_score: 5,
      }),
    );

    const key = createSubmitIdempotencyKey("a1");
    expect(key).toMatch(/^[A-Za-z0-9_.:-]{8,128}$/);

    await submitAttempt(fetcher, "a1", key);

    expect(fetcher).toHaveBeenCalledWith(
      "/api/quizzes/v1/attempts/a1/submit",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Idempotency-Key": key,
        }),
      }),
    );
  });

  it.each([
    [409, "time_over", "Time for this attempt has expired."],
    [409, "attempt_finalized", "This attempt has already been finalized."],
    [409, "question_not_shown", "This question must be loaded before saving an answer."],
    [409, "max_attempts_reached", "You have used all available attempts for this quiz."],
    [409, "quiz_closed", "This quiz is already closed."],
    [403, "no_group", "Your account is not assigned to a student group yet. Contact your administrator."],
  ])("maps RFC 9457 %i %s error to user message", async (status, code, expected) => {
    const fetcher = vi.fn().mockResolvedValueOnce(problemResponse(status, code));

    await expect(getAttempt(fetcher, "a1")).rejects.toMatchObject({
      name: "QuizApiError",
      status,
      code,
      message: expected,
    });
  });

  it("maps network failure to QuizApiError with status 0", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new TypeError("Network down"));

    await expect(getStudentQuiz(fetcher, "q1")).rejects.toBeInstanceOf(QuizApiError);
  });
});

describe("quiz formatters", () => {
  it("formats countdown values safely", () => {
    expect(formatCountdown(-5000)).toBe("00:00");
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(59_200)).toBe("01:00");
    expect(formatCountdown(125_000)).toBe("02:05");
    expect(formatCountdown(3_661_000)).toBe("1:01:01");
  });

  it("formats durations cleanly", () => {
    expect(formatDuration(45)).toBe("45 sec");
    expect(formatDuration(1800)).toBe("30 min");
    expect(formatDuration(3600)).toBe("1 h");
    expect(formatDuration(4500)).toBe("1 h 15 min");
  });

  it("formats timestamps in Asia/Almaty with explicit timezone", () => {
    const formatted = formatAlmatyDateTime("2026-12-26T10:00:00Z");
    expect(formatted).toContain("(Asia/Almaty)");
    expect(formatted).toContain("15:00");
  });
});

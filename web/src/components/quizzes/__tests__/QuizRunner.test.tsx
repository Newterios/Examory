import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QuizRunner } from "../QuizRunner";
import type { AttemptView } from "@/lib/quizzes/types";

const fetchWithAuthMock = vi.fn();

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => ({ fetchWithAuth: fetchWithAuthMock }),
}));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function problemResponse(status: number, code: string): Response {
  return new Response(
    JSON.stringify({
      type: `urn:examory:problem:${code}`,
      title: code,
      status,
      code,
    }),
    {
      status,
      headers: { "Content-Type": "application/problem+json" },
    },
  );
}

function makeAttempt(overrides?: Partial<AttemptView>): AttemptView {
  return {
    id: "att-1",
    quiz_id: "quiz-1",
    variant_id: "var-1",
    attempt_no: 1,
    status: "in_progress",
    started_at: "2026-12-26T10:00:00Z",
    deadline_at: "2026-12-26T10:30:00Z",
    finished_at: null,
    remaining_ms: 10 * 60 * 1000,
    server_time: "2026-12-26T10:20:00Z",
    result: null,
    questions: [
      {
        id: "q1",
        index: 0,
        text: "What is 2 + 2?",
        points: 2,
        selection: "single",
        shown: false,
        options: [
          { id: "o1", text: "3" },
          { id: "o2", text: "4" },
        ],
        selected_option_ids: [],
      },
      {
        id: "q2",
        index: 1,
        text: "Select prime numbers",
        points: 3,
        selection: "multiple",
        shown: false,
        options: [
          { id: "p1", text: "2" },
          { id: "p2", text: "3" },
          { id: "p3", text: "4" },
        ],
        selected_option_ids: [],
      },
      {
        id: "q3",
        index: 2,
        text: "Already shown question",
        points: 1,
        selection: "single",
        shown: true,
        options: [
          { id: "s1", text: "Yes" },
          { id: "s2", text: "No" },
        ],
        selected_option_ids: [],
      },
    ],
    ...overrides,
  };
}

describe("QuizRunner", () => {
  beforeEach(() => {
    fetchWithAuthMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("marks unshown questions as shown on view and skips already-shown questions", async () => {
    const user = userEvent.setup();
    fetchWithAuthMock.mockImplementation((url: string) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt()} />);

    await waitFor(() => {
      expect(fetchWithAuthMock).toHaveBeenCalledWith(
        "/api/quizzes/v1/attempts/att-1/questions/q1/shown",
        expect.objectContaining({ method: "POST" }),
      );
    });

    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => {
      expect(fetchWithAuthMock).toHaveBeenCalledWith(
        "/api/quizzes/v1/attempts/att-1/questions/q2/shown",
        expect.objectContaining({ method: "POST" }),
      );
    });

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Already shown question")).toBeInTheDocument();

    const shownCalls = fetchWithAuthMock.mock.calls.filter(([url]) =>
      String(url).endsWith("/shown"),
    );
    expect(shownCalls).toHaveLength(2);
  });

  it("saves single-choice and multiple-choice answers and waits for in-flight shown", async () => {
    const user = userEvent.setup();
    let resolveQ1Shown!: (value: Response) => void;
    const callOrder: string[] = [];

    fetchWithAuthMock.mockImplementation((url: string, init?: RequestInit) => {
      callOrder.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/questions/q1/shown")) {
        return new Promise<Response>((resolve) => {
          resolveQ1Shown = resolve;
        });
      }
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q2", first_shown_at: "2026-12-26T10:20:05Z" }),
        );
      }
      if (url.includes("/answers/")) {
        return Promise.resolve(
          jsonResponse({
            question_id: "q",
            saved: true,
            unchanged: false,
            is_change: false,
            saved_at: "2026-12-26T10:20:06Z",
            answers_changed: 1,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt()} />);

    // Click option before q1 /shown resolves
    await user.click(screen.getByLabelText("4"));
    expect(screen.getByText("Saving...")).toBeInTheDocument();
    expect(callOrder.some((c) => c.includes("/answers/q1"))).toBe(false);

    // Resolve /shown and verify save fires immediately after
    resolveQ1Shown(
      jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:01Z" }),
    );
    await waitFor(() => {
      expect(screen.getByText("Saved")).toBeInTheDocument();
    });
    expect(fetchWithAuthMock).toHaveBeenCalledWith(
      "/api/quizzes/v1/attempts/att-1/answers/q1",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ selected_option_ids: ["o2"] }),
      }),
    );

    // Navigate to multiple-choice question
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByLabelText("2"));
    await user.click(screen.getByLabelText("3"));

    await waitFor(() => {
      expect(fetchWithAuthMock).toHaveBeenCalledWith(
        "/api/quizzes/v1/attempts/att-1/answers/q2",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ selected_option_ids: ["p1", "p2"] }),
        }),
      );
    });
  });

  it("shows Save failed and supports Retry save", async () => {
    const user = userEvent.setup();
    let answerAttempts = 0;

    fetchWithAuthMock.mockImplementation((url: string) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url.includes("/answers/q1")) {
        answerAttempts += 1;
        if (answerAttempts === 1) {
          return Promise.resolve(problemResponse(500, "internal_error"));
        }
        return Promise.resolve(
          jsonResponse({
            question_id: "q1",
            saved: true,
            unchanged: false,
            is_change: false,
            saved_at: "2026-12-26T10:20:05Z",
            answers_changed: 1,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt()} />);
    await user.click(screen.getByLabelText("4"));

    expect(await screen.findByText("Save failed")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry save" }));

    await waitFor(() => {
      expect(screen.getByText("Saved")).toBeInTheDocument();
    });
    expect(answerAttempts).toBe(2);
  });

  it("warns about unanswered questions, reuses Idempotency-Key on retry, and renders result", async () => {
    const user = userEvent.setup();
    const submittedKeys: string[] = [];
    let submitCalls = 0;

    fetchWithAuthMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url.endsWith("/submit")) {
        submitCalls += 1;
        const headers = new Headers(init?.headers);
        submittedKeys.push(headers.get("Idempotency-Key") ?? "");
        if (submitCalls === 1) {
          return Promise.resolve(problemResponse(500, "internal_error"));
        }
        return Promise.resolve(
          jsonResponse({
            attempt_id: "att-1",
            status: "submitted",
            finished_at: "2026-12-26T10:25:00Z",
            score: 5,
            max_score: 6,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt()} />);
    await user.click(screen.getByRole("button", { name: "Submit quiz" }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("3 questions are still unanswered.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Confirm submit" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Confirm submit" }));
    expect(await screen.findByText("Attempt submitted")).toBeInTheDocument();
    expect(screen.getByText("5 / 6")).toBeInTheDocument();

    expect(submittedKeys).toHaveLength(2);
    expect(submittedKeys[0]).toBeTruthy();
    expect(submittedKeys[0]).toBe(submittedKeys[1]);
  });

  it("auto-submits when countdown timer reaches zero", async () => {
    vi.useFakeTimers();

    fetchWithAuthMock.mockImplementation((url: string) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url.endsWith("/submit")) {
        return Promise.resolve(
          jsonResponse({
            attempt_id: "att-1",
            status: "timed_out",
            finished_at: "2026-12-26T10:30:00Z",
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt({ remaining_ms: 1500 })} />);
    expect(screen.getByTestId("quiz-timer")).toHaveTextContent("00:02");
    expect(screen.getByText("Low time")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(fetchWithAuthMock).toHaveBeenCalledWith(
      "/api/quizzes/v1/attempts/att-1/submit",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Idempotency-Key": expect.any(String),
        }),
      }),
    );
    expect(screen.getByText("Attempt time ended")).toBeInTheDocument();
    expect(screen.getByText("Score hidden by instructor")).toBeInTheDocument();
  });

  it("reloads attempt and shows timed-out result on 409 time_over during saveAnswer", async () => {
    fetchWithAuthMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url.includes("/answers/q1")) {
        return Promise.resolve(problemResponse(409, "time_over"));
      }
      if (url === "/api/quizzes/v1/attempts/att-1" && (init?.method ?? "GET") === "GET") {
        return Promise.resolve(
          jsonResponse(
            makeAttempt({
              status: "timed_out",
              finished_at: "2026-12-26T10:30:00Z",
              remaining_ms: 0,
              result: {
                attempt_id: "att-1",
                status: "timed_out",
                finished_at: "2026-12-26T10:30:00Z",
                score: 2,
                max_score: 6,
              },
            }),
          ),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt()} />);
    fireEvent.click(screen.getByLabelText("4"));

    expect(await screen.findByText("Attempt time ended")).toBeInTheDocument();
    expect(screen.getByText("2 / 6")).toBeInTheDocument();
  });
});

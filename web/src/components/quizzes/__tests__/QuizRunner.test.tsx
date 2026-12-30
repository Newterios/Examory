import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
          { id: "o1", text: "1" },
          { id: "o2", text: "2" },
          { id: "o3", text: "3" },
          { id: "o4", text: "4" },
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
          { id: "p3", text: "5" },
          { id: "p4", text: "4" },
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
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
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

  it("syncs countdown timer to server remaining_ms after returning from hidden state", async () => {
    vi.useFakeTimers();
    fetchWithAuthMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url === "/api/quizzes/v1/attempts/att-1" && (init?.method ?? "GET") === "GET") {
        return Promise.resolve(
          jsonResponse(makeAttempt({ remaining_ms: 107_000 })),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    const { rerender } = render(
      <QuizRunner initialAttempt={makeAttempt({ remaining_ms: 120_000 })} />,
    );
    expect(screen.getByTestId("quiz-timer")).toHaveTextContent("02:00");

    // Simulate leaving page for 13 s and returning with fresh server remaining_ms = 107000
    await act(async () => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "hidden",
      });
      document.dispatchEvent(new Event("visibilitychange"));
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId("quiz-timer")).toHaveTextContent("01:47");

    // Also verify updated prop on same attempt.id updates remaining_ms
    await act(async () => {
      rerender(<QuizRunner initialAttempt={makeAttempt({ remaining_ms: 95_000 })} />);
    });
    expect(screen.getByTestId("quiz-timer")).toHaveTextContent("01:35");
  });

  it("ignores system clock jumping forward 31 minutes without submitting", async () => {
    vi.useFakeTimers();
    const baseTime = new Date("2026-12-26T10:20:00Z").getTime();
    vi.setSystemTime(baseTime);

    fetchWithAuthMock.mockImplementation((url: string) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt({ remaining_ms: 120_000 })} />);
    expect(screen.getByTestId("quiz-timer")).toHaveTextContent("02:00");

    await act(async () => {
      vi.setSystemTime(baseTime + 31 * 60 * 1000);
      await vi.advanceTimersByTimeAsync(1_000);
    });

    const submitCalls = fetchWithAuthMock.mock.calls.filter(([url]) =>
      String(url).endsWith("/submit"),
    );
    expect(submitCalls).toHaveLength(0);
    expect(screen.getByTestId("quiz-timer")).toHaveTextContent("01:59");
  });

  it("debounces arrow-key single choice changes A to D into one save and shows Not saved yet", async () => {
    vi.useFakeTimers();
    fetchWithAuthMock.mockImplementation((url: string) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url.includes("/answers/")) {
        return Promise.resolve(
          jsonResponse({
            question_id: "q1",
            saved: true,
            unchanged: false,
            is_change: false,
            saved_at: "2026-12-26T10:20:06Z",
            answers_changed: 0,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt()} />);

    // Rapidly move selection A -> B -> C -> D within debounce window
    fireEvent.click(screen.getByLabelText("1"));
    expect(screen.getByText("Not saved yet")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    fireEvent.click(screen.getByLabelText("2"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    fireEvent.click(screen.getByLabelText("3"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    fireEvent.click(screen.getByLabelText("4"));

    // No PUT fired before 800 ms settle delay
    expect(
      fetchWithAuthMock.mock.calls.filter(([u]) => String(u).includes("/answers/")),
    ).toHaveLength(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });

    const answerCalls = fetchWithAuthMock.mock.calls.filter(([u]) =>
      String(u).includes("/answers/"),
    );
    expect(answerCalls).toHaveLength(1);
    expect(answerCalls[0]?.[1]?.body).toBe(JSON.stringify({ selected_option_ids: ["o4"] }));
    expect(screen.getByText("Saved")).toBeInTheDocument();
  });

  it("debounces three checkbox selections into one save and flushes immediately on Next or pagehide", async () => {
    vi.useFakeTimers();
    fetchWithAuthMock.mockImplementation((url: string) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q", first_shown_at: "2026-12-26T10:20:00Z" }),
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
            answers_changed: 0,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt()} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    fireEvent.click(screen.getByLabelText("2"));
    fireEvent.click(screen.getByLabelText("3"));
    fireEvent.click(screen.getByLabelText("5"));
    expect(screen.getByText("Not saved yet")).toBeInTheDocument();

    expect(
      fetchWithAuthMock.mock.calls.filter(([u]) => String(u).includes("/answers/q2")),
    ).toHaveLength(0);

    // Flush immediately on pagehide
    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
      await Promise.resolve();
      await Promise.resolve();
    });

    const answerCalls = fetchWithAuthMock.mock.calls.filter(([u]) =>
      String(u).includes("/answers/q2"),
    );
    expect(answerCalls).toHaveLength(1);
    expect(answerCalls[0]?.[1]?.body).toBe(
      JSON.stringify({ selected_option_ids: ["p1", "p2", "p3"] }),
    );
  });

  it("prevents clearing the last selected checkbox and shows a hint", async () => {
    vi.useFakeTimers();
    fetchWithAuthMock.mockImplementation((url: string) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url.includes("/answers/")) {
        return Promise.resolve(
          jsonResponse({
            question_id: "q2",
            saved: true,
            unchanged: false,
            is_change: false,
            saved_at: "2026-12-26T10:20:06Z",
            answers_changed: 0,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <QuizRunner
        initialAttempt={makeAttempt({
          questions: makeAttempt().questions.map((q) =>
            q.id === "q2" ? { ...q, selected_option_ids: ["p1"] } : q,
          ),
        })}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const box = screen.getByLabelText("2") as HTMLInputElement;
    expect(box.checked).toBe(true);

    fireEvent.click(box);
    expect(box.checked).toBe(true);
    expect(
      screen.getByText(/at least one option must stay selected/i),
    ).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(
      fetchWithAuthMock.mock.calls.filter(([u]) => String(u).includes("/answers/q2")),
    ).toHaveLength(0);
  });

  it("waits for in-flight shown before saving after debounce settles", async () => {
    vi.useFakeTimers();
    let resolveQ1Shown!: (value: Response) => void;
    const callOrder: string[] = [];

    fetchWithAuthMock.mockImplementation((url: string, init?: RequestInit) => {
      callOrder.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/questions/q1/shown")) {
        return new Promise<Response>((resolve) => {
          resolveQ1Shown = resolve;
        });
      }
      if (url.includes("/answers/")) {
        return Promise.resolve(
          jsonResponse({
            question_id: "q1",
            saved: true,
            unchanged: false,
            is_change: false,
            saved_at: "2026-12-26T10:20:06Z",
            answers_changed: 0,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt()} />);
    fireEvent.click(screen.getByLabelText("4"));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(screen.getByText("Saving...")).toBeInTheDocument();
    expect(callOrder.some((c) => c.includes("/answers/q1"))).toBe(false);

    await act(async () => {
      resolveQ1Shown(
        jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:01Z" }),
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Saved")).toBeInTheDocument();
    expect(callOrder.some((c) => c.includes("/answers/q1"))).toBe(true);
  });

  it("blocks submit dialog when an answer fails with 500 until retried or explicitly confirmed without it", async () => {
    const user = userEvent.setup();
    fetchWithAuthMock.mockImplementation((url: string) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url.includes("/answers/q1")) {
        return Promise.resolve(problemResponse(500, "internal_error"));
      }
      if (url.endsWith("/submit")) {
        return Promise.resolve(
          jsonResponse({
            attempt_id: "att-1",
            status: "submitted",
            finished_at: "2026-12-26T10:25:00Z",
            score: 0,
            max_score: 6,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt()} />);
    await user.click(screen.getByLabelText("4"));
    await user.click(screen.getByRole("button", { name: "Submit quiz" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    await waitFor(() => {
      expect(within(dialog).getByText(/Question 1:/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Confirm submit" })).toBeDisabled();
    });

    // Server-confirmed count must be 0, not 1
    expect(dialog).toHaveTextContent("0 of 3 answers saved on the server");

    // Link jumps straight to Question 1
    await user.click(screen.getByRole("button", { name: /Go to question 1/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("What is 2 + 2?")).toBeInTheDocument();

    // Re-open dialog, explicitly opt to submit without unsaved answers
    await user.click(screen.getByRole("button", { name: "Submit quiz" }));
    await waitFor(() => {
      expect(screen.getByRole("checkbox", { name: /Submit without these answers/i })).toBeInTheDocument();
    });
    await user.click(
      screen.getByRole("checkbox", { name: /Submit without these answers/i }),
    );
    expect(screen.getByRole("button", { name: "Confirm submit" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Confirm submit" }));
    expect(await screen.findByText("Attempt submitted")).toBeInTheDocument();
    expect(
      screen.queryByText("Your answers have been recorded and finalized."),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/not confirmed on the server/i)).toBeInTheDocument();
  });

  it("asks the server at zero and continues if server still reports time remaining", async () => {
    vi.useFakeTimers();
    fetchWithAuthMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url === "/api/quizzes/v1/attempts/att-1" && (init?.method ?? "GET") === "GET") {
        return Promise.resolve(jsonResponse(makeAttempt({ remaining_ms: 30_000 })));
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt({ remaining_ms: 1_000 })} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_500);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      fetchWithAuthMock.mock.calls.filter(([u]) => String(u).endsWith("/submit")),
    ).toHaveLength(0);
    expect(screen.getByTestId("quiz-timer")).toHaveTextContent("00:30");
  });

  it("asks server at zero, waits up to 1.5s for running save, then auto-submits", async () => {
    vi.useFakeTimers();
    let resolveSave!: (value: Response) => void;
    const events: string[] = [];

    fetchWithAuthMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url.includes("/answers/q1")) {
        events.push("save_start");
        return new Promise<Response>((resolve) => {
          resolveSave = resolve;
        });
      }
      if (url === "/api/quizzes/v1/attempts/att-1" && (init?.method ?? "GET") === "GET") {
        events.push("check_server");
        return Promise.resolve(jsonResponse(makeAttempt({ remaining_ms: 0 })));
      }
      if (url.endsWith("/submit")) {
        events.push("submit");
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

    render(<QuizRunner initialAttempt={makeAttempt({ remaining_ms: 1_200 })} />);
    fireEvent.click(screen.getByLabelText("4"));

    // Timer hits 0 at 1200 ms -> checks server -> flushes pending save -> waits up to 1.5s before submit
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_500);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(events).toContain("check_server");
    expect(events).toContain("save_start");
    expect(events).not.toContain("submit");

    // Advance past 1.5s grace wait -> submits even if save is still running
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_600);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(events).toContain("submit");
    expect(screen.getByText("Attempt time ended")).toBeInTheDocument();

    resolveSave(
      jsonResponse({
        question_id: "q1",
        saved: true,
        unchanged: false,
        is_change: false,
        saved_at: "2026-12-26T10:30:01Z",
        answers_changed: 0,
      }),
    );
  });

  it("reloads attempt and shows timed-out result on 409 time_over during saveAnswer", async () => {
    vi.useFakeTimers();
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

    await act(async () => {
      await vi.advanceTimersByTimeAsync(850);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Attempt time ended")).toBeInTheDocument();
    expect(screen.getByText("2 / 6")).toBeInTheDocument();
  });

  it("does not storm GET requests when server check fails at timer zero and retries on button or online", async () => {
    vi.useFakeTimers();
    let getCalls = 0;
    let submitCalls = 0;

    fetchWithAuthMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url === "/api/quizzes/v1/attempts/att-1" && (init?.method ?? "GET") === "GET") {
        getCalls += 1;
        if (getCalls === 1) {
          return Promise.resolve(problemResponse(503, "service_unavailable"));
        }
        return Promise.resolve(jsonResponse(makeAttempt({ remaining_ms: 0 })));
      }
      if (url.endsWith("/submit")) {
        submitCalls += 1;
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

    render(<QuizRunner initialAttempt={makeAttempt({ remaining_ms: 1_000 })} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_500);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(getCalls).toBe(1);
    expect(submitCalls).toBe(0);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Could not confirm remaining time/i,
    );

    // Advance 5 more seconds: must NOT retry every 500 ms
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
      await Promise.resolve();
    });
    expect(getCalls).toBe(1);
    expect(submitCalls).toBe(0);

    // Explicit Retry sync triggers a fresh check and submits once server confirms time is over
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry sync" }));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getCalls).toBe(2);
    expect(submitCalls).toBe(1);
    expect(screen.getByText("Attempt time ended")).toBeInTheDocument();
  });

  it("retries timer-zero server check once when online event fires after failure", async () => {
    vi.useFakeTimers();
    let getCalls = 0;

    fetchWithAuthMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/shown")) {
        return Promise.resolve(
          jsonResponse({ question_id: "q1", first_shown_at: "2026-12-26T10:20:00Z" }),
        );
      }
      if (url === "/api/quizzes/v1/attempts/att-1" && (init?.method ?? "GET") === "GET") {
        getCalls += 1;
        if (getCalls === 1) {
          return Promise.reject(new TypeError("Offline"));
        }
        return Promise.resolve(jsonResponse(makeAttempt({ remaining_ms: 15_000 })));
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<QuizRunner initialAttempt={makeAttempt({ remaining_ms: 1_000 })} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
      await Promise.resolve();
    });
    expect(getCalls).toBe(1);

    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getCalls).toBe(2);
    expect(screen.getByTestId("quiz-timer")).toHaveTextContent("00:15");
  });
});

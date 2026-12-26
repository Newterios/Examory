import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QuizStartCard } from "../QuizStartCard";
import type { StudentQuiz } from "@/lib/quizzes/types";

const pushMock = vi.fn();
const fetchWithAuthMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => ({ fetchWithAuth: fetchWithAuthMock }),
}));

const baseQuiz: StudentQuiz = {
  id: "quiz-1",
  title: "Midterm Quiz",
  course_id: "c_se101",
  time_limit_sec: 1800,
  max_attempts: 2,
  question_count: 10,
  assignment: {
    group_id: "g-1",
    opens_at: "2026-12-20T09:00:00Z",
    closes_at: "2026-12-30T18:00:00Z",
  },
  attempts_used: 0,
  active_attempt_id: null,
};

const OPEN_NOW_MS = new Date("2026-12-26T10:00:00Z").getTime();

describe("QuizStartCard", () => {
  beforeEach(() => {
    pushMock.mockReset();
    fetchWithAuthMock.mockReset();
  });

  it("starts a new attempt and navigates to /attempts/[id]", async () => {
    const user = userEvent.setup();
    fetchWithAuthMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "att-new" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(
      <QuizStartCard
        quiz={baseQuiz}
        onReload={vi.fn().mockResolvedValue(undefined)}
        nowMs={OPEN_NOW_MS}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Start attempt" }));

    await waitFor(() => {
      expect(fetchWithAuthMock).toHaveBeenCalledWith(
        "/api/quizzes/v1/quizzes/quiz-1/attempts",
        expect.objectContaining({ method: "POST" }),
      );
      expect(pushMock).toHaveBeenCalledWith("/attempts/att-new");
    });
  });

  it("shows Resume attempt link when active_attempt_id is present", () => {
    render(
      <QuizStartCard
        quiz={{ ...baseQuiz, attempts_used: 1, active_attempt_id: "att-active" }}
        onReload={vi.fn().mockResolvedValue(undefined)}
        nowMs={OPEN_NOW_MS}
      />,
    );

    const link = screen.getByRole("link", { name: "Resume attempt" });
    expect(link).toHaveAttribute("href", "/attempts/att-active");
  });

  it("disables Start attempt when attempts are exhausted", () => {
    render(
      <QuizStartCard
        quiz={{ ...baseQuiz, attempts_used: 2, max_attempts: 2 }}
        onReload={vi.fn().mockResolvedValue(undefined)}
        nowMs={OPEN_NOW_MS}
      />,
    );

    expect(screen.getByRole("button", { name: "Start attempt" })).toBeDisabled();
    expect(
      screen.getByText("You have used all available attempts for this quiz."),
    ).toBeInTheDocument();
  });

  it("disables Start attempt when quiz window is closed", () => {
    render(
      <QuizStartCard
        quiz={baseQuiz}
        onReload={vi.fn().mockResolvedValue(undefined)}
        nowMs={new Date("2027-01-05T10:00:00Z").getTime()}
      />,
    );

    expect(screen.getByRole("button", { name: "Start attempt" })).toBeDisabled();
    expect(screen.getByText(/Closed on /)).toBeInTheDocument();
  });
});

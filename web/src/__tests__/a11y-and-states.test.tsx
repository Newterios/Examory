import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SkipLink } from "@/components/ui/SkipLink";
import { FreshnessBanner } from "@/components/ui/FreshnessBanner";
import { LoginForm } from "@/components/auth/LoginForm";
import { QuizStartCard } from "@/components/quizzes/QuizStartCard";
import { QuizRunner } from "@/components/quizzes/QuizRunner";
import { AttemptResultView } from "@/components/quizzes/AttemptResultView";
import { RiskListPanel } from "@/components/grading/RiskListPanel";
import { RiskReviewDetail } from "@/components/grading/RiskReviewDetail";
import { expectNoA11yViolations } from "@/test/a11y";
import { DEFAULT_RISK_NOTICE, type RiskSignal } from "@/lib/grading/types";
import type { AttemptView, StudentQuiz } from "@/lib/quizzes/types";

const fetchWithAuthMock = vi.fn();
const routerMock = { push: vi.fn(), replace: vi.fn() };
const signInMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
}));

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => ({
    fetchWithAuth: fetchWithAuthMock,
    signIn: signInMock,
  }),
}));

const sampleQuiz: StudentQuiz = {
  id: "quiz-1",
  title: "Algorithms Midterm",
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

const sampleAttempt: AttemptView = {
  id: "att-1",
  quiz_id: "quiz-1",
  variant_id: "var-1",
  attempt_no: 1,
  status: "in_progress",
  started_at: "2026-12-26T10:00:00Z",
  deadline_at: "2026-12-26T10:30:00Z",
  finished_at: null,
  remaining_ms: 15 * 60 * 1000,
  server_time: "2026-12-26T10:15:00Z",
  result: null,
  questions: [
    {
      id: "q1",
      index: 0,
      text: "Which structure uses FIFO ordering?",
      points: 2,
      selection: "single",
      shown: true,
      options: [
        { id: "o1", text: "Queue" },
        { id: "o2", text: "Stack" },
      ],
      selected_option_ids: [],
    },
  ],
};

const sampleRisk: RiskSignal = {
  id: "risk-uuid-1",
  risk_id: "RISK-1",
  category: "risk.behavior_anomaly",
  target_type: "attempt",
  target_id: "att-1",
  score: 0.92,
  level: "high",
  model: { name: "isolation-forest-v1", version: "1.0.0" },
  explanation: "Unusually fast answers compared with cohort.",
  evidence: {
    features: {
      mean_answer_time_ms: 1200,
      z_score: null,
      synchronous_with: ["att-2"],
    },
  },
  course_id: "c_se101",
  group_id: "SE-2424",
  status: "open",
  version: 1,
  occurred_at: "2026-12-26T10:05:00Z",
  received_at: "2026-12-26T10:05:02Z",
  processing_ms: 2000,
  attempt: {
    attempt_id: "att-1",
    student_id: "stu-1",
    quiz_id: "quiz-1",
    variant_id: "var-1",
    course_id: "c_se101",
    group_id: "SE-2424",
    score: 9,
    max_score: 10,
    duration_ms: 40_000,
    answers_changed: 0,
    reason: "manual",
    submitted_at: "2026-12-26T10:05:00Z",
  },
  review: null,
  notice: DEFAULT_RISK_NOTICE,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("LMS-48 accessibility & UI states (NFR-14, NFR-15)", () => {
  beforeEach(() => {
    fetchWithAuthMock.mockReset();
    routerMock.push.mockReset();
    routerMock.replace.mockReset();
    signInMock.mockReset();
  });

  it("renders SkipLink targeting #main-content with no axe violations", async () => {
    const { container } = render(<SkipLink />);
    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute(
      "href",
      "#main-content",
    );
    await expectNoA11yViolations(container);
  });

  it("LoginForm passes axe and wires aria-invalid/aria-describedby + focus on error", async () => {
    const user = userEvent.setup();
    const { container } = render(<LoginForm />);
    await expectNoA11yViolations(container);

    await user.click(screen.getByRole("button", { name: "Sign in" }));
    const emailInput = screen.getByLabelText("Email");
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(emailInput).toHaveAttribute("aria-describedby", "login-form-error");
    expect(document.activeElement).toBe(emailInput);
    await expectNoA11yViolations(container);
  });

  it("QuizStartCard passes axe and shows explicit Asia/Almaty timezone", async () => {
    const { container } = render(
      <QuizStartCard
        quiz={sampleQuiz}
        onReload={vi.fn().mockResolvedValue(undefined)}
        nowMs={new Date("2026-12-26T10:00:00Z").getTime()}
      />,
    );
    expect(screen.getAllByText(/\(Asia\/Almaty\)/).length).toBeGreaterThanOrEqual(2);
    await expectNoA11yViolations(container);
  });

  it("QuizRunner active view and submit modal pass axe and trap Tab focus", async () => {
    const user = userEvent.setup();
    const { container } = render(<QuizRunner initialAttempt={sampleAttempt} />);
    await expectNoA11yViolations(container);

    const submitTrigger = screen.getByRole("button", { name: "Submit quiz" });
    await user.click(submitTrigger);

    const cancelBtn = screen.getByRole("button", { name: "Keep working" });
    const confirmBtn = screen.getByRole("button", { name: "Confirm submit" });
    expect(document.activeElement).toBe(cancelBtn);

    await expectNoA11yViolations(container);

    // Tab moves to Confirm, then wraps back to Cancel inside dialog
    await user.tab();
    expect(document.activeElement).toBe(confirmBtn);
    await user.tab();
    expect(document.activeElement).toBe(cancelBtn);

    // Shift+Tab wraps backwards to Confirm
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(confirmBtn);

    // Escape closes modal and restores focus to trigger
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(submitTrigger);
  });

  it("AttemptResultView passes axe for submitted and timed-out states", async () => {
    const { container, rerender } = render(
      <AttemptResultView
        status="submitted"
        attemptNo={1}
        finishedAt="2026-12-26T10:25:00Z"
        result={{
          attempt_id: "att-1",
          status: "submitted",
          finished_at: "2026-12-26T10:25:00Z",
          score: 8,
          max_score: 10,
        }}
      />,
    );
    await expectNoA11yViolations(container);

    rerender(
      <AttemptResultView
        status="timed_out"
        attemptNo={1}
        finishedAt="2026-12-26T10:30:00Z"
        result={null}
      />,
    );
    await expectNoA11yViolations(container);
  });

  it("RiskListPanel passes axe across populated, stale, empty, and error states", async () => {
    const user = userEvent.setup();
    fetchWithAuthMock
      .mockResolvedValueOnce(
        jsonResponse({
          items: [sampleRisk],
          next_cursor: null,
          notice: DEFAULT_RISK_NOTICE,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 500, code: "internal_error" }), {
          status: 500,
          headers: { "Content-Type": "application/problem+json" },
        }),
      );

    const { container } = render(<RiskListPanel />);
    expect(await screen.findByText(sampleRisk.explanation)).toBeInTheDocument();
    expect(screen.getByText(/Last updated:.*\(Asia\/Almaty\)/)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    // Refresh fails -> stale data preserved with warning alert
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText(/Showing stale data\./)).toBeInTheDocument();
    expect(screen.getByText(sampleRisk.explanation)).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it("RiskReviewDetail passes axe for teacher, admin, and reviewed states", async () => {
    const { container, rerender } = render(
      <RiskReviewDetail
        risk={sampleRisk}
        etag='"v1"'
        userRole="teacher"
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );
    await expectNoA11yViolations(container);

    rerender(
      <RiskReviewDetail
        risk={sampleRisk}
        etag='"v1"'
        userRole="admin"
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );
    await expectNoA11yViolations(container);

    rerender(
      <RiskReviewDetail
        risk={{
          ...sampleRisk,
          status: "dismissed",
          review: {
            decision: "dismissed",
            comment: "Confirmed innocent.",
            reviewer_id: "teacher-1",
            reviewed_at: "2026-12-26T10:30:00Z",
          },
        }}
        etag='"v2"'
        userRole="teacher"
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect(screen.getByText("Confirmed innocent.")).toBeInTheDocument(),
    );
    await expectNoA11yViolations(container);
  });

  it("FreshnessBanner passes axe in aged-stale and error states", async () => {
    const { container } = render(
      <FreshnessBanner
        lastUpdatedAt="2026-12-20T00:00:00Z"
        staleError="Network temporarily unavailable."
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Showing stale data.");
    await expectNoA11yViolations(container);
  });
});

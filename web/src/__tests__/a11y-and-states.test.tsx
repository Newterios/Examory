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
import LoginPage from "@/app/login/page";
import DashboardPage from "@/app/dashboard/page";
import QuizDetailPage from "@/app/quizzes/[quizId]/page";
import AttemptPage from "@/app/attempts/[attemptId]/page";
import RisksPage from "@/app/risks/page";
import RiskDetailPage from "@/app/risks/[riskId]/page";
import { AuthApiError } from "@/lib/auth/api";
import type { AuthUser } from "@/lib/auth/types";
import { expectNoA11yViolations } from "@/test/a11y";
import { DEFAULT_RISK_NOTICE, type RiskSignal } from "@/lib/grading/types";
import type { AttemptView, StudentQuiz } from "@/lib/quizzes/types";

const fetchWithAuthMock = vi.fn();
const routerMock = { push: vi.fn(), replace: vi.fn() };
const signInMock = vi.fn();
const paramsMock = { quizId: "quiz-1", attemptId: "att-1", riskId: "risk-uuid-1" };

const studentUser: AuthUser = {
  id: "01950000-0000-7000-8000-000000000001",
  email: "student@astanait.edu.kz",
  display_name: "Әсем Қасымова",
  role: "student",
  status: "active",
  group_id: null,
  created_at: "2026-12-01T00:00:00Z",
};

const teacherUser: AuthUser = {
  ...studentUser,
  id: "01950000-0000-7000-8000-000000000002",
  email: "teacher@astanait.edu.kz",
  display_name: "Teacher One",
  role: "teacher",
};

const authState = {
  user: studentUser as AuthUser | null,
  accessToken: "tok-1" as string | null,
  isInitializing: false,
  connectionError: null as string | null,
  bootstrapError: null as string | null,
  signIn: signInMock,
  signOut: vi.fn(),
  refresh: vi.fn(),
  retrySession: vi.fn(),
  fetchWithAuth: fetchWithAuthMock,
};

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  useParams: () => paramsMock,
}));

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => authState,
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
    {
      id: "q2",
      index: 1,
      text: "Which structure uses LIFO ordering?",
      points: 2,
      selection: "single",
      shown: true,
      options: [
        { id: "o3", text: "Stack" },
        { id: "o4", text: "Queue" },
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

describe("LMS-48 accessibility & UI states", () => {
  beforeEach(() => {
    fetchWithAuthMock.mockReset();
    routerMock.push.mockReset();
    routerMock.replace.mockReset();
    signInMock.mockReset();
    authState.user = { ...studentUser };
    authState.isInitializing = false;
    authState.connectionError = null;
    authState.bootstrapError = null;
  });

  it("renders SkipLink targeting #main-content with no axe violations", async () => {
    const { container } = render(<SkipLink />);
    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute(
      "href",
      "#main-content",
    );
    await expectNoA11yViolations(container);
  });

  it("LoginForm marks aria-invalid on validation and 401 credentials, not on network/429/5xx", async () => {
    const user = userEvent.setup();
    const { container } = render(<LoginForm />);
    await expectNoA11yViolations(container);

    await user.click(screen.getByRole("button", { name: "Sign in" }));
    const emailInput = screen.getByLabelText("Email");
    const passwordInput = screen.getByLabelText("Password");
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(emailInput).toHaveAttribute("aria-describedby", "login-form-error");
    expect(document.activeElement).toBe(emailInput);
    await expectNoA11yViolations(container);

    await user.type(emailInput, "student@astanait.edu.kz");
    await user.type(passwordInput, "secret");

    signInMock.mockRejectedValueOnce(new AuthApiError("Rate limited", 429));
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Rate limited");
    expect(passwordInput).toHaveValue("");
    expect(emailInput).toHaveAttribute("aria-invalid", "false");
    expect(passwordInput).toHaveAttribute("aria-invalid", "false");

    await user.type(passwordInput, "secret");
    signInMock.mockRejectedValueOnce(new AuthApiError("Incorrect credentials", 401, { code: "invalid_credentials" }));
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect credentials");
    expect(passwordInput).toHaveValue("");
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(passwordInput).toHaveAttribute("aria-invalid", "true");
  });

  it("QuizStartCard passes axe and shows explicit Asia/Almaty timezone", async () => {
    const { container } = render(
      <QuizStartCard
        quiz={sampleQuiz}
        onReload={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    expect(screen.getAllByText(/\(Asia\/Almaty\)/).length).toBeGreaterThanOrEqual(2);
    await expectNoA11yViolations(container);
  });

  it("QuizRunner moves focus on Next/Previous and traps Tab focus in submit modal", async () => {
    const user = userEvent.setup();
    const { container } = render(<QuizRunner initialAttempt={sampleAttempt} />);
    await expectNoA11yViolations(container);

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Which structure uses LIFO ordering?")).toBeInTheDocument();
    expect(document.activeElement?.tagName).toBe("SECTION");

    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText("Which structure uses FIFO ordering?")).toBeInTheDocument();
    expect(document.activeElement?.tagName).toBe("SECTION");

    const submitTrigger = screen.getByRole("button", { name: "Submit quiz" });
    await user.click(submitTrigger);

    const cancelBtn = screen.getByRole("button", { name: "Keep working" });
    const confirmBtn = screen.getByRole("button", { name: "Confirm submit" });
    expect(document.activeElement).toBe(cancelBtn);

    await expectNoA11yViolations(container);

    await user.tab();
    expect(document.activeElement).toBe(confirmBtn);
    await user.tab();
    expect(document.activeElement).toBe(cancelBtn);

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(confirmBtn);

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
      // 1. Populated
      .mockResolvedValueOnce(
        jsonResponse({
          items: [sampleRisk],
          next_cursor: null,
          notice: DEFAULT_RISK_NOTICE,
        }),
      )
      // 2. Refresh fails -> stale
      .mockResolvedValueOnce(problemResponse(500, "internal_error"))
      // 3. Switch filter to Confirmed -> empty
      .mockResolvedValueOnce(
        jsonResponse({
          items: [],
          next_cursor: null,
          notice: DEFAULT_RISK_NOTICE,
        }),
      )
      // 4. Switch filter to Dismissed -> initial filter error
      .mockResolvedValueOnce(problemResponse(500, "internal_error"));

    const { container } = render(<RiskListPanel />);
    expect(await screen.findByText(sampleRisk.explanation)).toBeInTheDocument();
    expect(screen.getByText(/Last updated:.*\(Asia\/Almaty\)/)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    // Stale
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText(/Showing stale data\./)).toBeInTheDocument();
    expect(screen.getByText(sampleRisk.explanation)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    // Empty
    await user.click(screen.getByRole("button", { name: "Confirmed" }));
    expect(await screen.findByText("No matching risk signals")).toBeInTheDocument();
    await expectNoA11yViolations(container);

    // Error
    await user.click(screen.getByRole("button", { name: "Dismissed" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it("RiskReviewDetail passes axe for teacher open, admin refusal, and reviewed states", async () => {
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
    expect(screen.getByText(/Access restricted/i)).toBeInTheDocument();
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
    const { container, rerender } = render(
      <FreshnessBanner
        lastUpdatedAt="2026-12-20T00:00:00Z"
        staleError={null}
      />,
    );
    expect(await screen.findByText(/Data may be stale/i)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    rerender(
      <FreshnessBanner
        lastUpdatedAt="2026-12-20T00:00:00Z"
        staleError="Network temporarily unavailable."
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Showing stale data.");
    await expectNoA11yViolations(container);
  });

  it("renders all 6 app pages in loading and error states with no axe violations and no role=status on main", async () => {
    // 1. /login loading & error
    authState.user = null;
    authState.isInitializing = true;
    let view = render(<LoginPage />);
    expect(screen.getByRole("main")).not.toHaveAttribute("role", "status");
    await expectNoA11yViolations(view.container);
    view.unmount();

    authState.isInitializing = false;
    authState.bootstrapError = "Cannot reach the server. Please try again.";
    view = render(<LoginPage />);
    expect(screen.getByRole("alert")).toHaveTextContent("Cannot reach the server");
    await expectNoA11yViolations(view.container);
    view.unmount();

    // 2. /dashboard loading & error
    authState.user = null;
    authState.bootstrapError = null;
    authState.isInitializing = true;
    view = render(<DashboardPage />);
    expect(screen.getByRole("main")).not.toHaveAttribute("role", "status");
    expect(screen.getByRole("status")).toHaveTextContent(/Loading session/i);
    await expectNoA11yViolations(view.container);
    view.unmount();

    authState.isInitializing = false;
    authState.bootstrapError = "Cannot reach the server. Please try again.";
    view = render(<DashboardPage />);
    expect(screen.getByRole("alert")).toHaveTextContent("Cannot reach the server");
    await expectNoA11yViolations(view.container);
    view.unmount();

    // 3. /quizzes/[quizId] loading & error
    authState.bootstrapError = null;
    authState.user = { ...studentUser };
    authState.isInitializing = true;
    view = render(<QuizDetailPage />);
    await expectNoA11yViolations(view.container);
    view.unmount();

    authState.isInitializing = false;
    fetchWithAuthMock.mockResolvedValueOnce(problemResponse(500, "internal_error"));
    view = render(<QuizDetailPage />);
    expect(await screen.findByText("Unable to open quiz")).toBeInTheDocument();
    await expectNoA11yViolations(view.container);
    view.unmount();

    // 4. /attempts/[attemptId] loading & error
    authState.isInitializing = true;
    view = render(<AttemptPage />);
    await expectNoA11yViolations(view.container);
    view.unmount();

    authState.isInitializing = false;
    fetchWithAuthMock.mockResolvedValueOnce(problemResponse(500, "internal_error"));
    view = render(<AttemptPage />);
    expect(await screen.findByText("Unable to open attempt")).toBeInTheDocument();
    await expectNoA11yViolations(view.container);
    view.unmount();

    // 5. /risks loading & error
    authState.user = { ...teacherUser };
    authState.isInitializing = true;
    view = render(<RisksPage />);
    await expectNoA11yViolations(view.container);
    view.unmount();

    authState.isInitializing = false;
    fetchWithAuthMock.mockResolvedValueOnce(problemResponse(500, "internal_error"));
    view = render(<RisksPage />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await expectNoA11yViolations(view.container);
    view.unmount();

    // 6. /risks/[riskId] loading & error
    authState.isInitializing = true;
    view = render(<RiskDetailPage />);
    await expectNoA11yViolations(view.container);
    view.unmount();

    authState.isInitializing = false;
    fetchWithAuthMock.mockResolvedValueOnce(problemResponse(500, "internal_error"));
    view = render(<RiskDetailPage />);
    expect(await screen.findByText("Unable to open risk signal")).toBeInTheDocument();
    await expectNoA11yViolations(view.container);
    view.unmount();
  });
});

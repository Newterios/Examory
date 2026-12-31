import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AttemptPage from "@/app/attempts/[attemptId]/page";
import DashboardPage from "@/app/dashboard/page";
import QuizDetailPage from "@/app/quizzes/[quizId]/page";
import type { AuthUser } from "@/lib/auth/types";
import type { AttemptView, StudentQuizListItem } from "@/lib/quizzes/types";

const replaceMock = vi.fn();
const pushMock = vi.fn();
const routerMock = { replace: replaceMock, push: pushMock };
const fetchWithAuthMock = vi.fn();
let currentParams: Record<string, string> = { attemptId: "att-1", quizId: "quiz-1" };

const studentUser: AuthUser = {
  id: "01950000-0000-7000-8000-000000000001",
  email: "student@astanait.edu.kz",
  display_name: "Әсем Қасымова",
  role: "student",
  status: "active",
  group_id: "01950000-0000-7000-8000-000000000099",
  created_at: "2026-12-01T00:00:00Z",
};

const mockAuthState = {
  user: studentUser as AuthUser | null,
  accessToken: "tok-1" as string | null,
  isInitializing: false,
  connectionError: null as string | null,
  bootstrapError: null as string | null,
  signIn: vi.fn(),
  signOut: vi.fn(),
  refresh: vi.fn(),
  retrySession: vi.fn(),
  fetchWithAuth: fetchWithAuthMock,
};

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  useParams: () => currentParams,
}));

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => mockAuthState,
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

const sampleAttempt: AttemptView = {
  id: "att-1",
  quiz_id: "quiz-1",
  variant_id: "var-1",
  attempt_no: 1,
  status: "in_progress",
  started_at: "2026-12-26T10:00:00Z",
  deadline_at: "2026-12-26T10:30:00Z",
  finished_at: null,
  remaining_ms: 120_000,
  server_time: "2026-12-26T10:28:00Z",
  result: null,
  questions: [
    {
      id: "q1",
      index: 0,
      text: "First question",
      points: 1,
      selection: "single",
      shown: true,
      options: [{ id: "o1", text: "A" }],
      selected_option_ids: [],
    },
    {
      id: "q2",
      index: 1,
      text: "Second question",
      points: 1,
      selection: "single",
      shown: true,
      options: [{ id: "o2", text: "B" }],
      selected_option_ids: [],
    },
  ],
};

function makeQuizListItem(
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

describe("quiz pages background reload, pagination, and copy", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    pushMock.mockReset();
    fetchWithAuthMock.mockReset();
    currentParams = { attemptId: "att-1", quizId: "quiz-1" };
    mockAuthState.user = { ...studentUser };
    mockAuthState.isInitializing = false;
    mockAuthState.connectionError = null;
    mockAuthState.bootstrapError = null;
  });

  it("keeps running quiz and current question number when background reload returns 429", async () => {
    const user = userEvent.setup();
    let getCalls = 0;

    fetchWithAuthMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/quizzes/v1/attempts/att-1" && (init?.method ?? "GET") === "GET") {
        getCalls += 1;
        if (getCalls === 1) {
          return Promise.resolve(jsonResponse(sampleAttempt));
        }
        return Promise.resolve(problemResponse(429, "rate_limited"));
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(<AttemptPage />);
    expect(await screen.findByText("First question")).toBeInTheDocument();

    // Advance to Question 2
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Second question")).toBeInTheDocument();

    // Trigger background reload via visibilitychange -> 429
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));

    await waitFor(() => {
      expect(getCalls).toBe(2);
      expect(screen.getByRole("alert")).toHaveTextContent(/Too many requests/i);
    });
    expect(screen.getByText("Second question")).toBeInTheDocument();
    expect(screen.getByText(/Question 2 of 2/)).toBeInTheDocument();
  });

  it("does not refetch attempt when user object reference changes with same id and role", async () => {
    let getCalls = 0;
    fetchWithAuthMock.mockImplementation(() => {
      getCalls += 1;
      return Promise.resolve(jsonResponse(sampleAttempt));
    });

    const { rerender } = render(<AttemptPage />);
    expect(await screen.findByText("First question")).toBeInTheDocument();
    expect(getCalls).toBe(1);

    mockAuthState.user = { ...studentUser, display_name: "Әсем Қасымова" };
    rerender(<AttemptPage />);
    await waitFor(() => expect(getCalls).toBe(1));
  });

  it("loads all 45 quizzes across 3 pages on dashboard and shows newest open quiz first without LMS labels", async () => {
    const page1 = Array.from({ length: 20 }, (_, i) =>
      makeQuizListItem(
        `q-${i + 1}`,
        `Closed Quiz ${i + 1}`,
        "2026-12-01T09:00:00Z",
        "2026-12-10T09:00:00Z",
      ),
    );
    const page2 = Array.from({ length: 20 }, (_, i) =>
      makeQuizListItem(
        `q-${i + 21}`,
        `Upcoming Quiz ${i + 1}`,
        "2027-01-10T09:00:00Z",
        "2027-01-20T09:00:00Z",
      ),
    );
    const page3 = [
      ...Array.from({ length: 4 }, (_, i) =>
        makeQuizListItem(
          `q-${i + 41}`,
          `Old Closed ${i + 1}`,
          "2026-12-05T09:00:00Z",
          "2026-12-12T09:00:00Z",
        ),
      ),
      makeQuizListItem(
        "q-45",
        "Newest Open Quiz",
        "2026-12-29T09:00:00Z",
        "2027-01-05T09:00:00Z",
      ),
    ];

    fetchWithAuthMock
      .mockResolvedValueOnce(jsonResponse({ items: page1, next_cursor: "q-20" }))
      .mockResolvedValueOnce(jsonResponse({ items: page2, next_cursor: "q-40" }))
      .mockResolvedValueOnce(jsonResponse({ items: page3, next_cursor: null }));

    render(<DashboardPage />);

    expect(await screen.findByText("Newest Open Quiz")).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings).toHaveLength(45);
    expect(headings[0]).toHaveTextContent("Newest Open Quiz");
    expect(screen.queryByText(/LMS-\d+/)).not.toBeInTheDocument();
    expect(
      screen.queryByText("01950000-0000-7000-8000-000000000099"),
    ).not.toBeInTheDocument();
  });

  it("removes internal tracked separately note from non-student quiz detail view", () => {
    mockAuthState.user = { ...studentUser, role: "teacher" };
    render(<QuizDetailPage />);

    expect(screen.getByText("Student view only")).toBeInTheDocument();
    expect(screen.queryByText(/tracked separately/i)).not.toBeInTheDocument();
  });
});

import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DashboardPage from "@/app/dashboard/page";
import RisksPage from "@/app/risks/page";
import RiskDetailPage from "@/app/risks/[riskId]/page";
import type { AuthUser } from "@/lib/auth/types";
import { DEFAULT_RISK_NOTICE, type RiskSignal } from "@/lib/grading/types";

const replaceMock = vi.fn();
const pushMock = vi.fn();
const routerMock = { replace: replaceMock, push: pushMock };
const paramsMock = { riskId: "risk-1" };
const fetchWithAuthMock = vi.fn();

const teacherUser: AuthUser = {
  id: "teacher-1",
  email: "teacher@astanait.edu.kz",
  display_name: "Teacher One",
  role: "teacher",
  status: "active",
  group_id: null,
  created_at: "2026-12-01T00:00:00Z",
};

const adminUser: AuthUser = {
  id: "admin-1",
  email: "admin@astanait.edu.kz",
  display_name: "Admin One",
  role: "admin",
  status: "active",
  group_id: null,
  created_at: "2026-12-01T00:00:00Z",
};

const mockAuthState = {
  user: teacherUser as AuthUser | null,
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
  useParams: () => paramsMock,
}));

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => mockAuthState,
}));

const sampleRisk: RiskSignal = {
  id: "risk-1",
  risk_id: "RISK-1",
  category: "risk.behavior_anomaly",
  target_type: "attempt",
  target_id: "att-1",
  score: 0.9,
  level: "high",
  model: { name: "isolation-forest", version: "1.0.0" },
  explanation: "Fast responses observed.",
  evidence: {
    features: {
      mean_answer_time_ms: 950,
      z_score: -1.8,
      synchronous_with: [],
    },
  },
  course_id: "c_se101",
  group_id: "SE-2424",
  status: "open",
  version: 1,
  occurred_at: "2026-12-26T10:05:00Z",
  received_at: "2026-12-26T10:05:02Z",
  processing_ms: 1500,
  attempt: null,
  review: null,
  notice: DEFAULT_RISK_NOTICE,
};

describe("risk pages access and reload safety", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    pushMock.mockReset();
    fetchWithAuthMock.mockReset();
    mockAuthState.user = { ...teacherUser };
    mockAuthState.isInitializing = false;
    mockAuthState.bootstrapError = null;
  });

  it("refuses admin on /risks, /risks/[riskId], and hides Risk review card on /dashboard with zero grading requests", () => {
    mockAuthState.user = { ...adminUser };

    const r1 = render(<DashboardPage />);
    expect(screen.queryByText("Risk review")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open risk review/i })).not.toBeInTheDocument();
    r1.unmount();

    const r2 = render(<RisksPage />);
    expect(screen.getByText("Access restricted")).toBeInTheDocument();
    r2.unmount();

    render(<RiskDetailPage />);
    expect(screen.getByText("Access restricted")).toBeInTheDocument();
    expect(fetchWithAuthMock).not.toHaveBeenCalled();
  });

  it("fetches evidence once across two token refreshes and keeps typed comment on failed background reload", async () => {
    const user = userEvent.setup();
    let getCalls = 0;

    fetchWithAuthMock.mockImplementation(() => {
      getCalls += 1;
      if (getCalls === 1) {
        return Promise.resolve(
          new Response(JSON.stringify(sampleRisk), {
            status: 200,
            headers: { "Content-Type": "application/json", ETag: '"v1"' },
          }),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            type: "urn:examory:problem:rate_limited",
            title: "Too Many Requests",
            status: 429,
            code: "rate_limited",
          }),
          {
            status: 429,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
      );
    });

    const { rerender } = render(<RiskDetailPage />);
    expect(await screen.findByText("Fast responses observed.")).toBeInTheDocument();
    expect(getCalls).toBe(1);

    const textarea = screen.getByLabelText(/Reason for decision/);
    await user.type(textarea, "Draft reason preserved.");

    // Two token refreshes producing new user object references with same id & role
    mockAuthState.user = { ...teacherUser };
    rerender(<RiskDetailPage />);
    mockAuthState.user = { ...teacherUser };
    rerender(<RiskDetailPage />);
    await waitFor(() => expect(getCalls).toBe(1));
    expect(textarea).toHaveValue("Draft reason preserved.");

    // Explicit background reload failure keeps form and typed reason visible
    await user.click(screen.getByRole("button", { name: "Reload signal" }));
    await waitFor(() => {
      expect(getCalls).toBe(2);
      expect(screen.getByRole("alert")).toHaveTextContent(/Too many requests/i);
    });
    expect(screen.getByLabelText(/Reason for decision/)).toHaveValue(
      "Draft reason preserved.",
    );
  });

  it("fetches evidence once and renders the signal under React StrictMode", async () => {
    let getCalls = 0;
    fetchWithAuthMock.mockImplementation(() => {
      getCalls += 1;
      return Promise.resolve(
        new Response(JSON.stringify(sampleRisk), {
          status: 200,
          headers: { "Content-Type": "application/json", ETag: '"v1"' },
        }),
      );
    });

    render(
      <StrictMode>
        <RiskDetailPage />
      </StrictMode>,
    );

    expect(await screen.findByText("Fast responses observed.")).toBeInTheDocument();
    expect(getCalls).toBe(1);
  });
});

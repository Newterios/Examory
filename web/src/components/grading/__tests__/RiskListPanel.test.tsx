import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RiskListPanel } from "../RiskListPanel";
import { DEFAULT_RISK_NOTICE, type RiskSignal } from "@/lib/grading/types";

const fetchWithAuthMock = vi.fn();

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => ({ fetchWithAuth: fetchWithAuthMock }),
}));

function makeItem(id: string, overrides?: Partial<RiskSignal>): RiskSignal {
  return {
    id,
    risk_id: `RISK-${id}`,
    category: "risk.behavior_anomaly",
    target_type: "attempt",
    target_id: `att-${id}`,
    score: 0.912,
    level: "high",
    model: { name: "isolation-forest-v1", version: "1.0.0" },
    explanation: `Signal explanation for ${id}.`,
    course_id: "c_se101",
    group_id: "SE-2424",
    status: "open",
    version: 1,
    occurred_at: "2026-12-26T10:05:00Z",
    received_at: "2026-12-26T10:05:02Z",
    processing_ms: 2000,
    attempt: {
      attempt_id: `att-${id}`,
      student_id: "stu-1",
      quiz_id: "quiz-1",
      variant_id: "var-1",
      course_id: "c_se101",
      group_id: "SE-2424",
      score: 9,
      max_score: 10,
      duration_ms: 60_000,
      answers_changed: 0,
      reason: "manual",
      submitted_at: "2026-12-26T10:05:00Z",
    },
    review: null,
    notice: DEFAULT_RISK_NOTICE,
    ...overrides,
  };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("RiskListPanel", () => {
  beforeEach(() => {
    fetchWithAuthMock.mockReset();
  });

  it("renders signals with badges, notice, filters by status, and paginates", async () => {
    const user = userEvent.setup();
    fetchWithAuthMock
      .mockResolvedValueOnce(
        jsonResponse({
          items: [makeItem("1")],
          next_cursor: "1",
          notice: DEFAULT_RISK_NOTICE,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          items: [makeItem("2", { level: "medium", status: "confirmed" })],
          next_cursor: null,
          notice: DEFAULT_RISK_NOTICE,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          items: [],
          next_cursor: null,
          notice: DEFAULT_RISK_NOTICE,
        }),
      );

    render(<RiskListPanel />);

    expect(await screen.findByText("Signal explanation for 1.")).toBeInTheDocument();
    expect(screen.getByText(DEFAULT_RISK_NOTICE)).toBeInTheDocument();
    expect(screen.getByText("High severity")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Review signal" })).toHaveAttribute(
      "href",
      "/risks/1",
    );

    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Signal explanation for 2.")).toBeInTheDocument();
    expect(fetchWithAuthMock.mock.calls[1]?.[0]).toBe(
      "/api/grading/v1/risks?limit=20&cursor=1",
    );

    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => {
      expect(fetchWithAuthMock.mock.calls[2]?.[0]).toBe(
        "/api/grading/v1/risks?status=open&limit=20",
      );
    });
    expect(await screen.findByText("No matching risk signals")).toBeInTheDocument();
    expect(
      screen.getByText(
        /No signals match the current filters\. Absence of a signal is not evidence of integrity/i,
      ),
    ).toBeInTheDocument();
  });

  it("reloads cleanly when clicking Clear with already-empty filters", async () => {
    const user = userEvent.setup();
    fetchWithAuthMock
      .mockResolvedValueOnce(
        jsonResponse({
          items: [makeItem("1")],
          next_cursor: null,
          notice: DEFAULT_RISK_NOTICE,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          items: [makeItem("1")],
          next_cursor: null,
          notice: DEFAULT_RISK_NOTICE,
        }),
      );

    render(<RiskListPanel />);
    expect(await screen.findByText("Signal explanation for 1.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(await screen.findByText("Signal explanation for 1.")).toBeInTheDocument();
    expect(fetchWithAuthMock).toHaveBeenCalledTimes(2);
  });

  it("keeps loaded signals visible when Load more fails and supports retry", async () => {
    const user = userEvent.setup();
    fetchWithAuthMock
      .mockResolvedValueOnce(
        jsonResponse({
          items: [makeItem("1")],
          next_cursor: "1",
          notice: DEFAULT_RISK_NOTICE,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            type: "urn:examory:problem:internal_error",
            title: "Error",
            status: 500,
            code: "internal_error",
          }),
          {
            status: 500,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          items: [makeItem("2")],
          next_cursor: null,
          notice: DEFAULT_RISK_NOTICE,
        }),
      );

    render(<RiskListPanel />);
    expect(await screen.findByText("Signal explanation for 1.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Signal explanation for 1.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Signal explanation for 2.")).toBeInTheDocument();
    expect(screen.getByText("Signal explanation for 1.")).toBeInTheDocument();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RiskReviewDetail } from "../RiskReviewDetail";
import {
  DEFAULT_RISK_NOTICE,
  EXPERIMENTAL_ANOMALY_NOTICE,
  type RiskSignal,
} from "@/lib/grading/types";

const fetchWithAuthMock = vi.fn();

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => ({ fetchWithAuth: fetchWithAuthMock }),
}));

function makeRisk(overrides?: Partial<RiskSignal>): RiskSignal {
  return {
    id: "uuid-risk-1",
    risk_id: "RISK-101",
    category: "risk.behavior_anomaly",
    target_type: "attempt",
    target_id: "att-101",
    score: 0.964,
    level: "high",
    model: { name: "isolation-forest-v1", version: "1.0.0" },
    explanation: "Mean response time is markedly below the quiz cohort reference.",
    evidence: {
      features: {
        mean_answer_time_ms: 1450,
        z_score: null,
        changes_fraction: 0.1,
        synchronous_with: ["att-102", "att-103"],
        fastest_question_index: 2,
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
      attempt_id: "att-101",
      student_id: "stu-1",
      quiz_id: "quiz-1",
      variant_id: "var-1",
      course_id: "c_se101",
      group_id: "SE-2424",
      score: 8,
      max_score: 10,
      duration_ms: 45_000,
      answers_changed: 1,
      reason: "manual",
      submitted_at: "2026-12-26T10:05:00Z",
    },
    review: null,
    notice: DEFAULT_RISK_NOTICE,
    ...overrides,
  };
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

describe("RiskReviewDetail", () => {
  beforeEach(() => {
    fetchWithAuthMock.mockReset();
  });

  it("renders experimental notice, explanation, evidence (preserving null z_score), peers, and no requirement IDs", () => {
    render(
      <RiskReviewDetail
        risk={makeRisk()}
        etag='"v1"'
        userRole="teacher"
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );

    expect(screen.getByText(EXPERIMENTAL_ANOMALY_NOTICE)).toBeInTheDocument();
    expect(
      screen.getByText("Mean response time is markedly below the quiz cohort reference."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("This decision does not change the grade."),
    ).toBeInTheDocument();
    expect(screen.getByText("1.5 s (1450 ms)")).toBeInTheDocument();
    expect(screen.getByText("No prior history (first attempt)")).toBeInTheDocument();
    expect(screen.getByText("att-102")).toBeInTheDocument();
    expect(screen.getByText("att-103")).toBeInTheDocument();
    expect(screen.getByText("fastest_question_index")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.queryByText(/NFR-16|FR-25/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\b(cheated|guilty)\b/i)).not.toBeInTheDocument();
  });

  it("renders per_question table with reference_scope and peer_comparison without [object Object]", () => {
    const { container } = render(
      <RiskReviewDetail
        risk={makeRisk({
          evidence: {
            features: {
              mean_answer_time_ms: 900,
              z_score: -2.1,
              synchronous_with: [],
              peer_comparison: "not_compared_deadline",
              per_question: [
                {
                  question_index: 0,
                  first_answer_time_ms: 690,
                  reference_median_ms: 4200,
                  reference_scope: "item_train",
                  fast_threshold_ms: 1200,
                  is_fast: true,
                  answer_changed: true,
                },
                {
                  question_index: 1,
                  first_answer_time_ms: 3500,
                  reference_median_ms: 4000,
                  reference_scope: "global_train",
                  fast_threshold_ms: 1200,
                  is_fast: false,
                  answer_changed: false,
                },
                {
                  question_index: 2,
                  first_answer_time_ms: 2100,
                  reference_median_ms: null,
                  reference_scope: "unavailable",
                  fast_threshold_ms: 1200,
                  is_fast: false,
                  answer_changed: false,
                },
              ],
            },
          },
        })}
        etag='"v1"'
        userRole="teacher"
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );

    expect(container.textContent).not.toContain("[object Object]");
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText(/compared with simulated data/i)).toBeInTheDocument();
    expect(screen.getByText(/no reference/i)).toBeInTheDocument();
    expect(
      screen.getByText(/not compared, close to the deadline/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Yes")).toHaveLength(2);
    expect(screen.getAllByText("No")).toHaveLength(4);
  });

  it("renders plagiarism matches and overlap_spans without saying measurements are missing or attempt summary missing", () => {
    render(
      <RiskReviewDetail
        risk={makeRisk({
          category: "risk.plagiarism",
          target_type: "submission",
          target_id: "sub-501",
          attempt: null,
          explanation: "High overlap with another submission.",
          evidence: {
            matches: [
              {
                submission_id: "sub-377",
                similarity: 0.78,
                overlap_spans: [
                  { target: [100, 400], source: [50, 350], token_count: 64 },
                ],
              },
            ],
          },
        })}
        etag='"v1"'
        userRole="teacher"
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );

    expect(
      screen.queryByText(/No structured evidence measurements/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Attempt summary is not available yet/i),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/sub-377/)).toBeInTheDocument();
    expect(screen.getByText(/78(\.0)?%/)).toBeInTheDocument();
    expect(screen.getByText(/64 tokens/i)).toBeInTheDocument();
  });

  it("shows unsupported message for unknown evidence category or shape", () => {
    render(
      <RiskReviewDetail
        risk={makeRisk({
          category: "risk.future_detector",
          evidence: { custom_blob: { nested: true } },
        })}
        etag='"v1"'
        userRole="teacher"
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );

    expect(
      screen.getByText("This evidence type is not supported here yet."),
    ).toBeInTheDocument();
  });

  it("blocks empty or whitespace-only comment on confirm and dismiss", async () => {
    const user = userEvent.setup();
    render(
      <RiskReviewDetail
        risk={makeRisk()}
        etag='"v1"'
        userRole="teacher"
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Confirm signal" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please enter a reason before confirming or dismissing this signal.",
    );

    await user.type(screen.getByLabelText(/Reason for decision/), "   ");
    await user.click(screen.getByRole("button", { name: "Dismiss signal" }));
    expect(fetchWithAuthMock).not.toHaveBeenCalled();
  });

  it("reuses Idempotency-Key on retry of same payload, rotates on change, and keeps evidence", async () => {
    const user = userEvent.setup();
    const onReviewed = vi.fn();
    const keys: string[] = [];

    fetchWithAuthMock.mockImplementation((_url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      keys.push(headers.get("Idempotency-Key") ?? "");
      if (keys.length === 1 || keys.length === 2) {
        return Promise.resolve(problemResponse(500, "internal_error"));
      }
      const returned = makeRisk({
        status: "confirmed",
        version: 2,
        evidence: undefined,
        review: {
          decision: "confirmed",
          comment: "Updated verified reason.",
          reviewer_id: "teacher-1",
          reviewed_at: "2026-12-26T10:15:00Z",
        },
      });
      return Promise.resolve(
        new Response(JSON.stringify(returned), {
          status: 200,
          headers: { "Content-Type": "application/json", ETag: '"v2"' },
        }),
      );
    });

    render(
      <RiskReviewDetail
        risk={makeRisk()}
        etag='"v1"'
        userRole="teacher"
        onReviewed={onReviewed}
        onReload={vi.fn()}
      />,
    );

    const textarea = screen.getByLabelText(/Reason for decision/);
    await user.type(textarea, "Initial reason.");
    await user.click(screen.getByRole("button", { name: "Confirm signal" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Confirm signal" }));
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[0]).toBe(keys[1]);

    await user.clear(textarea);
    await user.type(textarea, "Updated verified reason.");
    await user.click(screen.getByRole("button", { name: "Confirm signal" }));

    await waitFor(() => expect(onReviewed).toHaveBeenCalledTimes(1));
    expect(keys[2]).not.toBe(keys[0]);

    const [merged, nextEtag] = onReviewed.mock.calls[0] as [RiskSignal, string];
    expect(nextEtag).toBe('"v2"');
    expect(merged.status).toBe("confirmed");
    expect(merged.evidence?.features?.mean_answer_time_ms).toBe(1450);

    const firstInit = fetchWithAuthMock.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(firstInit.headers).get("If-Match")).toBe('"v1"');
  });

  it("submits dismiss decision with comment", async () => {
    const user = userEvent.setup();
    const onReviewed = vi.fn();

    fetchWithAuthMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify(
          makeRisk({
            status: "dismissed",
            version: 2,
            review: {
              decision: "dismissed",
              comment: "Student reviewed offline.",
              reviewer_id: "teacher-1",
              reviewed_at: "2026-12-26T10:20:00Z",
            },
          }),
        ),
        {
          status: 200,
          headers: { "Content-Type": "application/json", ETag: '"v2"' },
        },
      ),
    );

    render(
      <RiskReviewDetail
        risk={makeRisk()}
        etag='"v1"'
        userRole="teacher"
        onReviewed={onReviewed}
        onReload={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText(/Reason for decision/), "Student reviewed offline.");
    await user.click(screen.getByRole("button", { name: "Dismiss signal" }));

    await waitFor(() => expect(onReviewed).toHaveBeenCalledTimes(1));
    const callInit = fetchWithAuthMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(callInit.body))).toEqual({
      decision: "dismissed",
      comment: "Student reviewed offline.",
    });
  });

  it.each([
    [409, "already_reviewed"],
    [412, "version_mismatch"],
  ])("calls onReload on %i %s conflict", async (status, code) => {
    const user = userEvent.setup();
    const onReload = vi.fn();
    fetchWithAuthMock.mockResolvedValueOnce(problemResponse(status, code));

    render(
      <RiskReviewDetail
        risk={makeRisk()}
        etag='"v1"'
        userRole="teacher"
        onReviewed={vi.fn()}
        onReload={onReload}
      />,
    );

    await user.type(screen.getByLabelText(/Reason for decision/), "Checking conflict.");
    await user.click(screen.getByRole("button", { name: "Confirm signal" }));

    await waitFor(() => expect(onReload).toHaveBeenCalledTimes(1));
    expect(onReload).toHaveBeenCalledWith(expect.any(String));
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("renders externalNotice after a conflict reload", () => {
    render(
      <RiskReviewDetail
        risk={makeRisk({ status: "confirmed" })}
        etag='"v2"'
        userRole="teacher"
        externalNotice="This risk signal has already been reviewed. Reloading the recorded decision."
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This risk signal has already been reviewed. Reloading the recorded decision.",
    );
  });

  it("truncates synchronous_with lists beyond 12 peers with a Show all toggle", async () => {
    const user = userEvent.setup();
    const peers = Array.from({ length: 15 }, (_, i) => `peer-${i + 1}`);
    render(
      <RiskReviewDetail
        risk={makeRisk({
          evidence: {
            features: {
              mean_answer_time_ms: 1500,
              z_score: 2.1,
              synchronous_with: peers,
            },
          },
        })}
        etag='"v1"'
        userRole="teacher"
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );

    expect(screen.getByText("peer-12")).toBeInTheDocument();
    expect(screen.queryByText("peer-13")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show all 15 peers" }));
    expect(screen.getByText("peer-15")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(screen.queryByText("peer-13")).not.toBeInTheDocument();
  });

  it("does not offer read-only admin access copy or review buttons to non-teachers", () => {
    render(
      <RiskReviewDetail
        risk={makeRisk()}
        etag='"v1"'
        userRole="admin"
        onReviewed={vi.fn()}
        onReload={vi.fn()}
      />,
    );

    expect(screen.queryByText(/Administrators can inspect/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Confirm signal" }),
    ).not.toBeInTheDocument();
  });
});

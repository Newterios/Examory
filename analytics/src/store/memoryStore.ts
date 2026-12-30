import type {
  AnalyticsStore,
  GradeRecord,
  MaterialCompletionRecord,
  QuizAttemptRecord,
  RejectedEventRecord,
  RiskReviewRecord,
  SubmissionRecord,
  SummaryFilter,
  TopicStatusRecord,
} from "./types.js";

function inPeriod(iso: string | null, filter: SummaryFilter): boolean {
  if (!filter.from && !filter.to) return true;
  if (!iso) return false;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;
  if (filter.from) {
    const fromTs = Date.parse(filter.from);
    if (!Number.isNaN(fromTs) && ts < fromTs) return false;
  }
  if (filter.to) {
    const toTs = Date.parse(filter.to);
    // Start-inclusive, end-exclusive [from, to) per dashboards_spec.md §2.
    if (!Number.isNaN(toTs) && ts >= toTs) return false;
  }
  return true;
}

export class MemoryAnalyticsStore implements AnalyticsStore {
  private readonly processed = new Set<string>();
  private readonly attempts = new Map<string, QuizAttemptRecord>();
  private readonly submissions = new Map<string, SubmissionRecord>();
  private readonly completions = new Map<string, MaterialCompletionRecord>();
  private readonly grades = new Map<string, GradeRecord>();
  private readonly reviews = new Map<string, RiskReviewRecord>();
  private readonly rejected = new Map<string, RejectedEventRecord>();
  private readonly topicStats = new Map<string, TopicStatusRecord>();

  async ping(): Promise<boolean> {
    return true;
  }

  async hasProcessedEvent(eventId: string): Promise<boolean> {
    return this.processed.has(eventId);
  }

  async markEventProcessed(
    eventId: string,
    _eventType: string,
    _topic: string,
    _occurredAt: string,
  ): Promise<boolean> {
    if (this.processed.has(eventId)) {
      return false;
    }
    this.processed.add(eventId);
    return true;
  }

  async recordTopicStat(
    topic: string,
    outcome: "processed" | "duplicate" | "rejected",
    at: string,
  ): Promise<void> {
    const current = this.topicStats.get(topic) ?? {
      topic,
      processed_count: 0,
      duplicate_count: 0,
      rejected_count: 0,
      last_processed_at: null,
    };
    if (outcome === "processed") {
      current.processed_count += 1;
      if (
        !current.last_processed_at ||
        Date.parse(at) > Date.parse(current.last_processed_at)
      ) {
        current.last_processed_at = at;
      }
    } else if (outcome === "duplicate") {
      current.duplicate_count += 1;
    } else {
      current.rejected_count += 1;
    }
    this.topicStats.set(topic, current);
  }

  async recordRejectedEvent(record: RejectedEventRecord): Promise<boolean> {
    const key = `${record.topic}:${record.partition}:${record.offset}`;
    if (this.rejected.has(key)) {
      return false;
    }
    this.rejected.set(key, record);
    return true;
  }

  async upsertQuizAttemptStarted(record: {
    attempt_id: string;
    quiz_id: string;
    variant_id: string;
    student_id: string;
    course_id: string | null;
    group_id: string | null;
    question_count: number;
    time_limit_sec: number;
    started_at: string;
  }): Promise<void> {
    const existing = this.attempts.get(record.attempt_id);
    if (existing?.status === "submitted") {
      // Do not regress a submitted attempt if quiz.started arrives late.
      this.attempts.set(record.attempt_id, {
        ...existing,
        question_count: record.question_count,
        time_limit_sec: record.time_limit_sec,
        started_at: existing.started_at ?? record.started_at,
      });
      return;
    }
    this.attempts.set(record.attempt_id, {
      attempt_id: record.attempt_id,
      quiz_id: record.quiz_id,
      variant_id: record.variant_id,
      student_id: record.student_id,
      course_id: record.course_id,
      group_id: record.group_id,
      status: "started",
      question_count: record.question_count,
      time_limit_sec: record.time_limit_sec,
      score: null,
      max_score: null,
      duration_ms: null,
      answers_changed: existing?.answers_changed ?? 0,
      scoring_version: existing?.scoring_version ?? null,
      started_at: record.started_at,
      submitted_at: null,
      updated_at: record.started_at,
    });
  }

  async upsertQuizAttemptSubmitted(record: {
    attempt_id: string;
    quiz_id: string;
    variant_id: string;
    student_id: string;
    course_id: string | null;
    group_id: string | null;
    score: number;
    max_score: number;
    duration_ms: number;
    answers_changed: number;
    scoring_version: number | null;
    submitted_at: string;
  }): Promise<void> {
    const existing = this.attempts.get(record.attempt_id);
    this.attempts.set(record.attempt_id, {
      attempt_id: record.attempt_id,
      quiz_id: record.quiz_id,
      variant_id: record.variant_id,
      student_id: record.student_id,
      course_id: record.course_id ?? existing?.course_id ?? null,
      group_id: record.group_id ?? existing?.group_id ?? null,
      status: "submitted",
      question_count: existing?.question_count ?? null,
      time_limit_sec: existing?.time_limit_sec ?? null,
      score: record.score,
      max_score: record.max_score,
      duration_ms: record.duration_ms,
      answers_changed: record.answers_changed,
      scoring_version: record.scoring_version,
      started_at: existing?.started_at ?? null,
      submitted_at: record.submitted_at,
      updated_at: record.submitted_at,
    });
  }

  async upsertSubmission(record: SubmissionRecord): Promise<void> {
    const existing = this.submissions.get(record.submission_id);
    if (existing && Date.parse(record.updated_at) < Date.parse(existing.updated_at)) {
      return;
    }
    this.submissions.set(record.submission_id, record);
  }

  async recordMaterialCompletion(record: MaterialCompletionRecord): Promise<void> {
    const key = `${record.student_id}::${record.course_id}::${record.material_id}`;
    const existing = this.completions.get(key);
    if (existing) {
      // Never double-count completion; retain earliest completion timestamp.
      this.completions.set(key, {
        ...existing,
        last_view_duration_ms: Math.max(
          existing.last_view_duration_ms,
          record.last_view_duration_ms,
        ),
      });
      return;
    }
    this.completions.set(key, record);
  }

  async upsertGrade(record: GradeRecord): Promise<void> {
    const key = `${record.target_type}::${record.target_id}`;
    const existing = this.grades.get(key);
    if (existing && Date.parse(record.occurred_at) < Date.parse(existing.occurred_at)) {
      return;
    }
    this.grades.set(key, record);
  }

  async upsertRiskReview(record: RiskReviewRecord): Promise<void> {
    this.reviews.set(record.risk_id, record);
  }

  async getTopicStatuses(): Promise<TopicStatusRecord[]> {
    return Array.from(this.topicStats.values()).sort((a, b) =>
      a.topic.localeCompare(b.topic),
    );
  }

  async getQuizAttempts(
    filter: SummaryFilter & { student_id?: string; group_id?: string },
  ): Promise<QuizAttemptRecord[]> {
    return Array.from(this.attempts.values()).filter((a) => {
      if (filter.student_id && a.student_id !== filter.student_id) return false;
      if (filter.group_id && a.group_id !== filter.group_id) return false;
      if (filter.course_id && a.course_id !== filter.course_id) return false;
      const timestamp = a.submitted_at ?? a.started_at ?? a.updated_at;
      return inPeriod(timestamp, filter);
    });
  }

  async getSubmissions(
    filter: SummaryFilter & { student_id?: string; group_id?: string },
  ): Promise<SubmissionRecord[]> {
    return Array.from(this.submissions.values()).filter((s) => {
      if (filter.student_id && s.student_id !== filter.student_id) return false;
      if (filter.group_id && s.group_id !== filter.group_id) return false;
      if (filter.course_id && s.course_id !== filter.course_id) return false;
      return inPeriod(s.submitted_at, filter);
    });
  }

  async getMaterialCompletions(filter: {
    student_id?: string;
    course_id?: string;
  }): Promise<MaterialCompletionRecord[]> {
    return Array.from(this.completions.values()).filter((m) => {
      if (filter.student_id && m.student_id !== filter.student_id) return false;
      if (filter.course_id && m.course_id !== filter.course_id) return false;
      return true;
    });
  }

  async getGrades(
    filter: SummaryFilter & { student_id?: string; group_id?: string },
  ): Promise<GradeRecord[]> {
    return Array.from(this.grades.values()).filter((g) => {
      if (filter.student_id && g.student_id !== filter.student_id) return false;
      if (filter.group_id && g.group_id !== filter.group_id) return false;
      if (filter.course_id && g.course_id !== filter.course_id) return false;
      return inPeriod(g.occurred_at, filter);
    });
  }

  async getRejectedEvents(limit = 50): Promise<RejectedEventRecord[]> {
    return Array.from(this.rejected.values()).slice(-limit);
  }
}

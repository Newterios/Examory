import { MongoClient, type Db, type Filter } from "mongodb";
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

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  );
}

function buildDateFilter(from?: string, to?: string): Record<string, string> | null {
  const cond: Record<string, string> = {};
  if (from) cond.$gte = from;
  if (to) cond.$lt = to;
  return Object.keys(cond).length > 0 ? cond : null;
}

export class MongoAnalyticsStore implements AnalyticsStore {
  private readonly client: MongoClient;
  private readonly dbName: string;
  private db: Db | null = null;

  constructor(mongoUrl: string, dbName: string) {
    this.client = new MongoClient(mongoUrl);
    this.dbName = dbName;
  }

  async connect(): Promise<void> {
    await this.client.connect();
    this.db = this.client.db(this.dbName);
    await this.ensureIndexes(this.db);
  }

  async close(): Promise<void> {
    await this.client.close();
    this.db = null;
  }

  private getDb(): Db {
    if (!this.db) {
      throw new Error("MongoAnalyticsStore is not connected");
    }
    return this.db;
  }

  private async ensureIndexes(db: Db): Promise<void> {
    await Promise.all([
      db.collection("processed_events").createIndex({ event_id: 1 }, { unique: true }),
      db.collection("quiz_attempts").createIndex({ attempt_id: 1 }, { unique: true }),
      db.collection("quiz_attempts").createIndex({ student_id: 1, course_id: 1, submitted_at: -1 }),
      db.collection("quiz_attempts").createIndex({ group_id: 1, course_id: 1, submitted_at: -1 }),
      db.collection("submissions").createIndex({ submission_id: 1 }, { unique: true }),
      db.collection("submissions").createIndex({ student_id: 1, course_id: 1, submitted_at: -1 }),
      db
        .collection("material_completions")
        .createIndex({ student_id: 1, course_id: 1, material_id: 1 }, { unique: true }),
      db
        .collection("grades")
        .createIndex({ target_type: 1, target_id: 1 }, { unique: true }),
      db.collection("risk_reviews").createIndex({ risk_id: 1 }, { unique: true }),
      db.collection("topic_statuses").createIndex({ topic: 1 }, { unique: true }),
      db
        .collection("rejected_events")
        .createIndex({ topic: 1, partition: 1, offset: 1 }, { unique: true }),
    ]);
  }

  async ping(): Promise<boolean> {
    try {
      await this.getDb().command({ ping: 1 });
      return true;
    } catch {
      return false;
    }
  }

  async hasProcessedEvent(eventId: string): Promise<boolean> {
    const doc = await this.getDb()
      .collection("processed_events")
      .findOne({ event_id: eventId }, { projection: { _id: 1 } });
    return doc !== null;
  }

  async markEventProcessed(
    eventId: string,
    eventType: string,
    topic: string,
    occurredAt: string,
  ): Promise<boolean> {
    try {
      await this.getDb().collection("processed_events").insertOne({
        event_id: eventId,
        event_type: eventType,
        topic,
        occurred_at: occurredAt,
        processed_at: new Date().toISOString(),
      });
      return true;
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        return false;
      }
      throw err;
    }
  }

  async recordTopicStat(
    topic: string,
    outcome: "processed" | "duplicate" | "rejected",
    at: string,
  ): Promise<void> {
    const incField =
      outcome === "processed"
        ? "processed_count"
        : outcome === "duplicate"
          ? "duplicate_count"
          : "rejected_count";
    const setOnInsert: Record<string, unknown> = { topic };
    if (outcome !== "processed") {
      setOnInsert.processed_count = 0;
      setOnInsert.last_processed_at = null;
    }
    if (outcome !== "duplicate") {
      setOnInsert.duplicate_count = 0;
    }
    if (outcome !== "rejected") {
      setOnInsert.rejected_count = 0;
    }
    const update: Record<string, unknown> = {
      $inc: { [incField]: 1 },
      $setOnInsert: setOnInsert,
    };
    if (outcome === "processed") {
      update.$max = { last_processed_at: at };
    }
    await this.getDb()
      .collection("topic_statuses")
      .updateOne({ topic }, update, { upsert: true });
  }

  async recordRejectedEvent(record: RejectedEventRecord): Promise<boolean> {
    try {
      await this.getDb().collection<RejectedEventRecord>("rejected_events").insertOne(record);
      return true;
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        return false;
      }
      throw err;
    }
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
    await this.getDb()
      .collection<QuizAttemptRecord>("quiz_attempts")
      .updateOne(
        { attempt_id: record.attempt_id },
        {
          $set: {
            question_count: record.question_count,
            time_limit_sec: record.time_limit_sec,
            started_at: record.started_at,
          },
          $setOnInsert: {
            attempt_id: record.attempt_id,
            quiz_id: record.quiz_id,
            variant_id: record.variant_id,
            student_id: record.student_id,
            course_id: record.course_id,
            group_id: record.group_id,
            status: "started",
            score: null,
            max_score: null,
            duration_ms: null,
            answers_changed: 0,
            scoring_version: null,
            submitted_at: null,
            updated_at: record.started_at,
          },
        },
        { upsert: true },
      );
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
    await this.getDb()
      .collection<QuizAttemptRecord>("quiz_attempts")
      .updateOne(
        { attempt_id: record.attempt_id },
        {
          $set: {
            quiz_id: record.quiz_id,
            variant_id: record.variant_id,
            student_id: record.student_id,
            course_id: record.course_id,
            group_id: record.group_id,
            status: "submitted",
            score: record.score,
            max_score: record.max_score,
            duration_ms: record.duration_ms,
            answers_changed: record.answers_changed,
            scoring_version: record.scoring_version,
            submitted_at: record.submitted_at,
            updated_at: record.submitted_at,
          },
        },
        { upsert: true },
      );
  }

  async upsertSubmission(record: SubmissionRecord): Promise<void> {
    const col = this.getDb().collection<SubmissionRecord>("submissions");
    const existing = await col.findOne(
      { submission_id: record.submission_id },
      { projection: { updated_at: 1 } },
    );
    if (existing && Date.parse(record.updated_at) < Date.parse(existing.updated_at)) {
      return;
    }
    await col.updateOne(
      { submission_id: record.submission_id },
      { $set: record },
      { upsert: true },
    );
  }

  async recordMaterialCompletion(record: MaterialCompletionRecord): Promise<void> {
    await this.getDb()
      .collection<MaterialCompletionRecord>("material_completions")
      .updateOne(
        {
          student_id: record.student_id,
          course_id: record.course_id,
          material_id: record.material_id,
        },
        {
          $setOnInsert: {
            student_id: record.student_id,
            course_id: record.course_id,
            material_id: record.material_id,
            module_id: record.module_id,
            completed_at: record.completed_at,
          },
          $max: { last_view_duration_ms: record.last_view_duration_ms },
        },
        { upsert: true },
      );
  }

  async upsertGrade(record: GradeRecord): Promise<void> {
    const col = this.getDb().collection<GradeRecord>("grades");
    const existing = await col.findOne(
      { target_type: record.target_type, target_id: record.target_id },
      { projection: { occurred_at: 1 } },
    );
    if (existing && Date.parse(record.occurred_at) < Date.parse(existing.occurred_at)) {
      return;
    }
    await col.updateOne(
      { target_type: record.target_type, target_id: record.target_id },
      { $set: record },
      { upsert: true },
    );
  }

  async upsertRiskReview(record: RiskReviewRecord): Promise<void> {
    await this.getDb()
      .collection<RiskReviewRecord>("risk_reviews")
      .updateOne({ risk_id: record.risk_id }, { $set: record }, { upsert: true });
  }

  async getTopicStatuses(): Promise<TopicStatusRecord[]> {
    const docs = await this.getDb()
      .collection<Partial<TopicStatusRecord> & { topic: string }>("topic_statuses")
      .find({}, { projection: { _id: 0 } })
      .sort({ topic: 1 })
      .toArray();
    return docs.map((doc) => ({
      topic: doc.topic,
      processed_count: doc.processed_count ?? 0,
      duplicate_count: doc.duplicate_count ?? 0,
      rejected_count: doc.rejected_count ?? 0,
      last_processed_at: doc.last_processed_at ?? null,
    }));
  }

  async getQuizAttempts(
    filter: SummaryFilter & { student_id?: string; group_id?: string },
  ): Promise<QuizAttemptRecord[]> {
    const query: Filter<QuizAttemptRecord> = {};
    if (filter.student_id) query.student_id = filter.student_id;
    if (filter.group_id) query.group_id = filter.group_id;
    if (filter.course_id) query.course_id = filter.course_id;
    const range = buildDateFilter(filter.from, filter.to);
    if (range) {
      query.submitted_at = range as unknown as string;
    }
    return this.getDb()
      .collection<QuizAttemptRecord>("quiz_attempts")
      .find(query, { projection: { _id: 0 } })
      .toArray();
  }

  async getSubmissions(
    filter: SummaryFilter & { student_id?: string; group_id?: string },
  ): Promise<SubmissionRecord[]> {
    const query: Filter<SubmissionRecord> = {};
    if (filter.student_id) query.student_id = filter.student_id;
    if (filter.group_id) query.group_id = filter.group_id;
    if (filter.course_id) query.course_id = filter.course_id;
    const range = buildDateFilter(filter.from, filter.to);
    if (range) {
      query.submitted_at = range as unknown as string;
    }
    return this.getDb()
      .collection<SubmissionRecord>("submissions")
      .find(query, { projection: { _id: 0 } })
      .toArray();
  }

  async getMaterialCompletions(filter: {
    student_id?: string;
    course_id?: string;
  }): Promise<MaterialCompletionRecord[]> {
    const query: Filter<MaterialCompletionRecord> = {};
    if (filter.student_id) query.student_id = filter.student_id;
    if (filter.course_id) query.course_id = filter.course_id;
    return this.getDb()
      .collection<MaterialCompletionRecord>("material_completions")
      .find(query, { projection: { _id: 0 } })
      .toArray();
  }

  async getGrades(
    filter: SummaryFilter & { student_id?: string; group_id?: string },
  ): Promise<GradeRecord[]> {
    const query: Filter<GradeRecord> = {};
    if (filter.student_id) query.student_id = filter.student_id;
    if (filter.group_id) query.group_id = filter.group_id;
    if (filter.course_id) query.course_id = filter.course_id;
    const range = buildDateFilter(filter.from, filter.to);
    if (range) {
      query.occurred_at = range as unknown as string;
    }
    return this.getDb()
      .collection<GradeRecord>("grades")
      .find(query, { projection: { _id: 0 } })
      .toArray();
  }

  async getRejectedEvents(limit = 50): Promise<RejectedEventRecord[]> {
    return this.getDb()
      .collection<RejectedEventRecord>("rejected_events")
      .find({}, { projection: { _id: 0 } })
      .sort({ rejected_at: -1 })
      .limit(limit)
      .toArray();
  }
}

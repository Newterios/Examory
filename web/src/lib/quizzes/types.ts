export type QuizSelectionMode = "single" | "multiple";

export type AttemptStatus = "in_progress" | "submitted" | "timed_out";

export interface AssignmentWindow {
  group_id: string;
  opens_at: string;
  closes_at: string;
}

export interface StudentQuizListItem {
  id: string;
  title: string;
  course_id: string;
  time_limit_sec: number;
  max_attempts: number;
  assignment: AssignmentWindow;
}

export interface QuizListPage {
  items: StudentQuizListItem[];
  next_cursor: string | null;
  server_time?: string;
}

export interface StudentQuiz {
  id: string;
  title: string;
  course_id: string;
  time_limit_sec: number;
  max_attempts: number;
  question_count: number;
  assignment: AssignmentWindow;
  attempts_used: number;
  active_attempt_id: string | null;
}

export interface OptionView {
  id: string;
  text: string;
}

export interface QuestionView {
  id: string;
  index: number;
  text: string;
  points: number;
  selection: QuizSelectionMode;
  shown: boolean;
  options: OptionView[];
  selected_option_ids: string[];
}

export interface AttemptResult {
  attempt_id: string;
  status: Exclude<AttemptStatus, "in_progress"> | AttemptStatus;
  finished_at: string;
  score?: number;
  max_score?: number;
}

export interface AttemptView {
  id: string;
  quiz_id: string;
  variant_id: string;
  attempt_no: number;
  status: AttemptStatus;
  started_at: string;
  deadline_at: string;
  finished_at: string | null;
  remaining_ms: number;
  server_time: string;
  questions: QuestionView[];
  result: AttemptResult | null;
}

export interface MarkShownResponse {
  question_id: string;
  first_shown_at: string;
}

export interface AnswerAck {
  question_id: string;
  saved: boolean;
  unchanged: boolean;
  is_change: boolean;
  saved_at: string;
  answers_changed: number;
}

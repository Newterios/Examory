import type { StudentQuizListItem } from "./types";

const ALMATY_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Almaty",
  dateStyle: "medium",
  timeStyle: "short",
});

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type QuizWindowStatus = "open" | "upcoming" | "closed";

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

export function getQuizWindowStatus(
  quiz: Pick<StudentQuizListItem, "assignment">,
  nowMs: number,
): QuizWindowStatus {
  const opensMs = new Date(quiz.assignment.opens_at).getTime();
  const closesMs = new Date(quiz.assignment.closes_at).getTime();
  if (!Number.isNaN(opensMs) && nowMs < opensMs) {
    return "upcoming";
  }
  if (!Number.isNaN(closesMs) && nowMs > closesMs) {
    return "closed";
  }
  return "open";
}

function windowRank(status: QuizWindowStatus): number {
  switch (status) {
    case "open":
      return 0;
    case "upcoming":
      return 1;
    case "closed":
      return 2;
  }
}

export function sortStudentQuizzes(
  items: StudentQuizListItem[],
  nowMs: number,
): StudentQuizListItem[] {
  return [...items].sort((a, b) => {
    const statusA = getQuizWindowStatus(a, nowMs);
    const statusB = getQuizWindowStatus(b, nowMs);
    const rankDiff = windowRank(statusA) - windowRank(statusB);
    if (rankDiff !== 0) {
      return rankDiff;
    }

    const opensA = new Date(a.assignment.opens_at).getTime();
    const opensB = new Date(b.assignment.opens_at).getTime();
    const closesA = new Date(a.assignment.closes_at).getTime();
    const closesB = new Date(b.assignment.closes_at).getTime();

    if (statusA === "open") {
      return (Number.isNaN(opensB) ? 0 : opensB) - (Number.isNaN(opensA) ? 0 : opensA);
    }
    if (statusA === "upcoming") {
      return (Number.isNaN(opensA) ? 0 : opensA) - (Number.isNaN(opensB) ? 0 : opensB);
    }
    return (Number.isNaN(closesB) ? 0 : closesB) - (Number.isNaN(closesA) ? 0 : closesA);
  });
}

export function formatCountdown(remainingMs: number): string {
  const safeSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${Math.max(0, Math.round(seconds))} sec`;
  }
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} min`;
  }
  if (minutes === 0) {
    return `${hours} h`;
  }
  return `${hours} h ${minutes} min`;
}

export function formatAlmatyDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return `${ALMATY_FORMATTER.format(date)} (Asia/Almaty)`;
}

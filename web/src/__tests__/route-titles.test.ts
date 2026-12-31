import { describe, expect, it } from "vitest";
import { metadata as loginMetadata } from "@/app/login/layout";
import { metadata as dashboardMetadata } from "@/app/dashboard/layout";
import { metadata as quizMetadata } from "@/app/quizzes/[quizId]/layout";
import { metadata as attemptMetadata } from "@/app/attempts/[attemptId]/layout";
import { metadata as risksMetadata } from "@/app/risks/layout";
import { metadata as riskDetailMetadata } from "@/app/risks/[riskId]/layout";

describe("per-route document titles", () => {
  it("exports a unique static Examory title for every route without student identifiers", () => {
    const entries = [
      { route: "/login", title: loginMetadata.title },
      { route: "/dashboard", title: dashboardMetadata.title },
      { route: "/quizzes/[quizId]", title: quizMetadata.title },
      { route: "/attempts/[attemptId]", title: attemptMetadata.title },
      { route: "/risks", title: risksMetadata.title },
      { route: "/risks/[riskId]", title: riskDetailMetadata.title },
    ];

    const titles = entries.map((entry) => {
      expect(typeof entry.title).toBe("string");
      const value = String(entry.title);
      expect(value).toContain("Examory");
      expect(value).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/i);
      expect(value).not.toMatch(/stu-|student|quiz-|att-|risk-/i);
      return value;
    });

    expect(new Set(titles).size).toBe(entries.length);
  });
});

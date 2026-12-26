import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../http/app.js";
import { MemoryAnalyticsStore } from "../store/memoryStore.js";

describe("LMS-16 dashboard APIs & Chart.js prototypes", () => {
  it("serves synthetic fixture dashboards for student and teacher", async () => {
    const app = createApp({ store: new MemoryAnalyticsStore() });

    const student = await request(app).get(
      "/v1/analytics/dashboards/student/stu-demo?course_id=c_se101&fixture=1",
    );
    expect(student.status).toBe(200);
    expect(student.body.synthetic_fixture).toBe(true);
    expect(student.body.freshness.timezone).toBe("Asia/Almaty");
    expect(student.body.weak_topics).toHaveLength(2);

    const teacher = await request(app).get(
      "/v1/analytics/dashboards/teacher/SE-2424?course_id=c_se101&fixture=1",
    );
    expect(teacher.status).toBe(200);
    expect(teacher.body.synthetic_fixture).toBe(true);
    expect(teacher.body.learning_support.student_id).toBeNull();
    expect(teacher.body.variant_comparison.status).toBe("candidate");
  });

  it("validates variant comparison query parameters", async () => {
    const app = createApp({ store: new MemoryAnalyticsStore() });

    const badThreshold = await request(app).get(
      "/v1/analytics/variants/q1/v1/comparison?pass_threshold=1.5",
    );
    expect(badThreshold.status).toBe(400);

    const emptyComparison = await request(app).get(
      "/v1/analytics/variants/q1/v1/comparison?as_of=2026-12-26T00:00:00Z",
    );
    expect(emptyComparison.status).toBe(200);
    expect(emptyComparison.body.status).toBe("insufficient_comparable_evidence");
    expect(emptyComparison.body.risk_event).toBeNull();
  });

  it("serves static Chart.js prototypes and offline vendor bundle", async () => {
    const app = createApp({ store: new MemoryAnalyticsStore() });

    const index = await request(app).get("/prototypes/index.html");
    expect(index.status).toBe(200);
    expect(index.text).toContain("Chart.js Dashboard Prototypes");

    const studentHtml = await request(app).get("/prototypes/student-dashboard.html");
    expect(studentHtml.status).toBe(200);

    const teacherHtml = await request(app).get("/prototypes/teacher-dashboard.html");
    expect(teacherHtml.status).toBe(200);

    const chartVendor = await request(app).get("/prototypes/vendor/chart.umd.min.js");
    expect(chartVendor.status).toBe(200);
  });
});

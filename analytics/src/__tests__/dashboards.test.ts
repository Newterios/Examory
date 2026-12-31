import request from "supertest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createApp } from "../http/app.js";
import { MemoryAnalyticsStore } from "../store/memoryStore.js";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const prototypesDir = path.resolve(currentDir, "../../prototypes");

describe("T-024 Part 2 HTTP surface & gated Chart.js prototypes", () => {
  it("returns 404 for all five removed summary, dashboard, and variant routes", async () => {
    const app = createApp({ store: new MemoryAnalyticsStore() });

    for (const url of [
      "/v1/analytics/students/stu-demo/summary",
      "/v1/analytics/groups/SE-2424/summary",
      "/v1/analytics/dashboards/student/stu-demo?course_id=c_se101&fixture=1",
      "/v1/analytics/dashboards/teacher/SE-2424?course_id=c_se101&fixture=1",
      "/v1/analytics/variants/q1/v1/comparison?as_of=2026-12-26T00:00:00Z",
    ]) {
      const res = await request(app).get(url);
      expect(res.status, url).toBe(404);
      expect(res.headers["content-type"]).toContain("application/problem+json");
      expect(res.body.code).toBe("not_found");
    }
  });

  it("gates /prototypes behind enablePrototypes / ANALYTICS_PROTOTYPES=enabled", async () => {
    const original = process.env.ANALYTICS_PROTOTYPES;
    delete process.env.ANALYTICS_PROTOTYPES;
    try {
      const defaultApp = createApp({ store: new MemoryAnalyticsStore() });
      for (const url of [
        "/prototypes/index.html",
        "/prototypes/student-dashboard.html",
        "/prototypes/teacher-dashboard.html",
        "/prototypes/fixtures/student.json",
        "/prototypes/vendor/chart.umd.min.js",
      ]) {
        expect((await request(defaultApp).get(url)).status, url).toBe(404);
      }

      const enabledApp = createApp({
        store: new MemoryAnalyticsStore(),
        enablePrototypes: true,
      });

      const index = await request(enabledApp).get("/prototypes/index.html");
      expect(index.status).toBe(200);
      expect(index.text).toContain("Synthetic data");

      const studentHtml = await request(enabledApp).get("/prototypes/student-dashboard.html");
      expect(studentHtml.status).toBe(200);
      expect(studentHtml.text).toContain("Synthetic data");

      const teacherHtml = await request(enabledApp).get("/prototypes/teacher-dashboard.html");
      expect(teacherHtml.status).toBe(200);
      expect(teacherHtml.text).toContain("Synthetic data");

      const studentFixture = await request(enabledApp).get("/prototypes/fixtures/student.json");
      expect(studentFixture.status).toBe(200);
      expect(studentFixture.body.synthetic_data).toBe(true);

      const teacherFixture = await request(enabledApp).get("/prototypes/fixtures/teacher.json");
      expect(teacherFixture.status).toBe(200);
      expect(teacherFixture.body.synthetic_data).toBe(true);

      const chartVendor = await request(enabledApp).get("/prototypes/vendor/chart.umd.min.js");
      expect(chartVendor.status).toBe(200);
    } finally {
      if (original === undefined) {
        delete process.env.ANALYTICS_PROTOTYPES;
      } else {
        process.env.ANALYTICS_PROTOTYPES = original;
      }
    }
  });

  it("prototype scripts read static JSON fixtures and escape dynamic HTML values", () => {
    for (const [file, fixturePath] of [
      ["student-dashboard.js", "./fixtures/student.json"],
      ["teacher-dashboard.js", "./fixtures/teacher.json"],
    ] as const) {
      const src = readFileSync(path.join(prototypesDir, file), "utf8");
      expect(src).toContain(`fetch("${fixturePath}")`);
      expect(src).not.toContain("/v1/analytics/dashboards/");
      expect(src).toContain("function escapeHtml(");
      expect(src).toContain(".replaceAll(\"<\", \"&lt;\")");
      expect(src).toContain(".replaceAll(\">\", \"&gt;\")");
      expect(src).toContain(".replaceAll('\"', \"&quot;\")");
      expect(src).toContain(".replaceAll(\"'\", \"&#39;\")");

      // Execute escapeHtml in isolation to verify its output on untrusted text.
      const match = src.match(/function escapeHtml\(value\)\s*\{[\s\S]*?\n {2}\}/);
      expect(match).not.toBeNull();
      const fn = new Function(`${match![0]}; return escapeHtml;`)() as (v: unknown) => string;
      expect(fn(`<img src=x onerror="alert('1')">&`)).toBe(
        "&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;&amp;",
      );

      // Missing values must render as "—" rather than zero or bare "%".
      expect(src).not.toMatch(/pass_rate\s*\?\?\s*0/);
      expect(src).not.toContain("Number(data.progress.percentage).toFixed");
      const fmtMatch = src.match(/function formatPct\(value, decimals\)\s*\{[\s\S]*?\n {2}\}/);
      expect(fmtMatch).not.toBeNull();
      const formatPct = new Function(`${match![0]}; ${fmtMatch![0]}; return formatPct;`)() as (
        v: unknown,
        d?: number,
      ) => string;
      expect(formatPct(null, 1)).toBe("—");
      expect(formatPct(undefined)).toBe("—");
      expect(formatPct(64.29, 1)).toBe("64.3%");
      expect(formatPct(48.5)).toBe("48.5%");
    }

    const teacherSrc = readFileSync(path.join(prototypesDir, "teacher-dashboard.js"), "utf8");
    const rateMatch = teacherSrc.match(/function toPassRatePct\(rate\)\s*\{[\s\S]*?\n {2}\}/);
    const labelMatch = teacherSrc.match(/function variantStatusLabel\(vc\)\s*\{[\s\S]*?\n {2}\}/);
    const escMatch = teacherSrc.match(/function escapeHtml\(value\)\s*\{[\s\S]*?\n {2}\}/);
    expect(rateMatch).not.toBeNull();
    expect(labelMatch).not.toBeNull();
    const toPassRatePct = new Function(`${rateMatch![0]}; return toPassRatePct;`)() as (
      v: unknown,
    ) => number | null;
    expect(toPassRatePct(null)).toBeNull();
    expect(toPassRatePct(undefined)).toBeNull();
    expect(toPassRatePct(0.55)).toBe(55);

    const variantStatusLabel = new Function(
      `${escMatch![0]}; ${labelMatch![0]}; return variantStatusLabel;`,
    )() as (vc: { status: string; delta_pp?: number }) => string;
    expect(variantStatusLabel({ status: "no_signal" })).toBe("No signal");
    expect(variantStatusLabel({ status: "insufficient_comparable_evidence" })).toBe(
      "Insufficient comparable evidence",
    );
    expect(variantStatusLabel({ status: "candidate", delta_pp: 20 })).toBe(
      "Review candidate (+20 pp)",
    );
  });
});

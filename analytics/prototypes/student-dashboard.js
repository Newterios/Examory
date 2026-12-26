(() => {
  const bannerEl = document.getElementById("state-banner");
  const contentEl = document.getElementById("dashboard-content");
  const freshnessEl = document.getElementById("freshness-meta");
  let charts = [];
  let cachedData = null;

  function destroyCharts() {
    charts.forEach((c) => c.destroy());
    charts = [];
  }

  function formatAlmaty(iso) {
    return (
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Almaty",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso)) + " (Asia/Almaty)"
    );
  }

  function setActiveButton(state) {
    document.querySelectorAll(".state-btn").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.state === state));
    });
  }

  async function loadFixture() {
    if (cachedData) return cachedData;
    const res = await fetch("/v1/analytics/dashboards/student/stu-demo?course_id=c_se101&fixture=1");
    if (!res.ok) throw new Error("Failed to load student fixture");
    cachedData = await res.json();
    return cachedData;
  }

  function renderPopulated(data, isStale) {
    destroyCharts();
    freshnessEl.textContent = `Last refresh: ${formatAlmaty(data.freshness.refreshed_at)}`;
    if (isStale) {
      bannerEl.hidden = false;
      bannerEl.className = "banner banner-warning";
      bannerEl.setAttribute("role", "alert");
      bannerEl.textContent =
        "Data may be stale: event stream is delayed. Showing last available aggregate through " +
        formatAlmaty(data.freshness.data_coverage_end) +
        ".";
    } else {
      bannerEl.hidden = false;
      bannerEl.className = "banner banner-info";
      bannerEl.setAttribute("role", "status");
      bannerEl.textContent =
        "Synthetic fixture data for prototype review only. Timing alone never marks an answer incorrect.";
    }

    contentEl.innerHTML = `
      <div class="kpi-row">
        <div class="kpi">
          <div class="kpi-label">Material progress</div>
          <div class="kpi-value">${data.progress.percentage.toFixed(1)}% (${data.progress.completed_count}/${data.progress.eligible_count})</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Latest quiz score</div>
          <div class="kpi-value">${data.score_trend[data.score_trend.length - 1].percentage}%</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Weak topics</div>
          <div class="kpi-value">${data.weak_topics.filter((t) => t.status === "weak").length}</div>
        </div>
      </div>

      <div class="grid grid-2">
        <section class="card">
          <h2>Module progress</h2>
          <div class="chart-wrap">
            <canvas id="module-progress-chart" role="img" aria-label="Bar chart of module completion percentage"></canvas>
          </div>
          <div class="table-wrap">
            <table>
              <caption>Accessible table alternative: module progress</caption>
              <thead><tr><th>Module</th><th>Completed</th><th>%</th></tr></thead>
              <tbody>
                ${data.progress.by_module
                  .map(
                    (m) =>
                      `<tr><td>${m.title}</td><td>${m.completed}/${m.eligible}</td><td>${m.percentage}%</td></tr>`,
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <h2>Normalized quiz score trend</h2>
          <div class="chart-wrap">
            <canvas id="score-trend-chart" role="img" aria-label="Line chart of normalized quiz scores"></canvas>
          </div>
          <div class="table-wrap">
            <table>
              <caption>Accessible table alternative: normalized quiz score trend</caption>
              <thead><tr><th>Quiz</th><th>Date (Asia/Almaty)</th><th>Score</th></tr></thead>
              <tbody>
                ${data.score_trend
                  .map(
                    (p) =>
                      `<tr><td>${p.label}</td><td>${formatAlmaty(p.occurred_at)}</td><td>${p.percentage}%</td></tr>`,
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <h2>Weak topics</h2>
          <ul class="list">
            ${data.weak_topics
              .map(
                (t) => `
                <li>
                  <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
                    <strong>${t.topic_name}</strong>
                    <span class="badge ${t.status === "weak" ? "badge-warn" : ""}">
                      ${t.status === "weak" ? "Needs review" : "Insufficient data"}
                    </span>
                  </div>
                  <div class="meta" style="margin-top:4px">${t.explanation}</div>
                </li>`,
              )
              .join("")}
          </ul>
        </section>

        <section class="card">
          <h2>Recommended materials &amp; deadlines</h2>
          <ul class="list">
            ${data.recommendations
              .map(
                (r) =>
                  `<li><strong>${r.title}</strong><div class="meta">${r.reason}</div></li>`,
              )
              .join("")}
            ${data.deadlines
              .map(
                (d) => `
                <li>
                  <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
                    <strong>${d.title}</strong>
                    <span class="badge ${d.state === "overdue" ? "badge-warn" : "badge-accent"}">
                      ${d.state === "overdue" ? "Overdue" : "Upcoming"}
                    </span>
                  </div>
                  <div class="meta">${formatAlmaty(d.deadline_at)}</div>
                </li>`,
              )
              .join("")}
          </ul>
        </section>
      </div>
    `;

    charts.push(
      new Chart(document.getElementById("module-progress-chart"), {
        type: "bar",
        data: {
          labels: data.progress.by_module.map((m) => m.title),
          datasets: [
            {
              label: "Completion %",
              data: data.progress.by_module.map((m) => m.percentage),
              backgroundColor: "#1F3A5F",
              borderRadius: 4,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { min: 0, max: 100 } },
        },
      }),
    );

    charts.push(
      new Chart(document.getElementById("score-trend-chart"), {
        type: "line",
        data: {
          labels: data.score_trend.map((p) => p.label),
          datasets: [
            {
              label: "Normalized score %",
              data: data.score_trend.map((p) => p.percentage),
              borderColor: "#1F3A5F",
              backgroundColor: "rgba(31,58,95,0.12)",
              fill: true,
              tension: 0.25,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { min: 0, max: 100 } },
        },
      }),
    );
  }

  async function renderState(state) {
    setActiveButton(state);
    if (state === "loading") {
      destroyCharts();
      bannerEl.hidden = true;
      contentEl.innerHTML = `<section class="card" role="status" aria-busy="true" style="margin-top:24px">Loading student dashboard…</section>`;
      return;
    }
    if (state === "empty") {
      destroyCharts();
      bannerEl.hidden = true;
      freshnessEl.textContent = "No activity recorded yet";
      contentEl.innerHTML = `<section class="card" style="margin-top:24px"><h2>No activity yet</h2><p class="subtitle">Complete course materials or take an assigned quiz to see progress and recommendations.</p></section>`;
      return;
    }
    if (state === "error") {
      destroyCharts();
      bannerEl.hidden = false;
      bannerEl.className = "banner banner-error";
      bannerEl.setAttribute("role", "alert");
      bannerEl.textContent =
        "Unable to load analytics right now. Failed retrieval is never shown as a zero score.";
      contentEl.innerHTML = `<section class="card" style="margin-top:24px"><button class="state-btn" type="button" id="retry-btn">Retry</button></section>`;
      document.getElementById("retry-btn").addEventListener("click", () => void renderState("populated"));
      return;
    }
    try {
      const data = await loadFixture();
      renderPopulated(data, state === "stale");
    } catch {
      void renderState("error");
    }
  }

  document.querySelectorAll(".state-btn").forEach((btn) => {
    btn.addEventListener("click", () => void renderState(btn.dataset.state));
  });

  void renderState("populated");
})();

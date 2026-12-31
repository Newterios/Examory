(() => {
  const bannerEl = document.getElementById("state-banner");
  const contentEl = document.getElementById("dashboard-content");
  const freshnessEl = document.getElementById("freshness-meta");
  let charts = [];
  let cachedData = null;

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function formatPct(value, decimals) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }
    const num = Number(value);
    return `${decimals === undefined ? escapeHtml(num) : num.toFixed(decimals)}%`;
  }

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
    const res = await fetch("./fixtures/student.json");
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
        "Synthetic data — stale preview: event stream is delayed. Showing last available aggregate through " +
        formatAlmaty(data.freshness.data_coverage_end) +
        ".";
    } else {
      bannerEl.hidden = false;
      bannerEl.className = "banner banner-info";
      bannerEl.setAttribute("role", "status");
      bannerEl.textContent =
        "Synthetic data for prototype review only. Timing alone never marks an answer incorrect.";
    }

    const latestScore =
      data.score_trend.length > 0
        ? formatPct(data.score_trend[data.score_trend.length - 1].percentage)
        : "—";

    contentEl.innerHTML = `
      <div class="kpi-row">
        <div class="kpi">
          <div class="kpi-label">Material progress</div>
          <div class="kpi-value">${formatPct(data.progress.percentage, 1)} (${escapeHtml(data.progress.completed_count)}/${escapeHtml(data.progress.eligible_count)})</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Latest quiz score</div>
          <div class="kpi-value">${latestScore}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Weak topics</div>
          <div class="kpi-value">${escapeHtml(data.weak_topics.filter((t) => t.status === "weak").length)}</div>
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
                      `<tr><td>${escapeHtml(m.title)}</td><td>${escapeHtml(m.completed)}/${escapeHtml(m.eligible)}</td><td>${formatPct(m.percentage)}</td></tr>`,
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
                      `<tr><td>${escapeHtml(p.label)}</td><td>${escapeHtml(formatAlmaty(p.occurred_at))}</td><td>${formatPct(p.percentage)}</td></tr>`,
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
                  <div class="row-between">
                    <strong>${escapeHtml(t.topic_name)}</strong>
                    <span class="badge ${t.status === "weak" ? "badge-warn" : ""}">
                      ${t.status === "weak" ? "Needs review" : "Insufficient data"}
                    </span>
                  </div>
                  <div class="meta" style="margin-top:4px">${escapeHtml(t.explanation)}</div>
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
                  `<li><strong>${escapeHtml(r.title)}</strong><div class="meta">${escapeHtml(r.reason)}</div></li>`,
              )
              .join("")}
            ${data.deadlines
              .map(
                (d) => `
                <li>
                  <div class="row-between">
                    <strong>${escapeHtml(d.title)}</strong>
                    <span class="badge ${d.state === "overdue" ? "badge-warn" : "badge-accent"}">
                      ${d.state === "overdue" ? "Overdue" : "Upcoming"}
                    </span>
                  </div>
                  <div class="meta">${escapeHtml(formatAlmaty(d.deadline_at))}</div>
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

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

  function toPassRatePct(rate) {
    if (rate === null || rate === undefined || !Number.isFinite(Number(rate))) {
      return null;
    }
    return Math.round(Number(rate) * 100);
  }

  function variantStatusLabel(vc) {
    if (vc.status === "candidate") {
      return `Review candidate (+${escapeHtml(vc.delta_pp)} pp)`;
    }
    if (vc.status === "no_signal") {
      return "No signal";
    }
    return "Insufficient comparable evidence";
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
    const res = await fetch("./fixtures/teacher.json");
    if (!res.ok) throw new Error("Failed to load teacher fixture");
    cachedData = await res.json();
    return cachedData;
  }

  function renderPopulated(data, mode) {
    destroyCharts();
    freshnessEl.textContent = `Last refresh: ${formatAlmaty(data.freshness.refreshed_at)}`;
    if (mode === "stale") {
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
        "Synthetic data. Variant comparison is a population-level hypothesis, never an individual accusation.";
    }

    const vc =
      mode === "insufficient"
        ? data.insufficient_variant_example
        : data.variant_comparison;

    const recentPct = toPassRatePct(vc.recent_window.pass_rate);
    const baselinePct = toPassRatePct(vc.baseline_window.pass_rate);

    contentEl.innerHTML = `
      <div class="kpi-row">
        <div class="kpi">
          <div class="kpi-label">Group quiz average</div>
          <div class="kpi-value">${formatPct(data.group_performance.average_pct)}</div>
          <div class="meta">${escapeHtml(data.group_performance.scored_students)}/${escapeHtml(data.group_performance.roster_size)} students scored</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Material completion</div>
          <div class="kpi-value">${formatPct(data.group_performance.material_completion_pct)}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Late submissions</div>
          <div class="kpi-value">${data.group_performance.late_submissions === null || data.group_performance.late_submissions === undefined ? "—" : escapeHtml(data.group_performance.late_submissions)}</div>
        </div>
      </div>

      <div class="grid grid-2">
        <section class="card">
          <h2>Score distribution</h2>
          <div class="chart-wrap">
            <canvas id="dist-chart" role="img" aria-label="Histogram of student average quiz scores"></canvas>
          </div>
          <div class="table-wrap">
            <table>
              <caption>Accessible table alternative: score distribution</caption>
              <thead><tr><th>Bucket</th><th>Students</th></tr></thead>
              <tbody>
                ${data.group_performance.distribution
                  .map((b) => `<tr><td>${escapeHtml(b.bucket)}</td><td>${escapeHtml(b.students)}</td></tr>`)
                  .join("")}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <h2>Group score trend</h2>
          <div class="chart-wrap">
            <canvas id="trend-chart" role="img" aria-label="Line chart of weekly group score average"></canvas>
          </div>
          <div class="table-wrap">
            <table>
              <caption>Accessible table alternative: weekly group average</caption>
              <thead><tr><th>Period</th><th>Average %</th></tr></thead>
              <tbody>
                ${data.group_performance.trend
                  .map((t) => `<tr><td>${escapeHtml(t.label)}</td><td>${formatPct(t.average_pct)}</td></tr>`)
                  .join("")}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card card-wide">
          <div class="row-between" style="margin-bottom:8px">
            <h2 style="margin:0">Variant comparison (${escapeHtml(vc.quiz_id)} · ${escapeHtml(vc.variant_id)})</h2>
            <span class="badge ${vc.status === "candidate" ? "badge-warn" : ""}">
              ${variantStatusLabel(vc)}
            </span>
          </div>
          <p class="meta" style="margin:0 0 12px">${escapeHtml(vc.explanation)}</p>
          <div class="chart-wrap">
            <canvas id="variant-chart" role="img" aria-label="Grouped bar chart comparing baseline and recent variant pass rates"></canvas>
          </div>
          <div class="table-wrap">
            <table>
              <caption>Accessible table alternative: variant pass-rate comparison</caption>
              <thead><tr><th>Window</th><th>Distinct students</th><th>Pass rate</th></tr></thead>
              <tbody>
                <tr><td>Baseline (30 d)</td><td>${escapeHtml(vc.baseline_window.students)}</td><td>${formatPct(baselinePct)}</td></tr>
                <tr><td>Recent (7 d)</td><td>${escapeHtml(vc.recent_window.students)}</td><td>${formatPct(recentPct)}</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="card card-wide">
          <h2>Students needing learning support</h2>
          <p class="meta" style="margin:0 0 12px">
            Learning-support classification only — not an academic-integrity signal.
          </p>
          <ul class="list">
            ${data.learning_support.items
              .map(
                (item) => `
                <li>
                  <div class="row-between">
                    <strong>${escapeHtml(item.student_id)}</strong>
                    <span class="badge badge-accent">Learning support</span>
                  </div>
                  <div class="meta" style="margin-top:4px">
                    Reason: ${escapeHtml(item.reason)} · Quiz avg: ${formatPct(item.quiz_average)} (${escapeHtml(item.scored_quizzes)} quizzes) · Overdue required: ${escapeHtml(item.overdue_required)}
                  </div>
                </li>`,
              )
              .join("")}
          </ul>
        </section>
      </div>
    `;

    charts.push(
      new Chart(document.getElementById("dist-chart"), {
        type: "bar",
        data: {
          labels: data.group_performance.distribution.map((b) => b.bucket),
          datasets: [
            {
              label: "Students",
              data: data.group_performance.distribution.map((b) => b.students),
              backgroundColor: "#1F3A5F",
              borderRadius: 4,
            },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false },
      }),
    );

    charts.push(
      new Chart(document.getElementById("trend-chart"), {
        type: "line",
        data: {
          labels: data.group_performance.trend.map((t) => t.label),
          datasets: [
            {
              label: "Group average %",
              data: data.group_performance.trend.map((t) => t.average_pct),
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

    charts.push(
      new Chart(document.getElementById("variant-chart"), {
        type: "bar",
        data: {
          labels: ["Baseline (30 d)", "Recent (7 d)"],
          datasets: [
            {
              label: "Pass rate %",
              data: [baselinePct, recentPct],
              backgroundColor:
                vc.status === "candidate"
                  ? ["#5B6472", "#B45309"]
                  : ["#5B6472", "#1F3A5F"],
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
  }

  async function renderState(state) {
    setActiveButton(state);
    if (state === "loading") {
      destroyCharts();
      bannerEl.hidden = true;
      contentEl.innerHTML = `<section class="card" role="status" aria-busy="true" style="margin-top:24px">Loading teacher dashboard…</section>`;
      return;
    }
    if (state === "empty") {
      destroyCharts();
      bannerEl.hidden = true;
      freshnessEl.textContent = "No pending signals";
      contentEl.innerHTML = `<section class="card" style="margin-top:24px"><h2>No pending signals</h2><p class="subtitle">No students match the learning-support threshold and no analytics events are available yet.</p></section>`;
      return;
    }
    if (state === "error") {
      destroyCharts();
      bannerEl.hidden = false;
      bannerEl.className = "banner banner-error";
      bannerEl.setAttribute("role", "alert");
      bannerEl.textContent = "Unable to load teacher analytics right now.";
      contentEl.innerHTML = `<section class="card" style="margin-top:24px"><button class="state-btn" type="button" id="retry-btn">Retry</button></section>`;
      document.getElementById("retry-btn").addEventListener("click", () => void renderState("populated"));
      return;
    }
    try {
      const data = await loadFixture();
      renderPopulated(data, state);
    } catch {
      void renderState("error");
    }
  }

  document.querySelectorAll(".state-btn").forEach((btn) => {
    btn.addEventListener("click", () => void renderState(btn.dataset.state));
  });

  void renderState("populated");
})();

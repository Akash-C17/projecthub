(function () {
  const state = {
    mode: "connecting", // "live" | "demo"
    window: "1h",
    selectedServiceId: null,
    alertFilter: "all",
    logLevel: "ALL",
    logSearch: "",
    streaming: true,
    eventSource: null,
    demoTimer: null,
    overview: null,
  };

  const el = {
    modeBadge: document.getElementById("modeBadge"),
    liveDot: document.getElementById("liveDot"),
    streamLabel: document.getElementById("streamLabel"),
    streamToggleBtn: document.getElementById("streamToggleBtn"),
    tickNowBtn: document.getElementById("tickNowBtn"),
    clearScopeBtn: document.getElementById("clearScopeBtn"),
    kpiUptime: document.getElementById("kpiUptime"),
    kpiServiceSummary: document.getElementById("kpiServiceSummary"),
    kpiLatency: document.getElementById("kpiLatency"),
    kpiScopeMeta: document.getElementById("kpiScopeMeta"),
    kpiRps: document.getElementById("kpiRps"),
    kpiUpdated: document.getElementById("kpiUpdated"),
    kpiError: document.getElementById("kpiError"),
    kpiAlerts: document.getElementById("kpiAlerts"),
    kpiAlertAck: document.getElementById("kpiAlertAck"),
    servicesGrid: document.getElementById("servicesGrid"),
    chaosServiceSelect: document.getElementById("chaosServiceSelect"),
    chaosScenarioSelect: document.getElementById("chaosScenarioSelect"),
    chaosApplyBtn: document.getElementById("chaosApplyBtn"),
    latencyChart: document.getElementById("latencyChart"),
    errorChart: document.getElementById("errorChart"),
    latencyTooltip: document.getElementById("latencyTooltip"),
    errorTooltip: document.getElementById("errorTooltip"),
    alertsList: document.getElementById("alertsList"),
    deploymentsList: document.getElementById("deploymentsList"),
    logsTable: document.getElementById("logsTable"),
    logSearchInput: document.getElementById("logSearchInput"),
    toggleRuleFormBtn: document.getElementById("toggleRuleFormBtn"),
    ruleForm: document.getElementById("ruleForm"),
    ruleName: document.getElementById("ruleName"),
    ruleService: document.getElementById("ruleService"),
    ruleMetric: document.getElementById("ruleMetric"),
    ruleThreshold: document.getElementById("ruleThreshold"),
    ruleSeverity: document.getElementById("ruleSeverity"),
    toggleDeployFormBtn: document.getElementById("toggleDeployFormBtn"),
    deployForm: document.getElementById("deployForm"),
    deployService: document.getElementById("deployService"),
    deployVersion: document.getElementById("deployVersion"),
    deployEnv: document.getElementById("deployEnv"),
    deployNotes: document.getElementById("deployNotes"),
  };

  function fmtTime(iso) {
    if (!iso) return "--";
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  async function apiFetch(path, options = {}) {
    const res = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function bootstrap() {
    try {
      await apiFetch("./api/health");
      state.mode = "live";
      el.modeBadge.textContent = "FastAPI + SSE";
      await refreshOverview();
      startStream();
    } catch (_err) {
      state.mode = "demo";
      el.modeBadge.textContent = "Static Demo Mode";
      state.overview = window.PulseOpsDemoSim.getOverview(state.window, state.selectedServiceId);
      renderAll();
      startDemoTimer();
    }
  }

  async function refreshOverview() {
    if (state.mode === "demo") {
      state.overview = window.PulseOpsDemoSim.getOverview(state.window, state.selectedServiceId);
      renderAll();
      return;
    }
    const params = new URLSearchParams({ window: state.window });
    if (state.selectedServiceId) params.set("service_id", state.selectedServiceId);
    state.overview = await apiFetch(`./api/overview?${params.toString()}`);
    renderAll();
  }

  function startStream() {
    stopStream();
    if (!state.streaming || state.mode !== "live") return;
    const params = new URLSearchParams({ window: state.window });
    if (state.selectedServiceId) params.set("service_id", state.selectedServiceId);
    const es = new EventSource(`./api/stream?${params.toString()}`);
    es.addEventListener("telemetry", (ev) => {
      const parsed = JSON.parse(ev.data);
      if (parsed.overview) {
        state.overview = parsed.overview;
        renderAll();
      }
    });
    es.onerror = () => {
      es.close();
    };
    state.eventSource = es;
  }

  function stopStream() {
    if (state.eventSource) {
      state.eventSource.close();
      state.eventSource = null;
    }
    if (state.demoTimer) {
      clearInterval(state.demoTimer);
      state.demoTimer = null;
    }
  }

  function startDemoTimer() {
    stopStream();
    if (!state.streaming || state.mode !== "demo") return;
    state.demoTimer = setInterval(() => {
      window.PulseOpsDemoSim.tick();
      state.overview = window.PulseOpsDemoSim.getOverview(state.window, state.selectedServiceId);
      renderAll();
    }, 2500);
  }

  function populateServiceSelects(services) {
    if (el.chaosServiceSelect.options.length === services.length) return;
    el.chaosServiceSelect.innerHTML = "";
    el.deployService.innerHTML = "";
    el.ruleService.innerHTML = `<option value="*">All Services (*)</option>`;
    for (const svc of services) {
      el.chaosServiceSelect.add(new Option(svc.name, svc.id));
      el.deployService.add(new Option(svc.name, svc.id));
      el.ruleService.add(new Option(svc.name, svc.id));
    }
  }

  function renderAll() {
    if (!state.overview) return;
    const { summary, services, timeseries, deployments, alerts, logs } = state.overview;
    populateServiceSelects(services);

    el.kpiUptime.textContent = `${summary.fleet_uptime_pct.toFixed(2)}%`;
    el.kpiServiceSummary.textContent = `${summary.status_counts.healthy} healthy · ${summary.status_counts.degraded} degraded · ${summary.status_counts.critical} critical`;
    el.kpiLatency.textContent = `${summary.avg_p95_latency_ms.toFixed(1)} ms`;
    el.kpiScopeMeta.textContent = state.selectedServiceId ? `Scope: ${state.selectedServiceId}` : "Scope: All services";
    el.kpiRps.textContent = `${summary.total_rps.toFixed(0)} req/s`;
    el.kpiUpdated.textContent = `Last sample: ${fmtTime(state.overview.generated_at)}`;
    el.kpiError.textContent = `${summary.avg_error_rate_pct.toFixed(2)}%`;
    el.kpiAlerts.textContent = String(summary.firing_alerts);
    el.kpiAlertAck.textContent = `${summary.acknowledged_alerts} acknowledged`;

    el.clearScopeBtn.classList.toggle("hidden", !state.selectedServiceId);

    renderServices(services);
    renderChart(el.latencyChart, el.latencyTooltip, timeseries, [
      { key: "p50_latency_ms", label: "p50", color: "#10b981", unit: "ms" },
      { key: "p95_latency_ms", label: "p95", color: "#38bdf8", unit: "ms" },
      { key: "p99_latency_ms", label: "p99", color: "#a855f7", unit: "ms" },
    ]);
    renderChart(el.errorChart, el.errorTooltip, timeseries, [
      { key: "error_rate_pct", label: "Error", color: "#ef4444", unit: "%", scaleToMax: false },
      { key: "rps", label: "RPS", color: "#38bdf8", unit: "req/s", secondary: true },
    ]);
    renderAlerts(alerts);
    renderDeployments(deployments);
    renderLogs(logs);
  }

  function renderServices(services) {
    el.servicesGrid.innerHTML = services
      .map((svc) => {
        const selected = state.selectedServiceId === svc.id ? "selected" : "";
        const cpuClass = svc.cpu_pct >= 85 ? "crit" : svc.cpu_pct >= 70 ? "warn" : "";
        const memClass = svc.memory_pct >= 85 ? "crit" : svc.memory_pct >= 75 ? "warn" : "";
        return `
          <div class="service-card ${selected}" data-service-id="${svc.id}">
            <div class="service-top">
              <div>
                <div class="service-name">${svc.name}</div>
                <div class="service-meta">${svc.id} · ${svc.version} · ${svc.region}</div>
              </div>
              <span class="status-badge status-${svc.status}">${svc.status}</span>
            </div>
            <div class="service-metrics">
              <div class="metric-cell"><span>RPS</span><strong>${svc.rps.toFixed(0)}</strong></div>
              <div class="metric-cell"><span>p95</span><strong>${svc.p95_latency_ms.toFixed(0)}ms</strong></div>
              <div class="metric-cell"><span>Errors</span><strong>${svc.error_rate_pct.toFixed(2)}%</strong></div>
              <div class="metric-cell"><span>Uptime</span><strong>${svc.uptime_pct.toFixed(2)}%</strong></div>
            </div>
            <div class="resource-bars">
              <div>
                <div class="bar-label"><span>CPU</span><span>${svc.cpu_pct.toFixed(0)}%</span></div>
                <div class="bar-track"><div class="bar-fill ${cpuClass}" style="width:${Math.min(100, svc.cpu_pct)}%"></div></div>
              </div>
              <div>
                <div class="bar-label"><span>Memory</span><span>${svc.memory_pct.toFixed(0)}%</span></div>
                <div class="bar-track"><div class="bar-fill ${memClass}" style="width:${Math.min(100, svc.memory_pct)}%"></div></div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderChart(canvas, tooltip, points, seriesDefs) {
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 560;
    const height = 220;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const pad = { top: 16, right: 16, bottom: 26, left: 44 };
    const plotW = Math.max(40, width - pad.left - pad.right);
    const plotH = height - pad.top - pad.bottom;

    if (!points || points.length < 2) {
      ctx.fillStyle = "#93a4bd";
      ctx.font = "12px sans-serif";
      ctx.fillText("Waiting for telemetry samples…", pad.left, height / 2);
      return;
    }

    const primaryDefs = seriesDefs.filter((s) => !s.secondary);
    const secondaryDefs = seriesDefs.filter((s) => s.secondary);

    const maxPrimary = Math.max(
      1,
      ...primaryDefs.flatMap((d) => points.map((p) => Number(p[d.key] || 0)))
    ) * 1.15;

    const maxSecondary = secondaryDefs.length
      ? Math.max(1, ...secondaryDefs.flatMap((d) => points.map((p) => Number(p[d.key] || 0)))) * 1.15
      : 1;

    // Grid lines
    ctx.strokeStyle = "rgba(147, 164, 189, 0.14)";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#93a4bd";
    ctx.font = "11px monospace";
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      const val = ((maxPrimary * (4 - i)) / 4).toFixed(maxPrimary < 10 ? 1 : 0);
      ctx.fillText(val, 4, y + 4);
    }

    // X labels
    const labelIdx = [0, Math.floor(points.length / 2), points.length - 1];
    for (const idx of labelIdx) {
      const x = pad.left + (plotW * idx) / (points.length - 1);
      const label = fmtTime(points[idx].recorded_at).slice(0, 5);
      ctx.fillText(label, Math.min(width - 42, Math.max(pad.left, x - 14)), height - 6);
    }

    // Draw each series
    for (const def of seriesDefs) {
      const maxVal = def.secondary ? maxSecondary : maxPrimary;
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      points.forEach((pt, idx) => {
        const x = pad.left + (plotW * idx) / (points.length - 1);
        const y = pad.top + plotH - (Number(pt[def.key] || 0) / maxVal) * plotH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    canvas.onmousemove = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const relX = ev.clientX - rect.left - pad.left;
      const ratio = Math.max(0, Math.min(1, relX / plotW));
      const idx = Math.round(ratio * (points.length - 1));
      const pt = points[idx];
      if (!pt) return;
      const lines = seriesDefs.map((d) => `${d.label}: ${Number(pt[d.key]).toFixed(d.unit === "%" ? 2 : 1)}${d.unit}`);
      tooltip.innerHTML = `<div>${fmtTime(pt.recorded_at)}</div>${lines.map((l) => `<div>${l}</div>`).join("")}`;
      tooltip.style.left = `${Math.min(width - 140, Math.max(10, ev.clientX - rect.left + 12))}px`;
      tooltip.style.top = "14px";
      tooltip.classList.remove("hidden");
    };
    canvas.onmouseleave = () => tooltip.classList.add("hidden");
  }

  function renderAlerts(alerts) {
    const filtered = alerts.filter((a) => {
      if (state.selectedServiceId && a.service_id !== state.selectedServiceId) return false;
      if (state.alertFilter !== "all" && a.status !== state.alertFilter) return false;
      return true;
    });

    if (!filtered.length) {
      el.alertsList.innerHTML = `<div class="item-sub">No alerts match the active filter.</div>`;
      return;
    }

    el.alertsList.innerHTML = filtered
      .map((a) => {
        const ackBtn = a.status === "firing" ? `<button class="btn btn-ghost" data-alert-ack="${a.id}">Ack</button>` : "";
        const resBtn = a.status !== "resolved" ? `<button class="btn btn-secondary" data-alert-resolve="${a.id}">Resolve</button>` : "";
        return `
          <div class="alert-item ${a.status}">
            <div>
              <div class="item-title">${a.title}</div>
              <div class="item-sub">${a.severity.toUpperCase()} · ${a.status.toUpperCase()} · observed ${a.observed_value} (threshold ${a.threshold_value}) · ${fmtTime(a.triggered_at)}</div>
            </div>
            <div class="item-actions">${ackBtn}${resBtn}</div>
          </div>
        `;
      })
      .join("");
  }

  function renderDeployments(deployments) {
    const filtered = state.selectedServiceId
      ? deployments.filter((d) => d.service_id === state.selectedServiceId)
      : deployments;

    el.deploymentsList.innerHTML = filtered
      .map((d) => `
        <div class="deploy-item">
          <div>
            <div class="item-title">${d.service_id} → <strong>${d.version}</strong> <span class="status-badge status-${d.status === "degraded" ? "degraded" : "healthy"}">${d.status}</span></div>
            <div class="item-sub">${d.environment} · ${d.commit_sha} · by ${d.actor} · ${d.duration_sec}s · ${fmtTime(d.created_at)}</div>
            <div class="item-sub">${d.notes}</div>
          </div>
          <div class="item-actions">
            <button class="btn btn-ghost" data-rollback-id="${d.id}">Rollback to ${d.previous_version}</button>
          </div>
        </div>
      `)
      .join("");
  }

  function renderLogs(logs) {
    const q = state.logSearch.trim().toLowerCase();
    const filtered = logs.filter((entry) => {
      if (state.selectedServiceId && entry.service_id !== state.selectedServiceId) return false;
      if (state.logLevel !== "ALL" && entry.level !== state.logLevel) return false;
      if (q && !entry.message.toLowerCase().includes(q) && !entry.trace_id.toLowerCase().includes(q)) return false;
      return true;
    });

    if (!filtered.length) {
      el.logsTable.innerHTML = `<div class="item-sub">No log entries match the current filter.</div>`;
      return;
    }

    el.logsTable.innerHTML = filtered
      .map((entry) => `
        <div class="log-row">
          <span>${fmtTime(entry.created_at)}</span>
          <span class="log-level log-${entry.level}">${entry.level}</span>
          <span>${entry.service_id}</span>
          <span>${entry.trace_id}</span>
          <span>${entry.message}</span>
          <span>${Number(entry.latency_ms).toFixed(1)}ms</span>
        </div>
      `)
      .join("");
  }

  // Event wiring
  document.querySelectorAll(".window-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      document.querySelectorAll(".window-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.window = btn.dataset.window;
      await refreshOverview();
      if (state.mode === "live" && state.streaming) startStream();
    });
  });

  el.streamToggleBtn.addEventListener("click", () => {
    state.streaming = !state.streaming;
    el.liveDot.classList.toggle("paused", !state.streaming);
    el.streamLabel.textContent = state.streaming ? "Live SSE" : "Paused";
    if (state.mode === "live") {
      if (state.streaming) startStream();
      else stopStream();
    } else {
      if (state.streaming) startDemoTimer();
      else stopStream();
    }
  });

  el.tickNowBtn.addEventListener("click", async () => {
    if (state.mode === "demo") {
      window.PulseOpsDemoSim.tick();
      await refreshOverview();
      return;
    }
    const params = new URLSearchParams({ window: state.window });
    if (state.selectedServiceId) params.set("service_id", state.selectedServiceId);
    const res = await apiFetch(`./api/telemetry/tick?${params.toString()}`, { method: "POST" });
    state.overview = res.overview;
    renderAll();
  });

  el.servicesGrid.addEventListener("click", async (ev) => {
    const card = ev.target.closest(".service-card");
    if (!card) return;
    const svcId = card.dataset.serviceId;
    state.selectedServiceId = state.selectedServiceId === svcId ? null : svcId;
    await refreshOverview();
    if (state.mode === "live" && state.streaming) startStream();
  });

  el.clearScopeBtn.addEventListener("click", async () => {
    state.selectedServiceId = null;
    await refreshOverview();
    if (state.mode === "live" && state.streaming) startStream();
  });

  el.chaosApplyBtn.addEventListener("click", async () => {
    const service_id = el.chaosServiceSelect.value;
    const scenario = el.chaosScenarioSelect.value;
    if (state.mode === "demo") {
      window.PulseOpsDemoSim.applyChaos(service_id, scenario);
      await refreshOverview();
      return;
    }
    await apiFetch("./api/telemetry/chaos", {
      method: "POST",
      body: JSON.stringify({ service_id, scenario }),
    });
    await refreshOverview();
  });

  document.getElementById("alertFilterTabs").addEventListener("click", (ev) => {
    const btn = ev.target.closest(".tab-btn");
    if (!btn) return;
    document.querySelectorAll("#alertFilterTabs .tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.alertFilter = btn.dataset.alertFilter;
    if (state.overview) renderAlerts(state.overview.alerts);
  });

  el.alertsList.addEventListener("click", async (ev) => {
    const ackId = ev.target.dataset.alertAck;
    const resId = ev.target.dataset.alertResolve;
    if (!ackId && !resId) return;
    const id = Number(ackId || resId);
    if (state.mode === "demo") {
      window.PulseOpsDemoSim.updateAlert(id, ackId ? "acknowledged" : "resolved");
      await refreshOverview();
      return;
    }
    await apiFetch(`./api/alerts/${id}/${ackId ? "ack" : "resolve"}`, { method: "POST" });
    await refreshOverview();
  });

  el.toggleRuleFormBtn.addEventListener("click", () => el.ruleForm.classList.toggle("hidden"));
  el.toggleDeployFormBtn.addEventListener("click", () => el.deployForm.classList.toggle("hidden"));

  el.ruleForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const payload = {
      name: el.ruleName.value.trim(),
      service_id: el.ruleService.value,
      metric: el.ruleMetric.value,
      operator: ">",
      threshold: Number(el.ruleThreshold.value),
      severity: el.ruleSeverity.value,
    };
    if (state.mode === "demo") {
      window.PulseOpsDemoSim.addRule(payload);
      el.ruleForm.reset();
      el.ruleForm.classList.add("hidden");
      await refreshOverview();
      return;
    }
    await apiFetch("./api/alerts/rules", { method: "POST", body: JSON.stringify(payload) });
    el.ruleForm.reset();
    el.ruleForm.classList.add("hidden");
    await refreshOverview();
  });

  el.deployForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const payload = {
      service_id: el.deployService.value,
      version: el.deployVersion.value.trim(),
      environment: el.deployEnv.value,
      actor: "naveen.kumar",
      notes: el.deployNotes.value.trim(),
    };
    if (state.mode === "demo") {
      window.PulseOpsDemoSim.deploy(payload.service_id, payload.version, payload.environment, payload.notes);
      el.deployForm.reset();
      el.deployForm.classList.add("hidden");
      await refreshOverview();
      return;
    }
    await apiFetch("./api/deployments", { method: "POST", body: JSON.stringify(payload) });
    el.deployForm.reset();
    el.deployForm.classList.add("hidden");
    await refreshOverview();
  });

  el.deploymentsList.addEventListener("click", async (ev) => {
    const depId = ev.target.dataset.rollbackId;
    if (!depId) return;
    if (state.mode === "demo") {
      window.PulseOpsDemoSim.rollback(Number(depId));
      await refreshOverview();
      return;
    }
    await apiFetch(`./api/deployments/${Number(depId)}/rollback`, { method: "POST" });
    await refreshOverview();
  });

  document.getElementById("logLevelTabs").addEventListener("click", (ev) => {
    const btn = ev.target.closest(".tab-btn");
    if (!btn) return;
    document.querySelectorAll("#logLevelTabs .tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.logLevel = btn.dataset.level;
    if (state.overview) renderLogs(state.overview.logs);
  });

  el.logSearchInput.addEventListener("input", (ev) => {
    state.logSearch = ev.target.value;
    if (state.overview) renderLogs(state.overview.logs);
  });

  window.addEventListener("resize", () => {
    if (state.overview) renderAll();
  });

  bootstrap();
})();

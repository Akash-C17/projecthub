/**
 * Deterministic in-browser telemetry simulator for Static / GitHub Pages mode.
 * Activated automatically when the FastAPI backend is unavailable.
 */
(function (global) {
  const STORAGE_KEY = "pulseops_demo_state_v1";

  function nowIso(offsetMinutes = 0) {
    return new Date(Date.now() + offsetMinutes * 60_000).toISOString().replace(/\.\d{3}Z$/, "Z");
  }

  function createInitialState() {
    const services = [
      { id: "api-gateway", name: "API Gateway", tier: "Edge", region: "us-east-1", version: "v2.18.4", status: "healthy", uptime_pct: 99.98, rps: 1420, p50_latency_ms: 18, p95_latency_ms: 42, p99_latency_ms: 74, error_rate_pct: 0.14, cpu_pct: 38, memory_pct: 51, chaos_mode: "normal", updated_at: nowIso() },
      { id: "auth-service", name: "Auth & Token Engine", tier: "Core", region: "us-east-1", version: "v1.11.2", status: "healthy", uptime_pct: 99.99, rps: 610, p50_latency_ms: 14, p95_latency_ms: 31, p99_latency_ms: 52, error_rate_pct: 0.06, cpu_pct: 29, memory_pct: 44, chaos_mode: "normal", updated_at: nowIso() },
      { id: "checkout-engine", name: "Checkout Orchestrator", tier: "Core", region: "eu-west-1", version: "v3.4.0", status: "degraded", uptime_pct: 99.42, rps: 345, p50_latency_ms: 46, p95_latency_ms: 198, p99_latency_ms: 340, error_rate_pct: 2.35, cpu_pct: 76, memory_pct: 79, chaos_mode: "latency_spike", updated_at: nowIso() },
      { id: "billing-worker", name: "Billing & Invoice Worker", tier: "Async", region: "us-west-2", version: "v2.7.1", status: "healthy", uptime_pct: 99.95, rps: 190, p50_latency_ms: 24, p95_latency_ms: 58, p99_latency_ms: 96, error_rate_pct: 0.22, cpu_pct: 41, memory_pct: 56, chaos_mode: "normal", updated_at: nowIso() },
      { id: "search-indexer", name: "Vector Search Indexer", tier: "Data", region: "eu-central-1", version: "v1.9.0", status: "healthy", uptime_pct: 99.91, rps: 480, p50_latency_ms: 21, p95_latency_ms: 64, p99_latency_ms: 118, error_rate_pct: 0.31, cpu_pct: 62, memory_pct: 68, chaos_mode: "normal", updated_at: nowIso() },
      { id: "notification-relay", name: "Webhook & Push Relay", tier: "Edge", region: "ap-south-1", version: "v1.5.3", status: "critical", uptime_pct: 98.75, rps: 275, p50_latency_ms: 58, p95_latency_ms: 245, p99_latency_ms: 490, error_rate_pct: 4.85, cpu_pct: 84, memory_pct: 88, chaos_mode: "error_burst", updated_at: nowIso() },
    ];

    const samples = [];
    for (let i = 29; i >= 0; i--) {
      const ts = nowIso(-i * 2);
      const wave = Math.sin(i * 0.45);
      for (const s of services) {
        samples.push({
          service_id: s.id,
          recorded_at: ts,
          rps: +(s.rps * (1 + 0.1 * wave)).toFixed(1),
          p50_latency_ms: +(s.p50_latency_ms * (0.9 + 0.15 * Math.abs(wave))).toFixed(1),
          p95_latency_ms: +(s.p95_latency_ms * (0.88 + 0.18 * Math.abs(wave))).toFixed(1),
          p99_latency_ms: +(s.p99_latency_ms * (0.9 + 0.2 * Math.abs(wave))).toFixed(1),
          error_rate_pct: +(s.error_rate_pct * (0.85 + 0.25 * Math.abs(wave))).toFixed(2),
          cpu_pct: +(Math.min(96, Math.max(12, s.cpu_pct + 5 * wave))).toFixed(1),
          memory_pct: +(Math.min(95, Math.max(20, s.memory_pct + 3 * wave))).toFixed(1),
        });
      }
    }

    return {
      services,
      samples,
      deployments: [
        { id: 1, service_id: "notification-relay", version: "v1.5.3", previous_version: "v1.5.2", environment: "production", actor: "naveen.kumar", commit_sha: "8f3c91a", status: "degraded", duration_sec: 74, notes: "Enabled retry backoff on webhook pool", created_at: nowIso(-22) },
        { id: 2, service_id: "checkout-engine", version: "v3.4.0", previous_version: "v3.3.9", environment: "production", actor: "priya.nair", commit_sha: "4b7d20e", status: "completed", duration_sec: 118, notes: "Rolled out async tax quote batching", created_at: nowIso(-54) },
        { id: 3, service_id: "api-gateway", version: "v2.18.4", previous_version: "v2.18.3", environment: "production", actor: "ci-bot", commit_sha: "c91a04f", status: "completed", duration_sec: 63, notes: "HTTP/3 keep-alive tuning for edge PoPs", created_at: nowIso(-180) },
      ],
      alert_rules: [
        { id: 1, name: "High p95 Latency", service_id: "*", metric: "p95_latency_ms", operator: ">", threshold: 150, severity: "warning", enabled: 1 },
        { id: 2, name: "Elevated 5xx Error Rate", service_id: "*", metric: "error_rate_pct", operator: ">", threshold: 2.0, severity: "critical", enabled: 1 },
        { id: 3, name: "CPU Saturation Guard", service_id: "*", metric: "cpu_pct", operator: ">", threshold: 82.0, severity: "critical", enabled: 1 },
      ],
      alerts: [
        { id: 1, rule_id: 2, service_id: "notification-relay", title: "Elevated 5xx Error Rate on Webhook & Push Relay", severity: "critical", status: "firing", metric: "error_rate_pct", observed_value: 4.85, threshold_value: 2.0, triggered_at: nowIso(-16) },
        { id: 2, rule_id: 1, service_id: "checkout-engine", title: "High p95 Latency on Checkout Orchestrator", severity: "warning", status: "acknowledged", metric: "p95_latency_ms", observed_value: 198.0, threshold_value: 150.0, triggered_at: nowIso(-34) },
      ],
      logs: [
        { id: 1, service_id: "notification-relay", level: "ERROR", trace_id: "tr-9841c2", message: "Upstream push provider returned HTTP 503; retry budget exhausted", latency_ms: 248.4, created_at: nowIso(-1) },
        { id: 2, service_id: "checkout-engine", level: "WARN", trace_id: "tr-9841b7", message: "Payment intent lock contention exceeded 150ms SLA", latency_ms: 204.2, created_at: nowIso(-2) },
        { id: 3, service_id: "api-gateway", level: "INFO", trace_id: "tr-98419d", message: "TLS session cache hit ratio 97.4% across edge ingress", latency_ms: 14.8, created_at: nowIso(-3) },
      ],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_err) {
      // Ignore storage errors
    }
    const fresh = createInitialState();
    saveState(fresh);
    return fresh;
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore quota errors
    }
  }

  function deriveStatus(s) {
    if (s.error_rate_pct >= 3 || s.p95_latency_ms >= 220 || s.cpu_pct >= 88) return "critical";
    if (s.error_rate_pct >= 1 || s.p95_latency_ms >= 120 || s.cpu_pct >= 72) return "degraded";
    return "healthy";
  }

  function evaluateRules(state) {
    const ts = nowIso();
    for (const rule of state.alert_rules) {
      const targets = rule.service_id === "*" ? state.services : state.services.filter((s) => s.id === rule.service_id);
      for (const svc of targets) {
        const val = svc[rule.metric];
        const breached = val > rule.threshold;
        const open = state.alerts.find((a) => a.rule_id === rule.id && a.service_id === svc.id && a.status !== "resolved");
        if (breached && !open) {
          state.alerts.unshift({
            id: Date.now() + Math.floor(Math.random() * 1000),
            rule_id: rule.id,
            service_id: svc.id,
            title: `${rule.name} on ${svc.name}`,
            severity: rule.severity,
            status: "firing",
            metric: rule.metric,
            observed_value: +val.toFixed(2),
            threshold_value: rule.threshold,
            triggered_at: ts,
          });
        } else if (!breached && open && open.status === "firing") {
          open.status = "resolved";
          open.resolved_at = ts;
        }
      }
    }
  }

  const DemoSim = {
    tick() {
      const state = loadState();
      const ts = nowIso();
      for (const s of state.services) {
        if (s.chaos_mode === "latency_spike") {
          s.p50_latency_ms = +(55 + Math.random() * 25).toFixed(1);
          s.p95_latency_ms = +(185 + Math.random() * 65).toFixed(1);
          s.p99_latency_ms = +(s.p95_latency_ms + 95 + Math.random() * 60).toFixed(1);
          s.error_rate_pct = +(1.7 + Math.random() * 1.1).toFixed(2);
          s.cpu_pct = +(72 + Math.random() * 10).toFixed(1);
        } else if (s.chaos_mode === "error_burst") {
          s.p50_latency_ms = +(45 + Math.random() * 22).toFixed(1);
          s.p95_latency_ms = +(215 + Math.random() * 80).toFixed(1);
          s.p99_latency_ms = +(s.p95_latency_ms + 130).toFixed(1);
          s.error_rate_pct = +(3.5 + Math.random() * 2.5).toFixed(2);
          s.cpu_pct = +(79 + Math.random() * 12).toFixed(1);
        } else if (s.chaos_mode === "cpu_saturation") {
          s.p95_latency_ms = +(140 + Math.random() * 45).toFixed(1);
          s.p99_latency_ms = +(s.p95_latency_ms + 75).toFixed(1);
          s.error_rate_pct = +(0.9 + Math.random() * 0.8).toFixed(2);
          s.cpu_pct = +(86 + Math.random() * 10).toFixed(1);
        } else {
          s.p50_latency_ms = +(12 + Math.random() * 14).toFixed(1);
          s.p95_latency_ms = +(30 + Math.random() * 34).toFixed(1);
          s.p99_latency_ms = +(s.p95_latency_ms + 24 + Math.random() * 25).toFixed(1);
          s.error_rate_pct = +(0.05 + Math.random() * 0.25).toFixed(2);
          s.cpu_pct = +(24 + Math.random() * 34).toFixed(1);
        }
        s.rps = +(Math.max(60, s.rps + (Math.random() - 0.5) * 40)).toFixed(1);
        s.status = deriveStatus(s);
        s.uptime_pct = +(Math.max(95, Math.min(99.99, 100 - s.error_rate_pct * 0.22))).toFixed(2);
        s.updated_at = ts;
        state.samples.push({
          service_id: s.id,
          recorded_at: ts,
          rps: s.rps,
          p50_latency_ms: s.p50_latency_ms,
          p95_latency_ms: s.p95_latency_ms,
          p99_latency_ms: s.p99_latency_ms,
          error_rate_pct: s.error_rate_pct,
          cpu_pct: s.cpu_pct,
          memory_pct: s.memory_pct,
        });
      }
      if (state.samples.length > 360) state.samples = state.samples.slice(-360);

      const pick = state.services[Math.floor(Math.random() * state.services.length)];
      state.logs.unshift({
        id: Date.now(),
        service_id: pick.id,
        level: pick.status === "critical" ? "ERROR" : pick.status === "degraded" ? "WARN" : "INFO",
        trace_id: `tr-${Math.floor(100000 + Math.random() * 899999).toString(16)}`,
        message: pick.status === "healthy" ? `Health probe completed cleanly in ${pick.region}` : `Elevated ${pick.chaos_mode} telemetry detected on ${pick.id}`,
        latency_ms: pick.p95_latency_ms,
        created_at: ts,
      });
      state.logs = state.logs.slice(0, 80);
      evaluateRules(state);
      saveState(state);
      return state;
    },

    getOverview(window = "1h", serviceId = null) {
      const state = loadState();
      const winMins = { "15m": 15, "1h": 60, "6h": 360, "24h": 1440 }[window] || 60;
      const cutoff = Date.now() - winMins * 60_000;
      const filtered = state.samples.filter((pt) => new Date(pt.recorded_at).getTime() >= cutoff && (!serviceId || pt.service_id === serviceId));

      const grouped = new Map();
      for (const pt of filtered) {
        if (!grouped.has(pt.recorded_at)) grouped.set(pt.recorded_at, []);
        grouped.get(pt.recorded_at).push(pt);
      }

      const timeseries = Array.from(grouped.entries()).map(([recorded_at, pts]) => {
        const n = pts.length;
        return {
          recorded_at,
          rps: +(pts.reduce((a, b) => a + b.rps, 0) / (serviceId ? n : 1)).toFixed(1),
          p50_latency_ms: +(pts.reduce((a, b) => a + b.p50_latency_ms, 0) / n).toFixed(1),
          p95_latency_ms: +(pts.reduce((a, b) => a + b.p95_latency_ms, 0) / n).toFixed(1),
          p99_latency_ms: +(pts.reduce((a, b) => a + b.p99_latency_ms, 0) / n).toFixed(1),
          error_rate_pct: +(pts.reduce((a, b) => a + b.error_rate_pct, 0) / n).toFixed(2),
        };
      });

      const svcs = state.services;
      return {
        window,
        selected_service_id: serviceId,
        generated_at: nowIso(),
        summary: {
          total_rps: +svcs.reduce((a, b) => a + b.rps, 0).toFixed(1),
          avg_p95_latency_ms: +(svcs.reduce((a, b) => a + b.p95_latency_ms, 0) / svcs.length).toFixed(1),
          avg_error_rate_pct: +(svcs.reduce((a, b) => a + b.error_rate_pct, 0) / svcs.length).toFixed(2),
          fleet_uptime_pct: +(svcs.reduce((a, b) => a + b.uptime_pct, 0) / svcs.length).toFixed(2),
          firing_alerts: state.alerts.filter((a) => a.status === "firing").length,
          acknowledged_alerts: state.alerts.filter((a) => a.status === "acknowledged").length,
          status_counts: {
            healthy: svcs.filter((s) => s.status === "healthy").length,
            degraded: svcs.filter((s) => s.status === "degraded").length,
            critical: svcs.filter((s) => s.status === "critical").length,
          },
        },
        services: svcs,
        timeseries: timeseries.slice(-36),
        deployments: state.deployments,
        alerts: state.alerts,
        alert_rules: state.alert_rules,
        logs: state.logs,
      };
    },

    applyChaos(serviceId, scenario) {
      const state = loadState();
      const svc = state.services.find((s) => s.id === serviceId);
      if (svc) svc.chaos_mode = scenario;
      saveState(state);
      return this.tick();
    },

    deploy(serviceId, version, environment, notes) {
      const state = loadState();
      const svc = state.services.find((s) => s.id === serviceId);
      if (!svc) return;
      const prev = svc.version;
      svc.version = version;
      svc.chaos_mode = "normal";
      state.deployments.unshift({
        id: Date.now(),
        service_id: serviceId,
        version,
        previous_version: prev,
        environment,
        actor: "naveen.kumar",
        commit_sha: Math.random().toString(16).slice(2, 9),
        status: "completed",
        duration_sec: 56,
        notes,
        created_at: nowIso(),
      });
      saveState(state);
      this.tick();
    },

    rollback(deploymentId) {
      const state = loadState();
      const dep = state.deployments.find((d) => d.id === deploymentId);
      if (!dep) return;
      const svc = state.services.find((s) => s.id === dep.service_id);
      if (!svc) return;
      const cur = svc.version;
      svc.version = dep.previous_version;
      svc.chaos_mode = "normal";
      state.deployments.unshift({
        id: Date.now(),
        service_id: dep.service_id,
        version: dep.previous_version,
        previous_version: cur,
        environment: dep.environment,
        actor: "oncall-sre",
        commit_sha: Math.random().toString(16).slice(2, 9),
        status: "rolled_back",
        duration_sec: 31,
        notes: `Rollback from ${cur} to ${dep.previous_version}`,
        created_at: nowIso(),
      });
      saveState(state);
      this.tick();
    },

    updateAlert(alertId, nextStatus) {
      const state = loadState();
      const alert = state.alerts.find((a) => a.id === alertId);
      if (alert) {
        alert.status = nextStatus;
        if (nextStatus === "acknowledged") alert.acknowledged_at = nowIso();
        if (nextStatus === "resolved") alert.resolved_at = nowIso();
      }
      saveState(state);
    },

    addRule(rule) {
      const state = loadState();
      state.alert_rules.unshift({ id: Date.now(), ...rule, operator: ">", enabled: 1 });
      evaluateRules(state);
      saveState(state);
    },
  };

  global.PulseOpsDemoSim = DemoSim;
})(window);

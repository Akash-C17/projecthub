"""Telemetry aggregation, real-time tick simulation, alert evaluation, and deployment actions."""

from __future__ import annotations

import hashlib
import random
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Any

from app.db import prune_history

WINDOW_MINUTES = {
    "15m": 15,
    "1h": 60,
    "6h": 360,
    "24h": 1440,
}

VALID_METRICS = {
    "p95_latency_ms",
    "error_rate_pct",
    "cpu_pct",
    "memory_pct",
}


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def _iso(dt: datetime) -> str:
    return dt.isoformat().replace("+00:00", "Z")


def _derive_service_status(p95_latency: float, error_rate: float, cpu_pct: float, memory_pct: float) -> str:
    if error_rate >= 3.0 or p95_latency >= 220.0 or cpu_pct >= 88.0 or memory_pct >= 90.0:
        return "critical"
    if error_rate >= 1.0 or p95_latency >= 120.0 or cpu_pct >= 72.0 or memory_pct >= 78.0:
        return "degraded"
    return "healthy"


def _compare(value: float, operator: str, threshold: float) -> bool:
    if operator == ">":
        return value > threshold
    if operator == ">=":
        return value >= threshold
    if operator == "<":
        return value < threshold
    if operator == "<=":
        return value <= threshold
    return False


def evaluate_alert_rules(conn: sqlite3.Connection, now_iso: str) -> list[dict[str, Any]]:
    """Evaluate enabled alert rules against current service metrics and transition alert states."""
    rules = conn.execute("SELECT * FROM alert_rules WHERE enabled = 1").fetchall()
    services = {row["id"]: dict(row) for row in conn.execute("SELECT * FROM services").fetchall()}
    events: list[dict[str, Any]] = []

    for rule in rules:
        target_ids = [rule["service_id"]] if rule["service_id"] != "*" else list(services.keys())
        metric = rule["metric"]
        if metric not in VALID_METRICS:
            continue

        for svc_id in target_ids:
            svc = services.get(svc_id)
            if not svc:
                continue
            observed = float(svc[metric])
            breached = _compare(observed, rule["operator"], float(rule["threshold"]))

            open_alert = conn.execute(
                """
                SELECT * FROM alerts
                WHERE rule_id = ? AND service_id = ? AND status IN ('firing', 'acknowledged')
                ORDER BY id DESC LIMIT 1
                """,
                (rule["id"], svc_id),
            ).fetchone()

            if breached:
                if open_alert is None:
                    title = f"{rule['name']} on {svc['name']}"
                    cur = conn.execute(
                        """
                        INSERT INTO alerts (
                            rule_id, service_id, title, severity, status, metric,
                            observed_value, threshold_value, triggered_at
                        ) VALUES (?, ?, ?, ?, 'firing', ?, ?, ?, ?)
                        """,
                        (
                            rule["id"],
                            svc_id,
                            title,
                            rule["severity"],
                            metric,
                            round(observed, 2),
                            float(rule["threshold"]),
                            now_iso,
                        ),
                    )
                    events.append({"event": "triggered", "alert_id": cur.lastrowid, "service_id": svc_id, "title": title})
                else:
                    conn.execute(
                        "UPDATE alerts SET observed_value = ? WHERE id = ?",
                        (round(observed, 2), open_alert["id"]),
                    )
            elif open_alert is not None and open_alert["status"] == "firing":
                conn.execute(
                    "UPDATE alerts SET status = 'resolved', observed_value = ?, resolved_at = ? WHERE id = ?",
                    (round(observed, 2), now_iso, open_alert["id"]),
                )
                events.append({"event": "resolved", "alert_id": open_alert["id"], "service_id": svc_id, "title": open_alert["title"]})

    return events


def simulate_tick(conn: sqlite3.Connection, rng: random.Random | None = None) -> dict[str, Any]:
    """Advance telemetry by one live sample across all services, emit logs, and evaluate alerts."""
    generator = rng or random
    now = _utc_now()
    now_iso = _iso(now)
    services = [dict(r) for r in conn.execute("SELECT * FROM services ORDER BY name").fetchall()]
    emitted_logs: list[dict[str, Any]] = []

    for svc in services:
        mode = svc["chaos_mode"]
        if mode == "latency_spike":
            target_p50 = generator.uniform(55.0, 82.0)
            target_p95 = generator.uniform(185.0, 260.0)
            target_p99 = target_p95 + generator.uniform(95.0, 175.0)
            target_err = generator.uniform(1.6, 2.9)
            target_cpu = generator.uniform(70.0, 82.0)
            target_mem = generator.uniform(72.0, 84.0)
        elif mode == "error_burst":
            target_p50 = generator.uniform(45.0, 72.0)
            target_p95 = generator.uniform(210.0, 310.0)
            target_p99 = target_p95 + generator.uniform(140.0, 240.0)
            target_err = generator.uniform(3.4, 6.2)
            target_cpu = generator.uniform(78.0, 91.0)
            target_mem = generator.uniform(80.0, 92.0)
        elif mode == "cpu_saturation":
            target_p50 = generator.uniform(35.0, 58.0)
            target_p95 = generator.uniform(135.0, 195.0)
            target_p99 = target_p95 + generator.uniform(75.0, 135.0)
            target_err = generator.uniform(0.9, 1.8)
            target_cpu = generator.uniform(86.0, 96.0)
            target_mem = generator.uniform(78.0, 89.0)
        else:
            # Smooth mean-reverting jitter toward healthy baseline
            target_p50 = max(9.0, svc["p50_latency_ms"] * 0.72 + generator.uniform(12.0, 26.0) * 0.28)
            target_p95 = max(target_p50 + 12.0, svc["p95_latency_ms"] * 0.7 + generator.uniform(28.0, 66.0) * 0.3)
            target_p99 = max(target_p95 + 18.0, svc["p99_latency_ms"] * 0.7 + generator.uniform(55.0, 118.0) * 0.3)
            target_err = max(0.03, svc["error_rate_pct"] * 0.65 + generator.uniform(0.05, 0.35) * 0.35)
            target_cpu = min(70.0, max(18.0, svc["cpu_pct"] * 0.72 + generator.uniform(26.0, 56.0) * 0.28))
            target_mem = min(76.0, max(30.0, svc["memory_pct"] * 0.78 + generator.uniform(42.0, 66.0) * 0.22))

        rps = round(max(45.0, svc["rps"] + generator.uniform(-32.0, 34.0)), 1)
        p50 = round(target_p50, 1)
        p95 = round(target_p95, 1)
        p99 = round(target_p99, 1)
        err = round(target_err, 2)
        cpu = round(target_cpu, 1)
        mem = round(target_mem, 1)
        status = _derive_service_status(p95, err, cpu, mem)
        uptime = round(max(95.0, min(99.99, 100.0 - err * 0.22)), 2)

        conn.execute(
            """
            UPDATE services
            SET status = ?, uptime_pct = ?, rps = ?, p50_latency_ms = ?,
                p95_latency_ms = ?, p99_latency_ms = ?, error_rate_pct = ?,
                cpu_pct = ?, memory_pct = ?, updated_at = ?
            WHERE id = ?
            """,
            (status, uptime, rps, p50, p95, p99, err, cpu, mem, now_iso, svc["id"]),
        )
        conn.execute(
            """
            INSERT INTO metric_samples (
                service_id, recorded_at, rps, p50_latency_ms, p95_latency_ms,
                p99_latency_ms, error_rate_pct, cpu_pct, memory_pct
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (svc["id"], now_iso, rps, p50, p95, p99, err, cpu, mem),
        )

    # Emit 2 fresh log lines weighted toward degraded/critical services
    noisy = [s for s in services if s["chaos_mode"] != "normal"]
    picks = [generator.choice(noisy)] if noisy else []
    picks.append(generator.choice(services))
    for svc in picks:
        trace_id = f"tr-{generator.randint(100000, 999999):x}"
        if svc["chaos_mode"] == "error_burst":
            level = "ERROR"
            msg = f"HTTP 502 upstream timeout on {svc['id']} pool ({svc['region']})"
            latency = round(generator.uniform(195.0, 340.0), 1)
        elif svc["chaos_mode"] in ("latency_spike", "cpu_saturation"):
            level = "WARN"
            msg = f"Tail latency exceeded SLA budget on {svc['id']} ({svc['version']})"
            latency = round(generator.uniform(135.0, 240.0), 1)
        else:
            level = "INFO"
            msg = f"Health probe & request batch completed cleanly in {svc['region']}"
            latency = round(generator.uniform(11.0, 52.0), 1)

        conn.execute(
            """
            INSERT INTO log_entries (service_id, level, trace_id, message, latency_ms, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (svc["id"], level, trace_id, msg, latency, now_iso),
        )
        emitted_logs.append(
            {
                "service_id": svc["id"],
                "level": level,
                "trace_id": trace_id,
                "message": msg,
                "latency_ms": latency,
                "created_at": now_iso,
            }
        )

    alert_events = evaluate_alert_rules(conn, now_iso)
    prune_history(conn)

    return {
        "timestamp": now_iso,
        "emitted_logs": emitted_logs,
        "alert_events": alert_events,
    }


def trigger_chaos(conn: sqlite3.Connection, service_id: str, scenario: str) -> dict[str, Any]:
    """Apply or clear a chaos scenario on a service and immediately generate a sample."""
    allowed = {"normal", "latency_spike", "error_burst", "cpu_saturation"}
    if scenario not in allowed:
        raise ValueError(f"Unsupported scenario '{scenario}'. Must be one of {sorted(allowed)}")

    row = conn.execute("SELECT * FROM services WHERE id = ?", (service_id,)).fetchone()
    if row is None:
        raise LookupError(f"Service '{service_id}' not found")

    conn.execute("UPDATE services SET chaos_mode = ? WHERE id = ?", (scenario, service_id))
    now_iso = _iso(_utc_now())
    level = "INFO" if scenario == "normal" else "WARN"
    msg = (
        f"Chaos guard cleared; {service_id} returning to nominal baseline"
        if scenario == "normal"
        else f"Chaos scenario '{scenario}' injected on {service_id}"
    )
    conn.execute(
        """
        INSERT INTO log_entries (service_id, level, trace_id, message, latency_ms, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (service_id, level, "tr-chaos1", msg, 42.0 if scenario == "normal" else 210.0, now_iso),
    )

    tick_info = simulate_tick(conn)
    updated = dict(conn.execute("SELECT * FROM services WHERE id = ?", (service_id,)).fetchone())
    return {"service": updated, "tick": tick_info}


def compute_overview(
    conn: sqlite3.Connection,
    window: str = "1h",
    service_id: str | None = None,
) -> dict[str, Any]:
    """Compute fleet summary metrics, service cards, time-series buckets, alerts, deployments, and logs."""
    minutes = WINDOW_MINUTES.get(window, 60)
    cutoff = _iso(_utc_now() - timedelta(minutes=minutes))

    services = [dict(r) for r in conn.execute("SELECT * FROM services ORDER BY name").fetchall()]
    active_alerts = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM alerts ORDER BY CASE status WHEN 'firing' THEN 0 WHEN 'acknowledged' THEN 1 ELSE 2 END, id DESC LIMIT 40"
        ).fetchall()
    ]
    alert_rules = [dict(r) for r in conn.execute("SELECT * FROM alert_rules ORDER BY id DESC").fetchall()]
    deployments = [dict(r) for r in conn.execute("SELECT * FROM deployments ORDER BY id DESC LIMIT 25").fetchall()]
    logs = [dict(r) for r in conn.execute("SELECT * FROM log_entries ORDER BY id DESC LIMIT 60").fetchall()]

    if service_id:
        sample_rows = conn.execute(
            """
            SELECT recorded_at,
                   AVG(rps) AS rps,
                   AVG(p50_latency_ms) AS p50_latency_ms,
                   AVG(p95_latency_ms) AS p95_latency_ms,
                   AVG(p99_latency_ms) AS p99_latency_ms,
                   AVG(error_rate_pct) AS error_rate_pct,
                   AVG(cpu_pct) AS cpu_pct,
                   AVG(memory_pct) AS memory_pct
            FROM metric_samples
            WHERE service_id = ? AND recorded_at >= ?
            GROUP BY recorded_at
            ORDER BY recorded_at ASC
            """,
            (service_id, cutoff),
        ).fetchall()
    else:
        sample_rows = conn.execute(
            """
            SELECT recorded_at,
                   SUM(rps) AS rps,
                   AVG(p50_latency_ms) AS p50_latency_ms,
                   AVG(p95_latency_ms) AS p95_latency_ms,
                   AVG(p99_latency_ms) AS p99_latency_ms,
                   AVG(error_rate_pct) AS error_rate_pct,
                   AVG(cpu_pct) AS cpu_pct,
                   AVG(memory_pct) AS memory_pct
            FROM metric_samples
            WHERE recorded_at >= ?
            GROUP BY recorded_at
            ORDER BY recorded_at ASC
            """,
            (cutoff,),
        ).fetchall()

    # Downsample to at most 40 points so charts stay crisp regardless of window
    series = [dict(r) for r in sample_rows]
    if len(series) > 40:
        step = max(1, len(series) // 40)
        series = series[::step]

    for pt in series:
        for k in ("rps", "p50_latency_ms", "p95_latency_ms", "p99_latency_ms", "cpu_pct", "memory_pct"):
            pt[k] = round(float(pt[k]), 1)
        pt["error_rate_pct"] = round(float(pt["error_rate_pct"]), 2)

    count = max(1, len(services))
    total_rps = round(sum(s["rps"] for s in services), 1)
    avg_p95 = round(sum(s["p95_latency_ms"] for s in services) / count, 1)
    avg_error = round(sum(s["error_rate_pct"] for s in services) / count, 2)
    avg_uptime = round(sum(s["uptime_pct"] for s in services) / count, 2)
    firing_count = sum(1 for a in active_alerts if a["status"] == "firing")
    ack_count = sum(1 for a in active_alerts if a["status"] == "acknowledged")
    status_counts = {
        "healthy": sum(1 for s in services if s["status"] == "healthy"),
        "degraded": sum(1 for s in services if s["status"] == "degraded"),
        "critical": sum(1 for s in services if s["status"] == "critical"),
    }

    return {
        "window": window if window in WINDOW_MINUTES else "1h",
        "selected_service_id": service_id,
        "generated_at": _iso(_utc_now()),
        "summary": {
            "total_rps": total_rps,
            "avg_p95_latency_ms": avg_p95,
            "avg_error_rate_pct": avg_error,
            "fleet_uptime_pct": avg_uptime,
            "firing_alerts": firing_count,
            "acknowledged_alerts": ack_count,
            "status_counts": status_counts,
        },
        "services": services,
        "timeseries": series,
        "deployments": deployments,
        "alerts": active_alerts,
        "alert_rules": alert_rules,
        "logs": logs,
    }


def create_deployment(
    conn: sqlite3.Connection,
    service_id: str,
    version: str,
    environment: str,
    actor: str,
    notes: str,
) -> dict[str, Any]:
    """Record a new deployment for a service, update its running version, and emit an audit log."""
    svc = conn.execute("SELECT * FROM services WHERE id = ?", (service_id,)).fetchone()
    if svc is None:
        raise LookupError(f"Service '{service_id}' not found")

    now_iso = _iso(_utc_now())
    sha_seed = f"{service_id}:{version}:{now_iso}".encode("utf-8")
    commit_sha = hashlib.sha1(sha_seed).hexdigest()[:7]
    duration_sec = 48 + (sum(ord(c) for c in version) % 90)
    prev_version = svc["version"]

    cur = conn.execute(
        """
        INSERT INTO deployments (
            service_id, version, previous_version, environment, actor,
            commit_sha, status, duration_sec, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?)
        """,
        (service_id, version, prev_version, environment, actor, commit_sha, duration_sec, notes, now_iso),
    )
    conn.execute(
        "UPDATE services SET version = ?, chaos_mode = 'normal', updated_at = ? WHERE id = ?",
        (version, now_iso, service_id),
    )
    conn.execute(
        """
        INSERT INTO log_entries (service_id, level, trace_id, message, latency_ms, created_at)
        VALUES (?, 'INFO', ?, ?, 24.0, ?)
        """,
        (service_id, f"tr-{commit_sha[:6]}", f"Deployed {version} ({environment}) by {actor}: {notes}", now_iso),
    )
    simulate_tick(conn)
    return dict(conn.execute("SELECT * FROM deployments WHERE id = ?", (cur.lastrowid,)).fetchone())


def rollback_deployment(conn: sqlite3.Connection, deployment_id: int, actor: str = "oncall-sre") -> dict[str, Any]:
    """Roll back to the previous version referenced by an existing deployment."""
    dep = conn.execute("SELECT * FROM deployments WHERE id = ?", (deployment_id,)).fetchone()
    if dep is None:
        raise LookupError(f"Deployment {deployment_id} not found")

    target_version = dep["previous_version"]
    svc_id = dep["service_id"]
    now_iso = _iso(_utc_now())
    svc = conn.execute("SELECT * FROM services WHERE id = ?", (svc_id,)).fetchone()
    current_version = svc["version"] if svc else dep["version"]
    commit_sha = hashlib.sha1(f"rollback:{svc_id}:{target_version}:{now_iso}".encode("utf-8")).hexdigest()[:7]

    cur = conn.execute(
        """
        INSERT INTO deployments (
            service_id, version, previous_version, environment, actor,
            commit_sha, status, duration_sec, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'rolled_back', 32, ?, ?)
        """,
        (
            svc_id,
            target_version,
            current_version,
            dep["environment"],
            actor,
            commit_sha,
            f"Rollback from {current_version} to {target_version}",
            now_iso,
        ),
    )
    conn.execute(
        "UPDATE services SET version = ?, chaos_mode = 'normal', updated_at = ? WHERE id = ?",
        (target_version, now_iso, svc_id),
    )
    conn.execute(
        """
        INSERT INTO log_entries (service_id, level, trace_id, message, latency_ms, created_at)
        VALUES (?, 'WARN', ?, ?, 19.5, ?)
        """,
        (svc_id, f"tr-{commit_sha[:6]}", f"Rolled back {svc_id} from {current_version} to {target_version}", now_iso),
    )
    simulate_tick(conn)
    return dict(conn.execute("SELECT * FROM deployments WHERE id = ?", (cur.lastrowid,)).fetchone())

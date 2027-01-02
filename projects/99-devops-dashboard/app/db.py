"""SQLite persistence, schema initialization, and realistic seed data for PulseOps."""

from __future__ import annotations

import math
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Iterator

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "pulseops.db"
MAX_METRICS_PER_SERVICE = 300
MAX_LOGS = 600


def get_db_path() -> Path:
    """Resolve the configured SQLite database path."""
    raw = os.environ.get("PULSEOPS_DB_PATH", "").strip()
    return Path(raw) if raw else DEFAULT_DB_PATH


@contextmanager
def get_connection(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    """Yield a configured SQLite connection with row access by column name."""
    target = db_path or get_db_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db(db_path: Path | None = None) -> None:
    """Create tables, indexes, and deterministic seed data if the database is empty."""
    with get_connection(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS services (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                tier TEXT NOT NULL,
                region TEXT NOT NULL,
                version TEXT NOT NULL,
                status TEXT NOT NULL,
                uptime_pct REAL NOT NULL,
                rps REAL NOT NULL,
                p50_latency_ms REAL NOT NULL,
                p95_latency_ms REAL NOT NULL,
                p99_latency_ms REAL NOT NULL,
                error_rate_pct REAL NOT NULL,
                cpu_pct REAL NOT NULL,
                memory_pct REAL NOT NULL,
                chaos_mode TEXT NOT NULL DEFAULT 'normal',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS metric_samples (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                service_id TEXT NOT NULL,
                recorded_at TEXT NOT NULL,
                rps REAL NOT NULL,
                p50_latency_ms REAL NOT NULL,
                p95_latency_ms REAL NOT NULL,
                p99_latency_ms REAL NOT NULL,
                error_rate_pct REAL NOT NULL,
                cpu_pct REAL NOT NULL,
                memory_pct REAL NOT NULL,
                FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_metric_samples_svc_time
                ON metric_samples(service_id, recorded_at DESC);

            CREATE TABLE IF NOT EXISTS deployments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                service_id TEXT NOT NULL,
                version TEXT NOT NULL,
                previous_version TEXT NOT NULL,
                environment TEXT NOT NULL,
                actor TEXT NOT NULL,
                commit_sha TEXT NOT NULL,
                status TEXT NOT NULL,
                duration_sec INTEGER NOT NULL,
                notes TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS alert_rules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                service_id TEXT NOT NULL,
                metric TEXT NOT NULL,
                operator TEXT NOT NULL,
                threshold REAL NOT NULL,
                severity TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                rule_id INTEGER,
                service_id TEXT NOT NULL,
                title TEXT NOT NULL,
                severity TEXT NOT NULL,
                status TEXT NOT NULL,
                metric TEXT NOT NULL,
                observed_value REAL NOT NULL,
                threshold_value REAL NOT NULL,
                triggered_at TEXT NOT NULL,
                acknowledged_at TEXT,
                resolved_at TEXT,
                FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS log_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                service_id TEXT NOT NULL,
                level TEXT NOT NULL,
                trace_id TEXT NOT NULL,
                message TEXT NOT NULL,
                latency_ms REAL NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_logs_created_at
                ON log_entries(created_at DESC);
            """
        )

        existing = conn.execute("SELECT COUNT(*) FROM services").fetchone()[0]
        if existing == 0:
            _seed_initial_data(conn)


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _seed_initial_data(conn: sqlite3.Connection) -> None:
    now = datetime.now(timezone.utc)
    now_iso = _iso(now)

    services = [
        ("api-gateway", "API Gateway", "Edge", "us-east-1", "v2.18.4", "healthy", 99.98, 1420.0, 18.0, 42.0, 74.0, 0.14, 38.0, 51.0, "normal"),
        ("auth-service", "Auth & Token Engine", "Core", "us-east-1", "v1.11.2", "healthy", 99.99, 610.0, 14.0, 31.0, 52.0, 0.06, 29.0, 44.0, "normal"),
        ("checkout-engine", "Checkout Orchestrator", "Core", "eu-west-1", "v3.4.0", "degraded", 99.42, 345.0, 46.0, 198.0, 340.0, 2.35, 76.0, 79.0, "latency_spike"),
        ("billing-worker", "Billing & Invoice Worker", "Async", "us-west-2", "v2.7.1", "healthy", 99.95, 190.0, 24.0, 58.0, 96.0, 0.22, 41.0, 56.0, "normal"),
        ("search-indexer", "Vector Search Indexer", "Data", "eu-central-1", "v1.9.0", "healthy", 99.91, 480.0, 21.0, 64.0, 118.0, 0.31, 62.0, 68.0, "normal"),
        ("notification-relay", "Webhook & Push Relay", "Edge", "ap-south-1", "v1.5.3", "critical", 98.75, 275.0, 58.0, 245.0, 490.0, 4.85, 84.0, 88.0, "error_burst"),
    ]

    for svc in services:
        conn.execute(
            """
            INSERT INTO services (
                id, name, tier, region, version, status, uptime_pct, rps,
                p50_latency_ms, p95_latency_ms, p99_latency_ms, error_rate_pct,
                cpu_pct, memory_pct, chaos_mode, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (*svc, now_iso),
        )

    # Seed 48 historical points covering the past 24 hours (every 30m) + 12 recent points (every 1m)
    offsets_minutes = [-(48 - i) * 30 for i in range(48)] + [-(12 - i) for i in range(12)]
    for idx, offset in enumerate(offsets_minutes):
        ts = _iso(now + timedelta(minutes=offset))
        wave = math.sin(idx * 0.42)
        wave2 = math.cos(idx * 0.27)
        for s_idx, svc in enumerate(services):
            svc_id, _, _, _, _, _, _, base_rps, base_p50, base_p95, base_p99, base_err, base_cpu, base_mem, _ = svc
            recent_factor = 1.0 if offset >= -25 else 0.72
            if svc_id in ("checkout-engine", "notification-relay") and offset < -25:
                # Show realistic inflection toward degraded state in recent window
                mult = 0.55
            else:
                mult = recent_factor

            rps = round(max(20.0, base_rps * (1 + 0.14 * wave + 0.05 * (s_idx % 3 - 1))), 1)
            p50 = round(max(4.0, base_p50 * (0.85 + 0.18 * abs(wave2)) * mult), 1)
            p95 = round(max(p50 + 5.0, base_p95 * (0.84 + 0.22 * abs(wave)) * mult), 1)
            p99 = round(max(p95 + 10.0, base_p99 * (0.86 + 0.25 * abs(wave2)) * mult), 1)
            err = round(max(0.01, base_err * (0.75 + 0.35 * abs(wave)) * mult), 2)
            cpu = round(min(98.0, max(8.0, base_cpu + 7.5 * wave)), 1)
            mem = round(min(98.0, max(15.0, base_mem + 4.2 * wave2)), 1)

            conn.execute(
                """
                INSERT INTO metric_samples (
                    service_id, recorded_at, rps, p50_latency_ms, p95_latency_ms,
                    p99_latency_ms, error_rate_pct, cpu_pct, memory_pct
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (svc_id, ts, rps, p50, p95, p99, err, cpu, mem),
            )

    deployments = [
        ("notification-relay", "v1.5.3", "v1.5.2", "production", "naveen.kumar", "8f3c91a", "degraded", 74, "Enabled retry backoff on webhook pool", _iso(now - timedelta(minutes=22))),
        ("checkout-engine", "v3.4.0", "v3.3.9", "production", "priya.nair", "4b7d20e", "completed", 118, "Rolled out async tax quote batching", _iso(now - timedelta(minutes=54))),
        ("api-gateway", "v2.18.4", "v2.18.3", "production", "ci-bot", "c91a04f", "completed", 63, "HTTP/3 keep-alive tuning for edge PoPs", _iso(now - timedelta(hours=3))),
        ("search-indexer", "v1.9.0", "v1.8.7", "staging", "arjun.mehta", "72e11bc", "completed", 142, "HNSW quantization memory compaction", _iso(now - timedelta(hours=7))),
        ("billing-worker", "v2.7.1", "v2.7.0", "production", "naveen.kumar", "19f02da", "completed", 89, "Idempotency key TTL extension to 48h", _iso(now - timedelta(hours=14))),
    ]
    for dep in deployments:
        conn.execute(
            """
            INSERT INTO deployments (
                service_id, version, previous_version, environment, actor,
                commit_sha, status, duration_sec, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            dep,
        )

    rules = [
        ("High p95 Latency", "*", "p95_latency_ms", ">", 150.0, "warning", 1, _iso(now - timedelta(days=5))),
        ("Elevated 5xx Error Rate", "*", "error_rate_pct", ">", 2.0, "critical", 1, _iso(now - timedelta(days=5))),
        ("CPU Saturation Guard", "*", "cpu_pct", ">", 82.0, "critical", 1, _iso(now - timedelta(days=3))),
        ("Memory Pressure Watch", "*", "memory_pct", ">", 85.0, "warning", 1, _iso(now - timedelta(days=2))),
    ]
    for rule in rules:
        conn.execute(
            """
            INSERT INTO alert_rules (
                name, service_id, metric, operator, threshold, severity, enabled, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            rule,
        )

    alerts = [
        (2, "notification-relay", "Elevated 5xx Error Rate on Webhook & Push Relay", "critical", "firing", "error_rate_pct", 4.85, 2.0, _iso(now - timedelta(minutes=16)), None, None),
        (3, "notification-relay", "CPU Saturation Guard on Webhook & Push Relay", "critical", "firing", "cpu_pct", 84.0, 82.0, _iso(now - timedelta(minutes=11)), None, None),
        (1, "notification-relay", "High p95 Latency on Webhook & Push Relay", "warning", "firing", "p95_latency_ms", 245.0, 150.0, _iso(now - timedelta(minutes=14)), None, None),
        (4, "notification-relay", "Memory Pressure Watch on Webhook & Push Relay", "warning", "firing", "memory_pct", 88.0, 85.0, _iso(now - timedelta(minutes=9)), None, None),
        (2, "checkout-engine", "Elevated 5xx Error Rate on Checkout Orchestrator", "critical", "firing", "error_rate_pct", 2.35, 2.0, _iso(now - timedelta(minutes=25)), None, None),
        (1, "checkout-engine", "High p95 Latency on Checkout Orchestrator", "warning", "acknowledged", "p95_latency_ms", 198.0, 150.0, _iso(now - timedelta(minutes=34)), _iso(now - timedelta(minutes=19)), None),
        (1, "api-gateway", "High p95 Latency on API Gateway", "warning", "resolved", "p95_latency_ms", 162.0, 150.0, _iso(now - timedelta(hours=4)), _iso(now - timedelta(hours=3, minutes=50)), _iso(now - timedelta(hours=3, minutes=10))),
    ]
    for alert in alerts:
        conn.execute(
            """
            INSERT INTO alerts (
                rule_id, service_id, title, severity, status, metric,
                observed_value, threshold_value, triggered_at, acknowledged_at, resolved_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            alert,
        )

    logs = [
        ("notification-relay", "ERROR", "tr-9841c2", "Upstream push provider returned HTTP 503; retry budget exhausted (attempt 3/3)", 248.4, _iso(now - timedelta(minutes=1))),
        ("checkout-engine", "WARN", "tr-9841b7", "Payment intent lock contention exceeded 150ms SLA on shard eu-west-1b", 204.2, _iso(now - timedelta(minutes=2))),
        ("api-gateway", "INFO", "tr-98419d", "TLS session cache hit ratio 97.4% across edge ingress nodes", 14.8, _iso(now - timedelta(minutes=3))),
        ("auth-service", "INFO", "tr-984185", "JWKS key rotation verified; 0 token validation failures", 11.2, _iso(now - timedelta(minutes=5))),
        ("notification-relay", "WARN", "tr-984162", "Worker queue depth crossed 1,200 pending events in ap-south-1", 182.0, _iso(now - timedelta(minutes=7))),
        ("search-indexer", "INFO", "tr-98413a", "Committed 4,200 vector embeddings to HNSW segment #419", 48.5, _iso(now - timedelta(minutes=9))),
        ("billing-worker", "INFO", "tr-98410c", "Reconciled 312 recurring settlement batches with zero drift", 34.1, _iso(now - timedelta(minutes=12))),
        ("checkout-engine", "ERROR", "tr-9840e1", "Tax rate cache miss fallback triggered elevated tail latency", 312.7, _iso(now - timedelta(minutes=15))),
    ]
    for entry in logs:
        conn.execute(
            """
            INSERT INTO log_entries (service_id, level, trace_id, message, latency_ms, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            entry,
        )


def prune_history(conn: sqlite3.Connection) -> None:
    """Enforce bounded ring-buffer retention for metrics and logs."""
    service_rows = conn.execute("SELECT id FROM services").fetchall()
    for row in service_rows:
        svc_id = row["id"]
        conn.execute(
            """
            DELETE FROM metric_samples
            WHERE service_id = ?
              AND id NOT IN (
                SELECT id FROM metric_samples
                WHERE service_id = ?
                ORDER BY id DESC
                LIMIT ?
              )
            """,
            (svc_id, svc_id, MAX_METRICS_PER_SERVICE),
        )

    conn.execute(
        """
        DELETE FROM log_entries
        WHERE id NOT IN (
            SELECT id FROM log_entries
            ORDER BY id DESC
            LIMIT ?
        )
        """,
        (MAX_LOGS,),
    )

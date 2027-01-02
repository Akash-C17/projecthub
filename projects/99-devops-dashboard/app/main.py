"""FastAPI server, REST endpoints, SSE live telemetry stream, and static dashboard hosting."""

from __future__ import annotations

import asyncio
import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.db import get_connection, init_db
from app.telemetry import (
    VALID_METRICS,
    compute_overview,
    create_deployment,
    evaluate_alert_rules,
    rollback_deployment,
    simulate_tick,
    trigger_chaos,
)

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="PulseOps DevOps Observability Dashboard",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


class DeploymentCreate(BaseModel):
    service_id: str = Field(..., min_length=2, max_length=64)
    version: str = Field(..., min_length=2, max_length=32)
    environment: Literal["production", "staging", "canary"] = "production"
    actor: str = Field(default="naveen.kumar", min_length=2, max_length=48)
    notes: str = Field(default="Scheduled release", min_length=2, max_length=200)


class AlertRuleCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=80)
    service_id: str = Field(default="*", min_length=1, max_length=64)
    metric: Literal["p95_latency_ms", "error_rate_pct", "cpu_pct", "memory_pct"]
    operator: Literal[">", ">=", "<", "<="] = ">"
    threshold: float = Field(..., gt=0, le=10000)
    severity: Literal["warning", "critical"] = "warning"


class ChaosRequest(BaseModel):
    service_id: str = Field(..., min_length=2, max_length=64)
    scenario: Literal["normal", "latency_spike", "error_burst", "cpu_saturation"]


@app.get("/", include_in_schema=False)
def serve_index() -> FileResponse:
    """Serve the dashboard root HTML entry point."""
    return FileResponse(str(BASE_DIR / "index.html"))


@app.get("/api/health")
def health() -> dict[str, Any]:
    """Liveness and database connectivity check."""
    init_db()
    with get_connection() as conn:
        services_count = conn.execute("SELECT COUNT(*) FROM services").fetchone()[0]
        firing_count = conn.execute("SELECT COUNT(*) FROM alerts WHERE status = 'firing'").fetchone()[0]
    return {
        "status": "ok",
        "service": "pulseops-devops-dashboard",
        "services_monitored": services_count,
        "firing_alerts": firing_count,
    }


@app.get("/api/overview")
def get_overview(
    window: Literal["15m", "1h", "6h", "24h"] = Query(default="1h"),
    service_id: str | None = Query(default=None),
) -> dict[str, Any]:
    """Return aggregated KPIs, service health cards, time-series points, deployments, alerts, and logs."""
    init_db()
    with get_connection() as conn:
        if service_id:
            exists = conn.execute("SELECT 1 FROM services WHERE id = ?", (service_id,)).fetchone()
            if exists is None:
                raise HTTPException(status_code=404, detail=f"Service '{service_id}' not found")
        return compute_overview(conn, window=window, service_id=service_id)


@app.get("/api/services")
def list_services() -> dict[str, Any]:
    """List all monitored microservices and current health snapshots."""
    init_db()
    with get_connection() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM services ORDER BY name").fetchall()]
    return {"services": rows}


@app.get("/api/services/{service_id}")
def get_service_detail(
    service_id: str,
    window: Literal["15m", "1h", "6h", "24h"] = Query(default="1h"),
) -> dict[str, Any]:
    """Return detailed telemetry, recent deployments, alerts, and logs for one service."""
    init_db()
    with get_connection() as conn:
        svc = conn.execute("SELECT * FROM services WHERE id = ?", (service_id,)).fetchone()
        if svc is None:
            raise HTTPException(status_code=404, detail=f"Service '{service_id}' not found")
        overview = compute_overview(conn, window=window, service_id=service_id)
        return {
            "service": dict(svc),
            "timeseries": overview["timeseries"],
            "deployments": [d for d in overview["deployments"] if d["service_id"] == service_id],
            "alerts": [a for a in overview["alerts"] if a["service_id"] == service_id],
            "logs": [l for l in overview["logs"] if l["service_id"] == service_id],
        }


@app.get("/api/deployments")
def list_deployments(service_id: str | None = Query(default=None)) -> dict[str, Any]:
    """List deployment timeline records, optionally filtered by service."""
    init_db()
    with get_connection() as conn:
        if service_id:
            rows = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM deployments WHERE service_id = ? ORDER BY id DESC LIMIT 30",
                    (service_id,),
                ).fetchall()
            ]
        else:
            rows = [dict(r) for r in conn.execute("SELECT * FROM deployments ORDER BY id DESC LIMIT 30").fetchall()]
    return {"deployments": rows}


@app.post("/api/deployments", status_code=201)
def post_deployment(payload: DeploymentCreate) -> dict[str, Any]:
    """Trigger a new deployment and record it in the timeline."""
    init_db()
    with get_connection() as conn:
        try:
            deployment = create_deployment(
                conn,
                service_id=payload.service_id,
                version=payload.version.strip(),
                environment=payload.environment,
                actor=payload.actor.strip(),
                notes=payload.notes.strip(),
            )
        except LookupError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"deployment": deployment}


@app.post("/api/deployments/{deployment_id}/rollback")
def post_rollback(deployment_id: int) -> dict[str, Any]:
    """Roll back to the previous version recorded on a deployment entry."""
    init_db()
    with get_connection() as conn:
        try:
            deployment = rollback_deployment(conn, deployment_id)
        except LookupError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"deployment": deployment}


@app.get("/api/alerts")
def list_alerts(status: str | None = Query(default=None)) -> dict[str, Any]:
    """List alerts and configured alert rules."""
    init_db()
    with get_connection() as conn:
        if status:
            alerts = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM alerts WHERE status = ? ORDER BY id DESC LIMIT 50",
                    (status,),
                ).fetchall()
            ]
        else:
            alerts = [dict(r) for r in conn.execute("SELECT * FROM alerts ORDER BY id DESC LIMIT 50").fetchall()]
        rules = [dict(r) for r in conn.execute("SELECT * FROM alert_rules ORDER BY id DESC").fetchall()]
    return {"alerts": alerts, "rules": rules}


@app.post("/api/alerts/rules", status_code=201)
def create_alert_rule(payload: AlertRuleCreate) -> dict[str, Any]:
    """Create a threshold alert rule and immediately evaluate it against live metrics."""
    if payload.metric not in VALID_METRICS:
        raise HTTPException(status_code=422, detail="Invalid metric")
    init_db()
    with get_connection() as conn:
        if payload.service_id != "*":
            exists = conn.execute("SELECT 1 FROM services WHERE id = ?", (payload.service_id,)).fetchone()
            if exists is None:
                raise HTTPException(status_code=404, detail=f"Service '{payload.service_id}' not found")
        from datetime import datetime, timezone

        now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
        cur = conn.execute(
            """
            INSERT INTO alert_rules (name, service_id, metric, operator, threshold, severity, enabled, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                payload.name.strip(),
                payload.service_id,
                payload.metric,
                payload.operator,
                payload.threshold,
                payload.severity,
                now_iso,
            ),
        )
        events = evaluate_alert_rules(conn, now_iso)
        rule = dict(conn.execute("SELECT * FROM alert_rules WHERE id = ?", (cur.lastrowid,)).fetchone())
    return {"rule": rule, "triggered_events": events}


@app.post("/api/alerts/{alert_id}/ack")
def acknowledge_alert(alert_id: int) -> dict[str, Any]:
    """Acknowledge a firing alert."""
    init_db()
    with get_connection() as conn:
        alert = conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        if alert is None:
            raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")
        if alert["status"] == "resolved":
            raise HTTPException(status_code=409, detail="Resolved alert cannot be acknowledged")
        from datetime import datetime, timezone

        now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
        conn.execute(
            "UPDATE alerts SET status = 'acknowledged', acknowledged_at = COALESCE(acknowledged_at, ?) WHERE id = ?",
            (now_iso, alert_id),
        )
        updated = dict(conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone())
    return {"alert": updated}


@app.post("/api/alerts/{alert_id}/resolve")
def resolve_alert(alert_id: int) -> dict[str, Any]:
    """Mark an alert as resolved."""
    init_db()
    with get_connection() as conn:
        alert = conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        if alert is None:
            raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")
        from datetime import datetime, timezone

        now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
        conn.execute(
            "UPDATE alerts SET status = 'resolved', resolved_at = COALESCE(resolved_at, ?) WHERE id = ?",
            (now_iso, alert_id),
        )
        updated = dict(conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone())
    return {"alert": updated}


@app.get("/api/logs")
def search_logs(
    level: str | None = Query(default=None),
    service_id: str | None = Query(default=None),
    q: str | None = Query(default=None),
    limit: int = Query(default=80, ge=1, le=300),
) -> dict[str, Any]:
    """Query structured logs with optional level, service, and substring filters."""
    init_db()
    clauses: list[str] = []
    params: list[Any] = []
    if level and level.upper() in {"INFO", "WARN", "ERROR"}:
        clauses.append("level = ?")
        params.append(level.upper())
    if service_id:
        clauses.append("service_id = ?")
        params.append(service_id)
    if q and q.strip():
        clauses.append("(LOWER(message) LIKE ? OR LOWER(trace_id) LIKE ?)")
        like = f"%{q.strip().lower()}%"
        params.extend([like, like])

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_connection() as conn:
        rows = [
            dict(r)
            for r in conn.execute(
                f"SELECT * FROM log_entries {where} ORDER BY id DESC LIMIT ?",
                (*params, limit),
            ).fetchall()
        ]
        counts = {
            r["level"]: r["cnt"]
            for r in conn.execute("SELECT level, COUNT(*) AS cnt FROM log_entries GROUP BY level").fetchall()
        }
    return {"logs": rows, "counts": counts}


@app.post("/api/telemetry/tick")
def post_telemetry_tick(
    window: Literal["15m", "1h", "6h", "24h"] = Query(default="1h"),
    service_id: str | None = Query(default=None),
) -> dict[str, Any]:
    """Advance telemetry by one sample and return the updated overview snapshot."""
    init_db()
    with get_connection() as conn:
        tick = simulate_tick(conn)
        overview = compute_overview(conn, window=window, service_id=service_id)
    return {"tick": tick, "overview": overview}


@app.post("/api/telemetry/chaos")
def post_chaos(payload: ChaosRequest) -> dict[str, Any]:
    """Inject or clear a chaos/incident scenario on a service."""
    init_db()
    with get_connection() as conn:
        try:
            result = trigger_chaos(conn, payload.service_id, payload.scenario)
        except LookupError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    return result


@app.get("/api/stream")
async def stream_telemetry(
    window: Literal["15m", "1h", "6h", "24h"] = Query(default="1h"),
    service_id: str | None = Query(default=None),
    once: bool = Query(default=False),
) -> StreamingResponse:
    """Stream live telemetry snapshots over Server-Sent Events with bounded cadence."""
    init_db()
    raw_interval = os.environ.get("PULSEOPS_STREAM_INTERVAL_SEC", "2.0")
    try:
        interval = max(0.5, min(15.0, float(raw_interval)))
    except ValueError:
        interval = 2.0

    async def event_generator():
        while True:
            with get_connection() as conn:
                tick = simulate_tick(conn)
                overview = compute_overview(conn, window=window, service_id=service_id)
            payload = json.dumps({"tick": tick, "overview": overview})
            yield f"event: telemetry\ndata: {payload}\n\n"
            if once:
                break
            await asyncio.sleep(interval)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )

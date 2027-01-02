"""Automated integration tests for PulseOps DevOps Dashboard API."""

from __future__ import annotations

import json
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    db_file = tmp_path / "test_pulseops.db"
    monkeypatch.setenv("PULSEOPS_DB_PATH", str(db_file))
    from app.db import init_db
    from app.main import app

    init_db(db_file)
    with TestClient(app) as test_client:
        yield test_client


def test_health_and_root_html(client: TestClient) -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["services_monitored"] == 6
    assert body["firing_alerts"] >= 1

    root = client.get("/")
    assert root.status_code == 200
    assert "PulseOps Observability" in root.text


def test_overview_windows_and_service_scope(client: TestClient) -> None:
    for window in ("15m", "1h", "6h", "24h"):
        res = client.get(f"/api/overview?window={window}")
        assert res.status_code == 200
        data = res.json()
        assert data["window"] == window
        assert len(data["services"]) == 6
        assert len(data["timeseries"]) >= 2

    scoped = client.get("/api/overview?window=1h&service_id=api-gateway")
    assert scoped.status_code == 200
    assert scoped.json()["selected_service_id"] == "api-gateway"

    missing = client.get("/api/overview?service_id=unknown-svc")
    assert missing.status_code == 404


def test_service_detail_endpoint(client: TestClient) -> None:
    res = client.get("/api/services/checkout-engine?window=6h")
    assert res.status_code == 200
    data = res.json()
    assert data["service"]["id"] == "checkout-engine"
    assert len(data["timeseries"]) >= 2

    assert client.get("/api/services/non-existent").status_code == 404


def test_deployment_and_rollback_lifecycle(client: TestClient) -> None:
    deploy_res = client.post(
        "/api/deployments",
        json={
            "service_id": "api-gateway",
            "version": "v2.19.0",
            "environment": "production",
            "actor": "naveen.kumar",
            "notes": "Enable zstd compression",
        },
    )
    assert deploy_res.status_code == 201
    dep = deploy_res.json()["deployment"]
    assert dep["version"] == "v2.19.0"
    assert dep["previous_version"] == "v2.18.4"
    assert dep["status"] == "completed"

    svc = client.get("/api/services/api-gateway").json()["service"]
    assert svc["version"] == "v2.19.0"

    rb_res = client.post(f"/api/deployments/{dep['id']}/rollback")
    assert rb_res.status_code == 200
    rb = rb_res.json()["deployment"]
    assert rb["version"] == "v2.18.4"
    assert rb["status"] == "rolled_back"

    svc_after = client.get("/api/services/api-gateway").json()["service"]
    assert svc_after["version"] == "v2.18.4"


def test_alert_rule_evaluation_ack_and_resolve(client: TestClient) -> None:
    rule_res = client.post(
        "/api/alerts/rules",
        json={
            "name": "Strict Gateway Latency",
            "service_id": "api-gateway",
            "metric": "p95_latency_ms",
            "operator": ">",
            "threshold": 10.0,
            "severity": "warning",
        },
    )
    assert rule_res.status_code == 201
    triggered = rule_res.json()["triggered_events"]
    assert len(triggered) == 1
    alert_id = triggered[0]["alert_id"]

    ack_res = client.post(f"/api/alerts/{alert_id}/ack")
    assert ack_res.status_code == 200
    assert ack_res.json()["alert"]["status"] == "acknowledged"

    resolve_res = client.post(f"/api/alerts/{alert_id}/resolve")
    assert resolve_res.status_code == 200
    assert resolve_res.json()["alert"]["status"] == "resolved"

    # Resolved alert cannot be re-acknowledged
    conflict_res = client.post(f"/api/alerts/{alert_id}/ack")
    assert conflict_res.status_code == 409


def test_chaos_injection_recovery_and_logs(client: TestClient) -> None:
    chaos_res = client.post(
        "/api/telemetry/chaos",
        json={"service_id": "auth-service", "scenario": "error_burst"},
    )
    assert chaos_res.status_code == 200
    svc = chaos_res.json()["service"]
    assert svc["chaos_mode"] == "error_burst"
    assert svc["error_rate_pct"] >= 3.0
    assert svc["status"] == "critical"

    logs_res = client.get("/api/logs?service_id=auth-service&level=ERROR")
    assert logs_res.status_code == 200
    assert len(logs_res.json()["logs"]) >= 1

    recover_res = client.post(
        "/api/telemetry/chaos",
        json={"service_id": "auth-service", "scenario": "normal"},
    )
    assert recover_res.status_code == 200
    assert recover_res.json()["service"]["chaos_mode"] == "normal"

    invalid_res = client.post(
        "/api/telemetry/chaos",
        json={"service_id": "auth-service", "scenario": "invalid_mode"},
    )
    assert invalid_res.status_code == 422


def test_sse_stream_single_frame(client: TestClient) -> None:
    res = client.get("/api/stream?once=true&window=15m")
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/event-stream")
    lines = [line for line in res.text.splitlines() if line.strip()]
    assert lines[0] == "event: telemetry"
    assert lines[1].startswith("data: ")
    payload = json.loads(lines[1][len("data: "):])
    assert "tick" in payload
    assert payload["overview"]["window"] == "15m"

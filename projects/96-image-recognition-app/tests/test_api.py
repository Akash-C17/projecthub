from __future__ import annotations

import base64
import io
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app


def _make_png_bytes(color: tuple[int, int, int], size: tuple[int, int] = (96, 96)) -> bytes:
    img = Image.new("RGB", size, color=color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_visionlens.db"
    os.environ["VISIONLENS_DB_PATH"] = str(db_file)
    with TestClient(app) as test_client:
        yield test_client
    os.environ.pop("VISIONLENS_DB_PATH", None)


def test_analyze_upload_and_history_lifecycle(client: TestClient) -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["service"] == "visionlens"

    forest_png = _make_png_bytes((24, 145, 58))
    res = client.post(
        "/api/analyze",
        files={"file": ("canopy.png", forest_png, "image/png")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["dimensions"]["width"] == 96
    assert len(data["predictions"]) == 5
    assert data["predictions"][0]["label"] == "Botanical / Forest Canopy"
    assert len(data["palette"]) >= 1
    assert len(data["histogram"]["g"]) == 16

    hist = client.get("/api/history")
    assert hist.status_code == 200
    assert hist.json()["count"] == 1
    entry_id = hist.json()["entries"][0]["id"]

    deleted = client.delete(f"/api/history/{entry_id}")
    assert deleted.status_code == 200
    assert client.get("/api/history").json()["count"] == 0


def test_analyze_base64_and_invalid_payloads(client: TestClient) -> None:
    sunset_png = _make_png_bytes((240, 105, 30))
    b64 = base64.b64encode(sunset_png).decode("ascii")
    res = client.post(
        "/api/analyze/base64",
        json={"filename": "sunset.png", "data_url": f"data:image/png;base64,{b64}"},
    )
    assert res.status_code == 200
    assert res.json()["predictions"][0]["label"] == "Sunset / Golden Horizon"

    bad = client.post(
        "/api/analyze",
        files={"file": ("corrupt.png", b"not-a-valid-image", "image/png")},
    )
    assert bad.status_code == 422


def test_static_entry_points(client: TestClient) -> None:
    assert client.get("/").status_code == 200
    assert client.get("/static/styles.css").status_code == 200
    assert client.get("/static/js/cv_local.js").status_code == 200
    assert client.get("/static/js/app.js").status_code == 200

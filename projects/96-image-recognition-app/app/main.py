from __future__ import annotations

import base64
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app import cv_engine, db

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"
MAX_IMAGE_BYTES = 10 * 1024 * 1024


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    yield


app = FastAPI(
    title="VisionLens AI — Image Recognition Studio",
    version="1.0.0",
    lifespan=lifespan,
)


class Base64AnalyzeRequest(BaseModel):
    filename: str = Field(default="capture.png", min_length=1, max_length=120)
    data_url: str = Field(min_length=16)


@app.get("/api/health")
def health() -> dict[str, str]:
    db.init_db()
    return {"status": "ok", "service": "visionlens"}


@app.post("/api/analyze")
async def analyze_upload(file: UploadFile = File(...)) -> dict[str, Any]:
    db.init_db()
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=422, detail="Uploaded file is empty.")
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 10 MB limit.")
    try:
        analysis = cv_engine.analyze_image_bytes(raw, filename=file.filename or "upload.png")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    saved = db.save_classification(analysis)
    analysis["history_id"] = saved["id"]
    return analysis


@app.post("/api/analyze/base64")
def analyze_base64(payload: Base64AnalyzeRequest) -> dict[str, Any]:
    db.init_db()
    encoded = payload.data_url.split(",", 1)[1] if "," in payload.data_url else payload.data_url
    try:
        raw = base64.b64decode(encoded, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Invalid base64 image payload.") from exc
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 10 MB limit.")
    try:
        analysis = cv_engine.analyze_image_bytes(raw, filename=payload.filename)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    saved = db.save_classification(analysis)
    analysis["history_id"] = saved["id"]
    return analysis


@app.get("/api/history")
def get_history(limit: int = Query(default=25, ge=1, le=100)) -> dict[str, Any]:
    db.init_db()
    entries = db.list_history(limit=limit)
    return {"entries": entries, "count": len(entries)}


@app.delete("/api/history/{entry_id}")
def delete_history(entry_id: int) -> dict[str, bool]:
    db.init_db()
    deleted = db.delete_history_entry(entry_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="History entry not found.")
    return {"deleted": True}


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def serve_index() -> FileResponse:
    return FileResponse(str(BASE_DIR / "index.html"))

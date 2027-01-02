from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "visionlens.db"


def get_db_path() -> Path:
    env = os.environ.get("VISIONLENS_DB_PATH")
    return Path(env) if env else DEFAULT_DB_PATH


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=10.0)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS classifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                width INTEGER NOT NULL,
                height INTEGER NOT NULL,
                top_label TEXT NOT NULL,
                confidence REAL NOT NULL,
                edge_density REAL NOT NULL,
                inference_ms REAL NOT NULL,
                engine TEXT NOT NULL,
                predictions_json TEXT NOT NULL,
                palette_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )


def _row_to_entry(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "filename": row["filename"],
        "width": row["width"],
        "height": row["height"],
        "top_label": row["top_label"],
        "confidence": row["confidence"],
        "edge_density": row["edge_density"],
        "inference_ms": row["inference_ms"],
        "engine": row["engine"],
        "predictions": json.loads(row["predictions_json"]),
        "palette": json.loads(row["palette_json"]),
        "created_at": row["created_at"],
    }


def save_classification(result: dict[str, Any]) -> dict[str, Any]:
    top = result["predictions"][0]
    created_at = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO classifications (
                filename, width, height, top_label, confidence, edge_density,
                inference_ms, engine, predictions_json, palette_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                result["filename"],
                result["dimensions"]["width"],
                result["dimensions"]["height"],
                top["label"],
                top["confidence"],
                result["metrics"]["edge_density"],
                result["inference_ms"],
                result["engine"],
                json.dumps(result["predictions"]),
                json.dumps(result["palette"]),
                created_at,
            ),
        )
        row = conn.execute("SELECT * FROM classifications WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _row_to_entry(row)


def list_history(limit: int = 25) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM classifications ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [_row_to_entry(r) for r in rows]


def delete_history_entry(entry_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM classifications WHERE id = ?", (entry_id,))
        return cur.rowcount > 0

from __future__ import annotations

import json
import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"

CURSOR_PALETTE = [
    "#6366f1",
    "#f59e0b",
    "#10b981",
    "#ec4899",
    "#06b6d4",
    "#f97316",
    "#8b5cf6",
]


@dataclass
class Peer:
    peer_id: str
    name: str
    color: str
    ws: WebSocket
    cursor_x: float = 0.0
    cursor_y: float = 0.0

    def to_public(self) -> dict[str, Any]:
        return {
            "peer_id": self.peer_id,
            "name": self.name,
            "color": self.color,
            "x": self.cursor_x,
            "y": self.cursor_y,
        }


@dataclass
class Room:
    room_id: str
    elements: list[dict[str, Any]] = field(default_factory=list)
    version: int = 1
    peers: dict[str, Peer] = field(default_factory=dict)

    def snapshot(self) -> dict[str, Any]:
        return {
            "room_id": self.room_id,
            "version": self.version,
            "elements": self.elements,
            "peers": [p.to_public() for p in self.peers.values()],
        }


class RoomStateStore:
    def __init__(self) -> None:
        self.rooms: dict[str, Room] = {}

    def _state_file(self) -> Path | None:
        raw = os.environ.get("CANVASFLOW_STATE_FILE", "").strip()
        return Path(raw) if raw else None

    def get_or_create(self, room_id: str) -> Room:
        clean = self._sanitize_room_id(room_id)
        if clean not in self.rooms:
            loaded = self._load_from_disk(clean)
            self.rooms[clean] = loaded or Room(room_id=clean)
        return self.rooms[clean]

    def _sanitize_room_id(self, room_id: str) -> str:
        clean = "".join(ch for ch in room_id.strip().lower() if ch.isalnum() or ch in ("-", "_"))[:48]
        return clean or "studio-demo"

    def _load_from_disk(self, room_id: str) -> Room | None:
        path = self._state_file()
        if not path or not path.exists():
            return None
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            entry = data.get(room_id)
            if not entry:
                return None
            return Room(room_id=room_id, elements=list(entry.get("elements", [])), version=int(entry.get("version", 1)))
        except Exception:
            return None

    def persist(self) -> None:
        path = self._state_file()
        if not path:
            return
        try:
            payload = {
                rid: {"version": room.version, "elements": room.elements}
                for rid, room in self.rooms.items()
            }
            path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        except Exception:
            pass

    async def broadcast(self, room: Room, message: dict[str, Any], exclude_peer: str | None = None) -> None:
        dead: list[str] = []
        for pid, peer in list(room.peers.items()):
            if pid == exclude_peer:
                continue
            try:
                await peer.ws.send_json(message)
            except Exception:
                dead.append(pid)
        for pid in dead:
            room.peers.pop(pid, None)


store = RoomStateStore()
app = FastAPI(title="CanvasFlow Collaborative Design API", version="1.0.0")


class RoomReplacePayload(BaseModel):
    elements: list[dict[str, Any]] = Field(default_factory=list, max_length=500)


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "service": "canvasflow", "active_rooms": len(store.rooms)}


@app.get("/api/rooms/{room_id}")
def get_room(room_id: str) -> dict[str, Any]:
    room = store.get_or_create(room_id)
    return room.snapshot()


@app.put("/api/rooms/{room_id}")
async def replace_room(room_id: str, payload: RoomReplacePayload) -> dict[str, Any]:
    room = store.get_or_create(room_id)
    room.elements = payload.elements
    room.version += 1
    store.persist()
    await store.broadcast(room, {"type": "sync", "version": room.version, "elements": room.elements})
    return room.snapshot()


@app.delete("/api/rooms/{room_id}")
async def clear_room(room_id: str) -> dict[str, Any]:
    room = store.get_or_create(room_id)
    room.elements = []
    room.version += 1
    store.persist()
    await store.broadcast(room, {"type": "sync", "version": room.version, "elements": []})
    return room.snapshot()


@app.websocket("/ws/{room_id}")
async def room_socket(ws: WebSocket, room_id: str):
    await ws.accept()
    room = store.get_or_create(room_id)
    peer_id = secrets.token_hex(4)
    raw_name = (ws.query_params.get("name") or "").strip()[:24]
    name = raw_name or f"Designer-{peer_id[:4].upper()}"
    color = CURSOR_PALETTE[len(room.peers) % len(CURSOR_PALETTE)]

    peer = Peer(peer_id=peer_id, name=name, color=color, ws=ws)
    room.peers[peer_id] = peer

    await ws.send_json({"type": "welcome", "peer": peer.to_public(), "snapshot": room.snapshot()})
    await store.broadcast(room, {"type": "peer_joined", "peer": peer.to_public()}, exclude_peer=peer_id)

    try:
        while True:
            msg = await ws.receive_json()
            if not isinstance(msg, dict):
                await ws.send_json({"type": "error", "message": "Invalid message format."})
                continue

            msg_type = msg.get("type")
            if msg_type == "cursor":
                peer.cursor_x = float(msg.get("x", 0.0))
                peer.cursor_y = float(msg.get("y", 0.0))
                await store.broadcast(
                    room,
                    {
                        "type": "cursor",
                        "peer_id": peer_id,
                        "name": peer.name,
                        "color": peer.color,
                        "x": peer.cursor_x,
                        "y": peer.cursor_y,
                    },
                    exclude_peer=peer_id,
                )
            elif msg_type == "upsert":
                el = msg.get("element")
                if not isinstance(el, dict) or not el.get("id"):
                    await ws.send_json({"type": "error", "message": "Element requires an id."})
                    continue
                idx = next((i for i, existing in enumerate(room.elements) if existing.get("id") == el["id"]), -1)
                if idx >= 0:
                    room.elements[idx] = el
                elif len(room.elements) < 500:
                    room.elements.append(el)
                room.version += 1
                store.persist()
                await store.broadcast(
                    room,
                    {"type": "upsert", "element": el, "version": room.version, "from": peer_id},
                    exclude_peer=peer_id,
                )
            elif msg_type == "delete":
                el_id = msg.get("id")
                if not el_id:
                    continue
                room.elements = [e for e in room.elements if e.get("id") != el_id]
                room.version += 1
                store.persist()
                await store.broadcast(
                    room,
                    {"type": "delete", "id": el_id, "version": room.version, "from": peer_id},
                    exclude_peer=peer_id,
                )
            elif msg_type == "sync":
                els = msg.get("elements")
                if not isinstance(els, list) or len(els) > 500:
                    await ws.send_json({"type": "error", "message": "Invalid elements list."})
                    continue
                room.elements = els
                room.version += 1
                store.persist()
                await store.broadcast(
                    room,
                    {"type": "sync", "elements": room.elements, "version": room.version, "from": peer_id},
                    exclude_peer=peer_id,
                )
            elif msg_type == "ping":
                await ws.send_json({"type": "pong"})
            else:
                await ws.send_json({"type": "error", "message": f"Unknown message type: {msg_type}"})
    except WebSocketDisconnect:
        pass
    finally:
        room.peers.pop(peer_id, None)
        await store.broadcast(room, {"type": "peer_left", "peer_id": peer_id})


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def serve_index():
    return FileResponse(str(STATIC_DIR / "index.html"))

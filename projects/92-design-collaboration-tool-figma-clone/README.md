# #92 — CanvasFlow: Collaborative Design Tool (Figma Clone)

- **Difficulty:** Advanced
- **Description:** Modular infinite-canvas design and diagramming workspace with real-time WebSocket multiplayer cursors, live op sync, layers, properties inspector, and SVG/PNG/JSON export.
- **Reference Repo:** [tldraw/tldraw](https://github.com/tldraw/tldraw)
- **Hub Page:** [https://akash-c17.github.io/projecthub/projects/92](https://akash-c17.github.io/projecthub/projects/92)

---

## Architecture

```mermaid
flowchart LR
    UI["Infinite SVG Canvas (app.js)"] --> Store["DesignStore + Undo/Redo (store.js)"]
    UI --> Export["SVG / PNG / JSON Exporter (export.js)"]
    UI <--> Collab["CollabClient (collab.js)"]
    Collab <-->|"WebSocket /ws/{room_id}"| API["FastAPI Room Server (app/main.py)"]
    Collab -. "Offline fallback" .-> BC["BroadcastChannel (multi-tab)"]
    API --> Rooms["RoomStateStore (+ optional JSON snapshot)"]
```

---

## Key Features

- **Infinite Canvas & Precision Tools:** Select (`V`), Hand/Pan (`H` or `Space`), Frame (`F`), Rectangle (`R`), Ellipse (`O`), Line (`L`), Text (`T`), Sticky Note (`S`), and Freehand Pencil (`P`).
- **Manipulation & UX Polish:** Smooth pan & zoom (`Ctrl/Cmd + Scroll`, Fit to view), 8px grid snapping toggle, 4-corner resize handles, double-click inline text & sticky note editing, and a starter mobile onboarding wireframe.
- **Layers & Properties Inspector:** Visibility/lock toggles, layer reordering (Front/Forward/Backward/Back), fill/stroke colors, swatches, radius, opacity, typography weight/size, duplicate (`Ctrl/Cmd+D`), and delete.
- **Real-Time Collaboration:**
  - Live multiplayer cursors with name badges & presence avatars
  - Throttled cursor updates (`~22fps`) to prevent flooding under heavy pointer movement
  - Automatic reconnection backoff & `BroadcastChannel` fallback for instant local multi-tab sync
  - Room isolation enforced server-side (`?room=your-room-name`)
- **Theme Toggle & Exports:** Dark/Light studio UI toggle, **SVG**, **2× PNG**, and editable **JSON** export/import.
- **Automated Tests:** `pytest` suite covering REST CRUD, WebSocket presence, real-time upsert/delete broadcast, cursor relay, error handling, and room isolation.

---

## Getting Started

```bash
uv sync
uv run uvicorn app.main:app --reload --port 8092
```

Open [http://127.0.0.1:8092](http://127.0.0.1:8092). Open a second tab to the same URL (or click **Share**) to see live multiplayer cursors and instant canvas syncing!

## Running Tests

```bash
uv run pytest -v
```

---

## Starter Tasks Checklist

- [x] Architect the modular multi-component system inside this folder with clean separation of concerns.
- [x] Implement real-time collaboration with cursor throttling, reconnect safeguards, and room isolation.
- [x] Add automated tests, `.env.example`, and architecture notes in this README.

# #99 — PulseOps: DevOps Observability & Monitoring Dashboard

- **Difficulty:** Advanced
- **Description:** Real-time observability and monitoring dashboard for microservice health, p50/p95/p99 latency percentiles, error rate & RPS charts, deployment timelines with rollback, structured log search, and threshold alerting.
- **Reference Repo:** [grafana/grafana](https://github.com/grafana/grafana)
- **Hub Page:** [https://akash-c17.github.io/projecthub/projects/99](https://akash-c17.github.io/projecthub/projects/99)

---

## Architecture

1. **Telemetry & Alert Engine (`app/telemetry.py`):**
   - Aggregates fleet-wide and per-service metrics across selectable time windows (`15m`, `1h`, `6h`, `24h`) with automatic chart downsampling (`<= 40` points per window).
   - Evaluates active `alert_rules` (`p95_latency_ms`, `error_rate_pct`, `cpu_pct`, `memory_pct`) on every telemetry tick to transition alerts between `firing` and `resolved` states without duplicate noise.
   - Supports chaos injection (`latency_spike`, `error_burst`, `cpu_saturation`, `normal`) and deployment rollbacks.
2. **SQLite Ring-Buffer Persistence (`app/db.py`):**
   - Stores `services`, `metric_samples`, `deployments`, `alert_rules`, `alerts`, and `log_entries` in SQLite (WAL mode).
   - Enforces bounded retention (`MAX_METRICS_PER_SERVICE = 300`, `MAX_LOGS = 600`) so continuous streaming never grows storage unboundedly.
3. **FastAPI + Server-Sent Events Stream (`app/main.py`):**
   - Exposes REST endpoints for overview snapshots, service drill-downs, deployments, alert lifecycle actions, and structured log search.
   - Streams live updates over `GET /api/stream` (`text/event-stream`) with configurable cadence safeguards (`PULSEOPS_STREAM_INTERVAL_SEC`, clamped to `0.5s–15.0s`).
4. **Interactive Console & Static Demo Fallback (`index.html`, `static/js/app.js`, `static/js/demo_sim.js`):**
   - High-DPI HTML5 Canvas charts with hover tooltips, clickable service scoping, inline rule/deployment forms, and real-time log filtering.
   - Automatically detects if the FastAPI backend is absent (e.g. GitHub Pages static hosting) and switches to a deterministic client-side simulator persisted in `localStorage`.

---

## Project Structure

```text
99-devops-dashboard/
├── app/
│   ├── __init__.py
│   ├── db.py            # SQLite schema, WAL setup, seed data & ring-buffer pruning
│   ├── telemetry.py     # Windowed aggregations, tick simulation, chaos & alert engine
│   └── main.py          # FastAPI routes, SSE stream & static serving
├── static/
│   ├── styles.css       # Dark observability theme & responsive grid layout
│   └── js/
│       ├── demo_sim.js  # Deterministic browser fallback simulator (GitHub Pages mode)
│       └── app.js       # SSE client, Canvas chart renderer, filters & actions
├── tests/
│   └── test_api.py      # Pytest integration suite (health, overview, deploys, alerts, SSE)
├── index.html           # Root entry point (FastAPI + GitHub Pages)
├── mergeforge.json      # Showcase ownership & stack metadata
├── pyproject.toml       # Python dependencies & pytest configuration
├── .env.example         # Environment configuration template
└── README.md
```

---

## Getting Started

```bash
uv sync
uv run uvicorn app.main:app --reload --port 8002
```

Open [http://localhost:8002](http://localhost:8002).

### Running Tests

```bash
uv run python -m pytest -v
```

---

## Starter Tasks Checklist

- [x] Architect the modular multi-component system inside this folder with clean separation of concerns.
- [x] Implement real-time, streaming, or optimization features with performance safeguards.
- [x] Add automated tests, CI checks, and architecture notes in this README.

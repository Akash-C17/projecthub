# #96 — VisionLens AI: Image Recognition App

- **Difficulty:** Advanced
- **Description:** Browser & API computer vision studio supporting TensorFlow.js MobileNet v2 classification, deterministic CV feature extraction fallback, real-time Sobel edge detection, RGB histograms, webcam capture, and SQLite classification history.
- **Reference Repo:** [tensorflow/tfjs-examples](https://github.com/tensorflow/tfjs-examples)
- **Hub Page:** [https://akash-c17.github.io/projecthub/projects/96](https://akash-c17.github.io/projecthub/projects/96)

---

## Architecture

1. **Client-Side Vision Pipeline (`static/js/cv_local.js`):**
   - Computes 3×3 Sobel gradient edge maps and BT.601 grayscale luminance transforms directly on HTML5 Canvas.
   - Extracts quantized 5-color dominant palettes, 16-bin RGB histograms, warmth, contrast, and edge density.
   - Supports optional lazy-loaded **TensorFlow.js + MobileNet v2** neural classification with automatic offline/sandbox fallback to the deterministic CV classifier.
2. **FastAPI + Pillow Backend (`app/cv_engine.py`, `app/main.py`, `app/db.py`):**
   - Accepts multipart image uploads (`/api/analyze`) and base64 canvas payloads (`/api/analyze/base64`) up to 10 MB.
   - Performs server-side Pillow median-cut quantization, `FIND_EDGES` convolution, spatial color balance scoring, and persists runs to SQLite (`/api/history`).
3. **Static GitHub Pages Mode:**
   - Root `index.html` with relative paths and `localStorage` history fallback runs seamlessly without a Python server.

---

## Project Structure

```text
96-image-recognition-app/
├── app/
│   ├── __init__.py
│   ├── cv_engine.py    # Pillow RGB histogram, edge density, palette & scene scoring
│   ├── db.py           # SQLite persistence for classification history
│   └── main.py         # FastAPI endpoints & static asset serving
├── static/
│   ├── styles.css      # Dark AI studio layout & responsive panels
│   └── js/
│       ├── cv_local.js # Canvas Sobel filter, luminance, TF.js MobileNet loader & CV fallback
│       └── app.js      # Drag/drop uploader, webcam capture, sample scenes & JSON export
├── tests/
│   └── test_api.py     # Pytest suite for upload, base64 analysis, validation & history
├── index.html          # Root entry point (GitHub Pages + FastAPI)
├── mergeforge.json     # MergeForge showcase ownership & metadata
├── pyproject.toml      # Python dependencies & pytest configuration
├── .env.example        # Environment configuration template
└── README.md
```

---

## Getting Started

```bash
uv sync
uv run uvicorn app.main:app --reload --port 8001
```

Open [http://localhost:8001](http://localhost:8001).

### Running Tests

```bash
uv run python -m pytest -v
```

---

## Starter Tasks Checklist

- [x] Architect the modular multi-component system inside this folder with clean separation of concerns.
- [x] Implement real-time, streaming, or optimization features with performance safeguards.
- [x] Add automated tests, CI checks, and architecture notes in this README.

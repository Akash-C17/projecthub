# #59 — BiteDash: Food Delivery App (Uber Eats Clone)

- **Difficulty:** Intermediate
- **Description:** Full-stack food delivery marketplace with restaurant discovery, customizable dish modifiers, promo-code checkout, SQLite order persistence, and live SVG courier route tracking.
- **Reference Repo:** [shakyShane/foodordering-mernstack](https://github.com/shakyShane/foodordering-mernstack)
- **Hub Page:** [https://akash-c17.github.io/projecthub/projects/59](https://akash-c17.github.io/projecthub/projects/59)

---

## Features

- **Restaurant Discovery & Filtering:** Filter across 6 curated kitchens by cuisine pills, dietary tags (`Vegetarian`, `Vegan`, `Gluten-Free`, `High Protein`), live search (matching restaurants, cuisines, and dishes), and sorting (`Recommended`, `Top Rated`, `Fastest ETA`, `Lowest Delivery Fee`).
- **Dish Customization Studio:** Configure preparation style, spice level, base, and paid add-ons with live quantity & price calculation.
- **Persistent Cart & Promo Engine:** `localStorage` cart state with server-verified pricing, tip selector, and promo codes (`WELCOME20`, `FREEDEL`, `SAVE10`).
- **Live Courier Route Tracker:** Animated SVG delivery path across 5 order stages (`Confirmed` → `Preparing` → `Picked Up` → `On the Way` → `Delivered`) with persistent order history.
- **Dual-Mode Execution:** Runs against the FastAPI + SQLite backend locally and falls back cleanly to browser `localStorage` when hosted statically on GitHub Pages.

---

## Project Structure

```text
59-food-delivery-app-uber-eats-clone/
├── app/
│   ├── __init__.py
│   ├── db.py           # SQLite schema, seed kitchens/menus, pricing & order lifecycle
│   └── main.py         # FastAPI endpoints & static file serving
├── static/
│   ├── styles.css      # Responsive marketplace UI & drawer/modal styling
│   └── js/
│       ├── data.js     # Fallback restaurant catalog, stages, and promo rules
│       ├── api.js      # Automatic FastAPI <-> localStorage adapter
│       └── app.js      # UI state, cart, validation, and SVG route tracker
├── tests/
│   └── test_api.py     # Pytest integration tests for search, pricing & orders
├── index.html          # Root entry point (GitHub Pages + FastAPI)
├── mergeforge.json     # MergeForge showcase ownership & metadata
├── pyproject.toml      # Python dependencies & pytest configuration
├── .env.example        # Environment variables template
└── README.md
```

---

## Getting Started

### Option 1: Full-Stack Mode (FastAPI + SQLite)

```bash
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

Open [http://localhost:8000](http://localhost:8000).

### Option 2: Static Demo Mode

Serve the folder over HTTP:

```bash
python -m http.server 8000
```

### Running Tests

```bash
uv run pytest -v
```

---

## Starter Tasks Checklist

- [x] Build the full-stack or API-backed application inside this folder with persistent state/storage.
- [x] Add search, filtering, and error/loading states for all async actions.
- [x] Write unit or integration tests and document environment setup in `.env.example`.

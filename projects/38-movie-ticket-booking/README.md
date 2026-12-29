# #38 — CineCraft: Movie Ticket Booking

- **Difficulty:** Intermediate
- **Description:** Full-stack movie ticket booking platform with discovery filtering, interactive seat-map selection, dynamic pricing, promo codes, e-ticket QR passes, and SQLite persistence.
- **Reference Repo:** [isurumb/online-movie-ticket-booking-system](https://github.com/isurumb/online-movie-ticket-booking-system)
- **Hub Page:** [https://akash-c17.github.io/projecthub/projects/38](https://akash-c17.github.io/projecthub/projects/38)

---

## Features

- **Discovery & Multi-Facet Filtering:** Featured film spotlight, live search across titles/genres/cast, date selector strip, and genre/format/language dropdown filters with loading skeletons, empty states, and retryable error banners.
- **Interactive Seat Map UX:**
  - Curved screen indicator with **VIP Recliner**, **Prime**, and **Standard** tiers plus accessible seating markers
  - Real-time seat selection (up to 8 seats) with keyboard navigation and ARIA labels
  - Atomic double-booking protection (`409 Conflict` if a seat is already taken)
  - Live price breakdown (subtotal, promo discount, convenience fee, tax, total)
  - Working promo codes: `FIRST10` (10% off) and `CINE20` (20% off)
- **Digital E-Ticket Pass & Reservations Drawer:**
  - Confirmation view with deterministic SVG QR code and print support
  - **My Bookings** drawer backed by SQLite with email filtering and one-click cancellation (releases seats back to the showtime)
- **API & Automated Tests:** FastAPI + SQLite backend with comprehensive `pytest` integration tests.

---

## Tech Stack

- **Backend:** Python 3.11+, FastAPI, Pydantic, SQLite
- **Frontend:** Vanilla HTML/CSS/ES Modules (dark cinema design system)
- **Testing:** `pytest` + `httpx` (`TestClient`)

---

## Getting Started

1. Copy `.env.example` to `.env` if you want to customize database path, fees, or tax rate.
2. Run the app with [`uv`](https://docs.astral.sh/uv/):

```bash
uv sync
uv run uvicorn app.main:app --reload --port 8038
```

3. Open [http://127.0.0.1:8038](http://127.0.0.1:8038).

Interactive API docs are available at [http://127.0.0.1:8038/docs](http://127.0.0.1:8038/docs).

---

## Running Tests

```bash
uv run pytest -v
```

---

## API Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/meta` | Genres, languages, formats, dates, and promo codes |
| `GET` | `/api/movies` | Search & filter movies with nested showtimes |
| `GET` | `/api/showtimes/{id}/seats` | Live seat map layout with tier pricing & availability |
| `POST` | `/api/bookings` | Create reservation (atomic conflict check) |
| `GET` | `/api/bookings` | List confirmed reservations (optional `?email=`) |
| `DELETE` | `/api/bookings/{code}` | Cancel reservation and release seats |

---

## Starter Tasks Checklist

- [x] Build the full-stack API-backed application inside this folder with persistent SQLite storage.
- [x] Add search, filtering, and error/loading states for all async actions.
- [x] Write integration tests and document environment setup in `.env.example`.

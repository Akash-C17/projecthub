from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import date, timedelta
from pathlib import Path
from typing import Iterator

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "cinecraft.db"

SEAT_ROWS = ["A", "B", "C", "D", "E", "F", "G", "H"]
SEATS_PER_ROW = 10

TIER_PRICES = {
    "vip": 22.0,
    "prime": 16.0,
    "standard": 12.0,
}

PROMO_CODES = {
    "FIRST10": {"percent": 10, "label": "10% off first booking"},
    "CINE20": {"percent": 20, "label": "20% Cinema Club discount"},
}

ACCESSIBLE_SEATS = {"D1", "D2", "D9", "D10"}


def get_db_path() -> str:
    return os.environ.get("CINECRAFT_DB_PATH", str(DEFAULT_DB_PATH))


def seat_tier(row: str) -> str:
    if row in ("A", "B"):
        return "vip"
    if row in ("C", "D", "E", "F"):
        return "prime"
    return "standard"


def build_seat_layout(booked_seats: set[str]) -> list[dict]:
    seats: list[dict] = []
    for row in SEAT_ROWS:
        tier = seat_tier(row)
        price = TIER_PRICES[tier]
        for col in range(1, SEATS_PER_ROW + 1):
            seat_id = f"{row}{col}"
            seats.append(
                {
                    "id": seat_id,
                    "row": row,
                    "col": col,
                    "tier": tier,
                    "price": price,
                    "accessible": seat_id in ACCESSIBLE_SEATS,
                    "booked": seat_id in booked_seats,
                }
            )
    return seats


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(get_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS movies (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                tagline TEXT NOT NULL,
                synopsis TEXT NOT NULL,
                genre TEXT NOT NULL,
                language TEXT NOT NULL,
                rating TEXT NOT NULL,
                score REAL NOT NULL,
                duration_min INTEGER NOT NULL,
                director TEXT NOT NULL,
                cast_json TEXT NOT NULL,
                palette TEXT NOT NULL,
                featured INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS theaters (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL,
                area TEXT NOT NULL,
                amenities TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS showtimes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                movie_id INTEGER NOT NULL,
                theater_id INTEGER NOT NULL,
                show_date TEXT NOT NULL,
                show_time TEXT NOT NULL,
                format TEXT NOT NULL,
                price_multiplier REAL NOT NULL DEFAULT 1.0,
                FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
                FOREIGN KEY (theater_id) REFERENCES theaters(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS bookings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                booking_code TEXT UNIQUE NOT NULL,
                showtime_id INTEGER NOT NULL,
                customer_name TEXT NOT NULL,
                customer_email TEXT NOT NULL,
                promo_code TEXT,
                subtotal REAL NOT NULL,
                discount REAL NOT NULL,
                fee REAL NOT NULL,
                tax REAL NOT NULL,
                total REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'confirmed',
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (showtime_id) REFERENCES showtimes(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS booked_seats (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                showtime_id INTEGER NOT NULL,
                booking_id INTEGER NOT NULL,
                seat_id TEXT NOT NULL,
                UNIQUE(showtime_id, seat_id),
                FOREIGN KEY (showtime_id) REFERENCES showtimes(id) ON DELETE CASCADE,
                FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
            );
            """
        )

        existing = conn.execute("SELECT COUNT(*) FROM movies").fetchone()[0]
        if existing == 0:
            _seed_data(conn)
        conn.commit()


def _seed_data(conn: sqlite3.Connection) -> None:
    movies = [
        (
            "orbital-drift",
            "Orbital Drift",
            "Silence is loud at 400 kilometers.",
            "When a solar storm severs Earth's relay above Europa, two estranged flight engineers must improvise a slingshot burn using analog star maps.",
            "Sci-Fi",
            "English",
            "PG-13",
            8.9,
            142,
            "Ananya Rao",
            json.dumps(["Rhea Sen", "David Park", "Tomas Lind"]),
            "linear-gradient(135deg, #0b192c 0%, #1e3e62 52%, #ff6500 100%)",
            1,
        ),
        (
            "monsoon-express",
            "Monsoon Express",
            "One night train. Twelve strangers. Zero detours.",
            "A nostalgic midnight journey across the Western Ghats turns into a witty heist caper when a priceless miniature painting vanishes between stations.",
            "Thriller",
            "Hindi",
            "UA",
            8.5,
            128,
            "Kabir Mehta",
            json.dumps(["Aarav Kapoor", "Meera Nair", "Zoya Khan"]),
            "linear-gradient(135deg, #1b2a1f 0%, #2d6a4f 55%, #d4a373 100%)",
            0,
        ),
        (
            "velvet-circuit",
            "Velvet Circuit",
            "Every echo carries a secret frequency.",
            "Inside neo-Tokyo's underground vinyl scene, a sound designer uncovers an analog tape whose hidden tones predict the city's blackouts.",
            "Mystery",
            "Japanese",
            "PG-13",
            8.3,
            116,
            "Kenji Sato",
            json.dumps(["Hana Mori", "Ren Takahashi", "Sofia Reyes"]),
            "linear-gradient(135deg, #2b1055 0%, #7597de 55%, #ff5c8a 100%)",
            0,
        ),
        (
            "paper-lanterns",
            "Paper Lanterns",
            "Small towns remember everything we leave behind.",
            "Returning to close her late grandfather's bookshop, an architect discovers decades of unsent letters tucked inside architectural blueprints.",
            "Drama",
            "English",
            "PG",
            8.1,
            109,
            "Claire Bennett",
            json.dumps(["Maya Lin", "Noah Alvarez", "Priya Das"]),
            "linear-gradient(135deg, #3c1f1e 0%, #a44a3f 55%, #f6bd60 100%)",
            0,
        ),
        (
            "clockwork-nomads",
            "Clockwork Nomads",
            "Time isn't lost — it's borrowed.",
            "An exuberant animated adventure following a young watchmaker and her brass owl across floating desert cities built on ticking gears.",
            "Animation",
            "English",
            "U",
            8.7,
            104,
            "Leo Martin",
            json.dumps(["Nina Brooks", "Samir Patel", "Ollie Grant"]),
            "linear-gradient(135deg, #1d3557 0%, #457b9d 55%, #e9c46a 100%)",
            0,
        ),
        (
            "midnight-espresso",
            "Midnight Espresso",
            "The best pitches happen after closing.",
            "Over one chaotic Friday night, two rival cafe baristas team up to save their neighborhood corner block from an overnight buyout.",
            "Comedy",
            "English",
            "PG-13",
            7.9,
            98,
            "Elena Costa",
            json.dumps(["Marco Bell", "Tara Singh", "Ben Cole"]),
            "linear-gradient(135deg, #2c1810 0%, #6f4e37 55%, #e07a5f 100%)",
            0,
        ),
    ]

    conn.executemany(
        """
        INSERT INTO movies (
            slug, title, tagline, synopsis, genre, language, rating,
            score, duration_min, director, cast_json, palette, featured
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        movies,
    )

    theaters = [
        ("Lumen Grand IMAX", "Downtown Arts District", "Laser IMAX · Recliner Lounge · Valet"),
        ("Aurora Dolby Cinemas", "Indiranagar Hub", "Dolby Atmos · Artisan Café · Wheelchair Access"),
        ("Velvet Frame Studios", "Riverside Promenade", "4K Projection · Boutique Seating · Bar"),
    ]
    conn.executemany(
        "INSERT INTO theaters (name, area, amenities) VALUES (?, ?, ?)",
        theaters,
    )

    movie_ids = [r[0] for r in conn.execute("SELECT id FROM movies ORDER BY id").fetchall()]
    theater_ids = [r[0] for r in conn.execute("SELECT id FROM theaters ORDER BY id").fetchall()]

    today = date.today()
    show_dates = [(today + timedelta(days=i)).isoformat() for i in range(3)]
    schedule_templates = [
        ("10:30 AM", "2D", 1.0),
        ("01:45 PM", "Dolby Atmos", 1.15),
        ("05:15 PM", "IMAX", 1.3),
        ("08:40 PM", "4DX", 1.25),
    ]

    prebooked_patterns = [
        ["C4", "C5", "C6", "D5", "D6", "E4", "E5", "E6", "B3", "B4"],
        ["D4", "D5", "E6", "E7", "F3", "F4", "A5", "A6"],
        ["B5", "B6", "C3", "C4", "D7", "D8", "G2", "G3", "G4"],
        ["A1", "A2", "C5", "C6", "D3", "D4", "E5", "E6", "F7", "F8", "H1", "H2"],
    ]

    seed_counter = 0
    for d_idx, show_date in enumerate(show_dates):
        for m_idx, movie_id in enumerate(movie_ids):
            for t_idx in range(2):
                theater_id = theater_ids[(m_idx + t_idx) % len(theater_ids)]
                t_one = schedule_templates[(m_idx + t_idx) % len(schedule_templates)]
                t_two = schedule_templates[(m_idx + t_idx + 2) % len(schedule_templates)]
                for show_time, fmt, mult in (t_one, t_two):
                    cur = conn.execute(
                        """
                        INSERT INTO showtimes (movie_id, theater_id, show_date, show_time, format, price_multiplier)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (movie_id, theater_id, show_date, show_time, fmt, mult),
                    )
                    showtime_id = cur.lastrowid
                    pattern = prebooked_patterns[(seed_counter + d_idx) % len(prebooked_patterns)]
                    seed_counter += 1

                    b_cur = conn.execute(
                        """
                        INSERT INTO bookings (
                            booking_code, showtime_id, customer_name, customer_email,
                            promo_code, subtotal, discount, fee, tax, total, status
                        ) VALUES (?, ?, ?, ?, NULL, 0, 0, 0, 0, 0, 'seed')
                        """,
                        (f"SEED-{showtime_id}", showtime_id, "Reserved", "seed@cinecraft.local"),
                    )
                    b_id = b_cur.lastrowid
                    conn.executemany(
                        "INSERT INTO booked_seats (showtime_id, booking_id, seat_id) VALUES (?, ?, ?)",
                        [(showtime_id, b_id, s) for s in pattern],
                    )

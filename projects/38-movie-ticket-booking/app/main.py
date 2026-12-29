from __future__ import annotations

import json
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from app.db import (
    BASE_DIR,
    PROMO_CODES,
    SEAT_ROWS,
    SEATS_PER_ROW,
    TIER_PRICES,
    build_seat_layout,
    get_conn,
    init_db,
    seat_tier,
)

STATIC_DIR = BASE_DIR / "static"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="CineCraft Movie Ticket Booking API", version="1.0.0", lifespan=lifespan)


def _convenience_fee_per_seat() -> float:
    return float(os.environ.get("CINECRAFT_CONVENIENCE_FEE", "1.75"))


def _tax_rate() -> float:
    return float(os.environ.get("CINECRAFT_TAX_RATE", "0.08"))


def _valid_seat_id(seat_id: str) -> bool:
    if len(seat_id) < 2 or len(seat_id) > 3:
        return False
    row, col_str = seat_id[0], seat_id[1:]
    if row not in SEAT_ROWS or not col_str.isdigit():
        return False
    col = int(col_str)
    return 1 <= col <= SEATS_PER_ROW


class BookingRequest(BaseModel):
    showtime_id: int
    seats: list[str] = Field(..., min_length=1, max_length=8)
    customer_name: str = Field(..., min_length=2, max_length=80)
    customer_email: str = Field(..., min_length=5, max_length=120)
    promo_code: Optional[str] = Field(default=None, max_length=24)

    @field_validator("seats")
    @classmethod
    def validate_seats(cls, seats: list[str]) -> list[str]:
        normalized = [s.strip().upper() for s in seats]
        if len(set(normalized)) != len(normalized):
            raise ValueError("Duplicate seats are not allowed.")
        for s in normalized:
            if not _valid_seat_id(s):
                raise ValueError(f"Invalid seat identifier: {s}")
        return sorted(normalized)

    @field_validator("customer_name")
    @classmethod
    def validate_name(cls, val: str) -> str:
        clean = val.strip()
        if len(clean) < 2:
            raise ValueError("Customer name must be at least 2 characters.")
        return clean

    @field_validator("customer_email")
    @classmethod
    def validate_email(cls, val: str) -> str:
        clean = val.strip().lower()
        if "@" not in clean or "." not in clean.split("@")[-1]:
            raise ValueError("Enter a valid email address.")
        return clean


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "cinecraft"}


@app.get("/api/meta")
def meta() -> dict:
    with get_conn() as conn:
        genres = [r[0] for r in conn.execute("SELECT DISTINCT genre FROM movies ORDER BY genre").fetchall()]
        languages = [r[0] for r in conn.execute("SELECT DISTINCT language FROM movies ORDER BY language").fetchall()]
        formats = [r[0] for r in conn.execute("SELECT DISTINCT format FROM showtimes ORDER BY format").fetchall()]
        dates = [r[0] for r in conn.execute("SELECT DISTINCT show_date FROM showtimes ORDER BY show_date").fetchall()]
    return {
        "genres": genres,
        "languages": languages,
        "formats": formats,
        "dates": dates,
        "promos": [{"code": k, **v} for k, v in PROMO_CODES.items()],
        "fee_per_seat": _convenience_fee_per_seat(),
        "tax_rate": _tax_rate(),
    }


@app.get("/api/movies")
def list_movies(
    q: Optional[str] = Query(default=None),
    genre: Optional[str] = Query(default=None),
    language: Optional[str] = Query(default=None),
    format: Optional[str] = Query(default=None),
    show_date: Optional[str] = Query(default=None, alias="date"),
) -> dict:
    total_seats = len(SEAT_ROWS) * SEATS_PER_ROW
    with get_conn() as conn:
        clauses = ["1=1"]
        params: list = []
        if q and q.strip():
            like = f"%{q.strip().lower()}%"
            clauses.append("(LOWER(title) LIKE ? OR LOWER(synopsis) LIKE ? OR LOWER(genre) LIKE ? OR LOWER(cast_json) LIKE ?)")
            params.extend([like, like, like, like])
        if genre and genre.lower() != "all":
            clauses.append("LOWER(genre) = ?")
            params.append(genre.lower())
        if language and language.lower() != "all":
            clauses.append("LOWER(language) = ?")
            params.append(language.lower())

        movie_rows = conn.execute(
            f"SELECT * FROM movies WHERE {' AND '.join(clauses)} ORDER BY featured DESC, score DESC",
            params,
        ).fetchall()

        results = []
        for m in movie_rows:
            s_clauses = ["s.movie_id = ?"]
            s_params: list = [m["id"]]
            if show_date and show_date.lower() != "all":
                s_clauses.append("s.show_date = ?")
                s_params.append(show_date)
            if format and format.lower() != "all":
                s_clauses.append("LOWER(s.format) = ?")
                s_params.append(format.lower())

            st_rows = conn.execute(
                f"""
                SELECT s.id, s.show_date, s.show_time, s.format, s.price_multiplier,
                       t.id AS theater_id, t.name AS theater_name, t.area, t.amenities,
                       (SELECT COUNT(*) FROM booked_seats bs WHERE bs.showtime_id = s.id) AS booked_count
                FROM showtimes s
                JOIN theaters t ON t.id = s.theater_id
                WHERE {' AND '.join(s_clauses)}
                ORDER BY s.show_date, t.name, s.id
                """,
                s_params,
            ).fetchall()

            if (format and format.lower() != "all") or (show_date and show_date.lower() != "all"):
                if not st_rows:
                    continue

            showtimes = [
                {
                    "id": r["id"],
                    "show_date": r["show_date"],
                    "show_time": r["show_time"],
                    "format": r["format"],
                    "price_multiplier": r["price_multiplier"],
                    "base_price": round(TIER_PRICES["standard"] * r["price_multiplier"], 2),
                    "theater_id": r["theater_id"],
                    "theater_name": r["theater_name"],
                    "area": r["area"],
                    "amenities": r["amenities"],
                    "available_seats": max(0, total_seats - r["booked_count"]),
                    "total_seats": total_seats,
                }
                for r in st_rows
            ]

            results.append(
                {
                    "id": m["id"],
                    "slug": m["slug"],
                    "title": m["title"],
                    "tagline": m["tagline"],
                    "synopsis": m["synopsis"],
                    "genre": m["genre"],
                    "language": m["language"],
                    "rating": m["rating"],
                    "score": m["score"],
                    "duration_min": m["duration_min"],
                    "director": m["director"],
                    "cast": json.loads(m["cast_json"]),
                    "palette": m["palette"],
                    "featured": bool(m["featured"]),
                    "formats": sorted({st["format"] for st in showtimes}),
                    "showtimes": showtimes,
                }
            )

    return {"movies": results, "count": len(results), "default_date": date.today().isoformat()}


@app.get("/api/showtimes/{showtime_id}/seats")
def get_showtime_seats(showtime_id: int) -> dict:
    with get_conn() as conn:
        st = conn.execute(
            """
            SELECT s.*, m.title AS movie_title, m.rating, m.duration_min, m.genre, m.palette,
                   t.name AS theater_name, t.area, t.amenities
            FROM showtimes s
            JOIN movies m ON m.id = s.movie_id
            JOIN theaters t ON t.id = s.theater_id
            WHERE s.id = ?
            """,
            (showtime_id,),
        ).fetchone()
        if not st:
            raise HTTPException(status_code=404, detail="Showtime not found.")

        booked = {
            r["seat_id"]
            for r in conn.execute("SELECT seat_id FROM booked_seats WHERE showtime_id = ?", (showtime_id,)).fetchall()
        }

    mult = float(st["price_multiplier"])
    seats = build_seat_layout(booked)
    for seat in seats:
        seat["price"] = round(seat["price"] * mult, 2)

    return {
        "showtime": {
            "id": st["id"],
            "movie_title": st["movie_title"],
            "rating": st["rating"],
            "duration_min": st["duration_min"],
            "genre": st["genre"],
            "palette": st["palette"],
            "theater_name": st["theater_name"],
            "area": st["area"],
            "amenities": st["amenities"],
            "show_date": st["show_date"],
            "show_time": st["show_time"],
            "format": st["format"],
            "price_multiplier": mult,
        },
        "rows": SEAT_ROWS,
        "cols": SEATS_PER_ROW,
        "tiers": {k: round(v * mult, 2) for k, v in TIER_PRICES.items()},
        "fee_per_seat": _convenience_fee_per_seat(),
        "tax_rate": _tax_rate(),
        "seats": seats,
        "available_count": sum(1 for s in seats if not s["booked"]),
    }


@app.post("/api/bookings", status_code=201)
def create_booking(payload: BookingRequest) -> dict:
    promo_input = (payload.promo_code or "").strip().upper() or None
    promo_info = PROMO_CODES.get(promo_input) if promo_input else None
    if promo_input and not promo_info:
        raise HTTPException(status_code=400, detail=f"Promo code '{promo_input}' is invalid.")

    with get_conn() as conn:
        st = conn.execute(
            """
            SELECT s.*, m.title AS movie_title, m.rating, m.palette,
                   t.name AS theater_name, t.area
            FROM showtimes s
            JOIN movies m ON m.id = s.movie_id
            JOIN theaters t ON t.id = s.theater_id
            WHERE s.id = ?
            """,
            (payload.showtime_id,),
        ).fetchone()
        if not st:
            raise HTTPException(status_code=404, detail="Showtime not found.")

        mult = float(st["price_multiplier"])
        subtotal = round(sum(round(TIER_PRICES[seat_tier(s[0])] * mult, 2) for s in payload.seats), 2)
        discount = round(subtotal * (promo_info["percent"] / 100.0), 2) if promo_info else 0.0
        fee = round(_convenience_fee_per_seat() * len(payload.seats), 2)
        taxable = max(0.0, subtotal - discount)
        tax = round(taxable * _tax_rate(), 2)
        total = round(taxable + fee + tax, 2)

        booking_code = f"CC-{secrets.token_hex(3).upper()}"

        try:
            conn.execute("BEGIN IMMEDIATE")
            placeholders = ",".join("?" for _ in payload.seats)
            conflicts = conn.execute(
                f"SELECT seat_id FROM booked_seats WHERE showtime_id = ? AND seat_id IN ({placeholders})",
                [payload.showtime_id, *payload.seats],
            ).fetchall()
            if conflicts:
                taken = ", ".join(r["seat_id"] for r in conflicts)
                conn.rollback()
                raise HTTPException(
                    status_code=409,
                    detail=f"Seat(s) already booked: {taken}. Please pick different seats.",
                )

            cur = conn.execute(
                """
                INSERT INTO bookings (
                    booking_code, showtime_id, customer_name, customer_email,
                    promo_code, subtotal, discount, fee, tax, total, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed')
                """,
                (
                    booking_code,
                    payload.showtime_id,
                    payload.customer_name,
                    payload.customer_email,
                    promo_input,
                    subtotal,
                    discount,
                    fee,
                    tax,
                    total,
                ),
            )
            booking_id = cur.lastrowid
            conn.executemany(
                "INSERT INTO booked_seats (showtime_id, booking_id, seat_id) VALUES (?, ?, ?)",
                [(payload.showtime_id, booking_id, s) for s in payload.seats],
            )
            conn.commit()
        except sqlite3.IntegrityError:
            conn.rollback()
            raise HTTPException(status_code=409, detail="One or more selected seats were just booked.")

    return {
        "booking_code": booking_code,
        "status": "confirmed",
        "showtime_id": payload.showtime_id,
        "movie_title": st["movie_title"],
        "rating": st["rating"],
        "palette": st["palette"],
        "theater_name": st["theater_name"],
        "area": st["area"],
        "show_date": st["show_date"],
        "show_time": st["show_time"],
        "format": st["format"],
        "seats": payload.seats,
        "customer_name": payload.customer_name,
        "customer_email": payload.customer_email,
        "promo_code": promo_input,
        "pricing": {
            "subtotal": subtotal,
            "discount": discount,
            "fee": fee,
            "tax": tax,
            "total": total,
        },
    }


@app.get("/api/bookings")
def list_bookings(email: Optional[str] = Query(default=None)) -> dict:
    with get_conn() as conn:
        clauses = ["b.status = 'confirmed'"]
        params: list = []
        if email and email.strip():
            clauses.append("LOWER(b.customer_email) = ?")
            params.append(email.strip().lower())

        rows = conn.execute(
            f"""
            SELECT b.*, s.show_date, s.show_time, s.format,
                   m.title AS movie_title, m.rating, m.palette,
                   t.name AS theater_name, t.area
            FROM bookings b
            JOIN showtimes s ON s.id = b.showtime_id
            JOIN movies m ON m.id = s.movie_id
            JOIN theaters t ON t.id = s.theater_id
            WHERE {' AND '.join(clauses)}
            ORDER BY b.id DESC
            LIMIT 50
            """,
            params,
        ).fetchall()

        bookings = []
        for r in rows:
            seat_rows = conn.execute(
                "SELECT seat_id FROM booked_seats WHERE booking_id = ? ORDER BY seat_id",
                (r["id"],),
            ).fetchall()
            bookings.append(
                {
                    "booking_code": r["booking_code"],
                    "status": r["status"],
                    "movie_title": r["movie_title"],
                    "rating": r["rating"],
                    "palette": r["palette"],
                    "theater_name": r["theater_name"],
                    "area": r["area"],
                    "show_date": r["show_date"],
                    "show_time": r["show_time"],
                    "format": r["format"],
                    "seats": [sr["seat_id"] for sr in seat_rows],
                    "customer_name": r["customer_name"],
                    "customer_email": r["customer_email"],
                    "promo_code": r["promo_code"],
                    "pricing": {
                        "subtotal": r["subtotal"],
                        "discount": r["discount"],
                        "fee": r["fee"],
                        "tax": r["tax"],
                        "total": r["total"],
                    },
                    "created_at": r["created_at"],
                }
            )
    return {"bookings": bookings, "count": len(bookings)}


@app.delete("/api/bookings/{booking_code}")
def cancel_booking(booking_code: str) -> dict:
    code = booking_code.strip().upper()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id, status FROM bookings WHERE booking_code = ? AND status != 'seed'",
            (code,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Booking not found.")
        if row["status"] == "cancelled":
            return {"booking_code": code, "status": "cancelled", "message": "Booking already cancelled."}

        conn.execute("DELETE FROM booked_seats WHERE booking_id = ?", (row["id"],))
        conn.execute("UPDATE bookings SET status = 'cancelled' WHERE id = ?", (row["id"],))
        conn.commit()
    return {"booking_code": code, "status": "cancelled", "message": "Booking cancelled and seats released."}


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def serve_index():
    return FileResponse(str(STATIC_DIR / "index.html"))

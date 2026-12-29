from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.db import init_db
from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_cinecraft.db"
    monkeypatch.setenv("CINECRAFT_DB_PATH", str(db_file))
    init_db()
    with TestClient(app) as tc:
        yield tc


def test_health_and_meta(client: TestClient):
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    m = client.get("/api/meta")
    assert m.status_code == 200
    data = m.json()
    assert len(data["genres"]) >= 4
    assert len(data["dates"]) == 3


def test_movie_search_and_filtering(client: TestClient):
    all_movies = client.get("/api/movies").json()["movies"]
    assert len(all_movies) == 6

    sci_fi = client.get("/api/movies", params={"genre": "Sci-Fi"}).json()["movies"]
    assert len(sci_fi) == 1
    assert sci_fi[0]["title"] == "Orbital Drift"

    searched = client.get("/api/movies", params={"q": "baristas"}).json()["movies"]
    assert len(searched) == 1
    assert searched[0]["title"] == "Midnight Espresso"


def test_booking_lifecycle_and_conflict_protection(client: TestClient):
    movie = client.get("/api/movies").json()["movies"][0]
    showtime_id = movie["showtimes"][0]["id"]

    seats_data = client.get(f"/api/showtimes/{showtime_id}/seats").json()
    available = [s["id"] for s in seats_data["seats"] if not s["booked"]][:2]
    assert len(available) == 2

    # Create booking with valid promo code
    resp = client.post(
        "/api/bookings",
        json={
            "showtime_id": showtime_id,
            "seats": available,
            "customer_name": "Jordan Lee",
            "customer_email": "jordan@example.com",
            "promo_code": "CINE20",
        },
    )
    assert resp.status_code == 201
    booking = resp.json()
    assert booking["status"] == "confirmed"
    assert booking["pricing"]["discount"] > 0
    assert booking["seats"] == sorted(available)
    code = booking["booking_code"]

    # Double-booking same seats must return 409 Conflict
    dup = client.post(
        "/api/bookings",
        json={
            "showtime_id": showtime_id,
            "seats": available,
            "customer_name": "Alex Kim",
            "customer_email": "alex@example.com",
        },
    )
    assert dup.status_code == 409

    # Booking appears in list endpoint
    listed = client.get("/api/bookings", params={"email": "jordan@example.com"}).json()
    assert listed["count"] == 1
    assert listed["bookings"][0]["booking_code"] == code

    # Cancel booking and verify seats are released
    cancelled = client.delete(f"/api/bookings/{code}")
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    seats_after = client.get(f"/api/showtimes/{showtime_id}/seats").json()
    seat_map = {s["id"]: s for s in seats_after["seats"]}
    for s_id in available:
        assert seat_map[s_id]["booked"] is False


def test_invalid_promo_and_validation(client: TestClient):
    movie = client.get("/api/movies").json()["movies"][0]
    showtime_id = movie["showtimes"][0]["id"]

    bad_promo = client.post(
        "/api/bookings",
        json={
            "showtime_id": showtime_id,
            "seats": ["H9"],
            "customer_name": "Taylor",
            "customer_email": "taylor@example.com",
            "promo_code": "NOPE99",
        },
    )
    assert bad_promo.status_code == 400

    bad_seat = client.post(
        "/api/bookings",
        json={
            "showtime_id": showtime_id,
            "seats": ["Z99"],
            "customer_name": "Taylor",
            "customer_email": "taylor@example.com",
        },
    )
    assert bad_seat.status_code == 422

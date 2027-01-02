from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_bitedash.db"
    os.environ["BITEDASH_DB_PATH"] = str(db_file)
    with TestClient(app) as test_client:
        yield test_client
    os.environ.pop("BITEDASH_DB_PATH", None)


def test_health_and_restaurant_filters(client: TestClient) -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    all_res = client.get("/api/restaurants")
    assert all_res.status_code == 200
    data = all_res.json()
    assert data["count"] == 6

    indian = client.get("/api/restaurants", params={"cuisine": "Indian"})
    assert indian.status_code == 200
    assert indian.json()["count"] == 1
    assert indian.json()["restaurants"][0]["slug"] == "bombay-spice-craft"

    dish_search = client.get("/api/restaurants", params={"q": "ramen"})
    assert dish_search.status_code == 200
    assert dish_search.json()["count"] == 1
    assert dish_search.json()["restaurants"][0]["slug"] == "kyoto-nori-house"


def test_restaurant_detail_and_404(client: TestClient) -> None:
    res = client.get("/api/restaurants/ember-oak-kitchen")
    assert res.status_code == 200
    body = res.json()
    assert len(body["menu"]) >= 3

    missing = client.get("/api/restaurants/does-not-exist")
    assert missing.status_code == 404


def test_order_creation_promo_and_tracking(client: TestClient) -> None:
    rest = client.get("/api/restaurants/ember-oak-kitchen").json()
    first_item = rest["menu"][0]

    order_res = client.post(
        "/api/orders",
        json={
            "restaurant_id": rest["id"],
            "customer_name": "Naveen Kumar",
            "delivery_address": "420 Market Street, Suite 4B",
            "phone": "555-019-2027",
            "delivery_notes": "Leave at reception desk",
            "promo_code": "WELCOME20",
            "tip": 4.0,
            "items": [
                {
                    "menu_item_id": first_item["id"],
                    "quantity": 2,
                    "options": ["Medium"],
                }
            ],
        },
    )
    assert order_res.status_code == 201
    order = order_res.json()
    assert order["order_code"].startswith("BD-")
    assert order["subtotal"] == round(first_item["price"] * 2, 2)
    assert order["discount"] > 0
    assert order["status"] == "Confirmed"
    assert order["status_step"] == 0

    code = order["order_code"]
    fetched = client.get(f"/api/orders/{code}")
    assert fetched.status_code == 200
    assert fetched.json()["total"] == order["total"]

    for expected_stage in ["Preparing", "Picked Up", "On the Way", "Delivered"]:
        step = client.post(f"/api/orders/{code}/advance")
        assert step.status_code == 200
        assert step.json()["status"] == expected_stage


def test_invalid_promo_and_empty_cart_rejected(client: TestClient) -> None:
    rest = client.get("/api/restaurants/kyoto-nori-house").json()
    item = rest["menu"][0]

    bad_promo = client.post(
        "/api/orders",
        json={
            "restaurant_id": rest["id"],
            "customer_name": "Naveen",
            "delivery_address": "100 Main St",
            "phone": "555-019-2027",
            "promo_code": "FAKE99",
            "items": [{"menu_item_id": item["id"], "quantity": 1}],
        },
    )
    assert bad_promo.status_code == 422

    empty_cart = client.post(
        "/api/orders",
        json={
            "restaurant_id": rest["id"],
            "customer_name": "Naveen",
            "delivery_address": "100 Main St",
            "phone": "555-019-2027",
            "items": [],
        },
    )
    assert empty_cart.status_code == 422


def test_static_entry_points_served(client: TestClient) -> None:
    index = client.get("/")
    assert index.status_code == 200
    assert "BiteDash" in index.text

    css = client.get("/static/styles.css")
    assert css.status_code == 200

    app_js = client.get("/static/js/app.js")
    assert app_js.status_code == 200


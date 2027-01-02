from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app import db

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    yield


app = FastAPI(
    title="BiteDash — Food Delivery API",
    version="1.0.0",
    lifespan=lifespan,
)


class OrderItemInput(BaseModel):
    menu_item_id: int
    quantity: int = Field(ge=1, le=25)
    options: list[str] = Field(default_factory=list)


class CreateOrderInput(BaseModel):
    restaurant_id: int
    customer_name: str = Field(min_length=2, max_length=80)
    delivery_address: str = Field(min_length=5, max_length=200)
    phone: str = Field(min_length=7, max_length=24)
    delivery_notes: str = Field(default="", max_length=200)
    promo_code: str = Field(default="", max_length=24)
    tip: float = Field(default=0.0, ge=0.0, le=200.0)
    items: list[OrderItemInput] = Field(min_length=1)


@app.get("/api/health")
def health() -> dict[str, str]:
    db.init_db()
    return {"status": "ok", "service": "bitedash"}


@app.get("/api/restaurants")
def list_restaurants(
    q: str = Query(default=""),
    cuisine: str = Query(default=""),
    dietary: str = Query(default=""),
    sort: str = Query(default="recommended"),
) -> dict[str, Any]:
    db.init_db()
    restaurants = db.list_restaurants(q=q, cuisine=cuisine, dietary=dietary, sort=sort)
    return {"restaurants": restaurants, "count": len(restaurants)}


@app.get("/api/restaurants/{restaurant_id}")
def get_restaurant(restaurant_id: str) -> dict[str, Any]:
    db.init_db()
    restaurant = db.get_restaurant_with_menu(restaurant_id)
    if not restaurant:
        raise HTTPException(status_code=404, detail="Restaurant not found.")
    return restaurant


@app.post("/api/orders", status_code=201)
def place_order(payload: CreateOrderInput) -> dict[str, Any]:
    db.init_db()
    try:
        order = db.create_order(
            restaurant_id=payload.restaurant_id,
            customer_name=payload.customer_name,
            delivery_address=payload.delivery_address,
            phone=payload.phone,
            items=[item.model_dump() for item in payload.items],
            promo_code=payload.promo_code,
            tip=payload.tip,
            delivery_notes=payload.delivery_notes,
        )
        return order
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/orders")
def list_orders(limit: int = Query(default=20, ge=1, le=50)) -> dict[str, Any]:
    db.init_db()
    orders = db.list_orders(limit=limit)
    return {"orders": orders, "count": len(orders)}


@app.get("/api/orders/{order_code}")
def get_order(order_code: str) -> dict[str, Any]:
    db.init_db()
    order = db.get_order(order_code)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")
    return order


@app.post("/api/orders/{order_code}/advance")
def advance_order(order_code: str) -> dict[str, Any]:
    db.init_db()
    order = db.advance_order_status(order_code)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")
    return order


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def serve_index() -> FileResponse:
    return FileResponse(str(BASE_DIR / "index.html"))

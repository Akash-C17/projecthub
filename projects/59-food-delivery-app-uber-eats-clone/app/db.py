from __future__ import annotations

import json
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "bitedash.db"

ORDER_STAGES: list[tuple[str, int]] = [
    ("Confirmed", 28),
    ("Preparing", 22),
    ("Picked Up", 14),
    ("On the Way", 7),
    ("Delivered", 0),
]

PROMO_CODES: dict[str, dict[str, Any]] = {
    "WELCOME20": {"type": "percent", "value": 20.0, "max_discount": 15.0, "min_subtotal": 15.0},
    "FREEDEL": {"type": "free_delivery", "value": 1.0, "min_subtotal": 12.0},
    "SAVE10": {"type": "flat", "value": 10.0, "min_subtotal": 30.0},
}

SEED_RESTAURANTS: list[dict[str, Any]] = [
    {
        "slug": "ember-oak-kitchen",
        "name": "Ember & Oak Kitchen",
        "cuisine": "American",
        "rating": 4.9,
        "review_count": 640,
        "eta_min": 18,
        "eta_max": 28,
        "delivery_fee": 2.49,
        "min_order": 12.0,
        "promo_badge": "20% off $25+",
        "is_featured": 1,
        "dietary_tags": ["Gluten-Free Options", "High Protein"],
        "hero_gradient": "linear-gradient(135deg, #7c2d12 0%, #ea580c 100%)",
        "accent_emoji": "🔥",
        "menu": [
            {
                "category": "Signature Plates",
                "name": "Smoked Brisket Brioche Burger",
                "description": "12-hour hickory brisket, aged cheddar, charred jalapeño aioli, pickled shallots.",
                "price": 16.50,
                "dietary_tags": ["High Protein"],
                "popular": 1,
                "calories": 780,
                "modifiers": [
                    {"group": "Prep", "options": ["Medium", "Medium-Well", "Well Done"], "extra": 0},
                    {"group": "Add-ons", "options": ["Double Cheddar (+$1.75)", "Crispy Bacon (+$2.25)", "Truffle Fries (+$3.50)"], "extra": 1.75},
                ],
            },
            {
                "category": "Signature Plates",
                "name": "Charred Lemon Herb Salmon Bowl",
                "description": "Wild-caught salmon over forbidden rice, avocado, edamame, sesame citrus glaze.",
                "price": 19.25,
                "dietary_tags": ["Gluten-Free", "High Protein"],
                "popular": 1,
                "calories": 610,
                "modifiers": [
                    {"group": "Base", "options": ["Forbidden Rice", "Quinoa & Greens", "Cauliflower Rice"], "extra": 0}
                ],
            },
            {
                "category": "Sides & Starters",
                "name": "Rosemary Parmesan Truffle Fries",
                "description": "Hand-cut russet fries tossed in white truffle oil, grana padano, roasted garlic dip.",
                "price": 7.50,
                "dietary_tags": ["Vegetarian", "Gluten-Free"],
                "popular": 0,
                "calories": 420,
                "modifiers": [],
            },
            {
                "category": "Drinks",
                "name": "Blood Orange Craft Soda",
                "description": "Small-batch sparkling citrus infusion with rosemary sprig.",
                "price": 4.25,
                "dietary_tags": ["Vegan", "Gluten-Free"],
                "popular": 0,
                "calories": 110,
                "modifiers": [],
            },
        ],
    },
    {
        "slug": "kyoto-nori-house",
        "name": "Kyoto Nori House",
        "cuisine": "Japanese",
        "rating": 4.8,
        "review_count": 512,
        "eta_min": 22,
        "eta_max": 34,
        "delivery_fee": 1.99,
        "min_order": 15.0,
        "promo_badge": "Free Miso Soup",
        "is_featured": 1,
        "dietary_tags": ["Vegetarian", "Gluten-Free Options"],
        "hero_gradient": "linear-gradient(135deg, #0f172a 0%, #0d9488 100%)",
        "accent_emoji": "🍣",
        "menu": [
            {
                "category": "Ramen & Bowls",
                "name": "Black Garlic Tonkotsu Ramen",
                "description": "24-hour pork bone broth, chashu belly, soft ajitama egg, bamboo shoots, scallions.",
                "price": 17.75,
                "dietary_tags": ["High Protein"],
                "popular": 1,
                "calories": 720,
                "modifiers": [
                    {"group": "Spice Level", "options": ["Mild", "Medium Chili", "Volcano"], "extra": 0},
                    {"group": "Extras", "options": ["Extra Chashu (+$3.00)", "Ajitama Egg (+$1.75)"], "extra": 1.75},
                ],
            },
            {
                "category": "Sushi Rolls",
                "name": "Dragon Crunch Maki (8 pcs)",
                "description": "Tempura shrimp, cucumber, avocado crown, unagi glaze, toasted sesame.",
                "price": 15.50,
                "dietary_tags": [],
                "popular": 1,
                "calories": 490,
                "modifiers": [],
            },
            {
                "category": "Sushi Rolls",
                "name": "Avocado Shiitake Roll (8 pcs)",
                "description": "Roasted glazed shiitake, Hass avocado, crisp cucumber, yuzu soy.",
                "price": 11.95,
                "dietary_tags": ["Vegan", "Vegetarian"],
                "popular": 0,
                "calories": 340,
                "modifiers": [],
            },
            {
                "category": "Sides & Starters",
                "name": "Crispy Yuzu Edamame",
                "description": "Blistered sea-salt edamame finished with yuzu kosho butter.",
                "price": 6.50,
                "dietary_tags": ["Vegan", "Gluten-Free"],
                "popular": 0,
                "calories": 210,
                "modifiers": [],
            },
        ],
    },
    {
        "slug": "trattoria-vesuvio",
        "name": "Trattoria Vesuvio",
        "cuisine": "Italian",
        "rating": 4.7,
        "review_count": 438,
        "eta_min": 25,
        "eta_max": 35,
        "delivery_fee": 2.99,
        "min_order": 14.0,
        "promo_badge": "Buy 1 Get 1 Pasta",
        "is_featured": 1,
        "dietary_tags": ["Vegetarian"],
        "hero_gradient": "linear-gradient(135deg, #450a0a 0%, #dc2626 100%)",
        "accent_emoji": "🍕",
        "menu": [
            {
                "category": "Wood-Fired Pizza",
                "name": "Burrata & Hot Honey Margherita",
                "description": "San Marzano DOP tomato, creamy Pugliese burrata, basil, Calabrian chili honey.",
                "price": 18.00,
                "dietary_tags": ["Vegetarian"],
                "popular": 1,
                "calories": 830,
                "modifiers": [
                    {"group": "Crust", "options": ["Neapolitan Sourdough", "Thin & Crispy", "Gluten-Free (+$2.50)"], "extra": 0}
                ],
            },
            {
                "category": "Handmade Pasta",
                "name": "Truffle Wild Mushroom Tagliatelle",
                "description": "Fresh egg ribbon pasta, roasted cremini & porcini, parmigiano cream, thyme.",
                "price": 19.50,
                "dietary_tags": ["Vegetarian"],
                "popular": 1,
                "calories": 690,
                "modifiers": [],
            },
            {
                "category": "Desserts",
                "name": "Espresso Mascarpone Tiramisu",
                "description": "Savoiardi soaked in single-origin espresso with whipped mascarpone and cocoa.",
                "price": 8.25,
                "dietary_tags": ["Vegetarian"],
                "popular": 0,
                "calories": 380,
                "modifiers": [],
            },
        ],
    },
    {
        "slug": "bombay-spice-craft",
        "name": "Bombay Spice Craft",
        "cuisine": "Indian",
        "rating": 4.9,
        "review_count": 785,
        "eta_min": 20,
        "eta_max": 30,
        "delivery_fee": 1.49,
        "min_order": 10.0,
        "promo_badge": "Top Rated",
        "is_featured": 1,
        "dietary_tags": ["Vegetarian", "Vegan", "Gluten-Free"],
        "hero_gradient": "linear-gradient(135deg, #713f12 0%, #f59e0b 100%)",
        "accent_emoji": "🍛",
        "menu": [
            {
                "category": "Curries & Tandoor",
                "name": "Old Delhi Butter Chicken",
                "description": "Tandoor-charred chicken simmered in velvety tomato-fenugreek makhani gravy with basmati.",
                "price": 17.50,
                "dietary_tags": ["Gluten-Free", "High Protein"],
                "popular": 1,
                "calories": 710,
                "modifiers": [
                    {"group": "Spice Level", "options": ["Mild", "Medium", "Desi Hot"], "extra": 0}
                ],
            },
            {
                "category": "Curries & Tandoor",
                "name": "Smoked Baingan & Chickpea Masala",
                "description": "Fire-roasted eggplant and heirloom chickpeas in toasted cumin-ginger sauce.",
                "price": 14.95,
                "dietary_tags": ["Vegan", "Vegetarian", "Gluten-Free"],
                "popular": 1,
                "calories": 520,
                "modifiers": [
                    {"group": "Spice Level", "options": ["Mild", "Medium", "Desi Hot"], "extra": 0}
                ],
            },
            {
                "category": "Breads & Sides",
                "name": "Garlic Cilantro Tandoori Naan",
                "description": "Blistered clay-oven flatbread brushed with roasted garlic ghee.",
                "price": 4.50,
                "dietary_tags": ["Vegetarian"],
                "popular": 1,
                "calories": 290,
                "modifiers": [],
            },
            {
                "category": "Drinks",
                "name": "Alphonso Mango Lassi",
                "description": "Chilled yogurt smoothie blended with Alphonso mango and cardamom.",
                "price": 5.50,
                "dietary_tags": ["Vegetarian", "Gluten-Free"],
                "popular": 0,
                "calories": 240,
                "modifiers": [],
            },
        ],
    },
    {
        "slug": "verde-harvest-bowls",
        "name": "Verde Harvest Bowls",
        "cuisine": "Healthy",
        "rating": 4.8,
        "review_count": 320,
        "eta_min": 14,
        "eta_max": 22,
        "delivery_fee": 0.99,
        "min_order": 10.0,
        "promo_badge": "Fastest Delivery",
        "is_featured": 0,
        "dietary_tags": ["Vegan", "Vegetarian", "Gluten-Free"],
        "hero_gradient": "linear-gradient(135deg, #064e3b 0%, #10b981 100%)",
        "accent_emoji": "🥗",
        "menu": [
            {
                "category": "Power Bowls",
                "name": "Mediterranean Falafel Crunch Bowl",
                "description": "Baked herb falafel, tahini drizzle, hummus, pickled cabbage, cucumber, farro.",
                "price": 14.25,
                "dietary_tags": ["Vegan", "Vegetarian"],
                "popular": 1,
                "calories": 540,
                "modifiers": [],
            },
            {
                "category": "Power Bowls",
                "name": "Chipotle Avocado Protein Bowl",
                "description": "Grilled lime chicken or tofu, black beans, charred corn, guacamole, cilantro rice.",
                "price": 15.75,
                "dietary_tags": ["Gluten-Free", "High Protein"],
                "popular": 1,
                "calories": 610,
                "modifiers": [
                    {"group": "Protein", "options": ["Grilled Chicken", "Crispy Organic Tofu (Vegan)"], "extra": 0}
                ],
            },
            {
                "category": "Drinks",
                "name": "Matcha Oat Cloud Latte",
                "description": "Ceremonial Uji matcha whisked over chilled oat milk.",
                "price": 5.75,
                "dietary_tags": ["Vegan", "Gluten-Free"],
                "popular": 0,
                "calories": 150,
                "modifiers": [],
            },
        ],
    },
    {
        "slug": "oaxaca-street-taqueria",
        "name": "Oaxaca Street Taqueria",
        "cuisine": "Mexican",
        "rating": 4.7,
        "review_count": 495,
        "eta_min": 19,
        "eta_max": 29,
        "delivery_fee": 1.99,
        "min_order": 10.0,
        "promo_badge": "Free Guac on $20+",
        "is_featured": 0,
        "dietary_tags": ["Gluten-Free", "Vegan Options"],
        "hero_gradient": "linear-gradient(135deg, #4c1d95 0%, #ec4899 100%)",
        "accent_emoji": "🌮",
        "menu": [
            {
                "category": "Tacos & Quesadillas",
                "name": "Crispy Birria Tacos (3 pcs)",
                "description": "Slow-braised beef birria folded in griddled corn tortillas with rich consommé dip.",
                "price": 15.95,
                "dietary_tags": ["Gluten-Free", "High Protein"],
                "popular": 1,
                "calories": 670,
                "modifiers": [],
            },
            {
                "category": "Tacos & Quesadillas",
                "name": "Charred Cauliflower Al Pastor Tacos",
                "description": "Achiote-marinated cauliflower, grilled pineapple salsa, cilantro, lime crema.",
                "price": 13.50,
                "dietary_tags": ["Vegetarian", "Gluten-Free"],
                "popular": 1,
                "calories": 440,
                "modifiers": [],
            },
            {
                "category": "Sides & Starters",
                "name": "Tableside Guacamole & Totopos",
                "description": "Smashed Hass avocado, serrano, charred tomato, warm sea-salt corn chips.",
                "price": 7.95,
                "dietary_tags": ["Vegan", "Gluten-Free"],
                "popular": 0,
                "calories": 390,
                "modifiers": [],
            },
        ],
    },
]


def get_db_path() -> Path:
    env_path = os.environ.get("BITEDASH_DB_PATH")
    if env_path:
        return Path(env_path)
    return DEFAULT_DB_PATH


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS restaurants (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                cuisine TEXT NOT NULL,
                rating REAL NOT NULL,
                review_count INTEGER NOT NULL,
                eta_min INTEGER NOT NULL,
                eta_max INTEGER NOT NULL,
                delivery_fee REAL NOT NULL,
                min_order REAL NOT NULL,
                promo_badge TEXT DEFAULT '',
                is_featured INTEGER DEFAULT 0,
                dietary_tags TEXT NOT NULL DEFAULT '[]',
                hero_gradient TEXT NOT NULL,
                accent_emoji TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS menu_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
                category TEXT NOT NULL,
                name TEXT NOT NULL,
                description TEXT NOT NULL,
                price REAL NOT NULL,
                dietary_tags TEXT NOT NULL DEFAULT '[]',
                popular INTEGER DEFAULT 0,
                calories INTEGER DEFAULT 0,
                modifiers TEXT NOT NULL DEFAULT '[]'
            );

            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_code TEXT UNIQUE NOT NULL,
                restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),
                restaurant_name TEXT NOT NULL,
                customer_name TEXT NOT NULL,
                delivery_address TEXT NOT NULL,
                phone TEXT NOT NULL,
                delivery_notes TEXT DEFAULT '',
                items_json TEXT NOT NULL,
                promo_code TEXT DEFAULT '',
                subtotal REAL NOT NULL,
                discount REAL NOT NULL,
                delivery_fee REAL NOT NULL,
                tip REAL NOT NULL,
                tax REAL NOT NULL,
                total REAL NOT NULL,
                status TEXT NOT NULL,
                status_step INTEGER NOT NULL DEFAULT 0,
                eta_minutes INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )

        count = conn.execute("SELECT COUNT(*) FROM restaurants").fetchone()[0]
        if count == 0:
            for r in SEED_RESTAURANTS:
                cur = conn.execute(
                    """
                    INSERT INTO restaurants (
                        slug, name, cuisine, rating, review_count, eta_min, eta_max,
                        delivery_fee, min_order, promo_badge, is_featured,
                        dietary_tags, hero_gradient, accent_emoji
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        r["slug"],
                        r["name"],
                        r["cuisine"],
                        r["rating"],
                        r["review_count"],
                        r["eta_min"],
                        r["eta_max"],
                        r["delivery_fee"],
                        r["min_order"],
                        r["promo_badge"],
                        r["is_featured"],
                        json.dumps(r["dietary_tags"]),
                        r["hero_gradient"],
                        r["accent_emoji"],
                    ),
                )
                rid = cur.lastrowid
                for item in r["menu"]:
                    conn.execute(
                        """
                        INSERT INTO menu_items (
                            restaurant_id, category, name, description, price,
                            dietary_tags, popular, calories, modifiers
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            rid,
                            item["category"],
                            item["name"],
                            item["description"],
                            item["price"],
                            json.dumps(item["dietary_tags"]),
                            item["popular"],
                            item["calories"],
                            json.dumps(item["modifiers"]),
                        ),
                    )


def _row_to_restaurant(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "slug": row["slug"],
        "name": row["name"],
        "cuisine": row["cuisine"],
        "rating": row["rating"],
        "review_count": row["review_count"],
        "eta_min": row["eta_min"],
        "eta_max": row["eta_max"],
        "delivery_fee": row["delivery_fee"],
        "min_order": row["min_order"],
        "promo_badge": row["promo_badge"],
        "is_featured": bool(row["is_featured"]),
        "dietary_tags": json.loads(row["dietary_tags"]),
        "hero_gradient": row["hero_gradient"],
        "accent_emoji": row["accent_emoji"],
    }


def _row_to_menu_item(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "restaurant_id": row["restaurant_id"],
        "category": row["category"],
        "name": row["name"],
        "description": row["description"],
        "price": row["price"],
        "dietary_tags": json.loads(row["dietary_tags"]),
        "popular": bool(row["popular"]),
        "calories": row["calories"],
        "modifiers": json.loads(row["modifiers"]),
    }


def _row_to_order(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "order_code": row["order_code"],
        "restaurant_id": row["restaurant_id"],
        "restaurant_name": row["restaurant_name"],
        "customer_name": row["customer_name"],
        "delivery_address": row["delivery_address"],
        "phone": row["phone"],
        "delivery_notes": row["delivery_notes"],
        "items": json.loads(row["items_json"]),
        "promo_code": row["promo_code"],
        "subtotal": row["subtotal"],
        "discount": row["discount"],
        "delivery_fee": row["delivery_fee"],
        "tip": row["tip"],
        "tax": row["tax"],
        "total": row["total"],
        "status": row["status"],
        "status_step": row["status_step"],
        "eta_minutes": row["eta_minutes"],
        "created_at": row["created_at"],
    }


def list_restaurants(
    q: str = "",
    cuisine: str = "",
    dietary: str = "",
    sort: str = "recommended",
) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM restaurants").fetchall()
        menu_rows = conn.execute("SELECT restaurant_id, name, category FROM menu_items").fetchall()

    dish_index: dict[int, list[str]] = {}
    for mr in menu_rows:
        dish_index.setdefault(mr["restaurant_id"], []).append(f"{mr['name']} {mr['category']}".lower())

    results = [_row_to_restaurant(r) for r in rows]
    query = q.strip().lower()
    if query:
        results = [
            r
            for r in results
            if query in r["name"].lower()
            or query in r["cuisine"].lower()
            or any(query in d for d in dish_index.get(r["id"], []))
        ]

    if cuisine and cuisine.lower() != "all":
        c_low = cuisine.lower()
        results = [r for r in results if r["cuisine"].lower() == c_low]

    if dietary and dietary.lower() != "all":
        d_low = dietary.lower()
        results = [
            r for r in results if any(d_low in tag.lower() for tag in r["dietary_tags"])
        ]

    if sort == "rating":
        results.sort(key=lambda r: (-r["rating"], -r["review_count"]))
    elif sort == "fastest":
        results.sort(key=lambda r: (r["eta_min"], r["delivery_fee"]))
    elif sort == "fee":
        results.sort(key=lambda r: (r["delivery_fee"], r["eta_min"]))
    else:
        results.sort(key=lambda r: (-int(r["is_featured"]), -r["rating"]))

    return results


def get_restaurant_with_menu(identifier: str | int) -> dict[str, Any] | None:
    with get_conn() as conn:
        if isinstance(identifier, int) or str(identifier).isdigit():
            row = conn.execute("SELECT * FROM restaurants WHERE id = ?", (int(identifier),)).fetchone()
        else:
            row = conn.execute("SELECT * FROM restaurants WHERE slug = ?", (str(identifier),)).fetchone()
        if not row:
            return None
        restaurant = _row_to_restaurant(row)
        menu_rows = conn.execute(
            "SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY id ASC",
            (restaurant["id"],),
        ).fetchall()
        restaurant["menu"] = [_row_to_menu_item(m) for m in menu_rows]
        return restaurant


def calculate_pricing(
    subtotal: float,
    base_delivery_fee: float,
    promo_code: str,
    tip: float,
) -> tuple[float, float, float, float, str]:
    clean_code = promo_code.strip().upper()
    discount = 0.0
    delivery_fee = round(base_delivery_fee, 2)

    if clean_code:
        promo = PROMO_CODES.get(clean_code)
        if not promo:
            raise ValueError(f"Unknown promo code '{clean_code}'. Try WELCOME20, FREEDEL, or SAVE10.")
        if subtotal < promo["min_subtotal"]:
            raise ValueError(f"Promo '{clean_code}' requires a minimum subtotal of ${promo['min_subtotal']:.2f}.")
        if promo["type"] == "percent":
            discount = min(round(subtotal * (promo["value"] / 100.0), 2), promo["max_discount"])
        elif promo["type"] == "flat":
            discount = min(round(promo["value"], 2), subtotal)
        elif promo["type"] == "free_delivery":
            delivery_fee = 0.0

    taxable = max(0.0, subtotal - discount)
    tax = round(taxable * 0.0825, 2)
    total = round(taxable + delivery_fee + tax + max(0.0, tip), 2)
    return discount, delivery_fee, tax, total, clean_code


def create_order(
    restaurant_id: int,
    customer_name: str,
    delivery_address: str,
    phone: str,
    items: list[dict[str, Any]],
    promo_code: str = "",
    tip: float = 0.0,
    delivery_notes: str = "",
) -> dict[str, Any]:
    if not items:
        raise ValueError("Cart cannot be empty.")

    with get_conn() as conn:
        rest_row = conn.execute("SELECT * FROM restaurants WHERE id = ?", (restaurant_id,)).fetchone()
        if not rest_row:
            raise LookupError("Restaurant not found.")

        menu_rows = conn.execute(
            "SELECT * FROM menu_items WHERE restaurant_id = ?",
            (restaurant_id,),
        ).fetchall()
        menu_by_id = {m["id"]: _row_to_menu_item(m) for m in menu_rows}

        resolved_items: list[dict[str, Any]] = []
        subtotal = 0.0
        for entry in items:
            item_id = int(entry["menu_item_id"])
            qty = int(entry["quantity"])
            if qty < 1 or qty > 25:
                raise ValueError("Item quantity must be between 1 and 25.")
            menu_item = menu_by_id.get(item_id)
            if not menu_item:
                raise ValueError(f"Menu item {item_id} does not belong to {rest_row['name']}.")

            selected_options = [str(o) for o in entry.get("options", [])]
            addon_cost = 0.0
            for opt in selected_options:
                if "(+$" in opt:
                    try:
                        price_part = opt.split("(+$", 1)[1].split(")", 1)[0]
                        addon_cost += float(price_part)
                    except (IndexError, ValueError):
                        pass

            unit_price = round(menu_item["price"] + addon_cost, 2)
            line_total = round(unit_price * qty, 2)
            subtotal = round(subtotal + line_total, 2)
            resolved_items.append(
                {
                    "menu_item_id": item_id,
                    "name": menu_item["name"],
                    "quantity": qty,
                    "unit_price": unit_price,
                    "line_total": line_total,
                    "options": selected_options,
                }
            )

        discount, delivery_fee, tax, total, clean_code = calculate_pricing(
            subtotal=subtotal,
            base_delivery_fee=float(rest_row["delivery_fee"]),
            promo_code=promo_code,
            tip=tip,
        )

        order_code = f"BD-{secrets.token_hex(3).upper()}"
        created_at = datetime.now(timezone.utc).isoformat()
        stage_name, eta_minutes = ORDER_STAGES[0]

        conn.execute(
            """
            INSERT INTO orders (
                order_code, restaurant_id, restaurant_name, customer_name,
                delivery_address, phone, delivery_notes, items_json, promo_code,
                subtotal, discount, delivery_fee, tip, tax, total,
                status, status_step, eta_minutes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                order_code,
                restaurant_id,
                rest_row["name"],
                customer_name.strip(),
                delivery_address.strip(),
                phone.strip(),
                delivery_notes.strip(),
                json.dumps(resolved_items),
                clean_code,
                subtotal,
                discount,
                delivery_fee,
                round(max(0.0, tip), 2),
                tax,
                total,
                stage_name,
                0,
                eta_minutes,
                created_at,
            ),
        )
        row = conn.execute("SELECT * FROM orders WHERE order_code = ?", (order_code,)).fetchone()
        return _row_to_order(row)


def list_orders(limit: int = 20) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM orders ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [_row_to_order(r) for r in rows]


def get_order(order_code: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM orders WHERE order_code = ?",
            (order_code.strip().upper(),),
        ).fetchone()
        return _row_to_order(row) if row else None


def advance_order_status(order_code: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM orders WHERE order_code = ?",
            (order_code.strip().upper(),),
        ).fetchone()
        if not row:
            return None
        current_step = int(row["status_step"])
        next_step = min(current_step + 1, len(ORDER_STAGES) - 1)
        stage_name, eta_minutes = ORDER_STAGES[next_step]
        conn.execute(
            "UPDATE orders SET status = ?, status_step = ?, eta_minutes = ? WHERE id = ?",
            (stage_name, next_step, eta_minutes, row["id"]),
        )
        updated = conn.execute("SELECT * FROM orders WHERE id = ?", (row["id"],)).fetchone()
        return _row_to_order(updated)

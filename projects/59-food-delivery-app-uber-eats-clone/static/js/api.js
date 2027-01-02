import { FALLBACK_RESTAURANTS, ORDER_STAGES, PROMO_CODES } from "./data.js";

const ORDERS_STORAGE_KEY = "bitedash_demo_orders_v1";

let apiAvailable = null;

export async function detectApiMode() {
  try {
    const res = await fetch("api/health", { cache: "no-store" });
    if (res.ok) {
      apiAvailable = true;
      return true;
    }
  } catch {
    // Static GitHub Pages fallback
  }
  apiAvailable = false;
  return false;
}

export function isLiveApi() {
  return apiAvailable === true;
}

export function computePricing(subtotal, baseFee, promoCode, tip) {
  const cleanCode = (promoCode || "").trim().toUpperCase();
  let discount = 0;
  let deliveryFee = Number(baseFee.toFixed(2));
  let promoError = "";

  if (cleanCode) {
    const rule = PROMO_CODES[cleanCode];
    if (!rule) {
      promoError = `Unknown code "${cleanCode}". Try WELCOME20, FREEDEL, or SAVE10.`;
    } else if (subtotal < rule.minSubtotal) {
      promoError = `${cleanCode} requires at least $${rule.minSubtotal.toFixed(2)} subtotal.`;
    } else if (rule.type === "percent") {
      discount = Math.min(Number((subtotal * (rule.value / 100)).toFixed(2)), rule.maxDiscount);
    } else if (rule.type === "flat") {
      discount = Math.min(rule.value, subtotal);
    } else if (rule.type === "free_delivery") {
      deliveryFee = 0;
    }
  }

  const taxable = Math.max(0, subtotal - discount);
  const tax = Number((taxable * 0.0825).toFixed(2));
  const total = Number((taxable + deliveryFee + tax + Math.max(0, tip)).toFixed(2));
  return { discount, deliveryFee, tax, total, cleanCode, promoError };
}

export async function fetchRestaurants({ q = "", cuisine = "All", dietary = "all", sort = "recommended" }) {
  if (apiAvailable === null) {
    await detectApiMode();
  }
  if (apiAvailable) {
    const params = new URLSearchParams({ q, cuisine, dietary, sort });
    const res = await fetch(`api/restaurants?${params.toString()}`);
    if (!res.ok) throw new Error("Failed to load restaurants");
    const data = await res.json();
    return data.restaurants;
  }

  let list = [...FALLBACK_RESTAURANTS];
  const query = q.trim().toLowerCase();
  if (query) {
    list = list.filter(
      (r) =>
        r.name.toLowerCase().includes(query) ||
        r.cuisine.toLowerCase().includes(query) ||
        r.menu.some((m) => m.name.toLowerCase().includes(query) || m.category.toLowerCase().includes(query))
    );
  }
  if (cuisine && cuisine.toLowerCase() !== "all") {
    list = list.filter((r) => r.cuisine.toLowerCase() === cuisine.toLowerCase());
  }
  if (dietary && dietary.toLowerCase() !== "all") {
    list = list.filter((r) => r.dietary_tags.some((t) => t.toLowerCase().includes(dietary.toLowerCase())));
  }
  if (sort === "rating") list.sort((a, b) => b.rating - a.rating || b.review_count - a.review_count);
  else if (sort === "fastest") list.sort((a, b) => a.eta_min - b.eta_min || a.delivery_fee - b.delivery_fee);
  else if (sort === "fee") list.sort((a, b) => a.delivery_fee - b.delivery_fee || a.eta_min - b.eta_min);
  else list.sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || b.rating - a.rating);
  return list;
}

export async function fetchRestaurantDetail(idOrSlug) {
  if (apiAvailable) {
    const res = await fetch(`api/restaurants/${encodeURIComponent(idOrSlug)}`);
    if (!res.ok) throw new Error("Restaurant not found");
    return res.json();
  }
  const found = FALLBACK_RESTAURANTS.find((r) => r.slug === idOrSlug || r.id === Number(idOrSlug));
  if (!found) throw new Error("Restaurant not found");
  return found;
}

function loadDemoOrders() {
  try {
    return JSON.parse(localStorage.getItem(ORDERS_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveDemoOrders(orders) {
  localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
}

export async function fetchOrders() {
  if (apiAvailable) {
    const res = await fetch("api/orders");
    if (!res.ok) throw new Error("Failed to load orders");
    const data = await res.json();
    return data.orders;
  }
  return loadDemoOrders();
}

export async function submitOrder(payload) {
  if (apiAvailable) {
    const res = await fetch("api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.detail || "Order failed");
    return body;
  }

  const restaurant = FALLBACK_RESTAURANTS.find((r) => r.id === payload.restaurant_id);
  if (!restaurant) throw new Error("Restaurant not found.");

  let subtotal = 0;
  const resolvedItems = payload.items.map((item) => {
    const dish = restaurant.menu.find((m) => m.id === item.menu_item_id);
    if (!dish) throw new Error("Invalid menu item.");
    let addon = 0;
    for (const opt of item.options || []) {
      const match = opt.match(/\(\+\$(\d+(?:\.\d+)?)\)/);
      if (match) addon += Number(match[1]);
    }
    const unitPrice = Number((dish.price + addon).toFixed(2));
    const lineTotal = Number((unitPrice * item.quantity).toFixed(2));
    subtotal = Number((subtotal + lineTotal).toFixed(2));
    return {
      menu_item_id: dish.id,
      name: dish.name,
      quantity: item.quantity,
      unit_price: unitPrice,
      line_total: lineTotal,
      options: item.options || [],
    };
  });

  const pricing = computePricing(subtotal, restaurant.delivery_fee, payload.promo_code, payload.tip);
  if (pricing.promoError) throw new Error(pricing.promoError);

  const code = `BD-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
  const order = {
    id: Date.now(),
    order_code: code,
    restaurant_id: restaurant.id,
    restaurant_name: restaurant.name,
    customer_name: payload.customer_name,
    delivery_address: payload.delivery_address,
    phone: payload.phone,
    delivery_notes: payload.delivery_notes || "",
    items: resolvedItems,
    promo_code: pricing.cleanCode,
    subtotal,
    discount: pricing.discount,
    delivery_fee: pricing.deliveryFee,
    tip: payload.tip,
    tax: pricing.tax,
    total: pricing.total,
    status: ORDER_STAGES[0].name,
    status_step: 0,
    eta_minutes: ORDER_STAGES[0].eta,
    created_at: new Date().toISOString(),
  };
  const existing = loadDemoOrders();
  existing.unshift(order);
  saveDemoOrders(existing.slice(0, 20));
  return order;
}

export async function advanceOrder(orderCode) {
  if (apiAvailable) {
    const res = await fetch(`api/orders/${encodeURIComponent(orderCode)}/advance`, { method: "POST" });
    if (!res.ok) throw new Error("Failed to update order status");
    return res.json();
  }
  const orders = loadDemoOrders();
  const target = orders.find((o) => o.order_code === orderCode);
  if (!target) throw new Error("Order not found");
  const nextStep = Math.min(target.status_step + 1, ORDER_STAGES.length - 1);
  target.status_step = nextStep;
  target.status = ORDER_STAGES[nextStep].name;
  target.eta_minutes = ORDER_STAGES[nextStep].eta;
  saveDemoOrders(orders);
  return target;
}

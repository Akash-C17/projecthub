import {
  advanceOrder,
  computePricing,
  detectApiMode,
  fetchOrders,
  fetchRestaurantDetail,
  fetchRestaurants,
  isLiveApi,
  submitOrder,
} from "./api.js";
import { ORDER_STAGES } from "./data.js";

const CART_STORAGE_KEY = "bitedash_cart_v1";
const CUISINES = ["All", "American", "Japanese", "Italian", "Indian", "Healthy", "Mexican"];

const state = {
  restaurants: [],
  activeRestaurant: null,
  selectedCuisine: "All",
  searchQuery: "",
  dietary: "all",
  sort: "recommended",
  cart: loadCart(),
  promoCode: "",
  tip: 3,
  orders: [],
  activeOrderCode: null,
};

function loadCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || '{"restaurantId":null,"restaurantName":"","deliveryFee":0,"items":[]}');
  } catch {
    return { restaurantId: null, restaurantName: "", deliveryFee: 0, items: [] };
  }
}

function saveCart() {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.cart));
  updateBadges();
}

function escapeHtml(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showToast(msg) {
  const host = document.getElementById("toast-container");
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = msg;
  host.appendChild(node);
  setTimeout(() => node.remove(), 3200);
}

function updateBadges() {
  const cartQty = state.cart.items.reduce((sum, item) => sum + item.quantity, 0);
  document.getElementById("cart-count").textContent = String(cartQty);
  document.getElementById("orders-count").textContent = String(state.orders.length);
}

function renderCuisinePills() {
  const row = document.getElementById("cuisine-pills");
  row.innerHTML = CUISINES.map(
    (c) => `<button type="button" class="cuisine-pill ${c === state.selectedCuisine ? "active" : ""}" data-cuisine="${escapeHtml(c)}">${escapeHtml(c)}</button>`
  ).join("");
}

function renderRestaurants() {
  const grid = document.getElementById("restaurant-grid");
  const heading = document.getElementById("results-heading");
  const count = document.getElementById("results-count");

  heading.textContent = state.selectedCuisine === "All" ? "All Partner Kitchens" : `${state.selectedCuisine} Kitchens`;
  count.textContent = `${state.restaurants.length} available`;

  if (state.restaurants.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <h3>No kitchens match those filters</h3>
        <p class="muted">Try clearing your search query or switching dietary preferences.</p>
        <button id="reset-filters-btn" class="btn btn-primary btn-sm" type="button">Reset Filters</button>
      </div>
    `;
    document.getElementById("reset-filters-btn")?.addEventListener("click", () => {
      state.selectedCuisine = "All";
      state.searchQuery = "";
      state.dietary = "all";
      document.getElementById("search-input").value = "";
      document.getElementById("dietary-select").value = "all";
      renderCuisinePills();
      refreshRestaurants();
    });
    return;
  }

  grid.innerHTML = state.restaurants
    .map(
      (r) => `
      <article class="rest-card" data-slug="${escapeHtml(r.slug)}" tabindex="0" role="button" aria-label="Open menu for ${escapeHtml(r.name)}">
        <div class="rest-cover" style="background:${escapeHtml(r.hero_gradient)}">
          <span class="rest-badge">${escapeHtml(r.promo_badge || r.cuisine)}</span>
          <span class="rest-emoji" aria-hidden="true">${escapeHtml(r.accent_emoji)}</span>
        </div>
        <div class="rest-body">
          <div class="rest-title-row">
            <h3 class="rest-title">${escapeHtml(r.name)}</h3>
            <span class="rating-pill">★ ${r.rating.toFixed(1)} (${r.review_count})</span>
          </div>
          <div class="rest-meta">${escapeHtml(r.cuisine)} &bull; ${r.eta_min}-${r.eta_max} min &bull; $${r.delivery_fee.toFixed(2)} delivery</div>
          <div class="tag-row">
            ${r.dietary_tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}
          </div>
        </div>
      </article>
    `
    )
    .join("");
}

async function openRestaurantMenu(slug) {
  try {
    const rest = await fetchRestaurantDetail(slug);
    state.activeRestaurant = rest;
    document.getElementById("menu-hero").style.background = rest.hero_gradient;
    document.getElementById("menu-emoji").textContent = rest.accent_emoji;
    document.getElementById("menu-modal-title").textContent = rest.name;
    document.getElementById("menu-meta").textContent = `${rest.cuisine} • ★ ${rest.rating.toFixed(1)} • ${rest.eta_min}-${rest.eta_max} min • $${rest.delivery_fee.toFixed(2)} delivery`;

    const grouped = new Map();
    for (const item of rest.menu) {
      if (!grouped.has(item.category)) grouped.set(item.category, []);
      grouped.get(item.category).push(item);
    }

    const body = document.getElementById("menu-body");
    body.innerHTML = Array.from(grouped.entries())
      .map(
        ([cat, items]) => `
        <h3 class="menu-cat-title">${escapeHtml(cat)}</h3>
        <div class="menu-items-grid">
          ${items
            .map(
              (item) => `
              <div class="menu-item-card">
                <div>
                  <h4>${escapeHtml(item.name)} ${item.popular ? '<span class="tag">Popular</span>' : ""}</h4>
                  <p>${escapeHtml(item.description)}</p>
                </div>
                <div class="tag-row">
                  <span class="tag">${item.calories} kcal</span>
                  ${item.dietary_tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}
                </div>
                <div class="menu-item-footer">
                  <span class="price-tag">$${item.price.toFixed(2)}</span>
                  <button class="btn btn-primary btn-sm add-dish-btn" type="button" data-item-id="${item.id}">
                    ${item.modifiers?.length ? "Customize & Add" : "+ Add to Cart"}
                  </button>
                </div>
              </div>
            `
            )
            .join("")}
        </div>
      `
      )
      .join("");

    document.getElementById("menu-modal").classList.remove("hidden");
  } catch (err) {
    showToast(err.message || "Unable to load menu");
  }
}

function openDishCustomizer(itemId) {
  const rest = state.activeRestaurant;
  const item = rest?.menu.find((m) => m.id === itemId);
  if (!item) return;

  if (!item.modifiers || item.modifiers.length === 0) {
    addItemToCart(rest, item, 1, []);
    return;
  }

  document.getElementById("dish-modal-title").textContent = item.name;
  const body = document.getElementById("dish-modal-body");
  let qty = 1;

  body.innerHTML = `
    <p class="muted">${escapeHtml(item.description)}</p>
    ${item.modifiers
      .map(
        (group, idx) => `
        <div class="mod-group">
          <h4>${escapeHtml(group.group)}</h4>
          ${group.options
            .map(
              (opt, oIdx) => `
              <label class="mod-option">
                <input type="${group.group === "Add-ons" || group.group === "Extras" ? "checkbox" : "radio"}"
                  name="mod-${idx}" value="${escapeHtml(opt)}" ${group.group !== "Add-ons" && group.group !== "Extras" && oIdx === 0 ? "checked" : ""} />
                <span>${escapeHtml(opt)}</span>
              </label>
            `
            )
            .join("")}
        </div>
      `
      )
      .join("")}
    <div class="qty-row">
      <strong>Quantity</strong>
      <div class="qty-stepper">
        <button id="dish-dec" type="button" aria-label="Decrease quantity">-</button>
        <span id="dish-qty">1</span>
        <button id="dish-inc" type="button" aria-label="Increase quantity">+</button>
      </div>
    </div>
    <button id="confirm-dish-btn" class="btn btn-primary btn-block" type="button">Add to Order &bull; $${item.price.toFixed(2)}</button>
  `;

  const syncPrice = () => {
    const selected = Array.from(body.querySelectorAll("input:checked")).map((el) => el.value);
    let extra = 0;
    for (const opt of selected) {
      const m = opt.match(/\(\+\$(\d+(?:\.\d+)?)\)/);
      if (m) extra += Number(m[1]);
    }
    document.getElementById("dish-qty").textContent = String(qty);
    document.getElementById("confirm-dish-btn").textContent = `Add to Order • $${((item.price + extra) * qty).toFixed(2)}`;
  };

  body.querySelectorAll("input").forEach((el) => el.addEventListener("change", syncPrice));
  document.getElementById("dish-dec").addEventListener("click", () => {
    if (qty > 1) qty -= 1;
    syncPrice();
  });
  document.getElementById("dish-inc").addEventListener("click", () => {
    if (qty < 20) qty += 1;
    syncPrice();
  });
  document.getElementById("confirm-dish-btn").addEventListener("click", () => {
    const selected = Array.from(body.querySelectorAll("input:checked")).map((el) => el.value);
    addItemToCart(rest, item, qty, selected);
    document.getElementById("dish-modal").classList.add("hidden");
  });

  document.getElementById("dish-modal").classList.remove("hidden");
}

function addItemToCart(restaurant, item, quantity, options) {
  if (state.cart.restaurantId && state.cart.restaurantId !== restaurant.id && state.cart.items.length > 0) {
    state.cart = { restaurantId: restaurant.id, restaurantName: restaurant.name, deliveryFee: restaurant.delivery_fee, items: [] };
    showToast(`Started a new cart for ${restaurant.name}`);
  }
  state.cart.restaurantId = restaurant.id;
  state.cart.restaurantName = restaurant.name;
  state.cart.deliveryFee = restaurant.delivery_fee;

  let addon = 0;
  for (const opt of options) {
    const m = opt.match(/\(\+\$(\d+(?:\.\d+)?)\)/);
    if (m) addon += Number(m[1]);
  }
  const unitPrice = Number((item.price + addon).toFixed(2));
  const key = `${item.id}::${options.slice().sort().join("|")}`;
  const existing = state.cart.items.find((i) => i.key === key);
  if (existing) {
    existing.quantity = Math.min(25, existing.quantity + quantity);
  } else {
    state.cart.items.push({
      key,
      menu_item_id: item.id,
      name: item.name,
      unit_price: unitPrice,
      quantity,
      options,
    });
  }
  saveCart();
  showToast(`Added ${item.name} to cart`);
}

function renderCart() {
  const container = document.getElementById("cart-content");
  if (!state.cart.items.length) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Your cart is empty</h3>
        <p class="muted">Pick a kitchen and add dishes to start your delivery order.</p>
      </div>
    `;
    return;
  }

  const subtotal = Number(state.cart.items.reduce((s, i) => s + i.unit_price * i.quantity, 0).toFixed(2));
  const pricing = computePricing(subtotal, state.cart.deliveryFee, state.promoCode, state.tip);
  const addressVal = document.getElementById("header-address").value;

  container.innerHTML = `
    <div>
      <strong>${escapeHtml(state.cart.restaurantName)}</strong>
      <p class="muted" style="margin:2px 0 0">Delivery fee: $${state.cart.deliveryFee.toFixed(2)}</p>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px">
      ${state.cart.items
        .map(
          (item, idx) => `
          <div class="cart-item">
            <div>
              <h4>${escapeHtml(item.name)}</h4>
              ${item.options.length ? `<div class="cart-item-opts">${escapeHtml(item.options.join(", "))}</div>` : ""}
              <div class="muted">$${(item.unit_price * item.quantity).toFixed(2)}</div>
            </div>
            <div class="qty-stepper">
              <button type="button" data-cart-dec="${idx}" aria-label="Decrease quantity">-</button>
              <span>${item.quantity}</span>
              <button type="button" data-cart-inc="${idx}" aria-label="Increase quantity">+</button>
            </div>
          </div>
        `
        )
        .join("")}
    </div>

    <div class="form-field">
      <label for="promo-input">Promo Code (WELCOME20, FREEDEL, SAVE10)</label>
      <div class="promo-row">
        <input id="promo-input" type="text" value="${escapeHtml(state.promoCode)}" placeholder="Enter promo code" />
        <button id="apply-promo-btn" class="btn btn-ghost btn-sm" type="button">Apply</button>
      </div>
      ${pricing.promoError ? `<span class="form-error">${escapeHtml(pricing.promoError)}</span>` : ""}
    </div>

    <div class="form-field">
      <label>Courier Tip</label>
      <div class="tip-row">
        ${[0, 3, 5, 8]
          .map((t) => `<button type="button" class="tip-btn ${state.tip === t ? "active" : ""}" data-tip="${t}">$${t}</button>`)
          .join("")}
      </div>
    </div>

    <div class="summary-box">
      <div class="summary-line"><span>Subtotal</span><span>$${subtotal.toFixed(2)}</span></div>
      ${pricing.discount > 0 ? `<div class="summary-line" style="color:#059669"><span>Promo (${escapeHtml(pricing.cleanCode)})</span><span>-$${pricing.discount.toFixed(2)}</span></div>` : ""}
      <div class="summary-line"><span>Delivery Fee</span><span>${pricing.deliveryFee === 0 ? "FREE" : `$${pricing.deliveryFee.toFixed(2)}`}</span></div>
      <div class="summary-line"><span>Estimated Tax</span><span>$${pricing.tax.toFixed(2)}</span></div>
      <div class="summary-line"><span>Courier Tip</span><span>$${state.tip.toFixed(2)}</span></div>
      <div class="summary-line summary-total"><span>Total</span><span>$${pricing.total.toFixed(2)}</span></div>
    </div>

    <form id="checkout-form" style="display:flex;flex-direction:column;gap:10px" novalidate>
      <div class="form-field">
        <label for="cust-name">Full Name</label>
        <input id="cust-name" type="text" required placeholder="Naveen Kumar" value="Naveen Kumar" />
      </div>
      <div class="form-field">
        <label for="cust-address">Delivery Address</label>
        <input id="cust-address" type="text" required value="${escapeHtml(addressVal)}" />
      </div>
      <div class="form-field">
        <label for="cust-phone">Phone Number</label>
        <input id="cust-phone" type="tel" required placeholder="555-019-2027" value="555-019-2027" />
      </div>
      <div class="form-field">
        <label for="cust-notes">Drop-off Instructions (Optional)</label>
        <textarea id="cust-notes" rows="2" placeholder="Ring doorbell or leave at lobby"></textarea>
      </div>
      <div id="checkout-error" class="form-error hidden"></div>
      <button id="place-order-btn" class="btn btn-primary btn-block" type="submit">Place Order &bull; $${pricing.total.toFixed(2)}</button>
    </form>
  `;

  container.querySelectorAll("[data-cart-dec]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.cartDec);
      if (state.cart.items[idx].quantity > 1) state.cart.items[idx].quantity -= 1;
      else state.cart.items.splice(idx, 1);
      if (!state.cart.items.length) state.cart.restaurantId = null;
      saveCart();
      renderCart();
    })
  );

  container.querySelectorAll("[data-cart-inc]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.cartInc);
      state.cart.items[idx].quantity = Math.min(25, state.cart.items[idx].quantity + 1);
      saveCart();
      renderCart();
    })
  );

  document.getElementById("apply-promo-btn").addEventListener("click", () => {
    state.promoCode = document.getElementById("promo-input").value.trim().toUpperCase();
    renderCart();
  });

  container.querySelectorAll("[data-tip]").forEach((btn) =>
    btn.addEventListener("click", () => {
      state.tip = Number(btn.dataset.tip);
      renderCart();
    })
  );

  document.getElementById("checkout-form").addEventListener("submit", handleCheckout);
}

async function handleCheckout(event) {
  event.preventDefault();
  const errBox = document.getElementById("checkout-error");
  const name = document.getElementById("cust-name").value.trim();
  const address = document.getElementById("cust-address").value.trim();
  const phone = document.getElementById("cust-phone").value.trim();
  const notes = document.getElementById("cust-notes").value.trim();

  if (name.length < 2 || address.length < 5 || phone.length < 7) {
    errBox.textContent = "Please enter a valid name, delivery address, and phone number.";
    errBox.classList.remove("hidden");
    return;
  }
  errBox.classList.add("hidden");

  const btn = document.getElementById("place-order-btn");
  btn.disabled = true;
  btn.textContent = "Placing order...";

  try {
    const order = await submitOrder({
      restaurant_id: state.cart.restaurantId,
      customer_name: name,
      delivery_address: address,
      phone,
      delivery_notes: notes,
      promo_code: state.promoCode,
      tip: state.tip,
      items: state.cart.items.map((i) => ({
        menu_item_id: i.menu_item_id,
        quantity: i.quantity,
        options: i.options,
      })),
    });
    state.cart = { restaurantId: null, restaurantName: "", deliveryFee: 0, items: [] };
    state.promoCode = "";
    saveCart();
    state.orders.unshift(order);
    state.activeOrderCode = order.order_code;
    updateBadges();
    document.getElementById("cart-drawer").classList.add("hidden");
    renderOrdersModal();
    document.getElementById("orders-modal").classList.remove("hidden");
    showToast(`Order ${order.order_code} confirmed!`);
  } catch (err) {
    errBox.textContent = err.message || "Checkout failed";
    errBox.classList.remove("hidden");
    btn.disabled = false;
    renderCart();
  }
}

function buildRouteSvg(step) {
  const positions = [60, 180, 320, 460, 580];
  const courierX = positions[Math.min(step, 4)];
  const courierY = step === 2 ? 42 : step === 3 ? 62 : 76;
  return `
    <svg viewBox="0 0 640 120" width="100%" height="110" role="img" aria-label="Live delivery route progress">
      <rect x="0" y="0" width="640" height="120" rx="10" fill="#e2e8f0" />
      <path d="M 60 76 Q 210 20, 340 62 T 580 76" fill="none" stroke="#94a3b8" stroke-width="5" stroke-dasharray="8 6" />
      <path d="M 60 76 Q 210 20, 340 62 T 580 76" fill="none" stroke="#059669" stroke-width="5" stroke-dasharray="600" stroke-dashoffset="${600 - step * 150}" />
      <circle cx="60" cy="76" r="14" fill="#0f172a" />
      <text x="60" y="81" text-anchor="middle" font-size="14" fill="#fff">🍳</text>
      <circle cx="580" cy="76" r="14" fill="#059669" />
      <text x="580" y="81" text-anchor="middle" font-size="14" fill="#fff">🏠</text>
      <circle cx="${courierX}" cy="${courierY}" r="16" fill="#f59e0b" stroke="#fff" stroke-width="3" />
      <text x="${courierX}" y="${courierY + 5}" text-anchor="middle" font-size="14">🛵</text>
    </svg>
  `;
}

function renderOrdersModal() {
  const body = document.getElementById("orders-body");
  if (!state.orders.length) {
    body.innerHTML = `
      <div class="empty-state">
        <h3>No orders placed yet</h3>
        <p class="muted">Once you check out, your live courier map and order receipts appear here.</p>
      </div>
    `;
    return;
  }

  const active = state.orders.find((o) => o.order_code === state.activeOrderCode) || state.orders[0];
  state.activeOrderCode = active.order_code;

  body.innerHTML = `
    <div class="tracker-card">
      <div class="tracker-head">
        <div>
          <strong>${escapeHtml(active.restaurant_name)}</strong>
          <div class="muted">Order ${escapeHtml(active.order_code)} &bull; To: ${escapeHtml(active.delivery_address)}</div>
        </div>
        <span class="status-pill">${escapeHtml(active.status)} ${active.eta_minutes > 0 ? `(${active.eta_minutes} min)` : ""}</span>
      </div>
      <div class="route-map-wrap">${buildRouteSvg(active.status_step)}</div>
      <div class="stages-grid">
        ${ORDER_STAGES.map((st, i) => {
          const cls = i < active.status_step ? "done" : i === active.status_step ? "current" : "";
          return `<div class="stage-step ${cls}">${escapeHtml(st.name)}</div>`;
        }).join("")}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <span class="muted">${active.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")} &bull; <strong>$${active.total.toFixed(2)}</strong></span>
        ${active.status_step < ORDER_STAGES.length - 1 ? `<button id="advance-order-btn" class="btn btn-primary btn-sm" type="button">Simulate Next Delivery Stage →</button>` : `<span class="tag">Completed</span>`}
      </div>
    </div>

    <div>
      <h3 style="margin:0 0 10px;font-size:1rem">Order History</h3>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${state.orders
          .map(
            (o) => `
            <div class="cart-item" style="cursor:pointer" data-select-order="${escapeHtml(o.order_code)}">
              <div>
                <h4>${escapeHtml(o.order_code)} — ${escapeHtml(o.restaurant_name)}</h4>
                <div class="muted">${escapeHtml(o.status)} &bull; ${o.items.length} item(s)</div>
              </div>
              <strong>$${o.total.toFixed(2)}</strong>
            </div>
          `
          )
          .join("")}
      </div>
    </div>
  `;

  document.getElementById("advance-order-btn")?.addEventListener("click", async () => {
    try {
      const updated = await advanceOrder(active.order_code);
      const idx = state.orders.findIndex((o) => o.order_code === updated.order_code);
      if (idx !== -1) state.orders[idx] = updated;
      renderOrdersModal();
      showToast(`${updated.order_code}: ${updated.status}`);
    } catch (err) {
      showToast(err.message || "Could not advance status");
    }
  });

  body.querySelectorAll("[data-select-order]").forEach((el) =>
    el.addEventListener("click", () => {
      state.activeOrderCode = el.dataset.selectOrder;
      renderOrdersModal();
    })
  );
}

async function refreshRestaurants() {
  try {
    state.restaurants = await fetchRestaurants({
      q: state.searchQuery,
      cuisine: state.selectedCuisine,
      dietary: state.dietary,
      sort: state.sort,
    });
    renderRestaurants();
  } catch (err) {
    showToast(err.message || "Error loading restaurants");
  }
}

function bindEvents() {
  document.getElementById("cuisine-pills").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cuisine]");
    if (!btn) return;
    state.selectedCuisine = btn.dataset.cuisine;
    renderCuisinePills();
    refreshRestaurants();
  });

  let searchTimer;
  document.getElementById("search-input").addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.searchQuery = e.target.value;
      refreshRestaurants();
    }, 180);
  });

  document.getElementById("dietary-select").addEventListener("change", (e) => {
    state.dietary = e.target.value;
    refreshRestaurants();
  });

  document.getElementById("sort-select").addEventListener("change", (e) => {
    state.sort = e.target.value;
    refreshRestaurants();
  });

  document.getElementById("restaurant-grid").addEventListener("click", (e) => {
    const card = e.target.closest("[data-slug]");
    if (card) openRestaurantMenu(card.dataset.slug);
  });
  document.getElementById("restaurant-grid").addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      const card = e.target.closest("[data-slug]");
      if (card) {
        e.preventDefault();
        openRestaurantMenu(card.dataset.slug);
      }
    }
  });

  document.getElementById("menu-body").addEventListener("click", (e) => {
    const btn = e.target.closest(".add-dish-btn");
    if (btn) openDishCustomizer(Number(btn.dataset.itemId));
  });

  document.querySelectorAll(".promo-chip").forEach((chip) =>
    chip.addEventListener("click", () => {
      state.promoCode = chip.dataset.promo;
      showToast(`Promo ${state.promoCode} ready for checkout`);
      if (!document.getElementById("cart-drawer").classList.contains("hidden")) renderCart();
    })
  );

  document.getElementById("cart-btn").addEventListener("click", () => {
    renderCart();
    document.getElementById("cart-drawer").classList.remove("hidden");
  });
  document.getElementById("close-cart-btn").addEventListener("click", () => document.getElementById("cart-drawer").classList.add("hidden"));
  document.getElementById("cart-backdrop").addEventListener("click", () => document.getElementById("cart-drawer").classList.add("hidden"));

  document.getElementById("orders-btn").addEventListener("click", async () => {
    state.orders = await fetchOrders();
    updateBadges();
    renderOrdersModal();
    document.getElementById("orders-modal").classList.remove("hidden");
  });

  document.getElementById("close-menu-btn").addEventListener("click", () => document.getElementById("menu-modal").classList.add("hidden"));
  document.getElementById("close-dish-btn").addEventListener("click", () => document.getElementById("dish-modal").classList.add("hidden"));
  document.getElementById("close-orders-btn").addEventListener("click", () => document.getElementById("orders-modal").classList.add("hidden"));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.getElementById("dish-modal").classList.add("hidden");
      document.getElementById("menu-modal").classList.add("hidden");
      document.getElementById("cart-drawer").classList.add("hidden");
      document.getElementById("orders-modal").classList.add("hidden");
    }
  });
}

async function init() {
  renderCuisinePills();
  bindEvents();
  await detectApiMode();
  const badge = document.getElementById("mode-badge");
  if (isLiveApi()) {
    badge.textContent = "Live FastAPI + SQLite";
    badge.classList.add("live");
  } else {
    badge.textContent = "Static Demo Mode";
    badge.classList.add("demo");
  }
  await refreshRestaurants();
  state.orders = await fetchOrders();
  updateBadges();
}

init();

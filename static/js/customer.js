/* Customer app: menu, cart & checkout, order tracking, history, profile with class. */
(function () {
  "use strict";
  const { $, $$, esc, api, money, fmtTime, when, ago, STATUS, statusBadge, payBadge, vegDot, typeLabel, picStyle, picInner,
          toast, fail, modal, confirmBox, router, setActiveNav } = UI;
  const view = $("#view");
  const CART_KEY = "aab_cart_" + ME.id;
  const S = { menu: null, config: null, cats: {}, filter: { cat: "all", q: "", veg: false }, checkout: { type: "pickup", slot: null, pay: "upi", block: "", floor: "", room: "", note: "" }, poll: null };

  // ---------------- cart ----------------
  let cart = {};
  try { cart = JSON.parse(localStorage.getItem(CART_KEY) || "{}"); } catch (e) { cart = {}; }
  const saveCart = () => { localStorage.setItem(CART_KEY, JSON.stringify(cart)); updateCartUi(); };
  const itemById = id => S.menu && S.menu.items.find(i => i.id === Number(id));
  function cartLines() {
    return Object.entries(cart).map(([id, q]) => ({ item: itemById(id), qty: q })).filter(l => l.item && l.qty > 0);
  }
  const cartCount = () => cartLines().reduce((a, l) => a + l.qty, 0);
  const cartTotal = () => cartLines().reduce((a, l) => a + l.qty * l.item.price, 0);
  function setQty(id, qty) {
    const it = itemById(id); if (!it) return;
    const max = Math.min(it.stock, S.config ? S.config.max_qty : 10);
    if (qty > max) { toast(it.stock <= qty ? `Only ${it.stock} ${it.name} left today.` : `You can order up to ${max} at a time.`, "info"); qty = max; }
    if (qty <= 0) delete cart[id]; else cart[id] = qty;
    saveCart();
  }
  function updateCartUi() {
    const n = S.menu ? cartCount() : Object.values(cart).reduce((a, b) => a + b, 0);
    ["#cartDot", "#cartDot2"].forEach(s => { const d = $(s); if (d) { d.textContent = n; d.classList.toggle("hidden", !n); } });
    const fab = $("#cartFab"), route = location.hash;
    const show = n > 0 && (route === "" || route.startsWith("#/menu"));
    fab.classList.toggle("hidden", !show);
    if (show) { $("#fabCount").textContent = `${n} item${n > 1 ? "s" : ""} · ${money(cartTotal())}`; $("#fabNote").textContent = "Pick a time slot at checkout"; }
  }
  $("#cartFab").addEventListener("click", () => { location.hash = "#/cart"; });

  function qtyControl(id) {
    const q = cart[id] || 0;
    const it = itemById(id);
    if (!q) return `<button class="btn sm" data-add="${id}" ${it && it.stock <= 0 ? "disabled" : ""}>${it && it.stock <= 0 ? "Sold out" : "Add +"}</button>`;
    return `<div class="qty"><button data-dec="${id}" aria-label="Less">−</button><span>${q}</span><button data-inc="${id}" aria-label="More">+</button></div>`;
  }
  view.addEventListener("click", e => {
    const a = e.target.closest("[data-add],[data-inc],[data-dec],[data-del]"); if (!a) return;
    const id = a.dataset.add || a.dataset.inc || a.dataset.dec || a.dataset.del;
    if (a.dataset.add) setQty(id, 1);
    else if (a.dataset.inc) setQty(id, (cart[id] || 0) + 1);
    else if (a.dataset.dec) setQty(id, (cart[id] || 0) - 1);
    else setQty(id, 0);
    $$(`[data-qty-slot="${id}"]`).forEach(el => { el.innerHTML = qtyControl(id); });
    if (location.hash.startsWith("#/cart")) renderCart();
  });

  // ---------------- data ----------------
  async function loadBase() {
    const [m, c] = await Promise.all([api("GET", "/api/menu"), api("GET", "/api/config")]);
    S.menu = m; S.config = c;
    S.cats = Object.fromEntries(m.categories.map(x => [x.id, x]));
    // drop cart entries for items that left the menu
    Object.keys(cart).forEach(id => { if (!itemById(id)) delete cart[id]; });
    saveCart();
  }
  const catColor = it => (S.cats[it.category_id] || {}).color;

  // ---------------- menu ----------------
  function greeting() {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 16 ? "Good afternoon" : "Good evening";
  }
  async function renderMenu() {
    stopPoll(); setActiveNav("menu"); updateCartUi();
    await loadBase();
    let active = [];
    try { active = (await api("GET", "/api/orders/mine")).orders.filter(o => ["placed", "accepted", "preparing", "ready", "out_for_delivery"].includes(o.status)); } catch (e) { /* ignore */ }
    const c = S.config;
    const first = ME.name.split(" ")[0];
    view.innerHTML = `
      <section class="hero">
        <div class="pill ${c.canteen_open ? "" : "closed"}"><span class="live"></span>${c.canteen_open ? `Canteen open · ${esc(c.open_time)} to ${esc(c.close_time)}` : "Canteen not taking orders right now"}</div>
        ${ME.class_name ? `<div class="pill soft">🎓 ${esc(ME.class_name)}</div>` : ""}
        <h1>${greeting()}, ${esc(first)}!</h1>
        <p>Hungry between classes? Pre-order now and pick it up at your slot, or get it delivered to your classroom${c.delivery_enabled ? ` for just ${money(c.delivery_fee)}` : ""}.</p>
        <span class="deco">🍱</span>
      </section>
      ${c.announcement ? `<div class="banner info announce"><span style="font-size:1.3rem">📣</span><div class="grow">${esc(c.announcement)}</div></div>` : ""}
      ${active.map(o => `<div class="banner warn"><span style="font-size:1.4rem">${(STATUS[o.status] || {}).icon}</span>
         <div class="grow"><b>${esc(o.order_no)}</b> is ${esc(o.status_label.toLowerCase())} · ${o.order_type === "delivery" ? "delivery" : "pickup"} ${esc(when(o.scheduled_for))}</div>
         <a class="btn sm" href="#/track/${o.id}">Track</a></div>`).join("")}
      <div class="toolbar">
        <div class="search"><input class="input" id="q" placeholder="Search dosa, biryani, coffee…" value="${esc(S.filter.q)}" aria-label="Search the menu"></div>
        <label class="check"><span class="switch"><input type="checkbox" id="vegOnly" ${S.filter.veg ? "checked" : ""}><span></span></span> Pure veg only</label>
      </div>
      <div class="chips" id="chips"></div>
      <div id="menuList"></div>`;
    $("#q").addEventListener("input", e => { S.filter.q = e.target.value; drawMenu(); });
    $("#vegOnly").addEventListener("change", e => { S.filter.veg = e.target.checked; drawMenu(); });
    drawMenu();
  }
  function drawMenu() {
    const m = S.menu;
    const chips = [{ id: "all", name: "All", icon: "✨" }, { id: "popular", name: "Popular", icon: "🔥" }, ...m.categories];
    $("#chips").innerHTML = chips.map(c => `<button class="chip ${String(S.filter.cat) === String(c.id) ? "active" : ""}" data-cat="${c.id}">${esc(c.icon || "")} ${esc(c.name)}</button>`).join("");
    $$("#chips .chip").forEach(b => b.addEventListener("click", () => { S.filter.cat = b.dataset.cat; drawMenu(); }));
    const q = S.filter.q.trim().toLowerCase();
    let items = m.items.filter(i => (!S.filter.veg || i.is_veg) && (!q || (i.name + " " + (i.description || "") + " " + i.category).toLowerCase().includes(q)));
    let groups;
    if (S.filter.cat === "popular") groups = [{ name: "Most ordered this week", icon: "🔥", items: m.popular.map(id => items.find(i => i.id === id)).filter(Boolean) }];
    else groups = m.categories.filter(c => S.filter.cat === "all" || String(c.id) === String(S.filter.cat))
      .map(c => ({ name: c.name, icon: c.icon, items: items.filter(i => i.category_id === c.id) }));
    groups = groups.filter(g => g.items.length);
    $("#menuList").innerHTML = groups.length ? groups.map(g => `
      <div class="section-title"><span style="font-size:1.4rem">${esc(g.icon || "")}</span><h2>${esc(g.name)}</h2><span class="line"></span><span class="muted small">${g.items.length} items</span></div>
      <div class="menu-grid">${g.items.map(itemCard).join("")}</div>`).join("")
      : `<div class="empty"><div class="big">🔎</div>No dishes match “${esc(S.filter.q)}”. Try another search.</div>`;
  }
  function itemCard(i) {
    return `<article class="item-card">
      <div class="pic" ${picStyle(i, catColor(i))}>${picInner(i)}
        ${i.is_special ? `<span class="tag gold">⭐ Chef's special</span>` : ""}
        ${i.stock <= 0 ? `<div class="soldout">SOLD OUT</div>` : ""}</div>
      <div class="body">
        <div class="name">${vegDot(i.is_veg)}<span>${esc(i.name)}</span></div>
        <div class="desc">${esc(i.description || "")}</div>
        <div class="meta-line"><span>⏱ ${i.prep_minutes} min</span>${i.stock > 0 && i.stock <= 5 ? `<span style="color:var(--danger)">Only ${i.stock} left</span>` : ""}</div>
        <div class="foot"><span class="price">${money(i.price)}</span><span data-qty-slot="${i.id}">${qtyControl(i.id)}</span></div>
      </div></article>`;
  }

  // ---------------- cart & checkout ----------------
  async function renderCartPage() {
    stopPoll(); setActiveNav("cart"); updateCartUi();
    if (!S.menu) await loadBase(); else await loadBase();
    renderCart();
  }
  async function renderCart() {
    const lines = cartLines();
    const c = S.config, ck = S.checkout;
    if (!c.delivery_enabled && ck.type === "delivery") ck.type = "pickup";
    const mc = c.my_class;
    if (!ck.prefilled && mc && mc.block) { ck.block = mc.block; ck.floor = mc.floor || ""; ck.room = mc.room || ""; ck.prefilled = true; }
    if (!lines.length) {
      view.innerHTML = `<div class="card mt" style="margin-top:28px"><div class="empty"><div class="big">🛒</div><h2>Your cart is empty</h2>
        <p>Add something tasty from today's menu.</p><a class="btn" href="#/menu">Browse the menu</a></div></div>`;
      return;
    }
    const fee = ck.type === "delivery" ? c.delivery_fee : 0;
    const sub = cartTotal();
    const blocks = c.locations;
    const blk = blocks.find(b => b.block === ck.block);
    view.innerHTML = `
      <div class="page-head" style="margin-top:26px"><div><h1>Checkout</h1><p>Choose how and when you'd like your food.</p></div><a class="btn ghost" href="#/menu">← Add more items</a></div>
      ${c.canteen_open ? "" : `<div class="banner danger">⛔ The canteen isn't taking orders right now. You can still keep items in your cart.</div>`}
      <div class="checkout">
        <div class="col gap-lg">
          <div class="card"><div class="card-title"><h3>Your items</h3><span class="muted small">${cartCount()} items</span></div>
            ${lines.map(l => `<div class="cart-line">
              <div class="em" ${picStyle(l.item, catColor(l.item))}>${picInner(l.item)}</div>
              <div class="grow"><div class="row" style="gap:6px">${vegDot(l.item.is_veg)}<b>${esc(l.item.name)}</b></div><div class="muted small">${money(l.item.price)} each</div></div>
              <div class="qty"><button data-dec="${l.item.id}">−</button><span>${l.qty}</span><button data-inc="${l.item.id}">+</button></div>
              <div class="bold" style="width:70px;text-align:right">${money(l.qty * l.item.price)}</div>
              <button class="btn ghost sm" data-del="${l.item.id}" aria-label="Remove">✕</button></div>`).join("")}
          </div>

          <div class="card"><h3>How would you like it?</h3>
            <div class="option-cards mt">
              <button class="option-card ${ck.type === "pickup" ? "active" : ""}" data-type="pickup"><div class="oi">🛍️</div><div class="ot">Counter pickup</div><div class="os">Collect at your slot, no queue. Free.</div></button>
              <button class="option-card ${ck.type === "delivery" ? "active" : ""}" data-type="delivery" ${c.delivery_enabled ? "" : "disabled"}><div class="oi">🏫</div><div class="ot">Classroom delivery</div><div class="os">${c.delivery_enabled ? `Delivered to your class · ${money(c.delivery_fee)}` : "Paused right now"}</div></button>
            </div>
            <div id="deliveryFields" class="${ck.type === "delivery" ? "" : "hidden"} mt">
              ${mc && mc.block ? `<div class="class-hint"><span>🎓 <b>${esc(mc.name)}</b> usually sits in ${esc(mc.block)}${mc.room ? `, room ${esc(mc.room)}` : ""}</span>
                <button class="btn ghost sm" id="useClass" type="button">Use my classroom</button></div>` : ""}
              <div class="form-grid">
                <div class="field"><label>Block</label><select class="input" id="ckBlock"><option value="">Choose block</option>
                  ${blocks.map(b => `<option ${b.block === ck.block ? "selected" : ""}>${esc(b.block)}</option>`).join("")}</select></div>
                <div class="field"><label>Floor</label><select class="input" id="ckFloor"><option value="">Choose floor</option>
                  ${blk ? Array.from({ length: blk.floors }, (_, i) => `<option value="${i}" ${String(i) === String(ck.floor) ? "selected" : ""}>${i === 0 ? "Ground floor" : `Floor ${i}`}</option>`).join("") : ""}</select></div>
                <div class="field full"><label>Classroom / lab number</label><input class="input" id="ckRoom" placeholder="e.g. S104 or Computer Lab 2" value="${esc(ck.room)}" maxlength="20"></div>
              </div>
            </div>
          </div>

          <div class="card"><div class="card-title"><h3>${ck.type === "delivery" ? "Deliver at" : "Pickup time"}</h3><span class="muted small" id="slotHint"></span></div>
            <div id="slotBox"><div class="loader"></div></div>
            <div class="field mt"><label>Note for the kitchen (optional)</label><textarea class="input" id="ckNote" maxlength="200" placeholder="Less spicy, no onion, extra chutney…">${esc(ck.note)}</textarea></div>
          </div>
        </div>

        <div class="col gap-lg sticky">
          <div class="card"><h3>Payment</h3>
            <div class="option-cards mt">
              <button class="option-card ${ck.pay === "upi" ? "active" : ""}" data-pay="upi"><div class="oi">📲</div><div class="ot">UPI</div><div class="os">GPay, PhonePe, Paytm</div></button>
              <button class="option-card ${ck.pay === "cod" ? "active" : ""}" data-pay="cod"><div class="oi">💵</div><div class="ot">Cash</div><div class="os">${ck.type === "delivery" ? "Pay on delivery" : "Pay at counter"}</div></button>
            </div>
          </div>
          <div class="card"><h3>Bill summary</h3>
            <div class="summary-row"><span>Item total</span><span>${money(sub)}</span></div>
            <div class="summary-row"><span>Classroom delivery</span><span>${fee ? money(fee) : "Free"}</span></div>
            <div class="summary-row total"><span>To pay</span><span>${money(sub + fee)}</span></div>
            <div class="small muted mt" id="slotSummary">Choose a time slot to continue.</div>
            <button class="btn block lg saffron mt" id="placeBtn" ${c.canteen_open ? "" : "disabled"}>Place order · ${money(sub + fee)}</button>
          </div>
        </div>
      </div>`;

    $$("[data-type]").forEach(b => b.addEventListener("click", () => { ck.type = b.dataset.type; ck.slot = null; renderCart(); }));
    $$("[data-pay]").forEach(b => b.addEventListener("click", () => { ck.pay = b.dataset.pay; renderCart(); }));
    const blockSel = $("#ckBlock");
    if (blockSel) blockSel.addEventListener("change", e => { ck.block = e.target.value; ck.floor = ""; renderCart(); });
    const fl = $("#ckFloor"); if (fl) fl.addEventListener("change", e => { ck.floor = e.target.value; });
    const rm = $("#ckRoom"); if (rm) rm.addEventListener("input", e => { ck.room = e.target.value; });
    const uc = $("#useClass"); if (uc) uc.addEventListener("click", () => { ck.block = mc.block; ck.floor = mc.floor || ""; ck.room = mc.room || ""; renderCart(); });
    $("#ckNote").addEventListener("input", e => { ck.note = e.target.value; });
    $("#placeBtn").addEventListener("click", placeOrder);
    loadSlots();
  }

  async function loadSlots() {
    const ids = cartLines().map(l => l.item.id).join(",");
    const box = $("#slotBox"); if (!box) return;
    try {
      const r = await api("GET", "/api/slots?items=" + ids);
      const slots = r.slots;
      if (!slots.length) { box.innerHTML = `<div class="muted">No time slots are open right now.</div>`; return; }
      if (S.checkout.slot && !slots.find(s => s.value === S.checkout.slot && !s.full)) S.checkout.slot = null;
      const days = [...new Set(slots.map(s => s.day_label))];
      const maxPrep = Math.max(...cartLines().map(l => l.item.prep_minutes));
      $("#slotHint").textContent = `Earliest slot allows ${maxPrep} min to prepare`;
      const selectedObj = slots.find(s => s.value === S.checkout.slot);
      let activeDay = selectedObj ? selectedObj.day_label : (S.checkout.slotDay && days.includes(S.checkout.slotDay) ? S.checkout.slotDay : days[0]);
      const renderDaySlots = d => {
        activeDay = d;
        S.checkout.slotDay = d;
        box.innerHTML = `<div class="slot-days" role="tablist">${days.map(x => `<button type="button" class="slot-day-pill ${x === activeDay ? "active" : ""}" data-day="${esc(x)}">${esc(x)}</button>`).join("")}</div>
          <div class="slots">${slots.filter(s => s.day_label === activeDay).map(s =>
            `<button type="button" class="slot ${S.checkout.slot === s.value ? "active" : ""}" data-slot="${s.value}" ${s.full ? "disabled title='Slot full'" : ""}>
               <div class="tm">${esc(s.time)}</div><div class="pd">${s.full ? "Full" : esc(s.period)}</div></button>`).join("")}</div>`;
        $$("[data-day]", box).forEach(b => b.addEventListener("click", () => renderDaySlots(b.dataset.day)));
        $$("[data-slot]", box).forEach(b => b.addEventListener("click", () => {
          S.checkout.slot = b.dataset.slot;
          $$("[data-slot]", box).forEach(x => x.classList.toggle("active", x === b));
          slotSummary(slots);
        }));
      };
      renderDaySlots(activeDay);
      slotSummary(slots);
    } catch (e) { box.innerHTML = `<div class="banner danger">${esc(e.message)}</div>`; }
  }
  function slotSummary(slots) {
    const s = slots.find(x => x.value === S.checkout.slot);
    const el = $("#slotSummary"); if (!el) return;
    el.innerHTML = s ? `${S.checkout.type === "delivery" ? "🏫 Delivery" : "🛍️ Pickup"} <b>${esc(s.day_label)}, ${esc(s.time)}</b> · ${esc(s.period)}` : "Choose a time slot to continue.";
  }

  function fakeQr(seed) {
    // decorative QR-style pattern for the demo payment screen (not a real payment QR)
    let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const n = 25, cell = 6; let s = `<svg viewBox="0 0 ${n * cell} ${n * cell}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fff"/>`;
    const finder = (x, y) => `<rect x="${x * cell}" y="${y * cell}" width="${7 * cell}" height="${7 * cell}" fill="#4a0f2f"/><rect x="${(x + 1) * cell}" y="${(y + 1) * cell}" width="${5 * cell}" height="${5 * cell}" fill="#fff"/><rect x="${(x + 2) * cell}" y="${(y + 2) * cell}" width="${3 * cell}" height="${3 * cell}" fill="#4a0f2f"/>`;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if ((x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9)) continue;
      h = (h * 1103515245 + 12345) >>> 0;
      if ((h >>> 16) & 1) s += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}" fill="#4a0f2f"/>`;
    }
    return s + finder(0, 0) + finder(n - 7, 0) + finder(0, n - 7) + "</svg>";
  }

  async function placeOrder() {
    const ck = S.checkout;
    if (!ck.slot) return toast("Please choose a time slot.", "error");
    if (ck.type === "delivery") {
      if (!ck.block) return toast("Please choose your block.", "error");
      if (ck.floor === "") return toast("Please choose your floor.", "error");
      if (!ck.room.trim()) return toast("Please enter your classroom number.", "error");
    }
    const total = cartTotal() + (ck.type === "delivery" ? S.config.delivery_fee : 0);
    const payload = {
      items: cartLines().map(l => ({ id: l.item.id, qty: l.qty })), order_type: ck.type, slot: ck.slot,
      block: ck.block, floor: ck.floor, room: ck.room.trim(), instructions: ck.note.trim(), payment_method: ck.pay,
    };
    const submit = async (upi_ref) => {
      const r = await api("POST", "/api/orders", { ...payload, upi_ref });
      cart = {}; saveCart();
      S.checkout.slot = null; S.checkout.note = "";
      toast(`Show code ${r.order.otp} at handover.`, "", `Order ${r.order.order_no} placed!`);
      location.hash = "#/track/" + r.order.id;
    };
    if (ck.pay === "cod") {
      const btn = $("#placeBtn"); btn.disabled = true;
      try { await submit(); } catch (e) { fail(e); btn.disabled = false; if (/slot/i.test(e.message)) loadSlots(); }
      return;
    }
    const ref = String(Math.floor(1e11 + Math.random() * 9e11));
    modal({
      title: "Pay with UPI",
      body: `<div class="upi-box">
        <div class="banner warn small" style="text-align:left">Demo payment: no real money moves. Use the reference below or type any 12 digits.</div>
        <div class="muted small">Pay to</div><div class="bold">Anna Adarsh College for Women</div><div class="tiny muted">aacanteen@upi (demo)</div>
        <div class="qr">${fakeQr(ref)}</div>
        <div class="price" style="font-size:1.6rem">${money(total)}</div>
        <div class="upi-apps"><span>GPay</span><span>PhonePe</span><span>Paytm</span><span>BHIM</span></div>
        <div class="field" style="text-align:left"><label>UPI transaction reference (12 digits)</label><input class="input" id="upiRef" inputmode="numeric" maxlength="12" value="${ref}"></div>
      </div>`,
      actions: [{ label: "Cancel", cls: "outline" }, {
        label: "I've paid · Place order", cls: "saffron", onClick: async ({ root }) => {
          const v = $("#upiRef", root).value.trim();
          if (!/^\d{12}$/.test(v)) throw new Error("Enter the 12-digit UPI reference.");
          try { await submit(v); }
          catch (e) { if (/slot/i.test(e.message)) loadSlots(); throw e; }
        }
      }]
    });
  }

  // ---------------- orders list ----------------
  async function renderOrders() {
    stopPoll(); setActiveNav("orders"); updateCartUi();
    view.innerHTML = `<div class="loader"></div>`;
    if (!S.menu) await loadBase();
    const { orders } = await api("GET", "/api/orders/mine");
    const active = orders.filter(o => ["placed", "accepted", "preparing", "ready", "out_for_delivery"].includes(o.status));
    const past = orders.filter(o => !active.includes(o));
    const card = o => `<div class="order-card" data-open="${o.id}">
      <div class="oico">${(STATUS[o.status] || {}).icon || "🧾"}</div>
      <div><div class="row wrap" style="gap:8px"><b>${esc(o.order_no)}</b>${statusBadge(o.status)}${payBadge(o)}</div>
        <div class="small">${o.items.map(i => `${esc(i.name)} × ${i.qty}`).join(", ")}</div>
        <div class="tiny muted">${o.order_type === "delivery" ? "🏫 Delivery" : "🛍️ Pickup"} · ${esc(when(o.scheduled_for))}</div></div>
      <div class="right"><div class="price">${money(o.total)}</div>
        ${active.includes(o) ? `<a class="btn sm mt" href="#/track/${o.id}">Track</a>`
          : `<button class="btn outline sm mt" data-reorder="${o.id}">Order again</button>`}</div></div>`;
    view.innerHTML = `<div class="page-head" style="margin-top:26px"><div><h1>My orders</h1><p>${orders.length} orders so far</p></div></div>
      ${active.length ? `<div class="section-title"><h2>In progress</h2><span class="line"></span></div>${active.map(card).join("")}` : ""}
      <div class="section-title"><h2>Past orders</h2><span class="line"></span></div>
      ${past.length ? past.map(card).join("") : `<div class="empty"><div class="big">🍽️</div>No past orders yet.</div>`}`;
    $$("[data-open]").forEach(c => c.addEventListener("click", e => { if (!e.target.closest("button,a")) location.hash = "#/track/" + c.dataset.open; }));
    $$("[data-reorder]").forEach(b => b.addEventListener("click", () => {
      const o = orders.find(x => x.id === Number(b.dataset.reorder));
      let added = 0, missing = [];
      o.items.forEach(i => {
        const it = i.menu_item_id && itemById(i.menu_item_id);
        if (it && it.stock > 0) { cart[it.id] = Math.min((cart[it.id] || 0) + i.qty, it.stock); added++; } else missing.push(i.name);
      });
      saveCart();
      if (missing.length) toast(`Not available now: ${missing.join(", ")}`, "info");
      if (added) location.hash = "#/cart";
    }));
  }

  // ---------------- tracking ----------------
  function stopPoll() { if (S.poll) { clearInterval(S.poll); S.poll = null; } }
  async function renderTrack(id) {
    stopPoll(); setActiveNav("orders"); updateCartUi();
    view.innerHTML = `<div class="loader"></div>`;
    let last = "";
    const draw = async () => {
      let o;
      try { o = (await api("GET", "/api/orders/" + id)).order; }
      catch (e) { stopPoll(); view.innerHTML = `<div class="card" style="margin-top:28px"><div class="empty"><div class="big">🤔</div>${esc(e.message)}<div class="mt"><a class="btn" href="#/orders">My orders</a></div></div></div>`; return; }
      const sig = o.status + o.updated_at + (o.rating || "");
      if (sig === last) return; last = sig;
      drawTrack(o);
      if (!["placed", "accepted", "preparing", "ready", "out_for_delivery"].includes(o.status)) stopPoll();
    };
    await draw();
    S.poll = setInterval(draw, 4000);
  }
  function drawTrack(o) {
    const steps = o.order_type === "delivery"
      ? ["placed", "accepted", "preparing", "ready", "out_for_delivery", "delivered"]
      : ["placed", "accepted", "preparing", "ready", "completed"];
    const labels = { placed: "Placed", accepted: "Accepted", preparing: "Preparing", ready: o.order_type === "delivery" ? "Packed" : "Ready", out_for_delivery: "On the way", delivered: "Delivered", completed: "Collected" };
    const idx = steps.indexOf(o.status);
    const stopped = o.status === "cancelled" || o.status === "rejected";
    const final = o.status === "delivered" || o.status === "completed";
    const pct = idx <= 0 ? 0 : (idx / (steps.length - 1)) * 100;
    const headline = {
      placed: "Waiting for the canteen to accept your order",
      accepted: "The canteen has accepted your order",
      preparing: "Your food is being prepared 👩‍🍳",
      ready: o.order_type === "delivery" ? "Packed and waiting for the delivery person" : "Ready! Collect it at the counter",
      out_for_delivery: `On the way to ${o.block}, room ${o.room}`,
      delivered: "Delivered. Enjoy your meal!",
      completed: "Collected. Enjoy your meal!",
      cancelled: "You cancelled this order",
      rejected: "The canteen couldn't take this order",
    }[o.status];
    view.innerHTML = `
      <div class="page-head" style="margin-top:26px"><div><a class="small" href="#/orders">← My orders</a><h1>${esc(o.order_no)}</h1>
        <p>${o.order_type === "delivery" ? "Classroom delivery" : "Counter pickup"} · ${esc(when(o.scheduled_for))} · ${esc(o.period || "")}</p></div>
        <div class="row">${statusBadge(o.status)}${payBadge(o)}</div></div>
      <div class="grid wide-left">
        <div class="col gap-lg">
          <div class="card">
            <h2 style="font-size:1.4rem">${esc(headline)}</h2>
            ${stopped ? `<div class="banner danger mt">${o.status === "rejected" ? "Reason: " + esc(o.reject_reason || "") : "This order was cancelled before preparation."}
               ${o.payment_status === "refunded" ? " Your UPI payment of " + money(o.total) + " is refunded." : ""}</div>`
              : `<div class="stepper"><div class="bar" style="width:calc((100% - 44px) * ${pct / 100})"></div>
                ${steps.map((s, i) => `<div class="step ${i < idx || final ? "done" : i === idx ? "current" : ""}"><div class="dot">${i < idx || final ? "✓" : (STATUS[s] || {}).icon}</div><div class="lb">${labels[s]}</div></div>`).join("")}</div>
                <p class="muted small center">${final ? "Thank you for ordering with Anna Adarsh College for Women." : `Expected ${o.order_type === "delivery" ? "delivery" : "ready"} by ${esc(fmtTime(o.scheduled_for))}. This page updates by itself.`}</p>`}
          </div>
          <div class="card"><h3>Items</h3>
            ${o.items.map(i => `<div class="cart-line"><div class="em" style="background:var(--plum-soft)">${esc(i.emoji || "🍽️")}</div>
              <div class="grow"><div class="row" style="gap:6px">${vegDot(i.is_veg)}<b>${esc(i.name)}</b></div><div class="muted small">${money(i.price)} × ${i.qty}</div></div>
              <b>${money(i.price * i.qty)}</b></div>`).join("")}
            <div class="summary-row mt"><span>Item total</span><span>${money(o.subtotal)}</span></div>
            <div class="summary-row"><span>Delivery fee</span><span>${o.delivery_fee ? money(o.delivery_fee) : "Free"}</span></div>
            <div class="summary-row total"><span>Total</span><span>${money(o.total)}</span></div>
            <div class="small muted">${o.payment_method === "upi" ? "Paid by UPI · ref " + esc(o.upi_ref || "") : (o.payment_status === "paid" ? "Paid in cash" : `Pay ${money(o.total)} in cash ${o.order_type === "delivery" ? "on delivery" : "at the counter"}`)}</div>
            ${o.instructions ? `<div class="banner warn mt small">📝 ${esc(o.instructions)}</div>` : ""}
          </div>
        </div>
        <div class="col gap-lg">
          ${!stopped && !final ? `<div class="otp-card"><div class="small bold">${o.order_type === "delivery" ? "Delivery OTP" : "Pickup code"}</div>
              <div class="code">${esc(o.otp)}</div><div class="tiny muted">Share this only when you receive your food.</div></div>` : ""}
          <div class="card"><h3>${o.order_type === "delivery" ? "Delivering to" : "Pickup at"}</h3>
            <div>${typeLabel(o)}</div>
            ${o.order_type === "delivery" ? `<div class="small muted mt">${o.delivery_name ? `🛵 ${esc(o.delivery_name)}${o.delivery_phone ? " · " + esc(o.delivery_phone) : ""}` : "A delivery person will be assigned soon."}</div>` : `<div class="small muted mt">Main canteen counter, ground floor</div>`}
          </div>
          ${final ? rateBlock(o) : ""}
          ${o.status === "placed" ? `<button class="btn outline block" id="cancelBtn" style="color:var(--danger)">Cancel order</button>` : ""}
          <div class="card"><h3>Activity</h3><ul class="timeline">
            ${o.events.map(e => `<li><div class="small bold">${esc((STATUS[e.status] || {}).label || e.status)}</div>
              <div class="tiny muted">${esc(fmtTime(e.created_at))}${e.note ? " · " + esc(e.note) : ""}</div></li>`).join("")}</ul></div>
        </div>
      </div>`;
    const cb = $("#cancelBtn");
    if (cb) cb.addEventListener("click", async () => {
      if (!(await confirmBox("Cancel this order?", o.payment_method === "upi" ? `Your ${money(o.total)} UPI payment will be refunded.` : "The canteen hasn't started on it yet.", "Yes, cancel", "danger"))) return;
      try { await api("POST", `/api/orders/${o.id}/cancel`, {}); toast("Order cancelled"); renderTrack(o.id); } catch (e) { fail(e); }
    });
    const stars = $("#stars");
    if (stars) {
      let val = 0;
      const paint = v => $$("span", stars).forEach((s, i) => s.classList.toggle("on", i < v));
      $$("span", stars).forEach((s, i) => {
        s.addEventListener("mouseenter", () => paint(i + 1));
        s.addEventListener("click", () => { val = i + 1; paint(val); });
      });
      stars.addEventListener("mouseleave", () => paint(val));
      $("#rateBtn").addEventListener("click", async () => {
        if (!val) return toast("Tap the stars to rate.", "error");
        try { await api("POST", `/api/orders/${o.id}/rate`, { rating: val, feedback: $("#fb").value }); toast("Thanks for your feedback!"); renderTrack(o.id); } catch (e) { fail(e); }
      });
    }
  }
  function rateBlock(o) {
    if (o.rating) return `<div class="card"><h3>Your rating</h3><div class="stars" style="cursor:default">${[1, 2, 3, 4, 5].map(i => `<span class="${i <= o.rating ? "on" : ""}">★</span>`).join("")}</div>
      ${o.feedback ? `<p class="small muted mt">“${esc(o.feedback)}”</p>` : ""}</div>`;
    return `<div class="card"><h3>How was it?</h3><div class="stars" id="stars">${"<span>★</span>".repeat(5)}</div>
      <textarea class="input mt" id="fb" maxlength="300" placeholder="Tell the canteen what you liked"></textarea>
      <button class="btn block mt" id="rateBtn">Submit rating</button></div>`;
  }

  // ---------------- profile ----------------
  async function renderProfile() {
    stopPoll(); setActiveNav("profile"); updateCartUi();
    view.innerHTML = `<div class="loader"></div>`;
    const [{ user }, { orders }, { classes }] = await Promise.all([api("GET", "/api/me"), api("GET", "/api/orders/mine"), api("GET", "/api/classes")]);
    const done = orders.filter(o => o.status === "delivered" || o.status === "completed");
    const spent = done.reduce((a, o) => a + o.total, 0);
    const fav = {};
    done.forEach(o => o.items.forEach(i => { fav[i.name] = (fav[i.name] || 0) + i.qty; }));
    const favItem = Object.entries(fav).sort((a, b) => b[1] - a[1])[0];
    view.innerHTML = `
      <div class="page-head" style="margin-top:26px"><div><h1>My profile</h1><p>${esc(user.roll_no || "")}${user.class_name ? " · " + esc(user.class_name) : ""}</p></div></div>
      <div class="grid cols-3 mb">
        <div class="kpi"><div class="lbl">Orders</div><div class="val">${orders.length}</div><div class="ic">🧾</div></div>
        <div class="kpi gold"><div class="lbl">Spent at the canteen</div><div class="val">${money(spent)}</div><div class="ic">💰</div></div>
        <div class="kpi green"><div class="lbl">Favourite</div><div class="val" style="font-size:1.1rem">${esc(favItem ? favItem[0] : "Not yet")}</div><div class="ic">❤️</div></div>
      </div>
      <div class="card" style="max-width:640px">
        <form id="profForm" class="form-grid">
          <div class="field full"><label>Full name</label><input class="input" name="name" value="${esc(user.name)}"></div>
          <div class="field"><label>Email</label><input class="input" value="${esc(user.email)}" disabled></div>
          <div class="field"><label>Mobile</label><input class="input" name="phone" value="${esc(user.phone || "")}" maxlength="10"></div>
          <div class="field full"><label>Class</label><select class="input" name="class_id">${user.class_id ? "" : `<option value="">Choose your class</option>`}${classes.map(c => `<option value="${c.id}" ${c.id === user.class_id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
            <div class="tiny muted">Your class sets your department, year and the default classroom for delivery.</div></div>
          <div class="field"><label>Department</label><input class="input" value="${esc(user.department || "")}" disabled></div>
          <div class="field"><label>Year</label><input class="input" value="${esc(user.year || "")}" disabled></div>
          <div class="full row"><button class="btn" type="submit">Save changes</button><button class="btn outline" type="button" id="pw2">Change password</button></div>
        </form>
      </div>`;
    $("#profForm").addEventListener("submit", async e => {
      e.preventDefault();
      try {
        const r = await api("PUT", "/api/me", Object.fromEntries(new FormData(e.target).entries()));
        ME.class_name = r.user.class_name; S.config = null; S.checkout.prefilled = false; toast("Profile saved"); renderProfile();
      } catch (err) { fail(err); }
    });
    $("#pw2").addEventListener("click", () => $("#pwBtn").click());
  }

  // ---------------- boot ----------------
  UI.initTopbar({ onNew: () => { const m = location.hash.match(/^#\/track\/(\d+)/); if (m) renderTrack(m[1]); } });
  const safe = fn => (...a) => fn(...a).catch(fail);
  router([
    [/^\/menu$/, safe(renderMenu)],
    [/^\/cart$/, safe(renderCartPage)],
    [/^\/orders$/, safe(renderOrders)],
    [/^\/track\/(\d+)$/, safe(renderTrack)],
    [/^\/profile$/, safe(renderProfile)],
  ], "/menu");
})();

/* Sales dashboard: live order board, today's orders, products & stock, kitchen summary. */
(function () {
  "use strict";
  const { $, $$, esc, api, money, fmtTime, when, ago, parseTs, STATUS, statusBadge, payBadge, vegDot, typeLabel, 
          toast, fail, modal, confirmBox, router, setActiveNav, beep } = UI;
  const view = $("#view");
  const S = { poll: null, seen: null, filter: "all", menuQ: "", menuCat: "all", riders: [] };
  const soundOn = () => $("#soundToggle").checked;

  function stopPoll() { if (S.poll) { clearInterval(S.poll); S.poll = null; } }

  // ---------------- side stats ----------------
  async function loadStats() {
    try {
      const s = await api("GET", "/api/staff/summary");
      $("#sideStats").innerHTML = `
        <div class="summary-row"><span>Orders today</span><b>${s.today_orders}</b></div>
        <div class="summary-row"><span>Collected today</span><b>${money(s.today_revenue)}</b></div>
        <div class="summary-row"><span>Active now</span><b>${s.active}</b></div>
        <div class="summary-row"><span>Cash to collect</span><b>${money(s.pending_cash)}</b></div>
        ${s.low_stock.length ? `<div class="banner danger small mt" style="padding:8px 10px">⚠️ ${s.low_stock.length} item${s.low_stock.length > 1 ? "s" : ""} low on stock</div>` : ""}`;
      const c = $("#liveCount"); c.textContent = s.active; c.classList.toggle("hidden", !s.active);
      return s;
    } catch (e) { return null; }
  }

  // ---------------- order detail ----------------
  function orderDetail(o) {
    modal({
      title: `Order ${o.order_no}`, wide: true,
      body: `<div class="row wrap mb">${statusBadge(o.status)}${payBadge(o)}<span class="tag">${o.order_type === "delivery" ? "Classroom delivery" : "Counter pickup"}</span></div>
        <div class="grid cols-2">
          <div><div class="small muted">Customer</div><b>${esc(o.student_name)}</b><div class="small">${o.class_name ? `<span class="class-pill">🎓 ${esc(o.class_name)}</span>` : esc(o.student_department || "")}${o.student_roll ? ` · ${esc(o.student_roll)}` : ""}</div>
            <div class="small">📞 ${esc(o.student_phone || "Not given")}</div></div>
          <div><div class="small muted">${o.order_type === "delivery" ? "Deliver to" : "Pickup"}</div><div>${typeLabel(o)}</div>
            <div class="small">⏰ ${esc(when(o.scheduled_for))} · ${esc(o.period || "")}</div>
            ${o.delivery_name ? `<div class="small">🛵 ${esc(o.delivery_name)}</div>` : ""}</div>
        </div>
        <table class="table mt"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th style="text-align:right">Amount</th></tr></thead><tbody>
          ${o.items.map(i => `<tr><td>${vegDot(i.is_veg)} ${esc(i.emoji || "")} ${esc(i.name)}</td><td>${i.qty}</td><td>${money(i.price)}</td><td style="text-align:right">${money(i.qty * i.price)}</td></tr>`).join("")}
          ${o.delivery_fee ? `<tr><td colspan="3">Delivery fee</td><td style="text-align:right">${money(o.delivery_fee)}</td></tr>` : ""}
          <tr><td colspan="3"><b>Total</b></td><td style="text-align:right"><b>${money(o.total)}</b></td></tr></tbody></table>
        ${o.instructions ? `<div class="banner warn mt">📝 ${esc(o.instructions)}</div>` : ""}
        ${o.reject_reason ? `<div class="banner danger mt">Rejected: ${esc(o.reject_reason)}</div>` : ""}
        ${o.rating ? `<div class="mt">Rating: ${"★".repeat(o.rating)}${"☆".repeat(5 - o.rating)} ${o.feedback ? "· “" + esc(o.feedback) + "”" : ""}</div>` : ""}
        <h4 class="mt">Activity</h4><ul class="timeline">${o.events.map(e => `<li><div class="small bold">${esc((STATUS[e.status] || {}).label || e.status)}${e.actor_name ? " · " + esc(e.actor_name) : ""}</div>
          <div class="tiny muted">${esc(fmtTime(e.created_at))}${e.note ? " · " + esc(e.note) : ""}</div></li>`).join("")}</ul>`,
    });
  }

  // ---------------- actions ----------------
  async function setStatus(o, status, extra) {
    await api("POST", `/api/staff/orders/${o.id}/status`, Object.assign({ status }, extra || {}));
    toast(`${o.order_no} · ${(STATUS[status] || {}).label}`);
  }
  function rejectOrder(o) {
    const reasons = ["Item sold out", "Kitchen closing early", "Too many orders for this slot", "Duplicate order"];
    modal({
      title: `Reject ${o.order_no}?`,
      body: `<p class="small muted">The customer is told the reason${o.payment_status === "paid" ? ` and the ${money(o.total)} UPI payment is marked refunded` : ""}. Stock goes back to the menu.</p>
        <div class="chips">${reasons.map(r => `<button class="chip" data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div>
        <div class="field"><label>Reason</label><input class="input" id="rejReason" maxlength="150" placeholder="Tell the customer why"></div>`,
      onOpen: root => $$("[data-r]", root).forEach(b => b.addEventListener("click", () => { $("#rejReason", root).value = b.dataset.r; })),
      actions: [{ label: "Go back", cls: "outline" }, {
        label: "Reject order", cls: "danger", onClick: async ({ root }) => {
          await setStatus(o, "rejected", { reason: $("#rejReason", root).value }); refresh();
        }
      }]
    });
  }
  async function assignRider(o) {
    const { people } = await api("GET", "/api/staff/delivery-staff");
    if (!people.length) return toast("No active delivery staff. Ask the admin to add one.", "error");
    modal({
      title: `Delivery person for ${o.order_no}`,
      body: `<p class="small muted">${typeLabel(o)} · ${esc(when(o.scheduled_for))}</p>
        <div class="col">${people.map((p, i) => `<label class="option-card" style="display:flex;gap:12px;align-items:center;text-align:left">
          <input type="radio" name="rider" value="${p.id}" ${(o.delivery_staff_id ? p.id === o.delivery_staff_id : i === 0) ? "checked" : ""}>
          <span class="avatar" style="width:34px;height:34px">${esc(UI.initials(p.name))}</span>
          <span class="grow"><b>${esc(p.name)}</b><div class="tiny muted">${esc(p.phone || "")}</div></span>
          <span class="tag">${p.active_orders} active</span></label>`).join("")}</div>
        <p class="tiny muted mt">The list is sorted by who has the fewest deliveries right now.</p>`,
      actions: [{ label: "Cancel", cls: "outline" }, {
        label: "Assign", onClick: async ({ root }) => {
          const sel = $("input[name=rider]:checked", root);
          const r = await api("POST", `/api/staff/orders/${o.id}/assign`, { delivery_staff_id: sel ? Number(sel.value) : "auto" });
          toast(`${o.order_no} assigned to ${r.order.delivery_name}`); refresh();
        }
      }]
    });
  }
  function handOver(o) {
    const cod = o.payment_method === "cod";
    modal({
      title: `Hand over ${o.order_no}`,
      body: `<p>Ask <b>${esc(o.student_name)}</b> for the 4-digit pickup code on her order screen.</p>
        <div class="otp-inputs">${[0, 1, 2, 3].map(i => `<input inputmode="numeric" maxlength="1" data-i="${i}" aria-label="Digit ${i + 1}">`).join("")}</div>
        ${cod ? `<label class="check banner warn"><input type="checkbox" id="cashOk"> I collected ${money(o.total)} in cash</label>` : `<div class="banner ok">Paid by UPI · nothing to collect</div>`}`,
      onOpen: root => wireOtp(root),
      actions: [{ label: "Cancel", cls: "outline" }, {
        label: "Hand over", cls: "success", onClick: async ({ root }) => {
          const code = $$(".otp-inputs input", root).map(i => i.value).join("");
          if (code.length !== 4) throw new Error("Enter all 4 digits of the pickup code.");
          await api("POST", `/api/staff/orders/${o.id}/complete`, { code, cash_collected: cod ? $("#cashOk", root).checked : false });
          toast(`${o.order_no} handed over`, "", "Done"); refresh();
        }
      }]
    });
  }
  function wireOtp(root) {
    const ins = $$(".otp-inputs input", root);
    ins.forEach((inp, i) => {
      inp.addEventListener("input", () => { inp.value = inp.value.replace(/\D/g, "").slice(-1); if (inp.value && ins[i + 1]) ins[i + 1].focus(); });
      inp.addEventListener("keydown", e => { if (e.key === "Backspace" && !inp.value && ins[i - 1]) ins[i - 1].focus(); });
      inp.addEventListener("paste", e => {
        const t = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 4);
        if (t.length) { e.preventDefault(); t.split("").forEach((c, j) => { if (ins[j]) ins[j].value = c; }); (ins[t.length] || ins[3]).focus(); }
      });
    });
  }

  // ---------------- live board ----------------
  let refresh = () => {};
  async function renderLive() {
    stopPoll(); setActiveNav("live");
    view.innerHTML = `<div class="page-head"><div><h1>Live orders</h1><p id="liveSub">Orders move left to right as you work on them.</p></div>
      <div class="segmented" id="seg">${[["all", "All"], ["pickup", "🛍️ Pickup"], ["delivery", "🏫 Delivery"]].map(([k, l]) => `<button data-f="${k}" class="${S.filter === k ? "active" : ""}">${l}</button>`).join("")}</div></div>
      <div class="kanban" id="board"><div class="loader"></div></div>`;
    $$("#seg button").forEach(b => b.addEventListener("click", () => { S.filter = b.dataset.f; $$("#seg button").forEach(x => x.classList.toggle("active", x === b)); draw(); }));
    let orders = [], lastSig = "";
    const cols = [
      ["placed", "🧾 New"], ["accepted", "👍 Accepted"], ["preparing", "👩‍🍳 Preparing"], ["ready", "🛎️ Ready"], ["out_for_delivery", "🛵 On the way"],
    ];
    const draw = () => {
      const now = Date.now();
      const list = orders.filter(o => S.filter === "all" || o.order_type === S.filter);
      $("#board").innerHTML = cols.map(([st, label]) => {
        const os = list.filter(o => o.status === st);
        return `<div class="kcol"><h4>${label}<span class="n">${os.length}</span></h4>
          ${os.length ? os.map(o => card(o, now)).join("") : `<div class="empty tiny" style="padding:24px 6px">Nothing here</div>`}</div>`;
      }).join("");
      $$("[data-act]", $("#board")).forEach(b => b.addEventListener("click", async e => {
        e.stopPropagation();
        const o = orders.find(x => x.id === Number(b.dataset.id));
        const act = b.dataset.act;
        try {
          if (act === "reject") return rejectOrder(o);
          if (act === "assign") return assignRider(o);
          if (act === "handover") return handOver(o);
          b.disabled = true;
          await setStatus(o, act); load();
        } catch (err) { fail(err); b.disabled = false; }
      }));
      $$(".kcard", $("#board")).forEach(c => c.addEventListener("click", () => orderDetail(orders.find(x => x.id === Number(c.dataset.id)))));
    };
    const card = (o, now) => {
      const due = parseTs(o.scheduled_for).getTime();
      const late = due < now && ["placed", "accepted", "preparing"].includes(o.status);
      const mins = Math.round((due - now) / 60000);
      const dueTxt = mins > 0 ? `due in ${mins < 60 ? mins + " min" : Math.floor(mins / 60) + " h " + (mins % 60) + " min"}` : late ? `${-mins} min late` : "due now";
      const isNew = S.seen && !S.seen.has(o.id);
      const acts = [];
      if (o.status === "placed") acts.push(["accepted", "Accept", "sm success"], ["reject", "Reject", "sm outline"]);
      if (o.status === "accepted") acts.push(["preparing", "Start preparing", "sm"], ["reject", "Reject", "sm outline"]);
      if (o.status === "preparing") acts.push(["ready", "Mark ready", "sm saffron"]);
      if (o.status === "ready" && o.order_type === "pickup") acts.push(["handover", "Hand over", "sm success"]);
      if (o.order_type === "delivery" && ["placed", "accepted", "preparing", "ready"].includes(o.status))
        acts.push(["assign", o.delivery_staff_id ? "Change rider" : "Assign rider", "sm outline"]);
      if (o.status === "ready" && o.order_type === "delivery" && o.delivery_staff_id) acts.push(["out_for_delivery", "Sent out", "sm"]);
      return `<div class="kcard ${o.order_type === "delivery" ? "delivery" : ""} ${isNew ? "flash" : ""}" data-id="${o.id}">
        <div class="row" style="justify-content:space-between"><span class="no">${esc(o.order_no)}</span><span class="due ${late ? "late" : ""}">${esc(fmtTime(o.scheduled_for))} · ${dueTxt}</span></div>
        <div class="tiny muted">${esc(o.student_name)}${o.class_name ? ` · <span class="class-pill sm">${esc(o.class_name)}</span>` : ""}</div>
        <div class="small mt" style="margin-top:4px">${typeLabel(o)}</div>
        <ul>${o.items.map(i => `<li>${vegDot(i.is_veg)}<b>${i.qty}×</b> ${esc(i.name)}</li>`).join("")}</ul>
        ${o.instructions ? `<div class="tiny" style="background:var(--warning-soft);padding:4px 8px;border-radius:8px">📝 ${esc(o.instructions)}</div>` : ""}
        <div class="row wrap" style="gap:6px;margin-top:6px">${payBadge(o)}<span class="tiny bold">${money(o.total)}</span>
          ${o.order_type === "delivery" ? `<span class="tiny muted">🛵 ${o.delivery_name ? esc(o.delivery_name) : "No rider yet"}</span>` : ""}</div>
        ${acts.length ? `<div class="acts">${acts.map(([a, l, c]) => `<button class="btn ${c}" data-act="${a}" data-id="${o.id}">${l}</button>`).join("")}</div>` : ""}
      </div>`;
    };
    const load = async () => {
      try {
        const r = await api("GET", "/api/staff/orders?scope=active");
        const sig = r.orders.map(o => o.id + o.status + o.updated_at).join("|");
        orders = r.orders;
        if (sig !== lastSig) { lastSig = sig; draw(); if (!S.seen) S.seen = new Set(); orders.forEach(o => S.seen.add(o.id)); }
        $("#liveSub").textContent = `${orders.length} active · refreshed ${fmtTime(new Date())}`;
      } catch (e) { /* keep last board */ }
    };
    refresh = () => { load(); loadStats(); };
    await load();
    S.poll = setInterval(() => { load(); }, 5000);
  }

  // ---------------- today's orders ----------------
  async function renderToday() {
    stopPoll(); setActiveNav("today");
    view.innerHTML = `<div class="loader"></div>`;
    const { orders } = await api("GET", "/api/staff/orders?scope=today");
    const done = orders.filter(o => o.status === "delivered" || o.status === "completed");
    refresh = renderToday;
    view.innerHTML = `<div class="page-head"><div><h1>Today's orders</h1><p>${orders.length} orders scheduled today · ${done.length} handed over · ${money(done.reduce((a, o) => a + o.total, 0))} collected</p></div>
      <input class="input" id="tq" placeholder="Search order, customer, class or room" style="max-width:280px"></div>
      <div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Time</th><th>Customer</th><th>Type</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
      <tbody id="tbody"></tbody></table></div></div>`;
    const draw = q => {
      q = (q || "").toLowerCase();
      const list = orders.filter(o => !q || (o.order_no + o.student_name + (o.class_name || "") + (o.room || "")).toLowerCase().includes(q));
      $("#tbody").innerHTML = list.length ? list.map(o => `<tr data-id="${o.id}" style="cursor:pointer">
        <td><b>${esc(o.order_no)}</b></td><td>${esc(fmtTime(o.scheduled_for))}</td><td>${esc(o.student_name)}<div class="tiny muted">${esc(o.class_name || o.student_department || "")}</div></td>
        <td class="small">${typeLabel(o)}</td><td class="small">${o.items.map(i => `${esc(i.name)} × ${i.qty}`).join(", ")}</td>
        <td><b>${money(o.total)}</b></td><td>${payBadge(o)}</td><td>${statusBadge(o.status)}</td></tr>`).join("")
        : `<tr><td colspan="8"><div class="empty">No orders match.</div></td></tr>`;
      $$("#tbody tr[data-id]").forEach(tr => tr.addEventListener("click", () => orderDetail(orders.find(o => o.id === Number(tr.dataset.id)))));
    };
    $("#tq").addEventListener("input", e => draw(e.target.value));
    draw("");
  }

  // ---------------- products & stock (dish editing is admin-only) ----------------
  async function renderMenu() {
    stopPoll(); setActiveNav("menu");
    refresh = renderMenu;
    await MenuManager.render(view, { canEdit: ME.role === "admin", onChange: loadStats });
  }

  // ---------------- kitchen summary ----------------
  async function renderPrep() {
    stopPoll(); setActiveNav("prep");
    view.innerHTML = `<div class="loader"></div>`;
    const draw = async () => {
      const s = await loadStats();
      if (!s) return;
      const total = s.to_prepare.reduce((a, x) => a + x.qty, 0);
      view.innerHTML = `<div class="page-head"><div><h1>Kitchen summary</h1><p>What to cook for the orders not yet ready · updates every 10 seconds</p></div></div>
        <div class="grid cols-4 mb">
          <div class="kpi"><div class="lbl">Orders today</div><div class="val">${s.today_orders}</div><div class="ic">🧾</div></div>
          <div class="kpi gold"><div class="lbl">Collected today</div><div class="val">${money(s.today_revenue)}</div><div class="ic">💰</div></div>
          <div class="kpi blue"><div class="lbl">Active orders</div><div class="val">${s.active}</div><div class="ic">🔥</div></div>
          <div class="kpi green"><div class="lbl">Cash still to collect</div><div class="val">${money(s.pending_cash)}</div><div class="ic">💵</div></div>
        </div>
        <div class="grid wide-left">
          <div class="card"><div class="card-title"><h3>To prepare</h3><span class="tag">${total} portions</span></div>
            ${s.to_prepare.length ? `<table class="table"><tbody>${s.to_prepare.map(x => `<tr><td class="em" style="width:44px">${esc(x.emoji || "🍽️")}</td><td>${vegDot(x.is_veg)} ${esc(x.name)}</td><td style="text-align:right;font-size:1.3rem"><b>${x.qty}</b></td></tr>`).join("")}</tbody></table>`
              : `<div class="empty"><div class="big">🎉</div>All caught up. Nothing waiting to be cooked.</div>`}</div>
          <div class="card"><div class="card-title"><h3>Low stock</h3><a class="small" href="#/menu">Manage →</a></div>
            ${s.low_stock.length ? s.low_stock.map(x => `<div class="summary-row"><span>${esc(x.emoji || "")} ${esc(x.name)}</span><b style="color:${x.stock ? "var(--warning)" : "var(--danger)"}">${x.stock ? x.stock + " left" : "Sold out"}</b></div>`).join("")
              : `<div class="muted small">Everything is well stocked.</div>`}</div>
        </div>`;
    };
    refresh = draw;
    await draw();
    S.poll = setInterval(draw, 10000);
  }

  // ---------------- boot ----------------
  const st = localStorage.getItem("aab_sound");
  if (st !== null) $("#soundToggle").checked = st === "1";
  $("#soundToggle").addEventListener("change", e => localStorage.setItem("aab_sound", e.target.checked ? "1" : "0"));
  UI.initTopbar({ onNew: fresh => { if (soundOn() && fresh.some(n => /^New order|cancelled/.test(n.title))) beep(); refresh(); loadStats(); } });
  loadStats(); setInterval(loadStats, 15000);
  const safe = fn => (...a) => fn(...a).catch(fail);
  router([[/^\/live$/, safe(renderLive)], [/^\/today$/, safe(renderToday)], [/^\/menu$/, safe(renderMenu)], [/^\/prep$/, safe(renderPrep)]], "/live");
})();

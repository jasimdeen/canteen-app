/* Admin panel: dashboard & reports, all orders with CSV export, classes, menu & categories,
   users and roles, branding and canteen settings. Admins can change everything here. */
(function () {
  "use strict";
  const { $, $$, esc, api, money, fmtTime, fmtDate, when, STATUS, statusBadge, payBadge, vegDot, typeLabel,
          toast, fail, modal, confirmBox, router, setActiveNav, barChart, donut, hbars } = UI;
  const view = $("#view");
  const S = { days: 14, of: { q: "", status: "", type: "", payment: "", from: "", to: "", class: "" }, role: "", uq: "", uclass: "", classes: null };
  const ROLE_LABEL = { admin: "Admin", sales: "Sales", delivery: "Delivery", customer: "Customer" };
  const ROLE_HINT = { admin: "Full control of the app", sales: "Counter: incoming orders, products and stock", delivery: "Classroom deliveries assigned to them", customer: "Browses the menu and orders food" };
  const roleBadge = r => `<span class="role-badge r-${esc(r)}">${esc(ROLE_LABEL[r] || r)}</span>`;
  async function classList(force) {
    if (!S.classes || force) S.classes = (await api("GET", "/api/admin/classes")).classes;
    return S.classes;
  }

  // ---------------- dashboard ----------------
  async function renderDash() {
    setActiveNav("dash");
    view.innerHTML = `<div class="loader"></div>`;
    const r = await api("GET", "/api/admin/reports?days=" + S.days);
    const k = r.kpis;
    const cancelRate = k.all_orders ? Math.round(k.cancelled / k.all_orders * 100) : 0;
    view.innerHTML = `<div class="page-head"><div><h1>Dashboard</h1><p>Sales and service for the last ${r.days} days · completed orders only</p></div>
      <div class="segmented" id="range">${[7, 14, 30].map(d => `<button data-d="${d}" class="${S.days === d ? "active" : ""}">${d} days</button>`).join("")}</div></div>
      <div class="grid cols-4 mb">
        <div class="kpi"><div class="lbl">Revenue</div><div class="val">${money(k.revenue)}</div><div class="sub">${k.orders} completed orders</div><div class="ic">💰</div></div>
        <div class="kpi gold"><div class="lbl">Average order</div><div class="val">${money(k.avg_order)}</div><div class="sub">${k.customers} customers · ${k.classes} classes</div><div class="ic">🧾</div></div>
        <div class="kpi green"><div class="lbl">Average rating</div><div class="val">${k.rating ? k.rating.toFixed(1) + " ★" : "No ratings"}</div><div class="sub">${k.ratings} ratings</div><div class="ic">⭐</div></div>
        <div class="kpi blue"><div class="lbl">Today</div><div class="val">${k.today_orders} orders</div><div class="sub">${money(k.today_revenue)} collected · ${k.active_now} active now</div><div class="ic">📅</div></div>
      </div>
      ${cancelRate >= 10 ? `<div class="banner warn">${cancelRate}% of orders in this period were cancelled or rejected (${k.cancelled} of ${k.all_orders}).</div>` : ""}
      <div class="grid cols-2 mb">
        <div class="card"><div class="card-title"><h3>Revenue per day</h3></div><div id="cRev"></div></div>
        <div class="card"><div class="card-title"><h3>Orders per day</h3></div><div id="cOrd"></div></div>
      </div>
      <div class="grid cols-3 mb">
        <div class="card"><h3>Pickup vs delivery</h3><div id="cType" class="mt"></div></div>
        <div class="card"><h3>Payment method</h3><div id="cPay" class="mt"></div></div>
        <div class="card"><h3>Sales by category</h3><div id="cCat" class="mt"></div></div>
      </div>
      <div class="grid cols-2 mb">
        <div class="card"><div class="card-title"><h3>Busiest times</h3><span class="tiny muted">orders by scheduled hour</span></div><div id="cPeak"></div></div>
        <div class="card"><h3>Top dishes</h3><div id="cTop" class="mt"></div></div>
      </div>
      <div class="grid cols-3">
        <div class="card"><h3>Deliveries by block</h3><div id="cBlock" class="mt"></div></div>
        <div class="card"><h3>Orders by class</h3><div id="cDept" class="mt"></div></div>
        <div class="card"><h3>Latest feedback</h3><div id="fb" class="mt"></div></div>
      </div>`;
    $$("#range button").forEach(b => b.addEventListener("click", () => { S.days = Number(b.dataset.d); renderDash().catch(fail); }));
    const short = v => v >= 1000 ? "₹" + (v / 1000).toFixed(v >= 10000 ? 0 : 1) + "k" : "₹" + Math.round(v);
    barChart($("#cRev"), r.series.map(s => ({ label: s.label, value: s.revenue })), { fmt: money, axisFmt: short, label: "Revenue per day" });
    barChart($("#cOrd"), r.series.map(s => ({ label: s.label, value: s.orders })), { color: "#f2a541", label: "Orders per day" });
    const typeName = { pickup: "Counter pickup", delivery: "Classroom delivery" };
    const sumType = r.by_type.reduce((a, x) => a + x.value, 0);
    donut($("#cType"), r.by_type.map(x => ({ name: typeName[x.name] || x.name, value: x.value })), { center: String(sumType), centerSub: "orders" });
    donut($("#cPay"), r.by_payment.map(x => ({ name: x.name === "COD" ? "Cash" : x.name, value: Math.round(x.value) })), { fmt: money, center: short(r.by_payment.reduce((a, x) => a + x.value, 0)), centerSub: "revenue" });
    donut($("#cCat"), r.by_category.map(x => ({ name: x.name, value: Math.round(x.revenue) })), { fmt: money, center: String(r.by_category.length), centerSub: "categories" });
    barChart($("#cPeak"), r.peak_hours, { color: "#b2467a", label: "Orders by hour", height: 220 });
    $("#cTop").innerHTML = r.top_items.length ? `<table class="table"><thead><tr><th>Dish</th><th>Sold</th><th style="text-align:right">Revenue</th></tr></thead><tbody>
      ${r.top_items.map((t, i) => `<tr><td>${i + 1}. ${esc(t.emoji || "")} ${esc(t.name)}</td><td>${t.qty}</td><td style="text-align:right">${money(t.revenue)}</td></tr>`).join("")}</tbody></table>` : `<div class="muted small">No sales yet</div>`;
    hbars($("#cBlock"), r.by_block);
    hbars($("#cDept"), (r.by_class && r.by_class.length) ? r.by_class : r.by_department);
    $("#fb").innerHTML = r.recent_feedback.length ? r.recent_feedback.map(f => `<div style="padding:8px 0;border-bottom:1px solid var(--line)">
      <div class="row" style="justify-content:space-between"><b class="small">${esc(f.student)}</b><span style="color:var(--saffron)">${"★".repeat(f.rating)}<span style="color:var(--line)">${"★".repeat(5 - f.rating)}</span></span></div>
      <div class="small muted">${f.feedback ? "“" + esc(f.feedback) + "”" : "No comment"} · ${esc(f.order_no)}</div></div>`).join("") : `<div class="muted small">No ratings yet</div>`;
  }

  // ---------------- orders ----------------
  const qs = () => new URLSearchParams(Object.entries(S.of).filter(([, v]) => v)).toString();
  async function renderOrders() {
    setActiveNav("orders");
    const f = S.of;
    const classes = await classList();
    view.innerHTML = `<div class="page-head"><div><h1>Orders</h1><p id="oSub">Loading…</p></div><a class="btn outline" id="csv" href="#">⬇ Export CSV</a></div>
      <div class="card mb"><form class="form-grid filters" id="of" onsubmit="return false">
        <div class="field"><label>Search</label><input class="input" name="q" value="${esc(f.q)}" placeholder="Order no, customer, class or room"></div>
        <div class="field"><label>Status</label><select class="input" name="status"><option value="">All</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${f.status === k ? "selected" : ""}>${v.label}</option>`).join("")}</select></div>
        <div class="field"><label>Type</label><select class="input" name="type"><option value="">All</option><option value="pickup" ${f.type === "pickup" ? "selected" : ""}>Pickup</option><option value="delivery" ${f.type === "delivery" ? "selected" : ""}>Delivery</option></select></div>
        <div class="field"><label>Payment</label><select class="input" name="payment"><option value="">All</option><option value="upi" ${f.payment === "upi" ? "selected" : ""}>UPI</option><option value="cod" ${f.payment === "cod" ? "selected" : ""}>Cash</option></select></div>
        <div class="field"><label>Class</label><select class="input" name="class"><option value="">All classes</option>${classes.map(c => `<option ${f.class === c.name ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
        <div class="field"><label>From</label><input class="input" type="date" name="from" value="${esc(f.from)}"></div>
        <div class="field"><label>To</label><input class="input" type="date" name="to" value="${esc(f.to)}"></div>
      </form></div>
      <div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Scheduled</th><th>Customer</th><th>Type</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Rating</th></tr></thead><tbody id="ob"><tr><td colspan="9"><div class="loader"></div></td></tr></tbody></table></div></div>`;
    let orders = [], timer;
    const load = async () => {
      const r = await api("GET", "/api/admin/orders?" + qs());
      orders = r.orders;
      const rev = orders.filter(o => o.status === "delivered" || o.status === "completed").reduce((a, o) => a + o.total, 0);
      $("#oSub").textContent = `${orders.length}${orders.length >= 300 ? "+ (showing latest 300; export CSV for all)" : ""} orders · ${money(rev)} from completed orders`;
      $("#csv").href = "/api/admin/orders.csv?" + qs();
      $("#ob").innerHTML = orders.length ? orders.map(o => `<tr data-id="${o.id}" style="cursor:pointer"><td><b>${esc(o.order_no)}</b></td>
        <td class="small">${esc(fmtDate(o.scheduled_for))}, ${esc(fmtTime(o.scheduled_for))}</td><td>${esc(o.student_name)}<div class="tiny muted">${esc(o.class_name || o.student_department || "")}</div></td>
        <td class="small">${o.order_type === "delivery" ? "🏫 " + esc(o.block) + " · " + esc(o.room) : "🛍️ Pickup"}</td>
        <td class="small">${o.item_count} item${o.item_count > 1 ? "s" : ""}</td><td><b>${money(o.total)}</b></td><td>${payBadge(o)}</td><td>${statusBadge(o.status)}</td>
        <td>${o.rating ? `<span style="color:var(--saffron)">${"★".repeat(o.rating)}</span>` : ""}</td></tr>`).join("")
        : `<tr><td colspan="9"><div class="empty">No orders match these filters.</div></td></tr>`;
      $$("#ob tr[data-id]").forEach(tr => tr.addEventListener("click", () => orderDetail(orders.find(o => o.id === Number(tr.dataset.id)))));
    };
    $("#of").addEventListener("input", e => {
      S.of[e.target.name] = e.target.value;
      clearTimeout(timer); timer = setTimeout(() => load().catch(fail), e.target.name === "q" ? 300 : 0);
    });
    await load();
  }
  function orderDetail(o) {
    modal({
      title: `Order ${o.order_no}`, wide: true,
      body: `<div class="row wrap mb">${statusBadge(o.status)}${payBadge(o)}<span class="tag">${o.order_type === "delivery" ? "Classroom delivery" : "Counter pickup"}</span></div>
        <div class="grid cols-2">
          <div><div class="small muted">Customer</div><b>${esc(o.student_name)}</b>${o.class_name ? ` <span class="class-pill sm">${esc(o.class_name)}</span>` : ""}<div class="small">${esc(o.student_roll || "")} ${esc(o.student_department || "")}</div><div class="small">📞 ${esc(o.student_phone || "Not given")}</div></div>
          <div><div class="small muted">Scheduled</div><div>${esc(when(o.scheduled_for))} · ${esc(o.period || "")}</div><div class="small">${typeLabel(o)}</div>
            ${o.delivery_name ? `<div class="small">🛵 ${esc(o.delivery_name)}</div>` : ""}<div class="small muted">Placed ${esc(fmtDate(o.created_at))}, ${esc(fmtTime(o.created_at))}</div></div>
        </div>
        <table class="table mt"><tbody>${o.items.map(i => `<tr><td>${vegDot(i.is_veg)} ${esc(i.name)}</td><td>${i.qty} × ${money(i.price)}</td><td style="text-align:right">${money(i.qty * i.price)}</td></tr>`).join("")}
          ${o.delivery_fee ? `<tr><td colspan="2">Delivery fee</td><td style="text-align:right">${money(o.delivery_fee)}</td></tr>` : ""}
          <tr><td colspan="2"><b>Total</b>${o.upi_ref ? ` <span class="tiny muted">UPI ref ${esc(o.upi_ref)}</span>` : ""}</td><td style="text-align:right"><b>${money(o.total)}</b></td></tr></tbody></table>
        ${o.instructions ? `<div class="banner warn mt">📝 ${esc(o.instructions)}</div>` : ""}
        ${o.reject_reason ? `<div class="banner danger mt">Rejected: ${esc(o.reject_reason)}</div>` : ""}
        ${o.rating ? `<div class="mt">Rating: <span style="color:var(--saffron)">${"★".repeat(o.rating)}</span> ${o.feedback ? "“" + esc(o.feedback) + "”" : ""}</div>` : ""}
        <h4 class="mt">Activity</h4><ul class="timeline">${o.events.map(e => `<li><div class="small bold">${esc((STATUS[e.status] || {}).label || e.status)}${e.actor_name ? " · " + esc(e.actor_name) : ""}</div>
          <div class="tiny muted">${esc(fmtDate(e.created_at))}, ${esc(fmtTime(e.created_at))}${e.note ? " · " + esc(e.note) : ""}</div></li>`).join("")}</ul>`
    });
  }

  // ---------------- users ----------------
  async function renderUsers() {
    setActiveNav("users");
    view.innerHTML = `<div class="loader"></div>`;
    const params = new URLSearchParams();
    if (S.role) params.set("role", S.role); if (S.uq) params.set("q", S.uq); if (S.uclass) params.set("class_id", S.uclass);
    const { users, counts, classes } = await api("GET", "/api/admin/users?" + params);
    const all = Object.values(counts).reduce((a, b) => a + b, 0);
    const tabs = [["", "All", all], ["admin", "Admins", counts.admin || 0], ["sales", "Sales", counts.sales || 0], ["delivery", "Delivery", counts.delivery || 0], ["customer", "Customers", counts.customer || 0]];
    view.innerHTML = `<div class="page-head"><div><div class="eyebrow">People</div><h1>Users &amp; roles</h1><p>${all} accounts · ${counts.customer || 0} customers · ${(counts.sales || 0) + (counts.delivery || 0) + (counts.admin || 0)} staff</p></div>
      <button class="btn" id="addUser">+ Add user</button></div>
      <div class="grid cols-4 mb role-cards">${["admin", "sales", "delivery", "customer"].map(r => `<button class="role-card r-${r} ${S.role === r ? "active" : ""}" data-r="${r}"><span class="n">${counts[r] || 0}</span><b>${ROLE_LABEL[r]}</b><span class="tiny">${ROLE_HINT[r]}</span></button>`).join("")}</div>
      <div class="toolbar"><div class="segmented" id="roles">${tabs.map(([k, l, n]) => `<button data-r="${k}" class="${S.role === k ? "active" : ""}">${l} <span class="count">${n}</span></button>`).join("")}</div>
        <select class="input" id="ucls" style="max-width:220px" aria-label="Filter by class"><option value="">All classes</option>${classes.map(c => `<option value="${c.id}" ${String(S.uclass) === String(c.id) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
        <div class="search"><input class="input" id="uq" placeholder="Search name, email or roll number" value="${esc(S.uq)}"></div></div>
      <div class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Role</th><th>Class</th><th>Contact</th><th>Orders</th><th>Spent</th><th>Active</th><th></th></tr></thead><tbody>
      ${users.map(u => `<tr data-id="${u.id}"><td><div class="row" style="gap:10px;flex-wrap:nowrap"><span class="avatar r-${esc(u.role)}" style="width:36px;height:36px">${esc(UI.initials(u.name))}</span><div><b>${esc(u.name)}</b><div class="tiny muted">${esc(u.roll_no || "")}</div></div></div></td>
        <td>${roleBadge(u.role)}</td>
        <td class="small">${u.role === "customer" ? (u.class_name ? `<span class="class-pill sm">${esc(u.class_name)}</span>` : `<span class="muted">No class</span>`) : `<span class="muted">Staff</span>`}</td>
        <td class="small">${esc(u.email)}<div class="tiny muted">${esc(u.phone || "")}</div></td>
        <td>${u.role === "customer" ? u.order_count : ""}</td><td>${u.role === "customer" ? money(u.spent) : ""}</td>
        <td><label class="switch"><input type="checkbox" data-active ${u.active ? "checked" : ""} ${u.id === ME.id ? "disabled title='This is you'" : ""}><span></span></label></td>
        <td><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn ghost sm" data-edit>Edit</button><button class="btn ghost sm" data-pw>Reset password</button></div></td></tr>`).join("")
        || `<tr><td colspan="8"><div class="empty">No users match.</div></td></tr>`}</tbody></table></div></div>`;
    const setRole = r => { S.role = r; renderUsers().catch(fail); };
    $$("#roles button").forEach(b => b.addEventListener("click", () => setRole(b.dataset.r)));
    $$(".role-card").forEach(b => b.addEventListener("click", () => setRole(S.role === b.dataset.r ? "" : b.dataset.r)));
    $("#ucls").addEventListener("change", e => { S.uclass = e.target.value; renderUsers().catch(fail); });
    let t; $("#uq").addEventListener("input", e => { S.uq = e.target.value; clearTimeout(t); t = setTimeout(() => renderUsers().then(() => { const i = $("#uq"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }).catch(fail), 350); });
    $("#addUser").addEventListener("click", () => userForm(null, classes));
    $$("tr[data-id]").forEach(tr => {
      const u = users.find(x => x.id === Number(tr.dataset.id));
      $("[data-active]", tr).addEventListener("change", async e => {
        try { await api("PUT", `/api/admin/users/${u.id}`, { active: e.target.checked ? 1 : 0 }); toast(`${u.name} ${e.target.checked ? "can log in again" : "is deactivated"}`); }
        catch (err) { fail(err); e.target.checked = !e.target.checked; }
      });
      $("[data-edit]", tr).addEventListener("click", () => userForm(u, classes));
      $("[data-pw]", tr).addEventListener("click", () => modal({
        title: `Reset password for ${u.name}`,
        body: `<div class="field"><label>New password (min 6 characters)</label><input class="input" id="np" type="text" value=""></div><p class="tiny muted">Share it with them in person. They can change it later from their account menu.</p>`,
        actions: [{ label: "Cancel", cls: "outline" }, { label: "Set password", onClick: async ({ root }) => { await api("PUT", `/api/admin/users/${u.id}`, { password: $("#np", root).value }); toast("Password updated"); } }]
      }));
    });
  }
  function userForm(u, classes) {
    const v = u || { name: "", email: "", phone: "", role: S.role || "customer", class_id: S.uclass || "", roll_no: "" };
    const self = u && u.id === ME.id;
    modal({
      title: u ? `Edit ${u.name}` : "Add a user",
      body: `<form class="form-grid" id="uf" onsubmit="return false">
        <div class="field full"><label>Role</label><div class="role-pick" id="rp">${Object.keys(ROLE_LABEL).map(k => `<label class="role-opt r-${k}"><input type="radio" name="role" value="${k}" ${v.role === k ? "checked" : ""} ${self ? "disabled" : ""}><b>${ROLE_LABEL[k]}</b><span class="tiny">${ROLE_HINT[k]}</span></label>`).join("")}</div></div>
        <div class="field full"><label>Full name</label><input class="input" name="name" value="${esc(v.name)}"></div>
        <div class="field"><label>Email (login)</label><input class="input" name="email" type="email" value="${esc(v.email)}"></div>
        <div class="field"><label>Mobile (10 digits)</label><input class="input" name="phone" maxlength="10" value="${esc(v.phone || "")}"></div>
        <div class="field cust-only"><label>Class</label><select class="input" name="class_id"><option value="">No class</option>${classes.filter(c => c.active || String(c.id) === String(v.class_id)).map(c => `<option value="${c.id}" ${String(v.class_id) === String(c.id) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
        <div class="field cust-only"><label>Roll number</label><input class="input" name="roll_no" value="${esc(v.roll_no || "")}" placeholder="Optional"></div>
        ${u ? "" : `<div class="field full"><label>Password</label><input class="input" name="password" type="text" placeholder="At least 6 characters"></div>`}
      </form>`,
      actions: [{ label: "Cancel", cls: "outline" }, {
        label: u ? "Save" : "Create account", onClick: async ({ root }) => {
          const d = Object.fromEntries(new FormData($("#uf", root)).entries());
          if (self) delete d.role;
          if (d.role && d.role !== "customer") { delete d.class_id; delete d.roll_no; }
          if (u) await api("PUT", `/api/admin/users/${u.id}`, d); else await api("POST", "/api/admin/users", d);
          toast(u ? "User updated" : "Account created"); renderUsers().catch(fail);
        }
      }]
    });
    const sync = () => {
      const r = ($("#rp input:checked") || {}).value || v.role;
      $$("#uf .cust-only").forEach(el => { el.style.display = r === "customer" ? "" : "none"; });
      $$("#rp .role-opt").forEach(l => l.classList.toggle("active", $("input", l).checked));
    };
    $$("#rp input").forEach(i => i.addEventListener("change", sync)); sync();
  }

  // ---------------- classes ----------------
  async function renderClasses() {
    setActiveNav("classes");
    view.innerHTML = `<div class="loader"></div>`;
    const { classes, locations } = await api("GET", "/api/admin/classes");
    S.classes = classes;
    const active = classes.filter(c => c.active).length;
    const members = classes.reduce((a, c) => a + c.members, 0);
    view.innerHTML = `<div class="page-head"><div><div class="eyebrow">College</div><h1>Classes</h1><p>${classes.length} classes · ${active} open for sign-up · ${members} customers placed in a class</p></div>
      <button class="btn" id="addClass">+ Add class</button></div>
      <div class="banner info mb">Customers pick their class when they sign up. Their classroom is filled in for delivery, and reports group orders by class. Only admins can change this list.</div>
      ${classes.length ? `<div class="class-grid">${classes.map(c => `<div class="class-card ${c.active ? "" : "off"}" data-id="${c.id}">
          <div class="row" style="justify-content:space-between;align-items:flex-start"><div><div class="eyebrow">${esc(c.department || "Department not set")}</div><h3>${esc(c.name)}</h3></div>
            <label class="switch" title="Open for sign-up"><input type="checkbox" data-act ${c.active ? "checked" : ""}><span></span></label></div>
          <div class="small muted mt">${c.block ? `🏫 ${esc(c.block)}${c.floor !== "" && c.floor != null ? " · Floor " + esc(c.floor) : ""}${c.room ? " · Room " + esc(c.room) : ""}` : "No classroom set"}</div>
          <div class="class-stats"><div><b>${c.members}</b><span>customers</span></div><div><b>${c.orders}</b><span>orders</span></div><div><b>${esc(c.year || "–")}</b><span>year</span></div></div>
          <div class="row" style="gap:6px"><button class="btn ghost sm" data-edit>Edit</button><button class="btn ghost sm" data-people>View customers</button><span class="spacer"></span><button class="btn ghost sm danger-text" data-del ${c.members ? `disabled title="Move its customers to another class first"` : ""}>Delete</button></div>
        </div>`).join("")}</div>` : `<div class="card"><div class="empty">No classes yet. Add the first one, like “BCA 2nd Year”.</div></div>`}`;
    $("#addClass").addEventListener("click", () => classForm(null, locations));
    $$(".class-card").forEach(card => {
      const c = classes.find(x => x.id === Number(card.dataset.id));
      $("[data-act]", card).addEventListener("change", async e => {
        try { await api("PUT", `/api/admin/classes/${c.id}`, { active: e.target.checked ? 1 : 0 }); toast(e.target.checked ? `${c.name} is open for sign-up` : `${c.name} is hidden from sign-up`); renderClasses().catch(fail); }
        catch (err) { fail(err); e.target.checked = !e.target.checked; }
      });
      $("[data-edit]", card).addEventListener("click", () => classForm(c, locations));
      $("[data-people]", card).addEventListener("click", () => { S.role = "customer"; S.uclass = String(c.id); S.uq = ""; location.hash = "#/users"; });
      $("[data-del]", card).addEventListener("click", async () => {
        if (!(await confirmBox(`Delete ${c.name}?`, "This removes the class from the list. Past orders keep the class name.", "Delete class", "danger"))) return;
        try { await api("DELETE", `/api/admin/classes/${c.id}`); S.classes = null; toast("Class deleted"); renderClasses().catch(fail); } catch (e) { fail(e); }
      });
    });
  }
  function classForm(c, locations) {
    const v = c || { name: "", department: "", year: "", block: "", floor: "", room: "", active: 1 };
    const floorsOf = b => (locations.find(l => l.block === b) || { floors: 0 }).floors;
    modal({
      title: c ? `Edit ${c.name}` : "Add a class",
      body: `<form class="form-grid" id="cf" onsubmit="return false">
        <div class="field full"><label>Class name</label><input class="input" name="name" value="${esc(v.name)}" placeholder="e.g. BCA 2nd Year"></div>
        <div class="field"><label>Department</label><input class="input" name="department" value="${esc(v.department || "")}" placeholder="e.g. BCA"></div>
        <div class="field"><label>Year</label><input class="input" name="year" value="${esc(v.year || "")}" placeholder="e.g. 2nd Year" list="yearList"><datalist id="yearList"><option>1st Year</option><option>2nd Year</option><option>3rd Year</option><option>4th Year</option></datalist></div>
        <div class="field full"><div class="small bold">Classroom for delivery <span class="muted">(optional)</span></div></div>
        <div class="field"><label>Block</label><select class="input" name="block" id="cfb"><option value="">Not set</option>${locations.map(l => `<option ${v.block === l.block ? "selected" : ""}>${esc(l.block)}</option>`).join("")}</select></div>
        <div class="field"><label>Floor</label><select class="input" name="floor" id="cff"></select></div>
        <div class="field"><label>Room</label><input class="input" name="room" value="${esc(v.room || "")}" placeholder="e.g. 204"></div>
        <div class="field"><label class="check" style="margin-top:28px"><input type="checkbox" name="active" ${v.active ? "checked" : ""}> Open for sign-up</label></div>
      </form>`,
      actions: [{ label: "Cancel", cls: "outline" }, {
        label: c ? "Save class" : "Add class", onClick: async ({ root }) => {
          const d = Object.fromEntries(new FormData($("#cf", root)).entries());
          d.active = $("[name=active]", root).checked ? 1 : 0;
          if (c) await api("PUT", `/api/admin/classes/${c.id}`, d); else await api("POST", "/api/admin/classes", d);
          S.classes = null; toast(c ? "Class updated" : "Class added"); renderClasses().catch(fail);
        }
      }]
    });
    const fillFloors = () => {
      const n = floorsOf($("#cfb").value), cur = String(v.floor ?? "");
      $("#cff").innerHTML = `<option value="">Not set</option>` + Array.from({ length: n }, (_, i) => `<option value="${i}" ${cur === String(i) ? "selected" : ""}>${i === 0 ? "Ground" : "Floor " + i}</option>`).join("");
    };
    $("#cfb").addEventListener("change", () => { v.floor = ""; fillFloors(); }); fillFloors();
  }

  // ---------------- menu ----------------
  async function renderMenu() {
    setActiveNav("menu");
    await MenuManager.render(view, { canEdit: true });
  }

  // ---------------- settings ----------------
  async function renderSettings() {
    setActiveNav("settings");
    view.innerHTML = `<div class="loader"></div>`;
    const { settings: s, locations } = await api("GET", "/api/admin/settings");
    const days = s.working_days.split(",").map(Number);
    const dn = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    view.innerHTML = `<div class="page-head"><div><div class="eyebrow">Control room</div><h1>Settings</h1><p>Branding, opening hours, ordering rules, class periods and delivery blocks</p></div></div>
      <div class="card mb"><div class="card-title"><h3>Branding &amp; announcement</h3><span class="tiny muted">Shown on the login page, top bar and customer home</span></div>
        <form class="form-grid" id="bf" onsubmit="return false">
          <div class="field"><label>App name</label><input class="input" name="brand_name" maxlength="40" value="${esc(s.brand_name || "")}"></div>
          <div class="field"><label>Tagline</label><input class="input" name="tagline" maxlength="90" value="${esc(s.tagline || "")}"></div>
          <div class="field full"><label>Announcement for customers <span class="muted">(leave empty to hide)</span></label><input class="input" name="announcement" maxlength="200" value="${esc(s.announcement || "")}" placeholder="e.g. Special biryani every Friday at lunch"></div>
        </form><button class="btn mt" id="saveB">Save branding</button></div>
      <div class="grid cols-2 mb">
        <div class="card"><h3>Ordering</h3>
          <label class="check mt"><span class="switch"><input type="checkbox" id="sOpen" ${s.canteen_open === "1" ? "checked" : ""}><span></span></span> Canteen is taking orders</label>
          <label class="check mt"><span class="switch"><input type="checkbox" id="sDel" ${s.delivery_enabled === "1" ? "checked" : ""}><span></span></span> Classroom delivery is available</label>
          <form class="form-grid mt" id="sf" onsubmit="return false">
            <div class="field"><label>Opens at</label><input class="input" type="time" name="open_time" value="${esc(s.open_time)}"></div>
            <div class="field"><label>Closes at</label><input class="input" type="time" name="close_time" value="${esc(s.close_time)}"></div>
            <div class="field"><label>Delivery fee (₹)</label><input class="input" type="number" name="delivery_fee" min="0" value="${esc(s.delivery_fee)}"></div>
            <div class="field"><label>Slot length (minutes)</label><input class="input" type="number" name="slot_minutes" min="5" max="60" value="${esc(s.slot_minutes)}"></div>
            <div class="field"><label>Orders per slot</label><input class="input" type="number" name="slot_capacity" min="1" value="${esc(s.slot_capacity)}"></div>
            <div class="field"><label>Minimum notice (minutes)</label><input class="input" type="number" name="min_lead_minutes" min="0" value="${esc(s.min_lead_minutes)}"></div>
            <div class="field"><label>Max quantity per dish</label><input class="input" type="number" name="max_qty_per_item" min="1" max="50" value="${esc(s.max_qty_per_item)}"></div>
            <div class="field full"><label>Working days</label><div class="row wrap" id="wd">${dn.map((d, i) => `<label class="chip ${days.includes(i) ? "active" : ""}" style="cursor:pointer"><input type="checkbox" value="${i}" ${days.includes(i) ? "checked" : ""} style="display:none">${d}</label>`).join("")}</div></div>
          </form>
          <button class="btn mt" id="saveS">Save ordering rules</button>
        </div>
        <div class="card"><div class="card-title"><h3>Class periods</h3><button class="btn ghost sm" id="addP">+ Period</button></div>
          <p class="small muted">Shown next to each time slot so customers can pick “Tea break” or “Lunch”.</p>
          <div id="periods"></div><button class="btn mt" id="saveP">Save periods</button></div>
      </div>
      <div class="card"><div class="card-title"><h3>Delivery blocks</h3></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Block</th><th>Floors</th><th>Delivers here</th></tr></thead><tbody>
          ${locations.map(l => `<tr data-id="${l.id}"><td><b>${esc(l.block)}</b></td><td><input class="input" type="number" min="1" max="15" value="${l.floors}" data-floors style="max-width:90px"></td>
            <td><label class="switch"><input type="checkbox" data-lact ${l.active ? "checked" : ""}><span></span></label></td></tr>`).join("")}
        </tbody></table></div>
        <div class="row wrap mt"><input class="input" id="nb" placeholder="New block name" style="max-width:240px"><input class="input" id="nf" type="number" min="1" max="15" value="2" style="max-width:100px" aria-label="Floors"><button class="btn outline" id="addB">+ Add block</button></div>
      </div>`;

    const put = async (d, msg) => { await api("PUT", "/api/admin/settings", d); toast(msg || "Settings saved"); };
    $("#saveB").addEventListener("click", async () => {
      try { await put(Object.fromEntries(new FormData($("#bf")).entries()), "Branding saved. Reloading…"); setTimeout(() => location.reload(), 600); } catch (e) { fail(e); }
    });
    $("#sOpen").addEventListener("change", e => put({ canteen_open: e.target.checked }, e.target.checked ? "Canteen is open for orders" : "Ordering paused").catch(err => { fail(err); e.target.checked = !e.target.checked; }));
    $("#sDel").addEventListener("change", e => put({ delivery_enabled: e.target.checked }, e.target.checked ? "Classroom delivery turned on" : "Classroom delivery paused").catch(err => { fail(err); e.target.checked = !e.target.checked; }));
    $$("#wd label").forEach(l => l.addEventListener("change", () => l.classList.toggle("active", $("input", l).checked)));
    $("#saveS").addEventListener("click", async () => {
      const d = Object.fromEntries(new FormData($("#sf")).entries());
      d.working_days = $$("#wd input:checked").map(i => Number(i.value));
      try { await put(d); renderSettings().catch(fail); } catch (e) { fail(e); }
    });
    let periods = s.periods.map(p => Object.assign({}, p));
    const drawP = () => {
      $("#periods").innerHTML = periods.map((p, i) => `<div class="row mt" data-i="${i}" style="gap:8px">
        <input class="input" value="${esc(p.name)}" data-k="name" placeholder="Name"><input class="input" type="time" value="${esc(p.start)}" data-k="start" style="max-width:130px">
        <input class="input" type="time" value="${esc(p.end)}" data-k="end" style="max-width:130px"><button class="btn ghost sm" data-rm aria-label="Remove">✕</button></div>`).join("");
      $$("#periods [data-k]").forEach(inp => inp.addEventListener("input", () => { periods[Number(inp.closest("[data-i]").dataset.i)][inp.dataset.k] = inp.value; }));
      $$("#periods [data-rm]").forEach(b => b.addEventListener("click", () => { periods.splice(Number(b.closest("[data-i]").dataset.i), 1); drawP(); }));
    };
    drawP();
    $("#addP").addEventListener("click", () => { periods.push({ name: "", start: "", end: "" }); drawP(); });
    $("#saveP").addEventListener("click", async () => {
      try { await put({ periods: periods.slice().sort((a, b) => a.start.localeCompare(b.start)) }, "Periods saved"); renderSettings().catch(fail); } catch (e) { fail(e); }
    });
    $$("tr[data-id]").forEach(tr => {
      const id = tr.dataset.id;
      $("[data-floors]", tr).addEventListener("change", async e => { try { await api("PUT", `/api/admin/locations/${id}`, { floors: e.target.value }); toast("Floors updated"); } catch (err) { fail(err); } });
      $("[data-lact]", tr).addEventListener("change", async e => { try { await api("PUT", `/api/admin/locations/${id}`, { active: e.target.checked ? 1 : 0 }); toast(e.target.checked ? "Block available for delivery" : "Block hidden from customers"); } catch (err) { fail(err); } });
    });
    $("#addB").addEventListener("click", async () => {
      try { await api("POST", "/api/admin/locations", { block: $("#nb").value, floors: $("#nf").value }); toast("Block added"); renderSettings().catch(fail); } catch (e) { fail(e); }
    });
  }

  UI.initTopbar({});
  const safe = fn => (...a) => fn(...a).catch(fail);
  router([[/^\/dash$/, safe(renderDash)], [/^\/orders$/, safe(renderOrders)], [/^\/classes$/, safe(renderClasses)], [/^\/menu$/, safe(renderMenu)],
    [/^\/users$/, safe(renderUsers)], [/^\/settings$/, safe(renderSettings)]], "/dash");
})();

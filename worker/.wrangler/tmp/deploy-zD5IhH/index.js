var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/pages.js
var COLLEGE_NAME = "Anna Adarsh College for Women";
var ROLE_LABELS = { admin: "Admin", sales: "Sales", delivery: "Delivery", customer: "Customer" };
function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
__name(esc, "esc");
function initials(name) {
  const parts = String(name || "U").trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase();
}
__name(initials, "initials");
function shell({ title, appName, user, roleLabel, barStyle, topnav, topActions, userLinks, body, scripts, showTopbar = true }) {
  const meJson = user ? JSON.stringify({ id: user.id, name: user.name, role: user.role, email: user.email, class_name: user.class_name || null }) : "null";
  const topbar = showTopbar && user ? `
<header class="topbar">
  <div class="container" style="${barStyle || ""}">
    <a class="brand" href="/">
      <img src="/static/img/logo.png?v=2" alt="${esc(COLLEGE_NAME)}">
      <div><div class="t1">${esc(appName)}</div><div class="t2">College Canteen \xB7 ${esc(roleLabel)}</div></div>
    </a>
    <nav class="topnav">${topnav || ""}</nav>
    <div class="top-actions">
      ${topActions || ""}
      <div class="user-menu" style="position:relative">
        <button class="icon-btn" id="bellBtn" data-menu aria-label="Notifications">\u{1F514}<span class="dot hidden" id="bellDot">0</span></button>
        <div class="dropdown notif-panel hidden" id="notifPanel">
          <div class="nh"><b>Notifications</b><span class="tiny muted">Updates every few seconds</span></div>
          <div id="notifList"></div>
        </div>
      </div>
      <div class="user-menu">
        <button id="userBtn" data-menu aria-label="Account menu"><span class="avatar">${esc(initials(user.name))}</span></button>
        <div class="dropdown hidden" id="userDropdown">
          <div class="head"><b>${esc(user.name)}</b><div class="tiny muted">${esc(user.email)}</div><div class="row" style="gap:6px;margin-top:6px"><span class="role-badge r-${esc(user.role)}">${esc(ROLE_LABELS[user.role] || user.role)}</span>${user.class_name ? `<span class="tiny muted">${esc(user.class_name)}</span>` : ""}</div></div>
          ${userLinks || ""}
          <button class="item" id="pwBtn">\u{1F511} Change password</button>
          <button class="item" id="logoutBtn">\u{1F6AA} Log out</button>
        </div>
      </div>
    </div>
  </div>
</header>` : "";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} \xB7 ${esc(COLLEGE_NAME)}</title>
  <link rel="icon" type="image/png" href="/static/img/logo.png?v=2">
  <link rel="stylesheet" href="/static/css/style.css?v=7">
  <meta name="theme-color" content="#4a0f2f">
</head>
<body>
${topbar}
${body}
<div class="toasts"></div>
<script src="/static/js/common.js"><\/script>
<script>window.ME = ${meJson};<\/script>
${scripts || ""}
</body>
</html>`;
}
__name(shell, "shell");
function renderLogin(appName) {
  const body = `
<div class="auth">
  <section class="auth-art">
    <div>
      <div class="brand"><img src="/static/img/logo.png?v=2" alt="${esc(COLLEGE_NAME)}"><div><div class="t1">${esc(COLLEGE_NAME)} \xB7 College Canteen</div></div></div>
      <h1>Your canteen,<br><em>one tap away.</em></h1>
      <p class="lead">Pre-order breakfast, lunch and snacks from your classroom. Pick it up at your time slot, or have it delivered to your class during the break.</p>
      <div class="feature-list">
        <div class="feature"><div class="fi">\u23F1\uFE0F</div><div class="ft">Skip the queue</div><div class="fs">Order ahead and pick a time slot</div></div>
        <div class="feature"><div class="fi">\u{1F3EB}</div><div class="ft">Classroom delivery</div><div class="fs">Block, floor, room and period</div></div>
        <div class="feature"><div class="fi">\u{1F4CD}</div><div class="ft">Live tracking</div><div class="fs">From kitchen to your desk</div></div>
        <div class="feature"><div class="fi">\u{1F4F2}</div><div class="ft">UPI or cash</div><div class="fs">Pay the way you like</div></div>
      </div>
    </div>
    <div class="tiny" style="opacity:.75">Anna Nagar, Chennai \xB7 Affiliated to the University of Madras</div>
    <span class="food-float" style="right:60px;top:120px">\u{1F95E}</span>
    <span class="food-float" style="right:150px;top:230px;animation-delay:-2s;font-size:2.4rem">\u2615</span>
    <span class="food-float" style="right:40px;top:320px;animation-delay:-4s;font-size:2.6rem">\u{1F35B}</span>
  </section>
  <section class="auth-form">
    <div class="auth-box">
      <h2 style="font-size:1.9rem;color:#dc2626">Welcome \u{1F44B}</h2>
      <p class="muted">Log in with your college email. New here? Create a customer account to start ordering.</p>
      <div class="segmented" role="tablist">
        <button class="active" data-tab="login">Log in</button>
        <button data-tab="register">Create account</button>
      </div>
      <form id="loginForm" autocomplete="on">
        <div class="field"><label for="lEmail">College email</label><input class="input" id="lEmail" type="email" required placeholder="you@annaadarsh.edu.in"></div>
        <div class="field"><label for="lPass">Password</label><input class="input" id="lPass" type="password" required placeholder="\u2022\u2022\u2022\u2022\u2022\u2022"></div>
        <button class="btn block lg" type="submit">Log in</button>
      </form>
      <form id="registerForm" class="hidden" autocomplete="on">
        <div class="form-grid">
          <div class="field full"><label>Full name</label><input class="input" name="name" required></div>
          <div class="field"><label>College email</label><input class="input" name="email" type="email" required></div>
          <div class="field"><label>Mobile number</label><input class="input" name="phone" inputmode="numeric" maxlength="10" required placeholder="10 digits"></div>
          <div class="field"><label>Roll number</label><input class="input" name="roll_no" required></div>
          <div class="field"><label>Class</label><select class="input" name="class_id" id="rClass" required><option value="">Loading classes\u2026</option></select></div>
          <div class="field full"><label>Password (min 6 characters)</label><input class="input" name="password" type="password" required minlength="6"></div>
        </div>
        <p class="tiny muted">Can't find your class? Ask the canteen office to add it.</p>
        <button class="btn block lg saffron" type="submit">Create my account</button>
      </form>
    </div>
  </section>
</div>`;
  const scripts = `<script>
(function () {
  const { $, $$, api, toast } = UI;
  $$("[data-tab]").forEach(b => b.addEventListener("click", () => {
    $$("[data-tab]").forEach(x => x.classList.toggle("active", x === b));
    $("#loginForm").classList.toggle("hidden", b.dataset.tab !== "login");
    $("#registerForm").classList.toggle("hidden", b.dataset.tab !== "register");
  }));
  api("GET", "/api/classes", undefined, { noRedirect: true }).then(r => {
    $("#rClass").innerHTML = '<option value="">Choose your class</option>' +
      r.classes.map(c => '<option value="' + c.id + '">' + UI.esc(c.name) + '</option>').join("");
  }).catch(() => { $("#rClass").innerHTML = '<option value="">Classes could not load</option>'; });
  $("#loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("button[type=submit]", e.target); btn.disabled = true;
    try {
      const r = await api("POST", "/api/auth/login", { email: $("#lEmail").value, password: $("#lPass").value }, { noRedirect: true });
      location.href = r.redirect;
    } catch (err) { toast(err.message, "error"); btn.disabled = false; }
  });
  $("#registerForm").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("button[type=submit]", e.target); btn.disabled = true;
    const data = Object.fromEntries(new FormData(e.target).entries());
    try { const r = await api("POST", "/api/auth/register", data, { noRedirect: true }); location.href = r.redirect; }
    catch (err) { toast(err.message, "error"); btn.disabled = false; }
  });
})();
<\/script>`;
  return shell({ title: "Welcome", appName, showTopbar: false, body, scripts });
}
__name(renderLogin, "renderLogin");
function renderCustomer(appName, user) {
  return shell({
    title: "Order food",
    appName,
    user,
    roleLabel: "Customer",
    topnav: `<a href="#/menu" data-nav="menu">Menu</a><a href="#/orders" data-nav="orders">My orders</a><a href="#/profile" data-nav="profile">Profile</a>`,
    topActions: `<a class="icon-btn" href="#/cart" aria-label="Cart" style="color:#fff">\u{1F6D2}<span class="dot hidden" id="cartDot">0</span></a>`,
    userLinks: `<a href="#/profile">\u{1F464} My profile</a><a href="#/orders">\u{1F9FE} My orders</a>`,
    body: `<main class="container" id="view"><div class="loader"></div></main>
<div class="cart-fab hidden" id="cartFab"><div><div class="bold" id="fabCount"></div><div class="tiny" style="opacity:.8" id="fabNote"></div></div><span class="go">View cart \u2192</span></div>
<nav class="bottom-nav">
  <a href="#/menu" data-nav="menu"><span class="ic">\u{1F37D}\uFE0F</span>Menu</a>
  <a href="#/cart" data-nav="cart"><span class="ic">\u{1F6D2}</span>Cart<span class="dot hidden" id="cartDot2">0</span></a>
  <a href="#/orders" data-nav="orders"><span class="ic">\u{1F9FE}</span>Orders</a>
  <a href="#/profile" data-nav="profile"><span class="ic">\u{1F464}</span>Profile</a>
</nav>
<div class="footer">${esc(COLLEGE_NAME)} \xB7 College Canteen \xB7 Prices include GST</div>`,
    scripts: `<script src="/static/js/customer.js?v=3"><\/script>`
  });
}
__name(renderCustomer, "renderCustomer");
function renderSales(appName, user) {
  return shell({
    title: "Sales counter",
    appName,
    user,
    roleLabel: "Sales",
    barStyle: "max-width:none",
    topActions: `<label class="check" style="color:#fff;font-size:.8rem"><span class="switch"><input type="checkbox" id="soundToggle" checked><span></span></span> Sound</label>`,
    userLinks: user.role === "admin" ? `<a href="/admin">\u{1F4CA} Admin panel</a>` : "",
    body: `<div class="shell">
  <aside class="sidebar">
    <a href="#/live" data-nav="live"><span class="ic">\u{1F525}</span>Live orders<span class="count hidden" id="liveCount">0</span></a>
    <a href="#/today" data-nav="today"><span class="ic">\u{1F4CB}</span>Today's orders</a>
    <a href="#/menu" data-nav="menu"><span class="ic">\u{1F372}</span>Products &amp; stock</a>
    <a href="#/prep" data-nav="prep"><span class="ic">\u{1F469}\u200D\u{1F373}</span>Kitchen summary</a>
    <div class="sect">Today</div>
    <div class="small" style="padding:0 14px" id="sideStats"><div class="muted">Loading\u2026</div></div>
  </aside>
  <main class="main" id="view"><div class="loader"></div></main>
</div>`,
    scripts: `<script src="/static/js/menu.js?v=2"><\/script><script src="/static/js/sales.js"><\/script>`
  });
}
__name(renderSales, "renderSales");
function renderDelivery(appName, user) {
  return shell({
    title: "Deliveries",
    appName,
    user,
    roleLabel: "Delivery",
    topnav: `<a href="#/active" data-nav="active">My deliveries</a><a href="#/done" data-nav="done">Delivered today</a>`,
    userLinks: user.role === "admin" ? `<a href="/admin">\u{1F4CA} Admin panel</a><a href="/sales">\u{1F9FE} Sales counter</a>` : "",
    body: `<main class="container" id="view" style="max-width:980px"><div class="loader"></div></main>
<nav class="bottom-nav">
  <a href="#/active" data-nav="active"><span class="ic">\u{1F6F5}</span>Deliveries</a>
  <a href="#/done" data-nav="done"><span class="ic">\u2705</span>Delivered</a>
</nav>
<div class="footer">${esc(COLLEGE_NAME)} \xB7 College Canteen \xB7 Delivery</div>`,
    scripts: `<script src="/static/js/delivery.js?v=2"><\/script>`
  });
}
__name(renderDelivery, "renderDelivery");
function renderAdmin(appName, user) {
  return shell({
    title: "Admin",
    appName,
    user,
    roleLabel: "Admin",
    barStyle: "max-width:none",
    userLinks: `<a href="/sales">\u{1F9FE} Sales counter</a><a href="/delivery">\u{1F6F5} Delivery view</a>`,
    body: `<div class="shell">
  <aside class="sidebar">
    <a href="#/dash" data-nav="dash"><span class="ic">\u{1F4CA}</span>Dashboard</a>
    <a href="#/orders" data-nav="orders"><span class="ic">\u{1F9FE}</span>Orders</a>
    <div class="sect">Manage</div>
    <a href="#/menu" data-nav="menu"><span class="ic">\u{1F371}</span>Menu &amp; categories</a>
    <a href="#/classes" data-nav="classes"><span class="ic">\u{1F393}</span>Classes</a>
    <a href="#/users" data-nav="users"><span class="ic">\u{1F465}</span>Users &amp; roles</a>
    <a href="#/settings" data-nav="settings"><span class="ic">\u2699\uFE0F</span>Settings</a>
    <div class="sect">Other screens</div>
    <a href="/sales"><span class="ic">\u{1F9FE}</span>Sales counter</a>
    <a href="/delivery"><span class="ic">\u{1F6F5}</span>Delivery view</a>
  </aside>
  <main class="main" id="view"><div class="loader"></div></main>
</div>`,
    scripts: `<script src="/static/js/menu.js?v=2"><\/script><script src="/static/js/admin.js"><\/script>`
  });
}
__name(renderAdmin, "renderAdmin");

// src/index.js
var ROLES = ["customer", "sales", "delivery", "admin"];
var ROLE_HOME = { customer: "/customer", sales: "/sales", delivery: "/delivery", admin: "/admin" };
var ACTIVE_STATUSES = ["placed", "accepted", "preparing", "ready", "out_for_delivery"];
var FINAL_OK = ["delivered", "completed"];
var STATUS_LABELS = {
  placed: "Order placed",
  accepted: "Accepted by canteen",
  preparing: "Being prepared",
  ready: "Ready",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  completed: "Collected",
  cancelled: "Cancelled",
  rejected: "Rejected"
};
var COOKIE_NAME = "canteen_sid";
var enc = new TextEncoder();
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}
__name(json, "json");
function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
  });
}
__name(html, "html");
function redirect(to, headers = {}) {
  return new Response(null, { status: 302, headers: { Location: to, ...headers } });
}
__name(redirect, "redirect");
var ApiError = class extends Error {
  static {
    __name(this, "ApiError");
  }
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
};
function nowIst() {
  return new Date(Date.now() + 5.5 * 3600 * 1e3);
}
__name(nowIst, "nowIst");
function pad(n) {
  return String(n).padStart(2, "0");
}
__name(pad, "pad");
function fmtTs(d = nowIst()) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}
__name(fmtTs, "fmtTs");
function todayStr(d = nowIst()) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
__name(todayStr, "todayStr");
function hmToMin(hm) {
  const [h, m] = String(hm || "00:00").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}
__name(hmToMin, "hmToMin");
function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
__name(hexToBytes, "hexToBytes");
function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(bytesToHex, "bytesToHex");
async function hashPassword(pw) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 1e5 }, key, 256);
  return `pbkdf2:sha256:100000$${bytesToHex(salt)}$${bytesToHex(bits)}`;
}
__name(hashPassword, "hashPassword");
async function verifyPassword(pw, stored) {
  if (!stored || !stored.startsWith("pbkdf2:sha256:")) return false;
  const parts = stored.split("$");
  if (parts.length !== 3) return false;
  const iters = parseInt(parts[0].split(":")[2] || "100000", 10);
  const salt = hexToBytes(parts[1]);
  const expected = parts[2];
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iters }, key, 256);
  const actual = bytesToHex(bits);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
__name(verifyPassword, "verifyPassword");
function getCookie(req, name) {
  const h = req.headers.get("Cookie") || "";
  for (const part of h.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}
__name(getCookie, "getCookie");
function randHex(bytes = 24) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return bytesToHex(a);
}
__name(randHex, "randHex");
function randOtp() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(1e3 + a[0] % 9e3);
}
__name(randOtp, "randOtp");
async function getSettings(db) {
  const { results } = await db.prepare("SELECT key, value FROM settings").all();
  const s = {};
  for (const r of results || []) s[r.key] = r.value;
  return s;
}
__name(getSettings, "getSettings");
async function getAppName(db) {
  const r = await db.prepare("SELECT value FROM settings WHERE key='brand_name'").first();
  return r?.value || "Anna Adarsh College for Women";
}
__name(getAppName, "getAppName");
async function currentUser(req, db) {
  const sid = getCookie(req, COOKIE_NAME);
  if (!sid) return null;
  const nowSec = Math.floor(Date.now() / 1e3);
  const u = await db.prepare(
    `SELECT u.id, u.name, u.email, u.phone, u.role, u.department, u.year, u.roll_no, u.class_id, u.active,
            c.name AS class_name, c.block AS class_block, c.floor AS class_floor, c.room AS class_room
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN classes c ON c.id = u.class_id
     WHERE s.token = ? AND s.expires_at > ? AND u.active = 1`
  ).bind(sid, nowSec).first();
  return u || null;
}
__name(currentUser, "currentUser");
async function createSession(db, userId) {
  const token = randHex(24);
  const expires = Math.floor(Date.now() / 1e3) + 14 * 86400;
  await db.prepare("INSERT INTO sessions(token, user_id, expires_at) VALUES (?,?,?)").bind(token, userId, expires).run();
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${14 * 86400}`;
}
__name(createSession, "createSession");
async function notify(db, userId, title, body = "", link = "") {
  await db.prepare("INSERT INTO notifications(user_id, title, body, link, created_at) VALUES (?,?,?,?,?)").bind(userId, title, body, link, fmtTs()).run();
}
__name(notify, "notify");
async function notifyRoles(db, roles, title, body = "", link = "") {
  const ph = roles.map(() => "?").join(",");
  const { results } = await db.prepare(`SELECT id FROM users WHERE role IN (${ph}) AND active=1`).bind(...roles).all();
  for (const r of results || []) await notify(db, r.id, title, body, link);
}
__name(notifyRoles, "notifyRoles");
async function hydrateOrders(db, rows, includeEvents = false) {
  if (!rows || !rows.length) return [];
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => "?").join(",");
  const itemsRes = await db.prepare(`SELECT * FROM order_items WHERE order_id IN (${ph})`).bind(...ids).all();
  const byOrder = {};
  for (const it of itemsRes.results || []) (byOrder[it.order_id] ||= []).push(it);
  let evByOrder = {};
  if (includeEvents) {
    const evRes = await db.prepare(`SELECT e.*, u.name AS actor_name FROM order_events e LEFT JOIN users u ON u.id=e.actor_id WHERE e.order_id IN (${ph}) ORDER BY e.id ASC`).bind(...ids).all();
    for (const ev of evRes.results || []) (evByOrder[ev.order_id] ||= []).push(ev);
  }
  return rows.map((r) => ({
    ...r,
    status_label: STATUS_LABELS[r.status] || r.status,
    items: byOrder[r.id] || [],
    ...includeEvents ? { events: evByOrder[r.id] || [] } : {}
  }));
}
__name(hydrateOrders, "hydrateOrders");
async function readJson(req) {
  try {
    return await req.json();
  } catch {
    return {};
  }
}
__name(readJson, "readJson");
function fmt12h(hh, mm) {
  const ampm = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 || 12;
  return `${h12}:${pad(mm)} ${ampm}`;
}
__name(fmt12h, "fmt12h");
var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function periodFor(hm, periods) {
  const mins = hmToMin(hm);
  for (const p of periods || []) {
    if (hmToMin(p.start) <= mins && mins < hmToMin(p.end)) return p.name;
  }
  if (periods && periods.length && mins < hmToMin(periods[0].start)) return "Before classes";
  return "After classes";
}
__name(periodFor, "periodFor");
async function getSlots(db, extraLead = 0, daysAhead = 7) {
  const s = await getSettings(db);
  const slotMin = Math.max(5, parseInt(s.slot_minutes || "15", 10));
  const cap = Math.max(1, parseInt(s.slot_capacity || "15", 10));
  const openM = hmToMin(s.open_time || "08:30");
  const closeM = hmToMin(s.close_time || "16:30");
  const lead = Math.max(parseInt(s.min_lead_minutes || "15", 10), extraLead || 0);
  const workDays = new Set((s.working_days || "0,1,2,3,4,5").split(",").map((x) => parseInt(x.trim(), 10)));
  let periods = [];
  try {
    periods = JSON.parse(s.periods || "[]");
  } catch {
  }
  const cur = nowIst();
  const minEpoch = cur.getTime() + lead * 6e4;
  const countsRes = await db.prepare(
    `SELECT scheduled_for, COUNT(*) AS cnt FROM orders WHERE status NOT IN ('cancelled','rejected') AND scheduled_for >= ? GROUP BY scheduled_for`
  ).bind(fmtTs(cur).slice(0, 10) + " 00:00:00").all();
  const counts = {};
  for (const r of countsRes.results || []) counts[r.scheduled_for] = r.cnt;
  const out = [];
  let addedDays = 0;
  for (let d = 0; d < 14 && addedDays < daysAhead; d++) {
    const dt = new Date(cur.getTime() + d * 864e5);
    const pyDay = (dt.getUTCDay() + 6) % 7;
    if (!workDays.has(pyDay)) continue;
    const dateStr = todayStr(dt);
    const dayLabel = d === 0 ? "Today" : `${WEEKDAYS[dt.getUTCDay()]} ${pad(dt.getUTCDate())} ${MONTHS[dt.getUTCMonth()]}`;
    let hasSlot = false;
    for (let m = openM; m <= closeM; m += slotMin) {
      const hh = Math.floor(m / 60), mm = m % 60;
      const hm = `${pad(hh)}:${pad(mm)}`;
      const fullVal = `${dateStr} ${hm}:00`;
      const slotMs = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), hh, mm, 0);
      if (d === 0 && slotMs < minEpoch) continue;
      const used = counts[fullVal] || 0;
      const left = Math.max(0, cap - used);
      out.push({
        value: fullVal,
        day_label: dayLabel,
        time: fmt12h(hh, mm),
        period: periodFor(hm, periods),
        left,
        full: left === 0
      });
      hasSlot = true;
    }
    if (hasSlot) addedDays++;
  }
  return { slots: out, canteen_open: s.canteen_open === "1" };
}
__name(getSlots, "getSlots");
var index_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    const db = env.DB;
    try {
      if (path.startsWith("/static/") || path.startsWith("/uploads/")) {
        return env.ASSETS.fetch(request);
      }
      if (method === "GET" && (path === "/" || path === "/login" || path === "/customer" || path === "/sales" || path === "/delivery" || path === "/admin" || path === "/student" || path === "/staff")) {
        const user2 = await currentUser(request, db);
        const appName = await getAppName(db);
        if (path === "/") return redirect(user2 ? ROLE_HOME[user2.role] : "/login");
        if (path === "/login") return user2 ? redirect(ROLE_HOME[user2.role]) : html(renderLogin(appName));
        if (path === "/student") return redirect("/customer");
        if (path === "/staff") return redirect("/sales");
        if (!user2) return redirect("/login");
        if (path === "/customer") return html(renderCustomer(appName, user2));
        if (path === "/sales") {
          if (!["sales", "admin"].includes(user2.role)) return redirect(ROLE_HOME[user2.role]);
          return html(renderSales(appName, user2));
        }
        if (path === "/delivery") {
          if (!["delivery", "admin"].includes(user2.role)) return redirect(ROLE_HOME[user2.role]);
          return html(renderDelivery(appName, user2));
        }
        if (path === "/admin") {
          if (user2.role !== "admin") return redirect(ROLE_HOME[user2.role]);
          return html(renderAdmin(appName, user2));
        }
      }
      if (method === "GET" && path === "/api/classes") {
        const { results } = await db.prepare("SELECT id, name, department, year, block, floor, room FROM classes WHERE active=1 ORDER BY sort, name").all();
        return json({ classes: results || [] });
      }
      if (method === "POST" && path === "/api/auth/login") {
        const d = await readJson(request);
        const email = String(d.email || "").trim().toLowerCase();
        const pw = String(d.password || "");
        const u = await db.prepare("SELECT * FROM users WHERE lower(email)=? AND active=1").bind(email).first();
        if (!u || !await verifyPassword(pw, u.password_hash)) {
          throw new ApiError("Incorrect email or password.", 401);
        }
        const setCookie = await createSession(db, u.id);
        return json({ ok: true, redirect: ROLE_HOME[u.role] || "/customer" }, 200, { "Set-Cookie": setCookie });
      }
      if (method === "POST" && path === "/api/auth/register") {
        const d = await readJson(request);
        const name = String(d.name || "").trim();
        const email = String(d.email || "").trim().toLowerCase();
        const phone = String(d.phone || "").replace(/\D/g, "");
        const roll = String(d.roll_no || "").trim();
        const classId = parseInt(d.class_id || "0", 10);
        const pw = String(d.password || "");
        if (!name || !email.includes("@")) throw new ApiError("Please enter a valid name and college email.");
        if (phone.length !== 10) throw new ApiError("Please enter a valid 10-digit mobile number.");
        if (!roll) throw new ApiError("Please enter your roll number.");
        if (!classId) throw new ApiError("Please choose your class.");
        if (pw.length < 6) throw new ApiError("Password must be at least 6 characters.");
        const cls = await db.prepare("SELECT * FROM classes WHERE id=? AND active=1").bind(classId).first();
        if (!cls) throw new ApiError("Selected class was not found.");
        const exists = await db.prepare("SELECT id FROM users WHERE lower(email)=?").bind(email).first();
        if (exists) throw new ApiError("An account with this email already exists.");
        const hash = await hashPassword(pw);
        const res = await db.prepare(
          "INSERT INTO users(name, email, phone, password_hash, role, department, year, roll_no, class_id, active, created_at) VALUES (?,?,?,?, 'customer', ?,?,?,?, 1, ?)"
        ).bind(name, email, phone, hash, cls.department, cls.year, roll, classId, fmtTs()).run();
        const uid = res.meta.last_row_id;
        const setCookie = await createSession(db, uid);
        return json({ ok: true, redirect: "/customer" }, 200, { "Set-Cookie": setCookie });
      }
      if (method === "POST" && path === "/api/auth/logout") {
        const sid = getCookie(request, COOKIE_NAME);
        if (sid) await db.prepare("DELETE FROM sessions WHERE token=?").bind(sid).run();
        return json({ ok: true }, 200, { "Set-Cookie": `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0` });
      }
      const user = await currentUser(request, db);
      if (path.startsWith("/api/") && !user) {
        return json({ error: "Please log in to continue." }, 401);
      }
      const requireRole = /* @__PURE__ */ __name((...allowed) => {
        if (!allowed.includes(user.role)) throw new ApiError("You do not have permission for this action.", 403);
      }, "requireRole");
      if (method === "GET" && path === "/api/me") return json({ user });
      if (method === "PUT" && path === "/api/me") {
        const d = await readJson(request);
        const name = String(d.name || user.name).trim();
        const phone = String(d.phone ?? user.phone ?? "").replace(/\D/g, "");
        const roll = String(d.roll_no ?? user.roll_no ?? "").trim();
        let classId = user.class_id;
        let dept = user.department, yr = user.year;
        if (d.class_id) {
          const c = await db.prepare("SELECT * FROM classes WHERE id=?").bind(parseInt(d.class_id, 10)).first();
          if (c) {
            classId = c.id;
            dept = c.department;
            yr = c.year;
          }
        }
        await db.prepare("UPDATE users SET name=?, phone=?, roll_no=?, class_id=?, department=?, year=? WHERE id=?").bind(name, phone, roll, classId, dept, yr, user.id).run();
        const updated = await currentUser(request, db);
        return json({ user: updated });
      }
      if (method === "PUT" && path === "/api/me/password") {
        const d = await readJson(request);
        const curPw = String(d.current_password || "");
        const newPw = String(d.new_password || "");
        if (newPw.length < 6) throw new ApiError("New password must be at least 6 characters.");
        const row = await db.prepare("SELECT password_hash FROM users WHERE id=?").bind(user.id).first();
        if (!row || !await verifyPassword(curPw, row.password_hash)) throw new ApiError("Current password is incorrect.");
        await db.prepare("UPDATE users SET password_hash=? WHERE id=?").bind(await hashPassword(newPw), user.id).run();
        return json({ ok: true });
      }
      if (method === "GET" && path === "/api/config") {
        const s = await getSettings(db);
        const locs = (await db.prepare("SELECT id, block, floors FROM locations WHERE active=1 ORDER BY block").all()).results || [];
        const classes = (await db.prepare("SELECT id, name, department, year, block, floor, room FROM classes WHERE active=1 ORDER BY sort, name").all()).results || [];
        let periods = [];
        try {
          periods = JSON.parse(s.periods || "[]");
        } catch {
        }
        return json({
          canteen_open: s.canteen_open === "1",
          delivery_enabled: s.delivery_enabled === "1",
          delivery_fee: parseFloat(s.delivery_fee || "10"),
          slot_minutes: parseInt(s.slot_minutes || "15", 10),
          slot_capacity: parseInt(s.slot_capacity || "15", 10),
          open_time: s.open_time || "08:30",
          close_time: s.close_time || "16:30",
          min_lead_minutes: parseInt(s.min_lead_minutes || "15", 10),
          max_qty_per_item: parseInt(s.max_qty_per_item || "10", 10),
          brand_name: s.brand_name || "Anna Adarsh College for Women",
          tagline: s.tagline || "",
          announcement: s.announcement || "",
          periods,
          locations: locs,
          classes
        });
      }
      if (method === "GET" && path === "/api/menu") {
        const cats = (await db.prepare("SELECT * FROM categories ORDER BY sort, id").all()).results || [];
        const items = (await db.prepare(
          `SELECT m.*, c.name AS category_name, c.color AS category_color
           FROM menu_items m JOIN categories c ON c.id=m.category_id
           ORDER BY c.sort, m.is_special DESC, m.name`
        ).all()).results || [];
        return json({ categories: cats, items });
      }
      if (method === "GET" && path === "/api/slots") {
        const ids = (url.searchParams.get("items") || "").split(",").map((x) => parseInt(x.trim(), 10)).filter((n) => n > 0);
        let extraLead = 0;
        if (ids.length) {
          const ph = ids.map(() => "?").join(",");
          const r = await db.prepare(`SELECT MAX(prep_minutes) AS m FROM menu_items WHERE id IN (${ph})`).bind(...ids).first();
          extraLead = r?.m || 0;
        }
        return json(await getSlots(db, extraLead, 7));
      }
      if (method === "GET" && path === "/api/notifications") {
        const { results } = await db.prepare("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 30").bind(user.id).all();
        const unread = (results || []).filter((n) => !n.is_read).length;
        return json({ notifications: results || [], unread });
      }
      if (method === "POST" && path === "/api/notifications/read") {
        await db.prepare("UPDATE notifications SET is_read=1 WHERE user_id=?").bind(user.id).run();
        return json({ ok: true });
      }
      if (method === "POST" && path === "/api/orders") {
        const s = await getSettings(db);
        if (s.canteen_open !== "1") throw new ApiError("Ordering is currently paused.");
        const d = await readJson(request);
        const orderType = d.order_type === "delivery" ? "delivery" : "pickup";
        if (orderType === "delivery" && s.delivery_enabled !== "1") throw new ApiError("Classroom delivery is currently paused.");
        const cart = Array.isArray(d.items) ? d.items : [];
        if (!cart.length) throw new ApiError("Your cart is empty.");
        const payMethod = d.payment_method === "upi" ? "upi" : "cod";
        const sched = String(d.slot || d.scheduled_for || "").trim();
        if (!sched) throw new ApiError("Please select a time slot.");
        let periods = [];
        try {
          periods = JSON.parse(s.periods || "[]");
        } catch {
        }
        const periodName = d.period || periodFor(sched.slice(11, 16), periods);
        const maxQty = parseInt(s.max_qty_per_item || "10", 10);
        let subtotal = 0;
        const resolved = [];
        for (const ci of cart) {
          const qty = Math.max(0, Math.min(maxQty, parseInt(ci.qty || "0", 10)));
          if (!qty) continue;
          const it = await db.prepare("SELECT * FROM menu_items WHERE id=?").bind(parseInt(ci.id, 10)).first();
          if (!it || !it.available) throw new ApiError(`${it?.name || "An item"} is currently unavailable.`);
          if (it.stock < qty) throw new ApiError(`Only ${it.stock} left of ${it.name}.`);
          subtotal += it.price * qty;
          resolved.push({ it, qty });
        }
        if (!resolved.length) throw new ApiError("Your cart is empty.");
        const fee = orderType === "delivery" ? parseFloat(s.delivery_fee || "10") : 0;
        const total = subtotal + fee;
        const ts = fmtTs();
        const orderNo = `AB${todayStr().replace(/-/g, "").slice(2)}${randOtp()}`;
        const otp = randOtp();
        const payStatus = payMethod === "upi" ? "paid" : "pending";
        const upiRef = payMethod === "upi" ? String(d.upi_ref || `UPI${Date.now().toString().slice(-9)}`) : null;
        const ins = await db.prepare(
          `INSERT INTO orders(order_no, student_id, order_type, scheduled_for, block, floor, room, period, class_name, instructions,
            status, payment_method, payment_status, upi_ref, subtotal, delivery_fee, total, otp, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,'placed',?,?,?,?,?,?,?,?,?)`
        ).bind(
          orderNo,
          user.id,
          orderType,
          sched,
          d.block || null,
          d.floor ?? null,
          d.room || null,
          periodName,
          user.class_name || null,
          String(d.instructions || "").slice(0, 200),
          payMethod,
          payStatus,
          upiRef,
          subtotal,
          fee,
          total,
          otp,
          ts,
          ts
        ).run();
        const oid = ins.meta.last_row_id;
        for (const { it, qty } of resolved) {
          await db.prepare("INSERT INTO order_items(order_id, menu_item_id, name, price, qty, is_veg, emoji) VALUES (?,?,?,?,?,?,?)").bind(oid, it.id, it.name, it.price, qty, it.is_veg, it.emoji).run();
          await db.prepare("UPDATE menu_items SET stock = MAX(0, stock - ?) WHERE id=?").bind(qty, it.id).run();
        }
        await db.prepare("INSERT INTO order_events(order_id, status, note, actor_id, created_at) VALUES (?,?,?,?,?)").bind(oid, "placed", `Order placed (${orderType})`, user.id, ts).run();
        await notify(db, user.id, `Order ${orderNo} placed`, `Total \u20B9${total} \xB7 ${STATUS_LABELS.placed}`, `#/order/${oid}`);
        await notifyRoles(db, ["sales", "admin"], `New order ${orderNo}`, `${user.name} \xB7 \u20B9${total} (${orderType})`, "#/live");
        const row = await db.prepare("SELECT * FROM orders WHERE id=?").bind(oid).first();
        const [order] = await hydrateOrders(db, [row], true);
        return json({ order }, 201);
      }
      if (method === "GET" && path === "/api/orders/mine") {
        const { results } = await db.prepare("SELECT * FROM orders WHERE student_id=? ORDER BY id DESC LIMIT 50").bind(user.id).all();
        return json({ orders: await hydrateOrders(db, results || [], false) });
      }
      let m;
      if ((m = path.match(/^\/api\/orders\/(\d+)$/)) && method === "GET") {
        const oid = parseInt(m[1], 10);
        const row = await db.prepare("SELECT o.*, u.name AS student_name, u.phone AS student_phone, d.name AS delivery_name, d.phone AS delivery_phone FROM orders o JOIN users u ON u.id=o.student_id LEFT JOIN users d ON d.id=o.delivery_staff_id WHERE o.id=?").bind(oid).first();
        if (!row) throw new ApiError("Order not found.", 404);
        if (row.student_id !== user.id && !["sales", "delivery", "admin"].includes(user.role)) throw new ApiError("Forbidden.", 403);
        const [order] = await hydrateOrders(db, [row], true);
        return json({ order });
      }
      if ((m = path.match(/^\/api\/orders\/(\d+)\/cancel$/)) && method === "POST") {
        const oid = parseInt(m[1], 10);
        const row = await db.prepare("SELECT * FROM orders WHERE id=? AND student_id=?").bind(oid, user.id).first();
        if (!row) throw new ApiError("Order not found.", 404);
        if (row.status !== "placed") throw new ApiError("Only newly placed orders can be cancelled.");
        const ts = fmtTs();
        const payStatus = row.payment_method === "upi" ? "refunded" : row.payment_status;
        await db.prepare("UPDATE orders SET status='cancelled', payment_status=?, updated_at=? WHERE id=?").bind(payStatus, ts, oid).run();
        const items = (await db.prepare("SELECT menu_item_id, qty FROM order_items WHERE order_id=?").bind(oid).all()).results || [];
        for (const it of items) if (it.menu_item_id) await db.prepare("UPDATE menu_items SET stock = stock + ? WHERE id=?").bind(it.qty, it.menu_item_id).run();
        await db.prepare("INSERT INTO order_events(order_id, status, note, actor_id, created_at) VALUES (?,?,?,?,?)").bind(oid, "cancelled", "Cancelled by customer", user.id, ts).run();
        return json({ ok: true });
      }
      if ((m = path.match(/^\/api\/orders\/(\d+)\/rate$/)) && method === "POST") {
        const oid = parseInt(m[1], 10);
        const d = await readJson(request);
        const rating = Math.max(1, Math.min(5, parseInt(d.rating || "0", 10)));
        if (!rating) throw new ApiError("Please pick a star rating.");
        const row = await db.prepare("SELECT * FROM orders WHERE id=? AND student_id=?").bind(oid, user.id).first();
        if (!row) throw new ApiError("Order not found.", 404);
        if (!FINAL_OK.includes(row.status)) throw new ApiError("You can rate completed orders only.");
        await db.prepare("UPDATE orders SET rating=?, feedback=?, updated_at=? WHERE id=?").bind(rating, String(d.feedback || "").slice(0, 300), fmtTs(), oid).run();
        return json({ ok: true });
      }
      if (method === "GET" && path === "/api/staff/orders") {
        requireRole("sales", "admin");
        const scope = url.searchParams.get("scope") || "live";
        const q = (url.searchParams.get("q") || "").trim().toLowerCase();
        let sql = `SELECT o.*, u.name AS student_name, u.phone AS student_phone, d.name AS delivery_name
                   FROM orders o JOIN users u ON u.id=o.student_id LEFT JOIN users d ON d.id=o.delivery_staff_id`;
        const binds = [];
        if (scope === "live") {
          sql += ` WHERE o.status IN (${ACTIVE_STATUSES.map(() => "?").join(",")})`;
          binds.push(...ACTIVE_STATUSES);
        } else {
          sql += " WHERE substr(o.created_at,1,10) = ?";
          binds.push(todayStr());
        }
        sql += " ORDER BY o.id DESC LIMIT 200";
        let rows = (await db.prepare(sql).bind(...binds).all()).results || [];
        if (q) rows = rows.filter((r) => `${r.order_no} ${r.student_name} ${r.class_name || ""}`.toLowerCase().includes(q));
        return json({ orders: await hydrateOrders(db, rows, false) });
      }
      if ((m = path.match(/^\/api\/staff\/orders\/(\d+)\/status$/)) && method === "POST") {
        requireRole("sales", "admin");
        const oid = parseInt(m[1], 10);
        const d = await readJson(request);
        const next = String(d.status || "");
        const row = await db.prepare("SELECT * FROM orders WHERE id=?").bind(oid).first();
        if (!row) throw new ApiError("Order not found.", 404);
        const ts = fmtTs();
        await db.prepare("UPDATE orders SET status=?, reject_reason=COALESCE(?, reject_reason), ready_at=CASE WHEN ?='ready' THEN ? ELSE ready_at END, updated_at=? WHERE id=?").bind(next, d.reason || null, next, ts, ts, oid).run();
        if (next === "rejected") {
          const items = (await db.prepare("SELECT menu_item_id, qty FROM order_items WHERE order_id=?").bind(oid).all()).results || [];
          for (const it of items) if (it.menu_item_id) await db.prepare("UPDATE menu_items SET stock = stock + ? WHERE id=?").bind(it.qty, it.menu_item_id).run();
        }
        await db.prepare("INSERT INTO order_events(order_id, status, note, actor_id, created_at) VALUES (?,?,?,?,?)").bind(oid, next, d.reason || STATUS_LABELS[next] || next, user.id, ts).run();
        await notify(db, row.student_id, `Order ${row.order_no}: ${STATUS_LABELS[next] || next}`, d.reason || "", `#/order/${oid}`);
        return json({ ok: true });
      }
      if ((m = path.match(/^\/api\/staff\/orders\/(\d+)\/complete$/)) && method === "POST") {
        requireRole("sales", "admin");
        const oid = parseInt(m[1], 10);
        const d = await readJson(request);
        const row = await db.prepare("SELECT * FROM orders WHERE id=?").bind(oid).first();
        if (!row) throw new ApiError("Order not found.", 404);
        if (String(d.otp || "").trim() !== String(row.otp)) throw new ApiError("Incorrect pickup code.");
        const ts = fmtTs();
        await db.prepare("UPDATE orders SET status='completed', payment_status='paid', completed_at=?, updated_at=? WHERE id=?").bind(ts, ts, oid).run();
        await db.prepare("INSERT INTO order_events(order_id, status, note, actor_id, created_at) VALUES (?,?,?,?,?)").bind(oid, "completed", "Collected at counter", user.id, ts).run();
        await notify(db, row.student_id, `Order ${row.order_no} collected`, "Enjoy your meal!", `#/order/${oid}`);
        return json({ ok: true });
      }
      if (method === "GET" && path === "/api/staff/delivery-staff") {
        requireRole("sales", "admin");
        const ph = ACTIVE_STATUSES.map(() => "?").join(",");
        const { results } = await db.prepare(
          `SELECT u.id, u.name, u.phone,
                  (SELECT COUNT(*) FROM orders o WHERE o.delivery_staff_id=u.id AND o.status IN (${ph})) AS active_orders
           FROM users u WHERE u.role='delivery' AND u.active=1 ORDER BY active_orders, u.name`
        ).bind(...ACTIVE_STATUSES).all();
        return json({ people: results || [] });
      }
      if ((m = path.match(/^\/api\/staff\/orders\/(\d+)\/assign$/)) && method === "POST") {
        requireRole("sales", "admin");
        const oid = parseInt(m[1], 10);
        const d = await readJson(request);
        const row = await db.prepare("SELECT * FROM orders WHERE id=?").bind(oid).first();
        if (!row) throw new ApiError("Order not found.", 404);
        let did = d.delivery_staff_id;
        if (!did || did === "auto") {
          const ph = ACTIVE_STATUSES.map(() => "?").join(",");
          const pick = await db.prepare(
            `SELECT u.id FROM users u WHERE u.role='delivery' AND u.active=1
             ORDER BY (SELECT COUNT(*) FROM orders o WHERE o.delivery_staff_id=u.id AND o.status IN (${ph})), u.id LIMIT 1`
          ).bind(...ACTIVE_STATUSES).first();
          if (!pick) throw new ApiError("No active delivery staff found.", 409);
          did = pick.id;
        } else {
          did = parseInt(did, 10);
        }
        const person = await db.prepare("SELECT id, name FROM users WHERE id=? AND role='delivery' AND active=1").bind(did).first();
        if (!person) throw new ApiError("Please choose an active delivery person.");
        const ts = fmtTs();
        await db.prepare("UPDATE orders SET delivery_staff_id=?, updated_at=? WHERE id=?").bind(person.id, ts, oid).run();
        await db.prepare("INSERT INTO order_events(order_id, status, note, actor_id, created_at) VALUES (?,?,?,?,?)").bind(oid, row.status, `Assigned to ${person.name} for delivery`, user.id, ts).run();
        await notify(db, person.id, `New delivery ${row.order_no}`, `${row.block || ""}, floor ${row.floor || ""}, room ${row.room || ""}`, "#/");
        const updated = await db.prepare(
          "SELECT o.*, u.name AS student_name, u.phone AS student_phone, d.name AS delivery_name FROM orders o JOIN users u ON u.id=o.student_id LEFT JOIN users d ON d.id=o.delivery_staff_id WHERE o.id=?"
        ).bind(oid).first();
        const [order] = await hydrateOrders(db, [updated], true);
        return json({ order });
      }
      if (method === "GET" && path === "/api/staff/summary") {
        requireRole("sales", "admin");
        const t = todayStr();
        const ph = ACTIVE_STATUSES.map(() => "?").join(",");
        const todayOrders = (await db.prepare("SELECT COUNT(*) AS c FROM orders WHERE substr(scheduled_for,1,10)=? AND status NOT IN ('cancelled','rejected')").bind(t).first())?.c || 0;
        const todayRevenue = (await db.prepare("SELECT COALESCE(SUM(total),0) AS s FROM orders WHERE substr(scheduled_for,1,10)=? AND status IN ('delivered','completed')").bind(t).first())?.s || 0;
        const active = (await db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE status IN (${ph})`).bind(...ACTIVE_STATUSES).first())?.c || 0;
        const pendingCash = (await db.prepare(`SELECT COALESCE(SUM(total),0) AS s FROM orders WHERE payment_method='cod' AND payment_status='pending' AND status IN (${ph})`).bind(...ACTIVE_STATUSES).first())?.s || 0;
        const toPrepare = (await db.prepare(
          `SELECT oi.name, oi.emoji, oi.is_veg, SUM(oi.qty) AS qty
           FROM order_items oi JOIN orders o ON o.id=oi.order_id
           WHERE o.status IN ('placed','accepted','preparing')
           GROUP BY oi.name, oi.emoji, oi.is_veg ORDER BY qty DESC`
        ).all()).results || [];
        const lowStock = (await db.prepare("SELECT id, name, stock, emoji FROM menu_items WHERE available=1 AND stock <= 5 ORDER BY stock ASC").all()).results || [];
        return json({
          today_orders: todayOrders,
          today_revenue: todayRevenue,
          active,
          pending_cash: pendingCash,
          to_prepare: toPrepare,
          low_stock: lowStock
        });
      }
      if (method === "GET" && path === "/api/staff/menu") {
        requireRole("sales", "admin");
        const cats = (await db.prepare("SELECT * FROM categories ORDER BY sort, id").all()).results || [];
        const items = (await db.prepare("SELECT m.*, c.name AS category_name FROM menu_items m JOIN categories c ON c.id=m.category_id ORDER BY c.sort, m.name").all()).results || [];
        return json({ categories: cats, items });
      }
      if (method === "POST" && path === "/api/staff/menu") {
        requireRole("admin");
        const d = await readJson(request);
        const res = await db.prepare(
          "INSERT INTO menu_items(category_id, name, description, price, is_veg, emoji, prep_minutes, stock, available, is_special, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
        ).bind(parseInt(d.category_id, 10), String(d.name || "").trim(), String(d.description || ""), parseFloat(d.price || "0"), d.is_veg ? 1 : 0, d.emoji || "\u{1F37D}\uFE0F", parseInt(d.prep_minutes || "10", 10), parseInt(d.stock || "0", 10), d.available ? 1 : 0, d.is_special ? 1 : 0, fmtTs()).run();
        return json({ id: res.meta.last_row_id }, 201);
      }
      if ((m = path.match(/^\/api\/staff\/menu\/(\d+)$/)) && method === "PUT") {
        requireRole("sales", "admin");
        const iid = parseInt(m[1], 10);
        const d = await readJson(request);
        const ex = await db.prepare("SELECT * FROM menu_items WHERE id=?").bind(iid).first();
        if (!ex) throw new ApiError("Item not found.", 404);
        if (user.role === "sales") {
          await db.prepare("UPDATE menu_items SET stock=?, available=? WHERE id=?").bind(d.stock !== void 0 ? Math.max(0, parseInt(d.stock, 10)) : ex.stock, d.available !== void 0 ? d.available ? 1 : 0 : ex.available, iid).run();
        } else {
          await db.prepare(
            "UPDATE menu_items SET category_id=?, name=?, description=?, price=?, is_veg=?, emoji=?, prep_minutes=?, stock=?, available=?, is_special=? WHERE id=?"
          ).bind(
            d.category_id ?? ex.category_id,
            d.name ?? ex.name,
            d.description ?? ex.description,
            d.price !== void 0 ? parseFloat(d.price) : ex.price,
            d.is_veg !== void 0 ? d.is_veg ? 1 : 0 : ex.is_veg,
            d.emoji ?? ex.emoji,
            d.prep_minutes ?? ex.prep_minutes,
            d.stock !== void 0 ? Math.max(0, parseInt(d.stock, 10)) : ex.stock,
            d.available !== void 0 ? d.available ? 1 : 0 : ex.available,
            d.is_special !== void 0 ? d.is_special ? 1 : 0 : ex.is_special,
            iid
          ).run();
        }
        return json({ ok: true });
      }
      if ((m = path.match(/^\/api\/staff\/menu\/(\d+)$/)) && method === "DELETE") {
        requireRole("admin");
        await db.prepare("DELETE FROM menu_items WHERE id=?").bind(parseInt(m[1], 10)).run();
        return json({ ok: true });
      }
      if ((m = path.match(/^\/api\/staff\/menu\/(\d+)\/image$/)) && method === "POST") {
        requireRole("admin");
        const iid = parseInt(m[1], 10);
        const ex = await db.prepare("SELECT id FROM menu_items WHERE id=?").bind(iid).first();
        if (!ex) throw new ApiError("Item not found.", 404);
        const fd = await request.formData();
        const file = fd.get("image");
        if (!file || typeof file === "string") throw new ApiError("Please choose an image file.");
        const mime = file.type || "image/jpeg";
        if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(mime)) {
          throw new ApiError("Image must be PNG, JPG, WEBP or GIF.");
        }
        const buf = new Uint8Array(await file.arrayBuffer());
        if (buf.byteLength > 15e5) throw new ApiError("Image must be 1.5 MB or smaller.");
        let bin = "";
        for (let i = 0; i < buf.length; i += 32768) {
          bin += String.fromCharCode(...buf.subarray(i, i + 32768));
        }
        const dataUrl = `data:${mime};base64,${btoa(bin)}`;
        await db.prepare("UPDATE menu_items SET image=? WHERE id=?").bind(dataUrl, iid).run();
        return json({ ok: true, image: dataUrl });
      }
      if (method === "GET" && path === "/api/delivery/orders") {
        requireRole("delivery", "admin");
        const scope = url.searchParams.get("scope") || "active";
        let sql = `SELECT o.*, u.name AS student_name, u.phone AS student_phone FROM orders o JOIN users u ON u.id=o.student_id WHERE o.order_type='delivery'`;
        const binds = [];
        if (user.role === "delivery") {
          sql += " AND o.delivery_staff_id=?";
          binds.push(user.id);
        }
        if (scope === "done") {
          sql += " AND o.status='delivered' AND substr(o.completed_at,1,10)=?";
          binds.push(todayStr());
        } else {
          sql += " AND o.status IN ('accepted','preparing','ready','out_for_delivery')";
        }
        sql += " ORDER BY o.id DESC";
        const { results } = await db.prepare(sql).bind(...binds).all();
        return json({ orders: await hydrateOrders(db, results || [], false) });
      }
      if ((m = path.match(/^\/api\/delivery\/orders\/(\d+)\/pickup$/)) && method === "POST") {
        requireRole("delivery", "admin");
        const oid = parseInt(m[1], 10);
        const ts = fmtTs();
        await db.prepare("UPDATE orders SET status='out_for_delivery', updated_at=? WHERE id=?").bind(ts, oid).run();
        await db.prepare("INSERT INTO order_events(order_id, status, note, actor_id, created_at) VALUES (?,?,?,?,?)").bind(oid, "out_for_delivery", "Picked up by delivery staff", user.id, ts).run();
        const row = await db.prepare("SELECT student_id, order_no FROM orders WHERE id=?").bind(oid).first();
        if (row) await notify(db, row.student_id, `Order ${row.order_no} is on the way!`, "", `#/order/${oid}`);
        return json({ ok: true });
      }
      if ((m = path.match(/^\/api\/delivery\/orders\/(\d+)\/deliver$/)) && method === "POST") {
        requireRole("delivery", "admin");
        const oid = parseInt(m[1], 10);
        const d = await readJson(request);
        const row = await db.prepare("SELECT * FROM orders WHERE id=?").bind(oid).first();
        if (!row) throw new ApiError("Order not found.", 404);
        if (String(d.otp || "").trim() !== String(row.otp)) throw new ApiError("Incorrect delivery OTP.");
        const ts = fmtTs();
        await db.prepare("UPDATE orders SET status='delivered', payment_status='paid', completed_at=?, updated_at=? WHERE id=?").bind(ts, ts, oid).run();
        await db.prepare("INSERT INTO order_events(order_id, status, note, actor_id, created_at) VALUES (?,?,?,?,?)").bind(oid, "delivered", "Delivered to classroom", user.id, ts).run();
        await notify(db, row.student_id, `Order ${row.order_no} delivered`, "Enjoy your meal!", `#/order/${oid}`);
        return json({ ok: true });
      }
      if (method === "GET" && path === "/api/admin/classes") {
        requireRole("admin");
        const { results } = await db.prepare(
          `SELECT c.*, (SELECT COUNT(*) FROM users u WHERE u.class_id=c.id) AS student_count,
                  (SELECT COUNT(*) FROM orders o WHERE o.class_name=c.name) AS order_count
           FROM classes c ORDER BY c.sort, c.name`
        ).all();
        return json({ classes: results || [] });
      }
      if (method === "POST" && path === "/api/admin/classes") {
        requireRole("admin");
        const d = await readJson(request);
        const res = await db.prepare("INSERT INTO classes(name, department, year, block, floor, room, active, created_at) VALUES (?,?,?,?,?,?,?,?)").bind(String(d.name || "").trim(), d.department || "", d.year || "", d.block || "", d.floor || "", d.room || "", d.active === false ? 0 : 1, fmtTs()).run();
        return json({ id: res.meta.last_row_id }, 201);
      }
      if ((m = path.match(/^\/api\/admin\/classes\/(\d+)$/)) && method === "PUT") {
        requireRole("admin");
        const d = await readJson(request);
        await db.prepare("UPDATE classes SET name=?, department=?, year=?, block=?, floor=?, room=?, active=? WHERE id=?").bind(d.name, d.department || "", d.year || "", d.block || "", d.floor || "", d.room || "", d.active ? 1 : 0, parseInt(m[1], 10)).run();
        return json({ ok: true });
      }
      if ((m = path.match(/^\/api\/admin\/classes\/(\d+)$/)) && method === "DELETE") {
        requireRole("admin");
        await db.prepare("DELETE FROM classes WHERE id=?").bind(parseInt(m[1], 10)).run();
        return json({ ok: true });
      }
      if (method === "GET" && path === "/api/admin/users") {
        requireRole("admin");
        const { results } = await db.prepare(
          `SELECT u.id, u.name, u.email, u.phone, u.role, u.department, u.year, u.roll_no, u.class_id, u.active, u.created_at, c.name AS class_name
           FROM users u LEFT JOIN classes c ON c.id=u.class_id ORDER BY u.role, u.name`
        ).all();
        return json({ users: results || [] });
      }
      if (method === "POST" && path === "/api/admin/users") {
        requireRole("admin");
        const d = await readJson(request);
        const pw = String(d.password || "changeme");
        const hash = await hashPassword(pw);
        const res = await db.prepare("INSERT INTO users(name, email, phone, password_hash, role, class_id, roll_no, active, created_at) VALUES (?,?,?,?,?,?,?,?,?)").bind(String(d.name || "").trim(), String(d.email || "").trim().toLowerCase(), d.phone || "", hash, ROLES.includes(d.role) ? d.role : "customer", d.class_id || null, d.roll_no || null, 1, fmtTs()).run();
        return json({ id: res.meta.last_row_id }, 201);
      }
      if ((m = path.match(/^\/api\/admin\/users\/(\d+)$/)) && method === "PUT") {
        requireRole("admin");
        const uid = parseInt(m[1], 10);
        const d = await readJson(request);
        if (d.password) {
          await db.prepare("UPDATE users SET password_hash=? WHERE id=?").bind(await hashPassword(String(d.password)), uid).run();
        }
        const ex = await db.prepare("SELECT * FROM users WHERE id=?").bind(uid).first();
        if (!ex) throw new ApiError("User not found.", 404);
        await db.prepare("UPDATE users SET name=?, role=?, class_id=?, active=? WHERE id=?").bind(d.name ?? ex.name, d.role ?? ex.role, d.class_id !== void 0 ? d.class_id || null : ex.class_id, d.active !== void 0 ? d.active ? 1 : 0 : ex.active, uid).run();
        return json({ ok: true });
      }
      if (method === "GET" && path === "/api/admin/orders") {
        requireRole("admin");
        const { results } = await db.prepare(
          `SELECT o.*, u.name AS student_name, d.name AS delivery_name FROM orders o JOIN users u ON u.id=o.student_id LEFT JOIN users d ON d.id=o.delivery_staff_id ORDER BY o.id DESC LIMIT 300`
        ).all();
        return json({ orders: await hydrateOrders(db, results || [], false) });
      }
      if (method === "GET" && path === "/api/admin/orders.csv") {
        requireRole("admin");
        const { results } = await db.prepare(
          `SELECT o.order_no, o.created_at, u.name AS customer, o.class_name, o.order_type, o.status, o.payment_method, o.total
           FROM orders o JOIN users u ON u.id=o.student_id ORDER BY o.id DESC LIMIT 1000`
        ).all();
        const header = "order_no,created_at,customer,class,type,status,payment,total\n";
        const body = (results || []).map((r) => [r.order_no, r.created_at, r.customer, r.class_name || "", r.order_type, r.status, r.payment_method, r.total].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
        return new Response(header + body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=orders.csv" } });
      }
      if (method === "GET" && path === "/api/admin/reports") {
        requireRole("admin");
        const days = Math.max(1, Math.min(90, parseInt(url.searchParams.get("days") || "14", 10)));
        const since = todayStr(new Date(nowIst().getTime() - (days - 1) * 864e5));
        const kpis = await db.prepare(
          `SELECT COUNT(*) AS orders,
                  COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','rejected') THEN total ELSE 0 END), 0) AS revenue,
                  COALESCE(AVG(CASE WHEN status NOT IN ('cancelled','rejected') THEN total END), 0) AS aov,
                  COALESCE(AVG(rating), 0) AS avg_rating,
                  COUNT(rating) AS ratings
           FROM orders WHERE substr(created_at,1,10) >= ?`
        ).bind(since).first();
        const daily = (await db.prepare(
          `SELECT substr(created_at,1,10) AS day, COUNT(*) AS orders, COALESCE(SUM(total),0) AS revenue
           FROM orders WHERE substr(created_at,1,10) >= ? AND status NOT IN ('cancelled','rejected')
           GROUP BY day ORDER BY day`
        ).bind(since).all()).results || [];
        const topItems = (await db.prepare(
          `SELECT oi.name, SUM(oi.qty) AS qty, SUM(oi.qty * oi.price) AS revenue
           FROM order_items oi JOIN orders o ON o.id=oi.order_id
           WHERE substr(o.created_at,1,10) >= ? AND o.status NOT IN ('cancelled','rejected')
           GROUP BY oi.name ORDER BY revenue DESC LIMIT 8`
        ).bind(since).all()).results || [];
        const byType = (await db.prepare("SELECT order_type AS label, COUNT(*) AS value FROM orders WHERE substr(created_at,1,10) >= ? GROUP BY order_type").bind(since).all()).results || [];
        const byPay = (await db.prepare("SELECT payment_method AS label, COUNT(*) AS value FROM orders WHERE substr(created_at,1,10) >= ? GROUP BY payment_method").bind(since).all()).results || [];
        const byClass = (await db.prepare("SELECT COALESCE(class_name,'Unassigned') AS label, COUNT(*) AS orders, COALESCE(SUM(total),0) AS revenue FROM orders WHERE substr(created_at,1,10) >= ? GROUP BY label ORDER BY revenue DESC LIMIT 10").bind(since).all()).results || [];
        const customers = (await db.prepare("SELECT COUNT(*) AS c FROM users WHERE role='customer'").first())?.c || 0;
        const classesCount = (await db.prepare("SELECT COUNT(*) AS c FROM classes WHERE active=1").first())?.c || 0;
        return json({ kpis: { ...kpis, customers, classes: classesCount }, daily, top_items: topItems, by_type: byType, by_payment: byPay, by_class: byClass, days });
      }
      if (method === "GET" && path === "/api/admin/settings") {
        requireRole("admin");
        const s = await getSettings(db);
        const locs = (await db.prepare("SELECT * FROM locations ORDER BY block").all()).results || [];
        return json({ settings: s, locations: locs });
      }
      if (method === "PUT" && path === "/api/admin/settings") {
        requireRole("admin");
        const d = await readJson(request);
        const entries = d.settings || d;
        for (const [k, v] of Object.entries(entries)) {
          await db.prepare("INSERT OR REPLACE INTO settings(key, value) VALUES (?,?)").bind(k, typeof v === "object" ? JSON.stringify(v) : String(v)).run();
        }
        return json({ ok: true });
      }
      if (method === "POST" && path === "/api/admin/locations") {
        requireRole("admin");
        const d = await readJson(request);
        const res = await db.prepare("INSERT INTO locations(block, floors, active) VALUES (?,?,1)").bind(String(d.block || "").trim(), parseInt(d.floors || "2", 10)).run();
        return json({ id: res.meta.last_row_id }, 201);
      }
      if ((m = path.match(/^\/api\/admin\/locations\/(\d+)$/)) && method === "PUT") {
        requireRole("admin");
        const d = await readJson(request);
        await db.prepare("UPDATE locations SET floors=?, active=? WHERE id=?").bind(parseInt(d.floors || "2", 10), d.active ? 1 : 0, parseInt(m[1], 10)).run();
        return json({ ok: true });
      }
      if (path.startsWith("/api/")) return json({ error: "Endpoint not found." }, 404);
      return env.ASSETS.fetch(request);
    } catch (err) {
      if (err instanceof ApiError) return json({ error: err.message }, err.status);
      console.error(JSON.stringify({ path, method, error: String(err) }));
      return json({ error: "Server error: " + (err?.message || String(err)) }, 500);
    }
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map

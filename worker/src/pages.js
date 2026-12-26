const COLLEGE_NAME = "Anna Adarsh College for Women";
const ROLE_LABELS = { admin: "Admin", sales: "Sales", delivery: "Delivery", customer: "Customer" };

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function initials(name) {
  const parts = String(name || "U").trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase();
}

function shell({ title, appName, user, roleLabel, barStyle, topnav, topActions, userLinks, body, scripts, showTopbar = true }) {
  const meJson = user
    ? JSON.stringify({ id: user.id, name: user.name, role: user.role, email: user.email, class_name: user.class_name || null })
    : "null";
  const topbar = showTopbar && user ? `
<header class="topbar">
  <div class="container" style="${barStyle || ""}">
    <a class="brand" href="/">
      <img src="/static/img/logo.png?v=2" alt="${esc(COLLEGE_NAME)}">
      <div><div class="t1">${esc(appName)}</div><div class="t2">College Canteen · ${esc(roleLabel)}</div></div>
    </a>
    <nav class="topnav">${topnav || ""}</nav>
    <div class="top-actions">
      ${topActions || ""}
      <div class="user-menu" style="position:relative">
        <button class="icon-btn" id="bellBtn" data-menu aria-label="Notifications">🔔<span class="dot hidden" id="bellDot">0</span></button>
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
          <button class="item" id="pwBtn">🔑 Change password</button>
          <button class="item" id="logoutBtn">🚪 Log out</button>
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
  <title>${esc(title)} · ${esc(COLLEGE_NAME)}</title>
  <link rel="icon" type="image/png" href="/static/img/logo.png?v=2">
  <link rel="stylesheet" href="/static/css/style.css?v=7">
  <meta name="theme-color" content="#4a0f2f">
</head>
<body>
${topbar}
${body}
<div class="toasts"></div>
<script src="/static/js/common.js"></script>
<script>window.ME = ${meJson};</script>
${scripts || ""}
</body>
</html>`;
}

export function renderLogin(appName) {
  const body = `
<div class="auth">
  <section class="auth-art">
    <div>
      <div class="brand"><img src="/static/img/logo.png?v=2" alt="${esc(COLLEGE_NAME)}"><div><div class="t1">${esc(COLLEGE_NAME)} · College Canteen</div></div></div>
      <h1>Your canteen,<br><em>one tap away.</em></h1>
      <p class="lead">Pre-order breakfast, lunch and snacks from your classroom. Pick it up at your time slot, or have it delivered to your class during the break.</p>
      <div class="feature-list">
        <div class="feature"><div class="fi">⏱️</div><div class="ft">Skip the queue</div><div class="fs">Order ahead and pick a time slot</div></div>
        <div class="feature"><div class="fi">🏫</div><div class="ft">Classroom delivery</div><div class="fs">Block, floor, room and period</div></div>
        <div class="feature"><div class="fi">📍</div><div class="ft">Live tracking</div><div class="fs">From kitchen to your desk</div></div>
        <div class="feature"><div class="fi">📲</div><div class="ft">UPI or cash</div><div class="fs">Pay the way you like</div></div>
      </div>
    </div>
    <div class="tiny" style="opacity:.75">Anna Nagar, Chennai · Affiliated to the University of Madras</div>
    <span class="food-float" style="right:60px;top:120px">🥞</span>
    <span class="food-float" style="right:150px;top:230px;animation-delay:-2s;font-size:2.4rem">☕</span>
    <span class="food-float" style="right:40px;top:320px;animation-delay:-4s;font-size:2.6rem">🍛</span>
  </section>
  <section class="auth-form">
    <div class="auth-box">
      <h2 style="font-size:1.9rem;color:#dc2626">Welcome 👋</h2>
      <p class="muted">Log in with your college email. New here? Create a customer account to start ordering.</p>
      <div class="segmented" role="tablist">
        <button class="active" data-tab="login">Log in</button>
        <button data-tab="register">Create account</button>
      </div>
      <form id="loginForm" autocomplete="on">
        <div class="field"><label for="lEmail">College email</label><input class="input" id="lEmail" type="email" required placeholder="you@annaadarsh.edu.in"></div>
        <div class="field"><label for="lPass">Password</label><input class="input" id="lPass" type="password" required placeholder="••••••"></div>
        <button class="btn block lg" type="submit">Log in</button>
      </form>
      <form id="registerForm" class="hidden" autocomplete="on">
        <div class="form-grid">
          <div class="field full"><label>Full name</label><input class="input" name="name" required></div>
          <div class="field"><label>College email</label><input class="input" name="email" type="email" required></div>
          <div class="field"><label>Mobile number</label><input class="input" name="phone" inputmode="numeric" maxlength="10" required placeholder="10 digits"></div>
          <div class="field"><label>Roll number</label><input class="input" name="roll_no" required></div>
          <div class="field"><label>Class</label><select class="input" name="class_id" id="rClass" required><option value="">Loading classes…</option></select></div>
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
</script>`;
  return shell({ title: "Welcome", appName, showTopbar: false, body, scripts });
}

export function renderCustomer(appName, user) {
  return shell({
    title: "Order food",
    appName,
    user,
    roleLabel: "Customer",
    topnav: `<a href="#/menu" data-nav="menu">Menu</a><a href="#/orders" data-nav="orders">My orders</a><a href="#/profile" data-nav="profile">Profile</a>`,
    topActions: `<a class="icon-btn" href="#/cart" aria-label="Cart" style="color:#fff">🛒<span class="dot hidden" id="cartDot">0</span></a>`,
    userLinks: `<a href="#/profile">👤 My profile</a><a href="#/orders">🧾 My orders</a>`,
    body: `<main class="container" id="view"><div class="loader"></div></main>
<div class="cart-fab hidden" id="cartFab"><div><div class="bold" id="fabCount"></div><div class="tiny" style="opacity:.8" id="fabNote"></div></div><span class="go">View cart →</span></div>
<nav class="bottom-nav">
  <a href="#/menu" data-nav="menu"><span class="ic">🍽️</span>Menu</a>
  <a href="#/cart" data-nav="cart"><span class="ic">🛒</span>Cart<span class="dot hidden" id="cartDot2">0</span></a>
  <a href="#/orders" data-nav="orders"><span class="ic">🧾</span>Orders</a>
  <a href="#/profile" data-nav="profile"><span class="ic">👤</span>Profile</a>
</nav>
<div class="footer">${esc(COLLEGE_NAME)} · College Canteen · Prices include GST</div>`,
    scripts: `<script src="/static/js/customer.js?v=3"></script>`,
  });
}

export function renderSales(appName, user) {
  return shell({
    title: "Sales counter",
    appName,
    user,
    roleLabel: "Sales",
    barStyle: "max-width:none",
    topActions: `<label class="check" style="color:#fff;font-size:.8rem"><span class="switch"><input type="checkbox" id="soundToggle" checked><span></span></span> Sound</label>`,
    userLinks: user.role === "admin" ? `<a href="/admin">📊 Admin panel</a>` : "",
    body: `<div class="shell">
  <aside class="sidebar">
    <a href="#/live" data-nav="live"><span class="ic">🔥</span>Live orders<span class="count hidden" id="liveCount">0</span></a>
    <a href="#/today" data-nav="today"><span class="ic">📋</span>Today's orders</a>
    <a href="#/menu" data-nav="menu"><span class="ic">🍲</span>Products &amp; stock</a>
    <a href="#/prep" data-nav="prep"><span class="ic">👩‍🍳</span>Kitchen summary</a>
    <div class="sect">Today</div>
    <div class="small" style="padding:0 14px" id="sideStats"><div class="muted">Loading…</div></div>
  </aside>
  <main class="main" id="view"><div class="loader"></div></main>
</div>`,
    scripts: `<script src="/static/js/menu.js?v=2"></script><script src="/static/js/sales.js"></script>`,
  });
}

export function renderDelivery(appName, user) {
  return shell({
    title: "Deliveries",
    appName,
    user,
    roleLabel: "Delivery",
    topnav: `<a href="#/active" data-nav="active">My deliveries</a><a href="#/done" data-nav="done">Delivered today</a>`,
    userLinks: user.role === "admin" ? `<a href="/admin">📊 Admin panel</a><a href="/sales">🧾 Sales counter</a>` : "",
    body: `<main class="container" id="view" style="max-width:980px"><div class="loader"></div></main>
<nav class="bottom-nav">
  <a href="#/active" data-nav="active"><span class="ic">🛵</span>Deliveries</a>
  <a href="#/done" data-nav="done"><span class="ic">✅</span>Delivered</a>
</nav>
<div class="footer">${esc(COLLEGE_NAME)} · College Canteen · Delivery</div>`,
    scripts: `<script src="/static/js/delivery.js?v=2"></script>`,
  });
}

export function renderAdmin(appName, user) {
  return shell({
    title: "Admin",
    appName,
    user,
    roleLabel: "Admin",
    barStyle: "max-width:none",
    userLinks: `<a href="/sales">🧾 Sales counter</a><a href="/delivery">🛵 Delivery view</a>`,
    body: `<div class="shell">
  <aside class="sidebar">
    <a href="#/dash" data-nav="dash"><span class="ic">📊</span>Dashboard</a>
    <a href="#/orders" data-nav="orders"><span class="ic">🧾</span>Orders</a>
    <div class="sect">Manage</div>
    <a href="#/menu" data-nav="menu"><span class="ic">🍱</span>Menu &amp; categories</a>
    <a href="#/classes" data-nav="classes"><span class="ic">🎓</span>Classes</a>
    <a href="#/users" data-nav="users"><span class="ic">👥</span>Users &amp; roles</a>
    <a href="#/settings" data-nav="settings"><span class="ic">⚙️</span>Settings</a>
    <div class="sect">Other screens</div>
    <a href="/sales"><span class="ic">🧾</span>Sales counter</a>
    <a href="/delivery"><span class="ic">🛵</span>Delivery view</a>
  </aside>
  <main class="main" id="view"><div class="loader"></div></main>
</div>`,
    scripts: `<script src="/static/js/menu.js?v=2"></script><script src="/static/js/admin.js"></script>`,
  });
}

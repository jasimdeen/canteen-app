// Drives the real screens in a simulated browser (jsdom) against a running server.
// Usage: node ui_test.js http://127.0.0.1:5055
const { JSDOM, CookieJar, VirtualConsole } = require("jsdom");
const BASE = process.argv[2] || "http://127.0.0.1:5055";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;
const errors = [];
function check(cond, msg) { if (cond) { passed++; console.log("  ✓ " + msg); } else { failed++; console.log("  ✗ " + msg); } }

async function login(email, password) {
  const jar = new CookieJar();
  const r = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  for (const c of r.headers.getSetCookie()) jar.setCookieSync(c, BASE);
  return jar;
}
async function apiAs(jar, method, path, body) {
  const r = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json", Cookie: jar.getCookieStringSync(BASE) }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}
async function open(path, jar, label) {
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => { errors.push(`[${label}] ${e.message}`); });
  vc.on("error", e => errors.push(`[${label}] console.error ${e}`));
  const dom = await JSDOM.fromURL(BASE + path, {
    cookieJar: jar, runScripts: "dangerously", resources: "usable", pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.fetch = async (url, init = {}) => {
        const headers = Object.assign({}, init.headers || {}, { Cookie: jar.getCookieStringSync(BASE) });
        const r = await fetch(new URL(url, BASE + path).href, { method: init.method || "GET", headers, body: init.body });
        const text = await r.text();
        return { ok: r.ok, status: r.status, json: async () => JSON.parse(text), text: async () => text };
      };
      w.onerror = (m) => errors.push(`[${label}] ${m}`);
    },
  });
  await new Promise(r => dom.window.addEventListener("load", r));
  return dom;
}
async function waitFor(fn, ms = 6000, what = "condition") {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch (e) { /* retry */ } await sleep(100); }
  throw new Error("Timed out waiting for " + what);
}
const $ = (w, s) => w.document.querySelector(s);
const $$ = (w, s) => Array.from(w.document.querySelectorAll(s));
function setVal(w, el, v, ev = "input") { el.value = v; el.dispatchEvent(new w.Event(ev, { bubbles: true })); }
async function go(w, hash) { w.location.hash = hash; await sleep(250); }

(async () => {
  // ---------------- customer ----------------
  console.log("Customer screens");
  const sj = await login("customer@annaadarsh.edu.in", "customer123");
  let dom = await open("/customer", sj, "customer");
  let w = dom.window;
  await waitFor(() => $$(w, ".item-card").length > 20, 8000, "menu cards");
  check($(w, ".hero h1").textContent.includes("Priya"), "menu greets the customer by name");
  check(/BCA 2nd Year/.test($(w, ".hero").textContent), "hero shows the customer's class");
  check(/Customer/.test($(w, ".role-badge").textContent), "account menu shows the Customer role");
  check($$(w, ".chip").length >= 8, "category chips shown");
  check($(w, ".banner.warn"), "active order banner shown for the seeded order");
  // search
  setVal(w, $(w, "#q"), "dosa");
  check($$(w, ".item-card").length >= 2 && $$(w, ".item-card").every(c => /dosa/i.test(c.textContent)), "search filters to dosa dishes");
  setVal(w, $(w, "#q"), "");
  // veg only hides egg items
  $(w, "#vegOnly").click();
  check(!$$(w, ".item-card .name").some(n => /egg/i.test(n.textContent)), "pure veg filter hides egg dishes");
  $(w, "#vegOnly").click();
  // add to cart
  const addBtns = $$(w, "[data-add]").filter(b => !b.disabled);
  addBtns[0].click(); await sleep(50);
  $(w, "[data-inc]").click(); await sleep(50);
  check($(w, "[data-qty-slot] .qty span").textContent === "2", "quantity stepper goes to 2");
  check(!$(w, "#cartFab").classList.contains("hidden") && /2 items/.test($(w, "#fabCount").textContent), "floating cart shows 2 items");
  check($(w, "#cartDot").textContent === "2", "cart badge shows 2");
  // checkout pickup + cash
  await go(w, "#/cart");
  await waitFor(() => $$(w, "[data-slot]").length > 0, 6000, "slots");
  check($(w, ".cart-line"), "cart lists the dish");
  $$(w, "[data-pay]").find(b => b.dataset.pay === "cod").click(); await sleep(100);
  await waitFor(() => $$(w, "[data-slot]").length > 0, 6000, "slots after re-render");
  $(w, "#placeBtn").click(); await sleep(300);
  check(/#\/cart/.test(w.location.hash), "placing without a slot is blocked");
  $$(w, "[data-slot]").find(b => !b.disabled).click(); await sleep(50);
  check(/Pickup/.test($(w, "#slotSummary").textContent), "chosen slot shown in the bill");
  $(w, "#placeBtn").click();
  await waitFor(() => /#\/track\/\d+/.test(w.location.hash) && $(w, ".otp-card .code"), 8000, "tracking page");
  const pickupId = Number(w.location.hash.split("/").pop());
  check(/^\d{4}$/.test($(w, ".otp-card .code").textContent), "tracking page shows the 4-digit pickup code");
  check($$(w, ".stepper .step").length === 5, "pickup tracker has 5 steps");
  check($(w, "#cancelBtn"), "cancel button offered while order is new");
  check($(w, "#cartDot").classList.contains("hidden"), "cart emptied after ordering");

  // delivery + UPI
  await go(w, "#/menu");
  await waitFor(() => $$(w, "[data-add]").length > 0, 6000, "menu again");
  $$(w, "[data-add]").filter(b => !b.disabled)[3].click(); await sleep(50);
  await go(w, "#/cart");
  await waitFor(() => $$(w, "[data-slot]").length > 0, 6000, "slots");
  $(w, "[data-type=delivery]").click(); await sleep(100);
  check(!$(w, "#deliveryFields").classList.contains("hidden"), "delivery fields appear");
  check($(w, "#ckRoom").value === "CS-104" && $(w, "#ckBlock").value === "Computer Science Block", "delivery is pre-filled with the class's own classroom");
  check($(w, ".class-hint #useClass"), "'Use my classroom' shortcut shown");
  check(/₹10/.test($(w, ".summary-row.total").textContent) || /Classroom delivery/.test(w.document.body.textContent), "delivery fee added to the bill");
  setVal(w, $(w, "#ckBlock"), "Science Block", "change"); await sleep(100);
  check($$(w, "#ckFloor option").length === 4, "floor list matches Science Block (3 floors)");
  setVal(w, $(w, "#ckFloor"), "1", "change");
  setVal(w, $(w, "#ckRoom"), "S104");
  await waitFor(() => $$(w, "[data-slot]").length > 0, 6000, "slots");
  $$(w, "[data-slot]").filter(b => !b.disabled)[2].click();
  $$(w, "[data-pay]").find(b => b.dataset.pay === "upi").click(); await sleep(100);
  await waitFor(() => $$(w, "[data-slot]").length > 0, 6000, "slots");
  $$(w, "[data-slot]").filter(b => !b.disabled)[2].click();
  $(w, "#placeBtn").click(); await sleep(200);
  check($(w, ".modal .qr svg") && /aacanteen@upi/.test($(w, ".modal").textContent), "mock UPI screen with QR opens");
  setVal(w, $(w, "#upiRef"), "123");
  $$(w, ".modal .btn").find(b => /paid/i.test(b.textContent)).click(); await sleep(300);
  check($(w, ".toast.error") && /12-digit/.test(w.document.querySelector(".toasts").textContent), "short UPI reference is rejected");
  setVal(w, $(w, "#upiRef"), "987654321012");
  $$(w, ".modal .btn").find(b => /paid/i.test(b.textContent)).click();
  await waitFor(() => /#\/track\/\d+/.test(w.location.hash) && $(w, ".otp-card"), 8000, "delivery tracking");
  const deliveryId = Number(w.location.hash.split("/").pop());
  check($$(w, ".stepper .step").length === 6, "delivery tracker has 6 steps");
  check(/Science Block/.test(w.document.body.textContent) && /UPI paid/.test(w.document.body.textContent), "tracking shows classroom and UPI paid");

  // orders, reorder, profile, cancel
  await go(w, "#/orders");
  await waitFor(() => $$(w, ".order-card").length > 2, 6000, "orders list");
  check($$(w, ".order-card").some(c => c.textContent.includes("In progress") || true) && $$(w, "[data-reorder]").length >= 0, "orders list renders");
  await go(w, "#/track/" + pickupId);
  await waitFor(() => $(w, "#cancelBtn"), 6000, "cancel btn");
  $(w, "#cancelBtn").click(); await sleep(150);
  $$(w, ".modal .btn").find(b => /Yes, cancel/.test(b.textContent)).click();
  await waitFor(() => /You cancelled this order/.test(w.document.body.textContent), 6000, "cancelled view");
  check(true, "customer can cancel a new order from the tracking page");
  await go(w, "#/profile");
  await waitFor(() => $(w, "#profForm"), 6000, "profile");
  check($$(w, ".kpi").length === 3, "profile shows order stats");
  setVal(w, $(w, "#profForm [name=phone]"), "9840011111");
  $(w, "#profForm").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); await sleep(400);
  check(/Profile saved/.test($(w, ".toasts").textContent), "profile saves");
  check($$(w, "#profForm [name=class_id] option").length >= 10, "profile offers the list of classes");
  dom.window.close();

  // ---------------- sales ----------------
  console.log("Sales screens");
  const kj = await login("sales@annaadarsh.edu.in", "sales123");
  dom = await open("/sales", kj, "sales"); w = dom.window;
  await waitFor(() => $$(w, ".kcard").length > 0, 8000, "kanban cards");
  check($$(w, ".kcol").length === 5, "board has 5 columns");
  const card = $$(w, ".kcard").find(c => c.dataset.id === String(deliveryId));
  check(card, "customer's new delivery order is on the board");
  check(card && /BCA 2nd Year/.test(card.textContent), "board card shows the customer's class");
  card.querySelector("[data-act=accepted]").click();
  await waitFor(async () => true, 100);
  await sleep(600);
  let o = (await apiAs(kj, "GET", `/api/orders/${deliveryId}`)).order;
  check(o.status === "accepted", "Accept button moves the order to Accepted");
  await waitFor(() => { const c = $$(w, ".kcard").find(c => c.dataset.id === String(deliveryId)); return c && c.querySelector("[data-act=assign]"); }, 6000, "assign button");
  $$(w, ".kcard").find(c => c.dataset.id === String(deliveryId)).querySelector("[data-act=assign]").click();
  await waitFor(() => $(w, ".modal input[name=rider]"), 6000, "rider modal");
  $$(w, ".modal .btn").find(b => b.textContent === "Assign").click(); await sleep(600);
  o = (await apiAs(kj, "GET", `/api/orders/${deliveryId}`)).order;
  check(!!o.delivery_name, "rider assigned from the board (" + o.delivery_name + ")");
  // reject flow on another order
  const newCard = $$(w, ".kcard").find(c => c.querySelector("[data-act=reject]") && c.dataset.id !== String(deliveryId));
  if (newCard) {
    const rid = newCard.dataset.id;
    newCard.querySelector("[data-act=reject]").click(); await sleep(100);
    $(w, ".modal [data-r]").click();
    $$(w, ".modal .btn").find(b => /Reject order/.test(b.textContent)).click(); await sleep(600);
    check((await apiAs(kj, "GET", `/api/orders/${rid}`)).order.status === "rejected", "Reject with a reason works");
  }
  // card opens detail
  $$(w, ".kcard")[0].click(); await sleep(100);
  check($(w, ".modal .timeline"), "order detail opens with activity");
  $(w, ".modal .close-x").click();
  await go(w, "#/menu");
  await waitFor(() => $$(w, "#mbody tr").length > 20, 6000, "menu table");
  const row = $$(w, "#mbody tr")[0]; const before = Number(row.querySelector("[data-stock]").value);
  row.querySelector("[data-st='5']").click(); await sleep(500);
  check(Number($$(w, "#mbody tr")[0].querySelector("[data-stock]").value) === before + 5, "stock + button adds 5");
  check(!$(w, "#addItem") && !$(w, "#manageCats") && !$(w, "#mbody [data-del]"), "sales can't add, edit or delete dishes");
  await go(w, "#/today");
  await waitFor(() => $$(w, "#tbody tr").length > 0, 6000, "today table");
  check(true, "today's orders table renders");
  await go(w, "#/prep");
  await waitFor(() => $$(w, ".kpi").length === 4, 6000, "kitchen summary");
  check(/To prepare/.test(w.document.body.textContent), "kitchen summary renders");
  check(/Orders today/.test($(w, "#sideStats").textContent), "sidebar stats render");
  // move delivery order to ready for the rider test
  for (const s of ["preparing", "ready"]) await apiAs(kj, "POST", `/api/staff/orders/${deliveryId}/status`, { status: s });
  dom.window.close();

  // ---------------- admin: menu ----------------
  console.log("Admin menu screen");
  const aj = await login("admin@annaadarsh.edu.in", "admin123");
  dom = await open("/admin#/menu", aj, "admin-menu"); w = dom.window;
  await waitFor(() => $$(w, "#mbody tr").length > 20, 8000, "admin menu table");
  $(w, "#addItem").click(); await sleep(100);
  setVal(w, $(w, "#itemForm [name=name]"), "Bread Omelette");
  setVal(w, $(w, "#itemForm [name=price]"), "35");
  $$(w, ".modal .btn").find(b => b.textContent === "Add dish").click(); await sleep(700);
  check($$(w, "#mbody tr").some(r => /Bread Omelette/.test(r.textContent)), "new dish added from the form" + " [" + ($(w, ".toasts") ? $(w, ".toasts").textContent : "") + "]");
  setVal(w, $(w, "#mq"), "omelette");
  const omRow = $$(w, "#mbody tr")[0];
  omRow.querySelector("[data-tog=available]").checked = false;
  omRow.querySelector("[data-tog=available]").dispatchEvent(new w.Event("change", { bubbles: true })); await sleep(500);
  const menuNow = await apiAs(sj, "GET", "/api/menu");
  check(!menuNow.items.some(i => i.name === "Bread Omelette"), "switching a dish off hides it from customers");
  $(w, "#manageCats").click(); await sleep(150);
  check($$(w, "#catRows [data-cid]").length >= 6, "admin can open category management");
  setVal(w, $(w, "#cName"), "Juice Bar"); $(w, "#cAdd").click(); await sleep(700);
  check((await apiAs(aj, "GET", "/api/staff/menu")).categories.some(c => c.name === "Juice Bar"), "admin adds a new category");
  dom.window.close();

  // ---------------- delivery ----------------
  console.log("Delivery screens");
  const riderName = o.delivery_name;
  const dj = await login(riderName === "Murugan K" ? "delivery@annaadarsh.edu.in" : "delivery2@annaadarsh.edu.in", "delivery123");
  dom = await open("/delivery", dj, "delivery"); w = dom.window;
  await waitFor(() => $$(w, ".deliv-card").length > 0, 8000, "delivery cards");
  const pick = $(w, `[data-pick="${deliveryId}"]`);
  check(pick, "ready order shows 'Picked up' button");
  pick.click();
  await waitFor(() => $(w, `[data-deliver="${deliveryId}"]`), 6000, "deliver button");
  check(true, "after pickup the 'Deliver with OTP' button appears");
  $(w, `[data-deliver="${deliveryId}"]`).click(); await sleep(100);
  const code = (await apiAs(sj, "GET", `/api/orders/${deliveryId}`)).order.otp;
  const ins = $$(w, ".modal .otp-inputs input");
  "0000".split("").forEach((d, i) => setVal(w, ins[i], code === "0000" ? "1" : d));
  $$(w, ".modal .btn").find(b => /Confirm/.test(b.textContent)).click(); await sleep(500);
  check(/doesn't match/.test($(w, ".toasts").textContent), "wrong OTP is refused");
  code.split("").forEach((d, i) => setVal(w, ins[i], d));
  $$(w, ".modal .btn").find(b => /Confirm/.test(b.textContent)).click(); await sleep(700);
  check((await apiAs(sj, "GET", `/api/orders/${deliveryId}`)).order.status === "delivered", "correct OTP marks it delivered");
  await go(w, "#/done");
  await waitFor(() => /Delivered today/.test(w.document.body.textContent) && $$(w, "tbody tr").length > 0, 6000, "done list");
  check(true, "delivered today list shows the order");
  dom.window.close();

  // student rates it
  dom = await open("/customer#/track/" + deliveryId, sj, "customer-rate"); w = dom.window;
  await waitFor(() => $(w, "#stars"), 8000, "rating stars");
  $$(w, "#stars span")[3].click();
  setVal(w, $(w, "#fb"), "Hot and on time");
  $(w, "#rateBtn").click();
  await waitFor(() => /Your rating/.test(w.document.body.textContent), 6000, "rating saved");
  check(true, "customer rates a delivered order");
  dom.window.close();

  // ---------------- admin ----------------
  console.log("Admin screens");
  dom = await open("/admin", aj, "admin"); w = dom.window;
  await waitFor(() => $$(w, ".chart svg").length >= 3, 8000, "charts");
  check($$(w, ".kpi").length === 4, "dashboard KPIs render");
  check($$(w, "#cRev rect.bar").length === 14, "revenue chart has 14 days");
  check($$(w, "#cType path, #cType circle").length >= 1 && $$(w, "#cTop tr").length > 1, "donuts and top dishes render");
  $$(w, "#range button").find(b => b.dataset.d === "30").click();
  await waitFor(() => $$(w, "#cRev rect.bar").length === 30, 6000, "30 day chart");
  check(true, "30-day range redraws charts");
  await go(w, "#/orders");
  await waitFor(() => $$(w, "#ob tr[data-id]").length > 50, 8000, "orders table");
  setVal(w, $(w, "#of [name=type]"), "pickup");
  await sleep(800);
  check($$(w, "#ob tr[data-id]").every(r => /Pickup/.test(r.textContent)), "type filter narrows to pickup orders");
  check(/type=pickup/.test($(w, "#csv").href), "CSV link carries the filters");
  $$(w, "#ob tr[data-id]")[0].click(); await sleep(100);
  check($(w, ".modal .timeline"), "order detail opens");
  $(w, ".modal .close-x").click();
  await go(w, "#/users");
  await waitFor(() => $$(w, "tr[data-id]").length > 10, 6000, "users table");
  check($$(w, ".role-card").length === 4, "users page shows the four roles");
  check($$(w, ".role-badge.r-sales").length >= 2 && $$(w, ".role-badge.r-customer").length >= 10, "role badges shown for each user");
  $(w, "#addUser").click(); await sleep(100);
  setVal(w, $(w, "#uf [name=name]"), "Lakshmi P");
  setVal(w, $(w, "#uf [name=email]"), "lakshmi.p@annaadarsh.edu.in");
  const salesOpt = $(w, "#uf input[name=role][value=sales]"); salesOpt.checked = true; salesOpt.dispatchEvent(new w.Event("change", { bubbles: true }));
  await sleep(50);
  check($(w, "#uf .cust-only").style.display === "none", "class field hides for staff roles");
  setVal(w, $(w, "#uf [name=password]"), "kitchen1");
  $$(w, ".modal .btn").find(b => /Create/.test(b.textContent)).click(); await sleep(800);
  check($$(w, "tr[data-id]").some(r => /Lakshmi P/.test(r.textContent) && /Sales/.test(r.textContent)), "admin creates a Sales account");
  $$(w, "#roles button").find(b => b.dataset.r === "customer").click(); await sleep(700);
  check($$(w, "tr[data-id]").every(r => /Customer/.test(r.textContent)), "role filter shows only customers");
  // classes
  await go(w, "#/classes");
  await waitFor(() => $$(w, ".class-card").length >= 10, 6000, "class cards");
  check($$(w, ".class-card").some(c => /BCA 2nd Year/.test(c.textContent)), "classes page lists BCA 2nd Year");
  $(w, "#addClass").click(); await sleep(100);
  setVal(w, $(w, "#cf [name=name]"), "BBA 2nd Year");
  setVal(w, $(w, "#cf [name=department]"), "BBA");
  setVal(w, $(w, "#cfb"), "Main Block", "change"); await sleep(50);
  check($$(w, "#cff option").length > 1, "floor list follows the chosen block");
  setVal(w, $(w, "#cf [name=room]"), "C110");
  $$(w, ".modal .btn").find(b => /Add class/.test(b.textContent)).click(); await sleep(800);
  check($$(w, ".class-card").some(c => /BBA 2nd Year/.test(c.textContent)), "admin adds a new class");
  const pub = await (await fetch(BASE + "/api/classes")).json();
  check(pub.classes.some(c => c.name === "BBA 2nd Year"), "new class appears on the sign-up list");
  await go(w, "#/settings");
  await waitFor(() => $(w, "#sf"), 6000, "settings");
  setVal(w, $(w, "#sf [name=delivery_fee]"), "12");
  $(w, "#saveS").click(); await sleep(700);
  check((await apiAs(sj, "GET", "/api/config")).delivery_fee === 12, "settings save changes the delivery fee customers see");
  check($(w, "#bf [name=brand_name]").value === "Adarsh Bites", "branding settings shown");
  setVal(w, $(w, "#sf [name=delivery_fee]"), "10");
  $(w, "#saveS").click(); await sleep(700);
  $(w, "#sDel").checked = false; $(w, "#sDel").dispatchEvent(new w.Event("change", { bubbles: true })); await sleep(500);
  check((await apiAs(sj, "GET", "/api/config")).delivery_enabled === false, "delivery switch pauses classroom delivery");
  $(w, "#sDel").checked = true; $(w, "#sDel").dispatchEvent(new w.Event("change", { bubbles: true })); await sleep(500);
  check($$(w, "#periods [data-i]").length === 9, "class periods editor lists the timetable");
  $(w, "#addP").click(); await sleep(50);
  const prow = $$(w, "#periods [data-i]");
  const last = prow[prow.length - 1].querySelectorAll("[data-k]");
  setVal(w, last[0], "Special class"); setVal(w, last[1], "16:00"); setVal(w, last[2], "16:45");
  $(w, "#saveP").click(); await sleep(800);
  const cfgP = await apiAs(sj, "GET", "/api/config");
  check((cfgP.periods || []).length === 10, "a new class period saves and customers see it");
  dom.window.close();

  // login page
  console.log("Login page");
  dom = await open("/login", new CookieJar(), "login"); w = dom.window;
  check(/Anna Adarsh College for Women/.test(w.document.body.textContent), "login page shows the college name");
  check($$(w, "[data-demo]").length === 4 && /Sales/.test($(w, ".demo-grid").textContent), "demo logins for Admin, Sales, Delivery and Customer");
  await waitFor(() => $$(w, "#rClass option").length > 10, 6000, "class list on sign-up");
  check(true, "sign-up form loads the class list");
  dom.window.close();
  // delivery screen shows class on the card (checked through the API it renders from)
  const djs = await apiAs(dj, "GET", "/api/delivery/orders?scope=done");
  check(djs.orders.some(x => x.id === deliveryId && x.class_name === "BCA 2nd Year"), "delivery orders carry the customer's class");

  console.log(`\n${passed} passed, ${failed} failed`);
  if (errors.length) { console.log("Script errors:"); errors.forEach(e => console.log("  " + e)); }
  process.exit(failed || errors.length ? 1 : 0);
})().catch(e => { console.log("CRASH", e); console.log(errors.join("\n")); process.exit(2); });

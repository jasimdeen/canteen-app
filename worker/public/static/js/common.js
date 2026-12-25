/* Shared helpers for every screen: API calls, formatting, toasts, modals, notifications, charts. */
(function (global) {
  "use strict";

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  async function api(method, url, data, opts) {
    const init = { method, credentials: "same-origin", headers: {} };
    if (data instanceof FormData) init.body = data;
    else if (data !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(data); }
    let res;
    try { res = await fetch(url, init); }
    catch (e) { throw new Error("Can't reach the server. Check your connection."); }
    let json = {};
    try { json = await res.json(); } catch (e) { /* not json */ }
    if (res.status === 401 && !(opts && opts.noRedirect)) { location.href = "/login"; throw new Error("Please log in."); }
    if (!res.ok || json.ok === false) throw new Error(json.error || ("Request failed (" + res.status + ")"));
    return json;
  }

  const money = v => "₹" + Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  function parseTs(s) { if (!s) return null; const [d, t] = s.split(" "); const [y, m, dd] = d.split("-").map(Number); const [hh, mi, ss] = (t || "0:0:0").split(":").map(Number); return new Date(y, m - 1, dd, hh, mi, ss || 0); }
  function fmtTime(s) { const d = typeof s === "string" ? parseTs(s) : s; if (!d) return ""; return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }); }
  function fmtDate(s) { const d = typeof s === "string" ? parseTs(s) : s; if (!d) return ""; return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }); }
  function dayLabel(s) {
    const d = parseTs(s); if (!d) return "";
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const dd = new Date(d); dd.setHours(0, 0, 0, 0);
    const diff = Math.round((dd - t) / 86400000);
    if (diff === 0) return "Today"; if (diff === 1) return "Tomorrow"; if (diff === -1) return "Yesterday";
    return fmtDate(s);
  }
  function when(s) { return dayLabel(s) + ", " + fmtTime(s); }
  function ago(s) {
    const d = parseTs(s); if (!d) return "";
    const sec = Math.max(0, (Date.now() - d.getTime()) / 1000);
    if (sec < 60) return "just now"; if (sec < 3600) return Math.floor(sec / 60) + " min ago";
    if (sec < 86400) return Math.floor(sec / 3600) + " h ago"; return fmtDate(s);
  }
  const initials = n => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("");

  const STATUS = {
    placed: { label: "Placed", icon: "🧾" },
    accepted: { label: "Accepted", icon: "👍" },
    preparing: { label: "Preparing", icon: "👩‍🍳" },
    ready: { label: "Ready", icon: "🛎️" },
    out_for_delivery: { label: "On the way", icon: "🛵" },
    delivered: { label: "Delivered", icon: "✅" },
    completed: { label: "Collected", icon: "✅" },
    cancelled: { label: "Cancelled", icon: "✖️" },
    rejected: { label: "Rejected", icon: "⛔" },
  };
  const statusBadge = s => `<span class="badge st-${esc(s)}">${esc((STATUS[s] || {}).label || s)}</span>`;
  const payBadge = (o) => {
    const txt = o.payment_status === "paid" ? (o.payment_method === "upi" ? "UPI paid" : "Cash paid")
      : o.payment_status === "refunded" ? "Refunded" : (o.payment_method === "cod" ? "Cash due" : "Payment due");
    return `<span class="badge plain pay-${esc(o.payment_status)}">${txt}</span>`;
  };
  const vegDot = v => `<span class="veg ${v ? "" : "non"}" title="${v ? "Veg" : "Contains egg"}"></span>`;
  const floorLabel = f => String(f) === "0" ? "Ground floor" : `Floor ${esc(f)}`;
  const typeLabel = o => o.order_type === "delivery" ? `🏫 ${esc(o.block)} · ${floorLabel(o.floor)} · Room ${esc(o.room)}` : "🛍️ Counter pickup";

  function picStyle(item, color) {
    if (item.image) return `style="background-image:url('${esc(item.image)}')"`;
    return `style="background:${esc(color || "#f6e9ef")}"`;
  }
  const picInner = item => item.image ? "" : esc(item.emoji || "🍽️");

  // ---------- toasts ----------
  function toast(msg, type, title) {
    let box = $(".toasts");
    if (!box) { box = document.createElement("div"); box.className = "toasts"; document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = "toast " + (type || "");
    t.innerHTML = (title ? `<div class="tt">${esc(title)}</div>` : "") + `<div>${esc(msg)}</div>`;
    box.appendChild(t);
    setTimeout(() => { t.style.transition = "opacity .3s"; t.style.opacity = "0"; setTimeout(() => t.remove(), 300); }, type === "error" ? 5000 : 3500);
  }
  const fail = e => toast(e.message || String(e), "error");

  // ---------- modal ----------
  function modal({ title, body, wide, actions, onOpen }) {
    const back = document.createElement("div");
    back.className = "modal-back";
    back.innerHTML = `<div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true">
      <div class="mh"><h3>${esc(title || "")}</h3><button class="close-x" aria-label="Close">✕</button></div>
      <div class="mb"></div><div class="mf"></div></div>`;
    const mb = $(".mb", back), mf = $(".mf", back);
    if (typeof body === "string") mb.innerHTML = body; else if (body) mb.appendChild(body);
    const close = () => { back.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = e => { if (e.key === "Escape") close(); };
    (actions || []).forEach(a => {
      const b = document.createElement("button");
      b.className = "btn " + (a.cls || "");
      b.textContent = a.label;
      b.addEventListener("click", async () => {
        if (!a.onClick) return close();
        b.disabled = true;
        try { const r = await a.onClick({ close, root: back }); if (r !== false) close(); }
        catch (e) { fail(e); }
        finally { b.disabled = false; }
      });
      mf.appendChild(b);
    });
    if (!actions || !actions.length) mf.remove();
    $(".close-x", back).addEventListener("click", close);
    back.addEventListener("mousedown", e => { if (e.target === back) close(); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(back);
    if (onOpen) onOpen(back, close);
    const first = $("input, select, textarea", back); if (first) setTimeout(() => first.focus(), 30);
    return { root: back, close };
  }
  function confirmBox(title, text, okLabel, cls) {
    return new Promise(resolve => {
      let done = false;
      const m = modal({
        title, body: `<p>${esc(text)}</p>`,
        actions: [{ label: "Go back", cls: "outline", onClick: () => { done = true; resolve(false); } },
        { label: okLabel || "Confirm", cls: cls || "", onClick: () => { done = true; resolve(true); } }]
      });
      const obs = new MutationObserver(() => { if (!document.body.contains(m.root)) { obs.disconnect(); if (!done) resolve(false); } });
      obs.observe(document.body, { childList: true });
    });
  }

  // ---------- sound for new orders ----------
  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach((t, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = i ? 1046 : 784; o.type = "sine";
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.16);
        o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.17);
      });
    } catch (e) { /* audio not allowed */ }
  }

  // ---------- topbar: notifications + user menu ----------
  function closeMenus(except) { $$(".dropdown").forEach(d => { if (d !== except) d.classList.add("hidden"); }); }
  document.addEventListener("click", e => { if (!e.target.closest(".dropdown, [data-menu]")) closeMenus(); });

  function initTopbar(opts) {
    opts = opts || {};
    const userBtn = $("#userBtn"), userDd = $("#userDropdown");
    if (userBtn) userBtn.addEventListener("click", () => { const h = userDd.classList.contains("hidden"); closeMenus(); userDd.classList.toggle("hidden", !h); });
    const logout = $("#logoutBtn");
    if (logout) logout.addEventListener("click", async () => { await api("POST", "/api/auth/logout"); location.href = "/login"; });
    const pw = $("#pwBtn");
    if (pw) pw.addEventListener("click", () => { closeMenus(); passwordModal(); });

    const bell = $("#bellBtn"), panel = $("#notifPanel");
    let lastUnread = null, lastTop = null;
    async function load() {
      try {
        const r = await api("GET", "/api/notifications");
        const dot = $("#bellDot");
        dot.textContent = r.unread; dot.classList.toggle("hidden", !r.unread);
        const top = r.notifications[0] ? r.notifications[0].id : 0;
        if (lastTop !== null && top > lastTop) {
          const fresh = r.notifications.filter(n => n.id > lastTop);
          fresh.slice(0, 3).reverse().forEach(n => toast(n.body || "", "info", n.title));
          if (opts.onNew) opts.onNew(fresh);
          if (opts.sound) beep();
        }
        lastTop = top; lastUnread = r.unread;
        $("#notifList").innerHTML = r.notifications.length ? r.notifications.map(n =>
          `<a class="notif ${n.is_read ? "" : "unread"}" href="${esc(n.link || "#")}"><div class="t">${esc(n.title)}</div>admin123
           <div class="b">${esc(n.body || "")}</div><div class="w">${ago(n.created_at)}</div></a>`).join("")
          : `<div class="empty small"><div class="big">🔔</div>No notifications yet</div>`;
      } catch (e) { /* ignore polling errors */ }
    }
    if (bell) {
      bell.addEventListener("click", async () => {
        const h = panel.classList.contains("hidden"); closeMenus(); panel.classList.toggle("hidden", !h);
        if (h && lastUnread) { await api("POST", "/api/notifications/read"); load(); }
      });
      $("#notifList").addEventListener("click", e => { if (e.target.closest("a")) panel.classList.add("hidden"); });
      load();
      setInterval(load, opts.interval || 6000);
    }
    return { reload: load };
  }

  function passwordModal() {
    modal({
      title: "Change password",
      body: `<div class="field"><label>Current password</label><input class="input" type="password" id="pwCur"></div>
             <div class="field"><label>New password (min 6 characters)</label><input class="input" type="password" id="pwNew"></div>`,
      actions: [{ label: "Cancel", cls: "outline" }, {
        label: "Update password", onClick: async ({ root }) => {
          await api("PUT", "/api/me/password", { current: $("#pwCur", root).value, new: $("#pwNew", root).value });
          toast("Password updated");
        }
      }]
    });
  }

  // ---------- hash router ----------
  function router(routes, fallback) {
    function run() {
      const hash = location.hash.replace(/^#/, "") || fallback;
      for (const [pattern, fn] of routes) {
        const m = hash.match(pattern);
        if (m) { fn(...m.slice(1)); return; }
      }
      location.hash = fallback;
    }
    window.addEventListener("hashchange", run);
    run();
    return run;
  }
  function setActiveNav(name) { $$("[data-nav]").forEach(a => a.classList.toggle("active", a.dataset.nav === name)); }

  // ---------- charts (pure SVG, no libraries) ----------
  const PALETTE = ["#6d1b45", "#f2a541", "#3a6ea5", "#1f8f5f", "#b2467a", "#6b4fbb", "#d9603b", "#148074", "#8a7a80"];
  let tip;
  function showTip(e, text) {
    if (!tip) { tip = document.createElement("div"); tip.className = "chart-tip"; document.body.appendChild(tip); }
    tip.textContent = text; tip.style.display = "block";
    tip.style.left = (e.clientX + 12) + "px"; tip.style.top = (e.clientY - 30) + "px";
  }
  function hideTip() { if (tip) tip.style.display = "none"; }
  function bindTips(el) {
    $$("[data-tip]", el).forEach(n => {
      n.addEventListener("mousemove", e => showTip(e, n.dataset.tip));
      n.addEventListener("mouseleave", hideTip);
    });
  }

  function barChart(el, data, o) {
    o = o || {};
    const W = 640, H = o.height || 240, pl = 46, pr = 10, pt = 14, pb = 30;
    const max = Math.max(1, ...data.map(d => d.value));
    const nice = niceMax(max);
    const bw = (W - pl - pr) / Math.max(1, data.length);
    const fmt = o.fmt || (v => v);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || "bar chart")}">`;
    for (let i = 0; i <= 4; i++) {
      const y = pt + (H - pt - pb) * (1 - i / 4);
      s += `<line class="axis" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" stroke-dasharray="${i ? "3 4" : ""}"/>`;
      s += `<text x="${pl - 8}" y="${y + 4}" text-anchor="end">${esc(o.axisFmt ? o.axisFmt(nice * i / 4) : Math.round(nice * i / 4))}</text>`;
    }
    const every = Math.ceil(data.length / 12);
    data.forEach((d, i) => {
      const h = (H - pt - pb) * (d.value / nice);
      const x = pl + i * bw + bw * 0.18, w = bw * 0.64, y = H - pb - h;
      s += `<rect class="bar" x="${x}" y="${y}" width="${w}" height="${Math.max(0, h)}" rx="${Math.min(6, w / 3)}" fill="${o.color || PALETTE[0]}" data-tip="${esc(d.label + ": " + fmt(d.value))}"/>`;
      if (i % every === 0) s += `<text x="${x + w / 2}" y="${H - 10}" text-anchor="middle">${esc(d.label)}</text>`;
    });
    s += "</svg>";
    el.innerHTML = s; el.classList.add("chart"); bindTips(el);
  }
  function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p; return 10 * p; }

  function donut(el, data, o) {
    o = o || {};
    const total = data.reduce((a, d) => a + d.value, 0) || 1;
    const R = 70, r = 46, C = 90;
    let a0 = -Math.PI / 2, s = `<svg viewBox="0 0 180 180" style="max-width:180px">`;
    if (data.length === 1) s += `<circle cx="${C}" cy="${C}" r="${(R + r) / 2}" fill="none" stroke="${PALETTE[0]}" stroke-width="${R - r}" data-tip="${esc(data[0].name)}"/>`;
    else data.forEach((d, i) => {
      const a1 = a0 + (d.value / total) * Math.PI * 2;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (ang, rad) => [C + rad * Math.cos(ang), C + rad * Math.sin(ang)];
      const [x0, y0] = p(a0, R), [x1, y1] = p(a1, R), [x2, y2] = p(a1, r), [x3, y3] = p(a0, r);
      s += `<path d="M${x0} ${y0} A${R} ${R} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${r} ${r} 0 ${large} 0 ${x3} ${y3}Z" fill="${PALETTE[i % PALETTE.length]}" data-tip="${esc(d.name + ": " + (o.fmt ? o.fmt(d.value) : d.value) + " (" + Math.round(d.value / total * 100) + "%)")}"/>`;
      a0 = a1;
    });
    s += `<text x="${C}" y="${C - 2}" text-anchor="middle" style="font-size:20px;font-weight:700;fill:#4a0f2f">${esc(o.center || "")}</text>`;
    s += `<text x="${C}" y="${C + 16}" text-anchor="middle">${esc(o.centerSub || "")}</text></svg>`;
    const legend = data.map((d, i) => `<div class="li"><span class="sw" style="background:${PALETTE[i % PALETTE.length]}"></span>
      <span class="grow">${esc(d.name)}</span><b>${esc(o.fmt ? o.fmt(d.value) : d.value)}</b></div>`).join("");
    el.innerHTML = `<div class="row gap-lg" style="align-items:center;flex-wrap:wrap"><div class="chart" style="flex:none;width:170px">${s}</div><div class="legend grow">${legend || '<span class="muted">No data yet</span>'}</div></div>`;
    bindTips(el);
  }

  function hbars(el, data, o) {
    o = o || {};
    const max = Math.max(1, ...data.map(d => d.value));
    el.innerHTML = data.length ? data.map(d => `<div class="hbar"><div class="top"><span>${esc(d.name)}</span><b>${esc(o.fmt ? o.fmt(d.value) : d.value)}</b></div>
      <div class="track"><div class="fill" style="width:${(d.value / max * 100).toFixed(1)}%"></div></div></div>`).join("")
      : `<div class="muted small">No data yet</div>`;
  }

  global.UI = {
    $, $$, esc, api, money, parseTs, fmtTime, fmtDate, dayLabel, when, ago, initials, STATUS, statusBadge, payBadge, vegDot,
    typeLabel, floorLabel, picStyle, picInner, toast, fail, modal, confirmBox, beep, initTopbar, router, setActiveNav,
    barChart, donut, hbars, PALETTE,
  };
})(window);

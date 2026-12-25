/* Delivery role: assigned classroom deliveries, pickup from the counter, OTP handover. */
(function () {
  "use strict";
  const { $, $$, esc, api, money, fmtTime, when, parseTs, STATUS, statusBadge, payBadge, vegDot, floorLabel,
          toast, fail, modal, router, setActiveNav, beep } = UI;
  const view = $("#view");
  let poll = null;
  const stop = () => { if (poll) { clearInterval(poll); poll = null; } };
  let refresh = () => {};

  const WA_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.14 1.6 5.95L.06 24l6.31-1.65a11.87 11.87 0 0 0 5.69 1.45h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 6.99 2.9a9.83 9.83 0 0 1 2.9 7c0 5.45-4.44 9.89-9.9 9.89Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/></svg>`;

  function waNumber(phone) {
    const d = String(phone || "").replace(/\D/g, "");
    if (d.length === 10) return "91" + d;
    if (d.length === 11 && d.startsWith("0")) return "91" + d.slice(1);
    if (d.length >= 11 && d.length <= 15) return d;
    return "";
  }

  function waMessages(o) {
    const name = o.student_name || "Customer";
    const place = [o.block, o.room ? `Room ${o.room}` : ""].filter(Boolean).join(", ");
    const dest = place ? ` (${place})` : "";
    return [
      {
        cls: "wa-1",
        label: "1. Picked up & coming",
        sub: "Order is picked up and on the way",
        text: `Hi ${name}, your order ${o.order_no} is picked up and coming${place ? " to " + place : ""}!`
      },
      {
        cls: "wa-2",
        label: "2. Reached destination, pickup please",
        sub: "Ask customer to collect the order",
        text: `Hi ${name}, I have reached your destination${dest} for order ${o.order_no}. Pickup please!`
      },
      {
        cls: "wa-3",
        label: "3. Order successfully delivered",
        sub: "Confirm successful delivery",
        text: `Hi ${name}, your order ${o.order_no} has been successfully delivered. Enjoy your meal!`
      }
    ];
  }

  function waLink(phone, text) {
    const num = waNumber(phone);
    return num ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : "";
  }

  function waButtons(o) {
    const hasNum = Boolean(waNumber(o.student_phone));
    const btns = waMessages(o).map(m => {
      const href = waLink(o.student_phone, m.text);
      if (!href) {
        return `<span class="wa-btn ${m.cls} wa-disabled" aria-disabled="true">
          <span class="wa-ico">${WA_SVG}</span>
          <span class="wa-txt">${esc(m.label)}<small>${esc(m.sub)}</small></span>
        </span>`;
      }
      return `<a class="wa-btn ${m.cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">
        <span class="wa-ico">${WA_SVG}</span>
        <span class="wa-txt">${esc(m.label)}<small>${esc(m.sub)}</small></span>
      </a>`;
    }).join("");
    return `<div class="wa-box">
      <div class="wa-title">
        <span>WhatsApp updates</span>
        <span class="wa-num">${hasNum ? esc(o.student_phone) : "No WhatsApp number"}</span>
      </div>
      <div class="wa-grid">${btns}</div>
    </div>`;
  }

  function card(o) {
    const due = parseTs(o.scheduled_for).getTime();
    const mins = Math.round((due - Date.now()) / 60000);
    const dueTxt = mins > 0 ? `in ${mins < 60 ? mins + " min" : Math.floor(mins / 60) + " h " + (mins % 60) + " min"}` : mins === 0 ? "now" : `${-mins} min late`;
    let action = "";
    if (o.status === "ready") action = `<button class="btn block saffron mt" data-pick="${o.id}">🛍️ Picked up from canteen</button>`;
    else if (o.status === "out_for_delivery") action = `<button class="btn block success mt" data-deliver="${o.id}">✅ Deliver with OTP</button>`;
    else action = `<div class="banner warn mt small" style="margin-bottom:0">⏳ The kitchen is still on it (${esc((STATUS[o.status] || {}).label || o.status)}). You'll get a notification when it's packed.</div>`;
    return `<div class="deliv-card">
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <div class="loc">${esc(o.block)} · Room ${esc(o.room)}<small>${floorLabel(o.floor)} · ${esc(o.period || "")}</small></div>
        <div class="right">${statusBadge(o.status)}<div class="small bold mt" style="margin-top:6px;color:${mins < 0 ? "var(--danger)" : "inherit"}">⏰ ${esc(fmtTime(o.scheduled_for))} · ${dueTxt}</div></div>
      </div>
      <div class="row wrap mt small" style="gap:6px"><b>${esc(o.order_no)}</b> · ${esc(o.student_name)}${o.class_name ? ` <span class="class-pill sm">${esc(o.class_name)}</span>` : ""}${o.student_phone ? ` · <a href="tel:${esc(o.student_phone)}">📞 ${esc(o.student_phone)}</a>` : ""}</div>
      <ul class="small" style="margin:8px 0;padding-left:0;list-style:none">${o.items.map(i => `<li class="row" style="gap:6px">${vegDot(i.is_veg)}<b>${i.qty}×</b> ${esc(i.name)}</li>`).join("")}</ul>
      ${o.instructions ? `<div class="tiny" style="background:var(--warning-soft);padding:5px 9px;border-radius:8px">📝 ${esc(o.instructions)}</div>` : ""}
      <div class="row mt" style="justify-content:space-between">${o.payment_method === "cod" && o.payment_status === "pending"
        ? `<span class="badge pay-pending plain">💵 Collect ${money(o.total)} cash</span>` : payBadge(o)}<b>${money(o.total)}</b></div>
      ${action}
      ${waButtons(o)}
    </div>`;
  }

  function deliverModal(o) {
    const cod = o.payment_method === "cod" && o.payment_status === "pending";
    modal({
      title: `Deliver ${o.order_no}`,
      body: `<p class="center">Ask <b>${esc(o.student_name)}</b> for the 4-digit OTP on their order screen.</p>
        <div class="otp-inputs">${[0, 1, 2, 3].map(i => `<input inputmode="numeric" maxlength="1" aria-label="Digit ${i + 1}">`).join("")}</div>
        ${cod ? `<label class="check banner warn"><input type="checkbox" id="cashOk"> I collected ${money(o.total)} in cash</label>` : `<div class="banner ok">Paid by UPI · nothing to collect</div>`}`,
      onOpen: root => {
        const ins = $$(".otp-inputs input", root);
        ins.forEach((inp, i) => {
          inp.addEventListener("input", () => { inp.value = inp.value.replace(/\D/g, "").slice(-1); if (inp.value && ins[i + 1]) ins[i + 1].focus(); });
          inp.addEventListener("keydown", e => { if (e.key === "Backspace" && !inp.value && ins[i - 1]) ins[i - 1].focus(); });
        });
      },
      actions: [{ label: "Cancel", cls: "outline" }, {
        label: "Confirm delivery", cls: "success", onClick: async ({ root }) => {
          const otp = $$(".otp-inputs input", root).map(i => i.value).join("");
          if (otp.length !== 4) throw new Error("Enter all 4 digits of the OTP.");
          await api("POST", `/api/delivery/orders/${o.id}/deliver`, { otp, cash_collected: cod ? $("#cashOk", root).checked : false });
          toast(`${o.order_no} delivered`, "", "Well done!");
          refresh();
          const deliveredMsg = waMessages(o)[2];
          const href = waLink(o.student_phone, deliveredMsg.text);
          if (href) {
            setTimeout(() => modal({
              title: `${o.order_no} Delivered!`,
              body: `<p class="center">Send the delivery confirmation to <b>${esc(o.student_name)}</b> on WhatsApp (${esc(o.student_phone)}):</p>
                <a class="wa-btn wa-3 mt" href="${esc(href)}" target="_blank" rel="noopener noreferrer">
                  <span class="wa-ico">${WA_SVG}</span>
                  <span class="wa-txt">${esc(deliveredMsg.label)}<small>${esc(deliveredMsg.sub)}</small></span>
                </a>`,
              actions: [{ label: "Done", cls: "outline" }]
            }), 150);
          }
        }
      }]
    });
  }

  async function renderActive() {
    stop(); setActiveNav("active");
    let orders = [], sig = "";
    const draw = () => {
      const onWay = orders.filter(o => o.status === "out_for_delivery");
      const ready = orders.filter(o => o.status === "ready");
      const waiting = orders.filter(o => !["ready", "out_for_delivery"].includes(o.status));
      const cash = orders.filter(o => o.payment_method === "cod" && o.payment_status === "pending").reduce((a, o) => a + o.total, 0);
      const sec = (t, list) => list.length ? `<div class="section-title"><h2>${t}</h2><span class="line"></span><span class="muted small">${list.length}</span></div>
        <div class="grid cols-2">${list.map(card).join("")}</div>` : "";
      view.innerHTML = `<div class="page-head" style="margin-top:26px"><div><h1>Hi ${esc(ME.name.split(" ")[0])} 👋</h1><p>${orders.length ? `${orders.length} deliveries assigned to you` : "No deliveries assigned right now"}</p></div></div>
        <div class="grid cols-3 mb">
          <div class="kpi gold"><div class="lbl">On the way</div><div class="val">${onWay.length}</div><div class="ic">🛵</div></div>
          <div class="kpi"><div class="lbl">Ready to pick up</div><div class="val">${ready.length}</div><div class="ic">🛍️</div></div>
          <div class="kpi green"><div class="lbl">Cash to collect</div><div class="val">${money(cash)}</div><div class="ic">💵</div></div>
        </div>
        ${orders.length ? sec("🛵 On the way", onWay) + sec("🛍️ Ready at the counter", ready) + sec("⏳ Being prepared", waiting)
          : `<div class="card"><div class="empty"><div class="big">☕</div><h3>All clear</h3><p>New deliveries show up here as soon as the canteen assigns them.</p></div></div>`}`;
      $$("[data-pick]").forEach(b => b.addEventListener("click", async () => {
        b.disabled = true;
        try { await api("POST", `/api/delivery/orders/${b.dataset.pick}/pickup`); toast("Marked out for delivery. The customer has been told."); load(); }
        catch (e) { fail(e); b.disabled = false; }
      }));
      $$("[data-deliver]").forEach(b => b.addEventListener("click", () => deliverModal(orders.find(o => o.id === Number(b.dataset.deliver)))));
    };
    const load = async () => {
      try {
        const r = await api("GET", "/api/delivery/orders?scope=active");
        r.orders.sort((a, b) => ({ out_for_delivery: 0, ready: 1 }[a.status] ?? 2) - ({ out_for_delivery: 0, ready: 1 }[b.status] ?? 2) || a.scheduled_for.localeCompare(b.scheduled_for));
        const s = r.orders.map(o => o.id + o.status + o.updated_at + (o.student_phone || "")).join("|");
        orders = r.orders;
        if (s !== sig) { sig = s; draw(); }
      } catch (e) { /* keep last */ }
    };
    refresh = load;
    view.innerHTML = `<div class="loader"></div>`;
    await load();
    poll = setInterval(load, 6000);
  }

  async function renderDone() {
    stop(); setActiveNav("done");
    view.innerHTML = `<div class="loader"></div>`;
    const { orders } = await api("GET", "/api/delivery/orders?scope=done");
    refresh = renderDone;
    const cash = orders.filter(o => o.payment_method === "cod").reduce((a, o) => a + o.total, 0);
    view.innerHTML = `<div class="page-head" style="margin-top:26px"><div><h1>Delivered today</h1><p>${orders.length} deliveries · ${money(cash)} cash collected to hand over at the counter</p></div></div>
      ${orders.length ? `<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Delivered</th><th>Classroom</th><th>Customer</th><th>Payment</th><th>Total</th><th>WhatsApp</th></tr></thead><tbody>
        ${orders.map(o => {
          const dm = waMessages(o)[2];
          const href = waLink(o.student_phone, dm.text);
          const wa = href
            ? `<a class="wa-btn wa-3 wa-sm" href="${esc(href)}" target="_blank" rel="noopener noreferrer"><span class="wa-ico">${WA_SVG}</span>Delivered</a>`
            : `<span class="tiny muted">No number</span>`;
          return `<tr><td><b>${esc(o.order_no)}</b></td><td>${esc(fmtTime(o.completed_at))}</td><td>${esc(o.block)} · ${esc(o.room)}</td><td>${esc(o.student_name)}${o.class_name ? `<div class="tiny muted">${esc(o.class_name)}</div>` : ""}${o.student_phone ? `<div class="tiny muted">${esc(o.student_phone)}</div>` : ""}</td><td>${payBadge(o)}</td><td><b>${money(o.total)}</b></td><td>${wa}</td></tr>`;
        }).join("")}
        </tbody></table></div></div>` : `<div class="card"><div class="empty"><div class="big">🛵</div>No deliveries completed yet today.</div></div>`}`;
  }

  UI.initTopbar({ sound: true, onNew: () => refresh() });
  const safe = fn => (...a) => fn(...a).catch(fail);
  router([[/^\/active$/, safe(renderActive)], [/^\/done$/, safe(renderDone)]], "/active");
})();

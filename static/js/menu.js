/* Products & stock screen, shared by Sales and Admin.
   Sales: change stock and switch dishes on or off.  Admin: also add, edit, photograph and delete dishes and categories. */
(function (global) {
  "use strict";
  const { $, $$, esc, api, money, vegDot, picStyle, picInner, toast, fail, modal, confirmBox } = UI;
  const S = { q: "", cat: "all" };

  async function render(view, opts) {
    opts = opts || {};
    const canEdit = !!opts.canEdit;
    const changed = opts.onChange || (() => {});
    const again = () => render(view, opts).catch(fail);
    view.innerHTML = `<div class="loader"></div>`;
    const { categories, items } = await api("GET", "/api/staff/menu");
    const cats = Object.fromEntries(categories.map(c => [c.id, c]));
    const low = items.filter(i => i.available && i.stock <= 5).length;
    view.innerHTML = `<div class="page-head"><div><div class="eyebrow">${canEdit ? "Admin · Menu" : "Sales · Products"}</div>
        <h1>${canEdit ? "Menu &amp; categories" : "Products &amp; stock"}</h1>
        <p>${items.length} dishes · ${items.filter(i => i.available).length} on the menu · ${low} low on stock</p></div>
      <div class="row wrap">${canEdit ? `<button class="btn outline" id="manageCats">Categories</button><button class="btn" id="addItem">+ Add dish</button>`
        : `<span class="tag" title="Only the admin can add or edit dishes">🔒 Dishes are managed by the admin</span>`}</div></div>
      <div class="toolbar"><div class="search"><input class="input" id="mq" placeholder="Search dishes" value="${esc(S.q)}"></div>
        <select class="input" id="mcat" style="max-width:220px"><option value="all">All categories</option>${categories.map(c => `<option value="${c.id}" ${String(c.id) === String(S.cat) ? "selected" : ""}>${esc(c.icon || "")} ${esc(c.name)}</option>`).join("")}</select>
        <button class="btn ghost sm" id="restockAll" title="Set every dish's stock to at least 40">Morning restock</button></div>
      <div class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Dish</th><th>Category</th><th>Price</th><th>Prep</th><th>Stock today</th><th>On menu</th>${canEdit ? "<th>Special</th><th></th>" : ""}</tr></thead>
      <tbody id="mbody"></tbody></table></div></div>`;
    const cols = canEdit ? 8 : 6;
    const draw = () => {
      const q = S.q.toLowerCase();
      const list = items.filter(i => (S.cat === "all" || String(i.category_id) === String(S.cat)) && (!q || i.name.toLowerCase().includes(q)));
      $("#mbody", view).innerHTML = list.map(i => `<tr data-id="${i.id}" class="${i.available ? "" : "off"}">
        <td><div class="row" style="gap:12px;flex-wrap:nowrap"><div class="thumb" ${i.image ? picStyle(i) : `style="background:${esc((cats[i.category_id] || {}).color || "#f6e9ef")}"`}>${picInner(i)}</div>
          <div><div class="row" style="gap:6px">${vegDot(i.is_veg)}<b>${esc(i.name)}</b>${i.is_special ? `<span class="badge plain special">Special</span>` : ""}</div><div class="tiny muted" style="max-width:280px">${esc(i.description || "")}</div></div></div></td>
        <td class="small">${esc(i.category)}</td><td><b>${money(i.price)}</b></td><td class="small">${i.prep_minutes} min</td>
        <td><div class="stock-ctl ${i.stock <= 5 ? "low" : ""}"><button data-st="-5" title="Less 5">−</button><input value="${i.stock}" data-stock inputmode="numeric" aria-label="Stock"><button data-st="5" title="Add 5">+</button></div></td>
        <td><label class="switch"><input type="checkbox" data-tog="available" ${i.available ? "checked" : ""}><span></span></label></td>
        ${canEdit ? `<td><label class="switch"><input type="checkbox" data-tog="is_special" ${i.is_special ? "checked" : ""}><span></span></label></td>
        <td><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn ghost sm" data-edit title="Edit">✏️</button><button class="btn ghost sm" data-img title="Photo">📷</button><button class="btn ghost sm" data-del title="Delete">🗑️</button></div></td>` : ""}</tr>`).join("")
        || `<tr><td colspan="${cols}"><div class="empty">No dishes match.</div></td></tr>`;
    };
    const item = tr => items.find(i => i.id === Number(tr.dataset.id));
    const save = async (it, data) => { const r = await api("PUT", `/api/staff/menu/${it.id}`, data); Object.assign(it, r.item); return r.item; };
    $("#mbody", view).addEventListener("click", async e => {
      const tr = e.target.closest("tr[data-id]"); if (!tr) return;
      const it = item(tr);
      try {
        if (e.target.closest("[data-st]")) {
          const v = Math.max(0, it.stock + Number(e.target.closest("[data-st]").dataset.st));
          await save(it, { stock: v }); draw(); changed();
        } else if (canEdit && e.target.closest("[data-edit]")) itemForm(it, categories, again);
        else if (canEdit && e.target.closest("[data-img]")) imageForm(it, again);
        else if (canEdit && e.target.closest("[data-del]")) {
          if (!(await confirmBox(`Delete ${it.name}?`, "It disappears from the menu for good. Past orders keep their records. To hide it for today only, switch off 'On menu' instead.", "Delete dish", "danger"))) return;
          await api("DELETE", `/api/staff/menu/${it.id}`); toast(`${it.name} deleted`); again();
        }
      } catch (err) { fail(err); }
    });
    $("#mbody", view).addEventListener("change", async e => {
      const tr = e.target.closest("tr[data-id]"); if (!tr) return;
      const it = item(tr);
      try {
        if (e.target.dataset.tog) { await save(it, { [e.target.dataset.tog]: e.target.checked }); toast(`${it.name} updated`); draw(); }
        else if (e.target.hasAttribute("data-stock")) {
          const v = parseInt(e.target.value, 10);
          if (isNaN(v) || v < 0) { e.target.value = it.stock; return toast("Stock must be 0 or more.", "error"); }
          await save(it, { stock: v }); toast(`${it.name}: ${v} in stock`); draw(); changed();
        }
      } catch (err) { fail(err); draw(); }
    });
    $("#mq", view).addEventListener("input", e => { S.q = e.target.value; draw(); });
    $("#mcat", view).addEventListener("change", e => { S.cat = e.target.value; draw(); });
    if (canEdit) {
      $("#addItem", view).addEventListener("click", () => itemForm(null, categories, again));
      $("#manageCats", view).addEventListener("click", () => categoriesModal(categories, items, again));
    }
    $("#restockAll", view).addEventListener("click", async () => {
      const lowList = items.filter(i => i.stock < 40);
      if (!lowList.length) return toast("Every dish already has 40 or more.", "info");
      if (!(await confirmBox("Morning restock", `Set stock to 40 for ${lowList.length} dishes that have less?`, "Restock"))) return;
      try { for (const it of lowList) await save(it, { stock: 40 }); toast(`${lowList.length} dishes restocked`); draw(); changed(); } catch (err) { fail(err); }
    });
    draw();
  }

  function itemForm(it, categories, done) {
    if (!categories.length) return toast("Add a category first.", "error");
    const v = it || { name: "", description: "", price: "", category_id: categories[0].id, is_veg: 1, prep_minutes: 10, stock: 50, emoji: "🍽️", is_special: 0, available: 1 };
    modal({
      title: it ? `Edit ${it.name}` : "Add a dish",
      body: `<form class="form-grid" id="itemForm" onsubmit="return false">
        <div class="field full"><label>Dish name</label><input class="input" name="name" value="${esc(v.name)}" maxlength="60"></div>
        <div class="field full"><label>Short description</label><input class="input" name="description" value="${esc(v.description || "")}" maxlength="200"></div>
        <div class="field"><label>Category</label><select class="input" name="category_id">${categories.map(c => `<option value="${c.id}" ${c.id === v.category_id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
        <div class="field"><label>Price (₹)</label><input class="input" name="price" type="number" min="1" step="0.5" value="${esc(v.price)}"></div>
        <div class="field"><label>Prep time (minutes)</label><input class="input" name="prep_minutes" type="number" min="1" max="120" value="${esc(v.prep_minutes)}"></div>
        <div class="field"><label>Stock for today</label><input class="input" name="stock" type="number" min="0" value="${esc(v.stock)}"></div>
        <div class="field"><label>Image</label>
          <div class="row" style="gap:10px;align-items:center">
            <div class="thumb" id="itemImgPrev" ${v.image ? picStyle(v, "#f6e9ef") : 'style="background:#f6e9ef"'}>${v.image ? "" : "📷"}</div>
            <input class="input" type="file" id="itemImgFile" accept="image/png,image/jpeg,image/webp,image/gif" style="padding:6px 8px;flex:1;min-width:0">
          </div>
        </div>
        <div class="field"><label>Type</label><select class="input" name="is_veg"><option value="1" ${v.is_veg ? "selected" : ""}>Veg</option><option value="0" ${v.is_veg ? "" : "selected"}>Contains egg</option></select></div>
        <label class="check full"><input type="checkbox" name="is_special" ${v.is_special ? "checked" : ""}> Show as chef's special</label>
      </form>`,
      onOpen: root => $("#itemImgFile", root).addEventListener("change", e => {
        const f = e.target.files[0]; if (!f) return;
        const url = URL.createObjectURL(f);
        const p = $("#itemImgPrev", root);
        p.style.backgroundImage = `url('${url}')`;
        p.textContent = "";
      }),
      actions: [{ label: "Cancel", cls: "outline" }, {
        label: it ? "Save changes" : "Add dish", onClick: async ({ root }) => {
          const f = $("#itemForm", root);
          const d = Object.fromEntries(new FormData(f).entries());
          d.is_special = f.querySelector("[name=is_special]").checked; d.is_veg = d.is_veg === "1";
          d.emoji = v.emoji || "🍽️";
          const imgFile = $("#itemImgFile", root).files[0];
          const res = it ? await api("PUT", `/api/staff/menu/${it.id}`, d) : await api("POST", "/api/staff/menu", d);
          const itemId = it ? it.id : (res.id || (res.item && res.item.id));
          if (imgFile && itemId) {
            const fd = new FormData();
            fd.append("image", imgFile);
            await api("POST", `/api/staff/menu/${itemId}/image`, fd);
          }
          toast(it ? "Dish updated" : `${d.name} added to the menu`); done();
        }
      }]
    });
  }

  function imageForm(it, done) {
    modal({
      title: `Photo for ${it.name}`,
      body: `<div class="center"><div class="item-card" style="max-width:240px;margin:0 auto"><div class="pic" id="prev" ${picStyle(it, "#f6e9ef")}>${picInner(it)}</div></div>
        <p class="small muted mt">PNG, JPG, WEBP or GIF up to 3 MB. A square photo looks best.</p>
        <input type="file" id="imgFile" accept="image/png,image/jpeg,image/webp,image/gif" class="input"></div>`,
      onOpen: root => $("#imgFile", root).addEventListener("change", e => {
        const f = e.target.files[0]; if (!f) return;
        const url = URL.createObjectURL(f); const p = $("#prev", root); p.style.backgroundImage = `url('${url}')`; p.textContent = "";
      }),
      actions: [{ label: "Cancel", cls: "outline" }, {
        label: "Upload photo", onClick: async ({ root }) => {
          const f = $("#imgFile", root).files[0];
          if (!f) throw new Error("Choose a photo first.");
          const fd = new FormData(); fd.append("image", f);
          await api("POST", `/api/staff/menu/${it.id}/image`, fd); toast("Photo updated"); done();
        }
      }]
    });
  }

  function categoriesModal(categories, items, done) {
    const count = id => items.filter(i => i.category_id === id).length;
    const m = modal({
      title: "Menu categories", wide: true,
      body: `<p class="small muted">Rename, reorder or remove the sections customers see on the menu. A category must be empty before you delete it.</p>
        <div class="table-wrap"><table class="table"><thead><tr><th>Icon</th><th>Name</th><th>Order</th><th>Dishes</th><th></th></tr></thead><tbody id="catRows">
        ${categories.map(c => `<tr data-cid="${c.id}"><td><input class="input" data-k="icon" value="${esc(c.icon || "")}" maxlength="8" style="width:64px"></td>
          <td><input class="input" data-k="name" value="${esc(c.name)}" maxlength="40"></td>
          <td><input class="input" data-k="sort" type="number" value="${c.sort}" style="width:80px"></td>
          <td class="small">${count(c.id)}</td>
          <td><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn sm outline" data-save>Save</button><button class="btn ghost sm" data-delc title="Delete">🗑️</button></div></td></tr>`).join("")}
        </tbody></table></div>
        <h4 class="mt">Add a category</h4>
        <div class="form-grid"><div class="field"><label>Name</label><input class="input" id="cName" maxlength="40" placeholder="e.g. Chaat Corner"></div>
          <div class="field"><label>Icon (emoji)</label><input class="input" id="cIcon" maxlength="8" value="🍽️"></div>
          <div class="field"><label>Card colour</label><input class="input" id="cColor" type="color" value="#fde8d7"></div>
          <div class="field" style="align-self:end"><button class="btn" id="cAdd">Add category</button></div></div>`,
      actions: [{ label: "Done", cls: "outline", onClick: () => { done(); } }],
    });
    const root = m.root;
    $("#catRows", root).addEventListener("click", async e => {
      const tr = e.target.closest("tr[data-cid]"); if (!tr) return;
      const id = Number(tr.dataset.cid);
      try {
        if (e.target.closest("[data-save]")) {
          const d = {}; $$("[data-k]", tr).forEach(i => { d[i.dataset.k] = i.value; });
          await api("PUT", `/api/admin/categories/${id}`, d); toast("Category saved");
        } else if (e.target.closest("[data-delc]")) {
          const c = categories.find(x => x.id === id);
          if (!(await confirmBox(`Delete ${c.name}?`, "The category is removed from the menu.", "Delete category", "danger"))) return;
          await api("DELETE", `/api/admin/categories/${id}`); toast("Category deleted"); tr.remove();
        }
      } catch (err) { fail(err); }
    });
    $("#cAdd", root).addEventListener("click", async () => {
      try {
        await api("POST", "/api/staff/categories", { name: $("#cName", root).value, icon: $("#cIcon", root).value, color: $("#cColor", root).value });
        toast("Category added"); m.close(); done();
      } catch (err) { fail(err); }
    });
  }

  global.MenuManager = { render };
})(window);

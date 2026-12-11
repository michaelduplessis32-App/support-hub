/* =====================================================================
   AHT Support Hub – change the case itself: category and sub category, the company (found by practice
   number or name), and the company's contacts (see them, add one, make one the case contact).
   Needs connector version 7; every change is made under the consultant's own NetSuite login.
   ===================================================================== */
const CE = { res: null, subs: null, subsFor: "" };
const ceCan = (a) => S.demo || (typeof nsLiveNow === "function" && nsLiveNow() && nsCan(a));
const ceOld = () => '<div class="help" style="margin:4px 0 0">This needs the newer NetSuite connector (version 7). It\'s on the list for the CRM administrator.</div>';

/** Is this status a closing one (Closed, Resolved…)? */
const ceIsClosing = (statusId) => { const st = ((W.ns && W.ns.statuses) || []).find((x) => x.id === statusId); return !!(st && /closed|resolved|solved/i.test(st.name)); };
/** The case's category and sub category as chosen in the form (or as they are on the case). */
function ceChosen() {
  const n = (W.ns && W.ns.case) || {};
  const cat = wf("ceCat", n.categoryId || ""), sub = wf("ceSub", cat === (n.categoryId || "") ? n.subcategoryId || "" : "");
  const subs = CE.subsFor && CE.subsFor === cat ? CE.subs || [] : cat === (n.categoryId || "") ? W.ns.subcategories || [] : [];
  return { cat, sub, subs, changed: cat !== (n.categoryId || "") || sub !== (n.subcategoryId || ""), needsSub: !!(n.subcategoryField && subs.length) };
}
/** Category and sub category, with the same lists as NetSuite (sub categories follow the category). Shown with the Status. */
/** A list of options that always holds the case's own value (NetSuite can leave out an inactive or filtered one). */
function ceWithCurrent(list, id, name) {
  const xs = (list || []).slice();
  if (id && !xs.some((o) => String(o.id) === String(id))) xs.unshift({ id: String(id), name: name || `(current, number ${id})` });
  return xs;
}
/** Connector before version 10: it reads NetSuite's standard Category, not the case's AHT|CATEGORY field. */
function ceOldCat() { return !S.demo && typeof NSCAP !== "undefined" && Number(NSCAP.version) > 0 && Number(NSCAP.version) < 10; }
const CE_OLDCAT_NOTE = `<div class="help" style="color:var(--amber);margin-top:2px">This NetSuite connector reads NetSuite's standard Category, not the case's <b>AHT|CATEGORY</b> and <b>AHT|SUB-CATEGORY</b>, so they may differ from NetSuite. Saving the category is off until the CRM administrator uploads connector version 10.</div>`;
function wCategoryRow() {
  const n = W.ns && W.ns.case; if (!n) return "";
  const oldCat = ceOldCat();
  const canCat = ceCan("setCategory") && !oldCat, x0 = ceChosen();
  const cats = ceWithCurrent(W.ns.categories, n.categoryId, n.category);
  const x = { ...x0, subs: x0.cat === (n.categoryId || "") ? ceWithCurrent(x0.subs, n.subcategoryId, n.subcategory) : x0.subs };
  if (!cats.length && (n.category || n.subcategory)) return `<div class="wrow cecat"><span><b>Category:</b> ${esc(n.category || "(none)")}${n.subcategoryField || n.subcategory ? ` · <b>Sub category:</b> ${esc(n.subcategory || "(none)")}` : ""}</span></div>${oldCat ? CE_OLDCAT_NOTE : canCat ? "" : ceOld()}`;
  const closing = ceIsClosing(wf("status", n.status)) && wf("status", n.status) !== n.status;
  const missing = closing && (!x.cat || (x.needsSub && !x.sub));
  return `<div class="wrow cecat ${closing ? "closing" : ""}" style="flex-wrap:wrap;align-items:flex-end">
      <label class="field" style="flex:1 1 220px;margin:0">Category${cats.length ? `<select class="inp small" data-wf="ceCat" ${canCat ? "" : "disabled"} aria-required="${closing}"><option value="">(none)</option>${cats.map((c) => `<option value="${esc(c.id)}" ${x.cat === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>` : `<span class="muted">${esc(n.category || "Not set")}</span>`}</label>
      <label class="field" style="flex:1 1 220px;margin:0">Sub category${n.subcategoryField || x.subs.length ? `<select class="inp small" data-wf="ceSub" ${canCat && (x.subs.length || !x.cat) ? "" : "disabled"} aria-required="${closing && x.needsSub}"><option value="">${CE.subsFor === x.cat && CE.subs === null && x.cat ? "Loading…" : x.cat && !x.subs.length ? "None for this category" : "(none)"}</option>${x.subs.map((c) => `<option value="${esc(c.id)}" ${x.sub === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>` : `<span class="muted">${esc(n.subcategory || "Not set")}</span>`}</label>
      <button class="btn2 small" type="button" data-ce="saveCat" ${canCat && x.changed && !wBusy("ceCat") ? "" : "disabled"}>${wBusy("ceCat") ? "Saving…" : "Save category"}</button></div>
    ${closing ? `<div class="help ${missing ? "warnline" : ""}" style="margin-top:2px">${missing ? "<b>Before closing:</b> choose the category" + (x.needsSub ? " and sub category" : "") + "." : "Check the category and sub category: they're saved with the status when you close the case."}</div>` : ""}
    ${oldCat ? CE_OLDCAT_NOTE : canCat ? "" : ceOld()}${wMsg("ceCat")}`;
}
function wCaseEdit() {
  const n = W.ns && W.ns.case;
  if (!n) return "";
  const cats = W.ns.categories || [], canCat = ceCan("setCategory");
  const cat = wf("ceCat", n.categoryId || "");
  const subs = CE.subsFor && CE.subsFor === cat ? CE.subs || [] : W.ns.subcategories || [];
  const sub = wf("ceSub", cat === (n.categoryId || "") ? n.subcategoryId || "" : "");
  const contacts = W.ns.contacts || [];
  const adding = W.f.ceAdding;
  const res = CE.res;
  return `<section class="wcard" id="wCaseEdit"><h3>Case details you can change</h3>
    <div class="help" style="margin-top:0">The category and sub category are under <b>Status</b> above.</div>
    <h4 class="ceh">Company</h4>
    <div class="cerow"><div><b>${esc(n.companyText || "No company")}</b>${n.practice || n.companyCode ? ` <span class="muted">· ${esc([n.practice ? "Practice " + n.practice : "", n.companyCode].filter(Boolean).join(" · "))}</span>` : ""}</div>
      ${W.f.ceCoOpen ? "" : `<button class="btn2 small" type="button" data-ce="coOpen" ${ceCan("setCompany") ? "" : "disabled"}>Change company</button>`}</div>
    ${W.f.ceCoOpen ? `<div class="ceco">
      <div class="wrow" style="flex-wrap:wrap"><label class="field" style="flex:1 1 260px;margin:0">Find by practice number or name<input class="inp small" data-wf="ceCoQ" id="ceCoQ" value="${esc(wf("ceCoQ"))}" placeholder="e.g. 0123456 or Clover" autocomplete="off"></label>
        <button class="btn small" type="button" data-ce="coFind" ${wBusy("ceFind") ? "disabled" : ""}>${wBusy("ceFind") ? "Searching…" : "Search"}</button><button class="btn2 small" type="button" data-ce="coClose">Cancel</button></div>
      ${res ? res.length ? `<ul class="celist">${res.map((r, i) => `<li><span><b>${esc(r.name)}</b> <span class="muted">${esc([r.practice ? "Practice " + r.practice : "", r.code, r.phone].filter(Boolean).join(" · "))}</span></span>${String(r.id) === String(n.company) ? '<span class="pill">On the case now</span>' : `<button class="btn2 small" type="button" data-ce="coUse" data-i="${i}" ${wBusy("ceCo") ? "disabled" : ""}>Link to the case</button>`}</li>`).join("")}</ul>` : '<div class="muted">No company matches. Try fewer letters or the practice number.</div>' : ""}
      <div class="help">Moving the case to another company clears the case's contact (it belongs to the old company). Choose the new contact under Contacts afterwards.</div>
    </div>` : ""}
    ${ceCan("setCompany") ? "" : ceOld()}${wMsg("ceFind")}${wMsg("ceCo")}
    <h4 class="ceh">Contacts at ${esc(n.companyText || "the company")} <span class="muted" style="font-weight:400">(${contacts.length})</span></h4>
    ${contacts.length ? `<ul class="celist">${contacts.map((c) => { const onCase = (c.id && String(c.id) === String(n.contact)) || (!c.id && lc(c.email) && lc(c.email) === lc(n.contactEmail));
      return `<li><span><b>${esc(c.name || "(no name)")}</b>${c.title ? ` <span class="muted">· ${esc(c.title)}</span>` : ""}<span class="muted" style="display:block;font-size:12.5px">${esc([c.email, c.phone].filter(Boolean).join(" · ") || "No email or phone")}</span></span>
        ${onCase ? '<span class="pill ok">Case contact</span>' : c.id && ceCan("setCompany") ? `<button class="btn2 small" type="button" data-ce="mkContact" data-id="${esc(c.id)}" ${wBusy("ceCt") ? "disabled" : ""}>Make case contact</button>` : ""}</li>`; }).join("")}</ul>` : '<div class="muted">No contacts on the company yet.</div>'}
    ${wMsg("ceCt")}
    ${adding ? `<div class="ceco"><div class="cegrid">
      <label class="field">First name<input class="inp small" data-wf="ceFirst" value="${esc(wf("ceFirst"))}" autocomplete="off"></label>
      <label class="field">Last name<input class="inp small" data-wf="ceLast" value="${esc(wf("ceLast"))}" autocomplete="off"></label>
      <label class="field">Email<input class="inp small" type="email" data-wf="ceMail" value="${esc(wf("ceMail"))}" autocomplete="off"></label>
      <label class="field">Phone<input class="inp small" type="tel" data-wf="cePhone" value="${esc(wf("cePhone"))}" autocomplete="off"></label>
      <label class="field">Job title<input class="inp small" data-wf="ceTitle" value="${esc(wf("ceTitle"))}" autocomplete="off"></label></div>
      <label class="wcheck"><input type="checkbox" data-wf="ceOnCase" ${wf("ceOnCase", "1") ? "checked" : ""}> <span>Make them the case contact</span></label>
      <div class="wrow"><button class="btn small" type="button" data-ce="addContact" ${wBusy("ceAdd") ? "disabled" : ""}>${wBusy("ceAdd") ? "Saving…" : "Add the contact"}</button><button class="btn2 small" type="button" data-ce="addCancel">Cancel</button></div>
    </div>` : `<div class="wrow"><button class="btn2 small" type="button" data-ce="addOpen" ${ceCan("addContact") && n.company ? "" : "disabled"}>+ Add a contact</button></div>`}
    ${ceCan("addContact") ? "" : ceOld()}${wMsg("ceAdd")}
  </section>`;
}

const ceReload = async () => { if (typeof wLoadNs === "function") await wLoadNs(); };
$("work").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-ce]"); if (!b) return;
  const n = W.ns && W.ns.case; if (!n) return;
  const a = b.dataset.ce;
  if (a === "coOpen") { W.f.ceCoOpen = "1"; CE.res = null; wRender(); const q = $("ceCoQ"); if (q) q.focus(); return; }
  if (a === "coClose") { W.f.ceCoOpen = ""; CE.res = null; wRender(); return; }
  if (a === "addOpen") { W.f.ceAdding = "1"; wRender(); const f = $("wBody").querySelector('[data-wf="ceFirst"]'); if (f) f.focus(); return; }
  if (a === "addCancel") { W.f.ceAdding = ""; wRender(); return; }
  if (a === "saveCat") {
    const cat = wf("ceCat", n.categoryId || ""), sub = wf("ceSub", n.subcategoryId || "");
    const p = { caseId: wNsId(), category: cat };
    if (n.subcategoryField || (CE.subs || []).length) p.subcategory = sub;
    return wDo("ceCat", async () => { await nsAct("setCategory", p); delete W.f.ceCat; delete W.f.ceSub; CE.subsFor = ""; await ceReload(); }, "Category saved on the case.");
  }
  if (a === "coFind") {
    const q = String(wf("ceCoQ", "")).trim();
    if (q.length < 2) { W.msg.ceFind = { ok: false, text: "Type at least 2 letters or digits." }; wRender(); return; }
    return wDo("ceFind", async () => { const r = await nsAct("searchCompany", { q }); CE.res = (r && r.results) || []; });
  }
  if (a === "coUse") {
    const r = CE.res && CE.res[Number(b.dataset.i)]; if (!r) return;
    if (!confirm(`Move case ${W.caseKey} from ${n.companyText || "its company"} to ${r.name}?`)) return;
    return wDo("ceCo", async () => {
      await nsAct("setCompany", { caseId: wNsId(), companyId: r.id });
      const d = tabCrm(); if (d && d.rows[W.caseKey]) d.rows[W.caseKey].client = r.name;
      hubLog("case", `Case ${W.caseKey} moved from ${n.companyText || "?"} to ${r.name} by ${(S.me && S.me.name) || ""}`);
      W.f.ceCoOpen = ""; CE.res = null; await ceReload();
    }, `The case is now linked to ${r.name}. Choose the contact below.`);
  }
  if (a === "mkContact") {
    const c = (W.ns.contacts || []).find((x) => String(x.id) === b.dataset.id); if (!c) return;
    return wDo("ceCt", async () => { await nsAct("setCompany", { caseId: wNsId(), companyId: n.company, contactId: c.id }); await ceReload(); }, `${c.name} is now the case contact.`);
  }
  if (a === "addContact") {
    const first = String(wf("ceFirst", "")).trim(), last = String(wf("ceLast", "")).trim(), mail = String(wf("ceMail", "")).trim();
    if (!first && !last) { W.msg.ceAdd = { ok: false, text: "Give the contact a name." }; wRender(); return; }
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) { W.msg.ceAdd = { ok: false, text: "That email address doesn't look right." }; wRender(); return; }
    if (mail && (W.ns.contacts || []).some((c) => lc(c.email) === lc(mail))) { W.msg.ceAdd = { ok: false, text: `${mail} is already a contact at ${n.companyText}.` }; wRender(); return; }
    return wDo("ceAdd", async () => {
      await nsAct("addContact", { caseId: wNsId(), firstName: first, lastName: last, email: mail, phone: wf("cePhone", ""), title: wf("ceTitle", ""), setOnCase: !!wf("ceOnCase", "1") });
      ["ceFirst", "ceLast", "ceMail", "cePhone", "ceTitle", "ceOnCase"].forEach((k) => delete W.f[k]); W.f.ceAdding = "";
      await ceReload();
    }, `${[first, last].filter(Boolean).join(" ")} is added to ${n.companyText}.`);
  }
});
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "ceCoQ") { e.preventDefault(); const b = $("wBody").querySelector('[data-ce="coFind"]'); if (b) b.click(); } });
document.addEventListener("change", async (e) => {
  const el = e.target.closest && e.target.closest('#work [data-wf="ceCat"]'); if (!el) return;
  const n = W.ns && W.ns.case; if (!n) return;
  W.f.ceSub = "";
  if (el.value === (n.categoryId || "")) { CE.subsFor = ""; wRender(); return; }
  if (!n.subcategoryField) { wRender(); return; }
  CE.subsFor = el.value; CE.subs = null; wRender();
  try { const r = await nsAct("subcats", { caseId: wNsId(), category: el.value }); if (CE.subsFor === el.value) { CE.subs = (r && r.options) || []; wRender(); } } catch (x) { CE.subs = []; wRender(); }
});

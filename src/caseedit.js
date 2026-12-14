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
  const type = wf("ceType", n.typeId || ""), pri = wf("cePri", n.priority || "");
  return { cat, sub, subs, type, pri, changed: cat !== (n.categoryId || "") || sub !== (n.subcategoryId || "") || (!!n.typeField && type !== (n.typeId || "")) || (!!pri && pri !== (n.priority || "")), needsSub: !!(n.subcategoryField && subs.length) };
}
/** What Save sends to NetSuite: category, sub category, and Type and Priority when they're there. */
function ceParams(x) {
  const n = W.ns.case, p = { caseId: wNsId(), category: x.cat };
  if (n.subcategoryField || (x.subs || []).length) p.subcategory = x.sub;
  if (n.typeField) p.type = x.type;
  if (x.pri && x.pri !== (n.priority || "")) p.priority = x.pri;
  return p;
}
const ceClear = () => { ["ceCat", "ceSub", "ceType", "cePri"].forEach((k) => delete W.f[k]); CE.subsFor = ""; };
/** Category and sub category, with the same lists as NetSuite (sub categories follow the category). Shown with the Status. */
/** A list of options that always holds the case's own value (NetSuite can leave out an inactive or filtered one). */
function ceWithCurrent(list, id, name) {
  const xs = (list || []).slice();
  if (id && !xs.some((o) => String(o.id) === String(id))) xs.unshift({ id: String(id), name: name || `(current, number ${id})` });
  return xs;
}
/** Connector before version 10: it reads NetSuite's standard Category, not the case's AHT|CATEGORY field. */
function ceOldCat() { return !S.demo && typeof NSCAP !== "undefined" && Number(NSCAP.version) > 0 && Number(NSCAP.version) < 10; }
const CE_OLDCAT_NOTE = `<div class="help" style="color:var(--amber);margin-top:2px">This NetSuite connector reads NetSuite's standard Category, not the case's <b>AHT|CATEGORY</b> and <b>AHT|SUB-CATEGORY</b>, so they may differ from NetSuite. Changing the category, type and priority is off until the CRM administrator uploads connector version 10.</div>`;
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
      ${n.typeField ? `<label class="field" style="flex:1 1 220px;margin:0">Type<select class="inp small" data-wf="ceType" ${canCat ? "" : "disabled"}><option value="">(none)</option>${ceWithCurrent(W.ns.types, n.typeId, n.type).map((c) => `<option value="${esc(c.id)}" ${x.type === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>` : ""}
      ${(W.ns.priorities || []).length ? `<label class="field" style="flex:0 1 160px;margin:0">Priority<select class="inp small" data-wf="cePri" ${canCat ? "" : "disabled"}>${ceWithCurrent(W.ns.priorities, n.priority, n.priorityText).map((c) => `<option value="${esc(c.id)}" ${x.pri === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>` : ""}
      <button class="btn2 small" type="button" data-ce="saveCat" ${canCat && x.changed && !wBusy("ceCat") ? "" : "disabled"}>${wBusy("ceCat") ? "Saving…" : "Save changes"}</button></div>
    ${closing ? `<div class="help ${missing ? "warnline" : ""}" style="margin-top:2px">${missing ? "<b>Before closing:</b> choose the category" + (x.needsSub ? " and sub category" : "") + "." : "Check the category and sub category: they're saved with the status when you close the case."}</div>` : ""}
    ${oldCat ? CE_OLDCAT_NOTE : canCat ? "" : ceOld()}${wMsg("ceCat")}`;
}
/** "Escalate to": what was typed → the department or person (the whole name, or the only one whose name contains it). */
function ceEscPick(typed) {
  const t = lc(String(typed || "")).trim(), E = W.ns && W.ns.escalation;
  if (!t || !E) return { id: "", hint: E && (E.options || []).length ? `${E.options.length} to choose from: start typing.` : "" };
  const have = new Set((E.to || []).map((x) => x.id)), opts = (E.options || []).filter((o) => !have.has(o.id));
  const exact = opts.find((o) => lc(o.name) === t); if (exact) return { id: exact.id, name: exact.name, hint: "" };
  const words = t.split(/\s+/), hits = opts.filter((o) => words.every((w) => lc(o.name).includes(w)));
  if (hits.length === 1) return { id: hits[0].id, name: hits[0].name, hint: `Escalates to ${hits[0].name}.` };
  if (!hits.length) return { id: "", hint: (E.options || []).some((o) => lc(o.name) === t || lc(o.name).includes(t)) && (E.to || []).some((x) => lc(x.name).includes(t)) ? "It's already escalated there." : "Nobody by that name in NetSuite's Escalate To list." };
  return { id: "", hint: `${hits.length} match: ${hits.slice(0, 6).map((o) => o.name).join(", ")}${hits.length > 6 ? "…" : ""}. Pick one.` };
}
/** Escalation: who the case is escalated to (NetSuite's Escalate To), escalate to another department, or take it off one. */
function wEscalationRow() {
  const n = W.ns && W.ns.case; if (!n) return "";
  const e = W.ns.escalation;
  if (!e) return n.escalatedTo ? `<div class="wrow"><label class="wlabel">Escalated to</label><span>${esc(n.escalatedTo)}</span></div>` : "";
  const can = ceCan("escalate"), busy = wBusy("ceEsc");
  const have = new Set(e.to.map((x) => x.id)), opts = (e.options || []).filter((o) => !have.has(o.id));
  return `<div class="wrow ceesc" style="flex-wrap:wrap;align-items:center"><label class="wlabel">Escalated to</label>
      ${e.to.length ? e.to.map((x) => `<span class="pill" title="${esc(x.email || "")}">${esc(x.name)} <button type="button" class="linkbtn" data-ce="deesc" data-id="${esc(x.id)}" ${can && !busy ? "" : "disabled"} aria-label="Take the case off ${esc(x.name)}">✕ take off</button></span>`).join(" ") : '<span class="muted">Not escalated</span>'}
      ${e.to.length > 1 ? `<button class="btn2 small" type="button" data-ce="deescAll" ${can && !busy ? "" : "disabled"}>De-escalate all</button>` : ""}</div>
    <div class="wrow" style="flex-wrap:wrap;align-items:flex-end">
      <label class="field" style="flex:1 1 240px;margin:0">Escalate to <span class="muted" style="font-weight:400">(type to search)</span><input class="inp small" type="search" list="ceEscList" data-wf="ceEscName" value="${esc(wf("ceEscName", ""))}" placeholder="Type a department or name, e.g. Development" autocomplete="off" ${can ? "" : "disabled"} aria-describedby="ceEscHint">
        <datalist id="ceEscList">${opts.map((o) => `<option value="${esc(o.name)}">`).join("")}</datalist></label>
      <label class="field" style="flex:2 1 260px;margin:0">Why (escalation message)<input class="inp small" data-wf="ceEscMsg" value="${esc(wf("ceEscMsg", ""))}" maxlength="3900" placeholder="e.g. Needs a developer: export misses the tax line" autocomplete="off"></label>
      <button class="btn small" type="button" data-ce="esc" ${can && !busy && ceEscPick(wf("ceEscName", "")).id ? "" : "disabled"}>${busy ? "Saving…" : "Escalate"}</button></div>
    <div class="help" id="ceEscHint" style="margin-top:2px">${esc(ceEscPick(wf("ceEscName", "")).hint)}</div>
    ${can ? "" : ceOldCat() || (typeof NSCAP !== "undefined" && NSCAP.version) ? '<div class="help" style="margin-top:0">Escalating from the Hub needs NetSuite connector version 10 (item 1 for the CRM administrator).</div>' : ""}${wMsg("ceEsc")}`;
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
    const p = ceParams(ceChosen());
    return wDo("ceCat", async () => { await nsAct("setCategory", p); ceClear(); await ceReload(); }, "Saved on the case.");
  }
  if (a === "esc") {
    const pk = ceEscPick(wf("ceEscName", "")), to = pk.id, msg = String(wf("ceEscMsg", "")).trim();
    const opt = ((W.ns.escalation && W.ns.escalation.options) || []).find((o) => o.id === to);
    if (!to) { W.msg.ceEsc = { ok: false, text: "Choose who to escalate the case to." }; wRender(); return; }
    return wDo("ceEsc", async () => {
      await nsAct("escalate", { caseId: wNsId(), to: [to], message: msg });
      hubLog("case", `Case ${W.caseKey} escalated to ${opt ? opt.name : to} by ${(S.me && S.me.name) || ""}${msg ? ": " + msg : ""}`);
      delete W.f.ceEscName; delete W.f.ceEscMsg; await ceReload();
    }, `Escalated to ${opt ? opt.name : "them"}. The case status is Escalated.`);
  }
  if (a === "deesc" || a === "deescAll") {
    const to = (W.ns.escalation && W.ns.escalation.to) || [], one = to.find((x) => x.id === b.dataset.id);
    const last = a === "deescAll" || to.length <= 1;
    if (!confirm(a === "deescAll" ? `Take case ${W.caseKey} off everyone it's escalated to (${to.map((x) => x.name).join(", ")})?\n\nThe status goes back to In Progress.` : `Take case ${W.caseKey} off ${one ? one.name : "them"}?${last ? "\n\nNobody else has it, so the status goes back to In Progress." : ""}`)) return;
    return wDo("ceEsc", async () => {
      await nsAct("deescalate", a === "deescAll" ? { caseId: wNsId(), all: true } : { caseId: wNsId(), remove: [b.dataset.id] });
      hubLog("case", `Case ${W.caseKey} de-escalated${a === "deescAll" ? "" : " from " + (one ? one.name : b.dataset.id)} by ${(S.me && S.me.name) || ""}`);
      await ceReload();
    }, a === "deescAll" ? "De-escalated: nobody has it escalated now, and it's In Progress." : `${one ? one.name : "They"} no longer ${last ? "have it. The case is In Progress again." : "have the case."}`);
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
// Type, Priority and Escalate to: redraw so Save changes / Escalate switch on
document.addEventListener("change", (e) => { if (e.target.closest && e.target.closest('#work [data-wf="ceType"], #work [data-wf="cePri"], #work [data-wf="ceEscName"]')) setTimeout(wRender, 0); });
// while typing in Escalate to: switch Escalate on and say what it matches, without redrawing (the cursor stays put)
document.addEventListener("input", (e) => {
  if (!(e.target.closest && e.target.closest('#work [data-wf="ceEscName"]'))) return;
  const pk = ceEscPick(e.target.value), b = document.querySelector('#work [data-ce="esc"]'), h = $("ceEscHint");
  if (b && !wBusy("ceEsc")) b.disabled = !pk.id || !ceCan("escalate"); if (h) h.textContent = pk.hint;
});
document.addEventListener("change", async (e) => {
  const el = e.target.closest && e.target.closest('#work [data-wf="ceCat"]'); if (!el) return;
  const n = W.ns && W.ns.case; if (!n) return;
  W.f.ceSub = "";
  if (el.value === (n.categoryId || "")) { CE.subsFor = ""; wRender(); return; }
  if (!n.subcategoryField) { wRender(); return; }
  CE.subsFor = el.value; CE.subs = null; wRender();
  try { const r = await nsAct("subcats", { caseId: wNsId(), category: el.value }); if (CE.subsFor === el.value) { CE.subs = (r && r.options) || []; wRender(); } } catch (x) { CE.subs = []; wRender(); }
});

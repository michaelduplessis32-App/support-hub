/* =====================================================================
   AHT Support Hub – a new CRM case from the Hub (15 Dec 2026, Michael).
   The form is NetSuite's own: the connector (version 11, newCaseForm) gives the fields of a new case on the
   user's case form, their choices and which ones NetSuite requires. The client is found by practice number or
   name (never the anonymous account), then its contacts; the category brings its sub categories. createCase saves
   it with NetSuite's required-field checks, assigned to a consultant (AHT | SECURITY CHECKED = Yes) or not.
   ===================================================================== */
const NC = { open: false, form: null, v: {}, co: null, coRes: null, contacts: [], busy: "", err: "", ok: null };
const ncCan = () => S.demo || (nsLiveNow() && nsCan("createCase") && nsCan("newCaseForm"));
const ncStdOrder = ["title", "company", "contact", "email", "phone", "priority", "status", "origin", "profile"];

function ncOpen(prefill) {
  NC.open = true; NC.err = ""; NC.ok = null; NC.coRes = null; NC.form = null; NC.contacts = []; NC.co = null;
  const me = dayTaker && dayTaker();
  const pre = { ...(prefill || {}) };
  if (pre._co) { NC.co = pre._co; delete pre._co; }                      // from the caller screen: the client is known
  Object.keys(pre).forEach((k) => { if (pre[k] === undefined || pre[k] === "") delete pre[k]; });
  NC.v = { assignedEmail: me && me.email ? lc(me.email) : "", ...pre };
  let d = $("ncDlg");
  if (!d) {
    document.body.insertAdjacentHTML("beforeend", '<dialog id="ncDlg" class="ncdlg" aria-labelledby="ncH"><div id="ncBody"></div></dialog>');
    d = $("ncDlg");
    d.addEventListener("click", ncClick); d.addEventListener("input", ncInput); d.addEventListener("change", ncInput);
    d.addEventListener("close", () => { NC.open = false; });
  }
  if (d.showModal && !d.open) d.showModal(); else d.open = true;
  ncRender();
  if (ncCan()) ncLoad();
}
async function ncLoad(extra) {
  NC.busy = "form"; ncRender();
  try {
    const r = await nsAct("newCaseForm", { company: NC.co ? NC.co.id : "", category: NC.form && NC.form.catField ? NC.v[NC.form.catField] || "" : "", ...(extra || {}) });
    const was = NC.form; NC.form = r;
    if (Array.isArray(r.contacts)) { NC.contacts = r.contacts; const c = NC.v.contact && NC.contacts.find((x) => String(x.id) === String(NC.v.contact)); if (c && c.email && !NC.v.email) NC.v.email = c.email; if (NC.v.contact && !c) delete NC.v.contact; }
    // defaults NetSuite fills in for a new case (only where nothing was chosen yet)
    (r.fields || []).forEach((f) => { if (f.value && NC.v[f.id] === undefined && !["company", "assigned", "contact"].includes(f.id)) NC.v[f.id] = f.value; });
    if (was && r.subcatField && !(r.fields.find((f) => f.id === r.subcatField) || { options: [] }).options.some((o) => o.id === NC.v[r.subcatField])) delete NC.v[r.subcatField];
  } catch (e) { NC.err = e.message; }
  NC.busy = ""; ncRender();
}
const ncField = (id) => ((NC.form && NC.form.fields) || []).find((f) => f.id === id);
/** The fields in the order people fill them in: subject, client, contact, the case details, then the rest NetSuite requires. */
function ncFields() {
  const F = (NC.form && NC.form.fields) || [];
  const roleOrder = ["category", "subcategory", "type"];
  const byStd = ncStdOrder.map(ncField).filter(Boolean);
  const byRole = roleOrder.map((r) => F.find((f) => f.role === r)).filter(Boolean);
  const rest = F.filter((f) => !byStd.includes(f) && !byRole.includes(f) && f.id !== "incomingmessage" && f.id !== "assigned" && f.role !== "security" && f.role !== "devops");
  return { std: byStd, cat: byRole, rest, desc: ncField("incomingmessage"), devops: F.find((f) => f.role === "devops") };
}
function ncMissing() {
  const { std, cat, rest, desc } = ncFields(), out = [];
  [...std, ...cat, ...rest, ...(desc ? [desc] : [])].forEach((f) => {
    if (f.id === "company") { if (!NC.co) out.push("Client"); return; }
    if ((f.required || f.id === "title") && !String(NC.v[f.id] === undefined ? "" : NC.v[f.id]).trim()) out.push(f.label);
  });
  return [...new Set(out)];
}
function ncInputHtml(f) {
  const val = NC.v[f.id] === undefined ? "" : String(NC.v[f.id]), req = f.required || f.id === "title";
  const lab = `${esc(f.label)}${req ? ' <span class="req" title="NetSuite requires this">*</span>' : ""}`;
  const missing = req && NC.tried && !val.trim();
  const cls = `inp${missing ? " bad" : ""}`;
  let input;
  if (f.role === "subcategory" && !(f.options && f.options.length)) input = `<select class="${cls}" data-nc="${esc(f.id)}" disabled><option value="">Choose the category first</option></select>`;
  else if (f.options && f.options.length) input = `<select class="${cls}" data-nc="${esc(f.id)}"><option value="">${req ? "Choose…" : "(none)"}</option>${f.options.map((o) => `<option value="${esc(o.id)}" ${o.id === val ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>`;
  else if (f.type === "checkbox") input = `<label class="chk"><input type="checkbox" data-nc="${esc(f.id)}" ${val === "true" || val === "T" ? "checked" : ""}> Yes</label>`;
  else if (f.type === "date") input = `<input type="date" class="${cls}" data-nc="${esc(f.id)}" value="${esc(val.slice(0, 10))}">`;
  else if (/textarea|longtext|richtext/.test(f.type || "") || f.id === "incomingmessage") input = `<textarea class="${cls}" rows="${f.id === "incomingmessage" ? 6 : 3}" data-nc="${esc(f.id)}">${esc(val)}</textarea>`;
  else input = `<input class="${cls}" data-nc="${esc(f.id)}" value="${esc(val)}" ${f.id === "email" ? 'type="email"' : ""} autocomplete="off">`;
  return `<label class="field ncf${f.id === "incomingmessage" || f.id === "title" ? " wide" : ""}"><span>${lab}</span>${input}</label>`;
}
function ncRender() {
  const b = $("ncBody"); if (!b) return;
  if (!ncCan()) {
    b.innerHTML = `<div class="ncin"><div class="nchead"><h2 id="ncH">New case</h2><button class="btn2 small" type="button" data-nc-close>Close</button></div>
      <p class="help">${nsLiveNow() ? "Making cases from the Hub needs NetSuite connector <b>version 11</b>, which is waiting for the NetSuite administrator." : "Connect NetSuite (Go live) to make a case from the Hub."}</p>
      ${(() => { let o = ""; try { o = S.nsUrl ? new URL(S.nsUrl).origin : ""; } catch (e) { o = ""; } return o ? `<p><a class="btn2" href="${esc(o)}/app/crm/support/supportcase.nl" target="_blank" rel="noopener">Make it in NetSuite instead</a></p>` : ""; })()}</div>`;
    return;
  }
  if (NC.ok) {
    b.innerHTML = `<div class="ncin"><h2 id="ncH" style="margin-top:0">Case ${esc(NC.ok.number || NC.ok.id)} made</h2>
      <p>${esc(NC.ok.title)} · ${esc(NC.ok.client)}${NC.ok.assigned ? ` · assigned to <b>${esc(NC.ok.assigned)}</b>` : " · not assigned yet"}</p>
      <div class="wrow"><button class="btn" type="button" data-nc-openit>Open the case</button><button class="btn2" type="button" data-nc-another>Make another case</button><button class="btn2" type="button" data-nc-close>Close</button></div></div>`;
    return;
  }
  const { std, cat, rest, desc } = ncFields(), sup = supportPeople(), me = dayTaker && dayTaker();
  const coBox = `<div class="field ncf wide"><span>Client (company) <span class="req">*</span></span>
    ${NC.co ? `<div class="wrow"><b>${esc(NC.co.name)}</b> <span class="muted">${esc([NC.co.code, NC.co.practice ? "Practice " + NC.co.practice : ""].filter(Boolean).join(" · "))}</span><button class="btn2 small" type="button" data-nc-cochange>Change</button></div>`
      : `<div class="wrow"><input class="inp${NC.tried && !NC.co ? " bad" : ""}" id="ncCoQ" data-nc-q value="${esc(NC.q || "")}" placeholder="Practice number, client code or name" autocomplete="off" style="flex:1"><button class="btn2 small" type="button" data-nc-find ${NC.busy === "find" ? "disabled" : ""}>${NC.busy === "find" ? "Searching…" : "Search"}</button></div>
      ${NC.coRes ? NC.coRes.length ? `<ul class="celist">${NC.coRes.map((r, i) => `<li><span><b>${esc(r.name)}</b> <span class="muted">${esc([r.code, r.practice ? "Practice " + r.practice : "", r.phone].filter(Boolean).join(" · "))}</span></span><button class="btn small" type="button" data-nc-co="${i}">Choose</button></li>`).join("")}</ul>` : '<div class="muted">No client matches. Try the practice number or fewer letters.</div>' : ""}`}</div>`;
  const contactF = ncField("contact");
  const ctBox = contactF ? `<label class="field ncf"><span>Contact${contactF.required ? ' <span class="req">*</span>' : ""}</span><select class="inp" data-nc="contact" ${NC.co ? "" : "disabled"}><option value="">${NC.co ? (NC.contacts.length ? "Choose…" : "No contacts at this client") : "Choose the client first"}</option>${NC.contacts.map((c) => `<option value="${esc(c.id)}" ${c.id === NC.v.contact ? "selected" : ""}>${esc(c.name)}${c.email ? ` (${esc(c.email)})` : ""}</option>`).join("")}</select></label>` : "";
  const mainStd = std.filter((f) => !["title", "company", "contact"].includes(f.id));
  const miss = NC.tried ? ncMissing() : [];
  b.innerHTML = `<div class="ncin"><div class="nchead"><h2 id="ncH">New case</h2><button class="btn2 small" type="button" data-nc-close>Close</button></div>
    <p class="help" style="margin-top:4px">The same fields as a new case in NetSuite. <span class="req">*</span> NetSuite requires it.</p>
    ${NC.busy === "form" && !NC.form ? '<div class="muted">Reading the case form from NetSuite…</div>' : !NC.form ? "" : `
    <div class="ncgrid">
      ${ncField("title") ? ncInputHtml(ncField("title")) : ""}
      ${coBox}
      ${ctBox}
      ${mainStd.map(ncInputHtml).join("")}
      ${cat.map(ncInputHtml).join("")}
      ${rest.length ? `<div class="ncsub wide">Also required on your case form</div>${rest.map(ncInputHtml).join("")}` : ""}
      ${desc ? ncInputHtml(desc) : ""}
      <label class="field ncf"><span>Assigned to</span><select class="inp" data-nc="assignedEmail"><option value="">Not assigned (it waits in the team queue)</option>${sup.map((p) => `<option value="${esc(lc(p.email))}" ${lc(p.email) === NC.v.assignedEmail ? "selected" : ""}>${esc(p.name)}${me && lc(me.email) === lc(p.email) ? " (me)" : ""}</option>`).join("")}</select></label>
      ${NC.v.assignedEmail ? '<div class="help ncf" style="align-self:end">AHT | SECURITY CHECKED is set to <b>Yes</b>.' + (me && NC.v.assignedEmail !== lc(me.email) ? " They get a Teams message." : "") + "</div>" : ""}
    </div>`}
    ${miss.length ? `<div class="wmsg err">Fill in: ${esc(miss.join(", "))}.</div>` : ""}
    ${NC.err ? `<div class="wmsg err">${esc(NC.err)}</div>` : ""}
    <div class="wrow" style="margin-top:10px"><button class="btn" type="button" data-nc-save ${NC.busy || !NC.form ? "disabled" : ""}>${NC.busy === "save" ? "Making the case…" : "Make the case"}</button><button class="btn2" type="button" data-nc-close>Cancel</button></div>
  </div>`;
}
function ncInput(e) {
  const t = e.target;
  if (t.dataset.ncQ !== undefined) { NC.q = t.value; if (e.type === "input") return; }
  const id = t.dataset.nc; if (!id) return;
  NC.v[id] = t.type === "checkbox" ? String(t.checked) : t.value;
  if (e.type !== "change") return;
  if (NC.form && id === NC.form.catField) { delete NC.v[NC.form.subcatField]; ncLoad(); return; }    // the category's sub categories
  if (id === "contact") { const c = NC.contacts.find((x) => x.id === t.value); if (c) { if (c.email && ncField("email")) NC.v.email = c.email; if (c.phone && ncField("phone")) NC.v.phone = c.phone; } ncRender(); return; }
  if (NC.tried) ncRender();
}
async function ncClick(e) {
  const t = e.target.closest("button"); if (!t) { if (e.target === $("ncDlg")) $("ncDlg").close(); return; }
  if (t.dataset.ncClose !== undefined) { $("ncDlg").close(); return; }
  if (t.dataset.ncFind !== undefined) {
    const q = String(NC.q || "").trim(); if (q.length < 2) { NC.err = "Type at least 2 letters or digits."; return ncRender(); }
    NC.busy = "find"; NC.err = ""; ncRender();
    try { const r = await nsAct("searchCompany", { q }); NC.coRes = ((r && r.results) || []).filter((x) => !(typeof isAnonClient === "function" && isAnonClient(`${x.code} ${x.name}`))); }
    catch (x) { NC.err = x.message; }
    NC.busy = ""; ncRender(); return;
  }
  if (t.dataset.ncCo !== undefined) { NC.co = NC.coRes[Number(t.dataset.ncCo)]; NC.coRes = null; delete NC.v.contact; ncLoad(); return; }
  if (t.dataset.ncCochange !== undefined) { NC.co = null; NC.contacts = []; delete NC.v.contact; ncRender(); const i = $("ncCoQ"); if (i) i.focus(); return; }
  if (t.dataset.ncAnother !== undefined) { ncOpen(); return; }
  if (t.dataset.ncOpenit !== undefined) { const k = NC.ok.number || NC.ok.id; $("ncDlg").close(); openWork({ caseKey: String(k), tab: "overview" }); return; }
  if (t.dataset.ncSave !== undefined) {
    NC.tried = true; NC.err = "";
    if (ncMissing().length) return ncRender();
    NC.busy = "save"; ncRender();
    const values = {};
    ((NC.form && NC.form.fields) || []).forEach((f) => { if (["company", "assigned"].includes(f.id)) return; const x = NC.v[f.id]; if (x !== undefined && String(x) !== "") values[f.id] = f.type === "checkbox" ? x === "true" : x; });
    values.company = NC.co.id;
    const who = supportPeople().find((p) => lc(p.email) === NC.v.assignedEmail);
    if (who) { values.assignedEmail = lc(who.email); values.securityCheck = true; }
    try {
      const r = await nsAct("createCase", { values });
      const k = String(r.number || r.id);
      NC.ok = { ...r, title: values.title, client: NC.co.name, assigned: who ? who.name : "" };
      // the Hub's own copy, so My day shows it straight away (the saved search catches up)
      const d = tabCrm();
      if (d && d.rows && !d.rows[k]) d.rows[k] = { status: (ncField("status") && (ncField("status").options || []).find((o) => o.id === values.status) || { name: "Not Started" }).name, client: `${NC.co.code ? NC.co.code + " " : ""}${NC.co.name}`, subject: values.title, assigned: who ? who.name : "", nsId: String(r.id), touchedAt: new Date().toISOString(), all: [] };
      hubLog("case", `Case ${k} made in the Hub by ${(S.me && S.me.name) || ""}${who ? `, assigned to ${who.name}` : ""}`);
      if (who && typeof asTellOnce === "function" && asCfg().notifyTeams !== false) asTellOnce(k, { key: k, client: NC.co.name, subject: values.title }, who, `${(S.me && S.me.name) || "a colleague"} made the case for you`, "manual").catch(() => {});
      if (typeof hubRedrawSoon === "function") hubRedrawSoon();
      if (typeof nsRefreshSoon === "function") setTimeout(nsRefreshSoon, 1500);
    } catch (x) { NC.err = x.message; }
    NC.busy = ""; ncRender();
  }
}
document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-new-case]"); if (b) ncOpen(); });

/* ---------- sample mode ---------- */
function demoNewCaseForm(p) {
  const opt = (a) => a.map((n, i) => ({ id: String(i + 1), name: n }));
  const subs = { 1: ["Login", "Claims rejected", "Error Message"], 2: ["Statements", "Month-end"], 3: ["Install", "Data import"] };
  const f = [
    { id: "title", label: "Subject", type: "text", required: true, std: true, value: "" },
    { id: "company", label: "Company", type: "select", required: true, std: true, value: "" },
    { id: "contact", label: "Contact", type: "select", required: false, std: true, value: "" },
    { id: "email", label: "Email", type: "email", required: false, std: true, value: "" },
    { id: "phone", label: "Phone", type: "phone", required: false, std: true, value: "" },
    { id: "status", label: "Status", type: "select", required: true, std: true, value: "1", options: opt(["Not Started", "In Progress", "Escalated", "Waiting on client", "Closed"]) },
    { id: "priority", label: "Priority", type: "select", required: true, std: true, value: "2", options: opt(["1 - High", "2 - Medium", "3 - Low"]) },
    { id: "origin", label: "Origin", type: "select", required: true, std: true, value: "", options: opt(["Phone", "E-mail", "Web", "Walk-in"]) },
    { id: "profile", label: "Profile", type: "select", required: true, std: true, value: "", options: opt(["AHT Corporate Support", "AHT Dealer Support"]) },
    { id: "incomingmessage", label: "Description", type: "textarea", required: false, std: true, value: "" },
    { id: "custevent_aht_category", label: "AHT|CATEGORY", type: "select", required: true, role: "category", value: p.category || "", options: opt(["Billing", "Statements", "Elixir Live"]) },
    { id: "custevent_aht_subcategory", label: "AHT|SUB-CATEGORY", type: "select", required: true, role: "subcategory", value: "", options: p.category ? (subs[p.category] || []).map((n, i) => ({ id: p.category + "0" + i, name: n })) : [] },
    { id: "category", label: "Type", type: "select", required: false, role: "type", value: "", options: opt(["Support", "Enhancement", "Training"]) },
    { id: "custevent_aht_product", label: "Product", type: "select", required: true, value: "", options: opt(["Elixir Live", "Elixir Dental", "HealthOne Connect"]) },
    { id: "custevent_aht_security", label: "AHT | SECURITY CHECKED", type: "select", required: false, role: "security", value: "", options: opt(["Yes", "No"]) },
  ];
  const out = { fields: f, catField: "custevent_aht_category", subcatField: "custevent_aht_subcategory", secField: "custevent_aht_security" };
  if (p.company) { const co = DEMO_COMPANIES.find((x) => x.id === p.company); out.contacts = co ? [{ id: "c1", name: "Thandi Mokoena", email: "thandi@" + (lc(co.email || "").split("@")[1] || "client.co.za"), phone: "011 555 0101" }, { id: "c2", name: "Pieter Venter", email: "pieter@" + (lc(co.email || "").split("@")[1] || "client.co.za"), phone: "" }] : []; }
  return out;
}

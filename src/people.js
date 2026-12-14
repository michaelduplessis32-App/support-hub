/* =====================================================================
   AHT Support Hub – Settings › People & access: who can use the Hub (one card per person), their working days, and KPI targets.
   How cases are given out (skills, limits, leave, client rules) is under Team › Assign cases › Set up.
   Everything edits HUB.draft; nothing is saved until "Save changes".
   ===================================================================== */
const PA = { open: new Set(), q: "", show: "all" };
const DAYS = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["0", "Sun"]];
const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || "?";
const kpiOn = (D) => (D.kpis || []).filter((x) => x.on !== false);

function renderPeopleCards(D) {
  const q = lc(PA.q);
  const list = D.people.map((p, i) => ({ p, i })).filter(({ p }) => (PA.show === "all" || (PA.show === "admin" ? p.role === "admin" || lc(p.email) === lc(HUB.cfg && HUB.cfg.owner) : PA.show === "active" ? p.active !== false : p.active === false)) && (!q || lc(`${p.name} ${p.email} ${ENGINE.listOf(p.products).join(" ")}`).includes(q)));
  const owner = lc(HUB.cfg && HUB.cfg.owner);
  const rules = D.clientRules || [];
  $("acCards").innerHTML = list.map(({ p, i }) => {
    const open = PA.open.has(i) || !p.email;
    const isOwner = lc(p.email) === owner && !!owner, isAdmin = isOwner || p.role === "admin";
    const nextHalf = hdUpcoming(p.halfDays)[0];
    const na = ENGINE.nextAway(p);
    const leave = ENGINE.onLeave(p) ? ((ENGINE.awayOn(p, Date.now()) || {}).kind === "project" ? "On a project now" : "Away now") : na ? `${na.kind === "project" ? "Project" : "Leave"} from ${na.from}` : nextHalf ? `Half day off: ${hdLabel(nextHalf)}` : "";
    const myClients = rules.filter((r) => (r.people || []).some((e) => lc(e) === lc(p.email))).map((r) => `${r.priority ? "★ " : ""}${r.client || (r.match || [])[0] || ""}`);
    const chips = [isDev(p) ? "Development" : "", p.role === "admin" || isOwner ? "Administrator" : "", p.active === false ? "Inactive" : "", leave, p.title || ""].filter(Boolean);
    const inp = (k, label, attrs = "", val) => `<label class="field">${label}<input class="inp small" data-pi="${i}" data-k="${k}" value="${esc(val !== undefined ? val : p[k] || "")}" ${attrs}></label>`;
    const sel = (k, label, opts, val) => `<label class="field">${label}<select class="inp small" data-pi="${i}" data-k="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(val) === String(v) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
    const chk = (k, label, val, help) => `<label class="wcheck"><input type="checkbox" data-pi="${i}" data-k="${k}" ${val ? "checked" : ""}> <span>${label}${help ? `<span class="muted" style="display:block;font-size:12px">${help}</span>` : ""}</span></label>`;
    const wd = ENGINE.listOf(p.workDays).length ? ENGINE.listOf(p.workDays).map(String) : ["1", "2", "3", "4", "5"];
    return `<article class="pcard ${p.active === false ? "off" : ""}">
      <button type="button" class="pcardh" data-pa-open="${i}" aria-expanded="${open}">
        <span class="pav" aria-hidden="true">${esc(initials(p.name))}</span>
        <span class="pname"><b>${esc(p.name || "New person")}</b><span class="muted">${esc(p.email || "Add their DevOps sign-in email")}</span></span>
        <span class="pchips">${chips.map((c) => `<span class="pchip">${esc(c)}</span>`).join("")}</span>
        <span class="pchev" aria-hidden="true">${open ? "▴" : "▾"}</span>
      </button>
      ${open ? `<div class="pbody">
        <section><h4>Who they are</h4><div class="pgrid">
          ${inp("name", "Full name", 'placeholder="Name and surname"')}
          ${inp("email", "DevOps sign-in email", 'type="email" placeholder="name@altron.com"')}
          ${inp("nsEmail", "NetSuite email <span class=\"muted\" style=\"font-weight:400\">(if different)</span>", 'type="email"')}
          ${inp("aka", "Also known as <span class=\"muted\" style=\"font-weight:400\">(other names in NetSuite or DevOps, comma between)</span>", 'placeholder="e.g. Benjamin Padayachee"', Array.isArray(p.aka) ? p.aka.join(", ") : p.aka || "")}
          ${inp("title", "Job title", 'placeholder="e.g. Support consultant"')}
          ${sel("team", "Team <span class=\"muted\" style=\"font-weight:400\">(Development: My day for their own work, no support cases)</span>", [["", "Support"], ["Development", "Development"]], isDev(p) ? "Development" : "")}
          ${inp("phone", "Phone", 'type="tel"')}

        </div>
        <div class="prow" style="flex-wrap:wrap;gap:16px;align-items:flex-end">${chk("active", "Can sign in to the Hub", p.active !== false, typeof HOST !== "undefined" && HOST.on ? "Signs in with their Microsoft 365 account (with 2-step verification). Untick to block them straight away." : "")}
          ${isOwner ? '<span class="muted" style="font-size:12.5px">Main administrator: always an administrator.</span>' : sel("role", "Access", [["staff", "User: works in the Hub"], ["admin", "Administrator: also changes settings, users and automations"]], p.role === "admin" ? "admin" : "staff")}</div></section>
        <section><h4>Working days</h4>
        <div class="field"><span class="sr">Working days</span><div class="pdays">${DAYS.map(([d, l]) => `<label class="pday"><input type="checkbox" data-wd="${i}" value="${d}" ${wd.includes(d) ? "checked" : ""}> ${l}</label>`).join("")}</div></div>
        <div class="help" style="margin:4px 0 0">How they get cases (products, seniority, limits, leave and half days) is set under <b>Team › Assign cases › Set up</b>. <button type="button" class="linkbtn" data-go-asteam style="color:var(--accent);font-weight:600">Open it</button></div></section>
        <section><h4>Their own targets</h4><div class="help" style="margin-top:0">Leave empty to use the team target.</div><div class="pgrid">
          ${kpiOn(D).filter((x) => ENGINE.kpiDef(x) && ENGINE.kpiDef(x).better !== "info").map((x) => { const c = ENGINE.kpiDef(x);
            return `<label class="field">${esc(c.l)}<input class="inp small" type="number" min="0" data-pk="${i}|${x.k}" value="${esc(p.kpiTargets && p.kpiTargets[x.k] !== undefined ? p.kpiTargets[x.k] : "")}" placeholder="Team: ${esc(String(x.k === "open" && (x.target === "" || x.target === null) ? p.max || 10 : x.target))}${esc(c.unit || "")}"></label>`; }).join("")}
        </div></section>
        <div class="prow" style="justify-content:space-between">${isOwner ? '<span class="muted" style="font-size:12.5px">The main administrator can\'t be removed.</span>' : `<button class="btn2 small" type="button" data-pdel="${i}">Remove ${esc(p.name || "this person")}</button>`}<button class="btn2 small" type="button" data-pa-open="${i}">Close</button></div>
      </div>` : ""}
    </article>`;
  }).join("") || '<div class="empty">Nobody matches.</div>';
  document.querySelectorAll("[data-acf]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.acf === PA.show)));
}

function renderKpiSetup(D) {
  const k = D.kpis || [];
  const row = (c) => { const x = k.find((y) => y.k === c.k) || { k: c.k, on: false, target: c.def, days: c.days || null };
    const on = x.on !== false && k.some((y) => y.k === c.k);
    return `<tr class="${on ? "" : "muted"}"><td><input type="checkbox" class="cb" data-kon="${c.k}" ${on ? "checked" : ""} aria-label="Measure ${esc(c.l)}"></td>
      <td><b>${esc(c.l)}</b>${c.custom ? ' <span class="badge b-blue">Your own</span>' : ""}<span class="muted" style="display:block;font-size:12.5px">${esc(c.s)}</span></td>
      <td>${c.better === "info" ? '<span class="muted">For information</span>' : `${c.better === "low" ? "At most" : "At least"} <input class="inp small" type="number" min="0" data-kt="${c.k}" value="${esc(x.target === null || x.target === undefined ? "" : x.target)}" style="width:80px" aria-label="Target for ${esc(c.l)}">${c.unit ? ` ${esc(c.unit === "d" ? "days" : c.unit)}` : ""}${c.k === "open" ? '<span class="muted" style="display:block;font-size:12px">Empty = each person\'s own maximum</span>' : ""}`}</td>
      <td>${c.custom ? `<span style="display:flex;gap:6px"><button type="button" class="btn2 small" data-kedit="${esc(c.k)}">Edit</button><button type="button" class="btn2 small" data-kdel="${esc(c.k)}">Remove</button></span>`
        : c.days ? `<input class="inp small" type="number" min="1" max="365" data-kd="${c.k}" value="${esc(x.days || c.days)}" style="width:70px" aria-label="Days for ${esc(c.l)}"> days` : ""}</td></tr>`; };
  const own = k.filter((x) => ENGINE.isCustomKpi(x)).map((x) => ENGINE.kpiDef(x));
  $("acKpis").innerHTML = `<div class="tablebox"><table class="astable"><thead><tr><th>Show</th><th>Measurement</th><th>Target</th><th>Period / limit</th></tr></thead><tbody>${ENGINE.KPI_CATALOG.map(row).join("")}${own.map(row).join("")}</tbody></table></div>
    ${PA.kb ? kpiBuilderHtml() : `<div style="margin-top:10px"><button type="button" class="btn small" id="kbNew">+ Create your own measurement</button> <span class="muted" style="font-size:12.5px">Count anything on cases or DevOps items, e.g. cases closed this month in the Payroll category, or bugs still open.</span></div>`}`;
}

/* ---------- create your own measurement ---------- */
PA.kb = null;
function kpiWordList(x) {
  if (!x.field) return [];
  const vals = new Set();
  if (x.what === "devops") (typeof devopsAll === "function" ? devopsAll() : []).forEach((i) => { const v = x.field === "priority" ? i.devPriority : i[x.field]; (Array.isArray(v) ? v : [v]).forEach((y) => { if (y !== null && y !== undefined && String(y).trim()) vals.add(String(y).trim()); }); });
  else { const d = tabCrm(); Object.keys((d && d.rows) || {}).slice(0, 3000).forEach((key) => { const c = caseInfo(key); const v = c && c[x.field]; if (v && x.field !== "subject") vals.add(String(v).trim()); }); }
  return [...vals].sort().slice(0, 300);
}
function kpiPreview(x) {
  const list = people().filter((p) => p.active !== false && p.email);
  const res = list.map((p) => ({ p, v: ENGINE.customKpiValue(x, personData(p)) })).filter((r) => r.v !== null && r.v !== undefined);
  const unit = x.calc === "pct" ? "%" : x.calc === "avgDays" ? " days" : "";
  if (!res.length) return "Right now: no data yet for anyone.";
  return "Right now: " + res.slice(0, 8).map((r) => `<b>${esc((r.p.name || r.p.email).split(" ")[0])}</b> ${r.v}${unit}`).join(" · ") + (res.length > 8 ? ` · +${res.length - 8} more` : "");
}
function kpiBuilderHtml() {
  const x = PA.kb.x, opt = (list, v) => list.map(([k, l]) => `<option value="${esc(k)}" ${String(v) === k ? "selected" : ""}>${esc(l)}</option>`).join("");
  const fields = ENGINE.KPI_FIELDS[x.what === "devops" ? "devops" : "cases"];
  return `<div class="kpibuild" id="kpiBuild">
    <b>${PA.kb.k ? "Change your measurement" : "Create your own measurement"}</b>
    <label class="field"><span>Name on the scorecard</span><input class="inp" data-kb="label" value="${esc(x.label || "")}" placeholder="e.g. Payroll cases closed" maxlength="60"></label>
    <div class="kbrow"><span>Count</span>
      <select class="inp small" data-kb="what" aria-label="What to count">${opt([["cases", "Cases"], ["devops", "DevOps items"]], x.what)}</select>
      <select class="inp small" data-kb="which" aria-label="Which ones">${opt(ENGINE.KPI_WHICH, x.which)}</select>
      ${ENGINE.kpiNeedsDays(x) ? `<input class="inp small" type="number" min="1" max="365" data-kb="days" value="${esc(x.days || 7)}" style="width:70px" aria-label="Days"> days` : ""}
    </div>
    <div class="kbrow"><span>Only those where</span>
      <select class="inp small" data-kb="field" aria-label="Field">${opt(fields, x.field || "")}</select>
      ${x.field ? `<select class="inp small" data-kb="not" aria-label="Contains or not">${opt([["0", "contains"], ["1", "doesn't contain"]], x.not ? "1" : "0")}</select>` : ""}
    </div>
    ${x.field ? `<label class="field"><span>Any of these words <span class="muted">(press Enter after each)</span></span>${chipField("kbwords", x.words || [], { label: "Words", placeholder: "e.g. Payroll", list: kpiWordList(x), wide: true, onChange: (v) => { PA.kb.x.words = v; kpiPreviewRefresh(); } })}</label>` : ""}
    <div class="kbrow"><span>Show as</span><select class="inp small" data-kb="calc" aria-label="Show as">${opt(ENGINE.KPI_CALC, x.calc)}</select>
      ${x.calc === "pct" ? `<span class="muted" style="font-size:12.5px">share of the ${x.what === "devops" ? "items" : "cases"} above that match the words</span>` : ""}</div>
    <div class="kbrow"><span>Target</span><select class="inp small" data-kb="better" aria-label="Target type">${opt([["low", "At most"], ["high", "At least"], ["info", "No target (for information)"]], x.better)}</select>
      ${x.better !== "info" ? `<input class="inp small" type="number" min="0" data-kb="target" value="${esc(x.target === undefined || x.target === null ? "" : x.target)}" style="width:80px" aria-label="Target">${x.calc === "pct" ? " %" : x.calc === "avgDays" ? " days" : ""}` : ""}</div>
    <div class="kbprev"><span class="muted">Reads as:</span> <b id="kbDesc">${esc(ENGINE.describeKpi(x))}</b><div id="kbPrev" style="margin-top:4px">${kpiPreview(x)}</div></div>
    <div style="display:flex;gap:8px"><button type="button" class="btn small" id="kbSave">${PA.kb.k ? "Update measurement" : "Add to the scorecard"}</button><button type="button" class="btn2 small" id="kbCancel">Cancel</button></div>
    <span class="muted" style="font-size:12px">Click <b>Save changes</b> at the bottom of the page to keep it.</span>
  </div>`;
}
function kpiPreviewRefresh() { const d = $("kbDesc"), p = $("kbPrev"); if (d) d.textContent = ENGINE.describeKpi(PA.kb.x); if (p) p.innerHTML = kpiPreview(PA.kb.x); }
$("vAccess").addEventListener("click", (e) => {
  const D = HUB.draft; if (!D) return;
  if (e.target.closest("#kbNew")) { PA.kb = { k: "", x: { custom: true, label: "", what: "cases", which: "closed", days: 7, field: "", words: [], not: false, calc: "count", better: "high", target: 5 } }; renderKpiSetup(D); const n = document.querySelector('[data-kb="label"]'); if (n) n.focus(); return; }
  if (e.target.closest("#kbCancel")) { PA.kb = null; renderKpiSetup(D); return; }
  if (e.target.closest("#kbSave")) {
    const x = PA.kb.x;
    if (!String(x.label || "").trim()) { const n = document.querySelector('[data-kb="label"]'); if (n) { n.setCustomValidity("Give it a name for the scorecard."); n.reportValidity(); setTimeout(() => n.setCustomValidity(""), 2500); } return; }
    if (x.field && !(x.words || []).length) x.field = "";
    D.kpis = D.kpis || [];
    if (PA.kb.k) { const cur = D.kpis.find((y) => y.k === PA.kb.k); Object.assign(cur, x, { k: PA.kb.k }); }
    else D.kpis.push({ ...x, k: "c_" + Date.now().toString(36), on: true, label: x.label.trim() });
    PA.kb = null; renderKpiSetup(D); renderPeopleCards(D); return;
  }
  const ed = e.target.closest("[data-kedit]"); if (ed) { const cur = (D.kpis || []).find((y) => y.k === ed.dataset.kedit); if (cur) { PA.kb = { k: cur.k, x: JSON.parse(JSON.stringify(cur)) }; renderKpiSetup(D); } return; }
  const del = e.target.closest("[data-kdel]"); if (del) { D.kpis = (D.kpis || []).filter((y) => y.k !== del.dataset.kdel); if (PA.kb && PA.kb.k === del.dataset.kdel) PA.kb = null; renderKpiSetup(D); renderPeopleCards(D); }
});
$("vAccess").addEventListener("input", (e) => {
  const t = e.target; if (!PA.kb || !t.dataset.kb || t.tagName === "SELECT") return;
  const k = t.dataset.kb; PA.kb.x[k] = t.type === "number" ? (t.value === "" ? "" : Number(t.value)) : t.value; kpiPreviewRefresh();
});
$("vAccess").addEventListener("change", (e) => {
  const t = e.target; if (!PA.kb || !t.dataset.kb || t.tagName !== "SELECT") return;
  const x = PA.kb.x, k = t.dataset.kb;
  if (k === "not") x.not = t.value === "1"; else x[k] = t.value;
  if (k === "what") { x.field = ""; x.words = []; }
  if (k === "field") x.words = [];
  if (k === "calc" && t.value === "pct" && !x.field) x.field = x.what === "devops" ? "state" : "status";
  renderKpiSetup(HUB.draft);
});

function renderKeyClients() { /* client rules and client types are under Team › Assign cases › Set up */ }
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-go-asteam]")) { const tab = e.target.closest("[data-go-asteam]").dataset.goAsteam || "team"; AS.open = true; AS.tab = tab; store.set("sh.asTab", tab); show("assign"); } });
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-go-asclients]")) { AS.open = true; AS.tab = "clients"; store.set("sh.asTab", "clients"); show("assign"); } });

/* ---------- editing ---------- */
$("vAccess").addEventListener("click", (e) => {
  const D = HUB.draft; if (!D) return;
  const o = e.target.closest("[data-pa-open]"); if (o) { const i = Number(o.dataset.paOpen); PA.open.has(i) ? PA.open.delete(i) : PA.open.add(i); renderPeopleCards(D); return; }
  const f = e.target.closest("[data-acf]"); if (f) { PA.show = f.dataset.acf; renderPeopleCards(D); return; }
});
$("vAccess").addEventListener("input", (e) => {
  const D = HUB.draft; if (!D) return; const t = e.target;
  if (t.id === "acSearch") { PA.q = t.value; renderPeopleCards(D); const s = $("acSearch"); s.focus(); return; }
  if (t.dataset.pk) { const [i, k] = t.dataset.pk.split("|"); const p = D.people[Number(i)]; p.kpiTargets = { ...(p.kpiTargets || {}) }; if (t.value === "") delete p.kpiTargets[k]; else p.kpiTargets[k] = Number(t.value); return; }
  if (t.dataset.kt) { kpiEdit(D, t.dataset.kt, { target: t.value === "" ? "" : Number(t.value) }); return; }
  if (t.dataset.kd) { kpiEdit(D, t.dataset.kd, { days: Number(t.value) || null }); return; }
});
$("vAccess").addEventListener("change", (e) => {
  const D = HUB.draft; if (!D) return; const t = e.target;
  if (t.dataset.wd !== undefined) { const p = D.people[Number(t.dataset.wd)]; const cur = new Set(ENGINE.listOf(p.workDays).length ? ENGINE.listOf(p.workDays).map(String) : ["1", "2", "3", "4", "5"]); t.checked ? cur.add(t.value) : cur.delete(t.value); p.workDays = [...cur]; return; }
  if (t.dataset.kon && (D.kpis || []).some((y) => y.k === t.dataset.kon && ENGINE.isCustomKpi(y))) { kpiEdit(D, t.dataset.kon, { on: t.checked }); renderKpiSetup(D); renderPeopleCards(D); return; }
  if (t.dataset.kon) { const on = t.checked; const c = ENGINE.KPI_CATALOG.find((y) => y.k === t.dataset.kon); if (!(D.kpis || []).some((y) => y.k === c.k)) (D.kpis = D.kpis || []).push({ k: c.k, on, target: c.def, days: c.days || null }); else kpiEdit(D, c.k, { on }); renderKpiSetup(D); renderPeopleCards(D); return; }
  if (t.matches("[data-pi][data-k=role], [data-pi][data-k=team], [data-pi][data-k=name], [data-pi][data-k=email], [data-pi][data-k=active], [data-pi][data-k=seniority], [data-pi][data-k=assignable], [data-pi][data-k=leaveFrom], [data-pi][data-k=leaveTo], [data-pi][data-k=products]")) setTimeout(() => renderPeopleCards(D), 0);
});
function kpiEdit(D, k, patch) { D.kpis = D.kpis || []; const x = D.kpis.find((y) => y.k === k); if (x) Object.assign(x, patch); else { const c = ENGINE.KPI_CATALOG.find((y) => y.k === k); D.kpis.push({ k, on: true, target: c.def, days: c.days || null, ...patch }); } }

/* ---------- Settings › My day colours ---------- */
function renderDayRules(D) {
  const box = $("acDayRules"); if (!box || !D) return;
  D.dayRules = D.dayRules || {};
  const T = D.targets || ENGINE.DEFAULT_TARGETS;
  box.innerHTML = `<div class="tablebox"><table class="astable"><thead><tr><th>When</th><th>Show as</th></tr></thead><tbody>${DAY_RULE_DEFS.map((d) => {
    const own = D.dayRules[d.k] || {}, tone = own.tone || d.tone;
    const def = d.days === "upd" ? Number(T.updateDays) || 3 : d.days;
    const days = own.days === undefined ? def : own.days;
    return `<tr><td>${esc(d.l)}${d.days !== undefined ? ` <input class="inp small" type="number" min="${d.k === "dueSoon" ? 0 : 1}" max="365" data-drd="${d.k}" value="${esc(days === null ? "" : days)}" style="width:70px" aria-label="Days for: ${esc(d.l)}"> ${esc(d.unit)}` : ""}</td>
      <td><div class="seg" role="group" aria-label="Show as, for: ${esc(d.l)}">${[["red", "Urgent"], ["orange", "Soon"], ["green", "On track"]].map(([t, l]) => `<button type="button" data-drt="${d.k}" data-tone="${t}" aria-pressed="${tone === t}"><span class="pri ${t}" style="padding:0"><span class="dot" aria-hidden="true"></span></span> ${l}</button>`).join("")}</div></td></tr>`;
  }).join("")}</tbody></table></div>
  <div style="margin-top:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button type="button" class="btn2 small" id="drReset">Back to the standard colours</button><span class="muted" style="font-size:12.5px">Click <b>Save changes</b> at the bottom of the page to keep your choices.</span></div>`;
}
$("vAccess").addEventListener("click", (e) => {
  const D = HUB.draft; if (!D) return;
  const b = e.target.closest("[data-drt]");
  if (b) { D.dayRules = D.dayRules || {}; D.dayRules[b.dataset.drt] = { ...(D.dayRules[b.dataset.drt] || {}), tone: b.dataset.tone }; renderDayRules(D); return; }
  if (e.target.closest("#drReset")) { D.dayRules = {}; renderDayRules(D); }
});
$("vAccess").addEventListener("input", (e) => {
  const t = e.target.closest("[data-drd]"); const D = HUB.draft; if (!t || !D) return;
  D.dayRules = D.dayRules || {};
  D.dayRules[t.dataset.drd] = { ...(D.dayRules[t.dataset.drd] || {}), days: t.value === "" ? "" : Math.max(0, Number(t.value)) };
});

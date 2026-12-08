/* =====================================================================
   AHT Support Hub – Settings › People & access: one card per person, KPI targets, key clients.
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
    const leave = ENGINE.onLeave(p) ? "On leave now" : p.leaveFrom && p.leaveFrom >= new Date().toISOString().slice(0, 10) ? `Leave from ${p.leaveFrom}` : "";
    const myClients = rules.filter((r) => (r.people || []).some((e) => lc(e) === lc(p.email))).map((r) => r.client);
    const chips = [isAdmin ? "Administrator" : "User", p.seniority || "Mid", p.active === false ? "Inactive" : "", p.assignable === false ? "Gets no new cases" : "", leave, ENGINE.listOf(p.products).slice(0, 3).join(", ")].filter(Boolean);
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
          ${inp("title", "Job title", 'placeholder="e.g. Support consultant"')}
          ${inp("phone", "Phone", 'type="tel"')}
          <label class="field">Access${isOwner ? `<select class="inp small" disabled><option>Administrator (main)</option></select>` : `<select class="inp small" data-pi="${i}" data-k="role"><option value="staff" ${isAdmin ? "" : "selected"}>User</option><option value="admin" ${isAdmin ? "selected" : ""}>Administrator</option></select>`}
            <span class="muted" style="font-size:12px;font-weight:400">${isAdmin ? "Sees every screen and everyone's work." : "Sees My day and Schedule, with only their own work."}</span></label>
        </div>
        <div class="prow">${chk("active", "Can sign in to the Hub", p.active !== false)}</div></section>
        <section><h4>How they work</h4><div class="pgrid">
          ${sel("seniority", "Seniority", [["Junior", "Junior"], ["Mid", "Mid"], ["Senior", "Senior"]], p.seniority || "Mid")}
          ${sel("pace", "Pace", [["", "Measure it from their cases"], ["fast", "Fast"], ["normal", "Normal"], ["slow", "Slow"]], p.pace || "")}
          ${inp("hoursPerDay", "Hours a day on cases", 'type="number" min="0" max="12" step="0.5" placeholder="6"')}
          ${inp("max", "Most open cases at once", 'type="number" min="1" max="200"')}
        </div>
        <div class="field"><span>Working days</span><div class="pdays">${DAYS.map(([d, l]) => `<label class="pday"><input type="checkbox" data-wd="${i}" value="${d}" ${wd.includes(d) ? "checked" : ""}> ${l}</label>`).join("")}</div></div>
        <div class="prow">${chk("assignable", "Gets new cases from auto-assign", p.assignable !== false)}${chk("strategic", "Trusted with strategic clients", !!p.strategic)}</div></section>
        <section><h4>What they know</h4><div class="pgrid">
          ${inp("products", "Products", 'placeholder="Payroll, Finance Cloud"', ENGINE.listOf(p.products).join(", "))}
          ${inp("categories", "Case categories", 'placeholder="Payslips, Tax"', ENGINE.listOf(p.categories).join(", "))}
          ${inp("clientTypes", "Client types", 'placeholder="Dealer, Corporate"', ENGINE.listOf(p.clientTypes).join(", "))}
        </div>
        <div class="help" style="margin:0">Key clients: ${myClients.length ? myClients.map(esc).join(", ") : "none"} <span class="muted">(set under Key clients below)</span></div></section>
        <section><h4>Away</h4><div class="pgrid">
          ${inp("leaveFrom", "Leave from", 'type="date"')}
          ${inp("leaveTo", "Leave to", 'type="date"')}
          ${inp("leaveNote", "Note", 'placeholder="e.g. Annual leave"')}
        </div></section>
        <section><h4>Their own targets</h4><div class="help" style="margin-top:0">Leave empty to use the team target.</div><div class="pgrid">
          ${kpiOn(D).filter((x) => (ENGINE.KPI_CATALOG.find((c) => c.k === x.k) || {}).better !== "info").map((x) => { const c = ENGINE.KPI_CATALOG.find((y) => y.k === x.k);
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
    return `<tr class="${x.on !== false && k.some((y) => y.k === c.k) ? "" : "muted"}"><td><input type="checkbox" class="cb" data-kon="${c.k}" ${x.on !== false && k.some((y) => y.k === c.k) ? "checked" : ""} aria-label="Measure ${esc(c.l)}"></td>
      <td><b>${esc(c.l)}</b><span class="muted" style="display:block;font-size:12.5px">${esc(c.s)}</span></td>
      <td>${c.better === "info" ? '<span class="muted">For information</span>' : `${c.better === "low" ? "At most" : "At least"} <input class="inp small" type="number" min="0" data-kt="${c.k}" value="${esc(x.target === null || x.target === undefined ? "" : x.target)}" style="width:80px" aria-label="Target for ${esc(c.l)}">${c.unit ? ` ${esc(c.unit === "d" ? "days" : c.unit)}` : ""}${c.k === "open" ? '<span class="muted" style="display:block;font-size:12px">Empty = each person\'s own maximum</span>' : ""}`}</td>
      <td>${c.days ? `<input class="inp small" type="number" min="1" max="365" data-kd="${c.k}" value="${esc(x.days || c.days)}" style="width:70px" aria-label="Days for ${esc(c.l)}"> days` : ""}</td></tr>`; };
  $("acKpis").innerHTML = `<div class="tablebox"><table class="astable"><thead><tr><th>Show</th><th>Measurement</th><th>Target</th><th>Period / limit</th></tr></thead><tbody>${ENGINE.KPI_CATALOG.map(row).join("")}</tbody></table></div>`;
}

function renderKeyClients(D) {
  const ps = D.people.filter((p) => p.active !== false && p.email);
  const clients = [...new Set(Object.values((tabCrm() && tabCrm().rows) || {}).map((r) => r.client).filter(Boolean))].sort().slice(0, 2000);
  const rules = D.clientRules || [];
  $("acKey").innerHTML = `<datalist id="acClientList">${clients.map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
    ${rules.map((r, i) => `<div class="krule">
      <label class="field" style="flex:2 1 260px">Client (name, or part of it)<input class="inp small" list="acClientList" data-kr="${i}" data-k="client" value="${esc(r.client || "")}" placeholder="e.g. Clover or M_21179"></label>
      ${[0, 1, 2].map((n) => `<label class="field" style="flex:1 1 160px">${n === 0 ? "First choice" : n === 1 ? "Backup" : "Second backup"}<select class="inp small" data-kr="${i}" data-kp="${n}"><option value="">${n ? "(none)" : "Choose…"}</option>${ps.map((p) => `<option value="${esc(lc(p.email))}" ${lc((r.people || [])[n] || "") === lc(p.email) ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>`).join("")}
      <label class="field" style="flex:0 1 150px">Rule<select class="inp small" data-kr="${i}" data-k="mode"><option value="always" ${r.mode !== "prefer" ? "selected" : ""}>Always</option><option value="prefer" ${r.mode === "prefer" ? "selected" : ""}>Prefer</option></select></label>
      <button type="button" class="btn2 small" data-kdel="${i}" aria-label="Remove this client rule" style="align-self:flex-end">Remove</button>
    </div>`).join("") || '<div class="muted" style="margin-bottom:8px">No key clients yet.</div>'}
    <button type="button" class="btn2 small" data-kadd>+ Add a key client</button>`;
}

/* ---------- editing ---------- */
$("vAccess").addEventListener("click", (e) => {
  const D = HUB.draft; if (!D) return;
  const o = e.target.closest("[data-pa-open]"); if (o) { const i = Number(o.dataset.paOpen); PA.open.has(i) ? PA.open.delete(i) : PA.open.add(i); renderPeopleCards(D); return; }
  const f = e.target.closest("[data-acf]"); if (f) { PA.show = f.dataset.acf; renderPeopleCards(D); return; }
  if (e.target.closest("[data-kadd]")) { (D.clientRules = D.clientRules || []).push({ client: "", people: [], mode: "always" }); renderKeyClients(D); const all = document.querySelectorAll('[data-k="client"][data-kr]'); if (all.length) all[all.length - 1].focus(); return; }
  const kd = e.target.closest("[data-kdel]"); if (kd) { D.clientRules.splice(Number(kd.dataset.kdel), 1); renderKeyClients(D); return; }
});
$("vAccess").addEventListener("input", (e) => {
  const D = HUB.draft; if (!D) return; const t = e.target;
  if (t.id === "acSearch") { PA.q = t.value; renderPeopleCards(D); const s = $("acSearch"); s.focus(); return; }
  if (t.dataset.pk) { const [i, k] = t.dataset.pk.split("|"); const p = D.people[Number(i)]; p.kpiTargets = { ...(p.kpiTargets || {}) }; if (t.value === "") delete p.kpiTargets[k]; else p.kpiTargets[k] = Number(t.value); return; }
  if (t.dataset.kt) { kpiEdit(D, t.dataset.kt, { target: t.value === "" ? "" : Number(t.value) }); return; }
  if (t.dataset.kd) { kpiEdit(D, t.dataset.kd, { days: Number(t.value) || null }); return; }
  if (t.dataset.kr !== undefined && t.dataset.k) { D.clientRules[Number(t.dataset.kr)][t.dataset.k] = t.value; return; }
});
$("vAccess").addEventListener("change", (e) => {
  const D = HUB.draft; if (!D) return; const t = e.target;
  if (t.dataset.wd !== undefined) { const p = D.people[Number(t.dataset.wd)]; const cur = new Set(ENGINE.listOf(p.workDays).length ? ENGINE.listOf(p.workDays).map(String) : ["1", "2", "3", "4", "5"]); t.checked ? cur.add(t.value) : cur.delete(t.value); p.workDays = [...cur]; return; }
  if (t.dataset.kon) { const on = t.checked; const c = ENGINE.KPI_CATALOG.find((y) => y.k === t.dataset.kon); if (!(D.kpis || []).some((y) => y.k === c.k)) (D.kpis = D.kpis || []).push({ k: c.k, on, target: c.def, days: c.days || null }); else kpiEdit(D, c.k, { on }); renderKpiSetup(D); renderPeopleCards(D); return; }
  if (t.dataset.kp !== undefined) { const r = D.clientRules[Number(t.dataset.kr)]; r.people = [...(r.people || [])]; r.people[Number(t.dataset.kp)] = t.value; r.people = r.people.map((x) => x || ""); return; }
  if (t.dataset.kr !== undefined && t.dataset.k === "mode") { D.clientRules[Number(t.dataset.kr)].mode = t.value; return; }
  if (t.matches("[data-pi][data-k=role], [data-pi][data-k=name], [data-pi][data-k=email], [data-pi][data-k=active], [data-pi][data-k=seniority], [data-pi][data-k=assignable], [data-pi][data-k=leaveFrom], [data-pi][data-k=leaveTo], [data-pi][data-k=products]")) setTimeout(() => renderPeopleCards(D), 0);
});
function kpiEdit(D, k, patch) { D.kpis = D.kpis || []; const x = D.kpis.find((y) => y.k === k); if (x) Object.assign(x, patch); else { const c = ENGINE.KPI_CATALOG.find((y) => y.k === k); D.kpis.push({ k, on: true, target: c.def, days: c.days || null, ...patch }); } }

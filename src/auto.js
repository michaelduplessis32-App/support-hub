/* =====================================================================
   AHT Support Hub – Automations the administrator builds: When → Only if → Then.
   - Each automation has its own on/off switch; a master switch turns them all off.
   - They run from ONE administrator's Hub (the one who switched automations on), with that person's
     NetSuite login, DevOps token and Teams account, so every email, change and comment is recorded
     under their name.
   - A case or DevOps item can be excluded from automation (with a reason), in the Hub that runs the automations.
   - "Ask me first" actions wait in "Waiting for your OK"; everything done is kept in the activity list.
   ===================================================================== */
const AUTO = { later: store.get("sh.autoLater", {}), hist: store.get("sh.autoHist", []), excl: store.get("sh.autoExcl", []), snap: store.get("sh.autoSnap", null), slots: store.get("sh.autoSlots", {}), armed: store.get("sh.autoArmed", {}),
  running: false, lastCheck: null, lastErr: "", exclAt: 0, histAt: 0, edit: null, histFilter: "", demoHist: [] };
const AUTO_KEEP = 1500;
const autoCfg = () => (HUB.cfg && HUB.cfg.automation) || { on: false, runnerHub: "", runnerName: "" };
const autoList = () => (HUB.cfg && HUB.cfg.automations) || [];
const autoHist = () => (S.demo ? AUTO.demoHist : AUTO.hist);
const iAmRunner = () => S.demo || (!!S.me && lc(autoCfg().runnerHub) === lc(S.me.email));
const runnerName = () => (S.demo ? (S.me && S.me.name) || "You" : autoCfg().runnerName || autoCfg().runnerHub || "the administrator");

/* ---------- exclusions and activity: kept in this browser ---------- */
async function loadExclusions() { /* kept in this browser (AUTO.excl) */ }
async function saveExclusions(mutate) {
  mutate(AUTO.excl);
  if (!S.demo) store.set("sh.autoExcl", AUTO.excl);
  return S.demo ? "demo" : "local";
}
async function loadHistory() { /* kept in this browser (AUTO.hist) */ }
function saveHistory() {
  if (S.demo) return;
  AUTO.hist = AUTO.hist.slice(-AUTO_KEEP); store.set("sh.autoHist", AUTO.hist);
}
function pushHist(h) { const list = autoHist(); h.id = h.id || "h" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); h.updatedAt = new Date().toISOString(); list.push(h); if (!S.demo) saveHistory(); return h; }

/* ---------- exclusions ---------- */
const exclKeyOfCase = (k) => "case:" + String(k);
const exclKeyOfDo = (id) => "do:" + Number(id);
/** An exclusion with an end date is over once that date arrives (the ticket is back with automation from that morning). */
const exclToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const exclActive = (x) => !x.until || exclToday() < x.until;
const exclUntilText = (x) => (x.until ? `until ${new Date(x.until + "T00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}` : "until someone includes it again");
/** Take out exclusions whose date has arrived, and note it in the activity. */
async function exclPurge() {
  const gone = AUTO.excl.filter((x) => !exclActive(x)); if (!gone.length) return 0;
  await saveExclusions((items) => { for (let j = items.length - 1; j >= 0; j--) if (!exclActive(items[j])) items.splice(j, 1); });
  gone.forEach((x) => pushHist({ auto: "", autoName: "Exclusion ended", key: x.key, kind: x.key.startsWith("case:") ? "case" : "devops", status: "done", at: new Date().toISOString(), by: "The Hub",
    refs: x.key.startsWith("case:") ? { caseKey: x.key.slice(5) } : { devopsId: Number(x.key.slice(3)) },
    note: `Back with automation: the exclusion ran until ${x.until}${x.reason ? ` (${x.reason})` : ""}`, results: [] }));
  try { if (S.view === "auto") renderAutomations(); } catch (e) { /* later */ }
  return gone.length;
}
setInterval(() => { exclPurge(); }, 30 * 60000);
/** Is this ticket (or anything linked to it) excluded? Returns the exclusion or null. */
function exclusionFor({ caseKey: ck, devopsId } = {}) {
  if (!AUTO.excl.some(exclActive)) return null;
  const r = refsOf({ caseKey: ck || "", devopsId: devopsId || 0 });
  const keys = new Set([...r.cases.map(exclKeyOfCase), ...r.dos.map(exclKeyOfDo)]);
  return AUTO.excl.find((x) => exclActive(x) && keys.has(x.key)) || null;
}
const exclBadge = (o) => { const x = exclusionFor(o); return x ? ` <span class="badge b-amber noauto" title="No automation ${esc(exclUntilText(x))}: ${esc(x.reason || "excluded")} (by ${esc(x.byName || x.by || "")})">No automation${x.until ? ` until ${esc(new Date(x.until + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" }))}` : ""}</span>` : ""; };
/** Ask why, and until when. Resolves to { reason, until } or null when cancelled. */
function askExclusion(title) {
  let dlg = document.getElementById("exclDlg");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "exclDlg"; dlg.className = "dlg"; dlg.setAttribute("aria-labelledby", "exclDlgH"); document.body.appendChild(dlg); }
  const tmr = new Date(); tmr.setDate(tmr.getDate() + 1);
  const min = `${tmr.getFullYear()}-${String(tmr.getMonth() + 1).padStart(2, "0")}-${String(tmr.getDate()).padStart(2, "0")}`;
  const wk = new Date(); wk.setDate(wk.getDate() + 7);
  const def = `${wk.getFullYear()}-${String(wk.getMonth() + 1).padStart(2, "0")}-${String(wk.getDate()).padStart(2, "0")}`;
  dlg.innerHTML = `<form method="dialog" id="exclForm" style="display:flex;flex-direction:column;gap:12px;min-width:min(460px,86vw)">
    <h2 id="exclDlgH" style="margin:0">${esc(title || "Exclude from automation")}</h2>
    <label class="field"><span>Why should automation leave it alone? <span class="muted">(shown to the administrator)</span></span><input class="inp" id="exclReason" maxlength="300" value="Special arrangement with the client"></label>
    <fieldset style="border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:6px"><legend style="font-weight:600;margin-bottom:4px">For how long?</legend>
      <label class="check"><input type="radio" name="exclFor" value="date" checked> Until a date: <input class="inp small" type="date" id="exclUntil" min="${min}" value="${def}" aria-label="Back with automation on"></label>
      <label class="check"><input type="radio" name="exclFor" value="open"> Until someone includes it again</label></fieldset>
    <div class="help" id="exclHelp" style="margin:0">On that date it's automatically back with automation.</div>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn2" value="cancel" id="exclCancel">Cancel</button><button type="submit" class="btn" id="exclOk">Exclude</button></div></form>`;
  return new Promise((resolve) => {
    const f = dlg.querySelector("#exclForm"), until = dlg.querySelector("#exclUntil");
    const done = (v) => { dlg.close(); resolve(v); };
    dlg.querySelectorAll('[name="exclFor"]').forEach((r) => r.addEventListener("change", () => { const d = dlg.querySelector('[name="exclFor"]:checked').value === "date"; until.disabled = !d; dlg.querySelector("#exclHelp").textContent = d ? "On that date it's automatically back with automation." : "It stays excluded until someone clicks Include again."; }));
    until.addEventListener("input", () => { dlg.querySelector('[name="exclFor"][value="date"]').checked = true; until.disabled = false; });
    dlg.querySelector("#exclCancel").addEventListener("click", () => done(null));
    dlg.addEventListener("cancel", () => resolve(null), { once: true });
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const byDate = dlg.querySelector('[name="exclFor"]:checked').value === "date";
      if (byDate && !(until.value && until.value >= min)) { until.setCustomValidity("Pick a date from tomorrow on."); until.reportValidity(); setTimeout(() => until.setCustomValidity(""), 2500); return; }
      done({ reason: dlg.querySelector("#exclReason").value.trim(), until: byDate ? until.value : "" });
    });
    dlg.showModal(); dlg.querySelector("#exclReason").select();
  });
}

/* ---------- facts about a ticket, for the conditions ---------- */
const sprintOf = (it) => { const p = String((it && it.iteration) || ""); return p.includes("\\") ? p.split("\\").pop() : ""; };
const hoursSince = (t) => Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 3600000));
/** Is the person with this name (or email) on leave today, per People & access? */
function ownerOnLeave(who) {
  const w = lc(who || ""); if (!w) return false;
  const p = people().find((x) => lc(x.email) === w || lc(x.name) === w || (typeof ENGINE.samePerson === "function" && ENGINE.samePerson(who, x)));
  if (!p) return false;
  return ENGINE.onLeave(p);
}
function subjectFacts(kind, key) {
  let ci = null, ds = [], cases = [];
  if (kind === "case") { ci = caseInfo(String(key)); ds = devopsOfCase(String(key)).map(doById).filter(Boolean); cases = ci ? [ci.key] : []; }
  else { const it = doById(Number(key)); ds = it ? [it] : []; cases = refsOf({ devopsId: Number(key) }).cases; ci = cases.length ? caseInfo(cases[0]) : null; }
  const f = {
    "case.status": ci ? ci.status : null, "case.closed": ci ? !!ci.closed : null, "case.client": ci ? ci.client : (ds[0] && ds[0].client) || null,
    "case.clientType": ci ? ci.clientType || null : null, "case.strategic": ci ? !!isStrategicClient(ci.client) : null, "case.product": ci ? ci.product || null : (ds[0] && ds[0].product) || null,
    "case.owner": ci ? ci.assigned || null : null, "case.subject": ci ? ci.subject : null,
    "case.daysOpen": ci && ci.created ? ageDays(ci.created) : null, "case.daysIdle": ci && ci.modified ? ageDays(ci.modified) : null,
    "case.hasDevops": kind === "case" ? ds.length > 0 : cases.length > 0, "case.allDevopsClosed": ds.length > 0 && ds.every(isDoClosed),
    "do.state": ds.map((d) => d.state), "do.closed": ds.map((d) => isDoClosed(d)), "do.type": ds.map((d) => d.type), "do.project": ds.map((d) => d.project),
    "do.owner": ds.map((d) => d.assignedName || null), "do.priority": ds.map((d) => d.priority), "do.sprint": ds.map((d) => sprintOf(d) || null), "do.tags": ds.map((d) => d.tags || null),
    "do.title": ds.map((d) => d.title), "do.daysIdle": ds.map((d) => (d.changed ? ageDays(d.changed) : null)), "do.daysOpen": ds.map((d) => (d.created ? ageDays(d.created) : null)),
    "do.overdue": ds.map((d) => !!isOver(d)), "do.dueInDays": ds.map((d) => (d.due ? dayDiff(d.due) : null)), "do.hasCase": cases.length > 0,
    // more criteria
    "case.ageDays": ci && ci.created ? ageDays(ci.created) : null, "do.ageDays": ds.map((d) => (d.created ? ageDays(d.created) : null)),
    "case.subcategory": ci ? ci.subcategory || null : null, "case.type": ci ? ci.type || null : null,
    "case.priority": ci ? ci.priority || null : null, "case.category": ci ? ci.category || null : null, "case.escalatedTo": ci ? ci.escalatedTo || null : null,
    "case.unassigned": ci ? (typeof isUnassignedOwner === "function" ? !!isUnassignedOwner(ci.assigned) : !ci.assigned) : null,
    "case.keyClient": ci || ds[0] ? (typeof keyRuleFor === "function" ? !!keyRuleFor(ci || { client: ds[0].client }) : false) : null,
    "case.ownerOnLeave": ci ? ownerOnLeave(ci.assigned) : null,
    "case.hoursIdle": ci && ci.modified ? hoursSince(ci.modified) : null, "case.hoursOpen": ci && ci.created ? hoursSince(ci.created) : null,
    "case.devopsCount": kind === "case" ? ds.length : null, "case.devopsOverdue": ds.some((d) => !isDoClosed(d) && !!isOver(d)),
    "do.hoursIdle": ds.map((d) => (d.changed ? hoursSince(d.changed) : null)), "do.hasDue": ds.map((d) => !!d.due), "do.comments": ds.map((d) => Number(d.comments) || 0),
    "do.createdBy": ds.map((d) => d.createdByName || null), "do.remaining": ds.map((d) => (d.remaining === undefined || d.remaining === null || d.remaining === "" ? null : Number(d.remaining))),
  };
  return { facts: f, ci, ds, cases };
}
function snapshotOf(kind, key) {
  // only what the change triggers compare (status, owner, created, DevOps state / owner / sprint / target / comments): taken every
  // minute for every ticket, so it reads just those, not all the facts the conditions use
  let ci = null, ds = [];
  if (kind === "case") { ci = caseInfo(String(key)); ds = devopsOfCase(String(key)).map(doById).filter(Boolean); }
  else { const it = doById(Number(key)); ds = it ? [it] : []; const cs = refsOf({ devopsId: Number(key) }).cases; ci = cs.length ? caseInfo(cs[0]) : null; }
  const dos = {}; ds.forEach((d) => { dos[d.id] = { state: d.state, owner: d.assignedName || "", sprint: sprintOf(d), target: d.due || "", comments: d.comments || 0 }; });
  return { caseStatus: ci ? ci.status : undefined, caseOwner: ci ? ci.assigned || "" : undefined, created: (ci && ci.created) || (ds[0] && ds[0].created) || "", dos };
}
function allSubjects(kind) {
  if (kind === "case") { const d = tabCrm(); return d ? Object.keys(d.rows) : []; }
  return devopsAll().map((i) => String(i.id));
}

/* ---------- the run ---------- */
async function autoTick(opts = {}) {
  if (!HUB.cfg || AUTO.running) return;
  const cfg = autoCfg();
  if (!cfg.on || !isAdmin() || !iAmRunner() || (!S.demo && (!connected() || !HUB.dataLoaded))) return;
  AUTO.running = true;
  try {
    hubPrepare();
    loadExclusions(); loadHistory();
    const cur = {}; ["case", "devops"].forEach((k) => allSubjects(k).forEach((key) => { cur[k + ":" + key] = snapshotOf(k, key); }));
    const prev = AUTO.snap, first = !prev;
    const events = {};
    if (!first) Object.keys(cur).forEach((sk) => {
      const [kind, key] = [sk.slice(0, sk.indexOf(":")), sk.slice(sk.indexOf(":") + 1)];
      const c = cur[sk], p = prev[sk];
      const recent = c.created && ageDays(c.created) <= 3;
      const ev = ENGINE.diffEvents(p, c, { isNewCase: kind === "case" && !p && recent, newDevops: kind === "devops" && !p && recent ? [Number(key)] : [] });
      if (ev.length) events[sk] = ev;
    });
    for (const a of autoList().filter((x) => x.on)) await runOne(a, events);
    AUTO.snap = cur; if (!S.demo) store.set("sh.autoSnap", cur);
    AUTO.lastCheck = new Date().toISOString(); AUTO.lastErr = "";
  } catch (e) { AUTO.lastErr = e.message; }
  finally { AUTO.running = false; if (S.view === "auto") renderAutomations(); }
}
async function runOne(a, events) {
  const kind = a.subject === "devops" ? "devops" : "case";
  const t = a.trigger || {};
  const cands = [];                                                     // [{ key, sig, change }]
  if (t.type === "change") {
    Object.entries(events).forEach(([sk, evs]) => { if (!sk.startsWith(kind + ":")) return; evs.filter((e) => ENGINE.eventMatches(t, e)).forEach((e) => cands.push({ key: sk.slice(kind.length + 1), sig: e.sig, change: e })); });
  } else {
    const slot = Number(t.every) > 0 ? ENGINE.everySlotDue(t, AUTO.slots[a.id] || null) : ENGINE.teamsSlotDue({ days: t.days || [], time: t.time || "08:00" }, AUTO.slots[a.id] || null);
    if (!slot) return;
    AUTO.slots[a.id] = new Date().toISOString(); if (!S.demo) store.set("sh.autoSlots", AUTO.slots);
    allSubjects(kind).forEach((key) => cands.push({ key, sig: "slot:" + (Number(t.every) > 0 ? new Date(slot).toISOString().slice(0, 13) : dateIsoA(slot)), change: null }));
  }
  // changes that happened outside 08:00–17:00 for "every few hours": done once working hours start
  if (t.type === "change" && (a.repeat || {}).mode === "hours" && ENGINE.inWorkHours()) {
    Object.entries(AUTO.later).filter(([k]) => k.startsWith(a.id + "|")).forEach(([k, c]) => { if (!cands.some((x) => x.key === c.key)) cands.push(c); delete AUTO.later[k]; });
    if (!S.demo) store.set("sh.autoLater", AUTO.later);
  }
  if (!cands.length) return;
  const armed = AUTO.armed[a.id] === (a.activeFrom || "");
  let acted = 0;
  for (const c of cands) {
    const hk = kind + ":" + c.key;
    const { facts, ci, ds } = subjectFacts(kind, c.key);
    if (!ENGINE.matchConditions(a.conditions, a.match, facts).ok) continue;
    if (!armed && a.startWith === "new" && t.type !== "change") { pushHist({ auto: a.id, autoName: a.name, key: hk, refs: refsFor(kind, c.key), at: new Date().toISOString(), status: "seen", sig: c.sig, by: runnerName(), note: "Already matched when the automation was switched on" }); continue; }
    const ex = exclusionFor(kind === "case" ? { caseKey: c.key } : { devopsId: Number(c.key) });
    if (ex) { if (!autoHist().some((h) => h.auto === a.id && h.key === hk && h.status === "excluded" && h.sig === c.sig)) pushHist({ auto: a.id, autoName: a.name, key: hk, refs: refsFor(kind, c.key), at: new Date().toISOString(), status: "excluded", sig: c.sig, by: runnerName(), note: `Excluded by ${ex.byName || ex.by}: ${ex.reason || "no reason given"}` }); continue; }
    const ra = ENGINE.repeatAllows(a, hk, autoHist(), Date.now(), c.sig);
    if (!ra.ok) { if (ra.later && t.type === "change") { AUTO.later[a.id + "|" + c.key] = c; if (!S.demo) store.set("sh.autoLater", AUTO.later); } continue; }
    if (++acted > 100) { AUTO.lastErr = `"${a.name}" matched more than 100 tickets at once. The rest wait for the next run.`; break; }
    if (a.approval === "review") {
      const plan = await planActions(a, kind, c.key, c.change).catch((e) => ({ err: e.message }));
      pushHist({ auto: a.id, autoName: a.name, key: hk, refs: refsFor(kind, c.key), at: new Date().toISOString(), status: "waiting", sig: c.sig, by: runnerName(), plan: plan.err ? null : plan, note: plan.err || "" });
    } else await executeFor(a, kind, c.key, c.sig, c.change);
  }
  if (!armed) { AUTO.armed[a.id] = a.activeFrom || ""; if (!S.demo) store.set("sh.autoArmed", AUTO.armed); }
}
const dateIsoA = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
function refsFor(kind, key) { return kind === "case" ? { caseKey: String(key), devopsIds: devopsOfCase(String(key)).map(Number) } : { devopsId: Number(key), cases: refsOf({ devopsId: Number(key) }).cases }; }

/* ---------- what exactly will be done: texts filled in for this ticket ---------- */
async function ticketVars(kind, key, change, needNs, needComment) {
  const { ci, ds } = subjectFacts(kind, key);
  const d0 = ds.find((d) => !isDoClosed(d)) || ds[0] || null;
  let ns = null;
  if (needNs && ci && (ci.nsId || S.demo)) ns = await nsAct("case", { caseId: ci.nsId || "d" + ci.key });
  const n = ns && ns.case;
  let latest = "";
  if (needComment && d0) {
    try { const d = await doDetails(d0.id); const c = (d.comments || []).slice().sort((a, b) => new Date(b.createdDate) - new Date(a.createdDate))[0]; latest = c ? fieldValue(c.text).replace(/\s+/g, " ").trim() : ""; } catch (e) { latest = ""; }
  }
  const p = d0 ? ENGINE.plannedText({ closed: isDoClosed(d0), iteration: d0.iteration, target: d0.due }) : null;
  const contact = String((n && n.contactText) || "").trim().split(/\s+/)[0] || "";
  const CH = { devopsState: "DevOps state", caseStatus: "CRM status", devopsAssigned: "DevOps owner", caseAssigned: "case owner", devopsPlanned: "plan", devopsComment: "DevOps discussion" };
  return { ns, ci, ds, d0, vars: {
    client: (ci && ci.client) || (d0 && d0.client) || "", contact: contact || "there", case: ci ? ci.key : "", caseTitle: (n && n.title) || (ci && ci.subject) || "", caseStatus: (n && n.statusText) || (ci && ci.status) || "",
    caseOwner: (n && n.assignedText) || (ci && ci.assigned) || "", devops: ds.map((d) => d.id).join(", "), devopsTitle: d0 ? d0.title : "", devopsState: d0 ? d0.state : "", devopsOwner: d0 ? d0.assignedName || "" : "",
    sprint: d0 ? sprintOf(d0) : "", targetDate: d0 && d0.due ? new Date(d0.due).toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" }) : "", planned: p ? p.text : "",
    latestComment: latest, change: change ? `${CH[change.type] || change.type}${change.from ? ` changed from ${change.from}` : ""}${change.to ? ` to ${change.to}` : ""}` : "",
    me: runnerName(), today: new Date().toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" }),
  } };
}
async function planActions(a, kind, key, change) {
  const needNs = (a.actions || []).some((x) => ["emailClient", "caseStatus", "caseTask"].includes(x.type));
  const needComment = JSON.stringify(a.actions || []).includes("{latestComment}");
  const v = await ticketVars(kind, key, change, needNs && nsLiveNow() && nsCan("case"), needComment);
  const fill = (s) => ENGINE.fillTemplate(s, v.vars);
  return (a.actions || []).map((x) => {
    const o = { type: x.type };
    if (x.type === "emailClient") { o.to = (v.ns && (v.ns.case.contactEmail || v.ns.case.email)) || ""; o.subject = fill(x.subject); o.body = fill(x.body); o.thenStatus = x.thenStatus || ""; }
    if (x.type === "devopsComment") { o.text = fill(x.text); o.ids = v.ds.filter((d) => !isDoClosed(d)).map((d) => d.id); if (!o.ids.length) o.ids = v.ds.map((d) => d.id); }
    if (x.type === "caseStatus") o.status = x.status;
    if (x.type === "devopsState") { o.state = x.state; o.ids = v.ds.map((d) => d.id); }
    if (x.type === "caseTask") { o.title = fill(x.title); o.notes = fill(x.notes || ""); o.dueDays = Number(x.dueDays) || (x.dueDays === 0 ? 0 : 1); o.done = !!x.done; }
    if (x.type === "teamsMessage") {
      o.to = x.to || "caseOwner"; o.text = fill(x.text); o.autoName = a.name || "";
      if (o.to === "chat") { o.chatId = x.chatId || ""; o.chatName = x.chatName || ""; o.recipients = []; }
      else o.recipients = o.to === "people" ? (x.people || []).map(personOf) : teamsRecipients(o.to, v.ci, v.ds);
    }
    if (x.type === "assignCase") {
      const who = x.who === "suggested" || !x.who ? suggestedFor(v.ci) : autoPersonOf(x.who);
      o.email = who ? who.email : ""; o.name = who ? who.name : ""; o.why = who && who.why ? who.why : "";
    }
    if (x.type === "assignDevops") {
      const who = x.who === "caseOwner" ? (v.ci && v.ci.assigned ? autoPersonByName(v.ci.assigned) : null) : autoPersonOf(x.who);
      o.email = who ? who.email : ""; o.name = who ? who.name : ""; o.ids = v.ds.filter((d) => !isDoClosed(d)).map((d) => d.id);
    }
    if (x.type === "devopsTag") { o.tag = fill(x.tag).replace(/;/g, ",").trim(); o.ids = v.ds.map((d) => d.id); }
    if (x.type === "devopsPriority") { o.priority = Number(x.priority) || 2; o.ids = v.ds.filter((d) => !isDoClosed(d)).map((d) => d.id); }
    if (x.type === "scheduleFollowUp") {
      const who = x.who === "devopsOwner" ? (() => { const d = v.ds.find((y) => !isDoClosed(y)) || v.ds[0]; return d ? (d.assignedEmail ? { email: lc(d.assignedEmail), name: d.assignedName } : autoPersonByName(d.assignedName)) : null; })()
        : x.who === "me" ? { email: lc((S.me && S.me.email) || autoCfg().runnerHub || ""), name: runnerName() }
        : /@/.test(String(x.who || "")) ? autoPersonOf(x.who) : (v.ci && v.ci.assigned ? autoPersonByName(v.ci.assigned) : null);
      o.email = who ? who.email : ""; o.name = who ? who.name : "";
      o.title = fill(x.title); o.notes = fill(x.notes || ""); o.kindOf = x.kindOf || "Follow-up"; o.autoName = a.name || "";
      o.when = followUpWhen(Number(x.inDays) || 0, x.at || "09:00").toISOString();
      o.caseKey = v.ci ? v.ci.key : ""; o.devopsId = v.ds[0] ? v.ds[0].id : ""; o.client = v.ci ? v.ci.client || "" : (v.ds[0] && v.ds[0].client) || "";
    }
    return o;
  });
}
/** A person from People & access (or the Teams directory) by email; an unknown email still works. */
function autoPersonOf(email) {
  const e = lc(String(email || "").trim()); if (!e) return null;
  const p = people().find((x) => lc(x.email) === e) || ((MS.dir && MS.dir.people) || []).find((x) => lc(x.email) === e);
  return { email: e, name: p ? p.name : e };
}
function autoPersonByName(name) { const p = people().find((x) => ENGINE.samePerson(name, x) || lc(x.email) === lc(name)); return p ? { email: lc(p.email), name: p.name } : null; }
/** Who auto-assign would pick for this case right now. */
function suggestedFor(ci) {
  if (!ci || typeof assignCtx !== "function") return null;
  try {
    const s = asCfg(), r = ENGINE.assignBatch([asCase(ci)], asPeople(), assignCtx(s), s)[0];
    return r && r.pick ? { email: lc(r.pick.email), name: r.pick.name, why: (r.pick.reasons || []).slice(0, 2).join(", ") } : null;
  } catch (e) { return null; }
}
/** N working days from today (Mon–Fri) at HH:MM. 0 = today. */
function followUpWhen(days, at) {
  const d = new Date(); let n = Math.max(0, days);
  while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; }
  const [h, m] = String(at || "09:00").split(":").map(Number); d.setHours(h || 9, m || 0, 0, 0);
  if (days === 0 && d.getTime() < Date.now()) return new Date(Date.now() + 3600000);
  return d;
}
/** Put an arrangement in someone's schedule: in this Hub if it's the runner's own, otherwise in their NetSuite calendar (their Hub picks it up). */
async function addToSchedule(o) {
  const item = { id: "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: o.kindOf, title: o.title, when: o.when, caseKey: o.caseKey, devopsId: o.devopsId, client: o.client, notes: o.notes, remind: 15,
    done: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), by: `Automation: ${o.autoName || ""}`.trim() };
  if (S.demo || (S.me && lc(S.me.email) === lc(o.email))) { if (S.demo) item.demo = true; S.sched.push(item); saveSched(); return "own"; }
  if (!schedNsOk()) throw new Error(schedNsWhy() === "connector" ? "Someone else's schedule is kept in NetSuite: the NetSuite connector needs version 8." : "NetSuite isn't connected, so the Hub can't put it in someone else's schedule.");
  await nsAct("schedSave", { email: lc(o.email), item: schedToNs(item) });
  return "shared";
}
function teamsRecipients(to, ci, ds) {
  const out = [];
  const byName = (name) => { const p = people().find((x) => ENGINE.samePerson(name, x)); return p ? { email: p.email, name: p.name } : null; };
  if ((to === "caseOwner" || to === "both") && ci && ci.assigned) { const p = byName(ci.assigned); if (p) out.push(p); }
  if (to === "devopsOwner" || to === "both") ds.forEach((d) => { if (d.assignedEmail) out.push({ email: d.assignedEmail, name: d.assignedName }); else if (d.assignedName) { const p = byName(d.assignedName); if (p) out.push(p); } });
  const seen = new Set(); return out.filter((p) => (seen.has(lc(p.email)) ? false : seen.add(lc(p.email))));
}
/** Carry out the planned actions for one ticket. Returns the results per action. */
async function runPlan(plan, kind, key) {
  const { ci } = subjectFacts(kind, key);
  const caseId = ci ? ci.nsId || (S.demo ? "d" + ci.key : "") : "";
  let ns = null;
  const nsCase = async () => { if (!ns) { if (!caseId) throw new Error("The Hub doesn't have this case's NetSuite ID yet."); ns = await nsAct("case", { caseId }); } return ns; };
  const statusId = async (name) => { const n = await nsCase(); const s = (n.statuses || []).find((x) => lc(x.name) === lc(name)); if (!s) throw new Error(`NetSuite has no status called "${name}".`); return s; };
  const results = [];
  for (const o of plan) {
    try {
      if (o.type === "emailClient") {
        if (!ci) throw new Error("No CRM case is linked, so there's no client to email.");
        const n = await nsCase(); const to = o.to || n.case.contactEmail || n.case.email;
        if (!to) throw new Error("The case has no client email address.");
        const then = o.thenStatus ? (await statusId(o.thenStatus)).id : "";
        await nsAct("sendEmail", { caseId, to, cc: "", subject: o.subject, body: o.body, attachments: [], status: then });
        results.push({ type: o.type, ok: true, detail: `Emailed ${to}: "${o.subject}"` });
      } else if (o.type === "caseStatus") {
        if (!ci) throw new Error("No CRM case is linked.");
        const s = await statusId(o.status); const n = await nsCase();
        if (n.case.status === s.id) { results.push({ type: o.type, ok: true, detail: `Already ${s.name}` }); continue; }
        await nsAct("setStatus", { caseId, status: s.id }); results.push({ type: o.type, ok: true, detail: `CRM status set to ${s.name}` });
      } else if (o.type === "caseTask") {
        if (!ci) throw new Error("No CRM case is linked.");
        const n = await nsCase(); const due = new Date(); due.setDate(due.getDate() + Math.max(0, o.dueDays));
        await nsAct("addTask", { caseId, title: o.title, due: dateIsoA(due), priority: "MEDIUM", notes: o.notes, assigned: n.case.assigned || "", done: !!o.done });
        results.push({ type: o.type, ok: true, detail: o.done ? `Completed activity "${o.title}" logged on the case` : `Task "${o.title}" for ${n.case.assignedText || "the case owner"}` });
      } else if (o.type === "assignCase") {
        if (!ci) throw new Error("No CRM case is linked.");
        if (!o.email) throw new Error("Auto-assign couldn't suggest anyone for this case (see Team › Auto-assign).");
        if (ci.assigned && ENGINE.samePerson(ci.assigned, { email: o.email, name: o.name })) { results.push({ type: o.type, ok: true, detail: `Already with ${o.name}` }); continue; }
        if (!S.demo && !nsCan("assignCase")) throw new Error("The NetSuite connector needs updating before the Hub can assign cases.");
        await nsAct("assignCase", { caseId, email: o.email });
        const d = tabCrm(); if (d && d.rows[ci.key]) d.rows[ci.key].assigned = o.name;
        if (typeof asTellOnce === "function" && asCfg().notifyTeams !== false) asTellOnce(ci.key, ci, { email: o.email, name: o.name }, o.why || "an automation gave it to you", "auto");
        results.push({ type: o.type, ok: true, detail: `CRM case assigned to ${o.name}${o.why ? ` (${o.why})` : ""}` });
      } else if (o.type === "assignDevops") {
        if (!o.ids.length) throw new Error("No open DevOps item is linked.");
        if (!o.email) throw new Error("Nobody to assign it to: the case owner isn't in People & access.");
        const done = [];
        for (const id of o.ids) { const it = doById(id); if (it && lc(it.assignedEmail) === lc(o.email)) continue; await doPatch(id, [{ op: "add", path: "/fields/System.AssignedTo", value: o.email }]); if (it) { it.assignedEmail = o.email; it.assignedName = o.name; } done.push(id); }
        results.push({ type: o.type, ok: true, detail: done.length ? `DevOps ${done.join(", ")} assigned to ${o.name}` : `Already with ${o.name}` });
      } else if (o.type === "devopsTag") {
        if (!o.ids.length) throw new Error("No DevOps item is linked.");
        const done = [];
        for (const id of o.ids) {
          const it = doById(id), cur = String((it && it.tags) || "").split(";").map((x) => x.trim()).filter(Boolean);
          if (cur.some((x) => lc(x) === lc(o.tag))) continue;
          const tags = [...cur, o.tag].join("; ");
          await doPatch(id, [{ op: "add", path: "/fields/System.Tags", value: tags }]); if (it) it.tags = tags; done.push(id);
        }
        results.push({ type: o.type, ok: true, detail: done.length ? `Tag "${o.tag}" added to DevOps ${done.join(", ")}` : `Already tagged "${o.tag}"` });
      } else if (o.type === "devopsPriority") {
        if (!o.ids.length) throw new Error("No open DevOps item is linked.");
        const done = [];
        for (const id of o.ids) { const it = doById(id); if (it && Number(it.priority) === o.priority) continue; await doPatch(id, [{ op: "add", path: "/fields/Microsoft.VSTS.Common.Priority", value: o.priority }]); if (it) it.priority = o.priority; done.push(id); }
        results.push({ type: o.type, ok: true, detail: done.length ? `DevOps ${done.join(", ")} set to priority ${o.priority}` : `Already priority ${o.priority}` });
      } else if (o.type === "scheduleFollowUp") {
        if (!o.email) throw new Error("Nobody to give the follow-up to: the owner isn't in People & access.");
        const where = await addToSchedule(o);
        results.push({ type: o.type, ok: true, detail: `Follow-up "${o.title}" in ${o.name}'s schedule for ${new Date(o.when).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}${where === "shared" ? " (shows in their Hub within 5 minutes)" : ""}` });
      } else if (o.type === "devopsComment") {
        if (!o.ids.length) throw new Error("No DevOps item is linked.");
        for (const id of o.ids) { const it = doById(id); await doComment(id, it ? it.project : "", o.text); }
        results.push({ type: o.type, ok: true, detail: `Comment on DevOps ${o.ids.join(", ")}` });
      } else if (o.type === "devopsState") {
        if (!o.ids.length) throw new Error("No DevOps item is linked.");
        const done = [];
        for (const id of o.ids) { const it = doById(id); if (it && lc(it.state) === lc(o.state)) continue; await doPatch(id, [{ op: "add", path: "/fields/System.State", value: o.state }]); done.push(id); }
        results.push({ type: o.type, ok: true, detail: done.length ? `DevOps ${done.join(", ")} set to ${o.state}` : `Already ${o.state}` });
      } else if (o.type === "teamsMessage" && o.to === "chat") {
        if (!o.chatId) throw new Error("No Teams group chat chosen.");
        if (!S.demo && !msSignedIn()) throw new Error("Teams isn't connected (Automation › Teams reminders).");
        await teamsSendToChat(o.chatId, `<p>${esc(o.text).replace(/\r?\n/g, "<br>")}</p>`);
        results.push({ type: o.type, ok: true, detail: `Teams message to the group chat "${o.chatName}"` });
      } else if (o.type === "teamsMessage") {
        if (!o.recipients.length) throw new Error(o.to === "people" ? "No people chosen to send it to." : "Nobody to send it to: the owner isn't in People & access.");
        if (!S.demo && !msSignedIn()) throw new Error("Teams isn't connected (Automation › Teams reminders).");
        const html = `<p>${esc(o.text).replace(/\r?\n/g, "<br>")}</p>`;
        const tmIds = [];
        for (const p of o.recipients) { const res = await teamsSendTo(p.email, html); tmIds.push(autoTeamsTrack(p, o, kind, key, res, html)); }
        results.push({ type: o.type, ok: true, detail: `Teams message to ${o.recipients.map((p) => p.name || p.email).join(", ")}`, tmIds });
      }
    } catch (e) { results.push({ type: o.type, ok: false, error: e.message }); }
  }
  return results;
}
/** A Teams message from an automation goes on the Teams reminders list too, so the Hub sees whether the person acted on it or ignored it. */
function autoTeamsTrack(p, o, kind, key, res, html) {
  const { ci, ds } = subjectFacts(kind, key);
  const d = kind === "devops" ? ds[0] : null;
  const at = (res && res.at) || new Date().toISOString();
  const item = kind === "devops"
    ? { key: "do:" + key, kind: "do", nr: String(key), id: Number(key), title: d ? d.title : "DevOps " + key, reason: o.autoName ? `Automation: ${o.autoName}` : "Automation", url: d ? d.url : "", crm: ci ? ci.key : "", devopsIds: [] }
    : { key: "crm:" + key, kind: "case", nr: String(key), title: ci ? ci.subject : "Case " + key, reason: o.autoName ? `Automation: ${o.autoName}` : "Automation", url: "", crm: String(key), devopsIds: ds.map((x) => x.id) };
  const entry = { id: "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), demo: !!S.demo, at, trigger: "automation", autoName: o.autoName || "", to: lc(p.email), name: p.name || p.email, from: runnerName(), html,
    items: [item], held: 0, status: "sent", chatId: res && res.chatId, chatUrl: res && res.chatUrl, messageId: res && res.messageId };
  S.teamsLog.push(entry); saveTeamsLog();
  // the "did they act on it?" check: a case counts as acted on when it's updated; a DevOps item when this person changes it
  S.remlog.push({ id: "m" + Date.now() + Math.random().toString(36).slice(2, 6), demo: !!S.demo, itemId: kind === "devops" ? Number(key) : (ds[0] ? ds[0].id : null), title: item.title, crm: item.crm, url: item.url, caseUrl: "",
    project: d ? d.project || "" : "", product: (ci && ci.product) || "", email: lc(p.email), name: entry.name, at, channel: `Teams (automation${o.autoName ? ": " + o.autoName : ""})`,
    status: "waiting", actedAt: null, kind: kind === "devops" ? "" : "C", tmId: entry.id, key: item.key, reason: item.reason });
  if (typeof saveLog === "function") saveLog();
  return entry.id;
}
/** Acted on / ignored / waiting for the Teams messages of one automation run. */
function tmOutcome(ids) {
  const ms = S.remlog.filter((y) => (ids || []).includes(y.tmId));
  if (!ms.length) return "";
  return ms.map((m) => { const st = (typeof STATUS !== "undefined" && STATUS[m.status]) || { label: m.status, cls: "b-own" }; return `<span class="badge ${st.cls}" title="${esc(m.name)}">${esc(String(m.name).split(" ")[0])}: ${esc(st.label)}</span>`; }).join(" ");
}
async function executeFor(a, kind, key, sig, change) {
  const hk = kind + ":" + key;
  let plan, results;
  try { plan = await planActions(a, kind, key, change); results = await runPlan(plan, kind, key); }
  catch (e) { results = [{ type: "plan", ok: false, error: e.message }]; }
  const ok = results.every((r) => r.ok);
  return pushHist({ auto: a.id, autoName: a.name, key: hk, refs: refsFor(kind, key), at: new Date().toISOString(), status: ok ? "done" : "failed", sig, by: runnerName(), plan, results });
}
if (typeof refresh === "function") {
  const _refreshAuto = refresh;
  refresh = async function (...args) { try { return await _refreshAuto.apply(this, args); } finally { setTimeout(autoTick, 500); } };
}
setInterval(() => autoTick(), 60000);

/* ---------- starting points ---------- */
const AUTO_TEMPLATES = [
  { key: "unas", name: "Alert the team about cases nobody has", desc: "Every 2 hours during the working day, a Teams message about open cases that still aren't assigned after 2 hours.",
    a: { subject: "case", trigger: { type: "schedule", days: [1, 2, 3, 4, 5], time: "08:00", every: 2 }, match: "all",
      conditions: [{ field: "case.closed", op: "no" }, { field: "case.unassigned", op: "yes" }, { field: "case.hoursOpen", op: "gte", value: "2" }],
      actions: [{ type: "teamsMessage", to: "people", people: [], text: "CRM {case} for {client} still has nobody assigned: {caseTitle}" }],
      repeat: { mode: "hours", hours: 2 }, approval: "auto" } },
  { key: "owneraway", name: "Cover cases while the owner is on leave", desc: "Every 3 hours, put a follow-up in my schedule for open cases whose owner is on leave and that the client updated.",
    a: { subject: "case", trigger: { type: "schedule", days: [1, 2, 3, 4, 5], time: "08:00", every: 3 }, match: "all",
      conditions: [{ field: "case.closed", op: "no" }, { field: "case.ownerOnLeave", op: "yes" }, { field: "case.hoursIdle", op: "lte", value: "3" }],
      actions: [{ type: "scheduleFollowUp", who: "me", kindOf: "Follow-up", title: "Cover {case} for {caseOwner} ({client})", inDays: 0, at: "09:00", notes: "" }],
      repeat: { mode: "days", days: 1 }, approval: "auto" } },
  { key: "busy", name: "Keep the client updated while we work on it", desc: "Every Monday, a short update to clients whose case is waiting on DevOps and hasn't been updated for a week.",
    a: { subject: "case", trigger: { type: "schedule", days: [1], time: "09:00" }, match: "all",
      conditions: [{ field: "case.closed", op: "no" }, { field: "case.hasDevops", op: "yes" }, { field: "case.allDevopsClosed", op: "no" }, { field: "case.daysIdle", op: "gte", value: "7" }],
      actions: [{ type: "emailClient", subject: "Update on your case {case}: {caseTitle}", body: "Hi {contact},\n\nA quick update on case {case}: our development team is still working on it. {planned}\n\nWe'll let you know as soon as there's news.\n\nKind regards\n{me}" }],
      repeat: { mode: "days", days: 7 }, approval: "review", startWith: "all" } },
  { key: "ready", name: "Tell the client the fix is ready", desc: "When the DevOps item moves to Resolved or Closed, email the client on the linked case.",
    a: { subject: "devops", trigger: { type: "change", event: "devopsState", to: ["Resolved", "Closed"] }, match: "all", conditions: [{ field: "do.hasCase", op: "yes" }, { field: "case.closed", op: "no" }],
      actions: [{ type: "emailClient", subject: "Case {case}: the fix is ready", body: "Hi {contact},\n\nGood news: the fix for case {case} ({caseTitle}) is done ({devopsState}).\n\nPlease test it on your side and let us know if everything works.\n\nKind regards\n{me}", thenStatus: "" }],
      repeat: { mode: "each" }, approval: "review", startWith: "new" } },
  { key: "plan", name: "Tell the client when the plan changes", desc: "When the DevOps sprint or target date changes, let the client know the new plan.",
    a: { subject: "devops", trigger: { type: "change", event: "devopsPlanned" }, match: "all", conditions: [{ field: "do.hasCase", op: "yes" }, { field: "case.closed", op: "no" }],
      actions: [{ type: "emailClient", subject: "Case {case}: updated plan", body: "Hi {contact},\n\nAn update on case {case}: {planned}\n\nKind regards\n{me}" }], repeat: { mode: "each" }, approval: "review", startWith: "new" } },
  { key: "close", name: "Remind the owner to close the case", desc: "When all DevOps work is closed and the case is still open, a Teams message and a task for the case owner.",
    a: { subject: "case", trigger: { type: "schedule", days: [1, 2, 3, 4, 5], time: "08:30" }, match: "all", conditions: [{ field: "case.closed", op: "no" }, { field: "case.allDevopsClosed", op: "yes" }],
      actions: [{ type: "teamsMessage", to: "caseOwner", text: "Hi, DevOps {devops} for case {case} ({client}) is closed. Please confirm with the client and close the case." }, { type: "caseTask", title: "Confirm with {client} and close case {case}", dueDays: 1, notes: "DevOps {devops} is closed." }],
      repeat: { mode: "days", days: 3 }, approval: "auto", startWith: "all" } },
  { key: "ack", name: "Thank the client for a new case", desc: "As soon as a new case appears, acknowledge it to the client.",
    a: { subject: "case", trigger: { type: "change", event: "newCase" }, match: "all", conditions: [{ field: "case.closed", op: "no" }],
      actions: [{ type: "emailClient", subject: "We've received your case {case}", body: "Hi {contact},\n\nThank you for your message. We've logged it as case {case} ({caseTitle}) and {caseOwner} will be in touch shortly.\n\nKind regards\n{me}" }], repeat: { mode: "once" }, approval: "auto", startWith: "new" } },
  { key: "unplanned", name: "Ask the developers for a plan", desc: "DevOps items linked to a client case with no sprint after 5 days get a comment asking for a plan.",
    a: { subject: "devops", trigger: { type: "schedule", days: [2, 4], time: "10:00" }, match: "all", conditions: [{ field: "do.closed", op: "no" }, { field: "do.hasCase", op: "yes" }, { field: "do.sprint", op: "empty" }, { field: "do.daysOpen", op: "gt", value: "5" }],
      actions: [{ type: "devopsComment", text: "Client case {case} ({client}) is waiting on this item. Could you please plan it into a sprint or give a target date? Thanks, {me}" }], repeat: { mode: "days", days: 7 }, approval: "auto", startWith: "all" } },
];
const blankAuto = () => ({ id: "", name: "", on: false, subject: "case", trigger: { type: "schedule", days: [1, 2, 3, 4, 5], time: "08:00" }, match: "all", conditions: [{ field: "case.closed", op: "no", value: "" }], actions: [], repeat: { mode: "once", days: 7 }, approval: "review", startWith: "new" });

/* ---------- the Automation screen ---------- */
function autoCounts(a) {
  const kind = a.subject === "devops" ? "devops" : "case";
  let n = 0; const keys = [];
  allSubjects(kind).forEach((key) => { const { facts } = subjectFacts(kind, key); if (ENGINE.matchConditions(a.conditions, a.match, facts).ok && !exclusionFor(kind === "case" ? { caseKey: key } : { devopsId: Number(key) })) { n++; if (keys.length < 50) keys.push(key); } });
  return { n, keys, kind };
}
const histLabel = { done: ["Done", "b-green"], failed: ["Failed", "b-red"], waiting: ["Waiting for your OK", "b-amber"], skipped: ["Skipped by you", ""], excluded: ["Excluded", "b-own"], seen: ["Already matched at start", ""] };
function renderAutomations() {
  if (!$("auMaster")) return;
  hubPrepare();
  const cfg = autoCfg(), list = autoList(), H = autoHist();
  const mine = iAmRunner();
  const checks = [
    ["DevOps", connected() || S.demo, S.demo ? "Sample data" : connected() ? "Connected" : "Not connected"],
    ["NetSuite", nsLiveNow() && (S.demo || nsCan("sendEmail")), S.demo ? "Sample data" : !nsLiveNow() ? "Not connected: emails, status changes and tasks wait" : nsCan("sendEmail") ? "Connected" : "Connector needs version 3"],
    ["Teams", typeof msSignedIn === "function" && msSignedIn(), typeof msSignedIn === "function" && msSignedIn() ? "Connected" : "Not connected: Teams messages wait"],
  ];
  $("auMaster").innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;align-items:center">
      <div style="display:flex;flex-direction:column;gap:4px"><h2 style="margin:0">Automations</h2>
        <span class="help" style="margin:0">${cfg.on ? (mine ? `<b>On.</b> They run from your Hub while it's open, so every email, NetSuite change and DevOps comment is recorded as <b>${esc(runnerName())}</b>.` : `<b>On.</b> They run from <b>${esc(runnerName())}</b>'s Hub, and everything they do is recorded as ${esc(runnerName())}. <button class="linkbtn" type="button" data-au="takeOver" style="color:var(--accent);font-weight:600">Run them from my Hub instead</button>`) : "<b>Off.</b> No automation runs, whatever its own switch says."}</span></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <label class="switch"><input type="checkbox" id="auMasterOn" ${cfg.on ? "checked" : ""}><span>All automations ${cfg.on ? "on" : "off"}</span></label>
        <button class="btn2" type="button" data-au="runNow" ${cfg.on && mine ? "" : "disabled"}>Check now</button>
        <button class="btn" type="button" data-au="new">New automation</button></div>
    </div>
    <div class="auchecks">${checks.map(([k, good, t]) => `<span class="auchk ${good ? "ok" : "warn"}"><span class="dot ${good ? "ok" : "err"}"></span><b>${k}</b> ${esc(t)}</span>`).join("")}</div>
    ${AUTO.lastCheck ? `<span class="muted" style="font-size:12.5px">Last checked ${esc(shortDT(AUTO.lastCheck))}.</span>` : ""}${AUTO.lastErr ? ` <span style="color:var(--red);font-size:13px">${esc(AUTO.lastErr)}</span>` : ""}`;
  // list
  $("auList").innerHTML = list.length ? list.map((a, i) => {
    const c = autoCounts(a), runs = H.filter((h) => h.auto === a.id), done = runs.filter((h) => h.status === "done").length, failed = runs.filter((h) => h.status === "failed").length;
    const last = runs.filter((h) => h.status === "done" || h.status === "failed").slice(-1)[0];
    return `<article class="aucard ${a.on ? "" : "off"}">
      <div class="auhead"><label class="switch" title="Switch this automation on or off"><input type="checkbox" data-au-on="${esc(a.id)}" ${a.on ? "checked" : ""}><span class="sr">On</span></label>
        <h3>${esc(a.name)}</h3><span class="badge ${a.approval === "review" ? "b-amber" : "b-do"}">${a.approval === "review" ? "Asks you first" : "Automatic"}</span>
        <span class="spacer"></span>
        <button class="btn2 small" type="button" data-au-edit="${esc(a.id)}">Edit</button><button class="btn2 small" type="button" data-au-copy="${esc(a.id)}">Copy</button><button class="btn2 small" type="button" data-au-del="${esc(a.id)}">Delete</button></div>
      <p class="audesc">${esc(ENGINE.describeAutomation(a))}</p>
      <div class="aumeta"><span><b>${c.n}</b> ${c.kind === "case" ? (c.n === 1 ? "case matches" : "cases match") : (c.n === 1 ? "DevOps item matches" : "DevOps items match")} the conditions right now</span><span>Done ${done} time${done === 1 ? "" : "s"}${failed ? `, <b style="color:var(--red)">${failed} failed</b>` : ""}</span>${last ? `<span>Last ${esc(shortDT(last.at))}</span>` : ""}<button class="linkbtn" type="button" data-au-hist="${esc(a.id)}" style="color:var(--accent);font-weight:600">See activity</button></div>
    </article>`;
  }).join("") : `<div class="empty" style="padding:18px">No automations yet. Click <b>New automation</b> and start from one of the ready-made ideas, or build your own.</div>`;
  // waiting
  const waiting = H.filter((h) => h.status === "waiting").slice().reverse();
  $("auQueueWrap").hidden = !waiting.length;
  $("auQueueCount").textContent = waiting.length ? `${waiting.length} waiting` : "";
  $("auQueue").innerHTML = waiting.map((h) => `<article class="auq">
      <header><b>${esc(h.autoName)}</b> · ${refsHtml(h.refs || {})}<span class="spacer"></span><span class="muted">${esc(shortDT(h.at))}</span></header>
      ${(h.plan || []).map((o, j) => `<div class="auqact">${auPlanHtml(o, h.id, j)}</div>`).join("") || `<div class="muted">${esc(h.note || "Nothing planned")}</div>`}
      <div class="wrow" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small" type="button" data-auq-ok="${esc(h.id)}">Approve and do it</button><button class="btn2 small" type="button" data-auq-skip="${esc(h.id)}">Skip this one</button><button class="btn2 small" type="button" data-auq-excl="${esc(h.id)}">Skip and exclude the ticket</button></div>
    </article>`).join("");
  // exclusions
  const tmrw = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
  $("auExcl").innerHTML = AUTO.excl.some(exclActive) ? `<div class="tablebox"><table><thead><tr><th>Ticket</th><th>Why</th><th>By</th><th>Since</th><th>Back with automation on</th><th></th></tr></thead><tbody>${AUTO.excl.filter(exclActive).map((x) => `<tr><td class="nowrap">${refsHtml(x.key.startsWith("case:") ? { caseKey: x.key.slice(5) } : { devopsId: Number(x.key.slice(3)) })}</td><td>${esc(x.reason || "—")}</td><td>${esc(x.byName || x.by || "")}</td><td class="nowrap">${esc(shortDT(x.at))}</td>
      <td class="nowrap"><input class="inp small" type="date" min="${tmrw}" value="${esc(x.until || "")}" data-au-until="${esc(x.key)}" aria-label="Back with automation on" title="Empty: until someone includes it again"> ${x.until ? "" : '<span class="muted">no end date</span>'}</td>
      <td><button class="btn2 small" type="button" data-au-unexcl="${esc(x.key)}">Include again</button></td></tr>`).join("")}</tbody></table></div>`
    : '<span class="muted">Nothing is excluded. Consultants can exclude a case or DevOps item from its workspace ("No automation").</span>';
  // activity
  const f = AUTO.histFilter;
  const acts = H.filter((h) => h.status !== "waiting" && h.status !== "seen" && (!f || h.auto === f)).slice(-200).reverse();
  $("auHistFilter").innerHTML = `<option value="">All automations</option>` + list.map((a) => `<option value="${esc(a.id)}" ${f === a.id ? "selected" : ""}>${esc(a.name)}</option>`).join("");
  $("auHist").innerHTML = acts.length ? acts.map((h) => { const L = histLabel[h.status] || [h.status, ""]; return `<tr><td class="nowrap">${fmtDT(h.at)}</td><td>${esc(h.autoName)}</td><td class="nowrap">${refsHtml(h.refs || {})}</td>
      <td style="min-width:240px;font-size:13px">${(h.results || []).map((r) => `<div>${r.ok ? "✓" : "✗"} ${esc(r.ok ? r.detail : r.error)}${r.tmIds ? ` ${tmOutcome(r.tmIds)}` : ""}</div>`).join("") || esc(h.note || "")}</td>
      <td><span class="badge ${L[1]}">${L[0]}</span></td><td class="nowrap">${esc(h.by || "")}</td>
      <td>${h.status === "failed" && mine ? `<button class="btn2 small" type="button" data-au-retry="${esc(h.id)}">Try again</button>` : ""}</td></tr>`; }).join("")
    : '<tr><td colspan="7" class="empty">Nothing yet.</td></tr>';
}
function auPlanHtml(o, hid, j) {
  const A = ENGINE.ACTION_TYPES.find((x) => x.id === o.type);
  if (o.type === "emailClient") return `<b>${esc(A.label)}</b> to ${esc(o.to || "the case contact")}${o.thenStatus ? `, then CRM status ${esc(o.thenStatus)}` : ""}
    <label class="field">Subject<input class="inp small" data-auq-f="${esc(hid)}|${j}|subject" value="${esc(o.subject)}"></label>
    <label class="field">Message<textarea class="inp" rows="6" data-auq-f="${esc(hid)}|${j}|body" style="font-family:inherit">${esc(o.body)}</textarea></label>`;
  if (o.type === "devopsComment") return `<b>${esc(A.label)}</b> on DevOps ${esc((o.ids || []).join(", "))}<label class="field">Comment<textarea class="inp" rows="3" data-auq-f="${esc(hid)}|${j}|text" style="font-family:inherit">${esc(o.text)}</textarea></label>`;
  if (o.type === "teamsMessage") return `<b>${esc(A.label)}</b> to ${esc(o.to === "chat" ? `the group chat "${o.chatName || "?"}"` : (o.recipients || []).map((p) => p.name || p.email).join(", ") || "nobody found")}<label class="field">Message<textarea class="inp" rows="3" data-auq-f="${esc(hid)}|${j}|text" style="font-family:inherit">${esc(o.text)}</textarea></label>`;
  if (o.type === "caseTask") return o.done ? `<b>Log a completed activity on the case</b>: ${esc(o.title)}` : `<b>${esc(A.label)}</b>: ${esc(o.title)} (due in ${o.dueDays} day${o.dueDays === 1 ? "" : "s"})`;
  if (o.type === "assignCase") return `<b>${esc(A.label)}</b> to ${esc(o.name || "nobody found")}${o.why ? ` <span class="muted">(${esc(o.why)})</span>` : ""}`;
  if (o.type === "assignDevops") return `<b>${esc(A.label)}</b> ${esc((o.ids || []).join(", "))} to ${esc(o.name || "nobody found")}`;
  if (o.type === "devopsTag") return `<b>${esc(A.label)}</b> "${esc(o.tag)}" on DevOps ${esc((o.ids || []).join(", "))}`;
  if (o.type === "devopsPriority") return `<b>${esc(A.label)}</b> of DevOps ${esc((o.ids || []).join(", "))} to ${esc(o.priority)}`;
  if (o.type === "scheduleFollowUp") return `<b>${esc(A.label)}</b>: ${esc(o.kindOf)} "${esc(o.title)}" for ${esc(o.name || "nobody found")}, ${esc(new Date(o.when).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}`;
  if (o.type === "caseStatus") return `<b>${esc(A.label)}</b> to ${esc(o.status)}`;
  if (o.type === "devopsState") return `<b>${esc(A.label)}</b> of DevOps ${esc((o.ids || []).join(", "))} to ${esc(o.state)}`;
  return esc(o.type);
}
async function saveAutos(list, what) {
  const next = { ...HUB.cfg, automations: list };
  await saveCfg(next, what);
}
$("vAuto").addEventListener("change", async (e) => {
  if (e.target.id === "auMasterOn") {
    const on = e.target.checked;
    if (on && !confirm(`Switch automations on? They run from your Hub, and every email, NetSuite change and DevOps comment they make is recorded as ${(S.me && S.me.name) || "you"}.`)) { e.target.checked = false; return; }
    try { await saveCfg({ ...HUB.cfg, automation: { on, runnerHub: on ? lc((S.me && S.me.email) || "") : autoCfg().runnerHub, runnerName: on ? (S.me && S.me.name) || "" : autoCfg().runnerName } }, on ? "automations on" : "automations off"); banner("info", on ? "Automations are on." : "All automations are off."); }
    catch (x) { banner("err", esc(x.message)); }
    renderAutomations(); if (on) autoTick();
    return;
  }
  const t = e.target.closest("[data-au-on]");
  if (t) {
    const list = JSON.parse(JSON.stringify(autoList())), a = list.find((x) => x.id === t.dataset.auOn);
    if (t.checked) { const c = autoCounts(a); if (!(await confirmStart(a, c))) { t.checked = false; return; } a.activeFrom = new Date().toISOString(); }
    a.on = t.checked;
    try { await saveAutos(list, `automation "${a.name}" ${a.on ? "on" : "off"}`); } catch (x) { banner("err", esc(x.message)); }
    renderAutomations(); if (a.on) autoTick();
    return;
  }
  if (e.target.id === "auHistFilter") { AUTO.histFilter = e.target.value; renderAutomations(); }
});
$("vAuto").addEventListener("input", (e) => {
  const f = e.target.closest("[data-auq-f]"); if (!f) return;
  const [hid, j, k] = f.dataset.auqF.split("|"); const h = autoHist().find((x) => x.id === hid); if (h && h.plan && h.plan[Number(j)]) h.plan[Number(j)][k] = f.value;
});
async function confirmStart(a, c) {
  if (a.trigger.type === "change") return confirm(`Switch on "${a.name}"? It acts on changes from now on.`);
  if (a.startWith === "new") return confirm(`Switch on "${a.name}"? ${c.n} ticket${c.n === 1 ? "" : "s"} match now. Those are left alone; only tickets that start matching from now are handled.`);
  return confirm(`Switch on "${a.name}"? ${c.n} ticket${c.n === 1 ? "" : "s"} match right now and will be handled at its next run${a.approval === "review" ? " (you approve each one first)" : ""}.`);
}
$("vAuto").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-au],[data-au-edit],[data-au-copy],[data-au-del],[data-au-hist],[data-au-unexcl],[data-au-retry],[data-auq-ok],[data-auq-skip],[data-auq-excl]");
  if (!b) return;
  const d = b.dataset;
  if (d.au === "new") { openAutoEditor(null); return; }
  if (d.au === "runNow") { b.disabled = true; await autoTick(); banner("info", "Checked for changes and for scheduled automations that are due."); return; }
  if (d.au === "takeOver") { if (!confirm("Run automations from your Hub? From now on everything they do is recorded under your name.")) return; try { await saveCfg({ ...HUB.cfg, automation: { ...autoCfg(), runnerHub: lc(S.me.email), runnerName: S.me.name || "" } }, "automations moved"); } catch (x) { banner("err", esc(x.message)); } renderAutomations(); return; }
  if (d.auEdit) { openAutoEditor(autoList().find((x) => x.id === d.auEdit)); return; }
  if (d.auCopy) { const a = JSON.parse(JSON.stringify(autoList().find((x) => x.id === d.auCopy))); a.id = ""; a.name = a.name + " (copy)"; a.on = false; openAutoEditor(a, true); return; }
  if (d.auDel) { const a = autoList().find((x) => x.id === d.auDel); if (!confirm(`Delete "${a.name}"? Its activity stays in the list.`)) return; try { await saveAutos(autoList().filter((x) => x.id !== a.id), `automation "${a.name}" deleted`); } catch (x) { banner("err", esc(x.message)); } renderAutomations(); return; }
  if (d.auHist) { AUTO.histFilter = d.auHist; renderAutomations(); if ($("auHistWrap").scrollIntoView) $("auHistWrap").scrollIntoView({ behavior: "smooth" }); return; }
  if (d.auUnexcl) { try { await saveExclusions((items) => { const i = items.findIndex((x) => x.key === d.auUnexcl); if (i >= 0) items.splice(i, 1); }); } catch (x) { banner("err", esc(x.message)); } renderAutomations(); return; }
  if (d.auRetry || d.auqOk) {
    const h = autoHist().find((x) => x.id === (d.auRetry || d.auqOk)); if (!h) return;
    if (!iAmRunner()) { banner("warn", `Automations run from ${esc(runnerName())}'s Hub. Approve them there, or click "Run them from my Hub instead".`); return; }
    const a = autoList().find((x) => x.id === h.auto) || { id: h.auto, name: h.autoName, actions: [] };
    const [kind, ...rest] = h.key.split(":"); const key = rest.join(":");
    b.disabled = true; b.textContent = "Working…";
    try {
      const plan = h.plan || (await planActions(a, kind, key, null));
      const results = await runPlan(plan, kind, key);
      Object.assign(h, { plan, results, status: results.every((r) => r.ok) ? "done" : "failed", at: new Date().toISOString(), by: runnerName(), approvedBy: d.auqOk ? (S.me && S.me.name) || "" : h.approvedBy, updatedAt: new Date().toISOString() });
      saveHistory();
      banner(h.status === "done" ? "info" : "err", h.status === "done" ? "Done." : "Not everything worked: " + esc(results.filter((r) => !r.ok).map((r) => r.error).join(" ")));
    } catch (x) { banner("err", esc(x.message)); }
    renderAutomations(); return;
  }
  if (d.auqSkip || d.auqExcl) {
    const h = autoHist().find((x) => x.id === (d.auqSkip || d.auqExcl)); if (!h) return;
    if (d.auqExcl) { const ans = await askExclusion("Skip and exclude this ticket"); if (!ans) return; await setExclusion(h.key.startsWith("case:") ? { caseKey: h.key.slice(5) } : { devopsId: Number(h.key.slice(7)) }, true, ans.reason, ans.until); }
    Object.assign(h, { status: "skipped", note: d.auqExcl ? "Skipped and excluded" : "Skipped by " + ((S.me && S.me.name) || "you"), updatedAt: new Date().toISOString() }); saveHistory(); renderAutomations();
  }
});

/* ---------- the editor ---------- */
const evOpts = () => ENGINE.AUTO_EVENTS;
/* ---------- "Only if": conditions as plain sentences ---------- */
const COND_SAY = {
  "case.status": "The CRM status", "case.client": "The client", "case.clientType": "The client type", "case.product": "The product", "case.owner": "The CRM case is assigned to",
  "case.subject": "The case subject", "case.daysOpen": ["The case has been open for", "days"], "case.daysIdle": ["The case hasn't been updated for", "days"],
  "do.state": "The DevOps state", "do.type": "The DevOps type", "do.project": "The DevOps project", "do.owner": "The DevOps item is assigned to", "do.priority": ["The DevOps priority is", ""],
  "do.sprint": "The DevOps sprint", "do.tags": "The DevOps tags", "do.title": "The DevOps title", "do.daysIdle": ["The DevOps item hasn't changed for", "days"], "do.daysOpen": ["The DevOps item was created", "days ago"],
  "do.dueInDays": ["The DevOps due date is", "days away"],
  "case.ageDays": ["The CRM case is", "days old or older"], "do.ageDays": ["The DevOps item is", "days old or older"],
  "case.subcategory": "The CRM sub category", "case.type": "The CRM type",
  "case.priority": "The CRM priority", "case.category": "The CRM category", "case.escalatedTo": "The case is escalated to",
  "case.hoursIdle": ["The case hasn't been updated for", "hours"], "case.hoursOpen": ["The case has been open for", "hours"], "case.devopsCount": ["The number of linked DevOps items is", ""],
  "do.hoursIdle": ["The DevOps item hasn't changed for", "hours"], "do.comments": ["The number of DevOps comments is", ""], "do.createdBy": "The DevOps item was created by", "do.remaining": ["The DevOps remaining work is", "hours"],
};
const COND_ENUM_OPS = [["oneOf", "is"], ["notOneOf", "is not"], ["empty", "is blank"], ["notEmpty", "is filled in"]];
const COND_TEXT_OPS = [["contains", "contains"], ["notContains", "doesn't contain"], ["empty", "is blank"], ["notEmpty", "is filled in"]];
const COND_NUM_OPS = [["gt", "more than"], ["gte", "at least"], ["lt", "less than"], ["lte", "at most"], ["eq", "exactly"]];
const condVals = (c) => String(c.value || "").split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
/** One list of everything you can check, in words. Yes/no facts appear as their two sentences. */
function condPicker(sel, kind) {
  const groups = kind === "devops" ? ["DevOps", "CRM case"] : ["CRM case", "DevOps"];
  return groups.map((g) => `<optgroup label="${g === "DevOps" ? "The DevOps item" : "The CRM case"}">${ENGINE.AUTO_FIELDS.filter((f) => f.group === g).map((f) => {
    if (f.type === "bool") return [["yes", f.yes], ["no", f.no]].map(([op, l]) => `<option value="${f.id}|${op}" ${sel === f.id + "|" + op ? "selected" : ""}>${esc(l.charAt(0).toUpperCase() + l.slice(1))}</option>`).join("");
    const say = COND_SAY[f.id], lab = Array.isArray(say) ? `${say[0]} … ${say[1]}`.trim() : `${say || f.label} …`;
    return `<option value="${f.id}" ${sel === f.id ? "selected" : ""}>${esc(lab)}</option>`;
  }).join("")}</optgroup>`).join("");
}
function condFromPick(v) {
  const [field, op] = String(v).split("|"); const f = ENGINE.AUTO_FIELDS.find((x) => x.id === field) || ENGINE.AUTO_FIELDS[0];
  if (f.type === "bool") return { field: f.id, op: op === "no" ? "no" : "yes", value: "" };
  return { field: f.id, op: f.fixedOp || (f.type === "number" ? "gte" : f.type === "text" ? "contains" : "oneOf"), value: "" };
}
function valuesFor(field) {
  hubPrepare();
  const set = new Set();
  const add = (v) => (Array.isArray(v) ? v : [v]).forEach((x) => { if (x !== null && x !== undefined && String(x).trim()) set.add(String(x).trim()); });
  const d = tabCrm();
  if (field.startsWith("case.") && d) Object.keys(d.rows).slice(0, 4000).forEach((k) => add(subjectFacts("case", k).facts[field]));
  if (field.startsWith("do.")) devopsAll().forEach((i) => add(subjectFacts("devops", String(i.id)).facts[field]));
  return [...set].sort((a, b) => a.localeCompare(b)).slice(0, 300);
}
/* ---------- Teams: specific people, or a group chat ---------- */
function teamsPeopleBox(x, i) {
  const dir = (MS.dir && MS.dir.people) || [], all = new Map();
  people().filter((p) => p.email && p.active !== false).forEach((p) => all.set(lc(p.email), p.name || p.email)); dir.forEach((p) => { if (!all.has(lc(p.email))) all.set(lc(p.email), p.name); });
  const chosen = x.people || [];
  return `<div class="field"><span>People</span><div class="tmwords" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
    ${chosen.map((em) => `<span class="chip">${esc(all.get(lc(em)) || em)} <button type="button" class="iconbtn" data-au-ppl-rm="${i}|${esc(em)}" aria-label="Remove ${esc(em)}">✕</button></span>`).join("")}
    <input class="inp small" style="flex:1 1 220px" data-au-ppl-in="${i}" list="aup-${i}" placeholder="Name or email, then Enter" aria-label="Add a person"><datalist id="aup-${i}">${[...all.entries()].map(([e, n]) => `<option value="${esc(e)}">${esc(n)}</option>`).join("")}</datalist>
    <button type="button" class="btn2 small" data-au-ppl-add="${i}">Add</button></div>
    <div class="help">Anyone in your organisation's Teams: pick from People &amp; access and the people in your Teams chats, or type an email address. Each gets their own 1:1 chat message.</div></div>`;
}
function teamsChatBox(x, i) {
  const g = (MS.dir && MS.dir.groups) || [];
  const has = x.chatId && !g.some((c) => c.id === x.chatId);
  return `<div class="wrow" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap"><label class="field" style="flex:1 1 280px">Group chat<select class="inp small" data-aua-chat="${i}"><option value="">${MS.dirErr ? "Couldn't load your chats" : g.length ? "Choose…" : "Loading your Teams chats…"}</option>
    ${has ? `<option value="${esc(x.chatId)}" selected>${esc(x.chatName || "Chosen chat")}</option>` : ""}${g.map((c) => `<option value="${esc(c.id)}" ${x.chatId === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
    <button type="button" class="btn2 small" data-au-dir-load>Reload chats</button></div>
    ${MS.dirErr ? `<div class="banner warn">${esc(MS.dirErr)}</div>` : ""}
    <div class="help">The group chats of the Teams account connected under Teams reminders. The message is posted in the chat for everyone in it.</div>`;
}
async function auLoadDir(force) {
  try { MS.dirErr = ""; await teamsDirectory(force); } catch (e) { MS.dirErr = e.message; }
  if (AUTO.edit && $("auDlg").open) renderAutoEditor();
}
function auAddPerson(i) {
  const inp = document.querySelector(`[data-au-ppl-in="${i}"]`), x = AUTO.edit.actions[i]; if (!inp || !x) return;
  const raw = inp.value.trim().replace(/[,;]+$/, ""); if (!raw) return;
  let em = raw;
  if (!/@/.test(raw)) { const p = people().find((q) => lc(q.name) === lc(raw)) || ((MS.dir && MS.dir.people) || []).find((q) => lc(q.name) === lc(raw)); em = p ? p.email : ""; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { inp.setCustomValidity("Type an email address or choose someone from the list."); inp.reportValidity(); return; }
  x.people = [...new Set([...(x.people || []), lc(em)])];
  renderAutoEditor(); const n = document.querySelector(`[data-au-ppl-in="${i}"]`); if (n) n.focus();
}
const knownTags = () => { const s = new Set(["Support Hub"]); devopsAll().forEach((d) => String(d.tags || "").split(";").map((t) => t.trim()).filter(Boolean).forEach((t) => s.add(t))); return [...s].sort((a, b) => a.localeCompare(b)).slice(0, 300); };
function openAutoEditor(a, isCopy) {
  AUTO.edit = JSON.parse(JSON.stringify(a || blankAuto()));
  AUTO.editIsNew = !a || isCopy;
  AUTO.editStep = a ? "edit" : "pick";
  renderAutoEditor();
  if (!$("auDlg").open) $("auDlg").showModal();
  if ((AUTO.edit.actions || []).some((x) => x.type === "teamsMessage" && (x.to === "chat" || x.to === "people"))) auLoadDir();
}
function renderAutoEditor() {
  const a = AUTO.edit;
  if (AUTO.editStep === "pick") {
    $("auDlgH").textContent = "New automation";
    $("auDlgBody").innerHTML = `<div class="help">Start from a ready-made idea and change anything you like, or start blank.</div>
      <div class="autpl">${AUTO_TEMPLATES.map((t) => `<button type="button" class="autplbtn" data-au-tpl="${t.key}"><b>${esc(t.name)}</b><span>${esc(t.desc)}</span></button>`).join("")}
      <button type="button" class="autplbtn" data-au-tpl=""><b>Start blank</b><span>Build your own from scratch.</span></button></div>`;
    $("auDlgSave").hidden = true; return;
  }
  $("auDlgSave").hidden = false;
  $("auDlgH").textContent = AUTO.editIsNew ? "New automation" : `Edit: ${a.name}`;
  const kind = a.subject === "devops" ? "devops" : "case";
  const t = a.trigger;
  const fieldsOpts = (sel) => ["CRM case", "DevOps"].map((g) => `<optgroup label="${g}">${ENGINE.AUTO_FIELDS.filter((f) => f.group === g).map((f) => `<option value="${f.id}" ${sel === f.id ? "selected" : ""}>${esc(f.label)}</option>`).join("")}</optgroup>`).join("");
  const condRow = (c, i) => {
    const f = ENGINE.AUTO_FIELDS.find((x) => x.id === c.field) || ENGINE.AUTO_FIELDS[0];
    const join = i ? `<span class="aujoin">${(a.match || "all") === "any" ? "or" : "and"}</span>` : "";
    const del = `<button type="button" class="iconbtn" data-au-delcond="${i}" aria-label="Remove this condition" title="Remove">✕</button>`;
    const pick = (selVal) => `<select class="inp small aupick" data-auc-pick="${i}" aria-label="What to check">${condPicker(selVal, kind)}</select>`;
    if (f.type === "bool") return `${join}<div class="aucond2">${pick(f.id + "|" + (c.op === "no" ? "no" : "yes"))}<span class="spacer"></span>${del}</div>`;
    const say = COND_SAY[f.id];
    if (f.fixedOp) {   // "The CRM case is [30] days old or older": just the number
      c.op = f.fixedOp;
      return `${join}<div class="aucond2">${pick(f.id)}<input class="inp small" type="number" min="0" style="width:80px" data-auc="${i}|value" value="${esc(c.value || "")}" aria-label="Days" placeholder="e.g. 30"><span>${esc(say[1])}</span><span class="spacer"></span>${del}</div>`;
    }
    if (f.type === "number") {
      return `${join}<div class="aucond2">${pick(f.id)}<select class="inp small" data-auc="${i}|op" aria-label="Compare">${COND_NUM_OPS.map(([k, l]) => `<option value="${k}" ${c.op === k ? "selected" : ""}>${l}</option>`).join("")}</select>
        <input class="inp small" type="number" min="0" style="width:80px" data-auc="${i}|value" value="${esc(c.value || "")}" aria-label="Number">${Array.isArray(say) && say[1] ? `<span>${esc(say[1])}</span>` : ""}<span class="spacer"></span>${del}</div>`;
    }
    // older automations may use is / is not: show them as the friendly versions
    if (f.type === "enum" && c.op === "is") c.op = "oneOf";
    if (f.type === "enum" && c.op === "isNot") c.op = "notOneOf";
    const ops = f.type === "text" ? COND_TEXT_OPS : COND_ENUM_OPS.concat(["contains", "notContains"].includes(c.op) ? COND_TEXT_OPS.slice(0, 2) : []);
    const needs = !ENGINE.NO_VALUE_OPS.has(c.op);
    let vals = "";
    if (needs && f.type === "text") vals = `<input class="inp small" style="flex:1 1 200px" data-auc="${i}|value" value="${esc(c.value || "")}" placeholder="words to look for" aria-label="Words">`;
    else if (needs && ["contains", "notContains"].includes(c.op)) vals = `<input class="inp small" style="flex:1 1 200px" data-auc="${i}|value" value="${esc(c.value || "")}" aria-label="Words">`;
    else if (needs) {
      const known = valuesFor(f.id), chosen = condVals(c), lower = new Set(chosen.map((x) => x.toLowerCase()));
      const show = known.length <= 24 ? known : chosen;
      const extra = chosen.filter((x) => !known.some((k) => k.toLowerCase() === x.toLowerCase()));
      vals = `<div class="aupills" role="group" aria-label="Values">${[...new Set([...show, ...extra])].map((v) => `<button type="button" class="aupill" data-au-pill="${i}|${esc(v)}" aria-pressed="${lower.has(v.toLowerCase())}">${esc(v)}</button>`).join("")}
        <span class="auaddval"><input class="inp small" data-auc-add="${i}" list="aud-${i}" placeholder="${known.length > 24 ? "Type to find…" : "Other…"}" aria-label="Add a value"><datalist id="aud-${i}">${known.map((v) => `<option value="${esc(v)}">`).join("")}</datalist><button type="button" class="btn2 small" data-au-addval="${i}">Add</button></span></div>
        ${chosen.length ? "" : '<span class="muted" style="font-size:12.5px;flex-basis:100%">Pick one or more.</span>'}`;
    }
    return `${join}<div class="aucond2">${pick(f.id)}<select class="inp small" data-auc="${i}|op" aria-label="Test">${ops.map(([k, l]) => `<option value="${k}" ${c.op === k ? "selected" : ""}>${l}</option>`).join("")}</select><span class="spacer"></span>${del}${vals ? `<div class="auvals">${vals}</div>` : ""}</div>`;
  };
  const varChips = (target) => `<div class="auvars"><span class="muted">Insert:</span>${ENGINE.AUTO_VARS.map(([k, l]) => `<button type="button" class="chip" data-au-var="{${k}}" data-target="${target}" title="${esc(l)}">{${k}}</button>`).join("")}</div>`;
  const caseStatuses = valuesFor("case.status"), doStates = valuesFor("do.state");
  const actRow = (x, i) => {
    const A = ENGINE.ACTION_TYPES.find((y) => y.id === x.type);
    let body = "";
    if (x.type === "emailClient") body = `<label class="field">Subject<input class="inp" data-aua="${i}|subject" id="aua-${i}-subject" value="${esc(x.subject || "")}"></label>
      <label class="field">Message<textarea class="inp" rows="7" data-aua="${i}|body" id="aua-${i}-body" style="font-family:inherit">${esc(x.body || "")}</textarea></label>${varChips(`aua-${i}-body`)}
      <label class="field" style="max-width:340px">Then set the CRM status to<select class="inp small" data-aua="${i}|thenStatus"><option value="">Leave the status as it is</option>${caseStatuses.map((s) => `<option ${x.thenStatus === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
      <div class="help">Sent through NetSuite from ${esc(runnerName())}'s account to the case's contact, and saved on the case.</div>`;
    if (x.type === "devopsComment") body = `<label class="field">Comment<textarea class="inp" rows="3" data-aua="${i}|text" id="aua-${i}-text" style="font-family:inherit">${esc(x.text || "")}</textarea></label>${varChips(`aua-${i}-text`)}<div class="help">Posted on the linked open DevOps item(s) as ${esc(runnerName())}.</div>`;
    if (x.type === "caseStatus") body = `<label class="field" style="max-width:340px">New CRM status<select class="inp small" data-aua="${i}|status"><option value="">Choose…</option>${caseStatuses.map((s) => `<option ${x.status === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>`;
    if (x.type === "devopsState") body = `<label class="field" style="max-width:340px">New DevOps state<input class="inp small" data-aua="${i}|state" list="auds-${i}" value="${esc(x.state || "")}"><datalist id="auds-${i}">${doStates.map((s) => `<option value="${esc(s)}">`).join("")}</datalist></label>`;
    if (x.type === "caseTask") body = `<label class="field">Task<input class="inp" data-aua="${i}|title" id="aua-${i}-title" value="${esc(x.title || "")}"></label>${varChips(`aua-${i}-title`)}
      <div class="wrow" style="display:flex;gap:8px;align-items:center">Due in <input class="inp small" type="number" min="0" max="60" style="width:70px" data-aua="${i}|dueDays" value="${esc(x.dueDays === undefined ? 1 : x.dueDays)}"> days</div>
      <label class="field">Notes<input class="inp" data-aua="${i}|notes" value="${esc(x.notes || "")}"></label>
      <label class="check"><input type="checkbox" data-aua-chk="${i}|done" ${x.done ? "checked" : ""}> Log it as a completed activity (a record of what was done, not a to-do)</label>
      <div class="help">On the case, assigned to whoever has the case in NetSuite.</div>`;
    if (x.type === "teamsMessage") body = `<label class="field" style="max-width:340px">Send to<select class="inp small" data-aua="${i}|to">${[["caseOwner", "Who has the CRM case"], ["devopsOwner", "Who has the DevOps item"], ["both", "Both owners"], ["people", "Specific people…"], ["chat", "A Teams group chat…"]].map(([k, l]) => `<option value="${k}" ${(x.to || "caseOwner") === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      ${x.to === "people" ? teamsPeopleBox(x, i) : ""}${x.to === "chat" ? teamsChatBox(x, i) : ""}
      <label class="field">Message<textarea class="inp" rows="3" data-aua="${i}|text" id="aua-${i}-text" style="font-family:inherit">${esc(x.text || "")}</textarea></label>${varChips(`aua-${i}-text`)}<div class="help">Sent from ${esc(runnerName())}'s Teams account (connect it under Teams reminders below).</div>`;
    const pplOpts = (sel, first) => `${first}${people().filter((p) => p.active !== false && p.email).map((p) => `<option value="${esc(lc(p.email))}" ${lc(sel) === lc(p.email) ? "selected" : ""}>${esc(p.name || p.email)}</option>`).join("")}`;
    if (x.type === "assignCase") body = `<label class="field" style="max-width:380px">Give the case to<select class="inp small" data-aua="${i}|who">${pplOpts(x.who, `<option value="suggested" ${!x.who || x.who === "suggested" ? "selected" : ""}>The consultant auto-assign suggests</option>`)}</select></label>
      <div class="help">Assigned in NetSuite. "Auto-assign suggests" uses the rules under Team › Auto-assign (product, workload, leave, fair share).</div>`;
    if (x.type === "assignDevops") body = `<label class="field" style="max-width:380px">Give the DevOps item to<select class="inp small" data-aua="${i}|who">${pplOpts(x.who, `<option value="caseOwner" ${!x.who || x.who === "caseOwner" ? "selected" : ""}>Whoever has the CRM case</option>`)}</select></label><div class="help">Only open DevOps items are changed.</div>`;
    if (x.type === "devopsTag") body = `<label class="field" style="max-width:340px">Tag<input class="inp small" data-aua="${i}|tag" list="audt-${i}" value="${esc(x.tag || "")}" placeholder="e.g. Waiting on client"><datalist id="audt-${i}">${knownTags().map((t) => `<option value="${esc(t)}">`).join("")}</datalist></label><div class="help">Added to the tags already there; nothing is removed.</div>`;
    if (x.type === "devopsPriority") body = `<label class="field" style="max-width:240px">New priority<select class="inp small" data-aua="${i}|priority">${["", "1", "2", "3", "4"].map((v) => `<option value="${v}" ${String(x.priority || "") === v ? "selected" : ""}>${v ? `${v}${v === "1" ? " (highest)" : v === "4" ? " (lowest)" : ""}` : "Choose…"}</option>`).join("")}</select></label>`;
    if (x.type === "scheduleFollowUp") body = `<div class="wrow" style="display:flex;gap:10px;flex-wrap:wrap">
        <label class="field" style="flex:1 1 220px">For<select class="inp small" data-aua="${i}|who">${[["caseOwner", "Whoever has the CRM case"], ["devopsOwner", "Whoever has the DevOps item"], ["me", "Me"]].map(([k, l]) => `<option value="${k}" ${(x.who || "caseOwner") === k ? "selected" : ""}>${l}</option>`).join("")}${pplOpts(x.who, "")}</select></label>
        <label class="field" style="flex:0 1 160px">Kind<select class="inp small" data-aua="${i}|kindOf">${["Follow-up", "Callback", "Reminder", "Deadline"].map((k) => `<option ${(x.kindOf || "Follow-up") === k ? "selected" : ""}>${k}</option>`).join("")}</select></label></div>
      <label class="field">About<input class="inp" data-aua="${i}|title" id="aua-${i}-title" value="${esc(x.title || "")}" placeholder="e.g. Check {client} is happy with the fix"></label>${varChips(`aua-${i}-title`)}
      <div class="wrow" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">In <input class="inp small" type="number" min="0" max="60" style="width:70px" data-aua="${i}|inDays" value="${esc(x.inDays === undefined ? 1 : x.inDays)}"> working day(s), at <input class="inp small" type="time" data-aua="${i}|at" value="${esc(x.at || "09:00")}" style="width:120px"></div>
      <label class="field">Notes<input class="inp" data-aua="${i}|notes" value="${esc(x.notes || "")}"></label>
      <div class="help">Shows in their Schedule with a reminder 15 minutes before. Someone else's schedule is saved in their NetSuite calendar (connector version 8).</div>`;
    return `<div class="auact"><div class="auhead"><b>${i + 1}. ${esc(A ? A.label : x.type)}</b><span class="spacer"></span>${i ? `<button type="button" class="iconbtn" data-au-up="${i}" aria-label="Move up">↑</button>` : ""}<button type="button" class="iconbtn" data-au-delact="${i}" aria-label="Remove this action">✕</button></div>${body}</div>`;
  };
  $("auDlgBody").innerHTML = `
    <label class="field">Name<input class="inp" data-auf="name" value="${esc(a.name)}" placeholder="e.g. Keep the client updated while we work on it" maxlength="120"></label>
    <section class="austep"><h4>Works on</h4><div class="seg" role="group">${[["case", "CRM cases"], ["devops", "DevOps items"]].map(([k, l]) => `<button type="button" data-auf-subject="${k}" aria-pressed="${kind === k}">${l}</button>`).join("")}</div>
      <div class="help">${kind === "case" ? "Each CRM case is checked, together with its linked DevOps items." : "Each DevOps item is checked, together with its linked CRM case."}</div></section>
    <section class="austep"><h4>When</h4><div class="seg" role="group">${[["schedule", "On a schedule"], ["change", "As soon as something changes"]].map(([k, l]) => `<button type="button" data-auf-ttype="${k}" aria-pressed="${t.type === k}">${l}</button>`).join("")}</div>
      ${t.type === "change" ? `<label class="field" style="max-width:420px">As soon as<select class="inp small" data-auf="event"><option value="">Choose…</option>${evOpts().map((e) => `<option value="${e.id}" ${t.event === e.id ? "selected" : ""}>${esc(e.label)}</option>`).join("")}</select></label>
        ${(ENGINE.AUTO_EVENTS.find((e) => e.id === t.event) || {}).fromTo ? `<div class="wrow" style="display:flex;gap:10px;flex-wrap:wrap"><label class="field" style="flex:1 1 200px">From <span class="muted">(optional, separate with commas)</span><input class="inp small" data-auf="from" value="${esc((t.from || []).join(", "))}" placeholder="any"></label><label class="field" style="flex:1 1 200px">To <span class="muted">(optional)</span><input class="inp small" data-auf="to" value="${esc((t.to || []).join(", "))}" placeholder="any"></label></div>` : ""}
        <div class="help">Changes are noticed each time the Hub refreshes (every few minutes) while ${esc(runnerName())}'s Hub is open.</div>`
      : `<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><div class="seg" role="group" aria-label="Days">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button type="button" data-auf-day="${d}" aria-pressed="${(t.days || []).includes(d)}">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]}</button>`).join("")}</div>
        <div class="seg" role="group" aria-label="Time">${[["at", "At a set time"], ["every", "Every few hours"]].map(([k, l]) => `<button type="button" data-auf-tmode="${k}" aria-pressed="${(Number(t.every) > 0) === (k === "every")}">${l}</button>`).join("")}</div>
        ${Number(t.every) > 0 ? `<label class="check">every <select class="inp small" data-auf="every" aria-label="Hours">${[1, 2, 3, 4, 5, 6, 9].map((h) => `<option value="${h}" ${Number(t.every) === h ? "selected" : ""}>${h} hour${h === 1 ? "" : "s"}</option>`).join("")}</select> between 08:00 and 17:00</label>`
          : `<label class="check">at <input class="inp small" type="time" data-auf="time" value="${esc(t.time || "08:00")}" style="width:120px"></label>`}</div>
        <div class="help">${Number(t.every) > 0 ? `Runs at ${ENGINE.everySlots(t.every).join(", ")} on the chosen days (SAST), never outside 08:00 to 17:00. If the Hub is closed at a run time, it catches up once when it's next opened.` : "If the Hub is closed at that time, it runs when it's next opened that day."}</div>`}</section>
    <section class="austep"><h4>Only if</h4>
      <div class="help" style="margin-top:0">Narrow down which ${kind === "case" ? "CRM cases" : "DevOps items"} this is for. Leave it empty to include all of them.</div>
      ${(a.conditions || []).length > 1 ? `<div class="wrow" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span>Run when</span><div class="seg" role="group" aria-label="How the conditions combine">${[["all", "all of these are true"], ["any", "any one of these is true"]].map(([k, l]) => `<button type="button" data-auf-match="${k}" aria-pressed="${(a.match || "all") === k}">${l}</button>`).join("")}</div></div>` : ""}
      <div class="auconds">${(a.conditions || []).map(condRow).join("") || '<span class="muted">No conditions yet: every ticket counts.</span>'}</div>
      <div><label class="sr" for="auAddCond">Add a condition</label><select class="inp small" id="auAddCond" data-auc-new-pick style="max-width:420px"><option value="">+ Add a condition…</option>${condPicker("", kind)}</select></div>
      <div class="help">Tickets someone excluded from automation are always left alone.</div></section>
    <section class="austep"><h4>Then</h4>
      <div class="auacts">${(a.actions || []).map(actRow).join("") || '<span class="muted">Nothing yet. Add what should happen.</span>'}</div>
      <div class="wrow" style="display:flex;gap:6px;flex-wrap:wrap">${ENGINE.ACTION_TYPES.map((x) => `<button class="btn2 small" type="button" data-au-addact="${x.id}">+ ${esc(x.label)}</button>`).join("")}</div></section>
    <section class="austep"><h4>How often</h4>
      <div class="aurep">${[["once", "Once per ticket"], ["each", t.type === "change" ? "Each time it happens" : "At every scheduled run"], ["hours", "At most every"], ["days", "At most every"]].map(([k, l]) => `<label class="check"><input type="radio" name="aurep" data-auf-rep="${k}" ${(a.repeat || {}).mode === k ? "checked" : ""}> ${l}${k === "days" ? ` <input class="inp small" type="number" min="1" max="365" style="width:70px" data-auf="repDays" value="${esc((a.repeat || {}).days || 7)}"> days per ticket` : ""}${k === "hours" ? ` <input class="inp small" type="number" min="1" max="9" style="width:70px" data-auf="repHours" value="${esc((a.repeat || {}).hours || 2)}"> hours per ticket, only between 08:00 and 17:00` : ""}</label>`).join("")}</div>
      ${(a.repeat || {}).mode === "hours" ? `<div class="help">Nothing is done before 08:00 or after 17:00 (SAST).${t.type === "change" ? " A change that happens outside those hours is handled at 08:00." : ""}</div>` : ""}</section>
    <section class="austep"><h4>Approval</h4>
      <div class="aurep"><label class="check"><input type="radio" name="auappr" data-auf-appr="review" ${a.approval === "review" ? "checked" : ""}> <span><b>Ask me first.</b> Each one waits under "Waiting for your OK", where you can check and edit it before it's done.</span></label>
        <label class="check"><input type="radio" name="auappr" data-auf-appr="auto" ${a.approval !== "review" ? "checked" : ""}> <span><b>Do it automatically.</b></span></label></div></section>
    ${t.type !== "change" ? `<section class="austep"><h4>When it's switched on</h4><div class="aurep"><label class="check"><input type="radio" name="austart" data-auf-start="new" ${a.startWith !== "all" ? "checked" : ""}> Only tickets that start matching from then on</label><label class="check"><input type="radio" name="austart" data-auf-start="all" ${a.startWith === "all" ? "checked" : ""}> Also the tickets that already match</label></div></section>` : ""}
    <section class="austep aupreview"><h4>Preview</h4><div id="auPrev"></div></section>
    <div class="banner err" id="auErr" hidden></div>`;
  renderAutoPreview();
}
function renderAutoPreview() {
  const a = AUTO.edit, box = $("auPrev"); if (!box) return;
  const c = autoCounts(a);
  box.innerHTML = `<p class="audesc">${esc(ENGINE.describeAutomation(a))}</p>
    <div><b>${c.n}</b> ${c.kind === "case" ? "cases" : "DevOps items"} match the conditions right now${c.n ? ":" : "."}</div>
    ${c.n ? `<div class="auprevlist">${c.keys.slice(0, 12).map((k) => `<span>${refsHtml(c.kind === "case" ? { caseKey: k } : { devopsId: Number(k) })}</span>`).join("")}${c.n > 12 ? `<span class="muted">and ${c.n - 12} more</span>` : ""}</div>` : ""}
    ${c.n && (a.actions || []).length ? `<div><button class="btn2 small" type="button" data-au="example">Show exactly what it would do for ${c.kind === "case" ? "case" : "DevOps"} ${esc(c.keys[0])}</button></div><div id="auExample"></div>` : ""}`;
}
$("auDlg").addEventListener("input", (e) => {
  const a = AUTO.edit; if (!a) return;
  const f = e.target;
  if (f.dataset.auf) {
    const k = f.dataset.auf;
    if (k === "name") a.name = f.value;
    if (k === "time") a.trigger.time = f.value;
    if (k === "from" || k === "to") a.trigger[k] = f.value.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
    if (k === "repDays") a.repeat = { mode: "days", days: Math.max(1, Number(f.value) || 7) };
    if (k === "repHours") a.repeat = { mode: "hours", hours: Math.max(1, Math.min(9, Number(f.value) || 2)) };
    renderAutoPreview(); return;
  }
  if (f.dataset.auc) { const [i, k] = f.dataset.auc.split("|"); a.conditions[Number(i)][k] = f.value; clearTimeout(AUTO.prevT); AUTO.prevT = setTimeout(renderAutoPreview, 300); return; }
  if (f.dataset.aua) { const [i, k] = f.dataset.aua.split("|"); a.actions[Number(i)][k] = k === "dueDays" || k === "inDays" ? Number(f.value) : f.value; clearTimeout(AUTO.prevT); AUTO.prevT = setTimeout(renderAutoPreview, 400); }
});
$("auDlg").addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === "," || e.key === ";") && e.target.dataset && e.target.dataset.auPplIn !== undefined) { e.preventDefault(); auAddPerson(Number(e.target.dataset.auPplIn)); return; }
  if (e.key === "Enter" && e.target.dataset && e.target.dataset.aucAdd !== undefined) { e.preventDefault(); const b = document.querySelector(`[data-au-addval="${e.target.dataset.aucAdd}"]`); if (b) b.click(); }
});
$("auDlg").addEventListener("change", (e) => {
  const a = AUTO.edit; if (!a) return;
  const f = e.target;
  if (f.dataset.auf === "event") { a.trigger.event = f.value; a.trigger.from = []; a.trigger.to = []; if ((a.repeat || {}).mode === "once" && f.value !== "newCase" && f.value !== "newDevops") a.repeat = { mode: "each" }; renderAutoEditor(); return; }
  if (f.dataset.aucNewPick !== undefined) { if (f.value) { a.conditions.push(condFromPick(f.value)); } renderAutoEditor(); return; }
  if (f.dataset.aucPick !== undefined) { a.conditions[Number(f.dataset.aucPick)] = condFromPick(f.value); renderAutoEditor(); return; }
  if (f.dataset.auc) {
    const [i, k] = f.dataset.auc.split("|"); const c = a.conditions[Number(i)]; c[k] = f.value;
    if (k === "field") { const fd = ENGINE.AUTO_FIELDS.find((x) => x.id === f.value); c.op = ENGINE.AUTO_OPS[fd.type][0][0]; c.value = ""; }
    renderAutoEditor(); return;
  }
  if (f.dataset.auf === "every") { a.trigger.every = Number(f.value) || 2; renderAutoEditor(); return; }
  if (f.dataset.auaChk) { const [i, k] = f.dataset.auaChk.split("|"); a.actions[Number(i)][k] = f.checked; renderAutoPreview(); return; }
  if (f.dataset.auaChat !== undefined) { const x = a.actions[Number(f.dataset.auaChat)], g = ((MS.dir && MS.dir.groups) || []).find((c) => c.id === f.value); x.chatId = f.value; x.chatName = g ? g.name : ""; renderAutoPreview(); return; }
  if (f.dataset.aua) { const [i, k] = f.dataset.aua.split("|"); a.actions[Number(i)][k] = k === "dueDays" || k === "inDays" ? Number(f.value) : f.value; if (k === "to") { renderAutoEditor(); if (f.value === "chat" || f.value === "people") auLoadDir(); return; } renderAutoPreview(); return; }
  if (f.dataset.aufRep) { a.repeat = { mode: f.dataset.aufRep, days: (a.repeat || {}).days || 7, hours: (a.repeat || {}).hours || 2 }; renderAutoEditor(); return; }
  if (f.dataset.aufAppr) { a.approval = f.dataset.aufAppr; renderAutoPreview(); return; }
  if (f.dataset.aufStart) { a.startWith = f.dataset.aufStart; }
});
$("auDlg").addEventListener("click", async (e) => {
  const a = AUTO.edit; if (!a) return;
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.auTpl !== undefined) { const t = AUTO_TEMPLATES.find((x) => x.key === d.auTpl); AUTO.edit = t ? { ...blankAuto(), ...JSON.parse(JSON.stringify(t.a)), name: t.name } : blankAuto(); AUTO.editStep = "edit"; renderAutoEditor(); return; }
  if (d.aufSubject) { a.subject = d.aufSubject; renderAutoEditor(); return; }
  if (d.aufTtype) { a.trigger = d.aufTtype === "change" ? { type: "change", event: "", from: [], to: [] } : { type: "schedule", days: [1, 2, 3, 4, 5], time: "08:00" }; if (d.aufTtype === "change" && a.repeat.mode === "once") a.repeat = { mode: "each" }; renderAutoEditor(); return; }
  if (d.aufDay !== undefined) { const n = Number(d.aufDay), s = new Set(a.trigger.days || []); if (s.has(n)) s.delete(n); else s.add(n); a.trigger.days = [...s].sort(); b.setAttribute("aria-pressed", String(s.has(n))); renderAutoPreview(); return; }
  if (d.aufMatch) { a.match = d.aufMatch; renderAutoEditor(); return; }
  if (d.aufTmode) { if (d.aufTmode === "every") a.trigger.every = Number(a.trigger.every) || 2; else delete a.trigger.every; renderAutoEditor(); return; }
  if (d.auPplAdd !== undefined) { auAddPerson(Number(d.auPplAdd)); return; }
  if (d.auPplRm !== undefined) { const [i, em] = [Number(d.auPplRm.split("|")[0]), d.auPplRm.slice(d.auPplRm.indexOf("|") + 1)]; a.actions[i].people = (a.actions[i].people || []).filter((x) => lc(x) !== lc(em)); renderAutoEditor(); return; }
  if (d.auDirLoad !== undefined) { auLoadDir(true); return; }
  if (d.au === "addCond") { a.conditions.push({ field: a.subject === "devops" ? "do.state" : "case.status", op: "is", value: "" }); renderAutoEditor(); return; }
  if (d.auPill !== undefined) { const [i, v] = [Number(d.auPill.split("|")[0]), d.auPill.slice(d.auPill.indexOf("|") + 1)]; const c = a.conditions[i]; const cur = condVals(c); const has = cur.some((x) => x.toLowerCase() === v.toLowerCase());
    c.value = (has ? cur.filter((x) => x.toLowerCase() !== v.toLowerCase()) : [...cur, v]).join(", "); renderAutoEditor(); return; }
  if (d.auAddval !== undefined) { const i = Number(d.auAddval), inp = document.querySelector(`[data-auc-add="${i}"]`), v = inp ? inp.value.trim() : ""; if (v) { const c = a.conditions[i]; const cur = condVals(c); if (!cur.some((x) => x.toLowerCase() === v.toLowerCase())) c.value = [...cur, v].join(", "); } renderAutoEditor(); const n = document.querySelector(`[data-auc-add="${i}"]`); if (n) n.focus(); return; }
  if (d.auDelcond !== undefined) { a.conditions.splice(Number(d.auDelcond), 1); renderAutoEditor(); return; }
  if (d.auAddact) {
    const def = { emailClient: { subject: "Update on your case {case}", body: "Hi {contact},\n\n\n\nKind regards\n{me}" }, devopsComment: { text: "" }, caseStatus: { status: "" }, devopsState: { state: "" }, caseTask: { title: "", dueDays: 1, notes: "", done: false }, teamsMessage: { to: "caseOwner", text: "" },
      assignCase: { who: "suggested" }, assignDevops: { who: "caseOwner" }, devopsTag: { tag: "" }, devopsPriority: { priority: "" },
      scheduleFollowUp: { who: "caseOwner", kindOf: "Follow-up", title: "Follow up on {case} with {client}", inDays: 1, at: "09:00", notes: "" } }[d.auAddact];
    a.actions.push({ type: d.auAddact, ...def }); renderAutoEditor(); return;
  }
  if (d.auDelact !== undefined) { a.actions.splice(Number(d.auDelact), 1); renderAutoEditor(); return; }
  if (d.auUp !== undefined) { const i = Number(d.auUp); [a.actions[i - 1], a.actions[i]] = [a.actions[i], a.actions[i - 1]]; renderAutoEditor(); return; }
  if (d.auVar) { const el = document.getElementById(d.target); if (el) { const p = el.selectionStart ?? el.value.length; el.value = el.value.slice(0, p) + d.auVar + el.value.slice(el.selectionEnd ?? p); el.dispatchEvent(new Event("input", { bubbles: true })); el.focus(); el.setSelectionRange(p + d.auVar.length, p + d.auVar.length); } return; }
  if (d.au === "example") {
    const c = autoCounts(a), key = c.keys[0];
    $("auExample").innerHTML = '<span class="muted">Working it out…</span>';
    try { const plan = await planActions(a, c.kind, key, null); $("auExample").innerHTML = plan.map((o) => `<div class="auqact">${auPlanHtml(o, "x", 0).replace(/data-auq-f="[^"]*"/g, "readonly")}</div>`).join("") + '<div class="help">Nothing has been sent. This is only a preview.</div>'; }
    catch (x) { $("auExample").innerHTML = `<div class="banner warn">${esc(x.message)}</div>`; }
    return;
  }
  if (b.id === "auDlgCancel") { $("auDlg").close(); return; }
  if (b.id === "auDlgSave") {
    const errs = ENGINE.validateAutomation(a);
    if (errs.length) { $("auErr").hidden = false; $("auErr").innerHTML = errs.map(esc).join("<br>"); if ($("auErr").scrollIntoView) $("auErr").scrollIntoView({ behavior: "smooth", block: "nearest" }); return; }
    const list = JSON.parse(JSON.stringify(autoList()));
    const now = new Date().toISOString();
    if (!a.id) { a.id = "a" + Date.now().toString(36); a.createdBy = (S.me && S.me.name) || ""; a.createdAt = now; list.push(a); }
    else { const i = list.findIndex((x) => x.id === a.id); if (i >= 0) { if (list[i].on && JSON.stringify(list[i].conditions) !== JSON.stringify(a.conditions)) a.activeFrom = now; list[i] = a; } else list.push(a); }
    a.updatedBy = (S.me && S.me.name) || ""; a.updatedAt = now;
    try { await saveAutos(list, `automation "${a.name}"`); $("auDlg").close(); banner("info", `Saved "${esc(a.name)}". ${a.on ? "It's on." : "It's off: switch it on in the list when you're ready."}`); }
    catch (x) { $("auErr").hidden = false; $("auErr").textContent = x.message; }
    renderAutomations();
  }
});

document.addEventListener("change", async (e) => {
  const inp = e.target.closest && e.target.closest("[data-au-until]"); if (!inp) return;
  const v = inp.value;
  if (v && v <= exclToday()) { inp.setCustomValidity("Pick a date from tomorrow on."); inp.reportValidity(); setTimeout(() => inp.setCustomValidity(""), 2500); return; }
  try { await saveExclusions((items) => { const x = items.find((y) => y.key === inp.dataset.auUntil); if (x) x.until = v || ""; }); banner("info", v ? `Back with automation on ${esc(v)}.` : "Excluded until someone includes it again."); }
  catch (x) { banner("err", esc(x.message)); }
  renderAutomations();
});
/* ---------- exclusions from the case workspace ---------- */
async function setExclusion({ caseKey: ck, devopsId }, on, reason, until = "") {
  const key = ck ? exclKeyOfCase(ck) : exclKeyOfDo(devopsId);
  const where = await saveExclusions((items) => {
    const i = items.findIndex((x) => x.key === key);
    if (on && i >= 0) Object.assign(items[i], { reason: String(reason || items[i].reason || "").slice(0, 300), until: /^\d{4}-\d{2}-\d{2}$/.test(until) ? until : "" });
    if (on && i < 0) items.push({ key, reason: String(reason || "").slice(0, 300), until: /^\d{4}-\d{2}-\d{2}$/.test(until) ? until : "", by: lc((S.me && S.me.email) || ""), byName: (S.me && S.me.name) || "", at: new Date().toISOString() });
    if (!on) {
      const linked = exclusionFor(ck ? { caseKey: ck } : { devopsId });     // it may be excluded through a linked ticket
      for (let j = items.length - 1; j >= 0; j--) if (items[j].key === key || (linked && items[j].key === linked.key)) items.splice(j, 1);
    }
  });
  return where;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-w-excl]"); if (!b) return;
  const on = b.dataset.wExcl === "1";
  const o = W.caseKey ? { caseKey: W.caseKey } : { devopsId: W.doSel };
  let ans = { reason: "", until: "" };
  if (on) { ans = await askExclusion("Exclude this ticket from automation"); if (!ans) return; }
  b.disabled = true;
  try { await setExclusion(o, on, ans.reason, ans.until); banner("info", on ? `No automation for this ticket ${esc(exclUntilText(ans))}.` : "Automation can work on this ticket again."); }
  catch (x) { banner("err", "Couldn't save: " + esc(x.message)); }
  b.disabled = false; if (W.open) wRender(); try { render(); } catch (x) { /* next refresh */ }
});
function wExclBar() {
  const o = W.caseKey ? { caseKey: W.caseKey } : { devopsId: W.doSel };
  const x = exclusionFor(o);
  return x ? `<div class="banner warn" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span><b>No automation</b> for this ticket <b>${esc(exclUntilText(x))}</b>${x.reason ? `: ${esc(x.reason)}` : ""} (by ${esc(x.byName || x.by || "")}, ${esc(shortDT(x.at))}). Automated emails, updates and messages skip it and its linked tickets.</span><button class="btn2 small" type="button" data-w-excl="0">Let automation work on it again</button></div>`
    : `<div class="wautoline"><span class="muted">Automation can work on this ticket.</span> <button class="linkbtn" type="button" data-w-excl="1" style="color:var(--accent);font-weight:600">Exclude it from automation</button></div>`;
}
/* start-up */
setTimeout(() => { loadExclusions(true); exclPurge(); }, 1500);

/* =====================================================================
   AHT Support Hub – Auto-assign new cases to the right consultant.
   Off / Suggest (an administrator clicks Assign) / Automatic (the Hub assigns in NetSuite).
   Who gets a case: ENGINE.rankConsultants – product, category, difficulty vs seniority, the client's
   recent consultant (if they can finish in time), real capacity (open work in hours × pace, hours per
   day, appointments, leave), age of the case, and a fair share per day.
   ===================================================================== */
const AS = { open: store.get("sh.asOpen", false), fEsc: store.get("sh.asFEsc", []), fDo: store.get("sh.asFDo", ""), override: false, overrideAt: 0, draft: null, why: new Set(), busy: new Set(), tried: {}, schedAt: 0, last: null, err: "" };
const asCfg = () => (HUB.cfg && HUB.cfg.assign) || ENGINE.ASSIGN_DEFAULTS;
const asPeople = () => people().filter((p) => p.active !== false);
const iAmAssignRunner = () => S.demo || (!!S.me && lc(asCfg().runnerHub) === lc(S.me.email));
const asFieldNames = { category: "Category", product: "Product", priority: "Priority", subject: "Subject", client: "Client", clientType: "Client type" };

/* ---------- the facts ---------- */
/** Nobody in Assigned To, or one of the support queues (Corporate Support, Dealer Support…). */
function isUnassignedOwner(v, queues) {
  const s = lc(v).replace(/\s+/g, " ").trim();
  return !s || s === "- none -" || /^unassigned$/.test(s) || (queues || ENGINE.listOf(asCfg().queueNames).map((q) => lc(q).replace(/\s+/g, " ").trim())).includes(s);
}
function unassignedCases() {
  const d = tabCrm(); if (!d) return [];
  if (S.demo) demoNewCases();
  const queues = ENGINE.listOf(asCfg().queueNames).map(lc);
  // assigned from the Hub in the last 2 hours: NetSuite's list may not show it yet
  const justDone = new Set((HUB.cfg.allocations || []).filter((a) => a.done && Date.now() - new Date(a.at) < 2 * 3600000).map((a) => String(a.caseKey)));
  const norm = (v) => lc(v).replace(/\s+/g, " ").trim();
  return Object.keys(d.rows).filter((k) => !justDone.has(String(k))).map(caseInfo).filter((c) => c && !c.closed && isUnassignedOwner(c.assigned, queues.map(norm)));
}
/** The case's facts for ranking, including who created its linked DevOps items (they should get the case). */
/** The key-client rule for this client (first match: the rule's text appears in the client's name). */
/** The client rule for a case (or a client name): matched on the client's name, the case's email address or @domain. */
const keyRuleFor = (c) => ENGINE.clientRuleFor(typeof c === "string" ? { client: c } : c, (HUB.cfg && HUB.cfg.clientRules) || []);
const nameOf = (email) => { const p = people().find((x) => lc(x.email) === lc(email)); return p ? p.name || p.email : email; };
/** What auto-assign knows about a case: client and subject rules, priority, who made its DevOps items. */
// the type decides the place in the queue; the same type decides the glow (caseTypeOf), so blue never sorts among red
const asCase = (c) => { const type = typeof caseTypeOf === "function" ? caseTypeOf(c.client, c.mails || c.email, c.key) : c.clientType || clientTypeOf(c.client, c.mails || c.email); return { ...c, strategic: /strategic/i.test(type), clientType: type, keyRule: keyRuleFor(c), prioClient: !!(keyRuleFor(c) || {}).priority,
  subjectRule: (() => { const r = ENGINE.subjectRuleFor(c, asCfg().subjectRules); return r ? { ...r, names: (r.people || []).map(nameOf) } : null; })(),
  categoryRule: (() => { const r = ENGINE.categoryRuleFor(c, asCfg().categoryRules); return r ? { ...r, names: (r.people || []).map(nameOf) } : null; })(),
  devopsCreated: devopsOfCase(c.key).map(doById).filter((d) => d && (d.createdByEmail || d.createdByName)).map((d) => {
    const p = d.createdByEmail ? null : people().find((x) => lc(x.name) === lc(d.createdByName));
    return { id: d.id, email: d.createdByEmail || (p ? lc(p.email) : ""), name: d.createdByName || (p ? p.name : "") }; }) }; };
/** Why the Hub can't assign in NetSuite right now (empty when it can). */
function assignWhyNot() {
  if (S.demo) return "";
  if (!(typeof nsLiveNow === "function" && nsLiveNow())) return "NetSuite isn't connected in this Hub right now, so <b>Assign</b> only opens the case in NetSuite for you to set Assigned To. Click anywhere in the Hub (or <b>Go live</b> under CRM Cases) to connect NetSuite, then try again.";
  if (!nsCan("assignCase")) return `Your NetSuite connector is version ${esc(String((typeof NSCAP !== "undefined" && NSCAP.version) || "2 or 3"))}. Assigning from the Hub needs version 4 or later, so for now <b>Assign</b> only opens the case in NetSuite. Ask the NetSuite administrator to upload the connector file version 6 (step 1 of the administrator steps), then reload the Hub.`;
  return "";
}
/** When the CRM case was created and how old it is, e.g. "Created Mon 4 Aug 2025 · 126 days old". */
function caseAgeHtml(c) {
  if (!c.created) return '<span class="agepill">Created date unknown</span>';
  const t = new Date(c.created), hrs = Math.floor((Date.now() - t) / 36e5);
  // only a date from NetSuite (no time): count calendar days, never hours from midnight
  const dateOnly = !!(c.created && c.created.dateOnly) || (t.getHours() === 0 && t.getMinutes() === 0 && t.getSeconds() === 0);
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const t0 = new Date(t); t0.setHours(0, 0, 0, 0);
  const calDays = Math.round((d0 - t0) / 864e5);
  const days = dateOnly ? calDays : Math.floor((Date.now() - t) / 864e5);
  const old = dateOnly ? (calDays <= 0 ? "came in today" : calDays === 1 ? "came in yesterday" : `${calDays} days old`)
    : days >= 1 ? `${days} day${days === 1 ? "" : "s"} old` : hrs >= 1 ? `${hrs} hour${hrs === 1 ? "" : "s"} old` : `${Math.max(0, Math.floor((Date.now() - t) / 6e4))} min old`;
  const tone = days >= 7 ? "red" : days >= 2 ? "amber" : "green";
  return `<span class="agepill ${tone}" title="CRM case created ${esc(t.toLocaleString())}">Created ${esc(t.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }))}${typeof dayTime === "function" && dayTime(t) ? ` at ${esc(dayTime(t))}` : ""} · <b>${old}</b></span>`;
}
/** Where the case is escalated to (NetSuite's "Escalated To"), or that it isn't. */
function caseEscHtml(c) {
  const v = String(c.escalatedTo || "").trim();
  if (v) return `<span class="escpill" title="NetSuite: Escalated To">Escalated to <b>${esc(v)}</b></span>`;
  if (/escalat/i.test(c.status || "")) return `<span class="escpill">Escalated <span style="font-weight:400">(who to isn't in the case list)</span></span>`;
  return c.hasEscCol ? '<span class="muted" style="font-size:12.5px">Not escalated</span>' : "";
}
const byAge = (a, b) => (a.c.created ? new Date(a.c.created).getTime() : Infinity) - (b.c.created ? new Date(b.c.created).getTime() : Infinity);
const devopsCreatedLine = (c) => (c.devopsCreated || []).length ? `DevOps ${c.devopsCreated.map((d) => `${d.id} created by <b>${esc(d.name || d.email || "?")}</b>`).join(", ")}` : "";
/** Appointments that take time out of a consultant's day (callbacks, follow-ups, meetings). */
function apptsOf(p) {
  const mine = S.me && lc(p.email) === lc(S.me.email);
  const items = mine ? S.sched || [] : ((HUB.otherSched && HUB.otherSched[lc(p.email)]) || {}).items || [];
  const now = Date.now(), until = now + 60 * 864e5;
  return items.filter((a) => !a.done && ["Callback", "Follow-up", "Meeting"].includes(a.type) && new Date(a.when) >= now - 864e5 && new Date(a.when) <= until).map((a) => a.when);
}
function loadTeamScheds() {
  if (Date.now() - AS.schedAt < 5 * 60000) return;
  AS.schedAt = Date.now();
  const list = asPeople().filter((p) => p.assignable !== false && !isDev(p) && !(S.me && lc(p.email) === lc(S.me.email)));
  Promise.all(list.map((p) => (typeof loadOtherSched === "function" ? loadOtherSched(p.email).catch(() => null) : null))).then(() => { if (S.view === "assign") renderAssign(); });
}
/** Everything the ranking needs, in one go. */
function assignCtx(settings) {
  const s = settings || asCfg(), ps = asPeople();
  const backlog = {}, open = {}, active = {}, history = {}, appts = {}, today = {}, closedDays = {}, received = {}, speed = {};
  const since = Date.now() - 180 * 864e5, fairFrom = Date.now() - (Number(s.fairDays) || 14) * 864e5;
  const med = (a) => { const x = a.slice().sort((p, q) => p - q), m = Math.floor(x.length / 2); return x.length ? Math.round((x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2) * 10) / 10 : null; };
  ps.forEach((p) => { closedDays[lc(p.email)] = casesOf(p).filter((c) => c.closed && c.created && c.closedAt && new Date(c.closedAt) >= since).map((c) => (new Date(c.closedAt) - new Date(c.created)) / 864e5); });
  const pace = ENGINE.measurePace(closedDays);
  ps.forEach((p) => {
    const k = lc(p.email), pf = ({ fast: 0.75, normal: 1, slow: 1.35 }[lc(p.pace)] || (pace.people[k] && pace.people[k].measured ? pace.people[k].factor : 1));
    const mine = casesOf(p), openCases = mine.filter((c) => !c.closed);
    let h = 0;
    openCases.forEach((c) => {
      const dos = devopsOfCase(c.key).map(doById).filter(Boolean);
      h += ENGINE.hoursLeft({ kind: "case", ...c, ageDays: c.created ? ageDays(c.created) : 0, readyToClose: readyToClose(c), waitingDevops: dos.some((d) => !isDoClosed(d)) }, s, pf);
    });
    devopsAll().filter((i) => !isDoClosed(i) && (lc(i.assignedEmail) === k || (!i.assignedEmail && ENGINE.samePerson(i.assignedName, p)))).forEach((i) => { h += ENGINE.hoursLeft({ kind: "devops", remaining: i.remaining }, s, pf); });
    backlog[k] = Math.round(h * 10) / 10;
    open[k] = openCases.length;
    // active support work: exactly what the consultant sees under My work › Active support (cases with us, DevOps items with them,
    // a case and its DevOps item once); not work whose DevOps items are all with the developers
    active[k] = typeof activeSupportCount === "function" ? activeSupportCount(p) : openCases.filter((c) => ENGINE.isSupportWork(devopsOfCase(c.key).map(doById).filter(Boolean).map((d) => ({ state: d.state, closed: isDoClosed(d), assignedEmail: d.assignedEmail })), p.email, s.devopsBackStates || ENGINE.ASSIGN_DEFAULTS.devopsBackStates)).length;
    history[k] = mine.filter((c) => c.client).map((c) => ({ client: c.client, at: c.modified || c.closedAt || c.created || new Date(0).toISOString() }));
    appts[k] = apptsOf(p);
    // new work received lately, in hours (whoever assigned it: the Hub, NetSuite or by hand)
    received[k] = Math.round(mine.filter((c) => c.created && new Date(c.created) >= fairFrom).reduce((a, c) => a + (Number(s.effort[ENGINE.caseDifficulty(c, s.difficultyRules, s.defaultDifficulty).level]) || 6), 0) * 10) / 10;
    // speed: days to close, last 90 days against the 90 before
    const closed = mine.filter((c) => c.closed && c.created && c.closedAt);
    const dd = (c) => (new Date(c.closedAt) - new Date(c.created)) / 864e5, inWin = (c, a, b) => { const t = Date.now() - new Date(c.closedAt); return t >= a * 864e5 && t < b * 864e5; };
    speed[k] = { closed30: closed.filter((c) => inWin(c, 0, 30)).length, med90: med(closed.filter((c) => inWin(c, 0, 90)).map(dd)), medPrev: med(closed.filter((c) => inWin(c, 90, 180)).map(dd)),
      new30: mine.filter((c) => c.created && Date.now() - new Date(c.created) < 30 * 864e5).length };
  });
  (HUB.cfg.allocations || []).forEach((a) => { const k = lc(a.to); if (a.client) (history[k] = history[k] || []).push({ client: a.client, at: a.at }); });
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  (HUB.cfg.allocations || []).filter((a) => new Date(a.at) >= t0).forEach((a) => { today[lc(a.to)] = (today[lc(a.to)] || 0) + 1; });
  const fair = ENGINE.fairShare(ps, received, s);
  return { backlog, open, active, history, appts, today, received, fair: fair.people, fairDays: fair.days, speed, pace: pace.people, teamMedian: pace.team };
}
/* ---------- Override: assign to anyone, whatever their workload or leave ----------
   Switched on with the administrator PIN, for this screen only (manual Assign and Assign all, never the automatic run).
   It switches itself off after 15 minutes, when the Hub is locked, or with the button. */
const OVR_IDLE = 15 * 60000;
function overrideOn() { if (AS.override && (Date.now() - AS.overrideAt > OVR_IDLE || (typeof isUnlocked === "function" && !isUnlocked()))) AS.override = false; return AS.override; }
function overrideCfg() { const s = asCfg(); return overrideOn() ? { ...s, override: true } : s; }
/** Redraw the screens that assign cases (Team › Assign cases and Not assigned). */
function reAssignViews() { renderAssign(); if (S.view === "unas" && typeof renderUnas === "function") renderUnas(); }
const overrideBtn = (id) => `<button type="button" class="btn2 small asovr ${overrideOn() ? "on" : ""}" ${id ? `id="${id}"` : ""} data-as-override aria-pressed="${overrideOn()}" title="Assign to anyone, whatever their workload or leave (needs the administrator PIN)">${overrideOn() ? "⚠ Override: on" : "Override: off"}</button>`;
const overrideNote = () => overrideOn() ? `<div class="banner warn" style="margin:8px 0"><b>Override is on.</b> You can give a case to anyone, also people at their limit or on leave (shown with a warning). It switches off by itself after 15 minutes. <button type="button" class="linkbtn" data-as-override style="font-weight:600">Switch off</button></div>` : "";
function askPin(title, text) {
  return new Promise((resolve) => {
    let d = $("pinDlg");
    if (!d) {
      document.body.insertAdjacentHTML("beforeend", `<dialog id="pinDlg" class="lockdlg" aria-labelledby="pinH"><form method="dialog" class="dlg" style="gap:12px">
        <h1 id="pinH" style="margin:0"></h1><div class="help" id="pinWhat" style="margin:0"></div>
        <label class="field">Administrator PIN<input class="inp" type="password" id="pinPw" autocomplete="current-password"></label>
        <div id="pinMsg" class="banner err" hidden></div>
        <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn2" type="button" id="pinCancel">Cancel</button><button class="btn" type="submit" id="pinGo">Switch on</button></div>
      </form></dialog>`);
      d = $("pinDlg");
    }
    $("pinH").textContent = title; $("pinWhat").innerHTML = text; $("pinMsg").hidden = true; $("pinPw").value = "";
    const form = d.querySelector("form");
    const done = (v) => { form.onsubmit = null; $("pinCancel").onclick = null; try { d.close(); } catch (e) { d.open = false; } resolve(v); };
    $("pinCancel").onclick = () => done(false);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("pinMsg");
      if (Date.now() < LOCK.waitUntil) { msg.hidden = false; msg.textContent = `Too many wrong tries. Wait ${Math.ceil((LOCK.waitUntil - Date.now()) / 1000)} seconds.`; return; }
      let good = false; try { good = await lockVerify($("pinPw").value); } catch (x) { good = false; }
      if (!good) { LOCK.tries++; if (LOCK.tries >= 5) { LOCK.waitUntil = Date.now() + 30000; LOCK.tries = 0; } msg.hidden = false; msg.textContent = "That PIN isn't right."; $("pinPw").select(); return; }
      LOCK.tries = 0; done(true);
    };
    if (d.showModal) d.showModal(); else d.open = true;
    setTimeout(() => $("pinPw").focus(), 30);
  });
}
document.addEventListener("click", async (e) => {
  if (!(e.target.closest && e.target.closest("#asOverride, [data-as-override]"))) return;
  if (overrideOn()) { AS.override = false; banner("info", "Override is off. The Hub follows the limits and leave again."); return reAssignViews(); }
  const ok = await askPin("Override the limits", "With override on you can give a case to <b>any consultant</b>, also when they're at their limit or on leave. It's for this screen only, and switches off by itself after 15 minutes.");
  if (!ok) return;
  AS.override = true; AS.overrideAt = Date.now();
  if (typeof hubLog === "function") hubLog("assign", `Assign override switched on by ${(S.me && (S.me.name || S.me.email)) || "someone"}`);
  reAssignViews();
});
setInterval(() => { if (AS.override === true && Date.now() - AS.overrideAt > OVR_IDLE) { AS.override = false; if (S.view === "unas" || S.view === "assign") reAssignViews(); } }, 30000);

/* ---------- filters on the Not assigned list: Escalated (several), DevOps (yes / no) ---------- */
const escKey = (c) => { const v = String(c.escalatedTo || "").trim(); return v ? v : /escalat/i.test(c.status || "") ? "(escalated, not known to whom)" : "(not escalated)"; };
const asHasDo = (c) => devopsOfCase(c.key).length > 0;
function asFilterOk(c) {
  if ((AS.fEsc || []).length && !AS.fEsc.includes(escKey(c))) return false;
  if (AS.fDo === "yes" && !asHasDo(c)) return false;
  if (AS.fDo === "no" && asHasDo(c)) return false;
  return true;
}
function asFilterBar(all) {
  const opts = [...new Set(all.map((x) => escKey(x.c)))].sort((a, b) => (a[0] === "(") - (b[0] === "(") || a.localeCompare(b));
  const sel = AS.fEsc || [], n = sel.length;
  const label = (k) => (k === "(not escalated)" ? "Not escalated" : k === "(escalated, not known to whom)" ? "Escalated, not known to whom" : `Escalated to ${k}`);
  return `<div class="filters asfilters" style="margin-bottom:10px;align-items:center">
    <details class="asfdrop" ${AS.fOpen ? "open" : ""}><summary class="btn2 small" aria-label="Filter by escalated">Escalated: <b>${n ? n === 1 ? esc(label(sel[0])) : `${n} chosen` : "all"}</b> ▾</summary>
      <div class="asfmenu" role="group" aria-label="Escalated">${opts.map((k) => `<label class="check"><input type="checkbox" class="cb" data-as-fesc="${esc(k)}" ${sel.includes(k) ? "checked" : ""}> ${esc(label(k))} <span class="muted">(${all.filter((x) => escKey(x.c) === k).length})</span></label>`).join("") || '<span class="muted">No cases</span>'}
        ${n ? '<button type="button" class="linkbtn" data-as-fesc-clear>Show all</button>' : ""}</div></details>
    <select class="inp small" data-as-fdo aria-label="Filter by DevOps"><option value="" ${!AS.fDo ? "selected" : ""}>DevOps: all</option><option value="yes" ${AS.fDo === "yes" ? "selected" : ""}>DevOps: yes</option><option value="no" ${AS.fDo === "no" ? "selected" : ""}>DevOps: no</option></select>
    ${n || AS.fDo ? `<span class="muted">${all.filter((x) => asFilterOk(x.c)).length} of ${all.length} shown</span> <button type="button" class="linkbtn" data-as-fclear>Clear filters</button>` : ""}
  </div>`;
}
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.matches && t.matches("[data-as-fesc]")) { const k = t.dataset.asFesc; AS.fEsc = t.checked ? [...new Set([...(AS.fEsc || []), k])] : (AS.fEsc || []).filter((x) => x !== k); store.set("sh.asFEsc", AS.fEsc); AS.fOpen = true; return reAssignViews(); }
  if (t.matches && t.matches("[data-as-fdo]")) { AS.fDo = t.value; store.set("sh.asFDo", AS.fDo); return reAssignViews(); }
});
document.addEventListener("click", (e) => {
  if (e.target.closest && e.target.closest("[data-as-fesc-clear]")) { AS.fEsc = []; store.set("sh.asFEsc", []); return reAssignViews(); }
  if (e.target.closest && e.target.closest("[data-as-fclear]")) { AS.fEsc = []; AS.fDo = ""; store.set("sh.asFEsc", []); store.set("sh.asFDo", ""); return reAssignViews(); }
  if (!(e.target.closest && e.target.closest(".asfdrop"))) AS.fOpen = false;
});

/** Suggestions for every new case, oldest first; each pick counts towards the next. */
function assignPlan(settings) {
  const s = settings || asCfg();
  const list = unassignedCases().map(asCase);
  const ctx = assignCtx(s);
  return { list, ctx, batch: ENGINE.assignBatch(list, asPeople(), ctx, s) };
}

/* ---------- doing it ---------- */
/** Assign one case in NetSuite (or open NetSuite if the connector can't yet), and record it. */
async function assignCaseTo(c, who, how) {
  const k = c.key;
  const fromQueue = (() => { const d = tabCrm(); return (d && d.rows[k] && d.rows[k].assigned) || c.assigned || ""; })();
  if (AS.busy.has(k)) return false;
  AS.busy.add(k);
  try {
    const canWrite = S.demo || (nsLiveNow() && nsCan("assignCase"));
    if (!canWrite) {
      if (how === "auto") throw new Error(nsLiveNow() ? "the NetSuite connector needs updating (version 4) before the Hub can assign cases" : "NetSuite isn't connected in this Hub");
      openLink(caseUrl(c));
    } else {
      if (typeof caseQueueType === "function") caseQueueType(k);   // remember the queue it came from (its type and glow stay)
      await nsAct("assignCase", { caseId: c.nsId || "d" + k, email: who.email });
      const d = tabCrm(); if (d && d.rows[k]) d.rows[k].assigned = who.name;
    }
    const reason = (who.reasons || []).slice(0, 2).join(", ");
    HUB.cfg.allocations = [...(HUB.cfg.allocations || []), { caseKey: k, client: c.client || "", queue: fromQueue || "", to: who.email, toName: who.name, at: new Date().toISOString(), by: how === "auto" ? `${asCfg().runnerName || (S.me && S.me.name) || ""} (automatic)` : (S.me && S.me.name) || "",
      reason, finish: who.finish || "", mode: how, done: canWrite }].slice(-300);
    hubLog("allocate", `Case ${k} ${canWrite ? "assigned" : "to be assigned"} to ${who.name} (${reason})`);
    if (canWrite && asCfg().notifyTeams !== false) asTellOnce(k, c, who, reason, how);
    // on Azure only an administrator can save the shared settings: a consultant taking a case from the team queue just takes it
    if (!S.demo && (typeof HOST === "undefined" || !HOST.on || isUnlocked())) { try { await saveCfg(HUB.cfg, `case ${k} assigned to ${who.name}`); } catch (x) { banner("warn", esc(x.message)); } }
    return canWrite;
  } finally { AS.busy.delete(k); }
}
/* ---------- Teams: tell the consultant a case is now theirs ---------- */
function asTeamsMessage(k, c, who, reason) {
  const ci = caseInfo(k) || c, url = caseUrl(ci || { key: k }), gl = typeof clientGlow === "function" ? clientGlow(ci.client, ci.mails || ci.email, k) : { type: "" };
  const facts = [ci.client, gl.type ? gl.type + " client" : "", ci.product, ci.priority ? "priority " + ci.priority : "", ci.created ? "logged " + (typeof dayDate === "function" ? dayDate(ci.created) : dK(ci.created)) : ""].filter(Boolean);
  return `<p>Hi ${esc(String(who.name || "").split(" ")[0])}, a case has been assigned to you in the AHT Support Hub:</p>
<p><b>CRM ${esc(k)}</b>: ${esc(ci.subject || c.subject || "")}<br>${esc(facts.join(" · "))}</p>
${reason ? `<p>Why you: ${esc(reason)}.${who.finish ? ` Expected done by ${esc(dK(who.finish))}.` : ""}</p>` : ""}
${url ? `<p><a href="${esc(url)}">Open the case in NetSuite</a></p>` : ""}<p>It's on your My day in the Support Hub.</p>`;
}
async function asTellInTeams(k, c, who, reason, how) {
  const rec = (x) => { const a = (HUB.cfg.allocations || []).filter((y) => y.caseKey === k).pop(); if (a) a.teams = x; };
  if (lc(who.email) === asMyEmail()) { rec("own case"); return; }
  if (typeof teamsSendTo !== "function" || !(S.demo || msSignedIn())) { rec("Teams not connected"); AS.teamsWarn = true; return; }
  try { await teamsSendTo(who.email, asTeamsMessage(k, c, who, reason)); rec("sent"); hubLog("teams", `Teams message sent to ${who.name}: case ${k} is theirs`); }
  catch (e) { rec("failed: " + e.message); if (how !== "auto") banner("warn", `Case ${esc(k)} is assigned, but the Teams message to ${esc(who.name)} didn't go: ${esc(e.message)}`); }
}
/* Each case a consultant is told about once (per person): the Hub's own assignments and the watcher below share this. */
const asToldStore = () => store.get("sh.asgTold", null) || {};
function asToldMark(k, email, what) {
  const T = asToldStore(), now = Date.now();
  T[k + "|" + lc(email)] = { at: new Date(now).toISOString(), what: what || "" };
  Object.keys(T).forEach((x) => { if (now - new Date(T[x].at) > 30 * 864e5) delete T[x]; });
  store.set("sh.asgTold", T);
}
const asToldRecently = (k, email) => { const x = asToldStore()[k + "|" + lc(email)]; return !!x && Date.now() - new Date(x.at) < 7 * 864e5; };
/** Tell the consultant in Teams that a case is theirs, once. Not when they took it themselves. */
const asMyEmail = () => lc((S.me && S.me.email) || (typeof dayTaker === "function" && dayTaker() && dayTaker().email) || "");
async function asTellOnce(k, c, who, reason, how) {
  if (!who || !who.email || asToldRecently(k, who.email)) return;
  // they grabbed it, or put it on their own name: no message
  if (lc(who.email) === asMyEmail() || /^grabbed/i.test(reason || "")) { asToldMark(k, who.email, "own case"); return; }
  asToldMark(k, who.email, how);
  return asTellInTeams(k, c, who, reason, how);
}

/* ---------- every new case on a consultant's name: a Teams message ----------
   Cases can also be assigned outside the Hub: in NetSuite by someone, or by NetSuite's own assignment rules.
   One Hub keeps watch (the one that runs automatic assigning or automations, else the administrator's): when a case
   appears on a consultant's name, they get a Teams message, unless the Hub already told them, or they grabbed the case
   or put it on their own name themselves (the NetSuite connector says who assigned it). Changes it sees the first time
   are the starting point; a change waits a few minutes so an assignment made in another Hub is recorded first. */
const AW = { busy: false };
function iAmTeamsWatcher() {
  if (S.demo) return true;
  if (!S.me || !S.me.email) return false;
  const runner = lc(asCfg().runnerHub || (typeof autoCfg === "function" && autoCfg().runnerHub) || "");
  return runner ? runner === lc(S.me.email) : isAdmin();
}
async function asWatchTick() {
  if (AW.busy || !iAmTeamsWatcher()) return;
  const d = tabCrm(); if (!d || !d.rows || !Object.keys(d.rows).length) return;
  const W0 = store.get("sh.asgSeen", null), first = !W0, seen = (W0 && W0.seen) || {}, pend = (W0 && W0.pend) || {};
  const sup = supportPeople(), now = Date.now(), hold = S.demo ? 0 : 5 * 60000;
  const alloc = (k, email) => ((HUB.cfg && HUB.cfg.allocations) || []).some((a) => String(a.caseKey) === String(k) && lc(a.to) === lc(email) && now - new Date(a.at) < 7 * 864e5);
  Object.keys(d.rows).forEach((k) => {
    const c = caseInfo(k);
    const who = c && !c.closed ? sup.find((p) => ENGINE.samePerson(c.assigned, p)) : null, cur = who ? lc(who.email) : "";
    if (!first && cur && seen[k] !== cur && !asToldRecently(k, cur) && !alloc(k, cur)) pend[k] = { to: cur, at: new Date(now).toISOString() };
    if (pend[k] && pend[k].to !== cur) delete pend[k];
    if (c && !c.closed) seen[k] = cur; else delete seen[k];
  });
  Object.keys(seen).forEach((k) => { if (!d.rows[k]) delete seen[k]; });
  store.set("sh.asgSeen", { seen, pend });
  const due = Object.keys(pend).filter((k) => now - new Date(pend[k].at) >= hold).slice(0, 10);
  if (!due.length) return;
  AW.busy = true;
  try {
    if (hold && typeof hubGate === "function") { try { await hubGate(); } catch (e) { /* use what we have */ } }   // assignments other Hubs recorded
    for (const k of due) {
      const P = store.get("sh.asgSeen", null) || { seen: {}, pend: {} }, x = P.pend[k]; if (!x) continue;
      delete P.pend[k]; store.set("sh.asgSeen", P);
      const c = caseInfo(k), who = sup.find((p) => lc(p.email) === x.to);
      if (!c || c.closed || !who || !ENGINE.samePerson(c.assigned, who) || asToldRecently(k, who.email) || alloc(k, who.email)) continue;
      // NetSuite's Security check: ticked for every case on a support consultant's name (also ones assigned in NetSuite)
      if (S.demo || (nsLiveNow() && nsCan("securityCheck"))) { try { await nsAct("securityCheck", { caseId: c.nsId || "d" + k }); } catch (e) { hubLog("allocate", `Couldn't tick the Security check on case ${k}: ${e.message}`); } }
      if (asCfg().notifyTeams === false) { asToldMark(k, who.email, "Teams messages off"); continue; }
      // who put it on their name? (connector version 10: the case's system notes)
      let by = "";
      if ((S.demo || nsLiveNow()) && (S.demo || nsCan("assignedBy"))) { try { const r = await nsAct("assignedBy", { caseId: c.nsId || "d" + k }); by = (r && r.by) || ""; } catch (e) { /* tell them anyway */ } }
      if (by && ENGINE.samePerson(by, who)) { asToldMark(k, who.email, "took it themselves"); hubLog("teams", `No Teams message to ${who.name} for case ${k}: they took it themselves`); continue; }
      await asTellOnce(k, c, who, by ? `${by} assigned it to you in NetSuite` : "", "netsuite");
    }
  } finally { AW.busy = false; }
}
/* ---------- people who are away: their active cases shouldn't wait for them ---------- */
/** Open active-support cases of people on leave now (a whole day, or the rest of today), with who could take each over. */
function awayPlan(s = asCfg()) {
  const now = Date.now(), hr = new Date().getHours() + new Date().getMinutes() / 60;
  const away = people().filter((p) => p.active !== false && p.email && ENGINE.onLeave(p, now) && !(ENGINE.halfDayOn(p, now) === "am" && hr < 13)); // back this afternoon: they can get to it
  if (!away.length || !tabCrm()) return [];
  const ctx = assignCtx(s), back = s.devopsBackStates || ENGINE.ASSIGN_DEFAULTS.devopsBackStates, out = [];
  away.forEach((p) => {
    const others = asPeople().filter((x) => lc(x.email) !== lc(p.email));
    // Active support only (as on My day): not cases whose open DevOps items are all with the developers
    casesOf(p).filter((c) => { if (c.closed) return false; const open = devopsOfCase(c.key).map(doById).filter((d) => d && !isDoClosed(d)); return !(open.length && open.every((d) => !doWithUs(d))); })
      .forEach((c) => {
        const ci = caseInfo(c.key) || c;
        const r = ENGINE.assignBatch([asCase(ci)], others, ctx, s)[0];
        out.push({ c: ci, p, until: (ENGINE.awayOn(p, now) || {}).to || (ENGINE.halfDayOn(p, now) ? "end of today" : ""), why: (ENGINE.awayOn(p, now) || {}).kind === "project" ? "Project / other" : "Leave", pick: r && r.pick, ranked: (r && r.ranked) || [] });
      });
  });
  return out.sort((a, b) => (!!b.c.prioClient - !!a.c.prioClient) || String(a.c.modified || "").localeCompare(String(b.c.modified || "")));
}
/** "Give it to" on Away today: every support person, not only the ones the Hub would pick.
    First those with room (best first, with their score), then everyone else with the reason the Hub wouldn't pick them. */
function awayChoices(x) {
  const ok = x.ranked.filter((r) => !r.excluded), no = x.ranked.filter((r) => r.excluded);
  const seen = new Set(x.ranked.map((r) => lc(r.email)));
  const rest = (typeof supportPeople === "function" ? supportPeople() : people()).filter((p) => p.email && p.active !== false && lc(p.email) !== lc(x.p.email) && !seen.has(lc(p.email)));
  const pick = x.pick ? lc(x.pick.email) : "";
  return `${ok.length ? `<optgroup label="Have room (best first)">${ok.map((r) => `<option value="${esc(r.email)}" ${lc(r.email) === pick ? "selected" : ""}>${esc(r.name)} – ${r.score}</option>`).join("")}</optgroup>` : ""}
    <optgroup label="Everyone else">${[...no.filter((r) => lc(r.email) !== lc(x.p.email)).map((r) => `<option value="${esc(r.email)}" data-why="${esc(r.why || "")}">${esc(r.name)} – ${esc(String(r.why || "not suggested").slice(0, 60))}</option>`), ...rest.map((p) => `<option value="${esc(p.email)}" data-why="doesn't get cases automatically">${esc(p.name)} – doesn't get cases automatically</option>`)].join("")}</optgroup>`;
}
function awayCountBadge(n) { const b = $("awayCount"); if (b) { b.textContent = n; b.hidden = !n; } }
function renderAway() {
  const box = $("asAway"); if (!box) return;
  const list = awayPlan();
  awayCountBadge(list.length);
  const now = Date.now(), away = people().filter((p) => p.active !== false && p.email && !isDev(p) && ENGINE.onLeave(p, now));
  const per = new Map(); list.forEach((x) => per.set(x.p.email, (per.get(x.p.email) || 0) + 1));
  box.innerHTML = `<div class="sechead"><h2 id="awayH">Away today: their active support cases need someone <span class="wcount">${list.length}</span></h2></div>
    <p class="help" style="margin-top:0">Support staff on leave or on a project today, and their <b>active support</b> cases (the case is with us, as on My day). Cases whose DevOps items are all with the developers aren't listed: they wait for development either way. Give each case to someone else, or leave it if it can wait.</p>
    ${away.length ? `<div class="ownerstrip" style="margin-bottom:6px">${away.map((p) => { const a = ENGINE.awayOn(p, now) || {}, until = a.to || (ENGINE.halfDayOn(p, now) ? "end of today" : "");
      return `<span class="chip"><b>${esc(p.name)}</b> ${esc(a.kind === "project" ? "project / other" : ENGINE.halfDayOn(p, now) ? "half day" : "leave")}${until ? ` until ${esc(/^\d{4}/.test(until) ? dK(until) : until)}` : ""} · ${plural(per.get(p.email) || 0, "case")}</span>`; }).join("")}</div>` : ""}
    ${!list.length ? `<div class="empty" style="padding:18px">${away.length ? "Nobody's active support cases are waiting: nothing to reassign." : "Nobody in support is away today."}</div>` : ""}
    ${list.map((x) => `<div class="drow asrow"><span class="bar amber" aria-hidden="true"></span>
      <div class="main"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">${refsHtml({ caseKey: x.c.key })}<span class="t">${esc(x.c.subject || "")}</span></div>
        <span class="m">With <b>${esc(x.p.name)}</b>, away (${esc((x.why || "Leave").toLowerCase())})${x.until ? ` until ${esc(/^\d{4}/.test(x.until) ? dK(x.until) : x.until)}` : ""} · ${esc(x.c.client || "")}${x.c.modified ? ` · updated ${esc(ago(new Date(x.c.modified)))}` : ""}</span></div>
      <span class="why" style="flex-basis:300px">${x.pick ? `<span>Could go to <b>${esc(x.pick.name)}</b> ${esc(String(x.pick.score))}/100</span><span class="muted" style="display:block">${esc((x.pick.reasons || []).slice(0, 2).join(" · "))}</span>` : `<span style="color:var(--amber)">Nobody has room right now</span>`}</span>
      <span class="act" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><label class="sr" for="aw-${esc(x.c.key)}">Give it to</label><select class="inp small" id="aw-${esc(x.c.key)}" style="max-width:300px">${awayChoices(x)}</select>
        <button type="button" class="btn2 small" data-as-reassign="${esc(x.c.key)}" ${!AS.busy.has(x.c.key) ? "" : "disabled"}>${AS.busy.has(x.c.key) ? "Reassigning…" : "Reassign"}</button></span></div>`).join("")}`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("[data-as-reassign]"); if (!b) return;
  const k = b.dataset.asReassign, x = awayPlan().find((y) => y.c.key === k); if (!x) return;
  const sel = document.getElementById("aw-" + k), em = sel && sel.value; if (!em) return;
  const r = x.ranked.find((y) => lc(y.email) === lc(em)), p = people().find((y) => lc(y.email) === lc(em));
  const who = r ? { ...r } : p ? { email: p.email, name: p.name, reasons: [] } : null; if (!who) return;
  // someone the Hub wouldn't pick (at their limit, away, not in the rotation): the administrator decides, after a check
  const why = r && r.excluded ? r.why : !r ? "doesn't get cases automatically" : "";
  if (why && !confirm(`${who.name}: ${why}.\n\nGive case ${k} to ${who.name} anyway?`)) return;
  b.disabled = true; b.textContent = "Reassigning…";
  try { const ok = await assignCaseTo(x.c, { ...who, reasons: [`${x.p.name} is away`, ...(who.reasons || [])] }, "manual"); banner("info", ok ? `Case ${esc(k)} is now with ${esc(who.name)} while ${esc(x.p.name)} is away.` : `Case ${esc(k)} opened in NetSuite: set <b>Assigned To</b> to ${esc(who.name)}.`); }
  catch (err) { banner("err", `Couldn't reassign case ${esc(k)}: ${esc(err.message)}`); }
  renderAssign();
});
/** Automatic mode: runs in the Hub of the administrator who switched it on. */
async function assignTick() {
  const s = asCfg();
  if (!isAdmin() || s.mode !== "auto" || !iAmAssignRunner() || AS.running) return;
  if (!S.demo && !(nsLiveNow() && nsCan("assignCase"))) { AS.err = nsLiveNow() ? "Waiting for the NetSuite connector update (version 4)." : "Waiting for NetSuite to connect in this Hub."; return; }
  AS.running = true; AS.err = "";
  try {
    loadTeamScheds();
    const { batch } = assignPlan(s), grace = (Number(s.graceMinutes) || 0) * 60000;
    let n = 0;
    for (const x of batch) {
      if (n >= 10) break;
      const c = x.c, k = c.key;
      if (!x.pick || (AS.tried[k] && Date.now() - AS.tried[k] < 30 * 60000)) continue;
      if (grace && !c.prioClient && c.created && Date.now() - new Date(c.created) < grace) continue;          // priority clients: straight away
      if (typeof exclusionFor === "function" && exclusionFor({ caseKey: k })) continue;
      AS.tried[k] = Date.now();
      try { await assignCaseTo(c, x.pick, "auto"); n++; }
      catch (e) { AS.err = `Case ${k}: ${e.message}`; hubLog("allocate", `Couldn't assign case ${k}: ${e.message}`); }
    }
    AS.last = new Date().toISOString();
  } finally { AS.running = false; if (S.view === "assign") renderAssign(); }
}

/* ---------- screen ---------- */
const dK = (k) => (k ? new Date(k + "T09:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : "—");
function renderAssign() { renderAssignMain(); try { renderAway(); } catch (e) { /* never block the list */ } }
function renderAssignMain() {
  if (!$("vAssign")) return;
  hubPrepare && hubPrepare();
  loadTeamScheds();
  const s = asCfg();
  { const ob = $("asOverride"), on = overrideOn(); if (ob) { ob.textContent = on ? "⚠ Override: on" : "Override: off"; ob.setAttribute("aria-pressed", String(on)); ob.classList.toggle("on", on); } }
  $("asMode").innerHTML = `<div class="seg" role="group" aria-label="Auto-assign mode">${[["off", "Off"], ["suggest", "Suggest"], ["auto", "Automatic"]].map(([v, l]) => `<button type="button" data-as-mode="${v}" aria-pressed="${s.mode === v}">${l}</button>`).join("")}</div>`;
  if (s.notifyTeams !== false && !S.demo && typeof msSignedIn === "function" && !msSignedIn()) $("asMode").insertAdjacentHTML("beforeend", `<div class="banner warn" style="margin-top:8px">Consultants should get a Teams message when a case is assigned to them, but Teams isn't connected in this Hub. Connect it under <b>Team › Teams reminders</b> (or switch the message off under Set up › Working time).</div>`);
  const nsOk = S.demo || (nsLiveNow() && nsCan("assignCase"));
  const runner = s.runnerName || s.runnerHub;
  const why = assignWhyNot();
  $("asHelp").innerHTML = (overrideOn() ? `<div class="banner warn" style="margin-bottom:8px"><b>Override is on.</b> You can give a case to anyone, also people at their limit or on leave (shown with a warning). It switches off by itself after 15 minutes. <button type="button" class="linkbtn" data-as-override style="font-weight:600">Switch off</button></div>` : "") + (why && tabCrm() && s.mode !== "off" ? `<div class="banner warn" style="margin-bottom:8px">${why}</div>` : "") + (!tabCrm() ? "No NetSuite cases yet. Go to <b>CRM Cases</b> and click <b>Go live</b>."
    : s.mode === "off" ? "Auto-assign is off. Choose <b>Suggest</b> to see who should take each new case, or <b>Automatic</b> to let the Hub assign them."
    : s.mode === "suggest" ? `The Hub suggests who should take each new case and why. Click <b>Assign</b> to give it to them${nsOk ? " in NetSuite" : " (opens the case in NetSuite until the connector is updated)"}.`
    : `<b>Automatic:</b> new cases are assigned in NetSuite ${S.demo ? "" : `as <b>${esc(runner || "the administrator")}</b>, from their Hub while it is open`}, ${Number(s.graceMinutes) ? `${s.graceMinutes} minutes after they arrive` : "as soon as they arrive"}. Cases marked <b>No automation</b> are left for you.${!iAmAssignRunner() ? ` <span class="muted">This runs in ${esc(runner)}'s Hub, not this one.</span>` : ""}${AS.err ? `<div class="banner warn" style="margin-top:8px">${esc(AS.err)}</div>` : ""}`);
  if (s.mode === "off" || !tabCrm()) { $("asList").innerHTML = ""; }
  else {
    const allBatch = assignPlan(overrideOn() ? { ...s, override: true } : s).batch.slice().sort((a, b) => (!!b.c.prioClient - !!a.c.prioClient) || (ENGINE.queueRank(a.c) - ENGINE.queueRank(b.c)) || byAge(a, b));
    const batch = allBatch.filter((x) => asFilterOk(x.c));
    const recent = new Map((HUB.cfg.allocations || []).map((a) => [a.caseKey, a]));
    const nPrio = batch.filter((x) => x.c.prioClient).length, nWait = batch.filter((x) => !x.pick).length, nGo = batch.filter((x) => x.pick).length;
    const tile = (n, l, cls, help) => `<div class="astile ${cls || ""}" title="${esc(help || "")}"><b>${n}</b><span>${esc(l)}</span></div>`;
    $("asList").innerHTML = (allBatch.length ? asFilterBar(allBatch) : "") + (batch.length ? `<div class="astiles">${tile(batch.length, "waiting for an owner")}${tile(nPrio, "priority clients", nPrio ? "prio" : "", "They jump the queue and are assigned first")}${tile(nGo, "have a suggestion", "ok")}${tile(nWait, "nobody has room", nWait ? "warn" : "", "Everyone who could take them is at a limit or on leave")}
      <span class="spacer"></span><button type="button" class="btn" data-as-all ${nGo ? "" : "disabled"}>Assign all ${AS.fEsc.length || AS.fDo ? "shown " : ""}as suggested (${nGo})</button></div>` : "")
      + (batch.map((x) => {
        const c = x.c, best = x.pick, done = recent.get(c.key), excl = typeof exclusionFor === "function" ? exclusionFor({ caseKey: c.key }) : null;
        const tag = { Easy: "green", Medium: "blue", Hard: "red" }[x.difficulty.level];
        const gl = typeof clientGlow === "function" ? clientGlow(c.client, c.mails || c.email, c.key) : { colour: "" };
        return `<div class="drow asrow ${c.prioClient ? "asprio" : ""}${gl.colour ? ` wkglow glow-${gl.colour}` : ""}">
        <span class="bar ${c.prioClient ? "red" : c.strategic ? "amber" : "blue"}" aria-hidden="true"></span>
        <div class="main"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">${c.prioClient ? `<span class="pill red" title="Matched ${esc(c.keyRule.hit)}">★ Priority client</span>` : ""}${gl.colour ? `<span class="stratbadge glow-${gl.colour}">★ ${esc(gl.type)} customer</span>` : ""}${refsHtml({ caseKey: c.key })}<span class="t">${esc(c.subject || "")}</span></div>
          ${c.subjectRule ? `<span class="m">Subject has "<b>${esc(c.subjectRule.hit)}</b>": ${c.subjectRule.mode === "prefer" ? "preferably" : "only"} for ${esc(c.subjectRule.names.join(", "))}</span>` : ""}
          ${c.keyRule && !c.prioClient ? `<span class="m">Client rule (${esc(c.keyRule.hit)}): ${esc((c.keyRule.people || []).map(nameOf).join(", "))}</span>` : ""}
          <span class="m">${caseAgeHtml(c)} ${caseEscHtml(c)}</span><span class="m">${[c.client, c.strategic ? "Strategic" : c.clientType, c.product, c.category].filter(Boolean).map(esc).join(" · ")}</span>
          ${devopsCreatedLine(c) ? `<span class="m">${devopsCreatedLine(c)}</span>` : ""}
          <span class="m"><span class="pill ${tag}" title="${esc(x.difficulty.why)}">${x.difficulty.level}</span> about ${esc(String(s.effort[x.difficulty.level]))}h of work · target ${x.targetDays} working days${excl ? ' · <b>No automation</b>' : ""}</span></div>
        <span class="why" style="flex-basis:320px">${best ? `<span>Suggested: <b style="color:var(--ink)">${esc(best.name)}</b> <span class="muted" title="Match score out of 100">${best.score}/100</span></span><span style="display:block;font-weight:400">${esc(best.reasons.slice(0, 5).join(" · "))}</span>${best.warnings.length ? `<span style="display:block;color:var(--amber)">${esc(best.warnings.join(" · "))}</span>` : ""}` : `<span style="color:var(--amber)"><b>Waiting:</b> ${esc(x.waitWhy || "Nobody available")}</span>`}
          ${done ? `<span style="display:block;color:var(--green)">${done.done ? "Assigned" : "Sent to NetSuite for"} ${esc(done.toName)} ${esc(ago(new Date(done.at)))}</span>` : ""}
          <button type="button" class="linkbtn" data-as-why="${esc(c.key)}" aria-expanded="${AS.why.has(c.key)}">${AS.why.has(c.key) ? "Hide the comparison" : "Why? Compare everyone"}</button></span>
        <span class="acts"><label class="sr" for="as-${esc(c.key)}">Assign to</label><select class="inp small" id="as-${esc(c.key)}" data-as-pick="${esc(c.key)}">${x.ranked.map((r) => `<option value="${esc(r.email)}" ${best && r.email === best.email ? "selected" : ""} ${r.excluded && !r.full && !overrideOn() ? "disabled" : ""}>${esc(r.name)}${r.excluded ? ` – ${esc(r.why || "busy")}` : ` – ${r.score}`}</option>`).join("")}</select>
          <button type="button" class="btn small" data-as-go="${esc(c.key)}" ${AS.busy.has(c.key) ? "disabled" : ""}>${AS.busy.has(c.key) ? "Assigning…" : "Assign"}</button></span>
        ${AS.why.has(c.key) ? whyTable(x, s) : ""}
      </div>`;
      }).join("") || `<div class="empty">${allBatch.length ? "No cases match these filters." : "No new cases waiting for an owner."}</div>`);
  }
  renderCapacity(s);
  renderAssignSetup();
  $("asLog").innerHTML = (HUB.cfg.allocations || []).slice(-15).reverse().map((a) => `${esc(shortDT(a.at))} · ${refNum ? refNum("crm", a.caseKey) : esc(a.caseKey)} → <b>${esc(a.toName)}</b>${a.reason ? ` (${esc(a.reason)})` : ""}${a.finish ? `, done by ${esc(dK(a.finish))}` : ""} · ${esc(a.by || "")}${a.done === false ? ' <span class="muted">opened in NetSuite</span>' : ""}`).join("<br>") || "Nothing assigned yet.";
}
function whyTable(x, s) {
  const F = ENGINE.ASSIGN_FACTORS.filter(([f]) => Number(s.weights[f]) > 0);
  return `<div class="tablebox" style="flex-basis:100%;margin-top:8px"><table class="astable"><thead><tr><th>Consultant</th><th>Score</th>${F.map(([, l]) => `<th title="${esc(l)}">${esc(l)}</th>`).join("")}<th>Start → done</th><th>Notes</th></tr></thead><tbody>
    ${x.ranked.map((r) => `<tr class="${r.excluded ? "muted" : ""}"><td class="nowrap"><b>${esc(r.name)}</b> <span class="muted">${esc(r.seniority)}</span></td><td>${r.excluded ? "—" : r.score}</td>
      ${F.map(([f]) => `<td>${r.parts && r.parts[f] !== undefined ? `<span class="asbar" style="--v:${Math.round(r.parts[f] * 100)}%"></span>` : ""}</td>`).join("")}
      <td class="nowrap">${r.finish ? `${esc(dK(r.start))} → ${esc(dK(r.finish))}` : "—"}</td>
      <td style="min-width:220px">${esc([r.why, ...(r.warnings || [])].filter(Boolean).join(" · "))}</td></tr>`).join("")}</tbody></table></div>`;
}
function renderCapacity(s) {
  const ctx = assignCtx(s);
  const fairTag = (f) => !f || !f.expected ? '<span class="muted">—</span>' : `<span class="pill ${f.ratio > 1.3 ? "warn" : f.ratio < 0.7 ? "blue" : "ok"}" title="${f.received}h received, ${f.expected}h would be their share">${Math.round(f.ratio * 100)}%</span>`;
  const rows = asPeople().filter((p) => p.assignable !== false && !isDev(p)).map((p) => {
    const k = lc(p.email), pace = ctx.pace[k] || {}, pf = ({ fast: 0.75, normal: 1, slow: 1.35 }[lc(p.pace)] || (pace.measured ? pace.factor : 1));
    const plan = ENGINE.finishPlan(p, ctx.backlog[k] || 0, 1, s, ctx.appts[k] || []);
    const nh = hdUpcoming(p.halfDays)[0];
    const na = ENGINE.nextAway(p);
    const leave = onLeaveNow(p) ? (ENGINE.halfDayOn(p, Date.now()) ? "Half day off now" : (ENGINE.awayOn(p, Date.now()) || {}).kind === "project" ? "On a project now" : "On leave now") : na ? `${na.kind === "project" ? "Project" : "Leave"} ${dK(na.from)}${na.to && na.to !== na.from ? " – " + dK(na.to) : ""}` : nh ? `Half day off: ${hdLabel(nh)}` : "";
    const wk = (ctx.appts[k] || []).filter((a) => new Date(a) < Date.now() + 7 * 864e5).length;
    const sp = ctx.speed[k] || {}, f = ctx.fair[k];
    const trend = sp.med90 != null && sp.medPrev != null ? (sp.med90 < sp.medPrev * 0.9 ? ' <span style="color:var(--green)" title="Faster than the 3 months before">▲ faster</span>' : sp.med90 > sp.medPrev * 1.1 ? ' <span style="color:var(--amber)" title="Slower than the 3 months before">▼ slower</span>' : ' <span class="muted">steady</span>') : "";
    return `<tr><td class="nowrap"><b>${esc(p.name)}</b> <span class="muted">${esc(p.seniority || "Mid")}</span></td>
      <td class="nowrap">${(() => { const n = ctx.active[k] || 0, m = Number(p.maxActive) || Number(s.maxActive) || 0; return `<span class="pill ${m && n >= m ? "warn" : "ok"}" title="${m && n >= m ? "At their limit: gets no new cases" : ""}">${n}${m ? ` / ${m}` : ""}</span>`; })()}</td>
      <td>${ctx.open[k] || 0}</td><td class="nowrap">${ctx.backlog[k] || 0}h <span class="muted">(${plan.backlogDays} days)</span></td>
      <td class="nowrap">${plan.start ? dK(plan.start) : "—"}</td>
      <td class="nowrap">${f ? `${f.received}h` : "—"} ${fairTag(f)}</td>
      <td class="nowrap">${sp.new30 || 0} new · ${sp.closed30 || 0} closed</td>
      <td class="nowrap">${sp.med90 != null ? `${sp.med90} days` : '<span class="muted">—</span>'}${trend}</td>
      <td class="nowrap">${pf < 0.95 ? "Fast" : pf > 1.1 ? "Slower" : "Normal"} <span class="muted">${p.pace ? "(set)" : pace.measured ? `(measured)` : "(not enough history)"}</span></td>
      <td>${wk}</td><td>${esc(leave)}</td></tr>`;
  });
  $("asCap").innerHTML = rows.join("") || '<tr><td colspan="11" class="empty">Nobody can be assigned cases yet. Add people under Settings › People &amp; access.</td></tr>';
  const fs = Object.values(ctx.fair).filter((f) => f.expected > 0);
  const over = asPeople().filter((p) => ctx.fair[lc(p.email)] && ctx.fair[lc(p.email)].expected > 0 && ctx.fair[lc(p.email)].ratio > 1.3).map((p) => p.name);
  const under = asPeople().filter((p) => ctx.fair[lc(p.email)] && ctx.fair[lc(p.email)].expected > 0 && ctx.fair[lc(p.email)].ratio < 0.7).map((p) => p.name);
  $("asCapSum").innerHTML = !fs.length ? `No new cases in the last ${ctx.fairDays} days yet.`
    : `Last ${ctx.fairDays} days: ${over.length || under.length ? [over.length ? `<b>${esc(over.join(", "))}</b> got more than their share` : "", under.length ? `<b>${esc(under.join(", "))}</b> got less` : ""].filter(Boolean).join("; ") + ". New cases lean towards whoever is under their share." : "new work was shared out fairly."}${ctx.teamMedian != null ? ` Team median time to close: <b>${Math.round(ctx.teamMedian * 10) / 10} days</b>.` : ""}`;
}
const onLeaveNow = (p) => ENGINE.onLeave(p);

/* ---------- setup ---------- */
const AS_DAYN = { 0: "Sun", 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat" };
const asDaysText = (wd) => { const d = (wd && wd.length ? wd : ["1", "2", "3", "4", "5"]).map(String); return d.join() === "1,2,3,4,5" || d.slice().sort().join() === "1,2,3,4,5" ? "Mon–Fri" : [1, 2, 3, 4, 5, 6, 0].filter((x) => d.includes(String(x))).map((x) => AS_DAYN[x]).join(", ") || "no days"; };
const AS_TABS = [["team", "Who gets cases"], ["limits", "Limits"], ["clients", "Clients & their consultants"], ["subject", "Subject rules"], ["weights", "What matters most"], ["size", "Case size"], ["time", "Working time"]];
AS.tab = store.get("sh.asTab", "team"); AS.openP = new Set();
function asDraftNew() {
  const s = JSON.parse(JSON.stringify({ ...ENGINE.ASSIGN_DEFAULTS, ...asCfg() }));
  s.subjectRules = (s.subjectRules || []).map((r) => ({ words: [...(r.words || [])], people: [...(r.people || [])], mode: r.mode === "prefer" ? "prefer" : "only" }));
  s.categoryRules = (s.categoryRules || []).map((r) => ({ categories: [...(r.categories || [])], people: [...(r.people || [])], mode: r.mode === "prefer" ? "prefer" : "only" }));
  s.devopsBackStates = [...(s.devopsBackStates || ENGINE.ASSIGN_DEFAULTS.devopsBackStates)];
  s.queueList = ENGINE.listOf(s.queueNames);
  const clientRules = ((HUB.cfg && HUB.cfg.clientRules) || []).map((r) => ({ match: Array.isArray(r.match) && r.match.length ? [...r.match] : r.client ? [r.client] : [], people: (r.people || []).filter(Boolean), mode: r.mode === "prefer" ? "prefer" : "always", priority: !!r.priority }));
  const ctEm = (HUB.cfg && HUB.cfg.clientTypeEmails) || {};
  const clientTypes = Object.entries((HUB.cfg && HUB.cfg.clientTypes) || {}).map(([client, type]) => ({ client: client.startsWith(EMAIL_ONLY) ? "" : client, type, emails: (ctEm[client] || []).join(", ") }));
  const typeGlow = { ...TYPE_GLOW_DEFAULT, ...((HUB.cfg && HUB.cfg.typeGlow) || {}) };
  const queueTypes = ((HUB.cfg && HUB.cfg.queueTypes) || []).map((q) => ({ assigned: q.assigned || "", type: q.type || "" }));
  const profileTypes = ((HUB.cfg && HUB.cfg.profileTypes) || []).map((q) => ({ profile: q.profile || "", type: q.type || "" }));
  return { s, clientRules, clientTypes, typeGlow, queueTypes, profileTypes, people: people().filter((p) => !isDev(p)).map((p) => ({ email: p.email, name: p.name, active: p.active !== false, assignable: p.assignable !== false, seniority: p.seniority || "Mid", pace: p.pace || "auto", hoursPerDay: p.hoursPerDay || "", maxActive: p.maxActive || "", products: ENGINE.listOf(p.products), categories: ENGINE.listOf(p.categories), clientTypes: ENGINE.listOf(p.clientTypes), workDays: ENGINE.listOf(p.workDays), leaveNote: p.leaveNote || "", away: rgUpcoming(ENGINE.awayRanges(p)), strategic: !!p.strategic, leaveFrom: p.leaveFrom || "", leaveTo: p.leaveTo || "", halfDays: hdUpcoming(p.halfDays) })) };
}
/** One line per tab: what's set, so the administrator sees it all without opening each tab. */
function asTabSummary(d, tab) {
  const s = d.s, on = d.people.filter((p) => p.active && p.assignable).length;
  return { team: `${on} of ${d.people.filter((p) => p.active).length} people get cases${(s.categoryRules || []).length ? ` · ${s.categoryRules.length} category rule${s.categoryRules.length === 1 ? "" : "s"}` : ""}`,
    limits: `${Number(s.maxActive) ? `Max ${s.maxActive} active support cases` : "No case limit"}${Number(s.maxPerDay) ? ` · ${s.maxPerDay} a day` : ""}${Number(s.maxBacklogDays) ? ` · ${s.maxBacklogDays} days of work` : ""}`,
    clients: `${d.clientRules.length} client${d.clientRules.length === 1 ? "" : "s"} · ${d.clientRules.filter((r) => r.priority).length} jump the queue`,
    subject: `${s.subjectRules.length} rule${s.subjectRules.length === 1 ? "" : "s"}`,
    weights: (Object.entries(ENGINE.ASSIGN_PRESETS).find(([, p]) => Object.keys(p.w).every((f) => Number(p.w[f]) === Number(s.weights[f]))) || [null, { label: "Custom" }])[1].label,
    size: `${(s.difficultyRules || []).length} difficulty rule${(s.difficultyRules || []).length === 1 ? "" : "s"}`,
    time: `${Number(s.hoursPerDay) || 6}h a day · ${s.queueList.length} "not assigned" name${s.queueList.length === 1 ? "" : "s"}` }[tab];
}
function renderAssignSetup() {
  const box = $("asSetup"); if (!box) return;
  $("asSetupBtn").setAttribute("aria-expanded", String(AS.open));
  $("asSetupBtn").textContent = AS.open ? "Close setup" : "Set up";
  box.hidden = !AS.open;
  if (!AS.open) return;
  if (!AS.draft) AS.draft = asDraftNew();
  const d = AS.draft, s = d.s, tab = AS_TABS.some(([k]) => k === AS.tab) ? AS.tab : "team";
  const sel = (val, opts, attrs = "") => `<select class="inp small" ${attrs}>${opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? "selected" : ""}>${esc(l)}</option>`; }).join("")}</select>`;
  const chk = (k, label, help) => `<label class="ascheck"><input type="checkbox" data-as-s="${k}" ${s[k] ? "checked" : ""}> <span><b>${label}</b>${help ? `<span class="muted" style="display:block;font-weight:400">${help}</span>` : ""}</span></label>`;
  const num = (k, label, help, min, max, step = 1) => `<label class="asnum"><b>${label}</b><input class="inp small" type="number" min="${min}" max="${max}" step="${step}" data-as-s="${k}" value="${esc(s[k] === undefined ? "" : s[k])}"><span class="muted">${help}</span></label>`;
  const ctx = assignCtx(s);
  const clients = [...new Set(Object.values((tabCrm() && tabCrm().rows) || {}).map((r) => r.client).filter(Boolean))].sort();
  const doStates = [...new Set([...devopsAll().map((x) => x.state).filter(Boolean), ...ENGINE.ASSIGN_DEFAULTS.devopsBackStates])].sort();
  let body = "";
  if (tab === "team") body = `<p class="help">Tick who gets new cases. Click a person to set how they get cases. <b>Max active</b> is the most active support cases that person may have; leave it empty to use the team limit (${Number(s.maxActive) || "none"}, under Limits). Pace "Auto" is measured from how fast they closed cases over the last 6 months.</p>
    <div class="asppl">${d.people.map((p, i) => {
      const n = ctx.active[lc(p.email)] || 0, m = Number(p.maxActive) || Number(s.maxActive) || 0, open = AS.openP.has(i);
      const nh = hdUpcoming(p.halfDays)[0];
      const na = ENGINE.nextAway({ away: p.away });
      const away = ENGINE.onLeave({ ...p, leaveFrom: "", leaveTo: "", away: p.away }) ? (ENGINE.awayOn({ away: p.away }, Date.now()) || {}).kind === "project" ? "On a project now" : "Away now" : na ? `${na.kind === "project" ? "Project" : "Leave"} ${dK(na.from)}${na.to && na.to !== na.from ? " – " + dK(na.to) : ""}` : nh ? `Half day off: ${hdLabel(nh)}` : "";
      const sum = [p.seniority, p.pace === "auto" ? "" : `${p.pace} pace`, p.products.slice(0, 2).join(", "), p.strategic ? "Strategic clients" : "", away].filter(Boolean);
      return `<article class="aspcard ${p.active ? "" : "off"} ${open ? "open" : ""}">
        <div class="asphead"><label class="check" title="Gets new cases"><input type="checkbox" data-as-p="${i}" data-k="assignable" ${p.assignable ? "checked" : ""} aria-label="${esc(p.name)} gets cases"></label>
          <button type="button" class="asptoggle" data-as-popen="${i}" aria-expanded="${open}"><b>${esc(p.name)}</b>${p.active ? "" : ' <span class="muted">(inactive)</span>'}
            <span class="pill ${m && n >= m ? "warn" : "ok"}" title="Active support cases${m ? " / limit" : ""}">${n}${m ? ` / ${m}` : ""}</span>
            <span class="aspsum">${sum.map((x) => `<span class="pchip">${esc(x)}</span>`).join("")}</span><span class="pchev" aria-hidden="true">${open ? "▴" : "▾"}</span></button></div>
        ${open ? `<div class="aspbody">
          <div class="aspgrid">
            <label class="field">Max active cases<input class="inp small" type="number" min="0" max="200" data-as-p="${i}" data-k="maxActive" value="${esc(p.maxActive)}" placeholder="Team: ${esc(Number(s.maxActive) || "no limit")}"></label>
            <label class="field">Seniority${sel(p.seniority, ["Junior", "Mid", "Senior"], `data-as-p="${i}" data-k="seniority"`)}</label>
            <label class="field">Pace${sel(p.pace, [["auto", "Auto (measured)"], ["fast", "Fast"], ["normal", "Normal"], ["slow", "Slow"]], `data-as-p="${i}" data-k="pace"`)}</label>
            <label class="field">Case hours a day<input class="inp small" type="number" min="0" max="12" step="0.5" data-as-p="${i}" data-k="hoursPerDay" value="${esc(p.hoursPerDay)}" placeholder="Team: ${Number(s.hoursPerDay) || 6}"></label>
            <label class="ascheck" style="align-self:end"><input type="checkbox" data-as-p="${i}" data-k="strategic" ${p.strategic ? "checked" : ""}> <span><b>Trusted with strategic clients</b></span></label>
          </div>
          <div class="aspgrid wide">
            <div class="field"><span>Products</span>${chipField(`p${i}-products`, p.products, { label: `${p.name}: products`, placeholder: "e.g. Payroll", list: [...new Set(Object.values((tabCrm() && tabCrm().rows) || {}).map((r) => r.product).filter(Boolean))], onChange: (v) => { p.products = v; } })}</div>
            <div class="field"><span>Case categories</span>${chipField(`p${i}-cats`, p.categories, { label: `${p.name}: categories`, placeholder: "e.g. Payslips", list: [...new Set(Object.values((tabCrm() && tabCrm().rows) || {}).map((r) => r.category).filter(Boolean))], onChange: (v) => { p.categories = v; } })}</div>
            <div class="field"><span>Client types</span>${chipField(`p${i}-ctypes`, p.clientTypes, { label: `${p.name}: client types`, placeholder: "e.g. Dealer", list: [...new Set(d.clientTypes.map((x) => x.type).concat(["Project", "Strategic", "Dealer", "Corporate", "Standard"]))], onChange: (v) => { p.clientTypes = v; } })}</div>
          </div>
          <h4 class="asph4">Away <span class="muted" style="font-weight:400">· works ${esc(asDaysText(p.workDays))} (working days are set in Settings). No cases are given to them on these days.</span></h4>
          ${rangeField(`as${i}-leave`, p.away.filter((r) => r.kind !== "project"), (v) => { p.away = [...v.map((r) => ({ ...r, kind: "leave" })), ...p.away.filter((r) => r.kind === "project")]; }, "Leave", "e.g. Annual leave")}
          ${rangeField(`as${i}-proj`, p.away.filter((r) => r.kind === "project"), (v) => { p.away = [...p.away.filter((r) => r.kind !== "project"), ...v.map((r) => ({ ...r, kind: "project" }))]; }, "Project / Other", "e.g. Client go-live project")}
          ${halfDayField(`as${i}-half`, p.halfDays, (v) => { p.halfDays = v; }, "Half days off")}
        </div>` : ""}
      </article>`; }).join("")}</div>`;
  if (tab === "team") {
    const cats = [...new Set(Object.values((tabCrm() || { rows: {} }).rows).flatMap((r) => [r.category, r.subcategory]).concat(Object.keys((tabCrm() || { rows: {} }).rows).map((k) => { const c = caseInfo(k); return c ? c.category : ""; })).filter(Boolean))].sort();
    body += `<h4 style="margin:24px 0 4px">Only these people for a category</h4>
    <p class="help" style="margin-top:0">Cases of a category (or sub category) go only to the people named, in that order, or to them first. <b>Only these people</b>: nobody else is suggested or given the case; it waits until one of them has room. The first rule that matches counts. A category also matches its sub categories ("Payroll" matches "Payroll - Payslips").</p>
    <div class="asrules">${(s.categoryRules || []).map((r, i) => `<div class="asrulecard">
      <div class="asrulehead"><b>Category rule ${i + 1}</b><span class="spacer"></span><button type="button" class="btn2 small" data-as-crdel2="${i}">Remove</button></div>
      <label class="field"><span>If the category or sub category is</span>${chipField(`cat${i}-cats`, r.categories, { label: "Categories", placeholder: "e.g. Clinical - HCR, then Enter", wide: true, list: cats, onChange: (v) => { r.categories = v; } })}</label>
      <label class="field"><span>Give it to <span class="muted">(first choice first)</span></span>${chipField(`cat${i}-people`, r.people, { kind: "person", ranked: true, label: "Consultants, in order", placeholder: "Type a name and press Enter", onChange: (v) => { r.people = v; } })}</label>
      ${sel(r.mode, [["only", "Only these people (the case waits until one has room)"], ["prefer", "These people first, otherwise anyone"]], `data-as-cat="${i}" data-k="mode" aria-label="How strict"`)}
    </div>`).join("") || '<p class="muted">No category rules yet: any category can go to anyone.</p>'}</div>
    <button type="button" class="btn2 small" data-as-catadd>+ Add a category rule</button>`;
  }
  if (tab === "limits") body = `<p class="help">The Hub never gives someone more than they can get to. Someone at a limit gets no new cases until they have room; if everyone is full, the case waits at the top of the list and is assigned as soon as someone has room.</p>
    <div class="asgrid">
      ${num("maxActive", "Max active support cases per person", "0 = no limit. Each person can have their own under Who gets cases.", 0, 200)}
      ${num("maxPerDay", "Max new cases per person per day", "0 = no limit", 0, 50)}
      ${num("maxBacklogDays", "Max days of work already waiting", "Someone with more open work than this (in days, at their pace) gets nothing new. 0 = no limit", 0, 60)}
      ${chk("priorityOverLimit", "Priority clients may go over a limit", "Only for the people named on that client's rule, so priority cases never wait.")}
    </div>
    <h4 style="margin:16px 0 4px">What counts as active support work</h4>
    <p class="help" style="margin-top:0">Every open case the person has, <b>except</b> cases whose linked DevOps items are all still with the developers. A case counts again as soon as one of its DevOps items is closed, assigned to the consultant, or in one of these states:</p>
    ${chipField("backStates", s.devopsBackStates, { label: "DevOps states that mean it's back with support", placeholder: "Type a DevOps state and press Enter", list: doStates, wide: true, onChange: (v) => { s.devopsBackStates = v; } })}`;
  if (tab === "clients") {
    const pname = (e) => { const x = (d.people || []).find((q) => lc(q.email) === lc(e)); return x ? x.name.split(" ")[0] : e; };
    const said = (r) => {
      const who = r.people.length ? r.people.map(pname).join(", then ") : "nobody yet";
      const from = r.match.length ? r.match.slice(0, 3).join(", ") + (r.match.length > 3 ? ` +${r.match.length - 3}` : "") : "no client yet";
      return `<b>${esc(from)}</b> → ${esc(who)}${r.mode === "prefer" ? ", otherwise anyone" : ""}`;
    };
    body = `<div class="asexplain">
      <b>What is this?</b> Some clients should always be helped by the consultants who know them. Here you say <b>which client</b> goes to <b>which consultants</b>.
      <ul>
        <li>When a new case comes in from that client, the Hub gives it to the <b>first consultant</b> on the list. If they are full or away, it goes to the next one.</li>
        <li>Tick <b>Jump the queue</b> for important clients: their cases are assigned first, straight away, before any other waiting case.</li>
        <li>Clients without a rule here are shared out as usual (Who gets cases, Limits, What matters most).</li>
      </ul>
      <span class="muted">Example: <b>Clover</b> → Petunia, then Lerato · ★ Jump the queue</span>
    </div>
    <h4 style="margin:16px 0 4px">1. Clients and their consultants</h4>
    <div class="asrules">${d.clientRules.map((r, i) => `<div class="asrulecard ${r.priority ? "prio" : ""}">
      <div class="asrulehead"><b>${r.priority ? "★ " : ""}${said(r)}</b><span class="spacer"></span><button type="button" class="btn2 small" data-as-crdel="${i}">Remove</button></div>
      <label class="field"><span><b>Client</b> <span class="muted">— type the client name, a person's email address, or their whole company @domain (e.g. @clover.co.za)</span></span>${chipField(`cr${i}-match`, r.match, { label: "Client names or email addresses", placeholder: "e.g. Clover, @toyota.co.za or ceo@acme.co.za", list: clients, wide: true, onChange: (v) => { r.match = v; } })}</label>
      <label class="field"><span><b>Their consultants</b> <span class="muted">— first choice first; ◀ moves someone up</span></span>${chipField(`cr${i}-people`, r.people, { kind: "person", ranked: true, label: "Consultants, in order", placeholder: "Type a name and press Enter", onChange: (v) => { r.people = v; } })}</label>
      <div class="wrow" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
        <label class="check"><input type="checkbox" data-as-cr="${i}" data-k="priority" ${r.priority ? "checked" : ""}> <b>★ Jump the queue</b> <span class="muted">(assign their cases first)</span></label>
        <span class="muted">If none of them has room:</span>${sel(r.mode, [["always", "wait for one of them"], ["prefer", "give it to anyone else"]], `data-as-cr="${i}" data-k="mode" aria-label="If none of them has room"`)}
      </div>
    </div>`).join("") || '<p class="muted">No clients set up yet. Add one below.</p>'}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn small" data-as-cradd="0">+ Add a client</button><button type="button" class="btn2 small" data-as-cradd="1">+ Add an important client (★ jump the queue)</button></div>
    <h4 style="margin:24px 0 4px">2. Client types <span class="muted" style="font-weight:400">(optional)</span></h4>
    <p class="help" style="margin-top:0"><b>Which clients go first:</b> new cases for <b>Project</b> clients are assigned first, then <b>Strategic</b>, then <b>Dealer</b>, then <b>Corporate</b>, then everyone else (Standard) (★ jump-the-queue clients above come before all of them). The Hub knows the client from the customer on the case, or from the case's <b>email address</b> when it contains what you put under <i>Email contains</i>, for when NetSuite didn't link the customer.</p>
    <p class="help" style="margin-top:0">Group clients by kind, for example Strategic, Dealer or Corporate. Consultants who work with that kind of client are a better fit for its cases (set per person under <b>Who gets cases</b>), and <b>Strategic</b> clients can be kept for trusted consultants (<b>What matters most</b>).</p>
    <datalist id="asClientList">${clients.map((c) => `<option value="${esc(c)}">`).join("")}</datalist><datalist id="asTypeList">${[...new Set(["Project", "Strategic", "Dealer", "Corporate", "Standard", ...d.clientTypes.map((x) => x.type)])].map((x) => `<option value="${esc(x)}">`).join("")}</datalist>
    <div class="tablebox"><table class="astable" style="width:auto;min-width:0"><thead><tr><th>Client</th><th>Email contains <span class="muted" style="font-weight:400">(optional)</span></th><th>Type</th><th></th></tr></thead><tbody>
      ${d.clientTypes.map((x, i) => `<tr><td><input class="inp small" list="asClientList" data-as-ct="${i}" data-k="client" value="${esc(x.client)}" placeholder="Client name (or leave empty)" aria-label="Client" style="min-width:240px"></td>
        <td><input class="inp small" data-as-ct="${i}" data-k="emails" value="${esc(x.emails || "")}" placeholder="e.g. @isuzu.co.za, isuzu" aria-label="Email contains, for ${esc(x.client || "this client")}" style="min-width:220px" title="When the case's email address contains any of these (comma between them), the case counts as this client's type, even if NetSuite didn't link the customer"></td>
        <td><input class="inp small" list="asTypeList" data-as-ct="${i}" data-k="type" value="${esc(x.type)}" placeholder="e.g. Strategic" aria-label="Type"></td>
        <td><button type="button" class="btn2 small" data-as-ctdel="${i}">Remove</button></td></tr>`).join("") || '<tr><td colspan="4" class="muted">No client types yet.</td></tr>'}
    </tbody></table></div>
    <button type="button" class="btn2 small" data-as-ctadd style="margin-top:8px">+ Add a client type</button>
    <h4 style="margin:20px 0 4px">Cases assigned to <span class="muted" style="font-weight:400">(optional)</span></h4>
    <p class="help" style="margin-top:0">A case NetSuite has assigned to one of these (a support queue, e.g. <b>Corporate Support</b>) counts as this client type: it goes first in that order and glows in the type's colour below. The Hub remembers it after the case moves to a consultant, so the glow stays on their My day.</p>
    <datalist id="asAssignedList">${[...new Set(Object.values((tabCrm() || { rows: {} }).rows).map((r) => r.assigned).filter((x) => x && (typeof isUnassignedOwner !== "function" || isUnassignedOwner(x))))].sort().map((x) => `<option value="${esc(x)}">`).join("")}</datalist>
    <div class="tablebox"><table class="astable" style="width:auto;min-width:0"><thead><tr><th>Assigned to</th><th>Type</th><th>Glow</th><th></th></tr></thead><tbody>
      ${(d.queueTypes || []).map((q, i) => { const gk = Object.keys(d.typeGlow || {}).find((x) => lc(x) === lc(q.type)), g = gk ? d.typeGlow[gk] : "";
        return `<tr><td><input class="inp small" list="asAssignedList" data-as-qt="${i}" data-k="assigned" value="${esc(q.assigned)}" placeholder="e.g. Corporate Support" aria-label="Assigned to" style="min-width:220px"></td>
        <td><input class="inp small" list="asTypeList" data-as-qt="${i}" data-k="type" value="${esc(q.type)}" placeholder="e.g. Strategic" aria-label="Type for ${esc(q.assigned || "this queue")}"></td>
        <td class="nowrap">${g ? `<span class="glowdot glow-${g}" aria-hidden="true"></span> ${esc((GLOW_COLOURS.find(([v]) => v === g) || ["", g])[1])}` : '<span class="muted">No colour</span>'}</td>
        <td><button type="button" class="btn2 small" data-as-qtdel="${i}">Remove</button></td></tr>`; }).join("") || '<tr><td colspan="4" class="muted">None yet.</td></tr>'}
    </tbody></table></div>
    <button type="button" class="btn2 small" data-as-qtadd style="margin-top:8px">+ Add an Assigned to</button>
    <h4 style="margin:20px 0 4px">Profile in NetSuite</h4>
    <p class="help" style="margin-top:0">A case whose <b>Profile</b> in NetSuite is one of these counts as this client type: it goes first in that order and glows in the type's colour below. Standard: <b>AHT Corporate Support</b> is Strategic (red), <b>AHT Dealer Support</b> is Dealer (blue). The Hub reads the profile from the saved search (a Profile column) and from the case when someone opens it.</p>
    <datalist id="asProfileList">${[...new Set(["AHT Corporate Support", "AHT Dealer Support", ...Object.values((tabCrm() || { rows: {} }).rows).map((r) => r.profile).filter(Boolean)])].sort().map((x) => `<option value="${esc(x)}">`).join("")}</datalist>
    <div class="tablebox"><table class="astable" style="width:auto;min-width:0"><thead><tr><th>Profile</th><th>Type</th><th>Glow</th><th></th></tr></thead><tbody>
      ${(d.profileTypes || []).map((q, i) => { const gk = Object.keys(d.typeGlow || {}).find((x) => lc(x) === lc(q.type)), g = gk ? d.typeGlow[gk] : (TYPE_GLOW_DEFAULT[q.type] || "");
        return `<tr><td><input class="inp small" list="asProfileList" data-as-pt="${i}" data-k="profile" value="${esc(q.profile)}" placeholder="e.g. AHT Corporate Support" aria-label="Profile" style="min-width:220px"></td>
        <td><input class="inp small" list="asTypeList" data-as-pt="${i}" data-k="type" value="${esc(q.type)}" placeholder="e.g. Strategic" aria-label="Type for ${esc(q.profile || "this profile")}"></td>
        <td class="nowrap">${g ? `<span class="glowdot glow-${g}" aria-hidden="true"></span> ${esc((GLOW_COLOURS.find(([v]) => v === g) || ["", g])[1])}` : '<span class="muted">No colour</span>'}</td>
        <td><button type="button" class="btn2 small" data-as-ptdel="${i}">Remove</button></td></tr>`; }).join("") || '<tr><td colspan="4" class="muted">None yet.</td></tr>'}
    </tbody></table></div>
    <button type="button" class="btn2 small" data-as-ptadd style="margin-top:8px">+ Add a profile</button>
    <h4 style="margin:24px 0 4px">3. Glow on My day <span class="muted" style="font-weight:400">per client type</span></h4>
    <p class="help" style="margin-top:0">A work item on My day for a client of this type flashes with this colour, so the consultant sees it first.</p>
    <div class="tablebox"><table class="astable" style="width:auto;min-width:0"><thead><tr><th>Client type</th><th>Glow</th></tr></thead><tbody>
      ${[...new Set([...Object.keys(TYPE_GLOW_DEFAULT), ...d.clientTypes.map((x) => String(x.type || "").trim()).filter(Boolean)])].map((t) => `<tr><td><b>${esc(t)}</b></td>
        <td><div class="seg" role="group" aria-label="Glow for ${esc(t)}">${GLOW_COLOURS.map(([v, l]) => `<button type="button" data-as-glow="${esc(t)}" data-v="${v}" aria-pressed="${(d.typeGlow[t] || "") === v}">${v ? `<span class="glowdot glow-${v}" aria-hidden="true"></span> ` : ""}${l}</button>`).join("")}</div></td></tr>`).join("")}
    </tbody></table></div>`;
  }
  if (tab === "subject") body = `<p class="help">When a case subject contains one of the words, it goes to the people named, in that order. Words are matched as whole words, in any case ("tax" doesn't match "taxonomy"). The first rule that matches counts.</p>
    <div class="asrules">${s.subjectRules.map((r, i) => `<div class="asrulecard">
      <div class="asrulehead"><b>Subject rule ${i + 1}</b><span class="spacer"></span><button type="button" class="btn2 small" data-as-srdel="${i}">Remove</button></div>
      <label class="field"><span>If the subject contains</span>${chipField(`sr${i}-words`, r.words, { label: "Words in the subject", placeholder: "e.g. payslip, data fix", wide: true, onChange: (v) => { r.words = v; } })}</label>
      <label class="field"><span>Give it to <span class="muted">(first choice first)</span></span>${chipField(`sr${i}-people`, r.people, { kind: "person", ranked: true, label: "Consultants, in order", placeholder: "Type a name and press Enter", onChange: (v) => { r.people = v; } })}</label>
      ${sel(r.mode, [["only", "Only these people (the case waits until one has room)"], ["prefer", "Prefer these people, otherwise anyone"]], `data-as-sr="${i}" data-k="mode" aria-label="How strict"`)}
    </div>`).join("") || '<p class="muted">No subject rules yet.</p>'}</div>
    <button type="button" class="btn2 small" data-as-sradd>+ Add a subject rule</button>`;
  if (tab === "weights") {
    const preset = Object.entries(ENGINE.ASSIGN_PRESETS).find(([, p]) => Object.keys(p.w).every((f) => Number(p.w[f]) === Number(s.weights[f])));
    body = `<p class="help">Among the people who are allowed and have room, these decide who fits best. Start from a preset, then fine-tune: higher counts more, 0 ignores it.</p>
    <div class="seg" role="group" aria-label="Presets" style="flex-wrap:wrap;width:fit-content">${Object.entries(ENGINE.ASSIGN_PRESETS).map(([k, p]) => `<button type="button" data-as-preset="${k}" aria-pressed="${preset && preset[0] === k}">${esc(p.label)}</button>`).join("")}</div>
    <div class="asgrid">${ENGINE.ASSIGN_FACTORS.map(([f, l, h]) => `<label class="asslider"><span><b>${esc(l)}</b><span class="muted" style="display:block;font-weight:400;font-size:12.5px">${esc(h)}</span></span>
      <input type="range" min="0" max="100" step="5" value="${Number(s.weights[f]) || 0}" data-as-w="${f}" aria-label="${esc(l)}"><output>${Number(s.weights[f]) || 0}</output></label>`).join("")}</div>
    <h4 style="margin:16px 0 6px">Rules that always apply</h4>
    <div class="asgrid">
      ${chk("preferDevopsCreator", "Whoever created the linked DevOps item gets the case", "As long as they have room and can finish in time.")}
      ${chk("hardSeniorOnly", "Hard cases never go to juniors")}
      ${chk("easyToJuniors", "Easy cases go to juniors first", "Keeps seniors free for harder work.")}
      ${chk("requireProduct", "Only to people who know the product", "Otherwise product knowledge is a preference.")}
      ${chk("strategicTrustedOnly", "Strategic clients only to trusted staff", "People ticked under Who gets cases.")}
      ${chk("fairCap", "Keep it fair", "Skip anyone who has had 50% more than their share of new work, unless nobody else can finish in time.")}
      ${num("fairDays", "Fair share is measured over", "days", 3, 60)}
      ${num("continuityDays", '"Helped recently" means within', "days", 7, 365)}
    </div>`;
  }
  if (tab === "size") body = `<p class="help">Hours of hands-on work for a normal-paced consultant, and how many working days a case may take before it's sitting too long.</p>
    <div class="tablebox"><table class="astable" style="width:auto;min-width:0"><thead><tr><th>Difficulty</th><th>Hours of work</th><th>Target (working days)</th></tr></thead><tbody>
      ${["Easy", "Medium", "Hard"].map((l) => `<tr><td><b>${l}</b></td><td><input class="inp small" type="number" min="0.5" max="200" step="0.5" data-as-effort="${l}" value="${Number(s.effort[l])}" aria-label="${l} hours"></td><td><input class="inp small" type="number" min="1" max="60" data-as-target="${l}" value="${Number(s.targetDays[l])}" aria-label="${l} target days"></td></tr>`).join("")}
    </tbody></table></div>
    <h4 style="margin:14px 0 6px">Difficulty rules <span class="muted" style="font-weight:400">(the first rule that matches wins; otherwise <label>${sel(s.defaultDifficulty, ["Easy", "Medium", "Hard"], 'data-as-s="defaultDifficulty" aria-label="Default difficulty"')}</label>)</span></h4>
    <div id="asRules">${(s.difficultyRules || []).map((r, i) => `<div class="asrule">If ${sel(r.field, Object.entries(asFieldNames), `data-as-r="${i}" data-k="field" aria-label="Field"`)} ${sel(r.op, [["is", "is"], ["contains", "contains"], ["oneOf", "is one of"]], `data-as-r="${i}" data-k="op" aria-label="Test"`)}
      <input class="inp small" data-as-r="${i}" data-k="value" value="${esc(r.value || "")}" placeholder="e.g. Data migration" aria-label="Value"> then it's ${sel(r.level, ["Easy", "Medium", "Hard"], `data-as-r="${i}" data-k="level" aria-label="Difficulty"`)}
      <button type="button" class="btn2 small" data-as-rdel="${i}" aria-label="Remove rule">Remove</button></div>`).join("") || '<p class="muted" style="margin:0">No rules yet: every case counts as the default.</p>'}</div>
    <button type="button" class="btn2 small" data-as-radd style="margin-top:8px">+ Add a difficulty rule</button>`;
  if (tab === "time") body = `<div class="asgrid">
      ${num("hoursPerDay", "Hours a day spent on cases", "per person, unless set under Who gets cases", 1, 12, 0.5)}
      ${num("meetingMinutes", "Each appointment takes", "minutes (callbacks, follow-ups, meetings in the Schedule)", 0, 240, 5)}
      ${num("graceMinutes", "Automatic: wait before assigning", "minutes, so someone can pick it up by hand (priority clients don't wait)", 0, 240)}
      ${chk("notifyTeams", "Tell the consultant in Teams", `On by default. A Teams message to the consultant each time a case is put on their name: by hand or automatically in the Hub, by an automation, when reassigned while someone is away, or in NetSuite (by someone, or NetSuite's own rules). Not when they grab a case or put it on their own name themselves. The message has the case, the client, why them and a link. Sent from the Microsoft account connected under Teams reminders${typeof msSignedIn === "function" && !msSignedIn() && !S.demo ? ". <b style=\"color:var(--amber)\">Teams isn't connected in this Hub yet, so no messages go</b>" : ""}.`)}
    </div>
    <label class="field" style="margin-top:12px"><span><b>NetSuite names that mean "not assigned yet"</b> <span class="muted">A case whose Assigned To is empty or one of these counts as new and unassigned.</span></span>
      ${chipField("queues", s.queueList, { label: 'NetSuite names that mean "not assigned yet"', placeholder: "Type a name, e.g. Corporate Support, and press Enter", list: [...new Set(Object.values((tabCrm() && tabCrm().rows) || {}).map((r) => r.assigned).filter(Boolean))], wide: true, onChange: (v) => { s.queueList = v; } })}</label>`;
  box.innerHTML = `<div class="astabs" role="tablist" aria-label="Auto-assign setup">${AS_TABS.map(([k, l]) => `<button type="button" role="tab" data-as-tab="${k}" aria-selected="${tab === k}"><b>${esc(l)}</b><span>${esc(asTabSummary(d, k))}</span></button>`).join("")}</div>
    <div class="astabbody" role="tabpanel">${body}</div>
    <div class="assave"><button type="button" class="btn" data-as-save>Save setup</button><button type="button" class="btn2" data-as-cancel>Undo changes</button><span class="muted" id="asSaved">Changes on every tab are saved together.</span></div>`;
}
function asReadInput(t) {
  const d = AS.draft; if (!d) return;
  const val = t.type === "checkbox" ? t.checked : t.type === "number" || t.type === "range" ? (t.value === "" ? "" : Number(t.value)) : t.value;
  if (t.dataset.asW) { d.s.weights[t.dataset.asW] = Number(t.value); const o = t.nextElementSibling; if (o) o.textContent = t.value; }
  else if (t.dataset.asS) d.s[t.dataset.asS] = val;
  else if (t.dataset.asEffort) d.s.effort[t.dataset.asEffort] = Number(t.value);
  else if (t.dataset.asTarget) d.s.targetDays[t.dataset.asTarget] = Number(t.value);
  else if (t.dataset.asR !== undefined) d.s.difficultyRules[Number(t.dataset.asR)][t.dataset.k] = t.value;
  else if (t.dataset.asP !== undefined) d.people[Number(t.dataset.asP)][t.dataset.k] = val;
  else if (t.dataset.asCr !== undefined) { d.clientRules[Number(t.dataset.asCr)][t.dataset.k] = val; if (t.type === "checkbox" || t.tagName === "SELECT") setTimeout(renderAssignSetup, 0); }
  else if (t.dataset.asSr !== undefined) d.s.subjectRules[Number(t.dataset.asSr)][t.dataset.k] = val;
  else if (t.dataset.asCat !== undefined) d.s.categoryRules[Number(t.dataset.asCat)][t.dataset.k] = val;
  else if (t.dataset.asCt !== undefined) d.clientTypes[Number(t.dataset.asCt)][t.dataset.k] = String(val).trim();
  else if (t.dataset.asQt !== undefined) d.queueTypes[Number(t.dataset.asQt)][t.dataset.k] = String(val).trim();
  else if (t.dataset.asPt !== undefined) d.profileTypes[Number(t.dataset.asPt)][t.dataset.k] = String(val).trim();
}
async function asSaveSetup() {
  const d = AS.draft; if (!d) return;
  // typed but not added yet: add it
  document.querySelectorAll("#asSetup [data-chip-in]").forEach((inp) => { if (inp.value.trim()) { chipAdd(inp.dataset.chipIn, inp.value, inp); inp.value = ""; } });
  const bad = d.clientRules.findIndex((r) => r.match.length && !r.people.length), badS = d.s.subjectRules.findIndex((r) => r.words.length && !r.people.length);
  if (bad >= 0) { AS.tab = "clients"; renderAssignSetup(); return banner("err", `Clients & their consultants, client ${bad + 1}: add at least one consultant.`); }
  if (badS >= 0) { AS.tab = "subject"; renderAssignSetup(); return banner("err", `Subject rule ${badS + 1}: add at least one person to give those cases to.`); }
  const badC = (d.s.categoryRules || []).findIndex((r) => r.categories.length && !r.people.length);
  if (badC >= 0) { AS.tab = "team"; renderAssignSetup(); return banner("err", `Category rule ${badC + 1}: add at least one person to give those cases to.`); }
  const cfg = JSON.parse(JSON.stringify(HUB.cfg));
  const keepMode = { mode: cfg.assign.mode, runnerHub: cfg.assign.runnerHub, runnerName: cfg.assign.runnerName };
  const { queueList, ...rest } = d.s;
  cfg.assign = { ...rest, ...keepMode, queueNames: queueList.join(", "), difficultyRules: (d.s.difficultyRules || []).filter((r) => String(r.value || "").trim()),
    subjectRules: d.s.subjectRules.filter((r) => r.words.length && r.people.length), categoryRules: (d.s.categoryRules || []).filter((r) => r.categories.length && r.people.length), devopsBackStates: d.s.devopsBackStates };
  cfg.clientTypes = {}; cfg.clientTypeEmails = {};
  // a line needs a type and a client name or an email address (a line with only an address is matched on the address)
  d.clientTypes.forEach((x) => {
    const em = [...new Set(String(x.emails || "").split(/[,;\s]+/).map((y) => y.trim().toLowerCase()).filter((y) => y.length > 2))];
    const name = String(x.client || "").trim(); if (!x.type || (!name && !em.length)) return;
    const k = name || EMAIL_ONLY + em.join(",");
    cfg.clientTypes[k] = x.type;
    if (em.length) cfg.clientTypeEmails[k] = [...new Set([...(cfg.clientTypeEmails[k] || []), ...em])];   // the same client on two lines: their addresses together
  });
  cfg.typeGlow = { ...(d.typeGlow || {}) };
  cfg.queueTypes = (d.queueTypes || []).filter((q) => q.assigned && q.type).map((q) => ({ assigned: q.assigned, type: q.type }));
  cfg.profileTypes = (d.profileTypes || []).filter((q) => q.profile && q.type).map((q) => ({ profile: q.profile, type: q.type }));
  cfg.clientRules = d.clientRules.filter((r) => r.match.length && r.people.length).map((r) => ({ client: r.match[0], match: r.match, people: r.people, mode: r.mode, priority: !!r.priority }));
  const by = new Map(d.people.map((p) => [lc(p.email), p]));
  cfg.people = cfg.people.map((p) => {
    const x = by.get(lc(p.email)); if (!x) return p;
    return { ...p, assignable: !!x.assignable, seniority: x.seniority, pace: x.pace === "auto" ? "" : x.pace, hoursPerDay: Number(x.hoursPerDay) || "", maxActive: Number(x.maxActive) || "",
      products: x.products, categories: x.categories, clientTypes: x.clientTypes, leaveNote: "", strategic: !!x.strategic, away: rgUpcoming(x.away).map((r) => ({ from: r.from, to: r.to, kind: r.kind === "project" ? "project" : "leave", note: r.note || "" })), leaveFrom: "", leaveTo: "", halfDays: hdUpcoming(x.halfDays) };
  });
  try { await saveCfg(normaliseCfg(cfg), "auto-assign setup"); AS.draft = null; banner("info", "Auto-assign setup saved."); }
  catch (e) { banner("err", esc(e.message)); return; }
  renderAssign();
}
async function asSetMode(mode) {
  const cfg = JSON.parse(JSON.stringify(HUB.cfg));
  if (mode === "auto" && !S.demo) {
    if (!confirm(`Switch on automatic assigning?\n\nNew cases will be assigned in NetSuite as you (${(S.me && S.me.name) || ""}), from your Hub while it is open and NetSuite is connected. Cases marked "No automation" are skipped.`)) return renderAssign();
  }
  cfg.assign.mode = mode;
  if (mode === "auto") { cfg.assign.runnerHub = (S.me && S.me.email) || ""; cfg.assign.runnerName = (S.me && S.me.name) || ""; }
  try { await saveCfg(cfg, `auto-assign ${mode}`); hubLog("allocate", `Auto-assign switched to ${({ off: "Off", suggest: "Suggest", auto: "Automatic" })[mode]}`); }
  catch (e) { banner("err", esc(e.message)); }
  renderAssign();
  if (mode === "auto") assignTick();
}
function asWire() {
  const v = $("vAssign"); if (!v || v.dataset.wired) return; v.dataset.wired = "1";
  v.addEventListener("input", (e) => { if (e.target.closest("#asSetup")) asReadInput(e.target); });
  v.addEventListener("change", (e) => { if (e.target.closest("#asSetup") && !e.target.dataset.chipIn) { asReadInput(e.target); if (e.target.dataset.asW === undefined && !["number", "date", "text"].includes(e.target.type) && e.target.dataset.hdPart === undefined && e.target.dataset.hdDate === undefined) renderAssignSetup(); } });
  v.addEventListener("click", async (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.asMode) return asSetMode(t.dataset.asMode);
    if (t.id === "asSetupBtn") { AS.open = !AS.open; store.set("sh.asOpen", AS.open); if (!AS.open) AS.draft = null; return renderAssignSetup(); }
    if (t.dataset.asPopen !== undefined) { const i = Number(t.dataset.asPopen); AS.openP.has(i) ? AS.openP.delete(i) : AS.openP.add(i); return renderAssignSetup(); }
    if (t.dataset.asTab) { AS.tab = t.dataset.asTab; store.set("sh.asTab", AS.tab); return renderAssignSetup(); }
    if (t.dataset.asCradd !== undefined) { AS.draft.clientRules.push({ match: [], people: [], mode: t.dataset.asCradd === "1" ? "prefer" : "always", priority: t.dataset.asCradd === "1" }); renderAssignSetup(); const ins = document.querySelectorAll('[data-chip-in^="cr"][data-chip-in$="-match"]'); if (ins.length) ins[ins.length - 1].focus(); return; }
    if (t.dataset.asCrdel !== undefined) { AS.draft.clientRules.splice(Number(t.dataset.asCrdel), 1); return renderAssignSetup(); }
    if (t.dataset.asCtadd !== undefined) { AS.draft.clientTypes.push({ client: "", type: "", emails: "" }); renderAssignSetup(); const ins = document.querySelectorAll('[data-as-ct][data-k="client"]'); if (ins.length) ins[ins.length - 1].focus(); return; }
    if (t.dataset.asGlow !== undefined) { AS.draft.typeGlow = { ...(AS.draft.typeGlow || {}), [t.dataset.asGlow]: t.dataset.v || "" }; return renderAssignSetup(); }
    if (t.dataset.asCtdel !== undefined) { AS.draft.clientTypes.splice(Number(t.dataset.asCtdel), 1); return renderAssignSetup(); }
    if (t.dataset.asQtadd !== undefined) { AS.draft.queueTypes.push({ assigned: "", type: "" }); renderAssignSetup(); const ins = document.querySelectorAll('[data-as-qt][data-k="assigned"]'); if (ins.length) ins[ins.length - 1].focus(); return; }
    if (t.dataset.asQtdel !== undefined) { AS.draft.queueTypes.splice(Number(t.dataset.asQtdel), 1); return renderAssignSetup(); }
    if (t.dataset.asPtadd !== undefined) { AS.draft.profileTypes = AS.draft.profileTypes || []; AS.draft.profileTypes.push({ profile: "", type: "" }); renderAssignSetup(); const ins = document.querySelectorAll('[data-as-pt][data-k="profile"]'); if (ins.length) ins[ins.length - 1].focus(); return; }
    if (t.dataset.asPtdel !== undefined) { AS.draft.profileTypes.splice(Number(t.dataset.asPtdel), 1); return renderAssignSetup(); }
    if (t.dataset.asSradd !== undefined) { AS.draft.s.subjectRules.push({ words: [], people: [], mode: "only" }); renderAssignSetup(); const ins = document.querySelectorAll('[data-chip-in$="-words"]'); if (ins.length) ins[ins.length - 1].focus(); return; }
    if (t.dataset.asSrdel !== undefined) { AS.draft.s.subjectRules.splice(Number(t.dataset.asSrdel), 1); return renderAssignSetup(); }
    if (t.dataset.asCatadd !== undefined) { AS.draft.s.categoryRules.push({ categories: [], people: [], mode: "only" }); renderAssignSetup(); const ins = document.querySelectorAll('[data-chip-in$="-cats"]'); if (ins.length) ins[ins.length - 1].focus(); return; }
    if (t.dataset.asCrdel2 !== undefined) { AS.draft.s.categoryRules.splice(Number(t.dataset.asCrdel2), 1); return renderAssignSetup(); }
    if (t.dataset.asPreset) { AS.draft.s.weights = { ...ENGINE.ASSIGN_PRESETS[t.dataset.asPreset].w }; return renderAssignSetup(); }
    if (t.dataset.asRadd !== undefined) { AS.draft.s.difficultyRules.push({ field: "category", op: "is", value: "", level: "Hard" }); renderAssignSetup(); const last = [...document.querySelectorAll('#asRules [data-k="value"]')].pop(); if (last) last.focus(); return; }
    if (t.dataset.asRdel !== undefined) { AS.draft.s.difficultyRules.splice(Number(t.dataset.asRdel), 1); return renderAssignSetup(); }
    if (t.dataset.asSave !== undefined) return asSaveSetup();
    if (t.dataset.asCancel !== undefined) { AS.draft = null; return renderAssignSetup(); }
    if (t.dataset.asWhy) { const k = t.dataset.asWhy; AS.why.has(k) ? AS.why.delete(k) : AS.why.add(k); return renderAssign(); }
    if (t.dataset.asGo) {
      const k = t.dataset.asGo, pick = document.getElementById("as-" + k);
      const ov = overrideOn(), x = assignPlan(overrideCfg()).batch.find((b) => b.c.key === k); if (!x) return;
      const who = x.ranked.find((r) => r.email === (pick && pick.value) && (!r.excluded || ov)) || x.pick; if (!who) return;
      if (ov) AS.overrideAt = Date.now();
      t.disabled = true; t.textContent = "Assigning…";
      try { const ok = await assignCaseTo(x.c, who, ov && (who.excluded || who.warnings.some((w) => /override/.test(w))) ? "override" : "manual"); banner("info", ok ? `Case ${esc(k)} assigned to ${esc(who.name)}${ov && who.warnings.some((w) => /override/.test(w)) ? " (override)" : ""}.` : `Case ${esc(k)} opened in NetSuite: set <b>Assigned To</b> to ${esc(who.name)}.`); }
      catch (err) { banner("err", `Couldn't assign case ${esc(k)}: ${esc(err.message)}`); }
      return renderAssign();
    }
    if (t.dataset.asAll !== undefined) {
      const { batch } = assignPlan(overrideCfg()), go = batch.filter((x) => x.pick && asFilterOk(x.c));
      if (!(S.demo || (nsLiveNow() && nsCan("assignCase")))) return banner("warn", "Assigning several at once needs NetSuite connected with connector version 4. Use <b>Assign</b> per case for now.");
      if (!S.demo && !confirm(`Assign ${go.length} case${go.length === 1 ? "" : "s"} in NetSuite as suggested?`)) return;
      t.disabled = true;
      let n = 0; const errs = [];
      for (const x of go) { try { if (await assignCaseTo(x.c, x.pick, "manual")) n++; } catch (err) { errs.push(`${x.c.key}: ${err.message}`); } }
      banner(errs.length ? "warn" : "info", `${n} case${n === 1 ? "" : "s"} assigned.${errs.length ? " Not done: " + esc(errs.join("; ")) : ""}`);
      return renderAssign();
    }
  });
}
asWire();

/* sample mode: a few new cases waiting for an owner */
function demoNewCases() {
  const d = tabCrm(); if (!d || d.asDemo) return; d.asDemo = true;
  const mk = (k, subject, client, product, category, priority, hoursAgo) => {
    const created = new Date(Date.now() - hoursAgo * 3600000);
    d.rows[k] = { status: "Not Started", client, subject, assigned: ["10611", "10613"].includes(k) ? "Dealer Support" : "Corporate Support", product, category, priority, all: [k, subject, "Not Started", client, ["10611", "10613"].includes(k) ? "Dealer Support" : "Corporate Support", `${created.getDate()}/${created.getMonth() + 1}/${created.getFullYear()}`, product], createdIso: created.toISOString() };
  };
  mk("10610", "Month-end journal won't post", "Acme Retail Holdings Ltd", "Finance Cloud", "Month-end", "High", 50);
  mk("10611", "Password reset for new finance clerk", "Hopelands", "Payroll", "Access", "Low", 3);
  mk("10612", "Stock count variance report is empty", "Blue Crane Logistics", "Inventory", "Stock", "Medium", 26);
  mk("10613", "Payslips missing tax line after update", "Toyota SA", "Payroll", "Payslips", "High", 6);
  mk("10614", "Custom report: add region filter", "Orbit Media Group", "Reporting Suite", "Reports", "Medium", 1);
  const esc2 = { "10610": "Finance Cloud development", "10496": "Product team (Procure)" };
  Object.entries(esc2).forEach(([k, v]) => { if (d.rows[k]) d.rows[k].escalatedTo = v; });
  d.count = Object.keys(d.rows).length;
}

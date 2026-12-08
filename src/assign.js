/* =====================================================================
   AHT Support Hub – Auto-assign new cases to the right consultant.
   Off / Suggest (an administrator clicks Assign) / Automatic (the Hub assigns in NetSuite).
   Who gets a case: ENGINE.rankConsultants – product, category, difficulty vs seniority, the client's
   recent consultant (if they can finish in time), real capacity (open work in hours × pace, hours per
   day, appointments, leave), age of the case, and a fair share per day.
   ===================================================================== */
const AS = { open: store.get("sh.asOpen", false), draft: null, why: new Set(), busy: new Set(), tried: {}, schedAt: 0, last: null, err: "" };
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
const keyRuleFor = (client) => { const n = lc(client); if (!n) return null; return ((HUB.cfg && HUB.cfg.clientRules) || []).find((r) => r.client && (n === lc(r.client) || n.includes(lc(r.client)))) || null; };
const asCase = (c) => ({ ...c, strategic: isStrategicClient(c.client), clientType: c.clientType || clientTypeOf(c.client), keyRule: keyRuleFor(c.client),
  devopsCreated: devopsOfCase(c.key).map(doById).filter((d) => d && (d.createdByEmail || d.createdByName)).map((d) => {
    const p = d.createdByEmail ? null : people().find((x) => lc(x.name) === lc(d.createdByName));
    return { id: d.id, email: d.createdByEmail || (p ? lc(p.email) : ""), name: d.createdByName || (p ? p.name : "") }; }) });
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
  const t = new Date(c.created), days = Math.floor((Date.now() - t) / 864e5), hrs = Math.floor((Date.now() - t) / 36e5);
  const old = days >= 1 ? `${days} day${days === 1 ? "" : "s"} old` : `${Math.max(0, hrs)} hour${hrs === 1 ? "" : "s"} old`;
  const tone = days >= 7 ? "red" : days >= 2 ? "amber" : "green";
  return `<span class="agepill ${tone}" title="CRM case created ${esc(t.toLocaleString())}">Created ${esc(t.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }))} · <b>${old}</b></span>`;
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
  const list = asPeople().filter((p) => p.assignable !== false && !(S.me && lc(p.email) === lc(S.me.email)));
  Promise.all(list.map((p) => (typeof loadOtherSched === "function" ? loadOtherSched(p.email).catch(() => null) : null))).then(() => { if (S.view === "assign") renderAssign(); });
}
/** Everything the ranking needs, in one go. */
function assignCtx(settings) {
  const s = settings || asCfg(), ps = asPeople();
  const backlog = {}, open = {}, history = {}, appts = {}, today = {}, closedDays = {}, received = {}, speed = {};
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
  return { backlog, open, history, appts, today, received, fair: fair.people, fairDays: fair.days, speed, pace: pace.people, teamMedian: pace.team };
}
/** Suggestions for every new case, oldest first; each pick counts towards the next. */
function assignPlan(settings) {
  const s = settings || asCfg();
  const list = unassignedCases().map(asCase);
  return { list, ctx: assignCtx(s), batch: ENGINE.assignBatch(list, asPeople(), assignCtx(s), s) };
}

/* ---------- doing it ---------- */
/** Assign one case in NetSuite (or open NetSuite if the connector can't yet), and record it. */
async function assignCaseTo(c, who, how) {
  const k = c.key;
  if (AS.busy.has(k)) return false;
  AS.busy.add(k);
  try {
    const canWrite = S.demo || (nsLiveNow() && nsCan("assignCase"));
    if (!canWrite) {
      if (how === "auto") throw new Error(nsLiveNow() ? "the NetSuite connector needs updating (version 4) before the Hub can assign cases" : "NetSuite isn't connected in this Hub");
      openLink(caseUrl(c));
    } else {
      await nsAct("assignCase", { caseId: c.nsId || "d" + k, email: who.email });
      const d = tabCrm(); if (d && d.rows[k]) d.rows[k].assigned = who.name;
    }
    const reason = (who.reasons || []).slice(0, 2).join(", ");
    HUB.cfg.allocations = [...(HUB.cfg.allocations || []), { caseKey: k, client: c.client || "", to: who.email, toName: who.name, at: new Date().toISOString(), by: how === "auto" ? `${asCfg().runnerName || (S.me && S.me.name) || ""} (automatic)` : (S.me && S.me.name) || "",
      reason, finish: who.finish || "", mode: how, done: canWrite }].slice(-300);
    hubLog("allocate", `Case ${k} ${canWrite ? "assigned" : "to be assigned"} to ${who.name} (${reason})`);
    if (canWrite && asCfg().notifyTeams && typeof teamsSendTo === "function" && msSignedIn() && !(S.me && lc(who.email) === lc(S.me.email))) {
      const html = `<p>Hi ${esc(String(who.name).split(" ")[0])}, a new case is yours: <b>CRM ${esc(k)}</b> – ${esc(c.subject || "")} (${esc(c.client || "")}).</p><p>Why you: ${esc(reason)}.${who.finish ? ` Expected done by ${esc(dK(who.finish))}.` : ""}</p>`;
      teamsSendTo(who.email, html).catch(() => null);
    }
    if (!S.demo) { try { await saveCfg(HUB.cfg, `case ${k} assigned to ${who.name}`); } catch (x) { banner("warn", esc(x.message)); } }
    return canWrite;
  } finally { AS.busy.delete(k); }
}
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
      if (grace && c.created && Date.now() - new Date(c.created) < grace) continue;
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
function renderAssign() {
  if (!$("vAssign")) return;
  hubPrepare && hubPrepare();
  loadTeamScheds();
  const s = asCfg();
  $("asMode").innerHTML = `<div class="seg" role="group" aria-label="Auto-assign mode">${[["off", "Off"], ["suggest", "Suggest"], ["auto", "Automatic"]].map(([v, l]) => `<button type="button" data-as-mode="${v}" aria-pressed="${s.mode === v}">${l}</button>`).join("")}</div>`;
  const nsOk = S.demo || (nsLiveNow() && nsCan("assignCase"));
  const runner = s.runnerName || s.runnerHub;
  const why = assignWhyNot();
  $("asHelp").innerHTML = (why && tabCrm() && s.mode !== "off" ? `<div class="banner warn" style="margin-bottom:8px">${why}</div>` : "") + (!tabCrm() ? "No NetSuite cases yet. Go to <b>CRM Cases</b> and click <b>Go live</b>."
    : s.mode === "off" ? "Auto-assign is off. Choose <b>Suggest</b> to see who should take each new case, or <b>Automatic</b> to let the Hub assign them."
    : s.mode === "suggest" ? `The Hub suggests who should take each new case and why. Click <b>Assign</b> to give it to them${nsOk ? " in NetSuite" : " (opens the case in NetSuite until the connector is updated)"}.`
    : `<b>Automatic:</b> new cases are assigned in NetSuite ${S.demo ? "" : `as <b>${esc(runner || "the administrator")}</b>, from their Hub while it is open`}, ${Number(s.graceMinutes) ? `${s.graceMinutes} minutes after they arrive` : "as soon as they arrive"}. Cases marked <b>No automation</b> are left for you.${!iAmAssignRunner() ? ` <span class="muted">This runs in ${esc(runner)}'s Hub, not this one.</span>` : ""}${AS.err ? `<div class="banner warn" style="margin-top:8px">${esc(AS.err)}</div>` : ""}`);
  if (s.mode === "off" || !tabCrm()) { $("asList").innerHTML = ""; }
  else {
    const batch = assignPlan(s).batch.slice().sort(byAge);
    const recent = new Map((HUB.cfg.allocations || []).map((a) => [a.caseKey, a]));
    $("asList").innerHTML = (batch.length ? `<div style="display:flex;justify-content:flex-end;margin:4px 0 8px"><button type="button" class="btn small" data-as-all ${batch.some((x) => x.pick) ? "" : "disabled"}>Assign all as suggested (${batch.filter((x) => x.pick).length})</button></div>` : "")
      + batch.map((x) => {
        const c = x.c, best = x.pick, done = recent.get(c.key), excl = typeof exclusionFor === "function" ? exclusionFor({ caseKey: c.key }) : null;
        const tag = { Easy: "green", Medium: "blue", Hard: "red" }[x.difficulty.level];
        return `<div class="drow asrow">
        <span class="bar ${c.strategic ? "amber" : "blue"}" aria-hidden="true"></span>
        <div class="main"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">${refsHtml({ caseKey: c.key })}<span class="t">${esc(c.subject || "")}</span></div>
          <span class="m">${caseAgeHtml(c)} ${caseEscHtml(c)}</span><span class="m">${[c.client, c.strategic ? "Strategic" : c.clientType, c.product, c.category].filter(Boolean).map(esc).join(" · ")}</span>
          ${devopsCreatedLine(c) ? `<span class="m">${devopsCreatedLine(c)}</span>` : ""}
          <span class="m"><span class="pill ${tag}" title="${esc(x.difficulty.why)}">${x.difficulty.level}</span> about ${esc(String(s.effort[x.difficulty.level]))}h of work · target ${x.targetDays} working days${excl ? ' · <b>No automation</b>' : ""}</span></div>
        <span class="why" style="flex-basis:320px">${best ? `<span>Suggested: <b style="color:var(--ink)">${esc(best.name)}</b> <span class="muted" title="Match score out of 100">${best.score}/100</span></span><span style="display:block;font-weight:400">${esc(best.reasons.slice(0, 5).join(" · "))}</span>${best.warnings.length ? `<span style="display:block;color:var(--amber)">${esc(best.warnings.join(" · "))}</span>` : ""}` : "Nobody available"}
          ${done ? `<span style="display:block;color:var(--green)">${done.done ? "Assigned" : "Sent to NetSuite for"} ${esc(done.toName)} ${esc(ago(new Date(done.at)))}</span>` : ""}
          <button type="button" class="linkbtn" data-as-why="${esc(c.key)}" aria-expanded="${AS.why.has(c.key)}">${AS.why.has(c.key) ? "Hide the comparison" : "Why? Compare everyone"}</button></span>
        <span class="acts"><label class="sr" for="as-${esc(c.key)}">Assign to</label><select class="inp small" id="as-${esc(c.key)}" data-as-pick="${esc(c.key)}">${x.ranked.map((r) => `<option value="${esc(r.email)}" ${best && r.email === best.email ? "selected" : ""} ${r.excluded && !r.full ? "disabled" : ""}>${esc(r.name)}${r.excluded ? ` – ${esc(r.why || "busy")}` : ` – ${r.score}`}</option>`).join("")}</select>
          <button type="button" class="btn small" data-as-go="${esc(c.key)}" ${AS.busy.has(c.key) ? "disabled" : ""}>${AS.busy.has(c.key) ? "Assigning…" : "Assign"}</button></span>
        ${AS.why.has(c.key) ? whyTable(x, s) : ""}
      </div>`;
      }).join("") || '<div class="empty">No new cases waiting for an owner.</div>';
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
  const rows = asPeople().filter((p) => p.assignable !== false).map((p) => {
    const k = lc(p.email), pace = ctx.pace[k] || {}, pf = ({ fast: 0.75, normal: 1, slow: 1.35 }[lc(p.pace)] || (pace.measured ? pace.factor : 1));
    const plan = ENGINE.finishPlan(p, ctx.backlog[k] || 0, 1, s, ctx.appts[k] || []);
    const leave = onLeaveNow(p) ? "On leave now" : p.leaveFrom && p.leaveFrom >= new Date().toISOString().slice(0, 10) ? `Leave ${dK(p.leaveFrom)}${p.leaveTo ? " – " + dK(p.leaveTo) : ""}` : "";
    const wk = (ctx.appts[k] || []).filter((a) => new Date(a) < Date.now() + 7 * 864e5).length;
    const sp = ctx.speed[k] || {}, f = ctx.fair[k];
    const trend = sp.med90 != null && sp.medPrev != null ? (sp.med90 < sp.medPrev * 0.9 ? ' <span style="color:var(--green)" title="Faster than the 3 months before">▲ faster</span>' : sp.med90 > sp.medPrev * 1.1 ? ' <span style="color:var(--amber)" title="Slower than the 3 months before">▼ slower</span>' : ' <span class="muted">steady</span>') : "";
    return `<tr><td class="nowrap"><b>${esc(p.name)}</b> <span class="muted">${esc(p.seniority || "Mid")}</span></td>
      <td>${ctx.open[k] || 0}${p.max ? ` / ${p.max}` : ""}</td><td class="nowrap">${ctx.backlog[k] || 0}h <span class="muted">(${plan.backlogDays} days)</span></td>
      <td class="nowrap">${plan.start ? dK(plan.start) : "—"}</td>
      <td class="nowrap">${f ? `${f.received}h` : "—"} ${fairTag(f)}</td>
      <td class="nowrap">${sp.new30 || 0} new · ${sp.closed30 || 0} closed</td>
      <td class="nowrap">${sp.med90 != null ? `${sp.med90} days` : '<span class="muted">—</span>'}${trend}</td>
      <td class="nowrap">${pf < 0.95 ? "Fast" : pf > 1.1 ? "Slower" : "Normal"} <span class="muted">${p.pace ? "(set)" : pace.measured ? `(measured)` : "(not enough history)"}</span></td>
      <td>${wk}</td><td>${esc(leave)}</td></tr>`;
  });
  $("asCap").innerHTML = rows.join("") || '<tr><td colspan="10" class="empty">Nobody can be assigned cases yet. Add people under Settings › People &amp; access.</td></tr>';
  const fs = Object.values(ctx.fair).filter((f) => f.expected > 0);
  const over = asPeople().filter((p) => ctx.fair[lc(p.email)] && ctx.fair[lc(p.email)].expected > 0 && ctx.fair[lc(p.email)].ratio > 1.3).map((p) => p.name);
  const under = asPeople().filter((p) => ctx.fair[lc(p.email)] && ctx.fair[lc(p.email)].expected > 0 && ctx.fair[lc(p.email)].ratio < 0.7).map((p) => p.name);
  $("asCapSum").innerHTML = !fs.length ? `No new cases in the last ${ctx.fairDays} days yet.`
    : `Last ${ctx.fairDays} days: ${over.length || under.length ? [over.length ? `<b>${esc(over.join(", "))}</b> got more than their share` : "", under.length ? `<b>${esc(under.join(", "))}</b> got less` : ""].filter(Boolean).join("; ") + ". New cases lean towards whoever is under their share." : "new work was shared out fairly."}${ctx.teamMedian != null ? ` Team median time to close: <b>${Math.round(ctx.teamMedian * 10) / 10} days</b>.` : ""}`;
}
const onLeaveNow = (p) => { const t = new Date().toISOString().slice(0, 10); return (p.leaveFrom || p.leaveTo) && (!p.leaveFrom || t >= p.leaveFrom) && (!p.leaveTo || t <= p.leaveTo); };

/* ---------- setup ---------- */
function asDraftNew() {
  const s = JSON.parse(JSON.stringify(asCfg()));
  return { s, people: people().map((p) => ({ email: p.email, name: p.name, active: p.active !== false, assignable: p.assignable !== false, seniority: p.seniority || "Mid", pace: p.pace || "auto", hoursPerDay: p.hoursPerDay || "", max: p.max || "", products: ENGINE.listOf(p.products).join(", "), categories: ENGINE.listOf(p.categories).join(", "), strategic: !!p.strategic, leaveFrom: p.leaveFrom || "", leaveTo: p.leaveTo || "" })) };
}
function renderAssignSetup() {
  const box = $("asSetup"); if (!box) return;
  $("asSetupBtn").setAttribute("aria-expanded", String(AS.open));
  $("asSetupBtn").textContent = AS.open ? "Close setup" : "Set up";
  box.hidden = !AS.open;
  if (!AS.open) return;
  if (!AS.draft) AS.draft = asDraftNew();
  const d = AS.draft, s = d.s;
  const preset = Object.entries(ENGINE.ASSIGN_PRESETS).find(([, p]) => Object.keys(p.w).every((f) => Number(p.w[f]) === Number(s.weights[f])));
  const sel = (name, val, opts, attrs = "") => `<select class="inp small" ${attrs}>${opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? "selected" : ""}>${esc(l)}</option>`; }).join("")}</select>`;
  const chk = (k, label, help) => `<label class="ascheck"><input type="checkbox" data-as-s="${k}" ${s[k] ? "checked" : ""}> <span><b>${label}</b>${help ? `<span class="muted" style="display:block;font-weight:400">${help}</span>` : ""}</span></label>`;
  box.innerHTML = `
  <div class="asstep"><h3>1. What matters most?</h3>
    <p class="help">Start from a preset, then fine-tune with the sliders. Higher means it counts more. Set a slider to 0 to ignore that factor.</p>
    <div class="seg" role="group" aria-label="Presets" style="flex-wrap:wrap;width:fit-content">${Object.entries(ENGINE.ASSIGN_PRESETS).map(([k, p]) => `<button type="button" data-as-preset="${k}" aria-pressed="${preset && preset[0] === k}">${esc(p.label)}</button>`).join("")}</div>
    <div class="asgrid">${ENGINE.ASSIGN_FACTORS.map(([f, l, h]) => `<label class="asslider"><span><b>${esc(l)}</b><span class="muted" style="display:block;font-weight:400;font-size:12.5px">${esc(h)}</span></span>
      <input type="range" min="0" max="100" step="5" value="${Number(s.weights[f]) || 0}" data-as-w="${f}" aria-label="${esc(l)}"><output>${Number(s.weights[f]) || 0}</output></label>`).join("")}</div>
  </div>
  <div class="asstep"><h3>2. Rules that always apply</h3>
    <div class="asgrid">
      ${chk("preferDevopsCreator", "Whoever created the linked DevOps item gets the case", "As long as they're available and can finish in time.")}
      ${chk("hardSeniorOnly", "Hard cases never go to juniors")}
      ${chk("easyToJuniors", "Easy cases go to juniors first", "Keeps seniors free for harder work.")}
      ${chk("requireProduct", "Only to people who know the product", "Otherwise product knowledge is a preference.")}
      ${chk("strategicTrustedOnly", "Strategic clients only to trusted staff", "People ticked as Strategic in the team table.")}
      ${chk("notifyTeams", "Tell the consultant in Teams", "A short Teams message with the case and why they got it.")}
      ${chk("fairCap", "Keep it fair", "Skip anyone who has had 50% more than their share of new work, unless nobody else can finish in time.")}
      <label class="asnum"><b>Fair share is measured over</b><input class="inp small" type="number" min="3" max="60" data-as-s="fairDays" value="${Number(s.fairDays) || 14}"><span class="muted">days</span></label>
      <label class="asnum"><b>Max new cases per person per day</b><input class="inp small" type="number" min="0" max="50" data-as-s="maxPerDay" value="${Number(s.maxPerDay) || 0}"><span class="muted">0 = no limit</span></label>
      <label class="asnum"><b>"Helped recently" means within</b><input class="inp small" type="number" min="7" max="365" data-as-s="continuityDays" value="${Number(s.continuityDays) || 90}"><span class="muted">days</span></label>
      <label class="asnum"><b>Automatic: wait before assigning</b><input class="inp small" type="number" min="0" max="240" data-as-s="graceMinutes" value="${Number(s.graceMinutes) || 0}"><span class="muted">minutes (time to pick it up by hand)</span></label>
    </div>
  </div>
  <div class="asstep"><h3>3. How big is a case?</h3>
    <p class="help">Hours of hands-on work for a normal-paced consultant, and how many working days it may take before it's sitting too long. Slow and fast workers are adjusted automatically.</p>
    <div class="tablebox"><table class="astable" style="width:auto;min-width:0"><thead><tr><th>Difficulty</th><th>Hours of work</th><th>Target (working days)</th></tr></thead><tbody>
      ${["Easy", "Medium", "Hard"].map((l) => `<tr><td><b>${l}</b></td><td><input class="inp small" type="number" min="0.5" max="200" step="0.5" data-as-effort="${l}" value="${Number(s.effort[l])}" aria-label="${l} hours"></td><td><input class="inp small" type="number" min="1" max="60" data-as-target="${l}" value="${Number(s.targetDays[l])}" aria-label="${l} target days"></td></tr>`).join("")}
    </tbody></table></div>
    <h4 style="margin:14px 0 6px">Difficulty rules <span class="muted" style="font-weight:400">(the first rule that matches wins; otherwise <label>${sel("", s.defaultDifficulty, ["Easy", "Medium", "Hard"], 'data-as-s="defaultDifficulty" aria-label="Default difficulty"')}</label>)</span></h4>
    <div id="asRules">${(s.difficultyRules || []).map((r, i) => `<div class="asrule">If ${sel("", r.field, Object.entries(asFieldNames), `data-as-r="${i}" data-k="field" aria-label="Field"`)} ${sel("", r.op, [["is", "is"], ["contains", "contains"], ["oneOf", "is one of"]], `data-as-r="${i}" data-k="op" aria-label="Test"`)}
      <input class="inp small" data-as-r="${i}" data-k="value" value="${esc(r.value || "")}" placeholder="e.g. Data migration" aria-label="Value"> then it's ${sel("", r.level, ["Easy", "Medium", "Hard"], `data-as-r="${i}" data-k="level" aria-label="Difficulty"`)}
      <button type="button" class="btn2 small" data-as-rdel="${i}" aria-label="Remove rule">Remove</button></div>`).join("") || '<p class="muted" style="margin:0">No rules yet: every case counts as the default.</p>'}</div>
    <button type="button" class="btn2 small" data-as-radd style="margin-top:8px">+ Add a difficulty rule</button>
  </div>
  <div class="asstep"><h3>4. Working time</h3>
    <div class="asgrid">
      <label class="asnum"><b>Hours a day spent on cases</b><input class="inp small" type="number" min="1" max="12" step="0.5" data-as-s="hoursPerDay" value="${Number(s.hoursPerDay) || 6}"><span class="muted">per person, unless set below</span></label>
      <label class="asnum"><b>Each appointment takes</b><input class="inp small" type="number" min="0" max="240" step="5" data-as-s="meetingMinutes" value="${Number(s.meetingMinutes) || 45}"><span class="muted">minutes (callbacks, follow-ups, meetings in My schedule)</span></label>
      <label class="asnum" style="grid-column:1/-1"><b>NetSuite names that mean "not assigned yet"</b><input class="inp" data-as-s="queueNames" value="${esc(s.queueNames || "")}" placeholder="Corporate Support, Dealer Support"></label>
    </div>
  </div>
  <div class="asstep"><h3>5. The team</h3>
    <p class="help">Pace "Auto" is measured from how fast each person closed cases over the last 6 months (needs 5 closed cases). Leave and appointments come from each person's schedule.</p>
    <div class="tablebox"><table class="astable" style="min-width:1100px"><thead><tr><th>Gets cases</th><th>Name</th><th>Seniority</th><th>Pace</th><th>Case hours a day</th><th>Max open</th><th>Products</th><th>Categories</th><th>Strategic</th><th>Leave from</th><th>Leave to</th></tr></thead><tbody>
    ${d.people.map((p, i) => `<tr class="${p.active ? "" : "muted"}"><td><input type="checkbox" data-as-p="${i}" data-k="assignable" ${p.assignable ? "checked" : ""} aria-label="${esc(p.name)} gets cases"></td><td class="nowrap"><b>${esc(p.name)}</b>${p.active ? "" : " (inactive)"}</td>
      <td>${sel("", p.seniority, ["Junior", "Mid", "Senior"], `data-as-p="${i}" data-k="seniority" aria-label="Seniority"`)}</td>
      <td>${sel("", p.pace, [["auto", "Auto"], ["fast", "Fast"], ["normal", "Normal"], ["slow", "Slow"]], `data-as-p="${i}" data-k="pace" aria-label="Pace"`)}</td>
      <td><input class="inp small" type="number" min="0" max="12" step="0.5" style="width:70px" data-as-p="${i}" data-k="hoursPerDay" value="${esc(p.hoursPerDay)}" placeholder="${Number(s.hoursPerDay) || 6}" aria-label="Hours a day"></td>
      <td><input class="inp small" type="number" min="0" max="200" style="width:70px" data-as-p="${i}" data-k="max" value="${esc(p.max)}" aria-label="Max open cases"></td>
      <td><input class="inp small" data-as-p="${i}" data-k="products" value="${esc(p.products)}" placeholder="Payroll, Finance" aria-label="Products"></td>
      <td><input class="inp small" data-as-p="${i}" data-k="categories" value="${esc(p.categories)}" placeholder="Payslips, Tax" aria-label="Categories"></td>
      <td><input type="checkbox" data-as-p="${i}" data-k="strategic" ${p.strategic ? "checked" : ""} aria-label="Strategic clients"></td>
      <td><input class="inp small" type="date" data-as-p="${i}" data-k="leaveFrom" value="${esc(p.leaveFrom)}" aria-label="Leave from"></td>
      <td><input class="inp small" type="date" data-as-p="${i}" data-k="leaveTo" value="${esc(p.leaveTo)}" aria-label="Leave to"></td></tr>`).join("")}</tbody></table></div>
  </div>
  <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button type="button" class="btn" data-as-save>Save setup</button><button type="button" class="btn2" data-as-cancel>Undo changes</button><span class="muted" id="asSaved"></span></div>`;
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
}
async function asSaveSetup() {
  const d = AS.draft; if (!d) return;
  const cfg = JSON.parse(JSON.stringify(HUB.cfg));
  const keepMode = { mode: cfg.assign.mode, runnerHub: cfg.assign.runnerHub, runnerName: cfg.assign.runnerName };
  cfg.assign = { ...d.s, ...keepMode, difficultyRules: (d.s.difficultyRules || []).filter((r) => String(r.value || "").trim()) };
  const by = new Map(d.people.map((p) => [lc(p.email), p]));
  cfg.people = cfg.people.map((p) => {
    const x = by.get(lc(p.email)); if (!x) return p;
    return { ...p, assignable: !!x.assignable, seniority: x.seniority, pace: x.pace === "auto" ? "" : x.pace, hoursPerDay: Number(x.hoursPerDay) || "", max: Number(x.max) || p.max,
      products: ENGINE.listOf(x.products), categories: ENGINE.listOf(x.categories), strategic: !!x.strategic, leaveFrom: x.leaveFrom || "", leaveTo: x.leaveTo || "" };
  });
  try { const where = await saveCfg(cfg, "auto-assign setup"); AS.draft = null; banner("info", where === "shared" ? "Auto-assign setup saved for everyone." : "Auto-assign setup saved."); }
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
  v.addEventListener("change", (e) => { if (e.target.closest("#asSetup")) { asReadInput(e.target); if (e.target.dataset.asW === undefined && e.target.dataset.asS !== "queueNames") renderAssignSetup(); } });
  v.addEventListener("click", async (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.asMode) return asSetMode(t.dataset.asMode);
    if (t.id === "asSetupBtn") { AS.open = !AS.open; store.set("sh.asOpen", AS.open); if (!AS.open) AS.draft = null; return renderAssignSetup(); }
    if (t.dataset.asPreset) { AS.draft.s.weights = { ...ENGINE.ASSIGN_PRESETS[t.dataset.asPreset].w }; return renderAssignSetup(); }
    if (t.dataset.asRadd !== undefined) { AS.draft.s.difficultyRules.push({ field: "category", op: "is", value: "", level: "Hard" }); renderAssignSetup(); const last = [...document.querySelectorAll('#asRules [data-k="value"]')].pop(); if (last) last.focus(); return; }
    if (t.dataset.asRdel !== undefined) { AS.draft.s.difficultyRules.splice(Number(t.dataset.asRdel), 1); return renderAssignSetup(); }
    if (t.dataset.asSave !== undefined) return asSaveSetup();
    if (t.dataset.asCancel !== undefined) { AS.draft = null; return renderAssignSetup(); }
    if (t.dataset.asWhy) { const k = t.dataset.asWhy; AS.why.has(k) ? AS.why.delete(k) : AS.why.add(k); return renderAssign(); }
    if (t.dataset.asGo) {
      const k = t.dataset.asGo, pick = document.getElementById("as-" + k);
      const x = assignPlan().batch.find((b) => b.c.key === k); if (!x) return;
      const who = x.ranked.find((r) => r.email === (pick && pick.value)) || x.pick; if (!who) return;
      t.disabled = true; t.textContent = "Assigning…";
      try { const ok = await assignCaseTo(x.c, who, "manual"); banner("info", ok ? `Case ${esc(k)} assigned to ${esc(who.name)}.` : `Case ${esc(k)} opened in NetSuite: set <b>Assigned To</b> to ${esc(who.name)}.`); }
      catch (err) { banner("err", `Couldn't assign case ${esc(k)}: ${esc(err.message)}`); }
      return renderAssign();
    }
    if (t.dataset.asAll !== undefined) {
      const { batch } = assignPlan(), go = batch.filter((x) => x.pick);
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

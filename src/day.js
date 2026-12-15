/* =====================================================================
   AHT Support Hub – My day for consultants: the one place to see and do the work.
   - "Up next": the single most important thing, with the buttons to deal with it.
   - Work as a list grouped by what it needs (Do first / Keep it moving / Waiting on DevOps / On track),
     each with its main button and Open CRM / Open DevOps (new tab).
   - A work timer that keeps running across screens; Stop opens the case's time entry, filled in.
   ===================================================================== */
S.dayMode = store.get("sh.dayMode", "cards");
S.qtime = "";            // the row whose "Log activity" box is open
S.qtimeMsg = {};
S.qtDraft = {};          // what was typed, kept when saving fails
/* The timer only ever starts when the consultant clicks Start timer. A timer left from an earlier visit
   is NOT picked up again by itself: the Hub asks whether to carry on, log the time, or discard it. */
S.workTimer = null;                                   // { caseKey, devopsId, title, start }
const workTimerOk = (t) => !!(t && typeof t === "object" && Number(t.start) > 0 && (t.caseKey || t.devopsId));
S.timerLeft = (() => { const t = store.get("sh.timer", null); store.del("sh.timer"); return workTimerOk(t) && !t.demo ? t : null; })();

const dayCaseOf = (r) => (r.kind === "case" ? r.key : (r.refs.cases || [])[0] || "");
/* ---------- Two kinds of work: active support (the case is with us) and work that went to development ---------- */
S.dayLane = store.get("sh.dayLane", "all");
S.dayTones = store.get("sh.dayTones", []);
S.dayOwner = "";
const LANES = {
  team: { l: "Not assigned (team)", s: "New cases nobody has yet: anyone in the team can take one. Most important first, then oldest", cls: "lane-team" },
  support: { l: "Active support", s: "With us: new cases, follow-ups, DevOps assigned to support, cases to close", cls: "lane-sup" },
  dev: { l: "With development", s: "Escalated to DevOps and with the developers: keep the client posted", cls: "lane-dev" },
};
const TONES = [["red", "Urgent"], ["orange", "Soon"], ["green", "On track"]];
const laneBadge = (r) => `<span class="lane ${LANES[r.lane === "dev" ? "dev" : "support"].cls}">${LANES[r.lane === "dev" ? "dev" : "support"].l}</span>`;
/** The lane switch, the status filter and (Everyone) the work per consultant, above the list. */
function renderDayLanes(rows, base, view) {
  const box = $("dayLanes"); if (!box) return;
  const inLane = (r, l) => l === "all" || r.lane === l;
  const cnt = (l) => { const xs = base.filter((r) => inLane(r, l)); return { n: xs.length, red: xs.filter((r) => r.tone === "red").length, orange: xs.filter((r) => r.tone === "orange").length }; };
  const tab = (l, label, sub) => { const c = cnt(l);
    return `<button type="button" class="lanetab ${l === "all" ? "" : LANES[l].cls}" data-dlane="${l}" aria-pressed="${S.dayLane === l}" title="${esc(sub || "")}"><span class="lanel">${label}</span><span class="lanen">${c.n}</span><span class="lanes">${c.red ? `<span class="pri red"><span class="dot"></span>${c.red} urgent</span>` : ""}${c.orange ? `<span class="pri orange"><span class="dot"></span>${c.orange} soon</span>` : ""}${!c.red && !c.orange ? '<span class="muted">nothing pressing</span>' : ""}</span></button>`; };
  const laneRows = S.dayLane === "team" ? dayTeamQueue() : base.filter((r) => inLane(r, S.dayLane));
  const owners = view.all ? [...new Set(rows.map((r) => r.owner).filter(Boolean))].sort((a, b) => a.localeCompare(b)) : [];
  const tq = dayTeamQueue(), tcnt = { n: tq.length, red: tq.filter((x) => x.tone === "red").length, orange: tq.filter((x) => x.tone === "orange").length };
  const teamTab = `<button type="button" class="lanetab lane-team" data-dlane="team" aria-pressed="${S.dayLane === "team"}" title="${esc(LANES.team.s)}"><span class="lanel">${LANES.team.l}</span><span class="lanen">${tcnt.n}</span><span class="lanes">${tcnt.red ? `<span class="pri red"><span class="dot"></span>${tcnt.red} urgent</span>` : ""}${tcnt.orange ? `<span class="pri orange"><span class="dot"></span>${tcnt.orange} soon</span>` : ""}${!tcnt.red && !tcnt.orange ? `<span class="muted">${tcnt.n ? "all new" : "nothing waiting"}</span>` : ""}</span></button>`;
  box.innerHTML = `<div class="lanetabs" role="group" aria-label="Which work">${teamTab}${tab("support", LANES.support.l, LANES.support.s)}${tab("dev", LANES.dev.l, LANES.dev.s)}${tab("all", "All my work".replace("my ", view.self ? "my " : ""), "Both, in two sections")}</div>
    <div class="tonefilter" role="group" aria-label="Status"><span class="muted" style="font-size:13px">Status:</span>${TONES.map(([t, l]) => `<button type="button" class="chip tonechip" data-dtone="${t}" aria-pressed="${S.dayTones.includes(t)}"><span class="pri ${t}"><span class="dot"></span>${l}</span> <b>${laneRows.filter((r) => r.tone === t).length}</b></button>`).join("")}${S.dayTones.length ? '<button type="button" class="linkbtn" data-dtone="">Show all statuses</button>' : ""}
      <span class="muted" style="font-size:12.5px">${esc(S.dayLane === "all" ? "Active support and work with development, in two sections" : (LANES[S.dayLane] || LANES.support).s)}</span></div>
    ${owners.length && S.dayLane !== "team" ? `<div class="ownerstrip" role="group" aria-label="Consultant"><button type="button" class="chip" data-downer="" aria-pressed="${!S.dayOwner}">Everyone</button>${owners.map((o) => { const xs = rows.filter((r) => r.owner === o), sup = xs.filter((r) => r.lane !== "dev"), dev = xs.filter((r) => r.lane === "dev"), red = xs.filter((r) => r.tone === "red").length;
      return `<button type="button" class="chip ownchip" data-downer="${esc(o)}" aria-pressed="${S.dayOwner === o}"><b>${esc(o)}</b> <span>${sup.length} support</span> · <span>${dev.length} dev</span>${red ? ` <span class="pri red"><span class="dot"></span>${red}</span>` : ""}</button>`; }).join("")}</div>` : ""}`;
}
document.addEventListener("click", (e) => {
  if (!e.target.closest || !e.target.closest("#vDay")) return;
  const ln = e.target.closest("[data-dlane]"); if (ln) { S.dayLane = ln.dataset.dlane; store.set("sh.dayLane", S.dayLane); S.dayTile = ""; renderDay(); return; }
  const tn = e.target.closest("[data-dtone]"); if (tn) { const t = tn.dataset.dtone; S.dayTones = !t ? [] : S.dayTones.includes(t) ? S.dayTones.filter((x) => x !== t) : [...S.dayTones, t]; store.set("sh.dayTones", S.dayTones); renderDay(); return; }
  const ow = e.target.closest("[data-downer]"); if (ow) { S.dayOwner = ow.dataset.downer; renderDay(); }
});
/* ---------- Not assigned (team): the cases nobody has yet, for everyone to take ----------
   Same order as Not assigned: ★ jump-the-queue clients, then Project, Strategic, Dealer, Corporate, the rest; oldest first. */
function dayTeamQueue() {
  if (typeof unassignedCases !== "function" || !tabCrm()) return [];
  const now = Date.now();
  return unassignedCases().map(asCase)
    .sort((a, b) => (!!b.prioClient - !!a.prioClient) || (ENGINE.queueRank(a) - ENGINE.queueRank(b)) || (new Date(a.created || now) - new Date(b.created || now)) || String(a.key).localeCompare(String(b.key), undefined, { numeric: true }))
    .map((c, i) => { const age = c.created ? now - new Date(c.created) : 0; return { c, pos: i + 1, tone: age > 2 * 864e5 ? "red" : age > 4 * 36e5 ? "orange" : "green" }; });
}
/** A category rule that keeps this case for other people ("Only these people"): why I can't take it, or "". */
function dayTakeBlock(c, me) {
  const r = c && c.categoryRule; if (!r || r.mode === "prefer" || !me || !me.email) return "";
  return (r.people || []).map(lc).includes(lc(me.email)) ? "" : `Category ${r.hit}: only for ${(r.names || r.people).join(", ")}`;
}
/** Who "Grab" gives the case to: me, with my email (from People & access when the sign-in has none). */
function dayTaker() {
  const me = meP(); if (!me) return null;
  if (me.email) return me;
  const p = people().find((x) => x.email && me.name && (lc(x.name) === lc(me.name) || ENGINE.samePerson(me.name, x)));
  return p ? { ...me, email: p.email, name: p.name || me.name } : me;
}
function dayTeamCards() {
  const all = dayTeamQueue(), list = all.filter((x) => !S.dayTones.length || S.dayTones.includes(x.tone));
  const q = lc(($("dayQ") && $("dayQ").value) || "").trim();
  const shown = list.filter((x) => !q || lc([x.c.key, x.c.subject, x.c.client, x.c.product].join(" ")).includes(q));
  if (!shown.length) return `<div class="empty" style="padding:24px 0">${all.length ? "Nothing matches." : "No new cases waiting. Nice."}</div>`;
  const me = dayTaker(), canTake = !!(me && me.email);
  return `<div class="help" style="margin:0 0 8px">${plural(all.length, "case")} nobody has yet, most important first (★ priority clients, then Project, Strategic, Dealer, Corporate, the rest), then the oldest. <b>Grab</b> makes it yours in NetSuite.</div>
  <div class="wklist">${shown.slice(0, S.dayLimit).map((x) => { const c = x.c, k = c.key;
    const gl = typeof clientGlow === "function" ? clientGlow(c.client, c.mails || c.email, k) : { colour: "" };
    const busy = typeof AS !== "undefined" && AS.busy.has(k), u = caseUrl(c);
    return `<article class="wkcard pri-${x.tone}${gl.colour ? ` wkglow glow-${gl.colour}` : ""}">
      <div class="wkmain"><div class="wkrefs"><span class="lane lane-team">#${x.pos} in the queue</span>${refsHtml({ caseKey: k })}</div>
        <button type="button" class="wktitle linkbtn" data-wcl-case="${esc(k)}">${esc(c.subject || "(no subject)")}</button>
        <div class="wkmeta">${gl.colour || c.prioClient ? `<span class="stratbadge glow-${gl.colour || "red"}">★ ${esc(c.prioClient ? "Priority" : gl.type)} customer</span> ` : ""}${[c.client, c.product, c.category, c.assigned ? "in " + c.assigned : ""].filter(Boolean).map(esc).join(" · ")}</div>
        <div class="wkmeta" style="display:flex;flex-wrap:wrap;gap:4px 0">${typeof caseAgeHtml === "function" ? caseAgeHtml(c) : ""}${typeof caseEscHtml === "function" ? caseEscHtml(c) : ""}</div>
        <div class="wkwhy why-${x.tone}"><span class="pri ${x.tone}"><span class="dot" aria-hidden="true"></span>${{ red: "Urgent", orange: "Soon", green: "On track" }[x.tone]}</span> <span class="nextk">Next step:</span> someone needs to grab it</div></div>
      ${(() => { const only = dayTakeBlock(c, me); return only ? `<div class="wkacts wkstack"><button type="button" class="btn small" disabled title="${esc(only)}">Grab</button><span class="muted" style="font-size:12px;max-width:180px">${esc(only)}</span>` : `<div class="wkacts wkstack"><button type="button" class="btn small" data-take="${esc(k)}" ${canTake && !busy ? "" : "disabled"} ${canTake ? "" : 'title="The Hub needs your email under Settings first"'}>${busy ? "Grabbing…" : "Grab"}</button>`; })()}
        <button type="button" class="btn2 small" data-wcl-case="${esc(k)}">Open</button>
        <button type="button" class="btn2 small" data-open="${esc(u)}" ${u ? "" : "disabled"}>Open CRM</button></div>
    </article>`; }).join("")}</div>
  ${shown.length > S.dayLimit ? `<button type="button" class="btn2 small" data-dmore-team>Show all ${shown.length}</button>` : ""}`;
}
document.addEventListener("click", async (e) => {
  const mt = e.target.closest && e.target.closest("[data-dmore-team]"); if (mt) { S.dayLimit = 1000; renderDay(); return; }
  const b = e.target.closest && e.target.closest("[data-take]"); if (!b) return;
  const k = b.dataset.take, x = dayTeamQueue().find((y) => y.c.key === k), me = dayTaker();
  if (!x || !me || !me.email) return;
  { const no = dayTakeBlock(x.c, me); if (no) { banner("warn", esc(no) + "."); return; } }
  b.disabled = true; b.textContent = "Grabbing…";
  await dayGrab(x.c, me);
});
/** Grab (15 Dec 2026, Michael): exactly what "Reassign the case to" in the case does, with the person who clicked Grab
    filled in: the case opens on Overview, their name is chosen in "Reassign the case to" and Reassign runs. */
async function dayGrab(c, me) {
  const k = c.key, fromQueue = (() => { const d = tabCrm(); return (d && d.rows[k] && d.rows[k].assigned) || c.assigned || ""; })();
  const who = people().find((p) => lc(p.email) === lc(me.email)) || me;
  if (!(S.demo || (nsLiveNow() && nsCan("assignCase")))) {           // NetSuite not connected here: open the case in NetSuite instead
    openLink(caseUrl(c)); banner("info", `Case ${esc(k)} opened in NetSuite: set <b>Assigned To</b> to yourself.`); renderDay(); return false;
  }
  if (typeof caseQueueType === "function") caseQueueType(k);          // remember the queue it came from (its type and glow stay)
  openWork({ caseKey: k, tab: "overview" });
  // wait for the case from NetSuite (the Reassign field needs it)
  for (let i = 0; i < 120 && W.caseKey === k && !(W.ns && W.ns.case) && !W.nsErr; i++) await new Promise((r) => setTimeout(r, 250));
  if (W.caseKey !== k) return false;
  if (!(W.ns && W.ns.case)) { banner("err", `Couldn't grab case ${esc(k)}: ${esc(W.nsErr || "NetSuite didn't send the case")}`); return false; }
  W.f.reCase = lc(who.email); W.f.reCaseTeams = "";                  // your own case: no Teams message
  wRender();
  const btn = $("wBody") && $("wBody").querySelector('[data-w="reassignCase"]');
  if (!btn) { banner("err", `Couldn't grab case ${esc(k)}: the Reassign field isn't available.`); return false; }
  btn.click();
  for (let i = 0; i < 240 && W.busy.reCase !== false; i++) await new Promise((r) => setTimeout(r, 250));
  for (let i = 0; i < 240 && W.busy.reCase; i++) await new Promise((r) => setTimeout(r, 250));
  const m = W.msg.reCase, ok = !!(m && m.ok);
  if (ok) {
    // recorded like any assignment: where it came from (response-time target, queue colour), no Teams message to yourself
    HUB.cfg.allocations = [...(HUB.cfg.allocations || []), { caseKey: k, client: c.client || "", queue: fromQueue, to: lc(who.email), toName: who.name, at: new Date().toISOString(), by: (S.me && S.me.name) || who.name || "", reason: "grabbed it from the team queue", mode: "manual", done: true, teams: "own case" }].slice(-300);
    if (typeof asToldMark === "function") asToldMark(k, who.email, "own case");
    hubLog("allocate", `Case ${k} grabbed by ${who.name}`);
    if (!S.demo && (typeof HOST === "undefined" || !HOST.on || isUnlocked())) { try { await saveCfg(HUB.cfg, `case ${k} grabbed by ${who.name}`); } catch (x) { /* the case is theirs; the note is only for the Hub */ } }
    W.msg.reCase = { ok: true, text: `Case ${k} is yours now. It's on your My day under Active support.` }; wRender();
    banner("info", `Case ${esc(k)} is yours now. It's on your My day under Active support.`);
    if (typeof hubCaseTouched === "function") hubCaseTouched(k);
  } else banner("err", `Couldn't grab case ${esc(k)}: ${esc((m && m.text) || "the reassign didn't finish")}`);
  try { render(); } catch (x) { renderDay(); }
  return ok;
}
const DAY_GROUPS = [
  { id: "first", label: "Do first", help: "Overdue, reminders, new cases and work due soon", test: (r) => r.rank <= 3 },
  { id: "moving", label: "Keep it moving", help: "No update for a while", test: (r) => r.rank === 4 },
  { id: "waiting", label: "Waiting for development", help: "The DevOps work is with the developers. Keep the client posted", test: (r) => r.rank === 5 },
  { id: "ok", label: "On track", help: "", test: (r) => r.rank >= 6 },
];
/** When the CRM case and its DevOps item were created (the DevOps item: the row's own, or the case's first open one). */
function dayCreatedOf(r) {
  const ck = dayCaseOf(r), ci = ck ? caseInfo(ck) : null;
  let d = null;
  if (r.kind === "do") d = doById(r.id);
  else { const ds = devopsOfCase(ck).map(doById).filter(Boolean); d = ds.find((x) => !isDoClosed(x)) || ds[0] || null; }
  return { crm: ci && ci.created ? ci.created : null, devops: d && d.created ? d.created : null };
}
const dayCreatedSort = (r) => { const c = dayCreatedOf(r), x = c.crm || c.devops; return x ? new Date(x).getTime() : null; };
const dayDate = (d) => (d ? new Date(d).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "");
/** The time of day (24-hour, e.g. 14:05); empty when only a date is known (exactly midnight). */
const dayTime = (d) => { if (!d) return ""; const x = new Date(d); if (isNaN(x) || (x.getHours() === 0 && x.getMinutes() === 0 && x.getSeconds() === 0)) return ""; return `${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`; };
/** Two statuses per ticket: the CRM case and its DevOps item(s), each with a robot for its last update and whose move it is. */
function dayStatusLines(r) {
  const T = (HUB.cfg && HUB.cfg.targets) || ENGINE.DEFAULT_TARGETS, ck = dayCaseOf(r), ci = ck ? caseInfo(ck) : null;
  const support = typeof supportPeople === "function" ? supportPeople() : people().filter((p) => p.email);   // the Development team isn't "us"
  const ROBOT = { green: "Updated recently", orange: "Due for an update", red: `No update for more than ${T.updateDays} days`, grey: "Last update not known" };
  const line = (kind, ref, status, when, w, created) => {
    const rb = ENGINE.robot(when, T.updateDays);
    return `<div class="wkstat"><span class="robot ${rb.tone}" role="img" aria-label="${esc(ROBOT[rb.tone])}" title="${esc(ROBOT[rb.tone])}"></span>
      <b class="wkstatk">${kind}${ref ? ` ${esc(ref)}` : ""}</b><span class="wkstats">${esc(status || "No status")}</span>
      <span class="muted">${created ? `created <b class="wkcreated">${esc(dayDate(created))}</b>${dayTime(created) ? ` <b class="wktime">${esc(dayTime(created))}</b>` : ""} · ` : ""}${when ? `updated ${esc(ago(new Date(when)))}` : "update date not known"}</span>
      <span class="waiton w-${w.who}">Waiting on: <b>${esc(w.label)}</b></span></div>`;
  };
  const out = [];
  if (ci) out.push(line("CRM", "", ci.status, ci.modified, ENGINE.crmWaitingOn(ci), ci.created));
  else if (r.kind === "do") out.push(`<div class="wkstat"><span class="robot grey" aria-hidden="true"></span><b class="wkstatk">CRM</b><span class="muted">No CRM case linked</span></div>`);
  const ds = (r.kind === "do" ? [doById(r.id)] : devopsOfCase(ck).map(doById)).filter(Boolean);
  const open = ds.filter((x) => !isDoClosed(x)), show = (open.length ? open : ds).slice(0, 2);
  show.forEach((x) => out.push(line("DevOps", show.length > 1 || r.kind === "case" ? x.id : "", x.state, x.changed,
    ENGINE.devopsWaitingOn({ ...x, closed: isDoClosed(x) }, { backStates: (HUB.cfg && HUB.cfg.assign && HUB.cfg.assign.devopsBackStates) || null, support, caseOpen: !!(ci && !ci.closed), caseOwner: ci && ci.assigned }), x.created)));
  if ((open.length ? open : ds).length > 2) out.push(`<div class="wkstat muted">+${(open.length ? open : ds).length - 2} more DevOps item(s)</div>`);
  if (!ds.length && r.kind === "case") out.push(`<div class="wkstat"><span class="robot grey" aria-hidden="true"></span><b class="wkstatk">DevOps</b><span class="muted">None linked</span></div>`);
  return `<div class="wkstatus">${out.join("")}</div>`;
}
/** White "Open CRM" and "Open DevOps" buttons: open the case in NetSuite and the DevOps item in DevOps, in a new tab. */
function dayOpenLinks(r, ck, ci, size = "") {
  let d = r.kind === "do" ? doById(r.id) : null;
  if (!d && ck) { const ds = devopsOfCase(ck).map(doById).filter(Boolean); d = ds.find((x) => !isDoClosed(x)) || ds[0] || null; }
  const crmUrl = ci ? safeUrl(caseUrl(ci)) : "", doUrl = d ? safeUrl(d.url) : "";
  const btn = (url, label, none) => url ? `<a class="btn2 ${size}" href="${esc(url)}" target="_blank" rel="noopener">${label}</a>` : `<button type="button" class="btn2 ${size}" disabled title="${esc(none)}">${label}</button>`;
  return btn(crmUrl, "Open CRM", "No CRM case linked") + btn(doUrl, "Open DevOps", "No DevOps item linked");
}
function dayCard(r) {
  const ck = dayCaseOf(r), key = r.kind + ":" + r.nr, open = S.qtime === key;
  const ci = ck ? caseInfo(ck) : null, canNs = !!ci;
  const timing = S.workTimer && ((ck && S.workTimer.caseKey === ck) || (r.kind === "do" && S.workTimer.devopsId === r.id));
  const PRI = { red: "Urgent", orange: "Soon", green: "On track" };
  // a flashing glow in the colour set for the client's type (Strategic red, Dealer blue, …) draws the consultant's eye
  const client = r.client || (ci && ci.client) || "", gl = typeof clientGlow === "function" ? clientGlow(client, ci && (ci.mails || ci.email), ci && ci.key) : { colour: "" };
  return `<article class="wkcard pri-${r.tone}${gl.colour ? ` wkglow glow-${gl.colour}` : ""}" aria-label="${esc(r.title)}${gl.colour ? ` (${esc(gl.type)} customer)` : ""}">
    <div class="wkmain">
      <div class="wkrefs">${laneBadge(r)}${r.owner ? `<span class="chip schedwho">${esc(r.owner)}</span>` : ""}${refsHtml(r.kind === "case" ? { caseKey: r.nr } : { devopsId: r.id })}${typeof exclBadge === "function" ? exclBadge(r.kind === "case" ? { caseKey: r.nr } : { devopsId: r.id }) : ""}</div>
      <button type="button" class="wktitle linkbtn" data-insight-${r.kind === "case" ? "case" : "do"}="${esc(r.nr)}">${esc(r.title)}</button>
      <div class="wkmeta">${gl.colour ? `<span class="stratbadge glow-${gl.colour}">★ ${esc(gl.type)} customer</span> ` : ""}${[r.client, r.product].filter(Boolean).map((x) => (typeof isAnonClient === "function" && isAnonClient(x) ? '<span class="anonflag">⚠ Client not linked</span>' : esc(x))).join(" · ")}</div>
      ${dayStatusLines(r)}
      <div class="wkwhy why-${r.tone}"><span class="pri ${r.tone}"><span class="dot" aria-hidden="true"></span>${PRI[r.tone]}</span> <span class="nextk">Next step:</span> ${esc(r.why)}</div>
    </div>
    <div class="wkacts wkstack">
      <button type="button" class="btn small" data-insight-${r.kind === "case" ? "case" : "do"}="${esc(r.nr)}" data-wtab-open="${r.kind === "case" ? "overview" : "devops"}">${r.kind === "case" ? (r.flags.closeCase ? "Close the case" : "Open") : r.flags.closeDo ? "Close DevOps" : "Update DevOps"}</button>
      ${dayOpenLinks(r, ck, ci, "small")}
      ${timing ? `<button type="button" class="btn2 small timing" data-wk-timer="${esc(key)}" data-case="${esc(ck)}" data-do="${r.kind === "do" ? r.id : ""}" data-title="${esc(r.title)}">Stop timer</button>` : ""}
    </div>
    ${open ? dayQuickTime(key, ck) : ""}
  </article>`;
}
function dayQuickTime(key, ck) {
  const m = S.qtimeMsg[key];
  return `<div class="wkqt" data-qt-box="${esc(key)}">
    <span class="wkqtl">Log an activity on CRM ${esc(ck)} <span class="muted" style="font-weight:400">(a Completed task on the case, with your time)</span>:</span>
    <span class="wchips">${TIME_CHIPS.map(([l, v]) => `<button type="button" class="chip" data-qt-quick="${v}" data-label="${l}">${l}</button>`).join("")}</span>
    <label class="sr" for="qt-${esc(key)}">Time spent (h:mm)</label><input class="inp small" id="qt-${esc(key)}" data-qt-time value="${esc((S.qtDraft[key] || {}).time || "")}" placeholder="0:00" inputmode="numeric" style="width:90px;font-variant-numeric:tabular-nums" title="h:mm">
    <label class="sr" for="qtt-${esc(key)}">Task title (required)</label><input class="inp small" id="qtt-${esc(key)}" data-qt-title value="${esc((S.qtDraft[key] || {}).title || "")}" placeholder="Task title *" style="flex:1 1 200px" maxlength="200" required aria-required="true">
    <label class="sr" for="qtm-${esc(key)}">What did you do - Detailed feedback required</label><textarea class="inp small" id="qtm-${esc(key)}" data-qt-memo rows="2" placeholder="What did you do - Detailed feedback required *" style="flex:1 1 100%;font-family:inherit" maxlength="3900" required aria-required="true">${esc((S.qtDraft[key] || {}).memo || "")}</textarea>
    <button type="button" class="btn small" data-qt-save="${esc(ck)}">Save activity</button><button type="button" class="btn2 small" data-qtime="${esc(key)}">Cancel</button>
    ${m ? `<span class="${m.ok ? "okmsg" : "errmsg"}" role="status">${esc(m.text)}</span>` : ""}
  </div>`;
}
function dayCards(list, rows, loading) {
  if (!list.length) return `<div class="empty" style="padding:24px 0">${rows.length ? "Nothing matches." : loading ? "Loading…" : "No open work right now. Nice."}</div>`;
  const shown = list.slice(0, S.dayLimit);
  if (S.dayTile || S.daySort.key !== "rank") return `<div class="wklist">${shown.map(dayCard).join("")}</div>`;
  // by status (Urgent, Soon, On track); on All, first Active support, then With development
  const byTone = (xs) => TONES.map(([t, l]) => { const ys = xs.filter((r) => r.tone === t); return ys.length ? `<div class="wkgroup"><h3><span class="pri ${t}"><span class="dot" aria-hidden="true"></span>${l}</span> <span class="wcount">${ys.length}</span></h3><div class="wklist">${ys.map(dayCard).join("")}</div></div>` : ""; }).join("");
  if (S.dayLane !== "all") return byTone(shown);
  return ["support", "dev"].map((l) => { const xs = shown.filter((r) => (l === "dev") === (r.lane === "dev")); return xs.length ? `<section class="lanesec ${LANES[l].cls}" aria-label="${esc(LANES[l].l)}"><h3 class="laneh">${esc(LANES[l].l)} <span class="wcount">${xs.length}</span><span class="muted">${esc(LANES[l].s)}</span></h3>${byTone(xs)}</section>` : ""; }).join("");
}
/** The one thing to do now. */
function dayUpNext(rows, view) {
  const r = rows[0];
  if (!r || r.rank > 4) return "";
  const ck = dayCaseOf(r);
  return `<section class="upnext pri-${r.tone}" aria-labelledby="upNextH">
    <div class="upnextl"><span class="upnextk" id="upNextH">${view.self ? "Up next" : "Their next item"}</span>
      <span class="upnextt">${esc(r.title)}</span>
      <span class="upnextm">${refsHtml(r.kind === "case" ? { caseKey: r.nr } : { devopsId: r.id })}${r.client ? ` · ${typeof isAnonClient === "function" && isAnonClient(r.client) ? '<span class="anonflag">⚠ Client not linked</span>' : esc(r.client)}` : ""}</span>
      <span class="upnextw why-${r.tone}">${esc(r.why)}</span></div>
    ${view.self ? `<div class="wkacts"><button type="button" class="btn" data-insight-${r.kind === "case" ? "case" : "do"}="${esc(r.nr)}" data-wtab-open="${r.kind === "case" ? "overview" : "devops"}">Open</button>${dayOpenLinks(r, ck, ck ? caseInfo(ck) : null)}</div>` : ""}
  </section>`;
}

/* ---------- actions on My day ---------- */
$("vDay").addEventListener("click", async (e) => {
  const md = e.target.closest("[data-dmode]");
  if (md) { S.dayMode = md.dataset.dmode; store.set("sh.dayMode", S.dayMode); renderDay(); return; }
  const em = e.target.closest("[data-wk-email]");
  if (em) { openWork({ caseKey: em.dataset.wkEmail, tab: "emails" }); W.f.compose = true; wRender(); return; }
  const qt = e.target.closest("[data-qtime]");
  if (qt) { S.qtime = S.qtime === qt.dataset.qtime ? "" : qt.dataset.qtime; delete S.qtimeMsg[S.qtime]; renderDay(); const i = document.querySelector("[data-qt-time]"); if (i) i.focus(); return; }
  const qq = e.target.closest("[data-qt-quick]");
  if (qq) { const box = qq.closest("[data-qt-box]"); const i = box.querySelector("[data-qt-time]"); i.value = fmtHM(Number(qq.dataset.qtQuick)); box.querySelectorAll("[data-qt-quick]").forEach((c) => c.setAttribute("aria-pressed", String(c === qq))); box.querySelector("[data-qt-title]").focus(); return; }
  const sv = e.target.closest("[data-qt-save]");
  if (sv) {
    const box = sv.closest("[data-qt-box]"), key = box.dataset.qtBox, ck = sv.dataset.qtSave, ci = caseInfo(ck);
    const mins = ENGINE.parseDuration(box.querySelector("[data-qt-time]").value), memo = box.querySelector("[data-qt-memo]").value.trim(), title = box.querySelector("[data-qt-title]").value.trim();
    S.qtDraft[key] = { time: box.querySelector("[data-qt-time]").value, memo, title };
    if (!title) { S.qtimeMsg[key] = { ok: false, text: "Give the task a title first." }; renderDay(); const f = document.querySelector("[data-qt-title]"); if (f) f.focus(); return; }
    if (!memo) { S.qtimeMsg[key] = { ok: false, text: "Fill in What did you do - Detailed feedback required." }; renderDay(); const f = document.querySelector("[data-qt-memo]"); if (f) f.focus(); return; }
    if (!mins) { S.qtimeMsg[key] = { ok: false, text: "Pick a time, or type it as h:mm, for example 0:45 or 1:15." }; renderDay(); return; }
    if (!ci || !(ci.nsId || S.demo)) { S.qtimeMsg[key] = { ok: false, text: "The Hub doesn't have this case's NetSuite ID yet. Open the case to log the activity." }; renderDay(); return; }
    sv.disabled = true; sv.textContent = "Saving…";
    try {
      await nsLogTime({ caseId: ci.nsId || "d" + ck, date: dateIsoA(new Date()), minutes: mins, memo, notes: memo, taskTitle: title, done: true });
      S.qtime = ""; delete S.qtDraft[key]; banner("info", `Activity saved on case ${esc(ck)} as Completed, with ${fmtHM(mins)}: “${esc(title.slice(0, 60))}”.`);
    } catch (x) { S.qtimeMsg[key] = { ok: false, text: x.message }; }
    renderDay(); return;
  }
  const tm = e.target.closest("[data-wk-timer]");
  if (tm) { dayTimerToggle({ caseKey: tm.dataset.case, devopsId: tm.dataset.do ? Number(tm.dataset.do) : null, title: tm.dataset.title }); return; }
  if (e.target.closest("#dayPlan")) { aiPlanDay(doNextRows(dayPerson()).map((r) => ({ ref: r.kind === "case" ? "CRM " + r.nr : "DevOps " + r.nr, title: r.title, client: r.client, why: r.why }))); return; }
  if (e.target.closest("#dayAiClose")) { AI.dayOut = ""; renderDay(); }
});
$("vDay").addEventListener("change", (e) => { if (e.target.matches && e.target.matches("[data-qt-time]")) { const m = ENGINE.parseDuration(e.target.value); if (m) e.target.value = fmtHM(m); } });
$("vDay").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName !== "TEXTAREA" && e.target.closest("[data-qt-box]")) { e.preventDefault(); const b = e.target.closest("[data-qt-box]").querySelector("[data-qt-save]"); if (b) b.click(); } });

/* ---------- the work timer ---------- */
function dayTimerToggle(t) {
  if (S.workTimer && ((t.caseKey && S.workTimer.caseKey === t.caseKey) || (t.devopsId && S.workTimer.devopsId === t.devopsId))) return dayTimerStop();
  if (S.workTimer && !confirm(`Stop the timer on "${S.workTimer.title}" and start one on "${t.title}"?`)) return;
  if (S.workTimer) dayTimerStop(true);
  S.workTimer = { ...t, start: Date.now(), demo: !!S.demo }; S.timerLeft = null; store.set("sh.timer", S.workTimer); dayTimerPaint(); renderDay();
}
function dayTimerStop(quiet) {
  const t = S.workTimer; if (!t) return;
  const mins = Math.max(1, Math.round((Date.now() - t.start) / 60000));
  S.workTimer = null; store.del("sh.timer"); dayTimerPaint();
  if (quiet) return;
  if (t.caseKey) { openWork({ caseKey: t.caseKey, tab: "work" }); W.f.tmTime = fmtHM(mins); wRender(); const m = $("wBody").querySelector('[data-wf="acTitle"]'); if (m) m.focus(); banner("info", `Timer stopped: ${fmtHM(mins)}. Fill in the task title and what you did, then click <b>Save activity</b>.`); }
  else banner("info", `Timer stopped: ${fmtHM(mins)} on DevOps ${t.devopsId}. This item has no CRM case to log time on.`);
  if (S.view === "day") renderDay();
}
function dayTimerPaint() {
  if (S.workTimer && !workTimerOk(S.workTimer)) { S.workTimer = null; store.del("sh.timer"); }
  if (S.workTimer && S.workTimer.demo && !S.demo) { S.workTimer = null; store.del("sh.timer"); }
  let el = $("timerPill");
  if (!S.workTimer) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("button"); el.type = "button"; el.id = "timerPill"; el.className = "timerpill"; const tr = document.querySelector(".topright"); if (tr) tr.prepend(el); else return; el.addEventListener("click", () => dayTimerStop()); }
  const s = Math.floor((Date.now() - S.workTimer.start) / 1000), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  el.innerHTML = `<span class="dot" aria-hidden="true"></span>${esc(S.workTimer.caseKey ? "CRM " + S.workTimer.caseKey : "DevOps " + S.workTimer.devopsId)} · ${hh ? hh + ":" : ""}${String(mm).padStart(hh ? 2 : 1, "0")}:${String(ss).padStart(2, "0")} <b>Stop</b>`;
  el.title = `Working on: ${S.workTimer.title}. Click to stop and log the time.`;
}
setInterval(() => { if (S.workTimer) dayTimerPaint(); }, 1000);
function dayTimerLeftPaint() {
  let el = $("timerLeft"); const t = S.timerLeft;
  if (!t || S.demo) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "timerLeft"; el.className = "banner warn"; el.setAttribute("role", "status"); const b = $("banner"); if (b) b.after(el); else return; }
  const mins = Math.max(1, Math.round((Date.now() - t.start) / 60000));
  el.innerHTML = `A timer was still running from before: <b>${esc(t.caseKey ? "CRM " + t.caseKey : "DevOps " + t.devopsId)}</b> (${esc(t.title || "")}), started ${esc(shortDT(new Date(t.start)))}, ${esc(ENGINE.fmtMinutes(mins))} ago. It's paused.
    <span style="display:inline-flex;gap:6px;flex-wrap:wrap;margin-left:6px"><button type="button" class="btn small" data-tl="log">Log the time</button><button type="button" class="btn2 small" data-tl="resume">Carry on timing</button><button type="button" class="btn2 small" data-tl="drop">Discard</button></span>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-tl]"); if (!b || !S.timerLeft) return;
  const t = S.timerLeft; S.timerLeft = null; dayTimerLeftPaint();
  if (b.dataset.tl === "resume") { S.workTimer = t; store.set("sh.timer", t); dayTimerPaint(); if (S.view === "day") renderDay(); }
  if (b.dataset.tl === "log") { S.workTimer = t; dayTimerStop(); }
});
setTimeout(dayTimerLeftPaint, 0);
dayTimerPaint();


/* ---------- administrator: cases nobody has yet, to assign or close: its own section, "Not assigned" (locked) ---------- */
S.duAll = false; S.duMin = store.get("sh.duMin", false); S.duBusy = "";
function dayUnassigned(view) {
  if (!isAdmin() || !view.self || typeof assignPlan !== "function" || !tabCrm()) return "";
  const ov = !!view.unas && typeof overrideOn === "function" && overrideOn();
  const { batch } = assignPlan(ov ? overrideCfg() : undefined);
  if (!batch.length) return "";
  const all = batch.slice().sort((a, b) => (!!b.c.prioClient - !!a.c.prioClient) || (ENGINE.queueRank(a.c) - ENGINE.queueRank(b.c)) || byAge(a, b));   // ★ clients, then Project, Strategic, Dealer, Corporate, the rest; oldest first
  const rows = view.unas ? all.filter((x) => asFilterOk(x.c)) : all;
  const shown = S.duAll ? rows : rows.slice(0, 5);
  return `<section class="panel duPanel" aria-labelledby="duH">
    <div class="sechead" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><h2 id="duH" style="margin:0">Not assigned yet <span class="wcount">${rows.length < all.length ? `${rows.length} of ${all.length}` : all.length}</span></h2>
      <button type="button" class="btn2 small" data-du-min aria-expanded="${!S.duMin}">${S.duMin ? "Show" : "Minimise"}</button>${view.unas ? overrideBtn() : ""}
      <span class="muted" style="font-size:13px;margin-left:auto">Project first, then Strategic, Dealer, Corporate, the rest; oldest first. Assign each case to a consultant, or close it. <button type="button" class="linkbtn" data-du-assignview style="color:var(--accent);font-weight:600">Open Assign cases</button></span></div>
    ${!S.duMin && assignWhyNot() ? `<div class="banner warn" style="margin-top:10px">${assignWhyNot()}</div>` : ""}
    ${S.duMin ? "" : `${view.unas ? `${overrideNote()}<div style="margin-top:10px">${asFilterBar(all)}</div>${rows.length ? "" : '<div class="empty">No cases match these filters.</div>'}` : ""}<div class="wklist" style="margin-top:4px">${shown.map((x) => {
      const c = x.c, k = c.key, best = x.pick, busy = S.duBusy === k;
      const gl = typeof clientGlow === "function" ? clientGlow(c.client, c.mails || c.email, c.key) : { colour: "" };   // the client type's glow, as on My day
      return `<article class="wkcard pri-${!c.created || Date.now() - new Date(c.created) > 7 * 864e5 ? "red" : Date.now() - new Date(c.created) > 2 * 864e5 ? "orange" : "green"}${gl.colour ? ` wkglow glow-${gl.colour}` : ""}"${gl.colour ? ` aria-label="${esc(c.subject || "")} (${esc(gl.type)} customer)"` : ""}>
        <div class="wkmain"><div class="wkrefs">${refsHtml({ caseKey: k })}</div>
          <button type="button" class="wktitle linkbtn" data-insight-case="${esc(k)}">${esc(c.subject || "(no subject)")}</button>
          <div class="wkmeta">${gl.colour ? `<span class="stratbadge glow-${gl.colour}">★ ${esc(gl.type)} customer</span> ` : ""}${[c.client, c.product, c.category, c.status].filter(Boolean).map(esc).join(" · ")}</div>
          <div class="wkmeta" style="display:flex;flex-wrap:wrap;gap:4px 0">${caseAgeHtml(c)}${caseEscHtml(c)}</div>
          ${devopsCreatedLine(c) ? `<div class="wkmeta">${devopsCreatedLine(c)}</div>` : ""}
          <div class="wkwhy">${best ? `Suggested: <b>${esc(best.name)}</b> <span class="muted" style="font-weight:400">${esc(best.reasons.slice(0, 2).join(" · "))}</span>` : '<span class="muted">Nobody available right now</span>'}</div></div>
        <div class="wkacts"><label class="sr" for="du-${esc(k)}">Assign case ${esc(k)} to</label><select class="inp small" id="du-${esc(k)}">${x.ranked.map((r) => `<option value="${esc(r.email)}" ${best && r.email === best.email ? "selected" : ""} ${r.excluded && !r.full && !ov ? "disabled" : ""}>${esc(r.name)}${r.excluded ? " – " + esc(r.why || "busy") : r.warnings && r.warnings.some((w) => /override/.test(w)) ? " – " + esc(r.warnings.filter((w) => /override/.test(w)).join(", ")) : ""}</option>`).join("")}</select>
          <button type="button" class="btn small" data-du-go="${esc(k)}" ${busy ? "disabled" : ""}>${busy ? "Assigning…" : "Assign"}</button>
          <button type="button" class="btn2 small" data-du-close="${esc(k)}">Close case</button></div>
      </article>`; }).join("")}</div>
    ${rows.length > 5 ? `<button type="button" class="btn2 small" data-du-all style="margin-top:8px">${S.duAll ? "Show fewer" : `Show all ${rows.length}`}</button>` : ""}`}
  </section>`;
}
/** Open the case and get it ready to close: status set to Closed, waiting for Save status. */
function dayCloseCase(k) {
  openWork({ caseKey: k, tab: "overview" });
  const seq = W.seq, t0 = Date.now();
  const tick = () => {
    if (W.seq !== seq || !W.open) return;
    const st = W.ns && (W.ns.statuses || []);
    if (!st || !st.length) { if (Date.now() - t0 < 20000) setTimeout(tick, 250); return; }
    const closed = st.find((x) => /^closed$/i.test(x.name)) || st.find((x) => /closed|resolved/i.test(x.name));
    if (!closed) { banner("warn", "This case has no Closed status to choose. Pick the status in the case and click Save status."); return; }
    W.f.status = closed.id; wRender();
    banner("info", `Case ${esc(k)}: the status is set to <b>${esc(closed.name)}</b>. Check the <b>category and sub category</b>, email the client if needed, then click <b>Save status</b>.`);
    const b = $("wBody").querySelector('[data-w="saveStatus"]'); if (b) b.focus();
  };
  setTimeout(tick, 0);
}
function renderUnas() {
  const html = typeof assignPlan === "function" && tabCrm() ? dayUnassigned({ self: true, unas: true }) : "";
  $("unasBody").innerHTML = html || `<section class="panel"><div class="empty">${!tabCrm() ? "Loading the CRM cases…" : "Every open case has a consultant."}</div></section>`;
  unasCount();
}
/** The number next to "Not assigned" in the menu (only once unlocked). */
function unasCount() {
  const el = $("unasCount"); if (!el) return;
  // just the number of cases waiting (the same list Not assigned shows), without working out who gets each
  let n = 0; try { n = isAdmin() && typeof unassignedCases === "function" && tabCrm() ? unassignedCases().length : 0; } catch (e) { n = 0; }
  el.hidden = !n; el.textContent = n > 99 ? "99+" : String(n);
}
const reDu = () => (S.view === "unas" ? renderUnas() : renderDay());
$("vUnas").addEventListener("click", async (e) => {
  if (e.target.closest("[data-du-min]")) { S.duMin = !S.duMin; store.set("sh.duMin", S.duMin); reDu(); return; }
  if (e.target.closest("[data-du-all]")) { S.duAll = !S.duAll; reDu(); return; }
  if (e.target.closest("[data-du-assignview]")) { show("assign"); return; }
  const cl = e.target.closest("[data-du-close]"); if (cl) { dayCloseCase(cl.dataset.duClose); return; }
  const go = e.target.closest("[data-du-go]"); if (!go || S.duBusy) return;
  const ov = S.view === "unas" && typeof overrideOn === "function" && overrideOn();
  const k = go.dataset.duGo, x = assignPlan(ov ? overrideCfg() : undefined).batch.find((b) => b.c.key === k); if (!x) return;
  const sel = document.getElementById("du-" + k), who = x.ranked.find((r) => r.email === (sel && sel.value) && (!r.excluded || ov)) || x.pick;
  if (!who) return;
  if (ov) AS.overrideAt = Date.now();
  S.duBusy = k; reDu();
  try { const ok = await assignCaseTo(x.c, who, ov && (who.warnings || []).some((w) => /override/.test(w)) ? "override" : "manual"); banner("info", ok ? `Case ${esc(k)} assigned to ${esc(who.name)}.` : `Case ${esc(k)} opened in NetSuite: set <b>Assigned To</b> to ${esc(who.name)}.`); }
  catch (err) { banner("err", `Couldn't assign case ${esc(k)}: ${esc(err.message)}`); }
  finally { S.duBusy = ""; reDu(); }
});

/* ---------- Staff performance (own section, administrator only): each support person's numbers for a period, next to the team,
   with their leave, project and half days so a quiet period can be read for what it is ---------- */
S.dperfOpen = true;
const dpKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
function dpPreset(k, now = Date.now()) {
  const t = new Date(now); t.setHours(12, 0, 0, 0);
  const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const mon = add(t, -((t.getDay() + 6) % 7));
  switch (k) {
    case "yesterday": return { from: dpKey(add(t, -1)), to: dpKey(add(t, -1)) };
    case "week": return { from: dpKey(mon), to: dpKey(t) };
    case "lastweek": return { from: dpKey(add(mon, -7)), to: dpKey(add(mon, -1)) };
    case "month": return { from: dpKey(new Date(t.getFullYear(), t.getMonth(), 1, 12)), to: dpKey(t) };
    case "lastmonth": return { from: dpKey(new Date(t.getFullYear(), t.getMonth() - 1, 1, 12)), to: dpKey(new Date(t.getFullYear(), t.getMonth(), 0, 12)) };
    default: return { from: dpKey(t), to: dpKey(t) };
  }
}
S.dpRange = store.get("sh.dpRange", null) || { preset: "today", ...dpPreset("today") };
function dpRangeNow() { const r = S.dpRange || {}; return r.preset && r.preset !== "custom" ? { preset: r.preset, ...dpPreset(r.preset) } : { preset: "custom", from: r.from || dpKey(Date.now()), to: r.to || dpKey(Date.now()) }; }
/* hours logged per person in the period, from NetSuite's time entries (connector version 10: timeTotals) */
S.dpTime = null;
function dpTimeFor(R) {
  const key = R.from + "|" + R.to, t = S.dpTime;
  if (t && t.key === key && (t.busy || Date.now() - t.at < 5 * 60000)) return t;
  if (!(S.demo || (typeof nsLiveNow === "function" && nsLiveNow() && nsCan("timeTotals")))) return { key, none: true };
  S.dpTime = { key, busy: true, at: Date.now(), list: t && t.key === key ? t.list : null };
  nsAct("timeTotals", { from: R.from, to: R.to })
    .then((r) => { if (S.dpTime && S.dpTime.key === key) { S.dpTime = { key, at: Date.now(), list: (r && r.people) || [], more: !!(r && r.more) }; if (S.view === "dperf") renderDperf(); } })
    .catch((x) => { if (S.dpTime && S.dpTime.key === key) { S.dpTime = { key, at: Date.now(), list: null, err: x.message }; if (S.view === "dperf") renderDperf(); } });
  return S.dpTime;
}
const dpMins = (m) => { if (m === null || m === undefined) return "–"; const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h} h ${String(r).padStart(2, "0")} min` : `${r} min`; };
function renderDperf() {
  const box = $("dayPerf"); if (!box) return;
  const R = dpRangeNow(), today = dpKey(Date.now());
  const range = { start: new Date(R.from + "T00:00:00").getTime(), end: new Date(R.to + "T23:59:59.999").getTime() };
  const live = R.to >= today;
  const me = meP();
  const isMe = (p) => !!me && (me.email ? lc(p.email) === lc(me.email) : !!me.name && lc(p.name) === lc(me.name));
  const team = (typeof supportPeople === "function" ? supportPeople() : people()).filter((p) => p.active !== false && p.email);
  const TM = dpTimeFor(R);
  // NetSuite's time entries: matched on the DevOps email, the NetSuite email, or the name (Basim's NetSuite email says Benjamin)
  const minsOf = (p) => { if (!TM.list) return null; const hit = TM.list.filter((x) => (x.email && (lc(x.email) === lc(p.email) || (p.nsEmail && lc(x.email) === lc(p.nsEmail)))) || ENGINE.samePerson(x.name, p)); return hit.reduce((t, x) => t + (Number(x.minutes) || 0), 0); };
  const rows = team.map((p) => { const d = ENGINE.dayStats(personData(p), Date.now(), range), a = ENGINE.awayCounts(p, R.from, R.to);
    // open now = what they see on My work right now (a case and its DevOps item once), split in active support and with development
    const wr = typeof workRowsOf === "function" ? workRowsOf(p) : null;
    if (wr) { d.open = wr.length; d.openSupport = wr.filter((r) => r.lane !== "dev").length; d.openDev = d.open - d.openSupport; }
    return { p, d, a, mins: minsOf(p), perDay: a.available ? d.closed / a.available : null, away: a.workDays > 0 && a.available === 0 }; });
  const mine = rows.find((r) => isMe(r.p));
  const working = rows.filter((r) => !r.away);
  const avg = (k) => (working.length ? working.reduce((t, r) => t + r.d[k], 0) / working.length : 0);
  const n1 = (n) => String(Math.round(n * 10) / 10).replace(".", ",");
  const nd = (n) => (n ? n1(n) : "–");
  const place = (k) => { if (!mine || mine.away || working.length < 2 || !mine.d[k]) return ""; const n = 1 + working.filter((r) => r !== mine && r.d[k] > mine.d[k]).length; const tie = working.some((r) => r !== mine && r.d[k] === mine.d[k]);
    return n === 1 ? (tie ? "Joint most in the team" : "Most in the team") : `${n}${["th", "st", "nd", "rd"][n % 10 > 3 || [11, 12, 13].includes(n % 100) ? 0 : n % 10]} of ${working.length}`; };
  const fmtD = (k) => new Date(k + "T12:00:00").toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short" });
  const period = R.from === R.to ? (R.from === today ? "Today" : fmtD(R.from)) : `${fmtD(R.from)} – ${fmtD(R.to)}`;
  const stamp = new Date().toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" });
  const src = S.demo ? "sample data" : S.nsLive ? "NetSuite live" : S.crmData && S.crmData.importedAt ? "NetSuite " + ago(new Date(S.crmData.importedAt)) : "no NetSuite data yet";
  const word = R.from === R.to && R.from === today ? "today" : "in this period";
  const tiles = mine ? [
    { k: "closed", l: `Closed ${word}`, s: `${plural(mine.d.casesClosed, "case")} · ${plural(mine.d.devopsClosed, "DevOps item")}` },
    { k: "activity", l: "Activity", s: `Tickets updated ${word}` },
    { k: "newIn", l: "New in", s: `Cases received ${word}` },
    { k: "reminders", l: "Reminders attended", s: `${mine.d.remIgnored ? mine.d.remIgnored + " ignored" : "None ignored"} ${word}` },
  ].map((t) => `<div class="dpt"><span class="l">${t.l}</span><span class="v">${mine.d[t.k]}</span><span class="s">${esc(t.s)}</span><span class="cmp">Team average ${n1(avg(t.k))}${place(t.k) ? " · " + esc(place(t.k)) : ""}</span></div>`).join("") : "";
  const sorted = rows.slice().sort((a, b) => (a.away - b.away) || b.d.closed - a.d.closed || b.d.activity - a.d.activity || String(a.p.name).localeCompare(String(b.p.name)));
  const maxC = Math.max(1, ...rows.map((r) => r.d.closed)), maxA = Math.max(1, ...rows.map((r) => r.d.activity));
  const bar = (v, m, cls) => `<span class="dpbar"><span class="${cls}" style="width:${Math.round((v / m) * 100)}%"></span></span><b>${v}</b>`;
  const P = [["today", "Today"], ["yesterday", "Yesterday"], ["week", "This week"], ["lastweek", "Last week"], ["month", "This month"], ["lastmonth", "Last month"]];
  const awayTxt = (a) => [a.leave ? `${n1(a.leave)} leave` : "", a.project ? `${n1(a.project)} project` : "", a.halfDays ? plural(a.halfDays, "half day") : ""].filter(Boolean).join(" · ");
  box.innerHTML = `<div class="dphead"><h2 id="dayPerfH">Staff performance</h2><span class="muted" style="font-size:12.5px">${live ? '<span class="livedot" aria-hidden="true"></span>Live · ' : ""}updated ${esc(stamp)} · ${esc(src)}</span></div>
    <div class="dpfilters">
      <div class="seg" role="group" aria-label="Period">${P.map(([k, l]) => `<button type="button" data-dprange="${k}" aria-pressed="${R.preset === k}">${l}</button>`).join("")}</div>
      <label class="field" style="margin:0">From<input class="inp small" type="date" id="dpFrom" value="${esc(R.from)}" max="${esc(today)}"></label>
      <label class="field" style="margin:0">To<input class="inp small" type="date" id="dpTo" value="${esc(R.to)}" max="${esc(today)}"></label>
      <span class="muted" style="font-size:13px"><b>${esc(period)}</b></span>
    </div>
    ${TM.none ? '<div class="help" style="margin-top:0;color:var(--amber)">Hours logged need the NetSuite connector version 10 and NetSuite connected (Go live).</div>' : TM.err ? `<div class="help" style="margin-top:0;color:var(--amber)">Hours logged couldn't be read from NetSuite: ${esc(TM.err)}</div>` : ""}
    ${mine ? `<div class="dptiles" aria-label="You, ${esc(period)}">${tiles}</div>` : ""}
    <div class="tablebox"><table class="dptable"><thead><tr><th>Person</th><th>Closed</th><th>Activity</th><th title="Time logged on activities in NetSuite">Hours logged</th><th>New in</th><th title="Reminders attended to / ignored">Reminders</th><th>Open now</th><th>Away</th><th title="Working days minus leave, project and half days">Days available</th><th title="Closed per available day">Closed per day</th></tr></thead><tbody>
      ${sorted.map((r) => { const self = r === mine;
        return `<tr class="${self ? "me" : ""} ${r.away ? "away" : ""}"><td><b>${esc(r.p.name || r.p.email)}</b>${self && !/^you$/i.test(r.p.name || "") ? ' <span class="pill">You</span>' : ""}${r.away ? ' <span class="pill">Away all period</span>' : ""}</td>
          <td class="nowrap">${bar(r.d.closed, maxC, "c")}</td><td class="nowrap">${bar(r.d.activity, maxA, "a")}</td><td class="nowrap">${TM.busy && !TM.list ? '<span class="muted">…</span>' : esc(dpMins(r.mins))}</td><td>${r.d.newIn}</td>
          <td class="nowrap dprem"><span title="Attended to">✓ ${r.d.reminders}</span> <span class="${r.d.remIgnored ? "ign" : "muted"}" title="Ignored">✗ ${r.d.remIgnored}</span></td><td class="nowrap" title="${r.d.openSupport !== undefined ? `${r.d.openSupport} active support · ${r.d.openDev} with development (as on their My work)` : ""}">${r.d.open}${r.d.openSupport !== undefined ? ` <span class="muted" style="font-size:12px">(${r.d.openSupport} support)</span>` : ""}</td>
          <td class="nowrap ${awayTxt(r.a) ? "" : "muted"}">${esc(awayTxt(r.a) || "–")}</td><td title="${r.a.workDays} working days${r.a.holidays ? `, ${plural(r.a.holidays, "public holiday")} left out` : ""}">${n1(r.a.available)} <span class="muted">of ${r.a.workDays}</span></td><td>${r.perDay === null ? "–" : n1(r.perDay)}</td></tr>`; }).join("")}
    </tbody></table></div>
    <div class="help" style="margin-top:0"><b>Closed</b>: CRM cases and DevOps items closed in the period. <b>Activity</b>: their tickets whose latest update falls in the period (an email, a note, a status). <b>New in</b>: cases they received. <b>Away</b>: leave days, project days and half days on their working days (from People &amp; access). <b>Hours logged</b>: time logged on activities in NetSuite (cases and their tasks). <b>Reminders</b>: ✓ attended to, ✗ ignored. <b>Open now</b>: what is on their My work right now (a case and its DevOps item once), with how many are active support. <b>Days available</b>: South African working days (Monday to Friday, public holidays left out) minus time away; <b>Closed per day</b> = closed ÷ days available, so time away is taken into account. Averages leave out people away for the whole period. The Development team isn't included.</div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-dprange]"); if (!b) return;
  S.dpRange = { preset: b.dataset.dprange, ...dpPreset(b.dataset.dprange) }; store.set("sh.dpRange", { preset: S.dpRange.preset }); renderDperf();
});
document.addEventListener("change", (e) => {
  if (!e.target || (e.target.id !== "dpFrom" && e.target.id !== "dpTo")) return;
  let from = $("dpFrom").value, to = $("dpTo").value; if (!from || !to) return;
  if (from > to) { if (e.target.id === "dpFrom") to = from; else from = to; }
  S.dpRange = { preset: "custom", from, to }; store.set("sh.dpRange", S.dpRange); renderDperf();
});

/* ---------- My work › search: every open CRM case and DevOps item, whoever has it ---------- */
function daySearchAll(q) {
  q = lc(String(q || "")).trim(); if (q.length < 2) return "";
  const d = tabCrm(), num = (q.match(/\d{3,}/) || [""])[0];
  const words = q.split(/\s+/).filter(Boolean);
  const hit = (txt) => { const t = lc(txt); return words.every((w) => t.includes(w)); };
  const cases = d ? Object.keys(d.rows).map(caseInfo).filter((c) => c && !c.closed && hit([c.key, c.subject, c.client, c.product, c.category, c.assigned, (c.devops || []).join(" ")].join(" "))) : [];
  const dos = devopsAll().filter((i) => i && !isDoClosed(i) && hit([i.id, i.title, i.client, i.product, i.assignedName, i.state, i.crm].join(" ")));
  const knownCase = num && d && d.rows[num], knownDo = num && devopsAll().some((i) => String(i.id) === num);
  if (!cases.length && !dos.length && !num) return `<section class="srchall"><h3>All open tickets</h3><div class="muted">No open CRM case or DevOps item matches "${esc(q)}".</div></section>`;
  const sits = (c) => { const open = devopsOfCase(c.key).map(doById).filter((x) => x && !isDoClosed(x));
    if (typeof isUnassignedOwner === "function" && isUnassignedOwner(c.assigned)) return ["Not assigned yet", "bad"];
    if (open.length && open.every((x) => !doWithUs(x))) return ["With development", "dev"];
    return ["Active support", "sup"]; };
  const row = (h) => `<li class="srow">${h}</li>`;
  const caseRows = cases.slice(0, 30).map((c) => { const [t, cls] = sits(c), u = caseUrl(c), gl = typeof clientGlow === "function" ? clientGlow(c.client, c.mails || c.email, c.key) : { colour: "" };
    return row(`<span class="smain"><b>CRM ${esc(c.key)}</b> <span class="clsit clsit-${cls}">${esc(t)}</span>${gl.colour ? ` <span class="glowdot glow-${gl.colour}" title="${esc(gl.type)} client"></span>` : ""}<span class="clsub">${esc(c.subject || "")}</span><span class="muted clsub">${[c.client, c.product, c.status, cls === "bad" ? "" : "with " + (c.assigned || "–"), (c.devops || []).length ? "DevOps " + devopsOfCase(c.key).join(", ") : ""].filter(Boolean).map(esc).join(" · ")}</span></span>
      <span class="clbtns">${cls === "bad" && !dayTakeBlock(asCase(c), dayTaker()) ? `<button type="button" class="btn small" data-take="${esc(c.key)}">Grab</button>` : ""}<button type="button" class="btn2 small" data-wcl-case="${esc(c.key)}">Open here</button><button type="button" class="btn2 small" data-open="${esc(u)}" ${u ? "" : "disabled"}>Open CRM</button></span>`); }).join("");
  const doRows = dos.slice(0, 30).map((i) => { const ks = refsOf({ devopsId: i.id }).cases, cls = doWithUs(i) ? "sup" : i.assignedName ? "dev" : "bad";
    return row(`<span class="smain"><b>DevOps ${i.id}</b> <span class="clsit clsit-${cls}">${esc(cls === "sup" ? "With support" : cls === "dev" ? "With development" : "Not assigned yet")}</span><span class="clsub">${esc(i.title || "")}</span><span class="muted clsub">${[i.client, i.state, i.assignedName ? "with " + i.assignedName : "", ks.length ? "CRM " + ks.join(", ") : ""].filter(Boolean).map(esc).join(" · ")}</span></span>
      <span class="clbtns"><button type="button" class="btn2 small" data-wcl-do="${i.id}">Open here</button><button type="button" class="btn2 small" data-open="${esc(i.url || `https://dev.azure.com/${encodeURIComponent(S.org || "")}/_workitems/edit/${i.id}`)}">Open DevOps</button></span>`); }).join("");
  // a number the Hub hasn't loaded: open it straight away
  const direct = num && (!knownCase || !knownDo) ? `<div class="srdirect">${!knownCase ? `<button type="button" class="btn2 small" data-open="${esc(caseUrl({ key: num }))}" ${caseUrl({ key: num }) ? "" : "disabled"}>Find CRM case ${esc(num)} in NetSuite</button>` : ""}${!knownDo ? `<button type="button" class="btn2 small" data-wcl-do="${esc(num)}">Open DevOps ${esc(num)}</button>` : ""}<span class="muted" style="font-size:12.5px">Not in the Hub's open list: it may be closed, or not loaded yet.</span></div>` : "";
  return `<section class="srchall" aria-label="All open tickets"><h3>All open tickets <span class="wcount">${cases.length + dos.length}</span> <span class="muted" style="font-size:13px;font-weight:400">everyone's, matching "${esc(q)}"</span></h3>
    ${direct}
    ${cases.length ? `<h4>CRM cases <span class="wcount">${cases.length}</span></h4><ul class="srlist">${caseRows}</ul>${cases.length > 30 ? `<div class="muted">The first 30 of ${cases.length}: type more to narrow it down.</div>` : ""}` : ""}
    ${dos.length ? `<h4>DevOps items <span class="wcount">${dos.length}</span></h4><ul class="srlist">${doRows}</ul>${dos.length > 30 ? `<div class="muted">The first 30 of ${dos.length}: type more to narrow it down.</div>` : ""}` : ""}
  </section><h3 class="srmine">In my work</h3>`;
}

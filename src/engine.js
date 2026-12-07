/* =====================================================================
   AHT Support Hub – core logic (no screen code, so it can be tested on its own)
   - Auto-allocation scoring
   - Case <-> DevOps link check
   - KPIs per consultant
   - Automatic case summary ("insights") from a timeline
   ===================================================================== */
const ENGINE = (() => {
  const low = (s) => String(s || "").trim().toLowerCase();
  const DAY = 86400000;

  /* ---------- people ---------- */
  /** Is this person on leave today? leaveFrom/leaveTo are yyyy-mm-dd (either may be blank). */
  function onLeave(p, now = Date.now()) {
    if (!p) return false;
    if (p.leave === true && !p.leaveFrom && !p.leaveTo) return true;
    const from = p.leaveFrom ? new Date(p.leaveFrom + "T00:00:00").getTime() : null;
    const to = p.leaveTo ? new Date(p.leaveTo + "T23:59:59").getTime() : null;
    if (from === null && to === null) return false;
    return (from === null || now >= from) && (to === null || now <= to);
  }
  /** Does a name from NetSuite/DevOps ("Lerato Mokoena", "lerato@x.com") belong to this person? */
  function samePerson(name, p) {
    const n = low(name);
    if (!n || !p) return false;
    if (n === low(p.email) || n === low(p.name)) return true;
    const pn = low(p.name).replace(/[.,]/g, "").split(/\s+/).filter(Boolean);
    const nn = n.replace(/[.,]/g, "").split(/\s+/).filter(Boolean);
    if (!pn.length || !nn.length) return false;
    // "Lerato M." matches "Lerato Mokoena": same first name and the initial matches the surname
    if (pn[0] !== nn[0]) return false;
    if (pn.length === 1 || nn.length === 1) return pn.length === nn.length;
    const a = pn[pn.length - 1], b = nn[nn.length - 1];
    return a === b || (a.length === 1 && b.startsWith(a)) || (b.length === 1 && a.startsWith(b));
  }
  const listOf = (v) => (Array.isArray(v) ? v : String(v || "").split(/[;,]/)).map((x) => String(x).trim()).filter(Boolean);
  const hasMatch = (list, value) => { const v = low(value); return !!v && listOf(list).some((x) => low(x) && (v === low(x) || v.includes(low(x)) || low(x).includes(v))); };

  /* ---------- auto-allocation ---------- */
  const DEFAULT_WEIGHTS = { product: 40, clientType: 20, strategic: 15, continuity: 10, workload: 30, roundRobin: 5 };
  /**
   * Score every active person for one unassigned case.
   * @param {{client:string, product:string, clientType?:string}} c
   * @param {Array} people   from the shared settings: {email,name,active,role,max,products,clientTypes,strategic,leaveFrom,leaveTo}
   * @param {Object} ctx     {load:{email:n}, today:{email:n}, clientHistory:{email:[clients]}, isStrategic:(client)=>bool, weights}
   * @returns {Array} candidates, best first: {email,name,score,reasons:[..],excluded:bool,why}
   */
  function scoreCandidates(c, people, ctx = {}) {
    const w = { ...DEFAULT_WEIGHTS, ...(ctx.weights || {}) };
    const strategic = !!(ctx.isStrategic && ctx.isStrategic(c.client));
    const now = ctx.now || Date.now();
    const out = (people || []).filter((p) => p && p.email && p.active !== false && p.assignable !== false).map((p) => {
      const reasons = [];
      const load = (ctx.load && ctx.load[low(p.email)]) || 0;
      const max = Number(p.max) || 10;
      if (onLeave(p, now)) return { email: p.email, name: p.name, score: -1, reasons: [], excluded: true, why: "On leave" };
      let score = 0;
      if (c.product && hasMatch(p.products, c.product)) { score += w.product; reasons.push(`Knows ${c.product}`); }
      if (c.clientType && hasMatch(p.clientTypes, c.clientType)) { score += w.clientType; reasons.push(`Works with ${c.clientType} clients`); }
      if (strategic) {
        if (p.strategic) { score += w.strategic; reasons.push("Handles strategic clients"); }
        else score -= w.strategic;                                   // prefer people trusted with strategic clients
      }
      const hist = (ctx.clientHistory && ctx.clientHistory[low(p.email)]) || [];
      if (c.client && hist.some((x) => low(x) === low(c.client))) { score += w.continuity; reasons.push(`Already helping ${c.client}`); }
      const room = Math.max(0, 1 - load / max);
      score += Math.round(w.workload * room);
      reasons.push(load >= max ? `Full (${load} of ${max})` : `Has room (${load} of ${max})`);
      const today = (ctx.today && ctx.today[low(p.email)]) || 0;
      score += Math.max(0, w.roundRobin - today * 2);                // spreads new cases out during the day
      return { email: p.email, name: p.name, score, reasons, excluded: false, full: load >= max, why: "" };
    });
    // full people only if everyone is full
    const anyRoom = out.some((x) => !x.excluded && !x.full);
    out.forEach((x) => { if (!x.excluded && x.full && anyRoom) { x.excluded = true; x.why = "Already at their maximum"; } });
    return out.sort((a, b) => (a.excluded - b.excluded) || (b.score - a.score) || String(a.name).localeCompare(String(b.name)));
  }

  /* ---------- case <-> DevOps links ---------- */
  /**
   * Build both directions of the link and find disagreements.
   * @param {Array} devops  [{id, crm (case nr on the DevOps item or "")}]
   * @param {Object} cases  {caseKey: {devops:[ids from the NetSuite DevOps field]}}
   * @returns {{byCase: Map, byDevops: Map, problems: Array}}
   *   byCase: caseKey -> Map(devopsId -> {from:Set("DevOps"|"NetSuite")})
   */
  function linkCheck(devops, cases) {
    const byCase = new Map(), byDevops = new Map(), problems = [];
    const add = (k, id, from) => {
      if (!byCase.has(k)) byCase.set(k, new Map());
      if (!byCase.get(k).has(id)) byCase.get(k).set(id, { from: new Set() });
      byCase.get(k).get(id).from.add(from);
      if (!byDevops.has(id)) byDevops.set(id, new Map());
      if (!byDevops.get(id).has(k)) byDevops.get(id).set(k, { from: new Set() });
      byDevops.get(id).get(k).from.add(from);
    };
    const seen = new Set();
    (devops || []).forEach((d) => { if (seen.has(d.id)) return; seen.add(d.id); if (d.crm) add(String(d.crm), Number(d.id), "DevOps"); });
    Object.entries(cases || {}).forEach(([k, r]) => (r.devops || []).forEach((id) => add(String(k), Number(id), "NetSuite")));
    const devCase = new Map((devops || []).filter((d) => d.crm).map((d) => [Number(d.id), String(d.crm)]));
    byCase.forEach((m, k) => m.forEach((v, id) => {
      const inNs = v.from.has("NetSuite"), inDo = v.from.has("DevOps");
      if (inNs && !inDo && devCase.has(id) && devCase.get(id) !== k) {
        problems.push({ kind: "conflict", caseKey: k, devopsId: id, text: `Case ${k} lists DevOps ${id}, but DevOps ${id} says it belongs to case ${devCase.get(id)}.` });
      } else if (inNs && !inDo && seen.has(id)) {
        problems.push({ kind: "missingOnDevops", caseKey: k, devopsId: id, text: `Case ${k} lists DevOps ${id}, but the DevOps item has no case number.` });
      } else if (inDo && !inNs && cases && cases[k] && Array.isArray(cases[k].devops)) {
        problems.push({ kind: "missingOnCase", caseKey: k, devopsId: id, text: `DevOps ${id} belongs to case ${k}, but the NetSuite case doesn't list it.` });
      }
    }));
    return { byCase, byDevops, problems };
  }

  /* ---------- KPIs ---------- */
  const DEFAULT_TARGETS = { updateDays: 3, maxOverdue: 0, maxStale: 2, maxReadyToClose: 0, closePerWeek: 5, maxAvgAge: 21, reminderPct: 90 };
  const KPI_DEFS = [
    { k: "open", l: "Open work", s: "Cases + DevOps items", better: "info" },
    { k: "overdue", l: "Overdue", s: "Past their due date", better: "low", t: "maxOverdue" },
    { k: "stale", l: "No recent update", s: "Not updated within the target days", better: "low", t: "maxStale" },
    { k: "readyToClose", l: "Ready to close", s: "DevOps closed, case still open", better: "low", t: "maxReadyToClose" },
    { k: "closedWeek", l: "Closed this week", s: "Cases closed in the last 7 days", better: "high", t: "closePerWeek" },
    { k: "avgAge", l: "Average case age", s: "Days open (open cases)", better: "low", t: "maxAvgAge", unit: "d" },
    { k: "reminderPct", l: "Reminders actioned", s: "Last 30 days", better: "high", t: "reminderPct", unit: "%" },
  ];
  /**
   * @param {Object} d  {devops:[{state,due,changed,closed}], cases:[{closed,created,modified,closedAt,readyToClose}], reminders:[{status,at}]}
   * @param {Object} person {max}
   * @param {Object} targets
   */
  function computeKpis(d, person, targets, now = Date.now()) {
    const t = { ...DEFAULT_TARGETS, ...(targets || {}) };
    const openDo = (d.devops || []).filter((x) => !x.closed);
    const openCases = (d.cases || []).filter((x) => !x.closed);
    const staleCut = now - t.updateDays * DAY;
    const ages = openCases.map((c) => (c.created ? (now - new Date(c.created)) / DAY : null)).filter((x) => x !== null && !isNaN(x));
    const recent = (d.reminders || []).filter((r) => r.at && now - new Date(r.at) <= 30 * DAY && r.status !== "gone");
    const acted = recent.filter((r) => r.status === "acted" || r.status === "late").length;
    const decided = recent.filter((r) => r.status !== "waiting").length;
    const v = {
      open: openDo.length + openCases.length,
      overdue: openDo.filter((x) => x.due && new Date(x.due).setHours(23, 59, 59) < now).length,
      stale: openDo.filter((x) => x.changed && new Date(x.changed) < staleCut).length + openCases.filter((c) => c.modified && new Date(c.modified) < staleCut).length,
      readyToClose: openCases.filter((c) => c.readyToClose).length,
      closedWeek: d.closedKnown === false ? null : (d.cases || []).filter((c) => c.closed && c.closedAt && now - new Date(c.closedAt) <= 7 * DAY).length,
      avgAge: ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null,
      reminderPct: decided ? Math.round((acted / decided) * 100) : null,
    };
    const max = Number(person && person.max) || 10;
    const rows = KPI_DEFS.map((def) => {
      const value = v[def.k];
      let status = "none", target = def.t ? t[def.t] : null;
      if (def.k === "open") { target = max; status = value > max ? "bad" : value >= max * 0.85 ? "warn" : "ok"; }
      else if (value === null || value === undefined) status = "none";
      else if (def.better === "low") status = value <= target ? "ok" : value <= target + Math.max(1, Math.ceil(target * 0.5)) ? "warn" : "bad";
      else if (def.better === "high") status = value >= target ? "ok" : value >= target * 0.7 ? "warn" : "bad";
      return { ...def, value, target, status };
    });
    const bad = rows.filter((r) => r.status === "bad").length, warn = rows.filter((r) => r.status === "warn").length;
    const overall = bad >= 2 ? "Off track" : bad === 1 || warn >= 2 ? "Needs attention" : "On track";
    return { values: v, rows, overall };
  }

  /* ---------- automatic case summary ---------- */
  /**
   * Plain-language summary of where a case stands.
   * @param {Object} c        {status, closed, created, modified, client}
   * @param {Array} devops    [{id, state, closed, changed, assignedName}]
   * @param {Array} events    timeline [{at, source:"NetSuite"|"DevOps", kind:"message-out"|"message-in"|"status"|"comment"|"state"|"assigned", text}]
   * @returns {{lines:[{tone,text}], next:string}}
   */
  function summarise(c, devops, events, now = Date.now(), targets = {}) {
    const t = { ...DEFAULT_TARGETS, ...targets };
    const lines = [];
    const days = (d) => Math.max(0, Math.floor((now - new Date(d)) / DAY));
    const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
    const ev = (events || []).filter((e) => e.at).sort((a, b) => new Date(b.at) - new Date(a.at));
    if (c && c.created) lines.push({ tone: "info", text: `${c.closed ? "Was open" : "Open"} for ${plural(days(c.created), "day")}.` });
    const lastOut = ev.find((e) => e.kind === "message-out");
    const lastIn = ev.find((e) => e.kind === "message-in");
    if (lastOut) lines.push({ tone: days(lastOut.at) > 7 && !(c && c.closed) ? "warn" : "info", text: `Client last heard from us ${days(lastOut.at) === 0 ? "today" : plural(days(lastOut.at), "day") + " ago"}.` });
    else if (ev.some((e) => e.source === "NetSuite")) lines.push({ tone: "warn", text: "No email to the client is recorded on this case." });
    if (lastIn && (!lastOut || new Date(lastIn.at) > new Date(lastOut.at))) lines.push({ tone: "warn", text: `The client wrote ${days(lastIn.at) === 0 ? "today" : plural(days(lastIn.at), "day") + " ago"} and hasn't had a reply yet.` });
    const open = (devops || []).filter((d) => !d.closed), done = (devops || []).filter((d) => d.closed);
    if (open.length) open.forEach((d) => lines.push({ tone: d.changed && days(d.changed) > t.updateDays * 2 ? "warn" : "info", text: `DevOps ${d.id} is ${d.state}${d.assignedName ? ` with ${d.assignedName}` : ""}${d.changed ? `, last changed ${days(d.changed) === 0 ? "today" : plural(days(d.changed), "day") + " ago"}` : ""}.` }));
    if (done.length) lines.push({ tone: "ok", text: `${done.map((d) => "DevOps " + d.id).join(", ")} ${done.length === 1 ? "is" : "are"} closed.` });
    if (!(devops || []).length) lines.push({ tone: "info", text: "No DevOps item is linked to this case." });
    let next = "";
    if (c && !c.closed && devops && devops.length && !open.length) next = "DevOps is closed: confirm with the client and close the case.";
    else if (c && c.closed && open.length) next = `The case is closed but DevOps ${open.map((d) => d.id).join(", ")} is still open: close it or check with dev.`;
    else if (lastIn && (!lastOut || new Date(lastIn.at) > new Date(lastOut.at))) next = "Reply to the client.";
    else if (c && !c.closed && open.length && (!lastOut || days(lastOut.at) > 7)) next = "Send the client a progress update: dev is still working on it.";
    else if (c && !c.closed && c.modified && days(c.modified) > t.updateDays) next = `Nothing has happened for ${plural(days(c.modified), "day")}: follow up.`;
    else if (c && !c.closed) next = "On track. No action needed right now.";
    return { lines, next };
  }

  /* ---------- schedule (callbacks, follow-ups, meetings) ---------- */
  const SCHED_TYPES = ["Callback", "Follow-up", "Meeting", "Deadline", "Reminder", "Other"];
  /** When the reminder for an arrangement should fire (ms), or null. remind = minutes before (0 = at the time, -1 = none). */
  function remindAt(a) {
    if (!a || !a.when || a.done) return null;
    const m = Number(a.remind); if (m < 0 || isNaN(m)) return null;
    const t = new Date(a.snoozeUntil || a.when).getTime() - (a.snoozeUntil ? 0 : m * 60000);
    return isNaN(t) ? null : t;
  }
  /** Reminders due now that haven't been shown yet. */
  function dueReminders(list, now = Date.now()) {
    return (list || []).filter((a) => { const t = remindAt(a); return t !== null && t <= now && a.notifiedFor !== (a.snoozeUntil || a.when); });
  }
  /** Group arrangements for the agenda: Overdue, Today, Tomorrow, This week (next 7 days), Later, Done. */
  function schedGroups(list, now = Date.now(), showDone = false) {
    const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    const t0 = d0.getTime(), t1 = t0 + DAY, t2 = t1 + DAY, t7 = t0 + 7 * DAY;
    const g = { Overdue: [], Today: [], Tomorrow: [], "This week": [], Later: [], Done: [] };
    (list || []).slice().sort((a, b) => new Date(a.when) - new Date(b.when)).forEach((a) => {
      const t = new Date(a.when).getTime();
      if (a.done) { if (showDone) g.Done.push(a); return; }
      if (t < now && t < t1) g.Overdue.push(a);
      else if (t < t1) g.Today.push(a);
      else if (t < t2) g.Tomorrow.push(a);
      else if (t < t7) g["This week"].push(a);
      else g.Later.push(a);
    });
    g.Done.reverse();
    return g;
  }

  /* ---------- automatic Teams reminders ---------- */
  const TEAMS_DEFAULTS = {
    days: [1, 2, 3, 4, 5], time: "09:00",
    on: { closeDo: true, closeCase: true, overdue: true, dueSoon: true, staleDo: true, staleCase: true },
    dueSoonDays: 2, staleDays: 5, caseStaleDays: 5, repeatDays: 2, maxPerItem: 5, maxItems: 15,
    exclude: [], skip: {},
    intro: "Here's your Support Hub reminder. These need your attention today:",
    closing: "Please update them in DevOps or NetSuite today. If something is blocking you, just reply to this message.",
  };
  const REASON_GROUP = { closeDo: "Please close", closeCase: "Please close", overdue: "Overdue", dueSoon: "Due soon", staleDo: "No recent update", staleCase: "No recent update" };
  const GROUP_ORDER = ["Please close", "Overdue", "Due soon", "No recent update"];
  const atTime = (d, time) => { const [h, m] = String(time || "09:00").split(":").map(Number); const x = new Date(d); x.setHours(h || 0, m || 0, 0, 0); return x; };
  /** Working days (Mon–Fri) from the day of `from` to the day of `to`: Fri→Mon = 1. */
  function workDaysBetween(from, to) {
    const a = new Date(from); a.setHours(0, 0, 0, 0);
    const b = new Date(to); b.setHours(0, 0, 0, 0);
    let n = 0;
    while (a < b) { a.setDate(a.getDate() + 1); if (a.getDay() !== 0 && a.getDay() !== 6) n++; }
    return n;
  }
  function addWorkDays(from, n) {
    const d = new Date(from); d.setHours(0, 0, 0, 0);
    let left = Math.max(0, Number(n) || 0);
    while (left > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) left--; }
    return d;
  }
  /**
   * Today's send time if it has passed and hasn't run yet; otherwise null.
   * Only today's time counts: a time missed on an earlier day is skipped, so nobody gets a reminder at an odd hour.
   */
  function teamsSlotDue(s, lastRun, now = Date.now()) {
    const n = new Date(now);
    if (!(s.days || []).includes(n.getDay())) return null;
    const slot = atTime(n, s.time);
    if (slot.getTime() > now) return null;
    if (lastRun && new Date(lastRun) >= slot) return null;
    return slot;
  }
  function teamsNextSlot(s, lastRun, now = Date.now()) {
    if (!(s.days || []).length) return null;
    for (let k = 0; k <= 7; k++) {
      const d = new Date(now); d.setDate(d.getDate() + k);
      if (!s.days.includes(d.getDay())) continue;
      const slot = atTime(d, s.time);
      if (k === 0 && slot.getTime() <= now && lastRun && new Date(lastRun) >= slot) continue;   // today's already sent
      if (k === 0 && slot.getTime() <= now && !(lastRun && new Date(lastRun) >= slot)) return slot;   // due now
      if (slot.getTime() > now) return slot;
    }
    return null;
  }
  const plural2 = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  /**
   * What to remind one person about.
   * @param {Array} items  [{key, kind:"do"|"case", nr, title, overdueDays, dueInDays, idleDays, closeDo, closeCase, caseNr, devopsNrs}]
   * @param {Object} s     settings (TEAMS_DEFAULTS shape)
   * @param {Array} hist   earlier Teams reminders to this person: [{key, at}]
   * @returns {{send:Array, held:Array}} send: items with reason/reasonKind/group; held: items with why
   */
  function pickReminders(items, settings, hist = [], now = Date.now()) {
    const s = { ...TEAMS_DEFAULTS, ...(settings || {}), on: { ...TEAMS_DEFAULTS.on, ...((settings && settings.on) || {}) } };
    const send = [], held = [];
    (items || []).forEach((it) => {
      let kind = "", reason = "";
      if (s.on.closeDo && it.kind === "do" && it.closeDo) { kind = "closeDo"; reason = `Case ${it.caseNr} is closed. Close this DevOps item, or reopen the case if work is still needed`; }
      else if (s.on.closeCase && it.kind === "case" && it.closeCase) { kind = "closeCase"; reason = `DevOps ${(it.devopsNrs || []).join(", ")} ${(it.devopsNrs || []).length === 1 ? "is" : "are"} closed. Update the client and close the case`; }
      else if (s.on.overdue && it.kind === "do" && it.overdueDays > 0) { kind = "overdue"; reason = `Overdue by ${plural2(it.overdueDays, "day")}`; }
      else if (s.on.dueSoon && it.kind === "do" && it.dueInDays !== null && it.dueInDays !== undefined && it.dueInDays >= 0 && it.dueInDays <= Number(s.dueSoonDays)) { kind = "dueSoon"; reason = it.dueInDays === 0 ? "Due today" : it.dueInDays === 1 ? "Due tomorrow" : `Due in ${it.dueInDays} days`; }
      else if (s.on.staleDo && it.kind === "do" && it.idleDays >= Number(s.staleDays)) { kind = "staleDo"; reason = `No update in ${plural2(it.idleDays, "day")}`; }
      else if (s.on.staleCase && it.kind === "case" && it.idleDays >= Number(s.caseStaleDays)) { kind = "staleCase"; reason = `No update on the case in ${plural2(it.idleDays, "day")}`; }
      if (!kind) return;
      const x = { ...it, reasonKind: kind, reason, group: REASON_GROUP[kind] };
      const pausedTo = s.skip && s.skip[it.key];
      if (pausedTo && new Date(pausedTo) > now) { held.push({ ...x, why: `Paused until ${new Date(pausedTo).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` }); return; }
      const mine = (hist || []).filter((h) => h.key === it.key && now - new Date(h.at) <= 30 * DAY).sort((a, b) => new Date(b.at) - new Date(a.at));
      if (Number(s.maxPerItem) > 0 && mine.length >= Number(s.maxPerItem)) { held.push({ ...x, why: `Already reminded ${plural2(mine.length, "time")} in 30 days. Follow up in person` }); return; }
      if (mine.length && workDaysBetween(mine[0].at, now) < Math.max(1, Number(s.repeatDays) || 1)) {
        held.push({ ...x, why: `Reminded ${new Date(mine[0].at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}. Next reminder from ${addWorkDays(mine[0].at, Math.max(1, Number(s.repeatDays) || 1)).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}` });
        return;
      }
      send.push(x);
    });
    send.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || (b.overdueDays || 0) - (a.overdueDays || 0) || (b.idleDays || 0) - (a.idleDays || 0));
    const max = Number(s.maxItems) || 0;
    if (max > 0 && send.length > max) send.splice(max).forEach((x) => held.push({ ...x, why: `Message limit of ${max} items reached. Included next time` }));
    return { send, held };
  }
  const escH = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const okUrl = (u) => /^https:\/\/[^\s"'<>]+$/i.test(String(u || "")) ? u : "";
  /** The Teams message (HTML that Teams shows: paragraphs, bold, lists and links). */
  function teamsMessage(person, picks, opts = {}) {
    const s = { ...TEAMS_DEFAULTS, ...opts };
    const first = String((person && person.name) || "").trim().split(/\s+/)[0] || "there";
    const link = (u, t) => okUrl(u) ? `<a href="${escH(okUrl(u))}">${escH(t)}</a>` : escH(t);
    const line = (x) => {
      const ref = x.kind === "do"
        ? `${link(x.url, "DevOps " + x.nr)}${x.caseNr ? ` · ${link(x.caseUrl, "Case " + x.caseNr)}` : ""}`
        : `${link(x.url, "Case " + x.nr)}${(x.devopsNrs || []).length ? ` · DevOps ${escH(x.devopsNrs.join(", "))}` : ""}`;
      return `<li><b>${ref}</b> · ${escH(x.title || "")}${x.client ? ` (${escH(x.client)})` : ""}<br><i>${escH(x.reason)}</i></li>`;
    };
    const parts = [`<p>Hi ${escH(first)},</p>`, `<p>${escH(s.intro)}</p>`];
    GROUP_ORDER.forEach((g) => {
      const list = (picks || []).filter((x) => x.group === g);
      if (list.length) parts.push(`<p><b>${escH(g)}</b></p><ul>${list.map(line).join("")}</ul>`);
    });
    parts.push(`<p>${escH(s.closing)}</p>`);
    parts.push(`<p><i>Sent automatically by the AHT Support Hub${opts.senderName ? ` for ${escH(opts.senderName)}` : ""}.</i></p>`);
    return parts.join("");
  }

  /* ---------- when is a DevOps item planned for? (plain words for the consultant) ---------- */
  const dShort = (d) => { const x = new Date(d); return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][x.getDay()]} ${x.getDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][x.getMonth()]}`; };
  /**
   * @param {{closed?:boolean, iteration?:string, start?:string, finish?:string, target?:string, due?:string}} p
   * @returns {{text:string, tone:"good"|"warn"|"bad"|"", when:string|null}}
   */
  function plannedText(p, now = Date.now()) {
    const sprint = String(p.iteration || "").split("\\").pop();
    const hasSprint = !!sprint && String(p.iteration || "").includes("\\");
    const day = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
    const today = day(now);
    const target = p.target || p.due || "";
    const tgt = target ? ` Target date ${dShort(target)}${day(target) < today && !p.closed ? " (passed)" : ""}.` : "";
    if (p.closed) return { text: "Done: the DevOps work is closed.", tone: "good", when: null };
    if (hasSprint && p.start && p.finish) {
      const s = day(p.start), f = day(p.finish);
      if (today < s) return { text: `Planned for ${sprint}, starting ${dShort(p.start)} and ending ${dShort(p.finish)}.${tgt}`, tone: "", when: p.finish };
      if (today <= f) return { text: `In the current sprint (${sprint}), which ends ${dShort(p.finish)}.${tgt}`, tone: "good", when: p.finish };
      return { text: `Was planned for ${sprint}, which ended ${dShort(p.finish)}, and it isn't done. Ask the development team for a new date.${tgt}`, tone: "bad", when: null };
    }
    if (hasSprint) return { text: `In ${sprint} (no sprint dates set).${tgt}`, tone: "", when: target || null };
    if (target) return { text: `Not in a sprint yet.${tgt}`, tone: day(target) < today ? "bad" : "warn", when: target };
    return { text: "Not planned yet: no sprint or target date. Ask the development team when it will be done.", tone: "warn", when: null };
  }
  /** "1:30", "1.5", "90m", "1h 30m", "45" (minutes) → minutes, or null. */
  function parseDuration(v) {
    const s = String(v || "").trim().toLowerCase();
    if (!s) return null;
    let m;
    if ((m = /^(\d{1,2}):([0-5]\d)$/.exec(s))) return Number(m[1]) * 60 + Number(m[2]);
    if ((m = /^(?:(\d+(?:[.,]\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?|s)?)?)?$/.exec(s)) && (m[1] || m[2])) return Math.round(Number(String(m[1] || 0).replace(",", ".")) * 60) + Number(m[2] || 0);
    if ((m = /^(\d+(?:[.,]\d+)?)$/.exec(s))) { const n = Number(m[1].replace(",", ".")); return n <= 12 && /[.,]/.test(m[1]) ? Math.round(n * 60) : n <= 8 && !/[.,]/.test(m[1]) ? n * 60 : Math.round(n); }
    return null;
  }
  const fmtMinutes = (n) => { n = Math.max(0, Math.round(Number(n) || 0)); const h = Math.floor(n / 60), m = n % 60; return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`; };

  /* =================== Automations the administrator builds: When → Only if → Then =================== */
  const AUTO_FIELDS = [
    { id: "case.status", label: "CRM status", group: "CRM case", type: "enum" },
    { id: "case.closed", label: "CRM case is closed", yes: "the CRM case is closed", no: "the CRM case is open", group: "CRM case", type: "bool" },
    { id: "case.client", label: "Client", group: "CRM case", type: "enum" },
    { id: "case.clientType", label: "Client type", group: "CRM case", type: "enum" },
    { id: "case.strategic", label: "Strategic client", yes: "the client is strategic", no: "the client isn't strategic", group: "CRM case", type: "bool" },
    { id: "case.product", label: "Product", group: "CRM case", type: "enum" },
    { id: "case.owner", label: "CRM case assigned to", group: "CRM case", type: "enum" },
    { id: "case.subject", label: "Case subject", group: "CRM case", type: "text" },
    { id: "case.daysOpen", label: "Days since the case was opened", group: "CRM case", type: "number" },
    { id: "case.daysIdle", label: "Days since the case was last updated", group: "CRM case", type: "number" },
    { id: "case.hasDevops", label: "Case has a linked DevOps item", yes: "the case has a linked DevOps item", no: "the case has no linked DevOps item", group: "CRM case", type: "bool" },
    { id: "case.allDevopsClosed", label: "All linked DevOps items are closed", yes: "all linked DevOps items are closed", no: "not all linked DevOps items are closed", group: "CRM case", type: "bool" },
    { id: "do.state", label: "DevOps state", group: "DevOps", type: "enum" },
    { id: "do.closed", label: "DevOps item is closed", yes: "the DevOps item is closed", no: "the DevOps item is open", group: "DevOps", type: "bool" },
    { id: "do.type", label: "DevOps type", group: "DevOps", type: "enum" },
    { id: "do.project", label: "DevOps project", group: "DevOps", type: "enum" },
    { id: "do.owner", label: "DevOps assigned to", group: "DevOps", type: "enum" },
    { id: "do.priority", label: "DevOps priority", group: "DevOps", type: "number" },
    { id: "do.sprint", label: "DevOps sprint", group: "DevOps", type: "enum" },
    { id: "do.tags", label: "DevOps tags", group: "DevOps", type: "text" },
    { id: "do.title", label: "DevOps title", group: "DevOps", type: "text" },
    { id: "do.daysIdle", label: "Days since DevOps was last changed", group: "DevOps", type: "number" },
    { id: "do.daysOpen", label: "Days since DevOps was created", group: "DevOps", type: "number" },
    { id: "do.overdue", label: "DevOps is past its due or target date", yes: "the DevOps item is past its due or target date", no: "the DevOps item isn't past its due or target date", group: "DevOps", type: "bool" },
    { id: "do.dueInDays", label: "Days until the DevOps due or target date", group: "DevOps", type: "number" },
    { id: "do.hasCase", label: "DevOps item has a linked CRM case", yes: "the DevOps item has a linked CRM case", no: "the DevOps item has no linked CRM case", group: "DevOps", type: "bool" },
  ];
  const AUTO_OPS = {
    enum: [["is", "is"], ["isNot", "is not"], ["oneOf", "is one of"], ["notOneOf", "is none of"], ["contains", "contains"], ["notContains", "does not contain"], ["empty", "is empty"], ["notEmpty", "is not empty"]],
    text: [["contains", "contains"], ["notContains", "does not contain"], ["is", "is"], ["isNot", "is not"], ["empty", "is empty"], ["notEmpty", "is not empty"]],
    number: [["gt", "more than"], ["gte", "at least"], ["lt", "less than"], ["lte", "at most"], ["eq", "exactly"], ["empty", "is empty"], ["notEmpty", "is not empty"]],
    bool: [["yes", "yes"], ["no", "no"]],
  };
  const NO_VALUE_OPS = new Set(["empty", "notEmpty", "yes", "no"]);
  const NEGATIVE_OPS = new Set(["isNot", "notOneOf", "notContains", "no", "empty"]);
  const fieldOf = (id) => AUTO_FIELDS.find((f) => f.id === id) || null;
  const autoList = (v) => String(v == null ? "" : v).split(/[,;\n]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  function testOne(op, v, want) {
    const isNil = v === null || v === undefined || v === "";
    const s = String(v == null ? "" : v).trim().toLowerCase(), w = String(want == null ? "" : want).trim().toLowerCase();
    switch (op) {
      case "is": return !isNil && s === w;
      case "isNot": return isNil || s !== w;
      case "oneOf": return !isNil && autoList(want).includes(s);
      case "notOneOf": return isNil || !autoList(want).includes(s);
      case "contains": return !isNil && w !== "" && s.includes(w);
      case "notContains": return isNil || w === "" || !s.includes(w);
      case "empty": return isNil;
      case "notEmpty": return !isNil;
      case "yes": return v === true;
      case "no": return v !== true;
      case "gt": return !isNil && Number(v) > Number(want);
      case "gte": return !isNil && Number(v) >= Number(want);
      case "lt": return !isNil && Number(v) < Number(want);
      case "lte": return !isNil && Number(v) <= Number(want);
      case "eq": return !isNil && Number(v) === Number(want);
    }
    return false;
  }
  /** One condition against the facts. A field can hold several values (a case with several DevOps items):
   *  a positive test passes if ANY value passes ("DevOps state is Resolved" = at least one item is Resolved);
   *  a negative test needs ALL of them to pass ("DevOps state is not Closed" = none is Closed). */
  function testCondition(c, facts) {
    const v = facts[c.field];
    const vals = Array.isArray(v) ? v : [v];
    if (Array.isArray(v) && !v.length) return testOne(c.op, null, c.value);
    return NEGATIVE_OPS.has(c.op) ? vals.every((x) => testOne(c.op, x, c.value)) : vals.some((x) => testOne(c.op, x, c.value));
  }
  function matchConditions(conds, match, facts) {
    const list = (conds || []).filter((c) => c && c.field && c.op);
    const results = list.map((c) => ({ c, ok: testCondition(c, facts) }));
    const ok = !list.length || (match === "any" ? results.some((r) => r.ok) : results.every((r) => r.ok));
    return { ok, results };
  }

  /* change detection: compare two snapshots of the same ticket */
  const AUTO_EVENTS = [
    { id: "devopsState", label: "the DevOps state changes", fromTo: "do.state" },
    { id: "devopsAssigned", label: "the DevOps item is assigned to someone else" },
    { id: "devopsPlanned", label: "the DevOps sprint or target date changes" },
    { id: "devopsComment", label: "someone adds to the DevOps discussion" },
    { id: "caseStatus", label: "the CRM status changes", fromTo: "case.status" },
    { id: "caseAssigned", label: "the CRM case is assigned to someone else" },
    { id: "newCase", label: "a new CRM case appears" },
    { id: "newDevops", label: "a new DevOps item appears" },
  ];
  /**
   * @param prev  snapshot or undefined (first time this ticket is seen)
   * @param cur   { caseStatus, caseOwner, created, dos: { [id]: { state, owner, sprint, target, comments } } }
   * @returns [{ type, ref, from, to, sig }]  sig identifies the event, so "each time" fires once per change
   */
  function diffEvents(prev, cur, opts = {}) {
    const ev = [];
    if (!cur) return ev;
    if (!prev) {
      if (opts.isNewCase) ev.push({ type: "newCase", ref: "", from: "", to: "", sig: "newCase" });
      Object.keys(cur.dos || {}).forEach((id) => { if (opts.newDevops && opts.newDevops.includes(Number(id))) ev.push({ type: "newDevops", ref: id, from: "", to: "", sig: "newDevops:" + id }); });
      return ev;
    }
    const n = (x) => String(x == null ? "" : x);
    if (n(prev.caseStatus) !== n(cur.caseStatus) && cur.caseStatus !== undefined && prev.caseStatus !== undefined) ev.push({ type: "caseStatus", ref: "", from: n(prev.caseStatus), to: n(cur.caseStatus), sig: `caseStatus:${n(prev.caseStatus)}>${n(cur.caseStatus)}` });
    if (n(prev.caseOwner) !== n(cur.caseOwner) && prev.caseOwner !== undefined && cur.caseOwner !== undefined) ev.push({ type: "caseAssigned", ref: "", from: n(prev.caseOwner), to: n(cur.caseOwner), sig: `caseAssigned:${n(cur.caseOwner)}` });
    Object.entries(cur.dos || {}).forEach(([id, d]) => {
      const p = (prev.dos || {})[id];
      if (!p) { if (opts.newDevops && opts.newDevops.includes(Number(id))) ev.push({ type: "newDevops", ref: id, from: "", to: "", sig: "newDevops:" + id }); return; }
      if (n(p.state) !== n(d.state)) ev.push({ type: "devopsState", ref: id, from: n(p.state), to: n(d.state), sig: `devopsState:${id}:${n(p.state)}>${n(d.state)}` });
      if (n(p.owner) !== n(d.owner)) ev.push({ type: "devopsAssigned", ref: id, from: n(p.owner), to: n(d.owner), sig: `devopsAssigned:${id}:${n(d.owner)}` });
      if (n(p.sprint) !== n(d.sprint) || n(p.target).slice(0, 10) !== n(d.target).slice(0, 10)) ev.push({ type: "devopsPlanned", ref: id, from: [p.sprint, n(p.target).slice(0, 10)].filter(Boolean).join(" · "), to: [d.sprint, n(d.target).slice(0, 10)].filter(Boolean).join(" · "), sig: `devopsPlanned:${id}:${n(d.sprint)}:${n(d.target).slice(0, 10)}` });
      if (Number(d.comments) > Number(p.comments || 0)) ev.push({ type: "devopsComment", ref: id, from: String(p.comments || 0), to: String(d.comments), sig: `devopsComment:${id}:${d.comments}` });
    });
    return ev;
  }
  /** Does one event start this automation? (the event type, and the optional "from"/"to" values) */
  function eventMatches(trigger, e) {
    if (!trigger || trigger.type !== "change" || trigger.event !== e.type) return false;
    const from = autoList((trigger.from || []).join(",")), to = autoList((trigger.to || []).join(","));
    if (from.length && !from.includes(String(e.from).toLowerCase())) return false;
    if (to.length && !to.includes(String(e.to).toLowerCase())) return false;
    return true;
  }
  /** Should the automation act on this ticket now, given what it did before? */
  function repeatAllows(a, key, history, now = Date.now(), sig = "") {
    const mine = (history || []).filter((h) => h.auto === a.id && h.key === key && h.status !== "failed" && h.status !== "skipped" && h.status !== "excluded");
    if (mine.some((h) => h.status === "waiting")) return { ok: false, why: "Already waiting for your OK" };
    const r = a.repeat || { mode: "once" };
    if (r.mode === "once" && mine.length) return { ok: false, why: "Already done once for this ticket" };
    if (r.mode === "days") {
      const last = mine.slice().sort((x, y) => new Date(y.at) - new Date(x.at))[0];
      const n = Math.max(1, Number(r.days) || 7);
      if (last && now - new Date(last.at).getTime() < n * DAY) return { ok: false, why: `Done ${Math.floor((now - new Date(last.at).getTime()) / DAY)} day(s) ago. Next time after ${n} days` };
    }
    if (r.mode === "each" && sig && mine.some((h) => h.sig === sig)) return { ok: false, why: "Already done for this change" };
    return { ok: true, why: "" };
  }
  /** Fill-ins like {client} in an email or comment. Unknown names stay as they are, so a typo shows in the preview. */
  function fillTemplate(text, vars) {
    return String(text || "").replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(vars || {}, k) ? String(vars[k] == null ? "" : vars[k]) : m));
  }
  const AUTO_VARS = [
    ["client", "Client"], ["contact", "Contact's first name"], ["case", "CRM case number"], ["caseTitle", "Case subject"], ["caseStatus", "CRM status"], ["caseOwner", "Who has the case"],
    ["devops", "DevOps number(s)"], ["devopsTitle", "DevOps title"], ["devopsState", "DevOps state"], ["devopsOwner", "Who has the DevOps item"], ["sprint", "Sprint"],
    ["targetDate", "Target date"], ["planned", "When it's planned, in words"], ["latestComment", "Latest DevOps comment"], ["change", "What changed"], ["me", "Your name"], ["today", "Today's date"],
  ];
  const ACTION_TYPES = [
    { id: "emailClient", label: "Email the client", needs: "netsuite", subject: "case" },
    { id: "devopsComment", label: "Add to the DevOps discussion", needs: "devops", subject: "devops" },
    { id: "caseStatus", label: "Change the CRM status", needs: "netsuite", subject: "case" },
    { id: "devopsState", label: "Change the DevOps state", needs: "devops", subject: "devops" },
    { id: "caseTask", label: "Add a CRM task for the case owner", needs: "netsuite", subject: "case" },
    { id: "teamsMessage", label: "Send a Teams message", needs: "teams", subject: "any" },
  ];
  const DAYN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const daysWords = (days) => { const d = (days || []).slice().sort(); const k = d.join(","); return k === "1,2,3,4,5" ? "every weekday" : k === "0,1,2,3,4,5,6" ? "every day" : d.length ? "every " + d.map((x) => DAYN[x]).join(", ") : "on no days"; };
  /** The automation in one plain sentence. */
  function describeAutomation(a) {
    const subj = a.subject === "devops" ? "DevOps items" : "CRM cases";
    const t = a.trigger || {};
    let when;
    if (t.type === "change") { const e = AUTO_EVENTS.find((x) => x.id === t.event); when = `As soon as ${e ? e.label : "something changes"}${(t.from || []).length ? ` from ${t.from.join(" or ")}` : ""}${(t.to || []).length ? ` to ${t.to.join(" or ")}` : ""}`; }
    else when = `${daysWords(t.days).replace(/^./, (c) => c.toUpperCase())} at ${t.time || "08:00"}`;
    const conds = (a.conditions || []).filter((c) => c.field && c.op).map((c) => { const f = fieldOf(c.field);
      if (f && f.type === "bool") return c.op === "no" ? f.no : f.yes;
      const op = ((AUTO_OPS[f ? f.type : "text"] || []).find((o) => o[0] === c.op) || [c.op, c.op])[1]; return `${f ? f.label : c.field} ${op}${NO_VALUE_OPS.has(c.op) ? "" : ` ${c.value}`}${f && f.type === "number" && /^days/i.test(f.label) && !NO_VALUE_OPS.has(c.op) ? "" : ""}`; });
    const acts = (a.actions || []).map((x) => { const at = ACTION_TYPES.find((y) => y.id === x.type); let s = at ? at.label.toLowerCase() : x.type; if (x.type === "caseStatus") s = `set the CRM status to ${x.status || "?"}`; if (x.type === "devopsState") s = `set the DevOps state to ${x.state || "?"}`; if (x.type === "teamsMessage") s = `send a Teams message to ${x.to === "devopsOwner" ? "the DevOps owner" : x.to === "both" ? "both owners" : "the case owner"}`; return s; });
    const rep = (a.repeat || {}).mode === "days" ? `at most every ${a.repeat.days} days per ticket` : (a.repeat || {}).mode === "each" ? (t.type === "change" ? "each time it happens" : "at every scheduled run") : "once per ticket";
    return `${when}, for ${subj}${conds.length ? ` where ${conds.join(a.match === "any" ? " or " : " and ")}` : ""}: ${acts.length ? acts.join(", then ") : "(no action yet)"}. ${rep.replace(/^./, (c) => c.toUpperCase())}${a.approval === "review" ? ", after you approve it" : ""}.`;
  }
  function validateAutomation(a) {
    const errs = [];
    if (!String(a.name || "").trim()) errs.push("Give the automation a name.");
    const t = a.trigger || {};
    if (t.type === "change" && !AUTO_EVENTS.some((e) => e.id === t.event)) errs.push("Choose what change starts it.");
    if (t.type !== "change" && (!(t.days || []).length || !/^\d{2}:\d{2}$/.test(t.time || ""))) errs.push("Choose at least one day and a time.");
    (a.conditions || []).forEach((c, i) => { const f = fieldOf(c.field); if (!f) errs.push(`Condition ${i + 1}: choose a field.`); else if (!NO_VALUE_OPS.has(c.op) && String(c.value == null ? "" : c.value).trim() === "") errs.push(`Condition ${i + 1}: fill in a value for "${f.label}".`); else if (f.type === "number" && !NO_VALUE_OPS.has(c.op) && !isFinite(Number(c.value))) errs.push(`Condition ${i + 1}: "${f.label}" needs a number.`); });
    if (!(a.actions || []).length) errs.push("Add at least one action under Then.");
    (a.actions || []).forEach((x, i) => {
      if (x.type === "emailClient" && (!String(x.subject || "").trim() || !String(x.body || "").trim())) errs.push(`Action ${i + 1}: the email needs a subject and a message.`);
      if (x.type === "devopsComment" && !String(x.text || "").trim()) errs.push(`Action ${i + 1}: write the DevOps comment.`);
      if (x.type === "caseStatus" && !String(x.status || "").trim()) errs.push(`Action ${i + 1}: choose the CRM status.`);
      if (x.type === "devopsState" && !String(x.state || "").trim()) errs.push(`Action ${i + 1}: choose the DevOps state.`);
      if (x.type === "caseTask" && !String(x.title || "").trim()) errs.push(`Action ${i + 1}: give the task a title.`);
      if (x.type === "teamsMessage" && !String(x.text || "").trim()) errs.push(`Action ${i + 1}: write the Teams message.`);
    });
    return errs;
  }

  return { AUTO_FIELDS, AUTO_OPS, NO_VALUE_OPS, AUTO_EVENTS, AUTO_VARS, ACTION_TYPES, matchConditions, testCondition, diffEvents, eventMatches, repeatAllows, fillTemplate, describeAutomation, validateAutomation, daysWords,
    plannedText, parseDuration, fmtMinutes, TEAMS_DEFAULTS, workDaysBetween, addWorkDays, teamsSlotDue, teamsNextSlot, pickReminders, teamsMessage, SCHED_TYPES, remindAt, dueReminders, schedGroups, onLeave, samePerson, listOf, scoreCandidates, linkCheck, computeKpis, summarise, DEFAULT_WEIGHTS, DEFAULT_TARGETS, KPI_DEFS };
})();
if (typeof module !== "undefined") module.exports = ENGINE;

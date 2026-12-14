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
  /* Half days: { date: "yyyy-mm-dd", part: "am" | "pm" }. The morning is 08:00–13:00, the afternoon 13:00–17:00. */
  const MIDDAY = 13;
  const dk = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  /** "am", "pm", "day" (both halves) or "" for this person on this day. */
  function halfDayOn(p, d) {
    const k = dk(d), parts = new Set(((p && p.halfDays) || []).filter((h) => h && h.date === k).map((h) => h.part));
    return parts.has("am") && parts.has("pm") ? "day" : parts.has("am") ? "am" : parts.has("pm") ? "pm" : "";
  }
  /**
   * Every stretch of time a person is away: p.away = [{from, to, kind: "leave"|"project", note}] (yyyy-mm-dd; either may be blank),
   * plus the older single leaveFrom/leaveTo (as leave). Nobody gets cases on these days.
   */
  function awayRanges(p) {
    if (!p) return [];
    const out = (Array.isArray(p.away) ? p.away : []).filter((r) => r && (r.from || r.to)).map((r) => ({ from: r.from || "", to: r.to || "", kind: r.kind === "project" ? "project" : "leave", note: r.note || "" }));
    if (p.leaveFrom || p.leaveTo) { const dup = out.some((r) => r.from === (p.leaveFrom || "") && r.to === (p.leaveTo || "")); if (!dup) out.push({ from: p.leaveFrom || "", to: p.leaveTo || "", kind: "leave", note: p.leaveNote || "" }); }
    return out.sort((a, b) => String(a.from).localeCompare(String(b.from)));
  }
  /** The stretch of time away that covers this day (or null). kind: only "leave" or only "project"; empty = either. */
  function awayOn(p, d, kind) {
    if (!p) return null;
    const k = dk(d);
    if (p.leave === true && !p.leaveFrom && !p.leaveTo && (!kind || kind === "leave")) return { from: "", to: "", kind: "leave", note: p.leaveNote || "" };
    return awayRanges(p).find((r) => (!kind || r.kind === kind) && (!r.from || k >= r.from) && (!r.to || k <= r.to)) || null;
  }
  /** The stretch away now, or the next one coming up (or null). */
  function nextAway(p, now = Date.now()) {
    const k = dk(now);
    return awayRanges(p).find((r) => !r.to || r.to >= k) || null;
  }
  /** Is this person away right now (leave, project/other, or their half day off)? */
  function onLeave(p, now = Date.now()) {
    if (!p) return false;
    const h = halfDayOn(p, now), hr = new Date(now).getHours() + new Date(now).getMinutes() / 60;
    if (h === "day" || (h === "am" && hr < MIDDAY) || (h === "pm" && hr >= MIDDAY)) return true;
    return !!awayOn(p, now);
  }
  /** Does a name from NetSuite/DevOps ("Lerato Mokoena", "lerato@x.com") belong to this person? */
  // "Lerato M." matches "Lerato Mokoena": same first name and the initial matches the surname
  function sameName(full, name) {
    const pn = low(full).replace(/[.,]/g, "").split(/\s+/).filter(Boolean);
    const nn = low(name).replace(/[.,]/g, "").split(/\s+/).filter(Boolean);
    if (!pn.length || !nn.length) return false;
    if (pn[0] !== nn[0]) return false;
    if (pn.length === 1 || nn.length === 1) return pn.length === nn.length;
    const a = pn[pn.length - 1], b = nn[nn.length - 1];
    return a === b || (a.length === 1 && b.startsWith(a)) || (b.length === 1 && a.startsWith(b));
  }
  /** The name in an email address: benjamin.padayachee@… → "benjamin padayachee" (only when it has a first name and a surname). */
  const nameFromEmail = (em) => { const x = low(em).split("@")[0].replace(/[._-]+/g, " ").replace(/\d+/g, "").trim(); return /\S\s+\S/.test(x) ? x : ""; };
  /**
   * Is this name (from NetSuite or DevOps) this person? Their Hub name, their email address, the name in their email
   * address (Basim Padayachee's email says benjamin.padayachee) and the names in "Also known as" all count.
   */
  function samePerson(name, p) {
    const n = low(name);
    if (!n || !p) return false;
    if (n === low(p.email) || n === low(p.name) || (p.nsEmail && n === low(p.nsEmail))) return true;
    if (sameName(p.name, n)) return true;
    const fe = nameFromEmail(p.email), fn = p.nsEmail ? nameFromEmail(p.nsEmail) : "";
    if ((fe && sameName(fe, n)) || (fn && sameName(fn, n))) return true;
    return listOf(p.aka).some((a) => low(a) === n || sameName(a, n));
  }
  const listOf = (v) => (Array.isArray(v) ? v : String(v || "").split(/[;,]/)).map((x) => String(x).trim()).filter(Boolean);
  const hasMatch = (list, value) => { const v = low(value); return !!v && listOf(list).some((x) => low(x) && (v === low(x) || v.includes(low(x)) || low(x).includes(v))); };

  /* ---------- auto-allocation ---------- */
  const DEFAULT_WEIGHTS = { product: 40, clientType: 20, strategic: 15, continuity: 10, workload: 30, roundRobin: 5 };
  /**
   * Score every active person for one unassigned case.
   * @param {{client:string, product:string, clientType?:string}} c
   * @param {Array} people   from People & access: {email,name,active,role,max,products,clientTypes,strategic,leaveFrom,leaveTo}
   * @param {Object} ctx     {load:{email:n}, today:{email:n}, clientHistory:{email:[clients]}, isStrategic:(client)=>bool, weights}
   * @returns {Array} candidates, best first: {email,name,score,reasons:[..],excluded:bool,why}
   */
  function scoreCandidates(c, people, ctx = {}) {
    const w = { ...DEFAULT_WEIGHTS, ...(ctx.weights || {}) };
    const strategic = !!(ctx.isStrategic && ctx.isStrategic(c.client));
    const now = ctx.now || Date.now();
    const out = (people || []).filter((p) => p && p.email && p.active !== false && p.assignable !== false && !/develop/i.test(p.team || "")).map((p) => {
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
  /**
   * DevOps numbers mentioned in a case subject or description.
   * "sure": written with a DevOps word in front (DevOps 2201, DO#2201, ADO-2201, work item 2201, Bug 2201, "DevOps: 2201, 2202").
   * "maybe": a bare number (or #2201) that matches a DevOps item the Hub knows, and isn't an invoice, amount, date or phone number.
   * @returns {{sure:number[], maybe:number[]}}
   */
  function devopsInText(text, { known = null, exclude = [] } = {}) {
    const s = String(text || ""), sure = new Set(), maybe = new Set();
    const ex = new Set((exclude || []).map(String));
    const keep = (n) => n && !ex.has(String(n)) && String(n).length >= 3 && String(n).length <= 7;
    const LIST = "(\\d{3,7}(?:\\s*(?:,|&|\\/|\\+|and|en)\\s*#?\\d{3,7})*)\\b";
    const SEP = "\\s*(?:item|ticket|ref(?:erence)?)?\\s*(?:no\\.?|nr\\.?|num(?:ber)?|#|:|-|–)*\\s*#?\\s*";
    const res = [
      new RegExp("(?:\\b(?:azure\\s*)?dev\\s*-?\\s*ops|\\bado|\\bwork\\s*-?\\s*item|\\bbug|\\bpbi|\\buser\\s*story|\\bsupport\\s*request)" + SEP + LIST, "gi"),
      new RegExp("\\b(?:DO|WI)" + SEP + LIST, "g"),                 // DO 2201, DO#2201, WI-2201 (capitals only: "do" is an ordinary word)
      new RegExp("\\bdo\\s*(?:#|:|-|–)\\s*" + LIST, "gi"),           // do#2201, do: 2201
    ];
    let m;
    res.forEach((re) => { while ((m = re.exec(s))) (m[1].match(/\d{3,7}/g) || []).forEach((n) => { if (keep(n)) sure.add(Number(n)); }); });
    if (known) {
      const bare = /(^|[^\w.,\/:-])#?(\d{3,7})(?![\w.,\/:-]?\d)/g;
      while ((m = bare.exec(s))) {
        const n = Number(m[2]), before = s.slice(Math.max(0, m.index - 14), m.index + m[1].length).toLowerCase();
        if (!keep(n) || sure.has(n) || !known.has(n)) continue;
        if (/(inv(oice)?|case|ticket|po|order|ref|quote|acc(ount)?|r|zar|usd|\$|tel|cell|ext|tax|year|v)\s*[:#.-]?\s*$/.test(before)) continue;
        if (/\d[\s-]+$/.test(before) || /^[\s-]+\d/.test(s.slice(m.index + m[0].length))) continue;   // part of a phone number or a longer number
        if (n >= 1900 && n <= 2099 && String(m[2]).length === 4 && !/#/.test(before.slice(-1))) continue;   // looks like a year
        maybe.add(n);
      }
    }
    return { sure: [...sure], maybe: [...maybe] };
  }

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
    // DevOps numbers mentioned in the case subject: a link too, until both systems say so
    const mentioned = [];
    Object.entries(cases || {}).forEach(([k, r]) => {
      if (!r || !(r.subject || r.description)) return;
      // the subject first, then the description (a number found in both counts once, as the subject's)
      const found = new Map();
      [["subject", r.subject], ["description", r.description]].forEach(([where, txt]) => {
        if (!txt) return;
        const f = devopsInText(txt, { known: seen, exclude: [k] });
        f.sure.forEach((id) => { const was = found.get(id); if (!was || !was.sure) found.set(id, { sure: true, where: was && was.sure ? was.where : where }); });
        f.maybe.forEach((id) => { if (!found.has(id)) found.set(id, { sure: false, where }); });
      });
      [...found.entries()].map(([id, v]) => [id, v.sure, v.where]).forEach(([id, sure, where]) => {
        const have = byCase.get(String(k)) && byCase.get(String(k)).get(id);
        if (have && (have.from.has("NetSuite") || have.from.has("DevOps"))) return;
        const other = devCase.get(id);
        if (other && other !== String(k)) { if (!sure) return; problems.push({ kind: "subjectConflict", caseKey: String(k), devopsId: id, sure, where, text: `Case ${k}'s ${where} mentions DevOps ${id}, but DevOps ${id} says it belongs to case ${other}.` }); return; }
        if (sure) add(String(k), id, where === "description" ? "Description" : "Subject");
        mentioned.push({ kind: "inSubject", caseKey: String(k), devopsId: id, sure, where, known: seen.has(id), text: sure ? `Case ${k}'s ${where} names DevOps ${id}, but neither system links them yet.` : `Case ${k}'s ${where} has the number ${id}, which is a DevOps item. Is it the linked item?` });
      });
    });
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
    return { byCase, byDevops, problems: problems.concat(mentioned) };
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
  /* Everything the administrator can measure. `days` = the period/limit the measurement uses (editable). */
  // the AHT standard targets (14 Dec 2026): the same for every consultant; working time is Mon–Fri 08:00–17:00
  const AHT_TARGETS = [["activeSupport", 10], ["doCaseClosed", 0], ["readyToClose", 0], ["reminderPct", 90], ["newToday", 10], ["respTime", 2], ["respBack", 4]];
  const KPI_CATALOG = [
    { k: "activeSupport", l: "Active support", s: "My work › Active support right now", better: "low", strict: true, def: 10 },
    { k: "doCaseClosed", l: "CRM case closed, DevOps still open", s: "My DevOps items still open while their CRM case is closed", better: "low", def: 0 },
    { k: "newToday", l: "New cases assigned today", s: "Cases given to me today; less when I'm away part of the day", better: "high", def: 10, perDay: true },
    { k: "respTime", l: "First response to new cases", s: "Average working time from a new case being assigned to me to my first response (my last 5 working days)", better: "low", def: 2, unit: "h" },
    { k: "respBack", l: "Response to work back with me", s: "Average working time from a ticket coming back to me (DevOps sent it back, or it was handed to me) to my next response (my last 5 working days)", better: "low", def: 4, unit: "h" },
    { k: "open", l: "My open tickets", s: "CRM cases and DevOps items assigned to me", better: "low", unit: "", def: 10, note: "Target = most open tickets one person should have" },
    { k: "overdue", l: "DevOps past due date", s: "Open DevOps items past their due date", better: "low", def: 0 },
    { k: "stale", l: "Tickets waiting for an update", s: "Open tickets with no update in the number of days", better: "low", def: 2, days: 3 },
    { k: "readyToClose", l: "DevOps closed, CRM case still open", s: "The DevOps work is done, but my CRM case is still open", better: "low", def: 0 },
    { k: "closedWeek", l: "CRM cases closed", s: "Closed in the number of days", better: "high", def: 5, days: 7 },
    { k: "avgAge", l: "Age of my open cases", s: "Average days since they were logged", better: "low", def: 21, unit: "d" },
    { k: "oldCases", l: "Long-running cases", s: "Open cases logged more than the number of days ago", better: "low", def: 0, days: 30 },
    { k: "closeDays", l: "Days to resolve a case", s: "Typical days from logged to closed (last 90 days)", better: "low", def: 5, unit: "d" },
    { k: "escalated", l: "Escalated cases", s: "Open cases with the status Escalated", better: "low", def: 3 },
    { k: "newCases", l: "New cases in", s: "Cases logged in the number of days (workload, for information)", better: "info", def: 0, days: 7 },
    { k: "reminderPct", l: "Reminders attended to", s: "Teams reminders acted on, last 30 days", better: "high", def: 90, unit: "%" },
  ];
  const DEFAULT_KPIS = [["open"], ["overdue"], ["stale"], ["readyToClose"], ["closedWeek"], ["avgAge"], ["reminderPct"]].map(([k]) => { const d = KPI_CATALOG.find((c) => c.k === k); return { k, on: true, target: d.def, days: d.days || null }; });
  /** Turn the old fixed targets into the new KPI list (so existing settings carry over). */
  function kpisFromTargets(t = {}) {
    const m = { overdue: "maxOverdue", stale: "maxStale", readyToClose: "maxReadyToClose", closedWeek: "closePerWeek", avgAge: "maxAvgAge", reminderPct: "reminderPct" };
    return DEFAULT_KPIS.map((x) => ({ ...x, target: m[x.k] && t[m[x.k]] !== undefined ? Number(t[m[x.k]]) : x.target, days: x.k === "stale" && t.updateDays ? Number(t.updateDays) : x.days }));
  }
  /* ---------- your own measurements (custom KPIs) ---------- */
  const KPI_FIELDS = {
    cases: [["", "Any case"], ["status", "Status"], ["subject", "Subject"], ["client", "Client"], ["category", "Category"], ["priority", "Priority"], ["product", "Product"], ["clientType", "Client type"]],
    devops: [["", "Any DevOps item"], ["state", "State"], ["type", "Type"], ["title", "Title"], ["tags", "Tags"], ["priority", "Priority"]],
  };
  const KPI_WHICH = [["open", "that are open"], ["closed", "closed in the last"], ["opened", "opened in the last"], ["notUpdated", "open and not updated in the last"], ["all", "open or closed"]];
  const KPI_CALC = [["count", "How many"], ["pct", "Percentage"], ["avgDays", "Average days open"]];
  const isCustomKpi = (x) => !!(x && (x.custom || /^c_/.test(x.k || "")));
  const kpiNeedsDays = (x) => ["closed", "opened", "notUpdated"].includes(x.which);
  /** A plain-language line for a custom measurement, e.g. "Cases opened in the last 7 days where Category contains Payroll". */
  function describeKpi(x) {
    const what = x.what === "devops" ? "DevOps items" : "Cases";
    const which = (KPI_WHICH.find((w) => w[0] === x.which) || KPI_WHICH[0])[1] + (kpiNeedsDays(x) ? ` ${Number(x.days) || 7} days` : "");
    const f = (KPI_FIELDS[x.what === "devops" ? "devops" : "cases"].find((y) => y[0] === x.field) || ["", ""])[1];
    const words = listOf(x.words);
    const cond = x.field && words.length ? ` where ${f} ${x.not ? "doesn't contain" : "contains"} ${words.join(" or ")}` : "";
    const calc = x.calc === "pct" ? (cond ? "Share of " : "") : x.calc === "avgDays" ? "Average days open of " : "";
    return `${calc}${calc ? what.toLowerCase() : what} ${which}${cond}`;
  }
  /** The definition of any KPI in the list (built-in from the catalog, or the administrator's own). */
  function kpiDef(x) {
    if (!x) return null;
    if (!isCustomKpi(x)) return KPI_CATALOG.find((c) => c.k === x.k) || null;
    const unit = x.calc === "pct" ? "%" : x.calc === "avgDays" ? "d" : "";
    return { k: x.k, l: x.label || "My measurement", s: describeKpi(x), better: ["low", "high", "info"].includes(x.better) ? x.better : "low", unit, def: 0, days: null, custom: true };
  }
  /** Work out a custom measurement for one person. d.cases/d.devops as in personData. */
  function customKpiValue(x, d, now = Date.now()) {
    const devops = x.what === "devops";
    const items = (devops ? d.devops : d.cases) || [];
    const days = Number(x.days) || 7, cut = now - days * DAY;
    const closedAt = (i) => (devops ? i.closedDate || (i.closed ? i.changed : null) : i.closedAt);
    const updated = (i) => (devops ? i.changed : i.modified);
    const base = items.filter((i) => {
      switch (x.which) {
        case "closed": return i.closed && closedAt(i) && new Date(closedAt(i)) >= cut;
        case "opened": return i.created && new Date(i.created) >= cut;
        case "notUpdated": return !i.closed && updated(i) && new Date(updated(i)) < cut;
        case "all": return true;
        default: return !i.closed;
      }
    });
    const words = listOf(x.words).map((w) => w.toLowerCase());
    const hit = (i) => {
      if (!x.field || !words.length) return true;
      let v = i[x.field]; if (Array.isArray(v)) v = v.join(" ");
      const has = words.some((w) => String(v || "").toLowerCase().includes(w));
      return x.not ? !has : has;
    };
    const match = base.filter(hit);
    if (x.calc === "pct") return base.length ? Math.round((match.length / base.length) * 100) : null;
    if (x.calc === "avgDays") {
      const a = match.map((i) => (i.created ? ((i.closed && closedAt(i) ? new Date(closedAt(i)) : now) - new Date(i.created)) / DAY : null)).filter((y) => y !== null && !isNaN(y));
      return a.length ? Math.round((a.reduce((p, q) => p + q, 0) / a.length) * 10) / 10 : null;
    }
    return match.length;
  }
  /* ---------- this week (Monday to Sunday) ---------- */
  function weekRange(now = Date.now()) {
    const d = new Date(now); d.setHours(0, 0, 0, 0);
    const back = (d.getDay() + 6) % 7; d.setDate(d.getDate() - back);
    const end = new Date(d); end.setDate(end.getDate() + 7);
    return { start: d.getTime(), end: end.getTime() };
  }
  /** Leave days this week, on the person's working days (half days count 0.5). */
  function leaveDaysInWeek(p, now = Date.now()) {
    if (!p) return 0;
    const { start } = weekRange(now), wd = listOf(p.workDays).map(String);
    const working = wd.length ? wd : ["1", "2", "3", "4", "5"];
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const day = new Date(start); day.setDate(day.getDate() + i);
      if (!working.includes(String(day.getDay()))) continue;
      const full = !!awayOn(p, day, "leave");                          // project / other days are not leave
      if (full) { n += 1; continue; }
      const h = halfDayOn(p, day);
      n += h === "day" ? 1 : h ? 0.5 : 0;
    }
    return n;
  }
  /**
   * The scorecard's "This week" numbers for one person.
   * d.cases [{key, created, closed, closedAt}], d.devops [{closed, closedDate, changed}], d.allocations [{caseKey, at}] (cases the Hub gave them).
   * Cases assigned = cases given to them through the Hub this week, plus their cases opened this week.
   */
  function weekStatus(d, p, now = Date.now()) {
    const { start, end } = weekRange(now), inWeek = (t) => { if (!t) return false; const x = new Date(t).getTime(); return x >= start && x < end; };
    const assigned = new Set();
    (d.allocations || []).forEach((a) => { if (inWeek(a.at)) assigned.add(String(a.caseKey)); });
    (d.cases || []).forEach((c) => { if (inWeek(c.created)) assigned.add(String(c.key)); });
    return {
      start, end,
      assigned: assigned.size,
      leaveDays: leaveDaysInWeek(p, now),
      casesClosed: d.closedKnown === false && !(d.cases || []).some((c) => c.gone) ? null : (d.cases || []).filter((c) => c.closed && inWeek(c.closedAt)).length,
      devopsClosed: (d.devops || []).filter((i) => i.closed && inWeek(i.closedDate || i.changed)).length,
      casesGone: (d.cases || []).filter((c) => c.gone && inWeek(c.closedAt)).length,
      devopsGone: (d.devops || []).filter((i) => i.gone && inWeek(i.closedDate)).length,
    };
  }
  /**
   * Today's numbers for one person (My day › Today's performance). Same data as personData.
   * closed = cases + DevOps items closed today; activity = their tickets changed today (by anyone);
   * newIn = cases they got today (given by the Hub or opened today); open = open now; reminders = reminders they acted on today.
   */
  function dayStats(d, now = Date.now(), range) {
    const s0 = new Date(now); s0.setHours(0, 0, 0, 0);
    const st = range && range.start !== undefined ? range.start : s0.getTime(), en = range && range.end !== undefined ? Math.min(range.end, now + 60000) : now + 60000;
    const today = (t) => { if (!t) return false; const x = new Date(t).getTime(); return x >= st && x <= en; };
    const cases = d.cases || [], dos = d.devops || [];
    const newIn = new Set();
    (d.allocations || []).forEach((a) => { if (today(a.at)) newIn.add(String(a.caseKey)); });
    cases.forEach((c) => { if (today(c.created)) newIn.add(String(c.key)); });
    const casesClosed = cases.filter((c) => c.closed && today(c.closedAt)).length;
    const devopsClosed = dos.filter((i) => i.closed && today(i.closedDate || i.changed)).length;
    return {
      casesClosed, devopsClosed, closed: casesClosed + devopsClosed,
      activity: cases.filter((c) => !c.gone && today(c.modified)).length + dos.filter((i) => !i.gone && today(i.changed)).length,
      newIn: newIn.size,
      open: cases.filter((c) => !c.closed).length + dos.filter((i) => !i.closed).length,
      reminders: (d.reminders || []).filter((e) => (e.status === "acted" || e.status === "late") && today(e.actedAt)).length,
      remIgnored: (d.reminders || []).filter((e) => e.status === "ignored" && today(e.at)).length,
    };
  }
  /**
   * South African public holidays for a year (yyyy-mm-dd → name). Fixed days, Good Friday and Family Day (from Easter),
   * a holiday on a Sunday moves to the Monday (Public Holidays Act), plus days the government declared once.
   */
  const SA_EXTRA_HOLIDAYS = { "2024-05-29": "Election day", "2023-08-25": "Rugby World Cup holiday (declared, later withdrawn)" };
  const SA_HOL_CACHE = {};
  function saHolidays(year) {
    if (SA_HOL_CACHE[year]) return SA_HOL_CACHE[year];
    const k = (m, d) => `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const out = {};
    [[1, 1, "New Year's Day"], [3, 21, "Human Rights Day"], [4, 27, "Freedom Day"], [5, 1, "Workers' Day"], [6, 16, "Youth Day"], [8, 9, "National Women's Day"], [9, 24, "Heritage Day"], [12, 16, "Day of Reconciliation"], [12, 25, "Christmas Day"], [12, 26, "Day of Goodwill"]]
      .forEach(([m, d, n]) => { out[k(m, d)] = n; if (new Date(year, m - 1, d, 12).getDay() === 0) { const x = new Date(year, m - 1, d + 1, 12); out[k(x.getMonth() + 1, x.getDate())] = n + " (observed)"; } });
    // Easter Sunday (anonymous Gregorian algorithm)
    const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), kk = c % 4, l = (32 + 2 * e + 2 * i - h - kk) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const em = Math.floor((h + l - 7 * m + 114) / 31), ed = ((h + l - 7 * m + 114) % 31) + 1;
    const gf = new Date(year, em - 1, ed - 2, 12), fd = new Date(year, em - 1, ed + 1, 12);
    out[k(gf.getMonth() + 1, gf.getDate())] = "Good Friday"; out[k(fd.getMonth() + 1, fd.getDate())] = "Family Day";
    Object.keys(SA_EXTRA_HOLIDAYS).filter((x) => x.startsWith(year + "-") && !/withdrawn/.test(SA_EXTRA_HOLIDAYS[x])).forEach((x) => { out[x] = SA_EXTRA_HOLIDAYS[x]; });
    return (SA_HOL_CACHE[year] = out);
  }
  const saHoliday = (d) => { const x = new Date(d); return saHolidays(x.getFullYear())[dk(x)] || ""; };
  /**
   * Days away in a period (from/to = yyyy-mm-dd, both included), on the person's working days:
   * leave days, project/other days, half days (each morning or afternoon off), and the days left to work.
   */
  function awayCounts(p, from, to) {
    const out = { workDays: 0, leave: 0, project: 0, halfDays: 0, available: 0, holidays: 0 };
    if (!p || !from || !to || from > to) return out;
    // South African working days only: Monday to Friday (and only the person's own working days), never a public holiday
    const wd = listOf(p.workDays).map(String).filter((x) => ["1", "2", "3", "4", "5"].includes(x)), working = wd.length ? wd : ["1", "2", "3", "4", "5"];
    const d = new Date(from + "T12:00:00"), end = new Date(to + "T12:00:00");
    out.holidays = 0;
    for (let i = 0; d <= end && i < 400; i++, d.setDate(d.getDate() + 1)) {
      if (!working.includes(String(d.getDay()))) continue;
      if (saHoliday(d)) { out.holidays++; continue; }
      out.workDays++;
      if (awayOn(p, d, "leave")) { out.leave++; continue; }
      if (awayOn(p, d, "project")) { out.project++; continue; }
      const h = halfDayOn(p, d);
      if (h === "day") out.halfDays += 2; else if (h) out.halfDays += 1;
    }
    out.available = Math.max(0, out.workDays - out.leave - out.project - out.halfDays * 0.5);
    return out;
  }
  /**
   * Reminder follow-up board: per person, the tickets they were reminded about since `since`, counted once each
   * (the latest reminder decides): attended to (acted on, late or the ticket left the Hub), still waiting, not attended (ignored).
   */
  function remBoard(log, since, now = Date.now()) {
    const by = new Map();
    (log || []).filter((e) => e && e.email && e.at && new Date(e.at).getTime() >= since && new Date(e.at).getTime() <= now + 60000)
      .sort((a, b) => (a.at < b.at ? -1 : 1))
      .forEach((e) => {
        const em = String(e.email).toLowerCase();
        if (!by.has(em)) by.set(em, { email: em, name: e.name || em, tickets: new Map() });
        const key = e.itemId ? "d" + e.itemId : e.crm ? "c" + e.crm : "x" + e.id;
        by.get(em).tickets.set(key, e);                                   // the latest reminder about a ticket wins
      });
    return [...by.values()].map((x) => {
      const t = [...x.tickets.values()];
      const att = t.filter((e) => e.status === "acted" || e.status === "late" || e.status === "gone").length;
      const ign = t.filter((e) => e.status === "ignored").length;
      return { email: x.email, name: x.name, reminded: t.length, attended: att, waiting: t.length - att - ign, ignored: ign, pct: t.length ? Math.round((att / t.length) * 100) : null, tickets: t.slice().reverse() };
    });
  }
  /** KPIs as the administrator set them up; a person's own target wins over the team's. */
  /**
   * Working minutes between two moments for a person: Monday to Friday 08:00–17:00 only, never on a South African public
   * holiday, a leave or project day, or the half of a day they're off. Used for response times and for "how much of today".
   */
  /** The start (08:00) of someone's last n working days, today included when it's one of them. Weekends, SA public
      holidays, their leave and project days don't count; a half day does. */
  function workDaysStart(p, n, now) {
    const d = new Date(now === undefined ? Date.now() : now); d.setHours(8, 0, 0, 0);
    let got = 0;
    for (let i = 0; i < 120; i++) {
      const a = new Date(d), b = new Date(d); b.setHours(17, 0, 0, 0);
      if (workMinutesBetween(p, a, b) > 0) { got++; if (got >= (n || 5)) return a.getTime(); }
      d.setDate(d.getDate() - 1);
    }
    return d.getTime();
  }
  function workMinutesBetween(p, a, b) {
    let t0 = new Date(a).getTime(), t1 = new Date(b).getTime();
    if (!(t1 > t0)) return 0;
    let mins = 0; const d = new Date(t0); d.setHours(0, 0, 0, 0);
    for (let i = 0; d.getTime() <= t1 && i < 400; i++, d.setDate(d.getDate() + 1)) {
      const wd = d.getDay(); if (wd === 0 || wd === 6) continue;
      if (saHoliday(d) || (p && (awayOn(p, d, "leave") || awayOn(p, d, "project")))) continue;
      const half = p ? halfDayOn(p, d) : null; if (half === "day") continue;
      const at = (h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime();
      const blocks = half === "am" ? [[at(13), at(17)]] : half === "pm" ? [[at(8), at(13)]] : [[at(8), at(17)]];
      blocks.forEach(([x, y]) => { const lo = Math.max(x, t0), hi = Math.min(y, t1); if (hi > lo) mins += (hi - lo) / 60000; });
    }
    return Math.round(mins);
  }
  function computeKpisCfg(d, person, kpis, now = Date.now()) {
    const list = (kpis && kpis.length ? kpis : DEFAULT_KPIS).filter((x) => x.on !== false && !!kpiDef(x));
    const openDo = (d.devops || []).filter((x) => !x.closed), cases = d.cases || [], openCases = cases.filter((x) => !x.closed);
    const val = (x) => {
      if (isCustomKpi(x)) return customKpiValue(x, d, now);
      const days = Number(x.days) || 0;
      switch (x.k) {
        case "activeSupport": return d.activeSupport === undefined ? null : d.activeSupport;
        case "doCaseClosed": return d.doCaseClosed === undefined ? null : d.doCaseClosed;
        case "newToday": return d.newToday === undefined ? null : d.newToday;
        case "respTime": return d.respMins === undefined || d.respMins === null ? null : Math.round((d.respMins / 60) * 10) / 10;
        case "respBack": return d.respBackMins === undefined || d.respBackMins === null ? null : Math.round((d.respBackMins / 60) * 10) / 10;
        case "open": return openDo.length + openCases.length;
        case "overdue": return openDo.filter((y) => y.due && new Date(y.due).setHours(23, 59, 59) < now).length;
        case "stale": { const cut = now - (days || 3) * DAY; return openDo.filter((y) => y.changed && new Date(y.changed) < cut).length + openCases.filter((c) => c.modified && new Date(c.modified) < cut).length; }
        case "readyToClose": return openCases.filter((c) => c.readyToClose).length;
        case "closedWeek": return d.closedKnown === false && !cases.some((c) => c.gone) ? null : cases.filter((c) => c.closed && c.closedAt && now - new Date(c.closedAt) <= (days || 7) * DAY).length;
        case "avgAge": { const a = openCases.map((c) => (c.created ? (now - new Date(c.created)) / DAY : null)).filter((y) => y !== null && !isNaN(y)); return a.length ? Math.round(a.reduce((p, q) => p + q, 0) / a.length) : null; }
        case "oldCases": return openCases.filter((c) => c.created && now - new Date(c.created) > (days || 30) * DAY).length;
        case "closeDays": { const a = cases.filter((c) => c.closed && c.created && c.closedAt && now - new Date(c.closedAt) <= 90 * DAY).map((c) => (new Date(c.closedAt) - new Date(c.created)) / DAY).sort((p, q) => p - q); if (!a.length) return null; const m = a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2; return Math.round(m * 10) / 10; }
        case "escalated": return openCases.filter((c) => /escalat/i.test(c.status || "")).length;
        case "newCases": return cases.filter((c) => c.created && now - new Date(c.created) <= (days || 7) * DAY).length;
        case "reminderPct": { const r = (d.reminders || []).filter((y) => y.at && now - new Date(y.at) <= 30 * DAY && y.status !== "gone"); const dec = r.filter((y) => y.status !== "waiting").length; return dec ? Math.round((r.filter((y) => y.status === "acted" || y.status === "late").length / dec) * 100) : null; }
      }
      return null;
    };
    const rows = list.map((x) => {
      const c = kpiDef(x), value = val(x);
      // every consultant has the same targets (no personal ones); "new today" is less when they're away part of the day
      const own = null;
      let target = x.k === "open" && (x.target === undefined || x.target === null || x.target === "") ? Number(person && person.max) || 10 : Number(x.target);
      let note = "";
      if (c.perDay && d.availToday !== undefined) {
        if (d.availToday <= 0) { note = "Not counted today (weekend, public holiday, leave or project)"; }
        else if (d.availToday < 1) { target = Math.max(1, Math.round(target * d.availToday)); note = `Less today: ${Math.round(d.availToday * 9 * 10) / 10} of 9 working hours`; }
      }
      let status = "none";
      if (value === null || value === undefined || c.better === "info" || (c.perDay && d.availToday !== undefined && d.availToday <= 0)) status = "none";
      else if (c.better === "low" && c.strict) status = value < target ? "ok" : value < target + Math.max(1, Math.ceil(target * 0.5)) ? "warn" : "bad";
      else if (c.better === "low") status = value <= target ? "ok" : value <= target + Math.max(1, Math.ceil(target * 0.5)) ? "warn" : "bad";
      else status = value >= target ? "ok" : value >= target * 0.7 ? "warn" : "bad";
      const s = c.days ? c.s.replace("the number of days", `${x.days || c.days} days`) : c.s;
      return { k: x.k, l: x.label || c.l, s, better: c.better, strict: !!c.strict, unit: c.unit || "", value, target: c.better === "info" ? null : target, own: own !== null, status, note };
    });
    const bad = rows.filter((r) => r.status === "bad").length, warn = rows.filter((r) => r.status === "warn").length;
    return { values: Object.fromEntries(rows.map((r) => [r.k, r.value])), rows, overall: bad >= 2 ? "Off track" : bad === 1 || warn >= 2 ? "Needs attention" : "On track" };
  }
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
    { id: "case.ageDays", label: "CRM case is … days old or older", group: "CRM case", type: "number", fixedOp: "gte" },
    { id: "case.category", label: "CRM category", group: "CRM case", type: "enum" },
    { id: "case.subcategory", label: "CRM sub category", group: "CRM case", type: "enum" },
    { id: "case.type", label: "CRM type", group: "CRM case", type: "enum" },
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
    { id: "case.priority", label: "CRM priority", group: "CRM case", type: "enum" },
    { id: "case.escalatedTo", label: "Escalated to", group: "CRM case", type: "enum" },
    { id: "case.unassigned", label: "Case is not assigned yet", yes: "the case isn't assigned to a consultant yet (nobody, or a support queue)", no: "the case is assigned to a consultant", group: "CRM case", type: "bool" },
    { id: "case.keyClient", label: "Key client", yes: "the client is a key client", no: "the client isn't a key client", group: "CRM case", type: "bool" },
    { id: "case.ownerOnLeave", label: "Case owner is on leave", yes: "whoever has the case is on leave", no: "whoever has the case isn't on leave", group: "CRM case", type: "bool" },
    { id: "case.hoursIdle", label: "Hours since the case was last updated", group: "CRM case", type: "number" },
    { id: "case.hoursOpen", label: "Hours since the case was opened", group: "CRM case", type: "number" },
    { id: "case.devopsCount", label: "Number of linked DevOps items", group: "CRM case", type: "number" },
    { id: "case.devopsOverdue", label: "A linked DevOps item is overdue", yes: "a linked DevOps item is past its due date", no: "no linked DevOps item is past its due date", group: "CRM case", type: "bool" },
    { id: "case.hasDevops", label: "Case has a linked DevOps item", yes: "the case has a linked DevOps item", no: "the case has no linked DevOps item", group: "CRM case", type: "bool" },
    { id: "case.allDevopsClosed", label: "All linked DevOps items are closed", yes: "all linked DevOps items are closed", no: "not all linked DevOps items are closed", group: "CRM case", type: "bool" },
    { id: "do.ageDays", label: "DevOps item is … days old or older", group: "DevOps", type: "number", fixedOp: "gte" },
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
    { id: "do.hoursIdle", label: "Hours since DevOps was last changed", group: "DevOps", type: "number" },
    { id: "do.hasDue", label: "DevOps has a due or target date", yes: "the DevOps item has a due or target date", no: "the DevOps item has no due or target date", group: "DevOps", type: "bool" },
    { id: "do.comments", label: "Number of DevOps comments", group: "DevOps", type: "number" },
    { id: "do.createdBy", label: "DevOps created by", group: "DevOps", type: "enum" },
    { id: "do.remaining", label: "DevOps remaining work (hours)", group: "DevOps", type: "number" },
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
    if (r.mode === "hours") {
      const last = mine.slice().sort((x, y) => new Date(y.at) - new Date(x.at))[0];
      const n = Math.max(1, Number(r.hours) || 2);
      if (last && now - new Date(last.at).getTime() < n * 3600000) return { ok: false, why: `Done ${Math.floor((now - new Date(last.at).getTime()) / 3600000)} hour(s) ago. Next time after ${n} hours` };
      if (!inWorkHours(now)) return { ok: false, why: "Only between 08:00 and 17:00", later: true };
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
    { id: "assignCase", label: "Assign the CRM case", needs: "netsuite", subject: "case" },
    { id: "assignDevops", label: "Assign the DevOps item", needs: "devops", subject: "devops" },
    { id: "devopsTag", label: "Add a DevOps tag", needs: "devops", subject: "devops" },
    { id: "devopsPriority", label: "Change the DevOps priority", needs: "devops", subject: "devops" },
    { id: "scheduleFollowUp", label: "Put a follow-up in someone's schedule", needs: "", subject: "any" },
  ];
  /* Working hours for "every few hours": 08:00 to 17:00 */
  const WORK_FROM = 8, WORK_TO = 17;
  const inWorkHours = (now = Date.now()) => { const d = new Date(now), m = d.getHours() * 60 + d.getMinutes(); return m >= WORK_FROM * 60 && m <= WORK_TO * 60; };
  /** "Every N hours between 08:00 and 17:00" on the chosen days: the latest slot that has passed today and hasn't run yet, or null. */
  function everySlotDue(t, lastRun, now = Date.now()) {
    const n = new Date(now), h = Math.max(1, Math.min(9, Number(t.every) || 1));
    if (!(t.days || []).includes(n.getDay())) return null;
    let slot = null;
    for (let m = WORK_FROM * 60; m <= WORK_TO * 60; m += h * 60) { const x = new Date(n); x.setHours(Math.floor(m / 60), m % 60, 0, 0); if (x.getTime() <= now) slot = x; }
    if (!slot) return null;
    if (lastRun && new Date(lastRun) >= slot) return null;
    return slot;
  }
  /** The slots of one day, for the description: 08:00, 10:00, … 16:00 */
  const everySlots = (every) => { const h = Math.max(1, Math.min(9, Number(every) || 1)), out = []; for (let m = WORK_FROM * 60; m <= WORK_TO * 60; m += h * 60) out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`); return out; };
  const DAYN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const daysWords = (days) => { const d = (days || []).slice().sort(); const k = d.join(","); return k === "1,2,3,4,5" ? "every weekday" : k === "0,1,2,3,4,5,6" ? "every day" : d.length ? "every " + d.map((x) => DAYN[x]).join(", ") : "on no days"; };
  /** The automation in one plain sentence. */
  function describeAutomation(a) {
    const subj = a.subject === "devops" ? "DevOps items" : "CRM cases";
    const t = a.trigger || {};
    let when;
    if (t.type === "change") { const e = AUTO_EVENTS.find((x) => x.id === t.event); when = `As soon as ${e ? e.label : "something changes"}${(t.from || []).length ? ` from ${t.from.join(" or ")}` : ""}${(t.to || []).length ? ` to ${t.to.join(" or ")}` : ""}`; }
    else if (Number(t.every) > 0) when = `${daysWords(t.days).replace(/^./, (c) => c.toUpperCase())}, every ${t.every} hour${Number(t.every) === 1 ? "" : "s"} between 08:00 and 17:00 (${everySlots(t.every).join(", ")})`;
    else when = `${daysWords(t.days).replace(/^./, (c) => c.toUpperCase())} at ${t.time || "08:00"}`;
    const conds = (a.conditions || []).filter((c) => c.field && c.op).map((c) => { const f = fieldOf(c.field);
      if (f && f.type === "bool") return c.op === "no" ? f.no : f.yes;
      if (f && f.fixedOp) return "the " + f.label.replace("…", String(c.value || "?"));
      const op = ((AUTO_OPS[f ? f.type : "text"] || []).find((o) => o[0] === c.op) || [c.op, c.op])[1]; return `${f ? f.label : c.field} ${op}${NO_VALUE_OPS.has(c.op) ? "" : ` ${c.value}`}${f && f.type === "number" && /^days/i.test(f.label) && !NO_VALUE_OPS.has(c.op) ? "" : ""}`; });
    const acts = (a.actions || []).map((x) => { const at = ACTION_TYPES.find((y) => y.id === x.type); let s = at ? at.label.toLowerCase() : x.type; if (x.type === "caseStatus") s = `set the CRM status to ${x.status || "?"}`; if (x.type === "devopsState") s = `set the DevOps state to ${x.state || "?"}`; if (x.type === "teamsMessage") s = `send a Teams message to ${x.to === "devopsOwner" ? "the DevOps owner" : x.to === "both" ? "both owners" : x.to === "people" ? (x.people || []).join(", ") || "chosen people" : x.to === "chat" ? `the Teams group chat "${x.chatName || "?"}"` : "the case owner"}`;
      if (x.type === "assignCase") s = `assign the CRM case to ${x.who === "suggested" || !x.who ? "the consultant auto-assign suggests" : x.who}`;
      if (x.type === "assignDevops") s = `assign the DevOps item to ${x.who === "caseOwner" ? "whoever has the case" : x.who || "?"}`;
      if (x.type === "devopsTag") s = `add the DevOps tag "${x.tag || "?"}"`;
      if (x.type === "devopsPriority") s = `set the DevOps priority to ${x.priority || "?"}`;
      if (x.type === "scheduleFollowUp") s = `put a follow-up in ${x.who === "devopsOwner" ? "the DevOps owner's" : x.who === "me" ? "my" : "the case owner's"} schedule`;
      if (x.type === "caseTask" && x.done) s = "log a completed activity on the case";
      return s; });
    const rep = (a.repeat || {}).mode === "hours" ? `at most every ${a.repeat.hours || 2} hours per ticket, only between 08:00 and 17:00` : (a.repeat || {}).mode === "days" ? `at most every ${a.repeat.days} days per ticket` : (a.repeat || {}).mode === "each" ? (t.type === "change" ? "each time it happens" : "at every scheduled run") : "once per ticket";
    return `${when}, for ${subj}${conds.length ? ` where ${conds.join(a.match === "any" ? " or " : " and ")}` : ""}: ${acts.length ? acts.join(", then ") : "(no action yet)"}. ${rep.replace(/^./, (c) => c.toUpperCase())}${a.approval === "review" ? ", after you approve it" : ""}.`;
  }
  function validateAutomation(a) {
    const errs = [];
    if (!String(a.name || "").trim()) errs.push("Give the automation a name.");
    const t = a.trigger || {};
    if (t.type === "change" && !AUTO_EVENTS.some((e) => e.id === t.event)) errs.push("Choose what change starts it.");
    if (t.type !== "change" && (!(t.days || []).length || (!(Number(t.every) > 0) && !/^\d{2}:\d{2}$/.test(t.time || "")))) errs.push("Choose at least one day and a time.");
    if (t.type !== "change" && Number(t.every) > 9) errs.push("Every few hours: at most every 9 hours, between 08:00 and 17:00.");
    if ((a.repeat || {}).mode === "hours" && !(Number(a.repeat.hours) >= 1)) errs.push("How often: give the number of hours.");
    (a.conditions || []).forEach((c, i) => { const f = fieldOf(c.field); if (!f) errs.push(`Condition ${i + 1}: choose a field.`); else if (!NO_VALUE_OPS.has(c.op) && String(c.value == null ? "" : c.value).trim() === "") errs.push(`Condition ${i + 1}: fill in a value for "${f.label}".`); else if (f.type === "number" && !NO_VALUE_OPS.has(c.op) && !isFinite(Number(c.value))) errs.push(`Condition ${i + 1}: "${f.label}" needs a number.`); });
    if (!(a.actions || []).length) errs.push("Add at least one action under Then.");
    (a.actions || []).forEach((x, i) => {
      if (x.type === "emailClient" && (!String(x.subject || "").trim() || !String(x.body || "").trim())) errs.push(`Action ${i + 1}: the email needs a subject and a message.`);
      if (x.type === "devopsComment" && !String(x.text || "").trim()) errs.push(`Action ${i + 1}: write the DevOps comment.`);
      if (x.type === "caseStatus" && !String(x.status || "").trim()) errs.push(`Action ${i + 1}: choose the CRM status.`);
      if (x.type === "devopsState" && !String(x.state || "").trim()) errs.push(`Action ${i + 1}: choose the DevOps state.`);
      if (x.type === "caseTask" && !String(x.title || "").trim()) errs.push(`Action ${i + 1}: give the task a title.`);
      if (x.type === "teamsMessage" && !String(x.text || "").trim()) errs.push(`Action ${i + 1}: write the Teams message.`);
      if (x.type === "teamsMessage" && x.to === "people" && !(x.people || []).length) errs.push(`Action ${i + 1}: add at least one person to send the Teams message to.`);
      if (x.type === "teamsMessage" && x.to === "chat" && !x.chatId) errs.push(`Action ${i + 1}: choose the Teams group chat.`);
      if (x.type === "assignCase" && x.who !== "suggested" && !/@/.test(String(x.who || ""))) errs.push(`Action ${i + 1}: choose who gets the case.`);
      if (x.type === "assignDevops" && x.who !== "caseOwner" && !/@/.test(String(x.who || ""))) errs.push(`Action ${i + 1}: choose who gets the DevOps item.`);
      if (x.type === "devopsTag" && !String(x.tag || "").trim()) errs.push(`Action ${i + 1}: type the tag.`);
      if (x.type === "devopsPriority" && !/^[1-4]$/.test(String(x.priority || ""))) errs.push(`Action ${i + 1}: choose the priority (1 to 4).`);
      if (x.type === "scheduleFollowUp" && !String(x.title || "").trim()) errs.push(`Action ${i + 1}: write what the follow-up is about.`);
    });
    return errs;
  }

  /* =================== Auto-assign: who should take this case? ===================
     1) how big the case is (difficulty → hours of work, target days), 2) when each consultant could
     really finish it (backlog in hours, pace, hours per day minus appointments, leave, weekends),
     3) a score from what the administrator says matters most. */
  const ASSIGN_DEFAULTS = {
    mode: "suggest", notifyTeams: true, queueNames: "Corporate Support, Dealer Support",
    weights: { continuity: 30, product: 25, category: 15, seniority: 15, strategic: 10, workload: 20, finish: 25, pace: 10, fairness: 20 },
    fairCap: true, fairDays: 14,
    continuityDays: 90, hoursPerDay: 6, meetingMinutes: 45,
    effort: { Easy: 2, Medium: 6, Hard: 16 }, targetDays: { Easy: 2, Medium: 5, Hard: 10 },
    defaultDifficulty: "Medium", difficultyRules: [],
    preferDevopsCreator: true, requireProduct: false, hardSeniorOnly: true, easyToJuniors: true, strategicTrustedOnly: false, maxPerDay: 0,
    // don't flood people: a hard limit on active support cases, and on days of work already waiting
    maxActive: 12, maxBacklogDays: 5, priorityOverLimit: true,
    // a case whose linked DevOps items are all still with the developers isn't active support work, unless an item is in one of these states (or closed, or assigned to the consultant)
    devopsBackStates: ["Resolved", "Done", "Closed", "Ready for Testing", "Waiting for Support", "Info Required", "More Info Required", "Feedback"],
    subjectRules: [], categoryRules: [],
  };
  const ASSIGN_PRESETS = {
    balanced: { label: "Balanced", w: { continuity: 30, product: 25, category: 15, seniority: 15, strategic: 10, workload: 20, finish: 25, pace: 10, fairness: 20 } },
    continuity: { label: "Keep clients with the same consultant", w: { continuity: 60, product: 20, category: 10, seniority: 10, strategic: 10, workload: 10, finish: 20, pace: 5, fairness: 0 } },
    even: { label: "Spread work evenly", w: { continuity: 10, product: 15, category: 10, seniority: 10, strategic: 5, workload: 40, finish: 20, pace: 0, fairness: 45 } },
    fastest: { label: "Fastest resolution", w: { continuity: 15, product: 30, category: 20, seniority: 15, strategic: 5, workload: 15, finish: 50, pace: 30, fairness: 0 } },
    juniors: { label: "Develop juniors", w: { continuity: 15, product: 15, category: 10, seniority: 40, strategic: 10, workload: 20, finish: 15, pace: 0, fairness: 10 } },
  };
  const ASSIGN_FACTORS = [
    ["continuity", "Helped this customer recently", "The consultant who helped the client lately, as long as they can finish within the target."],
    ["product", "Knows the product", "The product is on the consultant's list."],
    ["category", "Knows the category", "The case category is on the consultant's list."],
    ["seniority", "Seniority fits the difficulty", "Hard cases to seniors, easy ones to juniors."],
    ["strategic", "Strategic clients to trusted staff", "Consultants marked for strategic clients get them."],
    ["workload", "Has the least work", "Fewest hours of open work, counting how long their cases take."],
    ["finish", "Can finish within the target", "Expected finish date, with leave, appointments and pace. Counts more as the case gets older."],
    ["pace", "Works fast", "Consultants who resolve cases quicker than the team."],
    ["fairness", "Fair share of new work", "Who has received less new work than their share over the last two weeks, in hours and allowing for leave and part-time."],
  ];
  const LEVELS = ["Easy", "Medium", "Hard"];
  /* ---------- My day: status lights and who we're waiting for ---------- */
  /** Robot (traffic light) for when something was last updated: green within a day, orange up to the update target, red after it. */
  function robot(updatedAt, updateDays = 3, now = Date.now()) {
    if (!updatedAt || isNaN(new Date(updatedAt))) return { tone: "grey", days: null };
    const days = Math.max(0, (now - new Date(updatedAt).getTime()) / 864e5), red = Math.max(1, Number(updateDays) || 3), amber = Math.min(1, red / 2);
    return { tone: days > red ? "red" : days > amber ? "orange" : "green", days: Math.floor(days) };
  }
  const firstOf = (n) => String(n || "").trim().split(/\s+/)[0] || "";
  /** Whose move it is on a CRM case, from its status (and escalation). */
  function crmWaitingOn(c) {
    const st = low(c && c.status), esc2 = String((c && c.escalatedTo) || "").trim(), owner = firstOf(c && c.assigned);
    if ((c && c.closed) || /closed|resolved|solved|cancel/.test(st)) return { who: "none", label: "Nobody: closed" };
    if (/(wait\w*|await\w*|pending)\s*(on|for)?\s*(the )?(client|customer|user|info|feedback|response|reply)|customer (to|response|feedback)|on hold.*(client|customer)|client (to|testing|feedback)/.test(st)) return { who: "client", label: "Client" };
    if (/third|vendor|supplier|partner|external/.test(st)) return { who: "third", label: "Third party" };
    if (/dev ?ops|develop|r ?& ?d|product team|programm|bug|fix in progress/.test(st)) return { who: "devops", label: "Developers (DevOps)" };
    if (esc2 || /escalat/.test(st)) return { who: "escalation", label: esc2 ? `Escalation: ${esc2}` : "Escalation" };
    return { who: "us", label: owner && !/^(unassigned|corporate|dealer|support)$/i.test(owner) ? `Us: ${owner}` : "Us: nobody assigned yet" };
  }
  /** Whose move it is on a DevOps item: the developers, or back with support (a "back" state, or assigned to someone in support). */
  function devopsWaitingOn(d, o = {}) {
    const st = low(d && d.state), back = (o.backStates || ASSIGN_DEFAULTS.devopsBackStates).map(low);
    const supportPerson = (o.support || []).find((p) => (d.assignedEmail && low(p.email) === low(d.assignedEmail)) || (d.assignedName && low(p.name) === low(d.assignedName)));
    if ((d && d.closed) || /^(closed|done|removed)$/.test(st)) return { who: o.caseOpen ? "us" : "none", label: o.caseOpen ? `Us: close the case${o.caseOwner ? ` (${firstOf(o.caseOwner)})` : ""}` : "Nobody: done" };
    if (back.includes(st)) return { who: "us", label: `Us: ${supportPerson ? firstOf(supportPerson.name) : o.caseOwner ? firstOf(o.caseOwner) : "support"} (${d.state})` };
    if (supportPerson) return { who: "us", label: `Us: ${firstOf(supportPerson.name)}` };
    return { who: "devops", label: d.assignedName ? `Developers: ${d.assignedName}` : "Developers: nobody assigned yet" };
  }
  /** Does the text contain one of the words or phrases (whole words, any case)? Returns the word, or "". */
  function wordHit(text, words) {
    const t = " " + String(text || "").toLowerCase().replace(/[^a-z0-9@._-]+/g, " ") + " ";
    return (words || []).find((w) => { const x = String(w || "").toLowerCase().replace(/[^a-z0-9@._-]+/g, " ").trim(); return x && t.includes(" " + x + " "); }) || "";
  }
  /** The first subject rule whose words are in the case subject: { words, people, mode, hit }. */
  function subjectRuleFor(c, rules) {
    for (const r of rules || []) { const hit = wordHit(c && c.subject, r.words); if (hit && (r.people || []).length) return { ...r, hit }; }
    return null;
  }
  /** The first category rule that matches the case's category or sub category (whole value, any case; "Payroll" also matches "Payroll - Payslips"). */
  function categoryRuleFor(c, rules) {
    const vals = [c && c.category, c && c.subcategory].map(low).filter(Boolean);
    if (!vals.length) return null;
    for (const r of rules || []) {
      if (!(r.people || []).length) continue;
      const hit = (r.categories || []).find((x) => { const w = low(x); return w && vals.some((v) => v === w || v.startsWith(w + " -") || v.startsWith(w + " –") || v.startsWith(w + ":")); });
      if (hit) return { ...r, hit };
    }
    return null;
  }
  /** The first client rule that matches the case: by client name (or part of it), an email address, or @domain on the case. */
  function clientRuleFor(c, rules) {
    const name = low(c && c.client), em = low(c && c.email);
    for (const r of rules || []) {
      const keys = (Array.isArray(r.match) && r.match.length ? r.match : [r.client]).map(low).filter(Boolean);
      const hit = keys.find((k) => (k.includes("@") ? (k.startsWith("@") ? em.endsWith(k) : em === k || em.split(/[;,\s]+/).includes(k)) : name && (name === k || name.includes(k))));
      if (hit) return { ...r, hit };
    }
    return null;
  }
  /** Is this open case active support work for this consultant? Not when every linked open DevOps item is still with the developers. */
  function isSupportWork(dos, email, backStates) {
    const open = (dos || []).filter((d) => d && !d.closed);
    if (!(dos || []).length || open.length < (dos || []).length) return true;              // no DevOps, or one is closed: back with support
    const back = (backStates || ASSIGN_DEFAULTS.devopsBackStates).map(low);
    return open.some((d) => back.includes(low(d.state)) || (email && low(d.assignedEmail) === low(email)));
  }
  /** Difficulty from the administrator's rules: the first rule that matches wins. */
  function caseDifficulty(c, rules = [], def = "Medium") {
    for (const r of rules || []) {
      const v = low(c[r.field] || ""), want = low(r.value);
      if (!want) continue;
      const hit = r.op === "contains" ? v.includes(want) : r.op === "oneOf" ? autoList(r.value).includes(v) : v === want;
      if (hit && LEVELS.includes(r.level)) return { level: r.level, why: `${{ category: "Category", product: "Product", priority: "Priority", subject: "Subject", client: "Client", clientType: "Client type" }[r.field] || r.field} ${r.op === "contains" ? "contains" : "is"} ${r.value}` };
    }
    return { level: LEVELS.includes(def) ? def : "Medium", why: "Default" };
  }
  /** Pace per consultant from days-to-close of their cases (last 6 months): factor < 1 = faster than the team. */
  function measurePace(daysByPerson, minCases = 5) {
    const med = (a) => { const s = a.slice().sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
    const all = Object.values(daysByPerson || {}).flat().filter((x) => x >= 0);
    const team = med(all);
    const out = {};
    Object.entries(daysByPerson || {}).forEach(([k, arr]) => {
      const a = (arr || []).filter((x) => x >= 0);
      if (a.length < minCases || !team) { out[k] = { factor: 1, n: a.length, median: med(a), measured: false }; return; }
      const f = Math.min(1.8, Math.max(0.6, (Math.max(0.5, med(a)) / Math.max(0.5, team))));
      out[k] = { factor: Math.round(f * 100) / 100, n: a.length, median: med(a), measured: true };
    });
    return { team, people: out };
  }
  const paceFactor = (p, measured) => ({ fast: 0.75, normal: 1, slow: 1.35 }[low(p.pace)] || (measured && measured.measured ? measured.factor : 1));
  const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  function leaveOn(p, d) { return !!awayOn(p, d); }       // leave or project/other: no case work that day
  /**
   * When could this person start and finish a case of `effortH` hours, after their backlog of `backlogH` hours?
   * Day by day: their case hours per day, minus appointments, nothing at weekends or on leave.
   */
  /* A person's next 60 days: the hours they can work each day (weekends, leave, half days and appointments taken off).
     The same for every case, so it's worked out once per person and reused (it was rebuilt for every case × person). */
  const CAP_CACHE = new WeakMap();
  function workCalendar(p, s, appts, now) {
    const perDay = Math.max(1, Number(p.hoursPerDay) || Number(s.hoursPerDay) || 6);
    const n = new Date(now);
    const key = [dayKey(n), n.getHours(), Math.floor(n.getMinutes() / 5), perDay, Number(s.meetingMinutes) || 45, (appts || []).map((a) => dayKey(a)).join(","), JSON.stringify(p.away || null), JSON.stringify(p.halfDays || null), p.leaveFrom || "", p.leaveTo || "", listOf(p.workDays).join(",")].join("|");
    const hit = CAP_CACHE.get(p); if (hit && hit.key === key) return hit.cal;
    const apptsByDay = {}; (appts || []).forEach((a) => { const k = dayKey(a); apptsByDay[k] = (apptsByDay[k] || 0) + 1; });
    const wds = listOf(p.workDays).map(String);
    const days = []; let leaveSoon = null;
    for (let i = 0; i < 60; i++) {
      const d = new Date(n); d.setDate(n.getDate() + i); d.setHours(0, 0, 0, 0);
      const wd = wds.length ? wds.includes(String(d.getDay())) : d.getDay() !== 0 && d.getDay() !== 6;
      const half = halfDayOn(p, d), off = leaveOn(p, d);
      if (wd && (off || half === "day") && !leaveSoon && i > 0) leaveSoon = dayKey(d);
      if (!wd || off || half === "day") continue;
      let h = perDay - (apptsByDay[dayKey(d)] || 0) * (Number(s.meetingMinutes) || 45) / 60;
      // the working day is 08:00–17:00; a half day off takes away the morning (08–13) or the afternoon (13–17)
      const avail = (from, to) => Math.max(0, to - from) - (half === "am" ? Math.max(0, Math.min(to, MIDDAY) - Math.max(from, 8)) : 0) - (half === "pm" ? Math.max(0, Math.min(to, 17) - Math.max(from, MIDDAY)) : 0);
      const dayFrac = (from) => avail(Math.max(8, from), 17) / 9;
      if (i === 0) h = h * Math.max(0, Math.min(1, dayFrac(n.getHours() + n.getMinutes() / 60)));   // what's left of today
      else if (half) h = h * dayFrac(8);
      days.push({ k: dayKey(d), h: Math.max(0, h) });
    }
    const cal = { perDay, days, leaveSoon };
    CAP_CACHE.set(p, { key, cal });
    return cal;
  }
  function finishPlan(p, backlogH, effortH, s, appts = [], now = Date.now()) {
    const { perDay, days, leaveSoon } = workCalendar(p, s, appts, now);
    const need = Math.max(0, backlogH), total = need + Math.max(0.25, effortH);
    let start = null, finish = null, used = 0;
    for (const x of days) {
      if (start === null && used + x.h > need) start = x.k;
      used += x.h;
      if (used >= total) { finish = x.k; break; }
    }
    return { start: start || null, finish, perDay, leaveSoon, backlogDays: Math.round((backlogH / perDay) * 10) / 10 };
  }
  const workDaysBetweenKeys = (a, b) => workDaysBetween(new Date(a + "T09:00:00"), new Date(b + "T09:00:00"));
  /**
   * Rank the consultants for one case.
   * @param c   { key, client, product, category, priority, subject, created, clientType, strategic }
   * @param ctx { backlog:{email:hours}, open:{email:count}, history:{email:[{client,at}]}, pace:{email:{factor,measured,median}}, appts:{email:[iso]}, today:{email:n} }
   */
  function rankConsultants(c, people, ctx = {}, settings = {}, now = Date.now()) {
    const s = { ...ASSIGN_DEFAULTS, ...settings, weights: { ...ASSIGN_DEFAULTS.weights, ...((settings && settings.weights) || {}) }, effort: { ...ASSIGN_DEFAULTS.effort, ...((settings && settings.effort) || {}) }, targetDays: { ...ASSIGN_DEFAULTS.targetDays, ...((settings && settings.targetDays) || {}) } };
    const w = s.weights;
    const diff = caseDifficulty(c, s.difficultyRules, s.defaultDifficulty);
    const ageD = c.created ? Math.max(0, (now - new Date(c.created).getTime()) / DAY) : 0;
    const targetD = Math.max(1, Number(s.targetDays[diff.level]) || 5);
    const pool = (people || []).filter((p) => p && p.email && p.active !== false && p.assignable !== false && !/develop/i.test(p.team || ""));
    const maxBacklog = Math.max(Number(s.hoursPerDay) * 3 || 18, ...pool.map((p) => (ctx.backlog && ctx.backlog[low(p.email)]) || 0)) * 1.1;
    const out = pool.map((p) => {
      const k = low(p.email), r = { email: p.email, name: p.name || p.email, seniority: p.seniority || "Mid", score: 0, parts: {}, reasons: [], warnings: [], excluded: false, why: "" };
      const pf = paceFactor(p, ctx.pace && ctx.pace[k]);
      const effortH = (Number(s.effort[diff.level]) || 6) * pf;
      const plan = finishPlan(p, (ctx.backlog && ctx.backlog[k]) || 0, effortH, s, (ctx.appts && ctx.appts[k]) || [], now);
      Object.assign(r, { start: plan.start, finish: plan.finish, backlogDays: plan.backlogDays, leaveSoon: plan.leaveSoon, pace: pf, effortH: Math.round(effortH * 10) / 10 });
      const ex = (why) => { r.excluded = true; r.why = why; return r; };
      // override (unlocked with the administrator PIN): anyone can be given work, whatever their workload or leave
      const ovr = !!s.override;
      if (onLeave(p, now)) { if (ovr) r.warnings.push("On leave today (override)"); else return ex("On leave today"); }
      // preferred people: client rules and subject rules (their place in the list = their rank)
      const kpos0 = c.keyRule ? (c.keyRule.people || []).map(low).indexOf(k) : -1, spos0 = c.subjectRule ? (c.subjectRule.people || []).map(low).indexOf(k) : -1;
      if (c.subjectRule && c.subjectRule.mode !== "prefer" && spos0 < 0) return ex(`The subject has "${c.subjectRule.hit}": only for ${(c.subjectRule.names || c.subjectRule.people).join(", ")}`);
      const cpos0 = c.categoryRule ? (c.categoryRule.people || []).map(low).indexOf(k) : -1;
      if (c.categoryRule && c.categoryRule.mode !== "prefer" && cpos0 < 0) return ex(`Category ${c.categoryRule.hit}: only for ${(c.categoryRule.names || c.categoryRule.people).join(", ")}`);
      const overOk = !!(c.prioClient && s.priorityOverLimit && (kpos0 >= 0 || !(c.keyRule && (c.keyRule.people || []).length)));
      // limits: never more than they can handle (priority clients may go over for their own consultants)
      const active = (ctx.active && ctx.active[k]) || 0, maxA = Number(p.maxActive) || Number(s.maxActive) || 0;
      r.active = active; r.maxActive = maxA;
      if (maxA && active >= maxA) { if (ovr) r.warnings.push(`At their limit: ${active} of ${maxA} active support cases (override)`); else if (overOk) r.warnings.push(`Over their limit (${active} of ${maxA} active support cases): priority client`); else return ex(`At their limit: ${active} of ${maxA} active support cases`); }
      if (s.maxPerDay && ((ctx.today && ctx.today[k]) || 0) >= Number(s.maxPerDay)) { if (ovr) r.warnings.push(`Already got ${s.maxPerDay} new cases today (override)`); else if (overOk) r.warnings.push("Over the daily limit: priority client"); else return ex(`Already got ${s.maxPerDay} new case${Number(s.maxPerDay) === 1 ? "" : "s"} today`); }
      if (Number(s.maxBacklogDays) > 0 && plan.backlogDays > Number(s.maxBacklogDays)) { if (ovr) r.warnings.push(`${plan.backlogDays} days of work waiting (override)`); else if (overOk) r.warnings.push(`${plan.backlogDays} days of work waiting: priority client`); else return ex(`Already has ${plan.backlogDays} days of work waiting (limit ${s.maxBacklogDays})`); }
      const knowsProduct = c.product ? hasMatch(p.products, c.product) : null;
      if (s.requireProduct && c.product && !knowsProduct) return ex(`Doesn't know ${c.product}`);
      if (s.hardSeniorOnly && diff.level === "Hard" && low(r.seniority) === "junior") return ex("Hard case: juniors don't get these");
      if (s.strategicTrustedOnly && c.strategic && !p.strategic) return ex("Strategic client: not on the trusted list");
      if (!plan.finish) return ex("No free time in the next 60 days");
      const daysToFinish = workDaysBetweenKeys(dayKey(now), plan.finish);
      r.daysToFinish = daysToFinish;
      // ---- factors, each 0..1 ----
      const part = {};
      const canMeetTarget = daysToFinish <= targetD;
      const hist = ((ctx.history && ctx.history[k]) || []).filter((h) => c.client && low(h.client) === low(c.client));
      if (hist.length) {
        const last = Math.max(...hist.map((h) => new Date(h.at).getTime() || 0));
        const since = Math.max(0, (now - last) / DAY);
        const rec = Math.max(0, 1 - since / Math.max(1, s.continuityDays));
        part.continuity = rec > 0 ? Math.min(1, rec * 0.8 + Math.min(hist.length, 5) * 0.04) * (canMeetTarget ? 1 : 0.35) : 0;
        if (rec > 0) r.reasons.push(`Helped ${c.client} ${since < 1 ? "today" : Math.round(since) + " day" + (Math.round(since) === 1 ? "" : "s") + " ago"}${hist.length > 1 ? ` (${hist.length} cases)` : ""}${canMeetTarget ? "" : ", but can't finish within the target"}`);
      } else part.continuity = 0;
      part.product = c.product ? (knowsProduct ? 1 : 0) : 0.5;
      if (c.product && knowsProduct) r.reasons.push(`Knows ${c.product}`); else if (c.product) r.warnings.push(`Not on the ${c.product} list`);
      const knowsCat = c.category ? hasMatch(p.categories, c.category) : null;
      part.category = c.category ? (knowsCat ? 1 : 0) : 0.5;
      if (knowsCat) r.reasons.push(`Knows ${c.category}`);
      const sen = low(r.seniority);
      const fit = { Hard: { senior: 1, mid: 0.5, junior: 0 }, Medium: { senior: 0.6, mid: 1, junior: 0.6 }, Easy: { senior: s.easyToJuniors ? 0.2 : 0.8, mid: 0.7, junior: 1 } }[diff.level];
      part.seniority = fit[sen] !== undefined ? fit[sen] : 0.6;
      if (part.seniority >= 1) r.reasons.push(`${r.seniority} for ${diff.level === "Easy" ? "an" : "a"} ${diff.level.toLowerCase()} case`);
      if (c.strategic) { part.strategic = p.strategic ? 1 : 0; if (p.strategic) r.reasons.push("Trusted with strategic clients"); }
      else part.strategic = 0.5;
      part.workload = Math.max(0, 1 - ((ctx.backlog && ctx.backlog[k]) || 0) / maxBacklog);
      part.finish = canMeetTarget ? 1 - (daysToFinish / targetD) * 0.3 : Math.max(0, 1 - (daysToFinish - targetD) / targetD);
      part.pace = Math.max(0, Math.min(1, 1.5 - pf));
      const fs = ctx.fair && ctx.fair[k], todayN = (ctx.today && ctx.today[k]) || 0;
      const shareScore = fs ? Math.max(0, Math.min(1, 1.5 - fs.ratio)) : 0.5;
      part.fairness = shareScore * 0.7 + Math.max(0, 1 - todayN / 4) * 0.3;
      r.fairRatio = fs ? fs.ratio : null;
      if (fs && fs.expected > 0 && fs.ratio < 0.8) r.reasons.push("Has had less new work than their share lately");
      if (fs && fs.expected > 0 && fs.ratio > 1.3) r.warnings.push(`Already had ${Math.round(fs.ratio * 100)}% of their share of new work`);
      // older cases: finishing soon counts more
      const urgency = 1 + Math.min(ageD, 10) / 10;
      let total = 0, max2 = 0;
      Object.entries(part).forEach(([f, v]) => { const wt = (Number(w[f]) || 0) * (f === "finish" || f === "pace" ? urgency : 1); total += v * wt; max2 += wt; });
      r.parts = part;
      r.score = max2 ? Math.round((total / max2) * 100) : 0;
      r.reasons.push(plan.start === dayKey(now) ? `Can start today, done by ${dShortK(plan.finish)}` : `Can start ${dShortK(plan.start)}, done by ${dShortK(plan.finish)}`);
      if (plan.backlogDays > 0.1) r.reasons.push(`${plan.backlogDays} day${plan.backlogDays === 1 ? "" : "s"} of work already`);
      if (pf < 0.95) r.reasons.push("Works faster than the team"); else if (pf > 1.1) r.warnings.push("Works slower than the team");
      const kr = c.keyRule, kpos = kpos0;
      const nth = (n) => (n === 0 ? "first choice" : n === 1 ? "backup" : `choice ${n + 1}`);
      if (kr && kpos >= 0) { r.keyPos = kpos; r.reasons.unshift(`${c.prioClient ? "Priority client" : "Client rule"}: ${nth(kpos)} for ${c.client || kr.hit}`); }
      if (c.subjectRule && spos0 >= 0) { r.subjPos = spos0; r.reasons.unshift(`Subject has "${c.subjectRule.hit}": ${nth(spos0)}`); }
      if (c.categoryRule && cpos0 >= 0) { r.catPos = cpos0; r.reasons.unshift(`Category ${c.categoryRule.hit}: ${nth(cpos0)}`); }
      const made = (c.devopsCreated || []).filter((d) => d.email && low(d.email) === k);
      if (made.length) { r.creator = true; r.reasons.unshift(`Created DevOps ${made.map((d) => d.id).join(", ")} for this case`); }
      if (plan.leaveSoon && plan.leaveSoon <= plan.finish) r.warnings.push(`On leave from ${dShortK(plan.leaveSoon)}`);
      if (!canMeetTarget) r.warnings.push(`Would take ${daysToFinish} working days (target ${targetD})`);
      return r;
    });
    // too slow: only if nobody better is available
    const ok = out.filter((x) => !x.excluded);
    const inTime = ok.filter((x) => x.daysToFinish <= targetD * 2);
    out.forEach((x) => {
      if (x.excluded) return;
      const fx = ctx.fair && ctx.fair[low(x.email)], wellOver = fx && fx.ratio > 1.5 && fx.received - fx.expected >= 2 * (Number(s.effort.Medium) || 6);
      if (s.fairCap && wellOver && ok.some((y) => y !== x && !(y.fairRatio > 1.5) && y.daysToFinish <= targetD && (y.parts.product || 0) >= (x.parts.product || 0) && (y.parts.seniority || 0) >= Math.min(0.6, x.parts.seniority || 0))) { x.excluded = true; x.why = `Has had ${Math.round(x.fairRatio * 100)}% of their fair share of new work`; }
      if (inTime.length && x.daysToFinish > targetD * 2) { x.excluded = true; x.why = `Would sit on their name too long (${x.daysToFinish} working days)`; }
    });
    out.forEach((x) => { if (x.excluded && (c.devopsCreated || []).some((d) => d.email && low(d.email) === low(x.email))) x.why = `Created the DevOps item, but: ${x.why || "not available"}`; });
    // key clients: their consultants first; with "always", nobody else unless none of them can take it
    if (c.keyRule && (c.keyRule.people || []).length) {
      const keyOk = out.filter((x) => !x.excluded && x.keyPos !== undefined);
      out.forEach((x) => { if (x.excluded && x.keyPos !== undefined) x.why = `Key client consultant, but: ${x.why || "not available"}`; });
      if (c.keyRule.mode !== "prefer" && keyOk.length) out.forEach((x) => { if (!x.excluded && x.keyPos === undefined) { x.excluded = true; x.why = `Key client: ${c.client} goes to its own consultants`; } });
      if (!keyOk.length) out.forEach((x) => { if (!x.excluded) x.warnings.push(`${c.client}'s own consultants aren't available`); });
    }
    const cre = (x) => (s.preferDevopsCreator && x.creator && !x.excluded ? 1 : 0);
    const key = (x) => (x.keyPos === undefined || x.excluded ? 99 : x.keyPos);
    const subj = (x) => (x.subjPos === undefined || x.excluded ? 99 : x.subjPos);
    const cat = (x) => (x.catPos === undefined || x.excluded ? 99 : x.catPos);
    const ranked = out.sort((a, b) => (a.excluded - b.excluded) || (key(a) - key(b)) || (cat(a) - cat(b)) || (subj(a) - subj(b)) || (cre(b) - cre(a)) || (b.score - a.score) || ((a.daysToFinish || 99) - (b.daysToFinish || 99)) || String(a.name).localeCompare(String(b.name)));
    const waitWhy = ranked.some((x) => !x.excluded) ? "" : !ranked.length ? "Nobody can be given cases (Team › Assign cases › Set up › Who gets cases)."
      : ranked.every((x) => /limit|work waiting|new cases? today/i.test(x.why || "") || /On leave/.test(x.why || "")) ? "Everyone who could take it is at their limit or on leave. It's assigned as soon as someone has room."
      : c.categoryRule && c.categoryRule.mode !== "prefer" ? `Waits for ${(c.categoryRule.names || c.categoryRule.people).join(", ")} (category ${c.categoryRule.hit}).`
      : c.subjectRule && c.subjectRule.mode !== "prefer" ? `Waits for ${(c.subjectRule.names || c.subjectRule.people).join(", ")} (subject has "${c.subjectRule.hit}").` : "Nobody suitable is available right now.";
    return { difficulty: diff, targetDays: targetD, ageDays: Math.floor(ageD), ranked, waitWhy };
  }
  const dShortK = (k) => (k ? dShort(new Date(k + "T09:00:00")) : "?");
  /** Assign several cases at once, oldest first; each assignment adds to that person's backlog before the next. */
  /** Which clients go first: Strategic 0, Dealer 1, everyone else 2. */
  /** Which client types go first: Project 0, Strategic 1, Dealer 2, Corporate 3, everyone else (Standard) 4. */
  function typeRank(t) { t = String(t || ""); return /project/i.test(t) ? 0 : /strategic/i.test(t) ? 1 : /dealer/i.test(t) ? 2 : /corporate/i.test(t) ? 3 : 4; }
  function queueRank(c) { if (!c) return 4; const r = typeRank(c.clientType); return c.strategic && r > 1 ? 1 : r; }
  function assignBatch(cases, people, ctx, settings, now = Date.now()) {
    const c2 = { ...ctx, received: ctx && ctx.received ? { ...ctx.received } : null, backlog: { ...((ctx && ctx.backlog) || {}) }, open: { ...((ctx && ctx.open) || {}) }, today: { ...((ctx && ctx.today) || {}) } };
    // ★ jump-the-queue clients first; then Project, Strategic, Dealer, Corporate, everyone else; oldest first within each
    return (cases || []).slice().sort((a, b) => (!!b.prioClient - !!a.prioClient) || (queueRank(a) - queueRank(b)) || (new Date(a.created || now) - new Date(b.created || now))).map((c) => {
      const res = rankConsultants(c, people, c2, settings, now);
      const pick = res.ranked.find((x) => !x.excluded) || null;
      if (pick) {
        const k = low(pick.email); c2.backlog[k] = (c2.backlog[k] || 0) + pick.effortH; c2.open[k] = (c2.open[k] || 0) + 1; c2.active = { ...(c2.active || {}), [k]: ((c2.active || {})[k] || 0) + 1 }; c2.today[k] = (c2.today[k] || 0) + 1;
        if (c2.received) { c2.received = { ...c2.received, [k]: (c2.received[k] || 0) + pick.effortH / (pick.pace || 1) }; c2.fair = fairShare(people, c2.received, settings, now).people; }
      }
      return { c, pick, ...res };
    });
  }

  /** Working hours someone had available between two dates (weekdays, not on leave). */
  function availableHours(p, s, from, to) {
    const perDay = Math.max(1, Number(p.hoursPerDay) || Number(s.hoursPerDay) || 6);
    const d = new Date(from); d.setHours(0, 0, 0, 0);
    let h = 0;
    for (let i = 0; i < 400 && d <= to; i++, d.setDate(d.getDate() + 1)) if (d.getDay() !== 0 && d.getDay() !== 6 && !leaveOn(p, d)) h += perDay;
    return h;
  }
  /**
   * Fair share of new work: each person's share of the hours handed out over the last `days`,
   * against their share of the hours the team had available. ratio 1 = exactly their share.
   */
  function fairShare(people, received, settings = {}, now = Date.now()) {
    const s = { ...ASSIGN_DEFAULTS, ...settings };
    const days = Math.max(3, Number(s.fairDays) || 14), from = new Date(now - days * DAY), to = new Date(now);
    const pool = (people || []).filter((p) => p && p.email && p.active !== false && p.assignable !== false && !/develop/i.test(p.team || ""));
    const avail = {}; let totA = 0, totR = 0;
    pool.forEach((p) => { const k = low(p.email); avail[k] = availableHours(p, s, from, to); totA += avail[k]; totR += Number(received[k]) || 0; });
    const out = {};
    pool.forEach((p) => {
      const k = low(p.email), r = Number(received[k]) || 0;
      const expected = totA && totR ? (avail[k] / totA) * totR : 0;
      out[k] = { received: Math.round(r * 10) / 10, expected: Math.round(expected * 10) / 10, available: avail[k], ratio: expected > 0 ? Math.round((r / expected) * 100) / 100 : (r > 0 ? 2 : 1) };
    });
    return { days, people: out, total: Math.round(totR * 10) / 10 };
  }
  /** Hours of work left on one open item, for the backlog. Older cases usually have less left. */
  function hoursLeft(item, settings = {}, pace = 1) {
    const s = { ...ASSIGN_DEFAULTS, ...settings, effort: { ...ASSIGN_DEFAULTS.effort, ...((settings && settings.effort) || {}) }, targetDays: { ...ASSIGN_DEFAULTS.targetDays, ...((settings && settings.targetDays) || {}) } };
    if (item.kind === "devops") return item.remaining > 0 ? Math.min(40, item.remaining) : 2;
    if (item.readyToClose) return 0.5;
    const lvl = caseDifficulty(item, s.difficultyRules, s.defaultDifficulty).level;
    const full = (Number(s.effort[lvl]) || 6) * pace;
    const t = Math.max(1, Number(s.targetDays[lvl]) || 5);
    const left = full * Math.max(0.3, 1 - (Number(item.ageDays) || 0) / (t * 2));
    return Math.round((item.waitingDevops ? left * 0.25 : left) * 10) / 10;
  }
  return { typeRank, queueRank, awayRanges, awayOn, nextAway, KPI_CATALOG, DEFAULT_KPIS, AHT_TARGETS, workMinutesBetween, workDaysStart, kpisFromTargets, computeKpisCfg, KPI_FIELDS, KPI_WHICH, KPI_CALC, isCustomKpi, kpiNeedsDays, describeKpi, kpiDef, customKpiValue, weekRange, leaveDaysInWeek, weekStatus, dayStats, awayCounts, saHolidays, saHoliday, remBoard, hoursLeft, availableHours, fairShare, ASSIGN_DEFAULTS, ASSIGN_PRESETS, ASSIGN_FACTORS, caseDifficulty, measurePace, finishPlan, rankConsultants, assignBatch, halfDayOn, robot, crmWaitingOn, devopsWaitingOn, wordHit, subjectRuleFor, categoryRuleFor, clientRuleFor, isSupportWork, AUTO_FIELDS, AUTO_OPS, NO_VALUE_OPS, AUTO_EVENTS, AUTO_VARS, ACTION_TYPES, matchConditions, testCondition, diffEvents, eventMatches, repeatAllows, fillTemplate, describeAutomation, validateAutomation, daysWords, everySlotDue, everySlots, inWorkHours,
    plannedText, parseDuration, fmtMinutes, TEAMS_DEFAULTS, workDaysBetween, addWorkDays, teamsSlotDue, teamsNextSlot, pickReminders, teamsMessage, SCHED_TYPES, remindAt, dueReminders, schedGroups, onLeave, samePerson, listOf, scoreCandidates, linkCheck, devopsInText, computeKpis, summarise, DEFAULT_WEIGHTS, DEFAULT_TARGETS, KPI_DEFS };
})();
if (typeof module !== "undefined") module.exports = ENGINE;

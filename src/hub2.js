/* =====================================================================
   AHT Support Hub – portal layer: sign-in and access, navigation, My day,
   links, insights, KPIs, auto-allocation, automation, people & access.
   Uses ENGINE (src/engine.js) for the logic that is tested on its own.
   ===================================================================== */
const HUB = {
  cfg: null, mode: "local", src: null, role: "admin", err: "", cfgAt: 0,
  links: null, autoTodos: [], suggestions: [], draft: null,
};
/* Screens only the administrator sees. Consultants get My day, Schedule and All cases. */
/* users (non-administrators) see only My day and Schedule, with their own work */
const STAFF_VIEWS = new Set(["day", "mine", "sched"]);
const staffBlocked = (v) => !STAFF_VIEWS.has(v);
const ADMIN_VIEWS = new Set(["team", "assign", "away", "perf", "follow", "auto", "access", "admin", "crm", "links", "prio"]);
const VIEW_SECTIONS = { sched: "vSched", dperf: "vDperf", unas: "vUnas", day: "vDay", mine: "vMine", team: "vTeam", assign: "vAssign", away: "vAway", perf: "vPerf", follow: "vFollow", crmall: "vCrmAll", crm: "vCrm", links: "vLinks", prio: "vPrio", auto: "vAuto", access: "vAccess", admin: "vAdmin" };
const VIEW_GROUP = { sched: "sched", dperf: "dperf", unas: "unas", day: "day", mine: "day", team: "team", assign: "team", away: "team", perf: "team", follow: "team", crmall: "cases", crm: "cases", links: "cases", prio: "prio", auto: "auto", access: "admin", admin: "admin" };
const GROUP_TITLE = { sched: "Schedule", dperf: "Staff performance", unas: "Not assigned", day: "My day", team: "Team", cases: "CRM Cases", prio: "Enhancements", auto: "Automation", admin: "Settings" };

/* ---------- settings (kept in this browser) ---------- */
function hubRules() {
  return [
    { id: "teamsRemind", name: "Remind staff in Teams", mode: "off", modes: ["off", "auto"],
      when: "On the days and at the time you choose below, while your Hub is open.",
      why: "Each person gets one Teams message from you listing exactly what needs their attention. Nobody has to press Send, and Team › Teams reminders shows who acted.",
      params: { clientId: "", tenantId: "", senderHub: "", senderEmail: "", senderName: "", ...JSON.parse(JSON.stringify(ENGINE.TEAMS_DEFAULTS)) } },
  ];
}
function defaultCfg() {
  const me = S.me || {};
  const fromStaff = (S.staff || []).map((p) => ({ email: lc(p.email), name: p.name, role: lc(p.email) === lc(me.email) ? "admin" : "staff", active: true, max: Number(p.max) || 10, products: [], clientTypes: [], strategic: false, leaveFrom: "", leaveTo: "" }));
  if (me.email && !fromStaff.some((p) => p.email === lc(me.email))) fromStaff.unshift({ email: lc(me.email), name: me.name || me.email, role: "admin", active: true, max: 10, products: [], clientTypes: [], strategic: true, leaveFrom: "", leaveTo: "" });
  return { version: 1, updatedAt: "", updatedBy: "", people: fromStaff, targets: { ...ENGINE.DEFAULT_TARGETS }, clientTypes: {}, rules: hubRules(), netsuite: { connectorUrl: S.nsUrl || "" }, allocations: [] };
}
function demoAutomations() {
  const t = (key) => (typeof AUTO_TEMPLATES !== "undefined" ? AUTO_TEMPLATES.find((x) => x.key === key) : null);
  return ["busy", "close", "ready"].map((k, i) => { const x = t(k); return x ? { ...JSON.parse(JSON.stringify(x.a)), id: "demo" + i, name: x.name, on: k !== "ready", activeFrom: "", trigger: k === "busy" ? { type: "schedule", days: [0, 1, 2, 3, 4, 5, 6], time: "00:00" } : x.a.trigger,
    conditions: k === "busy" ? x.a.conditions.filter((c) => c.field !== "case.daysIdle") : x.a.conditions } : null; }).filter(Boolean);
}
function demoCfg() {
  const P = (name, email, max, products, clientTypes, strategic, role = "staff", leave) => ({ name, email, role, active: true, max, products, clientTypes, strategic, leaveFrom: leave ? leave[0] : "", leaveTo: leave ? leave[1] : "" });
  return { ...defaultCfg(), automation: { on: true, runnerHub: "you@example.com", runnerName: "You" }, automations: demoAutomations(), people: [
    P("You", "you@example.com", 10, ["Finance Cloud", "Reporting Suite"], ["Corporate"], true, "admin"),
    P("Lerato M.", "lerato@example.com", 8, ["Finance Cloud"], ["Corporate"], true),
    P("Johan V.", "johan@example.com", 8, ["Reporting Suite", "Integrations Hub"], ["Corporate", "Standard"], false),
    P("Ayesha K.", "ayesha@example.com", 5, ["Inventory", "Procure"], ["Standard"], false),
    P("Petunia T.", "petunia@example.com", 10, ["Payroll"], ["Dealer", "Standard"], false),
    P("Sipho N.", "sipho@example.com", 10, ["Procure", "Payroll"], ["Corporate"], false),
  ].map((p) => ({ ...p, ...({ "you@example.com": { seniority: "Senior", categories: ["Reports", "Month-end"] }, "lerato@example.com": { seniority: "Senior", pace: "fast", categories: ["Month-end", "Tax"] },
    "johan@example.com": { seniority: "Mid", categories: ["Reports", "Integrations"] }, "ayesha@example.com": { seniority: "Junior", categories: ["Stock", "Orders"] },
    "petunia@example.com": { seniority: "Mid", pace: "slow", categories: ["Payslips"] }, "sipho@example.com": { seniority: "Junior", categories: ["Payslips", "Orders"] } }[p.email] || {}) })),
  assign: { ...ENGINE.ASSIGN_DEFAULTS, graceMinutes: 15, difficultyRules: [{ field: "subject", op: "contains", value: "password", level: "Easy" }, { field: "subject", op: "contains", value: "migration", level: "Hard" }, { field: "priority", op: "is", value: "High", level: "Hard" }] },
  clientTypes: { "Clover": "Strategic", "Toyota SA": "Strategic", "Hopelands": "Dealer", "Lindiwe Textiles": "Standard", "Sunbird Travel cc": "Standard" },
  queueTypes: [{ assigned: "Corporate Support", type: "Strategic" }, { assigned: "Dealer Support", type: "Dealer" }],
  profileTypes: [{ profile: "AHT Corporate Support", type: "Strategic" }, { profile: "AHT Dealer Support", type: "Dealer" }] };
}
const AHT_STRATEGIC_CLIENTS = [
  "135192 Hopelands Cancer Centr", "M_113397 TOYOTA SA MANUFAC", "19693 SANDTON ONCOLOGY", "M_113409 IMPALA PLATINUM", "M_115051 IMPALA PLATINUM",
  "M_113761 UNIVERSITY OF PTA", "M_116435 NORTH WEST UNIVER", "M_113347 University of Pretoria", "153448 Stellenbosch University", "M_113762 VWSA OF SA PTY LTD",
  "134706 Drs du Toit Mcadam", "2581 Cancer Care HealthOne", "M_112090 Drs du Toit Mcadam", "M_112092 MOSSELBAY CANCER",
];
/** The email addresses each standard strategic client writes from (set by Michael, 11 Dec 2026). */
const AHT_STRATEGIC_EMAILS = {
  "135192 Hopelands Cancer Centr": ["@hopelands.co.za"], "M_113397 TOYOTA SA MANUFAC": ["@toyota.co.za"], "19693 SANDTON ONCOLOGY": ["@sandtononcology.co.za"],
  "M_113409 IMPALA PLATINUM": ["@implats.co.za"], "M_115051 IMPALA PLATINUM": ["@implats.co.za"], "M_113761 UNIVERSITY OF PTA": ["@up.ac.za"],
  "M_116435 NORTH WEST UNIVER": ["@nwu.ac.za"], "M_113347 University of Pretoria": ["@up.ac.za"], "153448 Stellenbosch University": ["@sun.ac.za"],
  "M_113762 VWSA OF SA PTY LTD": ["@vwsa.co.za"], "134706 Drs du Toit Mcadam": ["@cancercare.co.za"], "2581 Cancer Care HealthOne": ["@cancercare.co.za"],
  "M_112090 Drs du Toit Mcadam": ["@cancercare.co.za"], "M_112092 MOSSELBAY CANCER": ["@cancercare.co.za"], "N1581259 Isuzu Motors South Af": ["@isuzu.co.za"],
};
/** Later additions, each batch added once to every Hub (batch 2: 11 Dec 2026). */
const AHT_STRATEGIC_LATER = { 2: ["N1581259 Isuzu Motors South Af"] };
/** Batch 3 (11 Dec 2026): Dealer clients and SABN (Strategic), with their email addresses. A line with no client name
    is matched on its email address only (kept as "@email:…"). */
const EMAIL_ONLY = "@email:";
const AHT_CLIENTS_BATCH3 = [
  ["148891 BIT MEDICAL ACCOUNT", "Dealer", ["@bitcc.co.za"]], ["158048 Chrismart Support Case", "Dealer", ["@intekom.co.za"]],
  ["16921 BIT ACCOUNTS BUREAU", "Dealer", ["@bitcc.co.za"]], ["158067 Computer Solutions Supp", "Dealer", ["compsol@telkomsa.net"]],
  ["M_114356 DATASOLVE", "Dealer", ["@kznmail.co.za"]], ["1580473 Elsolve Billing Services", "Dealer", ["@elsolve.co.za"]],
  ["EC2071 ELSOLVE", "Dealer", ["@elsolve.co.za"]], ["14736 FLEXITRON DFS", "Dealer", ["@fxsos.co.za"]],
  ["158064 Flexitron Support Cases", "Dealer", ["@fxsos.co.za"]], ["FLE003 Flexitron SOS", "Dealer", ["@fxsos.co.za"]],
  ["", "Dealer", ["@runtech.co.za"]], ["", "Dealer", ["sarah@contactcomputers.co.za"]],
  ["158055 Ian Richards Support", "Dealer", ["@cdtmedical.co.za"]], ["", "Dealer", ["@questit.co.za"]],
  ["10874 JH COMPUTERS", "Dealer", ["@jhplacements.co.za"]], ["158061 JH Computers Support", "Dealer", ["@jhplacements.co.za"]],
  ["158054 Joan Body Support Case", "Dealer", ["joan.boddy@absamail.co.za"]], ["158068 Medvic Support cases", "Dealer", ["@newcastlemail.co.za"]],
  ["M_113578 PERFECT SOLUTIONS", "Dealer", ["perfect@iafrica.com"]], ["158044 Maysolve Support cases", "Dealer", ["solvemed@medi.co.za", "simon@maysolve.co.za"]],
  ["", "Dealer", ["zirk@3gi.co.za"]], ["", "Dealer", ["@parys.co.za"]], ["", "Dealer", ["@pracworx.co.za"]],
  ["N189288 South African Bank", "Strategic", ["@sabn.co.za"]],
];
function normaliseCfg(c) {
  const d = defaultCfg();
  const out = { ...d, ...(c || {}) };
  out.targets = { ...ENGINE.DEFAULT_TARGETS, ...((c && c.targets) || {}) };
  // AHT's strategic clients (set by Michael, 11 Dec 2026): added once to every Hub; anything removed afterwards stays removed.
  // Matched on "name contains", so the customer number with the start of the name is enough.
  if (!S.demo) {
    const add = (names) => { out.clientTypes = { ...(out.clientTypes || {}) }; names.forEach((n) => { if (!Object.keys(out.clientTypes).some((k) => lc(k).includes(lc(n)) || lc(n).includes(lc(k)))) out.clientTypes[n] = "Strategic"; }); };   // already there (perhaps with the full name): left as it is
    if (!out.ctSeed1) { add(AHT_STRATEGIC_CLIENTS); out.ctSeed1 = true; }
    // 14 Dec 2026: consultants get a Teams message when a case is assigned to them (switched on once; can be switched off)
    // (the Teams-on-assign switch is set further down, once the assign settings are read)
    // standard "Cases assigned to": Corporate Support counts as Strategic (red), Dealer Support as Dealer (blue)
    // 15 Dec 2026 (Michael): the case's Profile in NetSuite counts too: AHT Corporate Support = Strategic (red), AHT Dealer Support = Dealer (blue)
    if (!out.ptSeed1) { const ps = Array.isArray(out.profileTypes) ? out.profileTypes.slice() : []; [["AHT Corporate Support", "Strategic"], ["AHT Dealer Support", "Dealer"]].forEach(([a, t]) => { if (!ps.some((q) => lc(q.profile) === lc(a))) ps.push({ profile: a, type: t }); }); out.profileTypes = ps; out.ptSeed1 = true; }
    if (!out.qtSeed1) { const qs = Array.isArray(out.queueTypes) ? out.queueTypes.slice() : []; [["Corporate Support", "Strategic"], ["Dealer Support", "Dealer"]].forEach(([a, t]) => { if (!qs.some((q) => lc(q.assigned) === lc(a))) qs.push({ assigned: a, type: t }); }); out.queueTypes = qs; out.qtSeed1 = true; }
    const done = Number(out.ctSeed) || 1;
    Object.keys(AHT_STRATEGIC_LATER).map(Number).filter((b) => b > done).sort((a, b) => a - b).forEach((b) => { add(AHT_STRATEGIC_LATER[b]); out.ctSeed = b; });
    if (done < 3 && (Number(out.ctSeed) || 1) < 3) {
      out.clientTypes = { ...(out.clientTypes || {}) }; out.clientTypeEmails = { ...(out.clientTypeEmails || {}) };
      const haveMail = (m) => Object.values(out.clientTypeEmails).some((xs) => (xs || []).some((x) => lc(x) === lc(m)));
      AHT_CLIENTS_BATCH3.forEach(([n, type, em]) => {
        if (n) {
          const k = Object.keys(out.clientTypes).find((x) => !x.startsWith(EMAIL_ONLY) && (lc(x).includes(lc(n)) || lc(n).includes(lc(x))));
          if (k) { const cur = out.clientTypeEmails[k] || []; out.clientTypeEmails[k] = [...new Set([...cur, ...em.filter((m) => !cur.some((c) => lc(c) === lc(m)))])]; return; }   // already there: keep its type, add the addresses
          out.clientTypes[n] = type; out.clientTypeEmails[n] = em.slice(); return;
        }
        const left = em.filter((m) => !haveMail(m)); if (!left.length) return;
        const k = EMAIL_ONLY + left.join(","); out.clientTypes[k] = type; out.clientTypeEmails[k] = left;
      });
      out.ctSeed = 3;
    }
    // their email addresses, once: given to the matching client line (the standard name, or the full name it was typed as) when it has none yet
    if (!out.ctEmailSeed1) {
      out.clientTypeEmails = { ...(out.clientTypeEmails || {}) };
      Object.entries(AHT_STRATEGIC_EMAILS).forEach(([n, em]) => {
        const k = Object.keys(out.clientTypes || {}).find((x) => lc(x) === lc(n)) || Object.keys(out.clientTypes || {}).find((x) => lc(x).includes(lc(n)) || lc(n).includes(lc(x)));
        if (k && !(out.clientTypeEmails[k] || []).length) out.clientTypeEmails[k] = em.slice();
      });
      out.ctEmailSeed1 = true;
    }
    // 14 Dec 2026 (Michael), by email domain: @eezieitsolutions.co.za is a Dealer client (blue), @healthrad.co.za a Strategic client (red).
    // Added once; anything removed in Client types stays removed.
    if (!out.ctEmailSeed2) {
      out.clientTypes = { ...(out.clientTypes || {}) }; out.clientTypeEmails = { ...(out.clientTypeEmails || {}) };
      [["@eezieitsolutions.co.za", "Dealer"], ["@healthrad.co.za", "Strategic"]].forEach(([em, type]) => {
        const part = em.slice(1).split(".")[0];
        if (Object.values(out.clientTypeEmails).some((l) => (l || []).some((x) => lc(x).includes(part)))) return;
        const k = EMAIL_ONLY + em; out.clientTypes[k] = type; out.clientTypeEmails[k] = [em];
      });
      out.ctEmailSeed2 = true;
    }
  }
  const saved = new Map(((c && c.rules) || []).map((r) => [r.id, r]));
  out.rules = hubRules().map((r) => (saved.has(r.id) ? { ...r, mode: r.modes.includes(saved.get(r.id).mode) ? saved.get(r.id).mode : r.mode, params: { ...r.params, ...(saved.get(r.id).params || {}) } } : r));
  out.people = ((c && c.people) || d.people).map((p) => ({ role: "staff", active: true, max: 10, products: [], clientTypes: [], strategic: false, leaveFrom: "", leaveTo: "", ...p, email: lc(p.email) }));
  // the main administrator (Michael du Plessis) is always an administrator; anyone else is an administrator or a user, as set in People & access
  const own = (c && c.owner && out.people.find((p) => p.email === lc(c.owner))) || out.people.find((p) => /michael\s*du\s*plessis/i.test(p.name || "") && p.role === "admin")
    || out.people.find((p) => /michael\s*du\s*plessis/i.test(p.name || "")) || out.people.find((p) => p.role === "admin") || out.people[0];
  out.owner = own ? own.email : "";
  // the Development team (added 11 Dec 2026), once per Hub: My day for their own CRM and DevOps work, no support cases
  if (!S.demo && !(c && c.devSeed1)) {
    [["Pratik Bhagwan", "pratik.bhagwan@altron.com", "Manager: Deployment - Platform"], ["Clement Kiewiets", "clement.kiewiets@altron.com", "Specialist: Platforms"], ["Sizathu Ntuli", "sizathu.ntuli@altron.com", "Learner: Deployment - Platform"]].forEach(([name, email, title]) => {
      const had = out.people.find((p) => lc(p.email) === email);
      if (had) { if (!had.team) { had.team = "Development"; had.assignable = false; } return; }
      out.people.push({ role: "staff", active: true, max: 10, products: [], clientTypes: [], strategic: false, leaveFrom: "", leaveTo: "", name, email, title, team: "Development", assignable: false });
    });
    out.devSeed1 = true;
  }
  // 15 Dec 2026 (Michael): Sheldon Browne (Customer Support, Corporate Support) in every Hub, as an administrator. Once:
  // changes made afterwards in People & access stay.
  if (!S.demo && !(c && c.sheldonSeed1)) {
    const email = "sheldon.browne@altron.com", had = out.people.find((p) => lc(p.email) === email);
    if (had) { had.role = "admin"; had.active = true; }
    else out.people.push({ role: "admin", active: true, max: 10, products: [], clientTypes: [], strategic: false, leaveFrom: "", leaveTo: "", name: "Sheldon Browne", email, title: "Consultant: Customer Support", team: "Corporate Support", assignable: true });
    out.sheldonSeed1 = true;
  }
  // 14 Dec 2026 (Michael): the Call Centre doesn't use the Hub for now. Switched off once (can't sign in, no cases, not in the
  // lists or counts); they stay in People & access, so ticking "Can sign in" brings them back.
  if (!S.demo && !(c && c.callCentreOff1)) {
    CALL_CENTRE_OFF.forEach((email) => { const had = out.people.find((p) => lc(p.email) === email); if (had) { had.active = false; had.assignable = false; had.team = "Call Centre"; } });
    out.callCentreOff1 = true;
  }
  out.people.forEach((p) => { p.role = p.email === out.owner || p.role === "admin" ? "admin" : "staff"; });
  out.netsuite = { connectorUrl: "", ...((c && c.netsuite) || {}) };
  out.allocations = ((c && c.allocations) || []).slice(-300);
  out.automations = Array.isArray(c && c.automations) ? c.automations : [];
  out.automation = { on: false, runnerHub: "", runnerName: "", ...((c && c.automation) || {}) };
  out.kpis = Array.isArray(c && c.kpis) && c.kpis.length ? c.kpis : ENGINE.kpisFromTargets(out.targets || {});
  // 14 Dec 2026 (Michael): the same targets for every consultant (My targets), set once; personal targets are dropped
  if (!(c && c.ahtTargets1)) {
    out.kpis = ENGINE.AHT_TARGETS.map(([k, target]) => ({ k, on: true, target }));
    out.people = (out.people || []).map((p) => { const x = { ...p }; delete x.kpiTargets; return x; });
    out.ahtTargets1 = true;
  }
  // 14 Dec 2026: a second response time: work that comes back to them (from DevOps, or handed to them), 4 working hours
  if (!(c && c.ahtTargets2)) {
    if (!out.kpis.some((x) => x.k === "respBack")) { const i = out.kpis.findIndex((x) => x.k === "respTime"); out.kpis = [...out.kpis]; out.kpis.splice(i < 0 ? out.kpis.length : i + 1, 0, { k: "respBack", on: true, target: 4 }); }
    out.ahtTargets2 = true;
  }
  out.clientRules = Array.isArray(c && c.clientRules) ? c.clientRules : [];
  out.ai = { on: false, provider: "anthropic", model: "", endpoint: "", deployment: "", key: "", ...((c && c.ai) || {}) };
  out.assign = { ...ENGINE.ASSIGN_DEFAULTS, runnerHub: "", runnerName: "", graceMinutes: 15, ...((c && c.assign) || {}) };
  // unassigned = nobody, Corporate Support or Dealer Support (both always count, whatever else is listed)
  { const q = ENGINE.listOf(out.assign.queueNames).filter((n) => !/^(support queue|unassigned)$/i.test(n));
    ["Corporate Support", "Dealer Support"].forEach((n) => { if (!q.some((x) => lc(x) === lc(n))) q.push(n); }); out.assign.queueNames = q.join(", "); }
  out.assign.weights = { ...ENGINE.ASSIGN_DEFAULTS.weights, ...((c && c.assign && c.assign.weights) || {}) };
  out.assign.effort = { ...ENGINE.ASSIGN_DEFAULTS.effort, ...((c && c.assign && c.assign.effort) || {}) };
  out.assign.targetDays = { ...ENGINE.ASSIGN_DEFAULTS.targetDays, ...((c && c.assign && c.assign.targetDays) || {}) };
  out.assign.difficultyRules = Array.isArray(c && c.assign && c.assign.difficultyRules) ? c.assign.difficultyRules : [];
  // 14 / 15 Dec 2026: consultants get a Teams message for every case put on their name: switched on once (can be switched off)
  if (!S.demo && !(c && c.teamsAssignSeed2)) { out.assign.notifyTeams = true; out.teamsAssignSeed1 = true; out.teamsAssignSeed2 = true; }
  return out;
}
/* ---------- hosted on Azure (Microsoft 365 sign-in): the server decides who may use the Hub and keeps the settings ----------
   On Azure Static Web Apps everyone has signed in with their Altron Microsoft 365 account before the page loads.
   /api/me says who they are and whether they're on the Hub's user list (and as administrator or user); /api/config holds
   the shared settings, which only an administrator can change. On GitHub Pages or a file there is no /api: the Hub then
   works as before, with the settings on this computer. */
var HOST = { on: false, me: null, etag: "", empty: false, checked: null };   // var: the lock code (loaded earlier) may look at it during start-up
function hostedCheck() {
  if (HOST.checked) return HOST.checked;
  HOST.checked = (async () => {
    if (typeof location === "undefined" || !/^https?:$/.test(location.protocol) || /github\.io$/i.test(location.hostname)) return false;
    try {
      const r = await fetch("/api/me", { credentials: "same-origin", headers: { Accept: "application/json" }, cache: "no-store" });
      if (!/json/i.test((r.headers && r.headers.get && r.headers.get("content-type")) || "")) return false;
      const j = await r.json().catch(() => null);
      if (!j || j.hosted !== true) return false;
      HOST.on = true; HOST.me = j;
      return true;
    } catch (e) { return false; }
  })();
  return HOST.checked;
}
async function hostGetCfg() {
  const r = await fetch("/api/config", { credentials: "same-origin", headers: { Accept: "application/json" }, cache: "no-store" });
  if (!/json/i.test(r.headers.get("content-type") || "")) { location.reload(); throw new Error("Your sign-in has ended. Signing in again…"); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `The settings couldn't be loaded (${r.status}).`), { status: r.status });
  HOST.etag = j.etag || ""; HOST.empty = !j.cfg;
  return j.cfg;
}
/** Save the settings: on the server when hosted (administrators only), otherwise on this computer. */
async function saveCfg(cfg, what) {
  cfg.updatedAt = new Date().toISOString();
  cfg.updatedBy = (HOST.on && HOST.me && HOST.me.name) || (S.me && (S.me.name || S.me.email)) || "";
  if (S.demo) { HUB.cfg = cfg; return "demo"; }
  if (HOST.on) {
    if (HUB.role !== "admin") throw new Error("Only the administrator can change the Hub's settings.");
    const r = await fetch("/api/config", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ cfg, etag: HOST.etag, what: what || "" }) });
    if (!/json/i.test(r.headers.get("content-type") || "")) throw new Error("Your sign-in has ended. Reload the page to sign in again, then save once more.");
    const j = await r.json().catch(() => ({}));
    if (r.status === 412) { HUB.cfgAt = 0; try { await hubGate(true); } catch (e) { /* shown elsewhere */ } throw new Error(j.error || "Someone else saved the settings in the meantime. They've been reloaded; make your change again."); }
    if (!r.ok) throw new Error(j.error || `The settings couldn't be saved (${r.status}).`);
    HOST.etag = j.etag || HOST.etag; HOST.empty = false; HUB.cfg = cfg; HUB.cfgAt = Date.now();
    return "server";
  }
  HUB.cfg = cfg; store.set("sh.cfgLocal", cfg); return "local";
}
/** This computer's settings (older cached settings are taken over once). */
function localCfg() {
  let c = store.get("sh.cfgLocal", null);
  const old = store.get("sh.cfgShared", null);
  if (!c && old) { c = old; store.set("sh.cfgLocal", c); }
  if (old) store.del("sh.cfgShared");
  return c;
}

/* ---------- sign-in gate ---------- */
const people = () => (HUB.cfg ? HUB.cfg.people : []);
/** Is this person in the Development team (not Support)? They use My day for their own work, never get support cases,
    and their DevOps items count as "with the developers". */
const isDev = (p) => !!p && /develop/i.test(p.team || "");
// the support team as the Hub shows it: not the Development team, and not people who are switched off (e.g. the Call Centre)
const supportPeople = () => people().filter((p) => p.email && !isDev(p) && p.active !== false);
const CALL_CENTRE_OFF = ["petunia.thipe@altron.com", "freddy.mahlaka@altron.com", "gasie.vanrooyen@altron.com", "inga.bacela@altron.com", "ntombi.khoza@altron.com",
  "ntswaki.mogola@altron.com", "nyiko.shiburi@altron.com", "pheladi.tjale@altron.com", "phidolia.moloto@altron.com"];
function findPerson(me) {
  if (!me) return null;
  return people().find((p) => me.email && lc(p.email) === lc(me.email)) || people().find((p) => me.name && ENGINE.samePerson(me.name, p)) || null;
}
const isAdmin = () => HUB.role === "admin";
async function hubGate(force) {
  if (S.demo) { HUB.cfg = normaliseCfg(demoCfg()); HUB.mode = "demo"; HUB.role = "admin"; applyCfg(); applyRole(); return true; }
  if (!force && HUB.cfg && Date.now() - HUB.cfgAt < 5 * 60000) return HUB.role !== null;
  HUB.err = "";
  if (await hostedCheck()) {
    if (!HOST.me.ok) { HUB.role = null; showDenied(`You're signed in with Microsoft as <b>${esc(HOST.me.email || "")}</b>, but you can't use the Support Hub (${esc(HOST.me.why || "no access")}). Ask the administrator to add you under <b>Settings › People & access</b>. <a href="/logout">Sign out</a>`); return false; }
    let c;
    try { c = await hostGetCfg(); }
    catch (e) { if (e.status === 403) { HUB.role = null; showDenied(esc(e.message) + ' <a href="/logout">Sign out</a>'); return false; } HUB.err = e.message; banner("err", esc(e.message)); c = HUB.cfg; }
    HUB.role = HOST.me.role === "admin" ? "admin" : "staff";            // from the server: Settings › People & access, nothing on this computer
    HUB.cfg = normaliseCfg(c || (HUB.role === "admin" ? localCfg() : null)); HUB.mode = "server"; HUB.cfgAt = Date.now();
    hideDenied(); applyCfg(); applyRole(); hostMoveOffer();
    return true;
  }
  HUB.cfg = normaliseCfg(localCfg()); HUB.mode = "local"; HUB.cfgAt = Date.now();
  HUB.role = isUnlocked() ? "admin" : "staff";                         // the administrator sections open with the password (lock.js)
  hideDenied(); applyCfg(); applyRole();
  return true;
}
/** First time on the server: the administrator moves this computer's settings up, once. */
function hostMoveOffer() {
  if (!HOST.on || !HOST.empty || HUB.role !== "admin" || HOST.offered) return;
  HOST.offered = true;
  const local = localCfg();
  banner("warn", `<b>The Support Hub's settings aren't on the server yet.</b> ${local ? "Move the settings from this computer (team, targets, clients, automations) to the server, so everyone uses them?" : "Set up People & access and save, and they're stored on the server for everyone."} ${local ? '<button type="button" class="btn small" id="hostMoveBtn">Move them to the server</button>' : ""} Coming from the old address? There, click <b>Download all Hub settings</b> (Settings › People &amp; access), then <label class="btn2 small" for="hubCfgFile" style="cursor:pointer">Load that file</label> here.`);
}
document.addEventListener("click", async (e) => {
  if (!(e.target.closest && e.target.closest("#hostMoveBtn"))) return;
  const b = e.target.closest("#hostMoveBtn"); b.disabled = true; b.textContent = "Moving…";
  try { await saveCfg(normaliseCfg(localCfg()), "Moved this computer's settings to the server"); banner("info", "Done: the settings are on the server now, and everyone uses them."); applyCfg(); applyRole(); if (typeof refresh === "function") refresh(); }
  catch (x) { b.disabled = false; b.textContent = "Move them to the server"; banner("err", esc(x.message)); }
});
// all of the Hub's shared settings in one file: a backup, and the way across from the old address (each web address has its own browser storage)
document.addEventListener("click", (e) => {
  if (!(e.target.closest && e.target.closest("#hubCfgDown"))) return;
  if (!isUnlocked()) { banner("err", "Only the administrator can download the Hub's settings."); return; }
  download("support-hub-all-settings-" + new Date().toISOString().slice(0, 10) + ".json", JSON.stringify({ kind: "support-hub-cfg", version: 1, saved: new Date().toISOString(), cfg: HUB.cfg }, null, 2), "application/json");
});
document.addEventListener("change", (e) => {
  if (!e.target || e.target.id !== "hubCfgFile") return;
  const inp = e.target, f = inp.files && inp.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = async () => {
    inp.value = "";
    try {
      if (!isUnlocked()) throw new Error("Only the administrator can load the Hub's settings.");
      let d; try { d = JSON.parse(r.result); } catch { throw new Error("That file isn't a Hub settings file."); }
      const cfg = d && d.kind === "support-hub-cfg" ? d.cfg : null;
      if (!cfg || !Array.isArray(cfg.people)) throw new Error("That file isn't a Hub settings file (use Download all Hub settings).");
      const n = cfg.people.length;
      if (!confirm(`Replace the Hub's settings with the ones in this file (${n} people)${HOST.on ? " for everyone" : ""}?`)) return;
      const where = await saveCfg(normaliseCfg(cfg), "Loaded the Hub settings from a file");
      banner("info", `Loaded: ${n} people, with their teams, clients, KPI, colours and automations${where === "server" ? ", on the server for everyone" : ""}.`);
      applyCfg(); applyRole(); if (typeof renderAccess === "function") try { renderAccess(); } catch {} if (typeof refresh === "function") refresh();
    } catch (x) { banner("err", esc(x.message)); }
  };
  r.readAsText(f);
});
// the change log (hosted only): the server records every save; administrators read it here
async function loadAudit() {
  const box = $("auditList"); if (!box) return;
  try {
    const r = await fetch("/api/audit", { headers: { accept: "application/json" } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || "The change log isn't available.");
    const nameOf = (em) => { const p = (HUB.cfg && HUB.cfg.people || []).find((x) => lc(x.email) === lc(em)); return p && p.name || em; };
    box.classList.remove("muted");
    box.innerHTML = !d.entries.length ? '<span class="muted">No changes saved yet.</span>'
      : `<div class="tablewrap"><table class="data"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead><tbody>${d.entries.slice(0, 100).map((e) => `<tr><td title="${esc(e.at)}" style="white-space:nowrap">${esc(new Date(e.at).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}</td><td>${esc(nameOf(e.who))}</td><td>${esc(e.what)}</td><td class="muted">${esc(e.detail || "")}</td></tr>`).join("")}</tbody></table></div>`;
  } catch (x) { box.classList.add("muted"); box.textContent = x.message; }
}
document.addEventListener("toggle", (e) => { if (e.target && e.target.id === "auditBox" && e.target.open) loadAudit(); }, true);
function showDenied(html) { $("deniedText").innerHTML = html; $("denied").hidden = false; $("app").setAttribute("aria-hidden", "true"); }
function hideDenied() { $("denied").hidden = true; $("app").removeAttribute("aria-hidden"); }
function applyCfg() {
  const c = HUB.cfg; if (!c) return;
  if (c.netsuite && c.netsuite.connectorUrl && !store.get("sh.nsUrl", "") && typeof nsLinkOk === "function" && nsLinkOk(c.netsuite.connectorUrl)) { S.nsUrl = c.netsuite.connectorUrl; if (typeof renderNsInfo === "function") renderNsInfo(); }
  const st = document.querySelector('section[aria-labelledby="staffH"]');
  // once People & access has been saved on this computer, it's the team list (the old Staff list is only used until then)
  const saved = !S.demo && ((typeof HOST !== "undefined" && HOST.on) || !!store.get("sh.cfgLocal", null));
  if (st) st.hidden = saved;
  if (saved) S.staff = people().filter((p) => p.active !== false).map((p) => ({ id: p.email, name: p.name || p.email, email: p.email, max: Number(p.max) || 10, leave: ENGINE.onLeave(p) }));
}
function applyRole() {
  if (S.demo) HUB.role = store.get("sh.demoAs", "admin") === "staff" ? "staff" : "admin";
  document.body.classList.toggle("role-staff", HUB.role === "staff");
  const me = S.me || {};
  $("whoName").textContent = S.demo ? "Sample data" : HOST.on && HOST.me ? (HOST.me.name || HOST.me.email) : (me.name || me.email || "Not signed in");
  $("whoRole").innerHTML = S.demo
    ? `${HUB.role === "staff" ? "User (sample)" : "Administrator (sample)"} <button type="button" class="linkbtn" id="demoAsBtn" style="color:#7FD3D7;font-size:12px">See it as ${HUB.role === "staff" ? "the administrator" : "a user"}</button>`
    : HOST.on ? esc(HUB.role === "admin" ? "Administrator · signed in with Microsoft" : HUB.role === "staff" ? "Signed in with Microsoft" : "")
    : esc(HUB.role === "admin" ? "Administrator sections unlocked" : HUB.role === "staff" ? "Administrator sections locked" : "");
  document.querySelectorAll("#sideNav [data-view]").forEach((b) => { b.hidden = b.dataset.group === "prio"; });   // Enhancements is gone
  if (typeof lockApply === "function") lockApply();
  if (HUB.role === "staff" && isLockedGroup(VIEW_GROUP[S.view])) show("day");
}
document.addEventListener("click", (e) => { if (!e.target.closest || !e.target.closest("#demoAsBtn")) return; store.set("sh.demoAs", HUB.role === "staff" ? "admin" : "staff"); applyRole(); show(HUB.role === "staff" ? "day" : S.view); });

/* ---------- navigation ---------- */
function show(view) {
  if (!VIEW_SECTIONS[view] || view === "prio" || view === "crmall" || view === "crm" || view === "links") view = "day";   // CRM Cases is no longer a section
  if (HUB.role === "staff" && isLockedGroup(VIEW_GROUP[view])) {          // locked: ask for the administrator password first
    if (typeof lockAsk === "function" && lockAsked()) lockAsk(view);
    if (isLockedGroup(VIEW_GROUP[S.view]) || !VIEW_SECTIONS[S.view]) view = "day"; else return;
  }
  S.view = view; store.set("sh.view", view);
  const g = VIEW_GROUP[view];
  Object.entries(VIEW_SECTIONS).forEach(([v, id]) => { const el = $(id); if (el) el.hidden = v !== view; });
  document.querySelectorAll("#sideNav .navbtn").forEach((b) => { if (b.dataset.group === g) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  document.querySelectorAll("#subnav .sub").forEach((b) => {
    const hide = b.dataset.group !== g;
    b.hidden = hide; b.setAttribute("aria-selected", String(b.dataset.view === view));
  });
  const visibleSubs = [...document.querySelectorAll("#subnav .sub")].filter((b) => !b.hidden).length;
  $("subnav").style.display = visibleSubs > 1 ? "" : "none";
  $("pageTitle").textContent = GROUP_TITLE[g] || "AHT Support Hub";
  render();
}
function render() {
  if (BUSY.quiet && userBusy()) { HUB.pendingRender = true; return; }
  hubPrepare();
  if (typeof alSoon === "function") alSoon();
  if (S.crmData && S.crmData.importedAt !== HUB.lastCrmAt) { HUB.lastCrmAt = S.crmData.importedAt; runAutomation(); }
  // the number next to Team › Away today (worked out at most once a minute)
  if (S.view !== "away" && typeof awayPlan === "function" && isUnlocked() && Date.now() - (S.awayCountAt || 0) > 60000) { S.awayCountAt = Date.now(); setTimeout(() => { try { awayCountBadge(awayPlan().length); } catch (e) { /* not ready */ } }, 0); }
  if (S.view === "day") renderDay();
  else if (S.view === "unas") renderUnas();
  else if (S.view === "dperf") renderDperf();
  else if (S.view === "sched") renderSched();
  else if (S.view === "assign") renderAssign();
  else if (S.view === "away") renderAway();
  else if (S.view === "perf") renderPerf();
  else if (S.view === "links") renderLinks();
  else if (S.view === "auto") renderAuto();
  else if (S.view === "access") renderAccess();
  else renderOld();
  if (S.view === "admin" && typeof renderAiSettings === "function") renderAiSettings();
  if (S.view === "admin") renderRefreshTimes();
  if (S.view === "admin" && typeof renderAlPanel === "function") renderAlPanel();
  if (S.view === "admin" && typeof renderPhonePanel === "function") renderPhonePanel();
  updateNsState();
}
function updateNsState() {
  const el = $("nsState"); if (!el) return;
  const mode = typeof NSBG !== "undefined" ? NSBG.mode : "";
  const live = S.nsLive && S.nsWin && !S.nsWin.closed && mode !== "needs-window";
  const when = S.crmData ? ago(new Date(S.crmData.importedAt)) : "";
  const text = S.demo ? "NetSuite: sample data"
    : mode === "trying" ? "NetSuite: connecting…"
    : mode === "needs-window" && nsCanRun() ? "NetSuite paused – click anywhere to resume"
    : mode === "blocked" ? "NetSuite paused – allow pop-ups for the Hub"
    : live ? `NetSuite live · updated ${when}`
    : S.crmData ? `NetSuite · updated ${when}` : S.nsUrl ? "NetSuite not connected yet" : "NetSuite not set up";
  el.title = live ? "Cases update every 2 minutes in the background" : "";
  el.innerHTML = `<span class="dot ${live ? "ok" : S.crmData ? "" : "err"}"></span><span>${esc(text)}</span>`;
}
setInterval(updateNsState, 30000);


/* ---------- data helpers ---------- */
function devopsAll() {
  const m = new Map();
  [...(S.linked || []), ...(S.closed || []), ...S.team, ...S.items].forEach((i) => { if (i && i.id) m.set(i.id, { ...(m.get(i.id) || {}), ...i }); });
  return [...m.values()];
}
const isDoClosed = (i) => CLOSED.includes(i.state);
function crmCols() {
  const d = tabCrm(); const cols = (d && d.cols) || [];
  const find = (re) => cols.findIndex((c) => re.test(c));
  // the AHT fields (AHT|CATEGORY, AHT|SUB-CATEGORY) win over NetSuite's standard Category when the saved search has both
  const firstOf = (...res) => { for (const re of res) { const i = find(re); if (i >= 0) return i; } return -1; };
  return { profile: find(/^(case\s*|support\s*)?profile$/i), type: find(/^(case\s*)?type$/i), created: find(/date\s*created|^created/i), modified: find(/last\s*modified|date\s*modified|^modified|last\s*updated/i), closedAt: find(/date\s*closed|closed\s*(date|on)/i), clientType: find(/client\s*type|customer\s*(type|category)|^category$/i), nsId: find(/^internal\s*id$/i), category: firstOf(/^aht\s*[|:\-\/]?\s*(case\s*)?categor(y|ies)$/i, /^(case\s*)?category$|issue\s*category/i, /(?<!sub\s*-?\s*)case\s*category|issue\s*type|^case\s*type$|^type$/i), subcategory: firstOf(/^aht\s*[|:\-\/]?\s*(case\s*)?sub\s*-?\s*categ/i, /^(case\s*)?sub\s*-?\s*categ/i, /sub\s*-?\s*categ/i), priority: find(/priority/i), escalatedTo: find(/escalat(ed|e|ion)\s*(to|assignee)|^escalat/i), email: find(/^(case\s*|customer\s*|contact\s*)?e-?mail(\s*address)?$/i), description: find(/^(case\s*)?(description|incoming\s*message|details|problem\s*description)$/i) };
}
/** Every email address the Hub knows for a case: the saved search's Email column, the case's own address and the
    addresses in its description (read with the descriptions), and the people on its emails once someone opened it. */
const EMAIL_RX = /[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
function caseMails(k, r, viaCol) {
  const out = new Set();
  const add = (x) => String(x || "").match(EMAIL_RX)?.forEach((m) => out.add(m.toLowerCase()));
  add(r && r.email); add(viaCol);
  try { const d = (typeof alDescs === "function" ? alDescs() : store.get("sh.caseDesc", {}))[String(k)]; if (d) { add(d.email); add(d.text); } } catch (e) { /* no descriptions yet */ }
  add((store.get("sh.caseMail", {}) || {})[String(k)]);
  return [...out].join(" ");
}
/* ---------- after working on a ticket: the Hub's own data follows straight away ----------
   The saved search and DevOps lists only catch up on the next refresh, so My day (and the counts) would show the
   old state until then. These put the change into the Hub's copy now and redraw the screen behind the case panel. */
let hubRedrawT = null;
function hubRedrawSoon() { clearTimeout(hubRedrawT); hubRedrawT = setTimeout(() => { try { if (typeof respSig !== "undefined") respSig = ""; render(); } catch (e) { /* next refresh */ } }, 250); }
/** Someone did something on a case from the Hub (email, activity, time, status…): it was updated just now. */
function hubCaseTouched(k, patch) {
  const d = tabCrm(), r = d && d.rows && d.rows[String(k)]; if (!r) return;
  r.touchedAt = new Date().toISOString();
  if (patch && patch.status) r.status = patch.status;
  if (patch && patch.assigned) r.assigned = patch.assigned;
  hubRedrawSoon();
}
/** The case as NetSuite has it now (read in the case panel): status, owner and last change into the Hub's copy. */
function hubCaseFromNs(k, nc) {
  const d = tabCrm(), r = d && d.rows && d.rows[String(k)]; if (!r || !nc) return;
  let ch = false;
  if (nc.statusText && nc.statusText !== r.status) { r.status = nc.statusText; ch = true; }
  if (nc.profileText && nc.profileText !== r.profile) { r.profile = nc.profileText; ch = true; }
  if (nc.assignedText && !ENGINE.samePerson(r.assigned, { name: nc.assignedText })) { const p = people().find((x) => ENGINE.samePerson(nc.assignedText, x)); r.assigned = p ? p.name : nc.assignedText; ch = true; }
  if (nc.modified) { const ci = caseInfo(k), m = new Date(nc.modified); if (!isNaN(m) && (!ci || !ci.modified || m > ci.modified)) { r.touchedAt = m.toISOString(); ch = true; } }
  if (ch) hubRedrawSoon();
}
/** A DevOps item changed from the Hub: its state, owner and last change into the Hub's lists. */
function hubDoTouched(id, ops) {
  const now = new Date().toISOString();
  [...(S.items || []), ...(S.team || []), ...(S.linked || []), ...(S.closed || [])].forEach((x) => {
    if (!x || Number(x.id) !== Number(id)) return;
    x.changed = now;
    (ops || []).forEach((o) => {
      if (o.path === "/fields/System.State" && o.value) x.state = o.value;
      if (o.path === "/fields/System.AssignedTo" && o.value) { const em = typeof o.value === "string" ? o.value : o.value.uniqueName || ""; const p = people().find((y) => lc(y.email) === lc(em)); x.assignedEmail = lc(em); x.assignedName = p ? p.name : em; }
    });
  });
  hubRedrawSoon();
}
/** Remember the addresses on a case someone opened (client, contact, senders), for the client type. */
function caseMailRemember(k, d) {
  if (!k || !d || S.demo) return;
  const bits = [d.case && d.case.email, d.case && d.case.contactEmail, d.case && d.case.companyEmail, ...((d.messages || d.msgs || []).flatMap((m) => [m.authorEmail, m.from, m.author]))].filter(Boolean).join(" ");
  const found = (bits.match(EMAIL_RX) || []).map((x) => x.toLowerCase()).filter((x) => !/(netsuite\.com|altron|aht)/i.test(x));
  if (!found.length) return;
  const all = store.get("sh.caseMail", {}) || {}; all[String(k)] = [...new Set(found)].slice(0, 12).join(" ");
  const keys = Object.keys(all); if (keys.length > 3000) keys.slice(0, keys.length - 3000).forEach((x) => delete all[x]);
  store.set("sh.caseMail", all);
}
function caseInfo(k) {
  const d = tabCrm(); if (!d || !d.rows[k]) return null;
  const r = d.rows[k], ci = crmCols(), at = (i) => (i >= 0 && r.all ? r.all[i] : "");
  const closed = isCrmClosed(r.status);
  const created = parseDate(at(ci.created));
  // modified: the saved search's, or later when someone worked on the case from the Hub (until the saved search catches up)
  const modified = (() => { const m = parseDate(at(ci.modified)), t = r.touchedAt ? new Date(r.touchedAt) : null; return t && !isNaN(t) && (!m || t > m) ? t : m; })();
  const closedAt = parseDate(at(ci.closedAt)) || (closed ? modified : null);
  const mails = caseMails(k, r, `${at(ci.email)} ${at(ci.description)} ${r.description || ""}`);
  const nsType = at(ci.clientType), hubType = clientTypeOf(r.client, mails);
  const tRank = ENGINE.typeRank;
  const qType = caseQueueType(k);
  const profile = String(r.profile || at(ci.profile) || ""), pType = profileTypeOf(profile);
  const clientType = [nsType, hubType, qType, pType].filter(Boolean).reduce((best, t) => (!best || tRank(t) < tRank(best) ? t : best), "");   // NetSuite's type or the Hub's (name or email): the one that goes first
  return { key: k, status: r.status, closed, client: r.client, subject: r.subject, assigned: r.assigned, product: r.product || "", created, modified, closedAt, clientType, profile, nsId: r.nsId || at(ci.nsId) || "", devops: r.devops || [], category: r.category || at(ci.category) || "", subcategory: at(ci.subcategory) || r.subcategory || "", type: r.type || (ci.type >= 0 && ci.type !== ci.category ? at(ci.type) : "") || "", priority: r.priority || at(ci.priority) || "", escalatedTo: r.escalatedTo || at(ci.escalatedTo) || "", email: r.email || at(ci.email) || "", mails, hasEscCol: ci.escalatedTo !== undefined && ci.escalatedTo !== -1 && ci.escalatedTo !== null };
}
/* ---------- glow on My day, per client type (Team › Assign cases › Clients & their consultants) ---------- */
const TYPE_GLOW_DEFAULT = { Project: "purple", Strategic: "red", Dealer: "blue", Corporate: "", Standard: "" };
const GLOW_COLOURS = [["", "No colour"], ["red", "Red"], ["blue", "Blue"], ["orange", "Orange"], ["green", "Green"], ["purple", "Purple"]];
/** The glow colour for a client's work items ("" = none) and the type it comes from. */
/* ---------- Client type from who the case is assigned to (a support queue such as Corporate Support) ----------
   Team › Assign cases › Client types › Cases assigned to. The Hub remembers the queue once it has seen it (or assigned
   the case from it), so the type and glow stay after the case moves to a consultant. */
/** The client type a NetSuite case Profile counts as (Team › Auto-assign › 2. Client type › Profile in NetSuite). */
function profileTypeOf(profile) {
  const n = lc(profile || "").replace(/\s+/g, " ").trim(); if (!n) return "";
  const q = ((HUB.cfg && HUB.cfg.profileTypes) || []).find((x) => x && x.profile && x.type && (n === lc(x.profile).trim() || n.includes(lc(x.profile).trim())));
  return q ? q.type : "";
}
function queueTypeOf(name) {
  const n = lc(name || ""); if (!n) return "";
  const q = ((HUB.cfg && HUB.cfg.queueTypes) || []).find((x) => x && x.assigned && x.type && (n === lc(x.assigned) || n.includes(lc(x.assigned))));
  return q ? q.type : "";
}
let caseQueueMem = null, caseQueueT = 0;
function caseQueueType(k) {
  k = String(k || ""); if (!k) return "";
  if (!caseQueueMem) caseQueueMem = store.get("sh.caseQueue", {}) || {};
  const d = tabCrm(), r = d && d.rows[k];
  const now = r ? queueTypeOf(r.assigned) : "";
  if (now) {
    if (caseQueueMem[k] !== now) { caseQueueMem[k] = now; clearTimeout(caseQueueT); caseQueueT = setTimeout(() => { const ks = Object.keys(caseQueueMem); if (ks.length > 4000) ks.slice(0, ks.length - 4000).forEach((x) => delete caseQueueMem[x]); store.set("sh.caseQueue", caseQueueMem); }, 500); }
    return now;
  }
  const a = ((HUB.cfg && HUB.cfg.allocations) || []).filter((x) => String(x.caseKey) === k && x.queue).pop();
  const viaHub = a ? queueTypeOf(a.queue) : "";
  return viaHub || caseQueueMem[k] || "";
}
/** The type of a case's client, for its place in the queue AND its glow (one answer for both, so a blue Dealer case never sorts
    among the red Strategic ones): NetSuite's client type, the Hub's Client types (name or email) and "Cases assigned to",
    whichever goes first; the older prioritisation list only when nothing else gives a type. */
function caseTypeOf(client, email, caseKey) {
  const ci = caseKey ? caseInfo(String(caseKey)) : null;
  let type = ci ? ci.clientType || "" : clientTypeOf(client, email);
  if (ci) { const t2 = clientTypeOf(client || ci.client, email || ci.mails || ci.email); if (t2 && (!type || ENGINE.typeRank(t2) < ENGINE.typeRank(type))) type = t2; }
  const qt = caseKey ? caseQueueType(caseKey) : "";
  if (qt && (!type || ENGINE.typeRank(qt) < ENGINE.typeRank(type))) type = qt;
  if (!type && isStrategicClient(client || (ci && ci.client), email || (ci && (ci.mails || ci.email)))) type = "Strategic";
  return type;
}
function clientGlow(client, email, caseKey) {
  if (!client && !email && !caseKey) return { colour: "", type: "" };
  const map = { ...TYPE_GLOW_DEFAULT, ...((HUB.cfg && HUB.cfg.typeGlow) || {}) };
  let type = caseTypeOf(client, email, caseKey);
  if (!type && isStrategicClient(client, email)) type = "Strategic";
  const k = Object.keys(map).find((x) => lc(x) === lc(type));
  return { colour: k ? map[k] || "" : "", type };
}
/** The client's type from Team › Assign cases › Client types: by the customer's name, or else by the case's
    email address containing one of that client's "Email contains" parts (for cases NetSuite didn't link to the customer). */
function clientTypeOf(client, email) {
  const map = (HUB.cfg && HUB.cfg.clientTypes) || {};
  const hit = client ? Object.keys(map).find((n) => !n.startsWith(EMAIL_ONLY) && (lc(n) === lc(client) || (lc(client).includes(lc(n)) && n.length > 2))) : null;
  const byName = hit ? map[hit] : "";
  const em = lc(email || "");
  const parts = (HUB.cfg && HUB.cfg.clientTypeEmails) || {};
  const mailHits = em ? Object.keys(parts).filter((n) => map[n] && (parts[n] || []).some((x) => x && em.includes(lc(x)))).map((n) => map[n]) : [];
  // the name OR the email: whichever matches; when both match different types, the one that goes first wins (Project, Strategic, Dealer, Corporate, the rest)
  const all = [byName, ...mailHits].filter(Boolean);
  if (!all.length) return "";
  const rank = ENGINE.typeRank;
  return all.reduce((best, t) => (rank(t) < rank(best) ? t : best), all[0]);
}
/** The client (as named under Client types) whose "Email contains" matches this address, if any. */
function clientByEmail(email) {
  const em = lc(email || ""), parts = (HUB.cfg && HUB.cfg.clientTypeEmails) || {};
  return em ? Object.keys(parts).find((n) => (parts[n] || []).some((x) => x && em.includes(lc(x)))) || "" : "";
}
function isStrategicClient(client, email) {
  if (!client && !email) return false;
  if (/strategic/i.test(clientTypeOf(client, email))) return true;
  if (!client) return false;
  try { return typeof P !== "undefined" && P.rules && strategicHits([client], P.rules).length > 0; } catch (e) { return false; }
}
function caseUrl(info) {
  if (!S.nsUrl || !info) return "";
  let origin = ""; try { origin = new URL(S.nsUrl).origin; } catch (e) { return ""; }
  return info.nsId ? `${origin}/app/crm/support/supportcase.nl?id=${encodeURIComponent(info.nsId)}`
    : `${origin}/app/common/search/ubersearchresults.nl?quicksearch=T&searchtype=Uber&Uber_NAME=${encodeURIComponent(info.key)}`;
}
function hubPrepare() {
  const d = tabCrm();
  // what DevOps itself says (not the case number borrowed from the NetSuite side), so mismatches show
  // the case descriptions too: from the saved search's Description column, or as read from NetSuite (autolink.js)
  let rows = d ? d.rows : {};
  if (d) {
    const ci = crmCols(), desc = typeof alDescs === "function" ? alDescs() : {};
    if (ci.description >= 0 || Object.keys(desc).length) {
      rows = {};
      Object.entries(d.rows).forEach(([k, r]) => { const t = (ci.description >= 0 && r.all ? r.all[ci.description] : "") || (desc[k] && desc[k].text) || ""; rows[k] = t ? { ...r, description: t } : r; });
    }
  }
  HUB.links = ENGINE.linkCheck(devopsAll().map((i) => ({ id: i.id, crm: i.crm && !i.crmFromNs ? caseKey(i.crm) : "" })), rows);
}
const devopsOfCase = (k) => [...((HUB.links && HUB.links.byCase.get(String(k))) || new Map()).keys()];
const casesOfDevops = (id) => [...((HUB.links && HUB.links.byDevops.get(Number(id))) || new Map()).keys()];
function doById(id) { return devopsAll().find((i) => i.id === Number(id)) || null; }
/* Every ticket listed in the Hub shows BOTH numbers: the CRM case number and the DevOps number(s).
   The link comes from either side (the DevOps item's Case Number or the case's DevOps Number); "—" when there is none. */
function refsOf({ caseKey: ck, devopsId, devopsIds } = {}) {
  if (!HUB.links) { try { hubPrepare(); } catch (e) { /* data not loaded yet */ } }
  const ids = [...(devopsIds || []), ...(devopsId ? [devopsId] : [])].map(Number).filter(Boolean);
  const cases = new Set(ck ? [String(ck)] : []), dos = new Set(ids);
  if (ck) { try { devopsOfCase(ck).forEach((id) => dos.add(Number(id))); } catch (e) { /* no links yet */ } }
  ids.forEach((id) => {
    const it = doById(id); if (it && it.crm) cases.add(caseKey(it.crm));
    try { casesOfDevops(id).forEach((k) => cases.add(String(k))); } catch (e) { /* no links yet */ }
  });
  [...cases].forEach((k) => { if (!k) cases.delete(k); });
  return { cases: [...cases], dos: [...dos].sort((a, b) => a - b) };
}
/* who each one is assigned to: the CRM case's "Assigned To" in NetSuite, the DevOps item's Assigned To ("" when the Hub doesn't have the record) */
function caseOwner(k) { let c = null; try { c = caseInfo(String(k)); } catch (e) { c = null; } return c ? (c.assigned || "Unassigned") : ""; }
function doOwner(id) { const d = doById(id); return d ? (d.assignedName || "Unassigned") : ""; }
const refNum = (kind, v) => kind === "crm"
  ? `<button type="button" class="linkbtn refn crm" data-insight-case="${esc(v)}" title="Open case ${esc(v)}">${esc(v)}</button>`
  : `<button type="button" class="linkbtn refn do" data-insight-do="${Number(v)}" title="Open DevOps ${Number(v)}">${Number(v)}</button>`;
const ownerSub = (who) => (who ? `<span class="owner${who === "Unassigned" ? " none" : ""}">${esc(who)}</span>` : "");
/* table cells: the number, with who it's assigned to underneath */
const noAuto = (key) => { try { return typeof AUTO !== "undefined" && AUTO.excl.some((x) => x.key === key && (typeof exclActive !== "function" || exclActive(x))) ? '<span class="noauto" title="Excluded from automation">No automation</span>' : ""; } catch (e) { return ""; } };
function refCrmCell(r) { return r.cases.length ? r.cases.map((k) => `<span class="refone">${refNum("crm", k)}${ownerSub(caseOwner(k))}${noAuto("case:" + k)}</span>`).join("") : '<span class="muted">—</span>'; }
function refDoCell(r) { return r.dos.length ? r.dos.map((id) => `<span class="refone">${refNum("do", id)}${ownerSub(doOwner(id))}${noAuto("do:" + id)}</span>`).join("") : '<span class="muted">—</span>'; }
/* both on one line, labelled: "CRM 10440 (Lerato M.) · DevOps 2201 (Dev team)" */
const ownerIn = (who) => (who ? ` <span class="ownin${who === "Unassigned" ? " none" : ""}">(${esc(who)})</span>` : "");
function refsHtml(o) {
  const r = refsOf(o);
  const c = r.cases.length ? r.cases.map((k) => refNum("crm", k) + ownerIn(caseOwner(k))).join(", ") : '<span class="muted">—</span>';
  const d = r.dos.length ? r.dos.map((id) => refNum("do", id) + ownerIn(doOwner(id))).join(", ") : '<span class="muted">—</span>';
  return `<span class="refs"><span class="refl">CRM</span> ${c} <span class="refsep">·</span> <span class="refl">DevOps</span> ${d}</span>`;
}
/* the same as plain text, for messages and file exports */
/* " · CRM 10440" after a DevOps number in a short list */
function crmTag(id) { const r = refsOf({ devopsId: id }); const w = doOwner(id); return ` <span class="muted">${w ? `(${esc(w)}) ` : ""}· CRM ${r.cases.length ? r.cases.map((k) => esc(k) + (caseOwner(k) ? ` (${esc(caseOwner(k))})` : "")).join(", ") : "—"}</span>`; }
function refsText(o) { const r = refsOf(o); const w = (x) => (x ? ` (${x})` : "");
  return `CRM ${r.cases.map((k) => k + w(caseOwner(k))).join(", ") || "—"} · DevOps ${r.dos.map((id) => id + w(doOwner(id))).join(", ") || "—"}`; }
const meP = () => findPerson(S.me) || { name: (S.me && S.me.name) || "You", email: (S.me && S.me.email) || "", max: 10 };
function casesOf(person) {
  const d = tabCrm(); if (!d) return [];
  return Object.keys(d.rows).filter((k) => ENGINE.samePerson(d.rows[k].assigned, person)).map(caseInfo);
}
function readyToClose(ci) {
  if (!ci || ci.closed) return false;
  const ds = devopsOfCase(ci.key).map(doById).filter(Boolean);
  return ds.length > 0 && ds.every(isDoClosed);
}
/* ---------- work that is no longer in the Hub counts as closed ----------
   The Hub remembers each person's open cases and DevOps items. When one no longer shows in the Hub at all
   (NetSuite's saved search or DevOps no longer returns it), it counts as closed for that person, on the day it left.
   A big drop at once (a half-loaded list) is ignored, and anything that comes back is taken off again. */
let goneSig = "";
function goneStore() { const g = store.get("sh.gone", null); return g && g.c && g.d ? g : { c: {}, d: {} }; }
function seenStore() { const g = store.get("sh.seenOpen", null); return g && g.c && g.d ? g : { c: {}, d: {} }; }
function trackGone() {
  const d = tabCrm(), dos = devopsAll();
  const crmOk = !!(d && d.rows && Object.keys(d.rows).length), doOk = !!((S.team && S.team.length) || (S.items && S.items.length));
  const sig = `${S.demo ? "demo" : ""}|${crmOk ? (d.importedAt || "") + ":" + Object.keys(d.rows).length : "-"}|${doOk ? dos.length + ":" + dos.reduce((a, i) => a + i.id, 0) : "-"}`;
  if (sig === goneSig) return; goneSig = sig;
  const seen = seenStore(), gone = goneStore(), now = new Date().toISOString(), ppl = people().filter((x) => x.email);
  { const m = typeof meP === "function" ? meP() : null; if (m && m.email && !ppl.some((x) => lc(x.email) === lc(m.email))) ppl.push(m); }
  const owner = (fn) => { const x = ppl.find(fn); return x ? { email: lc(x.email), name: x.name || "" } : null; };
  const step = (kind, ok, present, openNow) => {
    if (!ok) return;
    const was = Object.keys(seen[kind]), missing = was.filter((k) => !present.has(k));
    if (missing.length > 5 && missing.length > was.length * 0.3) return;           // looks like a half-loaded list: wait for the next one
    missing.forEach((k) => { gone[kind][k] = { email: seen[kind][k].email, name: seen[kind][k].name || "", created: seen[kind][k].created || null, at: now }; delete seen[kind][k]; });
    present.forEach((k) => { if (gone[kind][k]) delete gone[kind][k]; if (seen[kind][k] && !openNow.has(k)) delete seen[kind][k]; });
    openNow.forEach((v, k) => { seen[kind][k] = v; });
  };
  if (crmOk) {
    const openNow = new Map();
    Object.keys(d.rows).forEach((k) => { const ci = caseInfo(k); if (ci && !ci.closed) { const e = owner((x) => ENGINE.samePerson(d.rows[k].assigned, x)); if (e) openNow.set(String(k), { ...e, created: ci.created || null }); } });
    step("c", true, new Set(Object.keys(d.rows).map(String)), openNow);
  }
  if (doOk) {
    const openNow = new Map();
    dos.forEach((i) => { if (!isDoClosed(i)) { const e = owner((x) => lc(i.assignedEmail) === lc(x.email) || (!i.assignedEmail && ENGINE.samePerson(i.assignedName, x))); if (e) openNow.set(String(i.id), { ...e, created: i.created || null }); } });
    step("d", true, new Set(dos.map((i) => String(i.id))), openNow);
  }
  const old = Date.now() - 120 * 86400000;
  ["c", "d"].forEach((k) => Object.keys(gone[k]).forEach((x) => { if (new Date(gone[k][x].at).getTime() < old) delete gone[k][x]; }));
  store.set("sh.seenOpen", seen); store.set("sh.gone", gone);
}
/** The person's cases (kind "c") or DevOps items ("d") that left the Hub, as closed work. */
function goneOf(p, kind) { const g = goneStore()[kind]; return Object.keys(g).filter((k) => (p.email && g[k].email ? lc(g[k].email) === lc(p.email) : ENGINE.samePerson(g[k].name, p))).map((k) => ({ key: k, at: g[k].at, created: g[k].created || null })); }
function personData(p) {
  trackGone();
  const dos = devopsAll().filter((i) => lc(i.assignedEmail) === lc(p.email) || (!i.assignedEmail && ENGINE.samePerson(i.assignedName, p)));
  return {
    devops: goneOf(p, "d").map((g) => ({ id: Number(g.key), closed: true, closedDate: g.at, changed: g.at, created: g.created, gone: true })).concat(dos.map((i) => ({ closed: isDoClosed(i), due: i.due, changed: i.changed, created: i.created, closedDate: i.closedDate || null, state: i.state, type: i.type, title: i.title, tags: i.tags || [], priority: i.devPriority === null || i.devPriority === undefined ? "" : String(i.devPriority) }))),
    cases: goneOf(p, "c").map((g) => ({ key: g.key, closed: true, closedAt: g.at, modified: g.at, created: g.created, gone: true })).concat(casesOf(p).map((c) => ({ key: c.key, closed: c.closed, created: c.created, modified: c.modified, closedAt: c.closedAt, readyToClose: readyToClose(c), status: c.status, subject: c.subject, client: c.client, category: c.category, priority: c.priority, product: c.product, clientType: c.clientType }))),
    goneCases: goneOf(p, "c").length, goneDevops: goneOf(p, "d").length,
    allocations: ((HUB.cfg && HUB.cfg.allocations) || []).filter((a) => lc(a.to) === lc(p.email) || (!a.to && ENGINE.samePerson(a.toName, p))),
    reminders: (S.remlog || []).filter((e) => lc(e.email) === lc(p.email)),
    closedKnown: crmCols().closedAt >= 0 || crmCols().modified >= 0,
  };
}
/* ---------- the AHT targets (My targets): the extra numbers they need ---------- */
/** Response times, kept in this browser. Two measurements:
    1. First response (sh.resp): a NEW case given to someone (from a queue, or new with them) → their first response
       (status moved on from Not Started / New, or they emailed, logged an activity or changed it from the Hub).
    2. Work back to them (sh.respBack): a ticket that comes back to someone → their next response. "Back" is
       - a case of theirs that was waiting on development and a DevOps item came back to support,
       - a case already being worked on that was handed to them by someone (or by the Hub from another person),
       - a DevOps item (without a case of theirs) assigned back to them by development.
       Their response is any later change to the case or the DevOps item, or anything they do from the Hub.
    The Hub only starts the clock on changes it sees itself: what was already there the first time is the starting point. */
const RESP_NEW = /^(not\s*started|new|open|unassigned)?$/i;
function respStore() { return store.get("sh.resp", null) || {}; }
function respBackStore() { const x = store.get("sh.respBack", null) || {}; return { items: x.items || {}, seen: x.seen || {} }; }
let respSig = "";
const respT = (x) => (x ? new Date(x).getTime() || 0 : 0);
function respTrack() {
  const d = tabCrm(); if (!d || !d.rows) return;
  const sig = (d.importedAt || "") + ":" + Object.keys(d.rows).length + ":" + ((HUB.cfg && HUB.cfg.allocations) || []).length + ":" + devopsAll().length + ":" + devopsAll().reduce((m, i) => Math.max(m, respT(i.changed)), 0);
  if (sig === respSig) return; respSig = sig;
  const R = respStore(), B = respBackStore(), now = Date.now(), nowIso = new Date(now).toISOString(), sup = supportPeople();
  let changed = false, bChanged = false;
  const supOf = (name) => sup.find((p) => ENGINE.samePerson(name, p) || lc(name) === lc(p.email));
  const back = (key, who, at, why) => { const at2 = Math.min(respT(at) || now, now); B.items[key] = { to: lc(who.email), at: new Date(at2).toISOString(), first: null, why }; bChanged = true; };
  const done = (key, t) => { const r = B.items[key]; if (r && !r.first && !r.left) { r.first = new Date(Math.max(respT(t) || now, respT(r.at))).toISOString(); bChanged = true; } };
  const myCases = new Set();
  Object.keys(d.rows).forEach((k) => {
    const c = caseInfo(k); if (!c) return;
    const key = "c:" + k, prev = B.seen[k];
    const who = c.closed ? null : sup.find((p) => ENGINE.samePerson(c.assigned, p));
    // a closed case, or one that went to someone else: an open "back" clock ends (closed = responded)
    const rb = B.items[key];
    if (rb && !rb.first && !rb.left) {
      if (c.closed) done(key, c.closedAt || c.modified || now);
      else if (!who || lc(who.email) !== rb.to) { rb.left = nowIso; bChanged = true; }
    }
    if (!who) { if (prev && !c.closed) { B.seen[k] = { to: "", lane: "", seen: nowIso }; bChanged = true; } else if (c.closed && prev) { delete B.seen[k]; bChanged = true; } return; }
    myCases.add(k + "|" + lc(who.email));
    const ds = devopsOfCase(k).map(doById).filter(Boolean), open = ds.filter((i) => !isDoClosed(i));
    const lane = open.length && open.every((i) => !doWithUs(i)) ? "dev" : "support";
    const fresh = RESP_NEW.test(String(c.status || "").trim());
    const a = ((HUB.cfg && HUB.cfg.allocations) || []).filter((x) => String(x.caseKey) === String(k) && lc(x.to) === lc(who.email)).pop();
    const fromPerson = a && a.queue && supOf(a.queue) && lc(supOf(a.queue).email) !== lc(who.email);
    // 1. first response to new work
    let r = R[k];
    if ((!r || r.to !== lc(who.email)) && !(prev && prev.to === lc(who.email))) {
      const at = a && !fromPerson && (fresh || respT(a.at) > now - 2 * 864e5) ? a.at
        : !a && fresh && c.created && now - new Date(c.created) < 2 * 864e5 ? new Date(c.created).toISOString()
        : !a && fresh ? nowIso : null;
      if (at) { r = R[k] = { to: lc(who.email), at, first: null }; changed = true; }
    }
    if (r && r.to === lc(who.email) && !r.first && !RESP_NEW.test(String(c.status || "").trim())) { const m = respT(c.modified); r.first = new Date(m && m >= respT(r.at) ? m : now).toISOString(); changed = true; }
    // 2. work back to them
    const isFirst = R[k] && R[k].to === lc(who.email) && respT(R[k].at) >= respT(prev && prev.seen) - 6e4 && !R[k].first;
    if (prev && prev.to && prev.to !== lc(who.email) && !fresh && !isFirst) back(key, who, a && fromPerson ? a.at : nowIso, "handed to them");
    else if (!prev && a && fromPerson && !fresh && now - respT(a.at) < 7 * 864e5) back(key, who, a.at, "handed to them");
    else if (prev && prev.to === lc(who.email) && prev.lane === "dev" && lane === "support") {
      const t = ds.filter(doWithUs).map((i) => respT(i.changed)).filter((x) => x > respT(prev.seen) - 6e4).sort((x, y) => y - x)[0];   // the change that sent it back (after it went to development)
      back(key, who, t || nowIso, "came back from DevOps");
    }
    // their response: a later change to the case or one of its DevOps items
    const ro = B.items[key];
    if (ro && ro.to === lc(who.email) && !ro.first && !ro.left) {
      const after = [respT(c.modified), ...ds.map((i) => respT(i.changed))].filter((x) => x > respT(ro.at) + 6e4).sort((x, y) => x - y)[0];
      if (after) done(key, after);
    }
    if (!prev || prev.to !== lc(who.email) || prev.lane !== lane) { B.seen[k] = { to: lc(who.email), lane, seen: nowIso }; bChanged = true; }
  });
  // DevOps items (without a case of theirs) assigned back to them by development
  devopsAll().forEach((i) => {
    const key = "d:" + i.id, sk = "d" + i.id, prev = B.seen[sk];
    const who = isDoClosed(i) ? null : sup.find((p) => lc(i.assignedEmail) === lc(p.email) || (!i.assignedEmail && ENGINE.samePerson(i.assignedName, p)));
    const rb = B.items[key];
    if (rb && !rb.first && !rb.left) { if (isDoClosed(i)) done(key, i.changed); else if (!who || lc(who.email) !== rb.to) { rb.left = nowIso; bChanged = true; } }
    const st = who && doWithUs(i) ? lc(who.email) : "";
    if (who && st) {
      const viaCase = refsOf({ devopsId: i.id }).cases.some((k) => myCases.has(k + "|" + st));
      if (prev && prev.to !== st && !viaCase) back(key, who, respT(i.changed) > respT(prev.seen) - 6e4 ? i.changed : nowIso, "DevOps assigned back");
      const ro = B.items[key];
      if (ro && ro.to === st && !ro.first && !ro.left && respT(i.changed) > respT(ro.at) + 6e4) done(key, i.changed);
    }
    if (isDoClosed(i)) { if (prev) { delete B.seen[sk]; bChanged = true; } return; }
    if (!prev || prev.to !== st) { B.seen[sk] = { to: st, seen: nowIso }; bChanged = true; }
  });
  // keep 30 days (5 working days around long leave still fit)
  Object.keys(R).forEach((k) => { if (now - new Date(R[k].at) > 30 * 864e5) { delete R[k]; changed = true; } });
  Object.keys(B.items).forEach((k) => { if (now - new Date(B.items[k].at) > 30 * 864e5) { delete B.items[k]; bChanged = true; } });
  if (changed) store.set("sh.resp", R);
  if (bChanged) store.set("sh.respBack", B);
}
/** The consultant responded from the Hub (email, activity, status, time, DevOps update): ends both clocks. */
function respMark(caseKey, devopsId) {
  const me = lc((S.me && S.me.email) || ""), t = new Date().toISOString();
  if (caseKey) { const R = respStore(), r = R[String(caseKey)]; if (r && !r.first && (!me || r.to === me)) { r.first = t; store.set("sh.resp", R); } }
  const B = respBackStore(); let ch = false;
  const keys = [];
  if (caseKey) keys.push("c:" + caseKey);
  if (devopsId) { keys.push("d:" + devopsId); refsOf({ devopsId }).cases.forEach((k) => keys.push("c:" + k)); }
  keys.forEach((k) => { const r = B.items[k]; if (r && !r.first && !r.left && (!me || r.to === me)) { r.first = t; ch = true; } });
  if (ch) store.set("sh.respBack", B);
}
/** Average working minutes over their last 5 working days (weekends, public holidays, leave and project days skipped);
    one still waiting counts once it's past the target (minutes). */
function respAvg(list, p, waitFrom) {
  const now = Date.now(), xs = [], from = ENGINE.workDaysStart(p, 5, now);
  list.forEach((r) => {
    if (r.to !== lc(p.email) || new Date(r.at).getTime() < from) return;
    const end = r.first || r.left;
    if (end) { if (r.first) xs.push(ENGINE.workMinutesBetween(p, r.at, r.first)); else { const w = ENGINE.workMinutesBetween(p, r.at, r.left); if (w > waitFrom) xs.push(w); } }
    else { const w = ENGINE.workMinutesBetween(p, r.at, now); if (w > waitFrom) xs.push(w); }
  });
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
}
const respTargetMins = (k, def) => { const x = ((HUB.cfg && HUB.cfg.kpis) || []).find((y) => y.k === k); return (x && Number(x.target) > 0 ? Number(x.target) : def) * 60; };
function respMinsOf(p) { respTrack(); return respAvg(Object.values(respStore()), p, respTargetMins("respTime", 2)); }
function respBackMinsOf(p) { respTrack(); return respAvg(Object.values(respBackStore().items), p, respTargetMins("respBack", 4)); }
/** Everything My targets needs for a person. */
function targetData(p) {
  const d = personData(p), now = new Date();
  const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
  const at = (h) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate(), h);
  const mine = devopsAll().filter((i) => !isDoClosed(i) && (lc(i.assignedEmail) === lc(p.email) || (!i.assignedEmail && ENGINE.samePerson(i.assignedName, p))));
  d.activeSupport = typeof activeSupportCount === "function" ? activeSupportCount(p) : undefined;
  d.doCaseClosed = mine.filter((i) => { const ks = refsOf({ devopsId: i.id }).cases; return ks.length && ks.every((k) => { const c = caseInfo(k); return c && c.closed; }); }).length;
  d.newToday = ENGINE.dayStats(d, Date.now(), { start: t0.getTime(), end: Date.now() }).newIn;
  d.availToday = ENGINE.workMinutesBetween(p, at(8), at(17)) / 540;
  d.respMins = respMinsOf(p);
  d.respBackMins = respBackMinsOf(p);
  return d;
}
const ageDays = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / 86400000));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
function openLink(url) { const u = safeUrl(url); if (u) window.open(u, "_blank", "noopener"); }

/* ---------- scorecard: this week (Monday to Sunday) ---------- */
function weekLabel(w) { const f = (t) => new Date(t).toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short" }); return `${f(w.start)} – ${f(w.end - 1)}`; }
const fmtDays = (n) => (n === null || n === undefined ? "–" : String(Math.round(n * 10) / 10).replace(".", ","));
function renderWeekStatus(box, w) {
  if (!box) return;
  const tile = (v, l, s) => `<div class="wkst"><span class="v">${v === null || v === undefined ? "–" : v}</span><span class="l">${l}</span>${s ? `<span class="s">${s}</span>` : ""}</div>`;
  box.innerHTML = `<div class="wkhead"><b>This week</b><span class="muted">${esc(weekLabel(w))}</span></div>
    <div class="wkgrid">${tile(w.assigned, "New cases to me", "")}${tile(fmtDays(w.leaveDays), "Leave days", "")}${tile(w.casesClosed, "CRM cases closed", w.casesGone ? `incl. ${w.casesGone} no longer in the Hub` : "")}${tile(w.devopsClosed, "DevOps items closed", w.devopsGone ? `incl. ${w.devopsGone} no longer in the Hub` : "")}</div>`;
}

/* ---------- My day ---------- */
S.dayKind = ""; S.dayLimit = 25;
S.autoDone = store.get("sh.autoDone", {});
/* Whose day is shown: the signed-in person, or (administrators only) the staff member picked in "Show My day for". */
S.dayAs = store.get("sh.dayAs", "");
/** "Show My day for" is Michael's only (the main administrator, recognised by his own DevOps sign-in), locked or not. */
function canViewOthersDay() {
  if (S.demo) return isAdmin();
  // only Michael du Plessis (by his name, or his email on People & access); a computer with no settings makes its user the owner, so the owner alone doesn't count
  const me = S.me || {};
  return /michael\s*du\s*plessis/i.test(me.name || "") || people().some((p) => /michael\s*du\s*plessis/i.test(p.name || "") && me.email && lc(p.email) === lc(me.email));
}
function dayPerson() {
  if (canViewOthersDay() && S.dayAs === "*") {
    const all = people().filter((p) => p.active !== false && p.email);
    return { person: { name: "Everyone", email: "*" }, self: false, all: true, people: all };
  }
  if (canViewOthersDay() && S.dayAs) { const p = people().find((x) => lc(x.email) === lc(S.dayAs)); if (p) return { person: p, self: false }; }
  return { person: meP(), self: true };
}
/** My work for a person, as they see it on My day (their own DevOps list when it's me). */
function workRowsOf(p) {
  const myEmail = lc((S.me && S.me.email) || "");
  try { return doNextRows({ person: p, self: !!myEmail && lc(p.email) === myEmail }); } catch (e) { return []; }
}
/** The number under My work › Active support for this person. Used by Assign cases (Max active), Staff performance and Workload. */
const activeSupportCount = (p) => workRowsOf(p).filter((r) => r.lane !== "dev").length;
function itemsOf(p, self) {
  if (self) return S.items;
  return devopsAll().filter((i) => lc(i.assignedEmail) === lc(p.email) || (!i.assignedEmail && ENGINE.samePerson(i.assignedName, p)));
}
/* reminders waiting on this person: my own come from DevOps notes; for someone else, from the reminders sent to them */
function remindersOf(p, self) {
  if (self) return new Map((S.myRem || []).filter((r) => !S.dismissed[r.key]).map((r) => [r.item.id, r]));
  return new Map((S.remlog || []).filter((e) => lc(e.email) === lc(p.email) && (e.status === "waiting" || e.status === "ignored")).map((e) => [e.itemId, { by: "you", entry: e }]));
}
/* ---------- My day colours: when a work item is Urgent (red), Soon (orange) or On track (green) ---------- */
const DAY_RULE_DEFS = [
  { k: "overdue", l: "DevOps item is past its due date", tone: "red" },
  { k: "reminder", l: "A reminder was sent about the DevOps item", tone: "orange" },
  { k: "caseClosed", l: "CRM case is closed, but its DevOps item is still open", tone: "orange" },
  { k: "doClosed", l: "All its DevOps items are closed, but the CRM case is still open", tone: "red" },
  { k: "withUs", l: "DevOps item is assigned to us, the support team (support needs to action it)", tone: "red" },
  { k: "dueSoon", l: "DevOps item is due within", days: 2, unit: "days", tone: "orange" },
  { k: "newCase", l: "New CRM case (first response), opened within", days: 1, unit: "days", tone: "red" },
  { k: "noUpdateLong", l: "No update for more than", days: "", unit: "days (leave empty to not use this)", tone: "red", optional: true },
  { k: "noUpdate", l: "No update for more than", days: 5, unit: "days", tone: "red" },
  { k: "waitingStale", l: "Waiting for development, but the client hasn't had an update on the CRM case for more than", days: 5, unit: "days (keep the client posted; never Urgent)", tone: "orange" },
  { k: "waiting", l: "CRM case is waiting for development (its open DevOps items are with the developers, not with the support team)", tone: "green" },
  { k: "other", l: "Everything else (work in progress)", tone: "green" },
];
const TONE_ORDER = { red: 0, orange: 1, green: 2 };
/** Is this DevOps item with the support team (assigned to someone on the team)? If not, it's with the developers. */
const doWithUs = (d) => !!d && supportPeople().some((p) => lc(d.assignedEmail) === lc(p.email) || (!d.assignedEmail && ENGINE.samePerson(d.assignedName, p)));   // the Development team doesn't count as "us"
/** One colour rule with the administrator's choices (tone, days) over the defaults. */
function dayRule(k) {
  const d = DAY_RULE_DEFS.find((x) => x.k === k) || {}, own = ((HUB.cfg && HUB.cfg.dayRules) || {})[k] || {};
  const T = HUB.cfg ? HUB.cfg.targets : ENGINE.DEFAULT_TARGETS;
  const def = d.days === "upd" ? Number(T.updateDays) || 3 : d.days;
  const days = own.days === undefined ? def : own.days === "" || own.days === null ? (d.optional ? "" : def) : Number(own.days);
  return { tone: ["red", "orange", "green"].includes(own.tone) ? own.tone : d.tone, days };
}
const dayRowSort = (a, b) => (TONE_ORDER[a.tone] - TONE_ORDER[b.tone]) || a.rank - b.rank || (new Date(a.age || 0) - new Date(b.age || 0));

function doNextRows(view = dayPerson()) {
  if (view.all) {
    // everyone's open work together, each row marked with whose it is
    const myEmail = lc((S.me && S.me.email) || "");
    const rows = [];
    view.people.forEach((p) => doNextRows({ person: p, self: !!myEmail && lc(p.email) === myEmail }).forEach((r) => rows.push({ ...r, owner: p.name || p.email })));
    return rows.sort(dayRowSort);
  }
  const me = view.person, T = HUB.cfg ? HUB.cfg.targets : ENGINE.DEFAULT_TARGETS, rows = [];
  const remOn = remindersOf(me, view.self);
  itemsOf(me, view.self).filter((i) => !isDoClosed(i)).forEach((i) => {
    const ck = i.crm ? caseKey(i.crm) : "", ci = ck ? caseInfo(ck) : null;
    // traffic light: red = urgent, orange = needs action soon, green = on track
    let rank = 6, tone = dayRule("other").tone, why = i.state ? `In progress (${i.state})` : "In progress";
    const dsr = dayRule("dueSoon"), nul = dayRule("noUpdateLong"), nu = dayRule("noUpdate");
    if (isOver(i)) { rank = 0; tone = dayRule("overdue").tone; why = `Overdue by ${plural(-dayDiff(i.due), "day")}`; }
    else if (remOn.has(i.id)) { rank = 1; tone = dayRule("reminder").tone; why = `Reminder from ${remOn.get(i.id).by || "your manager"}: please update`; }
    else if (ci && ci.closed) { rank = 2; tone = dayRule("caseClosed").tone; why = `Case ${ck} is closed – close this DevOps item`; }
    else if (doWithUs(i)) { rank = 2; tone = dayRule("withUs").tone; why = `DevOps ${i.id} is with support${i.state ? ` (${i.state})` : ""} – action needed`; }
    else if (i.due && dayDiff(i.due) <= (Number(dsr.days) || 0)) { rank = 3; tone = dsr.tone; why = dayDiff(i.due) === 0 ? "Due today" : `Due in ${plural(dayDiff(i.due), "day")}`; }
    else if (nul.days !== "" && i.changed && ageDays(i.changed) > Number(nul.days)) { rank = 4; tone = nul.tone; why = `No update in ${plural(ageDays(i.changed), "day")}`; }
    else if (i.changed && ageDays(i.changed) > Number(nu.days)) { rank = 4; tone = nu.tone; why = `No update in ${plural(ageDays(i.changed), "day")}`; }
    const flags = { overdue: isOver(i), reminder: remOn.has(i.id), closeDo: !!(ci && ci.closed) };
    if (flags.closeDo && rank < 2) why += ` · case ${ck} is closed`;
    rows.push({ lane: "support", kind: "do", ck, refs: refsOf({ devopsId: i.id }), id: i.id, nr: String(i.id), title: i.title, client: i.client || (ci && ci.client) || "", product: i.product || "", status: i.state, rank, tone, why, flags, url: i.url, action: "Update DevOps", age: i.changed });
  });
  casesOf(me).filter((c) => !c.closed).forEach((c) => {
    const ds = devopsOfCase(c.key).map(doById).filter(Boolean);
    const open = ds.filter((d) => !isDoClosed(d));
    let rank = 6, tone = dayRule("other").tone, why = "In progress", action = "Open case";
    const nc = dayRule("newCase"), nul = dayRule("noUpdateLong"), nu = dayRule("noUpdate");
    const withDev = open.length > 0 && open.every((d) => !doWithUs(d));   // every open DevOps item is with the developers
    const ws = dayRule("waitingStale");
    if (withDev) { rank = 5; tone = dayRule("waiting").tone; why = `Waiting for development: DevOps ${open.map((d) => `${d.id} (${d.state}${d.assignedName ? ", " + d.assignedName : ", not assigned yet"})`).join(", ")}`; action = "Keep the client posted";
      if (ws.days !== "" && c.modified && ageDays(c.modified) > Number(ws.days)) { tone = ws.tone === "red" ? "orange" : ws.tone; why = `Keep the client posted: no update on the case in ${plural(ageDays(c.modified), "day")} · ${why}`; } }
    else if (ds.length && !open.length) { rank = 2; tone = dayRule("doClosed").tone; why = `DevOps ${ds.map((d) => d.id).join(", ")} ${ds.length === 1 ? "is" : "are"} closed – close the case`; action = "Close case"; }
    else if (open.some(doWithUs)) { const us = open.filter(doWithUs); rank = 2; tone = dayRule("withUs").tone; why = `DevOps ${us.map((d) => `${d.id} (${d.state}${d.assignedName ? ", " + d.assignedName : ""})`).join(", ")} ${us.length === 1 ? "is" : "are"} with support – action needed`; }
    else if (c.created && ageDays(c.created) <= (Number(nc.days) || 0)) { rank = 3; tone = nc.tone; why = "New case – first response"; }
    else if (nul.days !== "" && c.modified && ageDays(c.modified) > Number(nul.days)) { rank = 4; tone = nul.tone; why = `No update in ${plural(ageDays(c.modified), "day")}`; }
    else if (c.modified && ageDays(c.modified) > Number(nu.days)) { rank = 4; tone = nu.tone; why = `No update in ${plural(ageDays(c.modified), "day")}`; }
    else if (open.length) { rank = 5; tone = dayRule("waiting").tone; why = `Waiting on DevOps ${open.map((d) => `${d.id} (${d.state})`).join(", ")}`; }
    const flags = { closeCase: ds.length > 0 && !open.length };
    rows.push({ lane: withDev ? "dev" : "support", kind: "case", key: c.key, nr: c.key, refs: refsOf({ caseKey: c.key }), title: c.subject || "(no subject)", client: c.client, product: c.product || (open[0] && open[0].product) || "", status: c.status, rank, tone, why, flags, url: caseUrl(c), action, age: c.modified || c.created });
  });
  // one work item per piece of work: a DevOps item and its CRM case, both this person's, show once (the card has both lines).
  // The one with the more urgent reason stays; on a tie, the case.
  const byCase = new Map(rows.filter((r) => r.kind === "case").map((r) => [String(r.key), r]));
  const drop = new Set();
  // linked either way: the DevOps item's Case Number, or the case's DevOps field (or a link the Hub made)
  const caseOfDo = (d) => [d.ck, ...((d.refs && d.refs.cases) || [])].map(String).find((k) => k && byCase.has(k));
  rows.filter((r) => r.kind === "do" && caseOfDo(r)).forEach((d) => {
    const c = byCase.get(caseOfDo(d));
    if (drop.has(c)) { drop.add(d); return; }                       // the case already went with another DevOps item: one card is enough
    const dWorse = TONE_ORDER[d.tone] < TONE_ORDER[c.tone] || (TONE_ORDER[d.tone] === TONE_ORDER[c.tone] && d.rank < c.rank);
    drop.add(dWorse ? c : d);
  });
  return rows.filter((r) => !drop.has(r)).sort(dayRowSort);
}
function dayTodos(view = dayPerson()) {
  if (!view.self) {                                                  // someone else's day: what the Hub knows, read-only
    const auto = autoTodosFor(view.person, false).map((t) => ({ type: "a", key: t.key, text: t.text, link: t.link, done: false, src: "Automatic: " + t.rule }));
    const rem = (S.remlog || []).filter((e) => lc(e.email) === lc(view.person.email) && e.status !== "gone" && Date.now() - new Date(e.at) < 14 * 86400000)
      .map((e) => ({ type: "r", key: e.id, text: `Update ${e.itemId ? `DevOps ${e.itemId}` : "the case"}${e.crm ? ` / CRM ${e.crm}` : ""}: ${e.title}`, link: e.url, done: e.status === "acted" || e.status === "late", src: `Reminder sent ${shortDT(e.at)} · ${e.status === "ignored" ? "ignored so far" : e.status === "waiting" ? "waiting" : "actioned"}` }));
    return [...auto, ...rem];
  }
  const manual = (S.todos || []).map((t) => ({ type: "m", key: String(t.id), text: t.text, link: t.link, done: !!t.done, src: t.source && t.source !== "auto" ? t.source : "Own" }));
  const rem = (typeof reminderTodos === "function" ? reminderTodos() : []).map((t) => ({ type: "r", key: t.key, text: t.text, link: t.link, done: !!S.dismissed[t.key] || t.done, src: `Reminder from ${t.by || "manager"}` }));
  const auto = HUB.autoTodos.map((t) => ({ type: "a", key: t.key, text: t.text, link: t.link, done: !!S.autoDone[t.key], src: "Automatic: " + t.rule }));
  return [...auto, ...rem, ...manual];
}
/** Issues: a problem a client reported, counted once whether it's a CRM case, a DevOps item, or both linked together. */
function dayIssues(rows) {
  const parent = new Map(), find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const node = (x) => { if (!parent.has(x)) parent.set(x, x); return x; }, join = (a, b) => { const ra = find(node(a)), rb = find(node(b)); if (ra !== rb) parent.set(ra, rb); };
  const own = (r) => (r.kind === "case" ? "c:" + r.nr : "d:" + r.id);
  rows.forEach((r) => {
    const me = node(own(r));
    (r.refs.cases || []).forEach((k) => join(me, "c:" + k));
    (r.refs.dos || []).forEach((id) => join(me, "d:" + id));
  });
  const groups = new Map();
  rows.forEach((r) => { const g = find(own(r)); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
  let both = 0, crmOnly = 0, doOnly = 0; const lead = new Set();
  groups.forEach((rs, g) => {
    const keys = [...parent.keys()].filter((x) => find(x) === g), hasC = keys.some((x) => x.startsWith("c:")), hasD = keys.some((x) => x.startsWith("d:"));
    if (hasC && hasD) both++; else if (hasC) crmOnly++; else doOnly++;
    lead.add(rs.slice().sort((a, b) => (a.kind === "case" ? 0 : 1) - (b.kind === "case" ? 0 : 1) || a.rank - b.rank)[0]);
  });
  return { total: groups.size, both, crmOnly, doOnly, lead };
}
function renderDay() {
  const view = dayPerson(), me = view.person;
  // Michael's "Show My day for" picker
  const asWrap = $("dayAs").closest("label"); if (asWrap) asWrap.hidden = !canViewOthersDay();
  if (canViewOthersDay()) {
    const opts = people().filter((p) => p.active !== false && lc(p.email) !== lc((S.me && S.me.email) || "")).sort((a, b) => String(a.name).localeCompare(b.name));
    $("dayAs").innerHTML = `<option value="">Me</option><option value="*" ${S.dayAs === "*" ? "selected" : ""}>Everyone</option>` + opts.map((p) => `<option value="${esc(p.email)}" ${lc(p.email) === lc(S.dayAs) ? "selected" : ""}>${esc(p.name || p.email)}${ENGINE.onLeave(p) ? " (on leave)" : ""}</option>`).join("");
    if (S.dayAs && S.dayAs !== "*" && !opts.some((p) => lc(p.email) === lc(S.dayAs))) { S.dayAs = ""; store.set("sh.dayAs", ""); }
  }
  $("dayViewing").hidden = view.self;
  if (view.all) $("dayViewing").innerHTML = `You're looking at <b>everyone's</b> open work (${view.people.length} people), with each person's name on their tickets. Read-only. <button type="button" class="btn2 small" id="dayBack" style="margin-left:6px">Back to my day</button>`;
  else if (!view.self) $("dayViewing").innerHTML = `You're looking at <b>${esc(me.name || me.email)}</b>'s day, as they see it. Read-only: their personal to-dos stay private on their own computer. <button type="button" class="btn2 small" id="dayBack" style="margin-left:8px">Back to my day</button>`;
  const now = new Date();
  $("dayDate").textContent = now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
  const h = now.getHours();
  $("dayHello").textContent = view.all ? "Everyone's day" : view.self ? `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}${me.name && me.name !== "You" ? ", " + me.name.split(" ")[0] : ""}` : `${me.name || me.email}'s day`;
  const rows = doNextRows(view);
  const first = rows.filter((r) => r.rank <= 3);
  const loading = connected() && !S.demo && !HUB.dataLoaded;
  const who = view.all ? "The team has" : view.self ? "You have" : `${esc((me.name || "They").split(" ")[0])} has`;
  $("daySub").innerHTML = loading && !rows.length ? "Loading work from DevOps and NetSuite…" : rows.length ? `${who} <b>${first.length} thing${first.length === 1 ? "" : "s"} to do first</b>.${view.self ? " Everything else can wait." : ""}` : connected() ? (view.self ? "Nothing open. Enjoy the quiet." : "Nothing open.") : "Sign in to see your work.";
  const myCases = rows.filter((r) => r.kind === "case").length, myDo = rows.filter((r) => r.kind === "do").length;
  const over = rows.filter((r) => r.flags.overdue).length;
  const closeCase = rows.filter((r) => r.flags.closeCase).length, closeDo = rows.filter((r) => r.flags.closeDo).length;
  const rem = rows.filter((r) => r.flags.reminder).length;
  const schedToday = view.self && S.sched ? (() => { const g = ENGINE.schedGroups(S.sched, Date.now()); return g.Overdue.length + g.Today.length; })() : 0;
  const iss = view.all ? dayIssues(rows) : null;
  $("dayTiles").innerHTML = [
    ...(iss ? [{ k: "issues", l: "Total issues", v: iss.total, s: `${iss.both} in CRM and DevOps · ${iss.crmOnly} CRM only · ${iss.doOnly} DevOps only`, cls: "issues" }] : []),
    { k: "", l: view.self ? "My open work" : "Open work", v: rows.length, s: `${rows.filter((r) => r.lane !== "dev").length} active support · ${rows.filter((r) => r.lane === "dev").length} with development` },
    { k: "first", l: "Do first", v: first.length, s: over ? `${over} overdue` : "Overdue, reminders, due soon", cls: over ? "bad" : first.length ? "warn" : "good" },
    { k: "closeCase", l: "Close the case", v: closeCase, s: "DevOps is closed, case still open", cls: closeCase ? "warn" : "good" },
    { k: "closeDo", l: "Close DevOps", v: closeDo, s: "Case is closed, DevOps still open", cls: closeDo ? "warn" : "good" },
    { k: "rem", l: view.self ? "Reminders for me" : "Reminders waiting", v: rem, s: rem ? (view.self ? "Please update these" : "Not actioned yet") : "None waiting", cls: rem ? "warn" : "good" },
    ...(view.self ? [{ k: "sched", l: "Scheduled today", v: schedToday, s: schedToday ? "Callbacks and follow-ups" : "Nothing scheduled", go: "sched" }] : []),
  ].map((t) => `<button type="button" class="tile ${t.cls || ""}" ${t.go ? `data-go="${t.go}"` : `data-dtile="${t.k}"`} aria-pressed="${S.dayTile === t.k && t.k !== ""}"><span class="l">${t.l}</span><span class="v">${t.v}</span><span class="s">${esc(t.s)}</span></button>`).join("");
  if (typeof dayUpNext === "function") $("dayNext").innerHTML = S.dayTile ? "" : dayUpNext(rows, view);
  $("dayUnassigned").innerHTML = "";                                // moved to its own section: Not assigned (below Schedule)
  if (typeof unasCount === "function") unasCount();
  $("dayPlan").hidden = !(view.self && typeof aiReady === "function" && aiReady() && rows.length);
  if (typeof AI !== "undefined") { $("dayPlan").textContent = AI.dayBusy ? "Planning…" : "Plan my day"; $("dayPlan").disabled = AI.dayBusy;
    $("dayAiOut").hidden = !AI.dayOut || !view.self; $("dayAiOut").innerHTML = AI.dayOut ? `<section class="panel aicard"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><h2>Suggested plan for today</h2><button type="button" class="btn2 small" id="dayAiClose">Close</button></div><div style="white-space:pre-line;line-height:1.6">${esc(AI.dayOut)}</div><span class="muted" style="font-size:12px">A suggestion from AI assist, based on your open work.</span></section>` : ""; }
  document.querySelectorAll("[data-dkind]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dkind === S.dayKind)));
  const q = lc($("dayQ").value);
  // lane (Active support / With development), status (Urgent / Soon / On track) and, on Everyone, the consultant
  if (S.dayOwner && !(view.all && rows.some((r) => r.owner === S.dayOwner))) S.dayOwner = "";
  const base = rows.filter((r) => (!S.dayOwner || r.owner === S.dayOwner) && (!S.dayKind || r.kind === S.dayKind) && (!q || lc([r.nr, ...r.refs.cases, ...r.refs.dos, r.title, r.client, r.product, r.owner || ""].join(" ")).includes(q)));
  if (typeof renderDayLanes === "function") renderDayLanes(rows, base, view);
  let list = base.filter((r) => (S.dayLane === "all" || r.lane === S.dayLane) && (!S.dayTones.length || S.dayTones.includes(r.tone)));
  if (S.dayTile === "first") list = list.filter((r) => r.rank <= 3);
  if (S.dayTile === "issues" && iss) list = list.filter((r) => iss.lead.has(r));      // one ticket per issue (the case, if there is one)
  if (S.dayTile === "closeCase") list = list.filter((r) => r.flags.closeCase);
  if (S.dayTile === "closeDo") list = list.filter((r) => r.flags.closeDo);
  if (S.dayTile === "rem") list = list.filter((r) => r.flags.reminder);
  // sort by the chosen column
  const sk = S.daySort.key, dir = S.daySort.dir;
  const sv = (r) => sk === "rank" ? r.rank : sk === "age" ? (r.age ? new Date(r.age).getTime() : null) : sk === "created" ? (typeof dayCreatedSort === "function" ? dayCreatedSort(r) : null) : sk === "crm" ? (r.refs.cases.length ? Number(r.refs.cases[0]) || r.refs.cases[0] : null) : sk === "do" ? (r.refs.dos.length ? r.refs.dos[0] : null) : sk === "nr" ? (r.kind === "case" ? 0 : 1e7) + Number(r.nr) : r[sk];
  list = [...list].sort((a, b) => {
    const x = sv(a), y = sv(b);
    if ((x === null || x === undefined || x === "") && (y === null || y === undefined || y === "")) return a.rank - b.rank;
    if (x === null || x === undefined || x === "") return 1;
    if (y === null || y === undefined || y === "") return -1;
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
    return c * dir || a.rank - b.rank || (new Date(a.age || 0) - new Date(b.age || 0));
  });
  { const ss = $("daySortSel"); if (ss) { const v = `${sk}:${dir}`; if (![...ss.options].some((o) => o.value === v)) { let c = ss.querySelector("option[data-custom]"); if (!c) { c = document.createElement("option"); c.dataset.custom = "1"; ss.appendChild(c); } c.value = v; c.textContent = "Sort: table column"; } ss.value = v; } }
  const COLS = [["rank", "Priority"], ["crm", "CRM nr"], ["do", "DevOps nr"], ["title", "Title"], ["client", "Client"], ["product", "Product"], ["status", "Status"], ["why", "Next step"], ["created", "Created"], ["age", "Last update"]];
  const PRI = { red: "Urgent", orange: "Soon", green: "On track" };
  document.querySelectorAll("[data-dmode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dmode === S.dayMode)));
  { const lg = document.querySelector("#vDay .legend"); if (lg) lg.hidden = S.dayMode !== "table"; }
  if (S.dayLane === "team" && typeof dayTeamCards === "function") $("dayList").innerHTML = dayTeamCards();
  else if (S.dayMode !== "table" && typeof dayCards === "function") $("dayList").innerHTML = dayCards(list, rows, loading);
  else {
  $("dayList").innerHTML = list.length ? `<div class="tablebox"><table class="daytable"><thead><tr>${COLS.map(([k, l]) => { const on = sk === k;
      return `<th aria-sort="${on ? (dir === 1 ? "ascending" : "descending") : "none"}"><button type="button" class="sortbtn" data-dsort="${k}" title="Sort by ${l}">${l}<span class="arrow" aria-hidden="true">${on ? (dir === 1 ? "▲" : "▼") : ""}</span></button></th>`; }).join("")}<th><span class="sr">Actions</span></th></tr></thead><tbody>
    ${list.slice(0, S.dayLimit).map((r) => `<tr class="pri-${r.tone}">
      <td class="nowrap"><span class="pri ${r.tone}"><span class="dot" aria-hidden="true"></span>${PRI[r.tone]}</span></td>
      <td class="nowrap">${refCrmCell(r.refs)}${r.kind === "case" ? ' <span class="kind case">Case</span>' : ""}</td>
      <td class="nowrap">${refDoCell(r.refs)}${r.kind === "do" ? ' <span class="kind do">DevOps</span>' : ""}</td>
      <td class="title" style="min-width:200px;font-weight:600">${typeof laneBadge === "function" ? laneBadge(r) + " " : ""}${r.owner ? `<span class="chip schedwho" style="margin-right:6px">${esc(r.owner)}</span>` : ""}${esc(r.title)}</td>
      <td>${esc(r.client || "—")}</td>
      <td class="proj">${esc(r.product || "—")}</td>
      <td class="proj">${esc(r.status || "")}</td>
      <td class="why-${r.tone}" style="min-width:180px;font-weight:600">${esc(r.why)}</td>
      <td class="nowrap">${(() => { const c = typeof dayCreatedOf === "function" ? dayCreatedOf(r) : {}; return [c.crm ? `<span style="display:block">CRM ${esc(dayDate(c.crm))}${dayTime(c.crm) ? " " + esc(dayTime(c.crm)) : ""}</span>` : "", c.devops ? `<span style="display:block" class="muted">DevOps ${esc(dayDate(c.devops))}${dayTime(c.devops) ? " " + esc(dayTime(c.devops)) : ""}</span>` : ""].join("") || "—"; })()}</td>
      <td class="nowrap muted">${r.age ? esc(ago(new Date(r.age))) : "—"}</td>
      <td class="nowrap"><span class="acts" style="display:flex;gap:6px"><button type="button" class="${r.tone !== "green" ? "btn" : "btn2"} small" data-insight-${r.kind === "case" ? "case" : "do"}="${esc(r.nr)}" data-wtab-open="${r.kind === "case" ? (r.flags.closeCase ? "overview" : "") : "devops"}" title="${esc(r.action)}">Work on it</button>${r.url ? `<button type="button" class="btn2 small" data-open="${esc(r.url)}" title="${esc(r.action)} in ${r.kind === "case" ? "NetSuite" : "DevOps"}">${r.kind === "case" ? "Open in NetSuite" : "Open DevOps"}</button>` : ""}<button type="button" class="btn2 small" data-sched-new data-case="${r.kind === "case" ? esc(r.nr) : ""}" data-do="${r.kind === "do" ? esc(r.nr) : ""}" data-client="${esc(r.client || "")}" title="Schedule a callback or follow-up" aria-label="Schedule a follow-up for ${esc(r.nr)}" ${view.self ? "" : "hidden"}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></button></span></td>
    </tr>`).join("")}</tbody></table></div>` : `<div class="empty" style="padding:24px 0">${rows.length ? "Nothing matches." : loading ? "Loading…" : "No open work right now."}</div>`;
  }
  // the search looks through everyone's open tickets too, not only my own work
  if (q && typeof daySearchAll === "function") { const h = daySearchAll(q); if (h) $("dayList").insertAdjacentHTML("afterbegin", h); }
  $("dayMore").hidden = list.length <= S.dayLimit;
  $("dayMore").textContent = `Show all ${list.length} items`;
  // scorecard
  { const kp = $("dayKpis") && $("dayKpis").closest("section"); if (kp) kp.hidden = !!view.all; const tp = $("dayTodos") && $("dayTodos").closest("section"); if (tp) tp.hidden = !!view.all; }
  if (view.all) { $("daySchedPanel").hidden = false; renderDaySched(view); return; }
  const k = ENGINE.computeKpisCfg(targetData(me), me, HUB.cfg && HUB.cfg.kpis);
  renderWeekStatus($("dayWeek"), ENGINE.weekStatus(personData(me), me));
  const OVERALL_WORDS = { "On track": "On target", "Needs attention": "Some targets need attention", "Off track": "Behind on targets" };
  $("dayOverall").innerHTML = `<span class="pill ${k.overall === "On track" ? "ok" : k.overall === "Off track" ? "bad" : "warn"}">${OVERALL_WORDS[k.overall] || k.overall}</span>`;
  const unitOf = (u, v) => (u === "d" ? " days" : u === "h" ? "" : u || "");
  const hm = (h) => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? " " + String(m % 60).padStart(2, "0") + " min" : ""}`; };
  const aim = (r) => r.target === null || r.target === undefined ? esc(r.s)
    : r.unit === "h" ? `Aim: under ${r.target} working hours`
    : (() => { const u = r.unit === "%" ? "%" : r.unit === "d" ? " days" : ""; return `Aim: ${r.better === "high" ? `${r.target}${u} or more` : r.target === 0 ? "none" : r.strict ? `fewer than ${r.target}${u}` : `no more than ${r.target}${u}`}`; })();
  // reminders: ✓ attended to, ✗ ignored (last 30 days), as on Staff performance
  const remTally = (() => { const now = Date.now(), xs = (targetData(me).reminders || []).filter((y) => y.at && now - new Date(y.at) <= 30 * 864e5 && y.status !== "gone" && y.status !== "waiting");
    const acted = xs.filter((y) => y.status === "acted" || y.status === "late").length;
    return ` <span class="dprem" style="font-weight:400;white-space:nowrap"><span title="Attended to (last 30 days)">✓ ${acted}</span> <span class="${xs.length - acted ? "ign" : "muted"}" title="Ignored (last 30 days)">✗ ${xs.length - acted}</span></span>`; })();
  $("dayKpis").innerHTML = k.rows.map((r) => `<span title="${esc(r.s)}">${esc(r.l)}<span class="muted" style="display:block;font-size:12px">${aim(r)}${r.note ? ` · ${esc(r.note)}` : ""}</span></span><span class="st ${r.status}">${r.value === null || r.value === undefined ? "–" : r.unit === "h" ? hm(r.value) : r.value + unitOf(r.unit, r.value)}${r.k === "reminderPct" ? remTally : ""}</span>`).join("");
  // to-dos
  const td = dayTodos(view), open = td.filter((t) => !t.done), done = td.filter((t) => t.done).slice(0, 3);
  $("dayTodoForm").hidden = !view.self;
  $("daySchedPanel").hidden = false;
  $("daySchedH").textContent = view.self ? "Today's schedule" : `${(me.name || "Their").split(" ")[0]}'s schedule today`;
  renderDaySched(view);
  $("dayTodoH").textContent = view.self ? "My to-do list" : `${(me.name || "Their").split(" ")[0]}'s to-dos`;
  $("dayKpiH").textContent = view.self ? "My targets" : `${(me.name || "Their").split(" ")[0]}'s targets`;
  $("dayTodos").innerHTML = [...open, ...done].map((t) => `<label style="display:flex;gap:10px;align-items:flex-start;font-size:14px;${t.done ? "color:var(--muted)" : ""}">
      <input type="checkbox" class="cb" data-dtodo="${t.type}:${esc(t.key)}" ${t.done ? "checked" : ""} ${view.self ? "" : "disabled"} style="margin-top:2px">
      <span style="display:flex;flex-direction:column;gap:2px;min-width:0"><span style="${t.done ? "text-decoration:line-through" : ""}">${esc(t.text)}${t.link && safeUrl(t.link) ? ` <a href="${esc(safeUrl(t.link))}" target="_blank" rel="noopener">Open</a>` : ""}</span><span class="muted" style="font-size:12px">${esc(t.src)}</span></span></label>`).join("") || '<span class="muted">Nothing on your list.</span>';
}
S.daySort = store.get("sh.daySort", { key: "rank", dir: 1 });
$("vDay").addEventListener("click", (e) => {
  const so = e.target.closest("[data-dsort]");
  if (so) { const k = so.dataset.dsort; S.daySort = S.daySort.key === k ? { key: k, dir: -S.daySort.dir } : { key: k, dir: 1 }; store.set("sh.daySort", S.daySort); renderDay(); return; }
  const t = e.target.closest("[data-dtile]"); if (t) { S.dayTile = S.dayTile === t.dataset.dtile ? "" : t.dataset.dtile; renderDay(); return; }
  const k = e.target.closest("[data-dkind]"); if (k) { S.dayKind = k.dataset.dkind; renderDay(); return; }
  if (e.target.closest("#dayMore")) { S.dayLimit = 1000; renderDay(); }
});
// search: redraw once typing pauses (not on every key)
{ let t = 0; $("dayQ").addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => renderDay(), 180); }); }
$("daySortSel").addEventListener("change", (e) => { const [key, d] = e.target.value.split(":"); S.daySort = { key, dir: Number(d) || 1 }; store.set("sh.daySort", S.daySort); renderDay(); });
$("dayAs").addEventListener("change", () => { S.dayAs = $("dayAs").value; store.set("sh.dayAs", S.dayAs); S.dayTile = ""; busyThen(renderDay); });
$("dayViewing").addEventListener("click", (e) => { if (e.target.closest("#dayBack")) { S.dayAs = ""; S.dayTile = ""; store.set("sh.dayAs", ""); renderDay(); } });
$("dayTodos").addEventListener("change", (e) => {
  const c = e.target.closest("[data-dtodo]"); if (!c) return;
  const [type, ...rest] = c.dataset.dtodo.split(":"), key = rest.join(":");
  if (type === "m") { const t = S.todos.find((x) => String(x.id) === key); if (t) { t.done = c.checked; store.set("sh.todos", S.todos); } }
  else if (type === "r") { if (c.checked) S.dismissed[key] = true; else delete S.dismissed[key]; store.set("sh.dismissed", S.dismissed); }
  else if (type === "a") { if (c.checked) S.autoDone[key] = new Date().toISOString(); else delete S.autoDone[key]; store.set("sh.autoDone", S.autoDone); }
  renderDay();
});
$("dayTodoForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("dayTodoText").value.trim(); if (!text) return;
  S.todos.push({ id: Date.now(), text, link: "", due: "", source: "Own", done: false, created: Date.now() });
  store.set("sh.todos", S.todos); $("dayTodoText").value = ""; renderDay();
});
document.addEventListener("click", (e) => {
  const o = e.target.closest("[data-open]"); if (o) { openLink(o.dataset.open); return; }
  const c = e.target.closest("[data-insight-case]"); if (c) { (typeof openWork === "function" ? openWork : openInsight)({ caseKey: c.dataset.insightCase, tab: c.dataset.wtabOpen }); return; }
  const d = e.target.closest("[data-insight-do]"); if (d) { (typeof openWork === "function" ? openWork : openInsight)({ devopsId: Number(d.dataset.insightDo), tab: d.dataset.wtabOpen }); }
});

/* ---------- how long the last DevOps refresh took (Settings › Connections & data) ---------- */
function renderRefreshTimes() {
  const host = $("vAdmin"); if (!host) return;
  let box = $("rtPanel");
  if (!box) { host.insertAdjacentHTML("afterbegin", '<section class="panel" id="rtPanel"></section>'); box = $("rtPanel"); }
  const r = S.refreshTimes, st = (r && r.steps) || {};
  const rows = Object.entries(st).filter(([k]) => k !== "total").sort((a, b) => b[1] - a[1]);
  const sec = (ms) => (ms >= 1000 ? (ms / 1000).toFixed(1) + " s" : ms + " ms");
  box.innerHTML = `<h2>How long the last refresh took</h2>${!r ? '<div class="muted">No refresh yet. Click Refresh at the top.</div>' : `<div class="help" style="margin-top:0">${esc(dfmt(r.at))}: the screen was up to date after <b>${sec(st.total || 0)}</b>. Lookups marked "after" ran in the background.</div>
    <div class="tablebox"><table><thead><tr><th>Step</th><th>Time</th></tr></thead><tbody>${rows.map(([k, v]) => `<tr><td>${esc(k)}${/point to|titles/.test(k) ? ' <span class="muted">(after)</span>' : ""}</td><td class="nowrap">${sec(v)}</td></tr>`).join("")}</tbody></table></div>`}`;
}

/* ---------- Performance (admin) ---------- */
function renderPerf() {
  const list = people().filter((p) => p.active !== false && p.role !== "admin" || (p.active !== false && casesOf(p).length + personData(p).devops.length > 0));
  const res = list.map((p) => ({ p, k: ENGINE.computeKpisCfg(targetData(p), p, HUB.cfg.kpis) }));
  const n = (s) => res.filter((r) => r.k.overall === s).length;
  $("pfTiles").innerHTML = [
    { l: "On track", v: n("On track"), s: "Meeting their targets", cls: "good" },
    { l: "Needs attention", v: n("Needs attention"), s: "Close to missing targets", cls: n("Needs attention") ? "warn" : "" },
    { l: "Off track", v: n("Off track"), s: "Missing two or more targets", cls: n("Off track") ? "bad" : "" },
    { l: "Team open work", v: res.reduce((a, r) => a + (Number(r.k.values.open) || 0), 0), s: "Cases + DevOps items" },
  ].map((t) => `<div class="tile ${t.cls}" style="cursor:default"><span class="l">${t.l}</span><span class="v">${t.v}</span><span class="s">${t.s}</span></div>`).join("");
  $("pfLive").textContent = `Live · ${S.nsLive ? "NetSuite live" : S.crmData ? "NetSuite " + ago(new Date(S.crmData.importedAt)) : "no NetSuite data"} · DevOps ${S.demo ? "sample" : "refreshes automatically"}`;
  const defs = (res[0] && res[0].k.rows) || [];
  res.forEach((r) => { r.w = ENGINE.weekStatus(personData(r.p), r.p); });
  const wk = res[0] ? weekLabel(res[0].w) : weekLabel(ENGINE.weekRange());
  $("pfHead").innerHTML = `<tr><th rowspan="2">Consultant</th><th rowspan="2">Overall</th><th colspan="4" class="pfwk">This week <span class="muted" style="font-weight:400">${esc(wk)}</span></th>${defs.map((d) => `<th rowspan="2" title="${esc(d.s)}">${esc(d.l)}</th>`).join("")}<th rowspan="2"></th></tr>
    <tr><th class="pfwk" title="Given to them through the Hub this week, plus their cases opened this week">Cases assigned</th><th class="pfwk">Days on leave</th><th class="pfwk">Cases closed</th><th class="pfwk">DevOps closed</th></tr>`;
  const order = { "Off track": 0, "Needs attention": 1, "On track": 2 };
  $("pfRows").innerHTML = res.sort((a, b) => order[a.k.overall] - order[b.k.overall] || String(a.p.name).localeCompare(b.p.name)).map(({ p, k, w }) => `<tr>
      <td><b>${esc(p.name)}</b>${ENGINE.onLeave(p) ? ' <span class="badge b-amber">On leave</span>' : ""}<span class="muted" style="display:block;font-size:12px">${esc(ENGINE.listOf(p.products).join(", ") || "No products set")}</span></td>
      <td><span class="pill ${k.overall === "On track" ? "ok" : k.overall === "Off track" ? "bad" : "warn"}">${k.overall}</span></td>
      ${[w.assigned, fmtDays(w.leaveDays), w.casesClosed, w.devopsClosed].map((v) => `<td class="pfwk nowrap">${v === null || v === undefined ? "–" : v}</td>`).join("")}
      ${k.rows.map((r) => `<td class="kc ${r.status}">${r.value === null || r.value === undefined ? "–" : r.value + (r.unit || "")}<span class="muted" style="display:block;font-weight:400;font-size:11.5px">${r.target !== null && r.target !== undefined ? (r.better === "high" ? "≥ " : "≤ ") + r.target + (r.unit || "") : ""}</span></td>`).join("")}
      <td><button class="btn2 small" type="button" data-perf-person="${esc(p.email)}">View work</button></td></tr>`).join("") || `<tr><td colspan="${defs.length + 7}" class="empty">Add your team under Settings › People &amp; access.</td></tr>`;

}
$("vPerf").addEventListener("click", (e) => {
  const b = e.target.closest("[data-perf-person]"); if (!b) return;
  S.personFilter = new Set([lc(b.dataset.perfPerson)]); show("team");
});

/* ---------- Auto-allocation ---------- */
/* ---------- Link check ---------- */
function renderLinks() {
  const L = HUB.links, pr = ((L && L.problems) || []).filter((p) => p.kind !== "inSubject" && p.kind !== "subjectConflict");
  const linked = L ? [...L.byCase.keys()].filter((k) => tabCrm() && tabCrm().rows[k]).length : 0;
  const n = (k) => pr.filter((p) => p.kind === k).length;
  $("lkTiles").innerHTML = [
    { l: "Cases with DevOps", v: linked, s: "Linked from either side" },
    { l: "Conflicts", v: n("conflict"), s: "The two systems name different items", cls: n("conflict") ? "bad" : "" },
    { l: "Missing on DevOps", v: n("missingOnDevops"), s: "Case lists it, DevOps item has no case nr", cls: n("missingOnDevops") ? "warn" : "" },
    { l: "Missing on the case", v: n("missingOnCase"), s: "DevOps names the case, case doesn't list it", cls: n("missingOnCase") ? "warn" : "" },
  ].map((t) => `<div class="tile ${t.cls || ""}" style="cursor:default"><span class="l">${t.l}</span><span class="v">${t.v}</span><span class="s">${t.s}</span></div>`).join("");
  const field = crmFieldList()[0] || "";
  $("lkRows").innerHTML = pr.map((p) => `<tr>
      <td class="nowrap"><span class="refone">${refNum("crm", p.caseKey)}${ownerSub(caseOwner(p.caseKey))}</span></td>
      <td class="nowrap"><span class="refone">${refNum("do", p.devopsId)}${ownerSub(doOwner(p.devopsId))}</span></td>
      <td>${esc(p.text)}</td>
      <td class="nowrap">${p.kind === "missingOnDevops" ? (field && !S.demo ? `<button class="btn small" type="button" data-fixdo="${p.devopsId}" data-case="${esc(p.caseKey)}">Add case nr to DevOps</button>` : '<span class="muted" style="font-size:12px">No Case Number field found in DevOps</span>')
        : `<button class="btn2 small" type="button" data-open="${esc(caseUrl(caseInfo(p.caseKey)) || "")}" ${caseUrl(caseInfo(p.caseKey)) ? "" : "disabled title=\"Set the NetSuite connector link first\""}>Open case in NetSuite</button>`}</td></tr>`).join("")
    || `<tr><td colspan="4" class="empty">${tabCrm() ? "Every link matches in both systems." : "No NetSuite cases yet. Click Go live under Cases."}</td></tr>`;
  if (typeof renderAlPanel === "function") renderAlPanel();
}
/** Write the case number into a DevOps item of any type. Each type can keep it in its own field, so try the case number fields in turn. */
async function setCaseNrOnDevops(id, k) {
  const it = doById(id);
  const fields = crmFieldList();
  if (S.demo) { [...(S.items || []), ...(S.team || []), ...(S.linked || []), ...(S.closed || [])].forEach((x) => { if (x && Number(x.id) === Number(id)) x.crm = String(k); }); return fields[0] || "Custom.CaseNumber"; }
  if (!fields.length) throw new Error("No case number field was found in DevOps. Add its name under Settings › Connections & data.");
  // the field this item already uses (or its type is known to use) first
  const typeKey = it && it.project && it.type ? `${it.project}|${it.type}` : "";
  const known = (HUB.caseFieldByType || (HUB.caseFieldByType = store.get("sh.caseFieldByType", {})))[typeKey];
  const order = [...new Set([known, ...fields].filter(Boolean))];
  let last = null;
  for (const f of order) {
    try {
      await ado(`_apis/wit/workitems/${Number(id)}?api-version=${API}`, { method: "PATCH", headers: { "Content-Type": "application/json-patch+json" }, body: JSON.stringify([{ op: "add", path: "/fields/" + f, value: String(k) }]) });
      if (typeKey) { HUB.caseFieldByType[typeKey] = f; store.set("sh.caseFieldByType", HUB.caseFieldByType); }
      if (it) it.crm = String(k);
      return f;
    } catch (e) { last = e; if (!/TF51535|cannot find field|field.*(does not exist|not found|isn't|is not)|not.*valid field|VS403691|TF401326/i.test(e.message)) throw e; }
  }
  throw new Error(`DevOps ${id}${it && it.type ? ` (a ${it.type})` : ""} has none of the case number fields (${order.join(", ")}). ${last ? last.message : ""}`.trim());
}
$("vLinks").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-fixdo]"); if (!b) return;
  const id = Number(b.dataset.fixdo), k = b.dataset.case;
  if (!confirm(`Write case number ${k} into DevOps ${id}? This changes the DevOps item (recorded under your name).`)) return;
  try {
    await setCaseNrOnDevops(id, k);
    banner("info", `DevOps ${id} now has case number ${esc(k)}.`); refresh();
  } catch (x) { banner("err", "Couldn't update DevOps: " + esc(x.message)); }
});

/* ---------- Insights panel ---------- */
let inSeq = 0;
async function openInsight({ caseKey: k, devopsId }) {
  hubPrepare();
  const seq = ++inSeq;
  let ci = k ? caseInfo(String(k)) : null;
  let ids = k ? devopsOfCase(String(k)) : [Number(devopsId)];
  if (!k && devopsId) { const ks = casesOfDevops(devopsId); if (ks.length) { ci = caseInfo(ks[0]); ids = [...new Set([Number(devopsId), ...devopsOfCase(ks[0])])]; } }
  const dos = ids.map(doById).filter(Boolean);
  const d0 = dos.find((d) => d.id === Number(devopsId));
  $("inKind").textContent = ci ? `Case ${ci.key}${ci.nsId ? "" : ""}` : `DevOps ${devopsId}`;
  $("inH").textContent = ci ? (ci.subject || "(no subject)") : (d0 ? d0.title : `DevOps ${devopsId}`);
  $("inMeta").textContent = ci ? [ci.status, ci.client, ci.product, ci.assigned && "with " + ci.assigned].filter(Boolean).join(" · ") : d0 ? [d0.state, d0.client, d0.product, d0.assignedName && "with " + d0.assignedName].filter(Boolean).join(" · ") : "";
  const chips = [
    ...(ci ? [`<button class="btn2 small" type="button" data-open="${esc(caseUrl(ci))}" ${caseUrl(ci) ? "" : "disabled"}>Open case ${esc(ci.key)} in NetSuite</button>`] : []),
    ...ids.map((id) => { const d = doById(id); return `<button class="btn2 small" type="button" data-open="${esc(d ? d.url : `https://dev.azure.com/${encodeURIComponent(S.org)}/_workitems/edit/${id}`)}">DevOps ${id}${d ? ` · ${esc(d.state)}` : ""}</button>`; }),
  ];
  chips.push(`<button class="btn small" type="button" data-sched-new data-case="${ci ? esc(ci.key) : ""}" data-do="${!ci && devopsId ? Number(devopsId) : ""}" data-client="${esc((ci && ci.client) || (d0 && d0.client) || "")}">Schedule a follow-up</button>`);
  $("inLinks").innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:6px">${chips.join("")}</div>` + (ci && !ids.length ? '<p class="muted" style="margin:8px 0 0;font-size:13px">No DevOps item is linked to this case.</p>' : "");
  const caseFacts = ci ? { status: ci.status, closed: ci.closed, created: ci.created, modified: ci.modified, client: ci.client } : null;
  const devFacts = dos.map((d) => ({ id: d.id, state: d.state, closed: isDoClosed(d), changed: d.changed, assignedName: d.assignedName }));
  const paint = (events) => {
    if (seq !== inSeq) return;
    const s = ENGINE.summarise(caseFacts, devFacts, events, Date.now(), HUB.cfg && HUB.cfg.targets);
    $("inSummary").innerHTML = s.lines.map((l) => `<div class="sumline ${l.tone}"><span class="ic" aria-hidden="true"></span><span>${esc(l.text)}</span></div>`).join("");
    $("inNext").hidden = !s.next; $("inNext").textContent = s.next ? "Next step: " + s.next : "";
    $("inTimeline").innerHTML = events.sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 80).map((e) => `<li><span class="when">${esc(shortDT(e.at))}</span><span><span class="src ${e.source === "NetSuite" ? "ns" : "do"}">${e.source === "NetSuite" ? "NetSuite" : "DevOps " + (e.ref || "")}</span>${esc(e.text)}</span></li>`).join("") || '<li><span></span><span class="muted">No history loaded yet.</span></li>';
  };
  paint([]);
  if (!$("insight").open) $("insight").showModal();
  $("inTlState").textContent = "Loading…";
  const events = [];
  const notes = [];
  if (S.demo) events.push(...demoTimeline(ci, dos));
  else {
    await Promise.all(dos.slice(0, 5).map(async (d) => {
      try {
        const u = await ado(`_apis/wit/workItems/${d.id}/updates?api-version=${API}`);
        (u.value || []).forEach((v) => {
          const f = v.fields || {}, at = (f["System.ChangedDate"] && f["System.ChangedDate"].newValue) || v.revisedDate, by = v.revisedBy ? v.revisedBy.displayName : "";
          if (f["System.State"] && f["System.State"].newValue) events.push({ at, source: "DevOps", ref: d.id, kind: "state", text: `${f["System.State"].oldValue ? `${f["System.State"].oldValue} → ` : "Created as "}${f["System.State"].newValue}${by ? ` (${by})` : ""}` });
          if (f["System.AssignedTo"] && f["System.AssignedTo"].newValue) events.push({ at, source: "DevOps", ref: d.id, kind: "assigned", text: `Assigned to ${f["System.AssignedTo"].newValue.displayName || f["System.AssignedTo"].newValue}${by ? ` by ${by}` : ""}` });
        });
      } catch (x) { notes.push(`DevOps ${d.id} history couldn't be read.`); }
      try {
        const c = await ado(`${encodeURIComponent(d.project)}/_apis/wit/workItems/${d.id}/comments?api-version=${COMMENTS_API}&$top=20`);
        (c.comments || []).forEach((m) => events.push({ at: m.createdDate, source: "DevOps", ref: d.id, kind: "comment", text: `${m.createdBy ? m.createdBy.displayName + ": " : ""}${fieldValue(m.text).replace(/\s+/g, " ").slice(0, 220)}` }));
      } catch (x) { /* comments are optional */ }
    }));
    if (ci) {
      if (ci.nsId && S.nsWin && !S.nsWin.closed) {
        try {
          const h = await nsRequest("caseHistory", { caseId: ci.nsId });
          (h.messages || []).filter((m) => m.date).forEach((m) => events.push({ at: m.date, source: "NetSuite", kind: m.incoming === true ? "message-in" : m.incoming === false ? "message-out" : "message", text: `${m.incoming === true ? "Email from " : m.incoming === false ? "Email sent by " : "Email · "}${m.author || "?"}: ${m.subject || ""}${m.excerpt ? ` – “${m.excerpt}”` : ""}` }));
          (h.changes || []).filter((n) => n.date).forEach((n) => events.push({ at: n.date, source: "NetSuite", kind: "status", text: `${n.field}: ${n.from ? n.from + " → " : ""}${n.to}${n.by ? ` (${n.by})` : ""}` }));
          if (h.error) notes.push("Some NetSuite history couldn't be read (" + h.error + ").");
        } catch (x) { notes.push(x.message === "timeout" ? "NetSuite didn't answer in time. Try again." : "Update the AHT Support Hub Connector in NetSuite to see emails and status changes here."); }
      } else notes.push(ci.nsId ? "Open the live NetSuite window (Account › NetSuite CRM › Go live) to include emails and status changes from NetSuite." : "Update the AHT Support Hub Connector in NetSuite to see emails and status changes here.");
    }
  }
  if (seq !== inSeq) return;
  $("inTlState").textContent = notes.join(" ");
  paint(events);
}
$("inClose").addEventListener("click", () => $("insight").close());
$("insight").addEventListener("click", (e) => { if (e.target === $("insight")) $("insight").close(); });
function demoTimeline(ci, dos) {
  const h = (n) => new Date(Date.now() - n * 3600000).toISOString();
  const ev = [];
  if (ci) {
    ev.push({ at: h(24 * 9), source: "NetSuite", kind: "status", text: "Status: Not Started → In Progress (Lerato M.)" });
    ev.push({ at: h(24 * 8), source: "NetSuite", kind: "message-out", text: "Email to client by Lerato M.: We are investigating – “Thanks for reporting this, we've logged it with our developers.”" });
    ev.push({ at: h(30), source: "NetSuite", kind: "message-in", text: "Email from client: Any news? – “Our month-end is on Friday, is there an update?”" });
  }
  dos.forEach((d, i) => {
    ev.push({ at: h(24 * 7 - i), source: "DevOps", ref: d.id, kind: "state", text: "Created as New (Lerato M.)" });
    if (d.state !== "New") ev.push({ at: h(24 * 4 - i), source: "DevOps", ref: d.id, kind: "state", text: `New → ${d.state} (Dev team)` });
    ev.push({ at: h(20 - i), source: "DevOps", ref: d.id, kind: "comment", text: "Dev team: Fix is in testing, should be ready this week." });
  });
  return ev;
}

/* ---------- NetSuite requests through the live connector window ---------- */
const NSQ = new Map(); let nsSeq = 0;
const nsTarget = () => { if (typeof NSCAP !== "undefined" && NSCAP.origin) return NSCAP.origin; try { return new URL(S.nsUrl).origin; } catch (e) { return ""; } };
function nsRequest(action, params, timeout = 20000, reqId) {
  return new Promise((resolve, reject) => {
    if (!S.nsWin || S.nsWin.closed) { reject(new Error("not live")); return; }
    const target = nsTarget();
    if (!target) { reject(new Error("The NetSuite connector link isn't set.")); return; }
    reqId = reqId || "q" + (++nsSeq) + Date.now();
    NSQ.set(reqId, { resolve, reject });
    try { S.nsWin.postMessage({ source: "aht-support-hub-dashboard", type: "request", action, params, reqId }, target); }
    catch (e) { NSQ.delete(reqId); reject(e); return; }
    setTimeout(() => { if (NSQ.has(reqId)) { NSQ.delete(reqId); reject(new Error("timeout")); } }, timeout);
  });
}
window.addEventListener("message", (e) => {
  let host = ""; try { host = new URL(e.origin).hostname; } catch (x) { return; }
  if (!/(^|\.)netsuite\.com$/i.test(host)) return;
  const d = e.data;
  if (!d || d.source !== "aht-support-hub" || d.type !== "response" || !NSQ.has(d.reqId)) return;
  const q = NSQ.get(d.reqId); NSQ.delete(d.reqId);
  if (d.error) q.reject(new Error(d.error)); else q.resolve(d.data || {});
});

/* ---------- Automation ---------- */
S.autoLog = store.get("sh.autoLog", []);
function hubLog(rule, text) {
  S.autoLog.push({ at: new Date().toISOString(), rule, text });
  S.autoLog = S.autoLog.slice(-200); store.set("sh.autoLog", S.autoLog);
}
const ruleOn = (id) => { const r = HUB.cfg && HUB.cfg.rules.find((x) => x.id === id); return r && r.mode !== "off" ? r : null; };
/* The automatic to-dos the rules create for one person (their own cases and DevOps items). */
function autoTodosFor(p, self) { return []; }            // the old automatic to-dos were replaced by the administrator's own automations
function runAutomation() {
  if (!HUB.cfg || !connected()) return;
  hubPrepare();
  HUB.autoTodos = [];
  if (isAdmin()) {                                              // Assign screen: who should take each unassigned case
    if (typeof assignTick === "function") setTimeout(assignTick, 0);
  }
  HUB.lastRun = new Date().toISOString();
  if (typeof autoTick === "function") setTimeout(autoTick, 0);
  if (typeof asWatchTick === "function") setTimeout(asWatchTick, 0);   // a Teams message for each new case on someone's name
}
function renderAuto() {
  const rules = HUB.draftRules || (HUB.draftRules = JSON.parse(JSON.stringify(HUB.cfg.rules)));
  const label = { off: "Off", suggest: "Suggest", auto: "Automatic" };
  $("auRules").innerHTML = rules.map((r, i) => r.id === "teamsRemind" && typeof tmCard === "function" ? tmCard(r, i) : `<div class="rule ${r.mode === "off" ? "off" : ""}">
      <div class="head"><h3 style="margin:0;font-size:15.5px">${esc(r.name)}</h3>
        <div class="seg" role="group" aria-label="Mode for ${esc(r.name)}">${r.modes.map((m) => `<button type="button" data-rule="${i}" data-mode="${m}" aria-pressed="${r.mode === m}" ${m === "auto" && r.needsWrite ? 'title="Needs NetSuite write – acts as Suggest until then"' : ""}>${label[m]}</button>`).join("")}</div></div>
      <div class="ww"><b>When</b><span>${esc(r.when)}</span><b>Why</b><span>${esc(r.why)}</span></div>
      ${Object.keys(r.params || {}).length ? `<div style="display:flex;flex-wrap:wrap;gap:10px">${Object.entries(r.params).map(([k, v]) => `<label class="field" style="min-width:140px;flex:1 1 140px;font-size:12.5px">${esc(PARAM_LABEL[k] || k)}<input class="inp small" data-rparam="${i}" data-k="${esc(k)}" value="${esc(v)}"></label>`).join("")}</div>` : ""}
      ${r.needsWrite ? '<span class="badge b-amber" style="align-self:flex-start">Needs NetSuite write for Automatic – coming next</span>' : ""}
      ${r.link ? `<button type="button" class="btn2 small" style="align-self:flex-start" data-go="${r.link}">Open the per-person reminders</button>` : ""}
    </div>`).join("");
  if (typeof renderAutomations === "function") renderAutomations();
}
const PARAM_LABEL = { queueNames: "Treat these 'Assigned To' names as unassigned", product: "Weight: product skill", clientType: "Weight: client type", strategic: "Weight: strategic client", continuity: "Weight: already helping this client", workload: "Weight: has room", days: "Days without update", caseDays: "Days open before escalating" };
$("vAuto").addEventListener("click", (e) => {
  const b = e.target.closest("[data-rule]"); if (!b) return;
  HUB.draftRules[Number(b.dataset.rule)].mode = b.dataset.mode; HUB.draftDirty = true; renderAuto();
});
$("vAuto").addEventListener("input", (e) => {
  const f = e.target.closest("[data-rparam]"); if (!f) return;
  HUB.draftRules[Number(f.dataset.rparam)].params[f.dataset.k] = f.value; HUB.draftDirty = true;
});
$("auSave").addEventListener("click", async () => {
  const next = { ...HUB.cfg, rules: HUB.draftRules };
  try { const where = await saveCfg(next, "automation rules"); HUB.draftRules = null; HUB.draftDirty = false; runAutomation(); if (typeof tmPaint === "function") tmPaint(); banner("info", where === "local" ? "Saved on this computer." : "Rules saved (sample)."); renderAuto(); }
  catch (x) { banner("err", esc(x.message)); }
});


/* ---------- People & access, targets, clients ---------- */
const TARGET_LABEL = { updateDays: ["Update within (days)", "An item counts as 'no recent update' after this"], maxOverdue: ["Overdue items allowed", "Per person"], maxStale: ["Items without update allowed", "Per person"], maxReadyToClose: ["Ready-to-close cases allowed", "Cases left open after DevOps is closed"], closePerWeek: ["Cases closed per week", "Minimum"], maxAvgAge: ["Average case age (days)", "Maximum"], reminderPct: ["Reminders actioned (%)", "Minimum"] };
function renderAccess() {
  const c = HUB.cfg;
  if (!HUB.draft) HUB.draft = JSON.parse(JSON.stringify({ people: c.people, targets: c.targets, clientTypes: c.clientTypes, kpis: c.kpis, dayRules: c.dayRules || {}, clientRules: c.clientRules || [], ns: c.netsuite.connectorUrl || S.nsUrl || "" }));
  const D = HUB.draft;
  $("cfgPanel").innerHTML = S.demo ? '<h2>Settings</h2><div class="help">Sample mode: changes here aren\'t saved.</div>'
    : HOST.on ? `<h2>Settings for everyone</h2><div class="help">These settings are kept on the server and used by everyone who signs in${c.updatedBy ? ` · last saved by ${esc(c.updatedBy)} ${c.updatedAt ? esc(ago(new Date(c.updatedAt))) : ""}` : ""}. Each person's DevOps sign-in, NetSuite link and to-dos stay on their own computer.</div>
      <details id="auditBox" style="margin-top:10px"><summary style="cursor:pointer;font-weight:600">Change log: who changed what</summary><div id="auditList" class="muted" style="margin-top:8px">Loading…</div></details>`
    : `<h2>Settings on this computer</h2><div class="help">These settings are saved in this browser${c.updatedBy ? ` · last saved by ${esc(c.updatedBy)} ${c.updatedAt ? esc(ago(new Date(c.updatedAt))) : ""}` : ""}. Staff use the Hub with their own email address, DevOps token and NetSuite link.</div>`;
  if (typeof lockPanel === "function") { const old = $("lockPanel"); if (old) old.outerHTML = lockPanel(); else $("cfgPanel").insertAdjacentHTML("afterend", lockPanel()); }
  renderPeopleCards(D); renderKpiSetup(D); if (typeof renderDayRules === "function") renderDayRules(D); renderKeyClients(D);
  if ($("acClients")) $("acClients").value = Object.entries(D.clientTypes || {}).map(([n, t]) => `${n} = ${t}`).join("\n");
  $("acNs").value = D.ns || "";
}
$("vAccess").addEventListener("input", (e) => {
  const D = HUB.draft; if (!D) return;
  const f = e.target.closest("[data-pi]");
  if (f) { const p = D.people[Number(f.dataset.pi)], k = f.dataset.k; p[k] = f.type === "checkbox" ? f.checked : k === "max" || k === "hoursPerDay" ? (f.value === "" ? "" : Number(f.value)) : (k === "products" || k === "clientTypes" || k === "categories") ? ENGINE.listOf(f.value) : f.value; return; }
  const t = e.target.closest("[data-tk]"); if (t) { D.targets[t.dataset.tk] = Number(t.value); return; }
  if (e.target.id === "acClients") { const m = {}; e.target.value.split(/\n/).forEach((l) => { const [n, ...r] = l.split("="); if (n && r.length && n.trim() && r.join("=").trim()) m[n.trim()] = r.join("=").trim(); }); D.clientTypes = m; }
  if (e.target.id === "acNs") D.ns = e.target.value.trim();
});
$("vAccess").addEventListener("change", (e) => { if (e.target.matches("[data-pi][type=checkbox], select[data-pi]")) e.target.dispatchEvent(new Event("input", { bubbles: true })); });
$("vAccess").addEventListener("click", async (e) => {
  const del = e.target.closest("[data-pdel]");
  if (del) { HUB.draft.people.splice(Number(del.dataset.pdel), 1); renderAccess(); return; }
});
$("acAdd").addEventListener("click", () => { HUB.draft.people.push({ name: "", email: "", role: "staff", active: true, max: 10, products: [], clientTypes: [], strategic: false, leaveFrom: "", leaveTo: "", seniority: "Mid" }); PA.open.add(HUB.draft.people.length - 1); PA.show = "all"; PA.q = ""; if ($("acSearch")) $("acSearch").value = ""; renderAccess(); const n = document.querySelectorAll('[data-k="name"]'); if (n.length) n[n.length - 1].focus(); });
$("acImport").addEventListener("click", () => {
  const have = new Set(HUB.draft.people.map((p) => lc(p.email)));
  (S.demo ? S.demoStaff : store.get("sh.staff", [])).filter((p) => p.email && !have.has(lc(p.email))).forEach((p) => HUB.draft.people.push({ name: p.name, email: lc(p.email), role: "staff", active: true, max: Number(p.max) || 10, products: [], clientTypes: [], strategic: false, leaveFrom: "", leaveTo: "" }));
  renderAccess();
});
$("acSave").addEventListener("click", async () => {
  const D = HUB.draft, me = S.me || {};
  const emails = D.people.map((p) => lc(p.email));
  if (D.people.some((p) => !p.email || !/@/.test(p.email))) { banner("err", "Every person needs their DevOps sign-in email."); return; }
  if (new Set(emails).size !== emails.length) { banner("err", "The same email is listed twice."); return; }
  if (D.ns && typeof nsLinkOk === "function" && !nsLinkOk(D.ns)) { banner("err", "The NetSuite connector link doesn't look right. It should contain netsuite.com and scriptlet.nl."); return; }
  const stale = (D.kpis || []).find((x) => x.k === "stale");
  const next = normaliseCfg({ ...HUB.cfg, people: D.people, targets: { ...D.targets, ...(stale && stale.days ? { updateDays: Number(stale.days) } : {}) }, kpis: D.kpis, dayRules: D.dayRules || {}, clientRules: HUB.cfg.clientRules || [], clientTypes: D.clientTypes, netsuite: { ...HUB.cfg.netsuite, connectorUrl: D.ns } });
  try {
    const where = await saveCfg(next, "people, targets and clients");
    if (D.ns && !store.get("sh.nsUrl", "")) { S.nsUrl = D.ns; if (typeof renderNsInfo === "function") renderNsInfo(); }
    HUB.draft = null; applyCfg();
    banner("info", where === "local" ? "Saved on this computer." : "Saved (sample).");
    render();
  } catch (x) { banner("err", esc(x.message)); }
});

/* ---------- "busy" indicator: bar at the top + "Loading…" next to Refresh ---------- */
const BUSY = { n: 0, ns: 0, t: null };
function busyPaint() {
  const on = BUSY.n + BUSY.ns > 0;
  if (!on) { clearTimeout(BUSY.t); BUSY.t = null; document.body.classList.remove("busy"); return; }
  $("busyText").textContent = BUSY.ns ? "Waiting for NetSuite…" : "Loading…";
  if (!document.body.classList.contains("busy") && !BUSY.t) BUSY.t = setTimeout(() => { BUSY.t = null; if (BUSY.n + BUSY.ns) document.body.classList.add("busy"); }, 150);   // quick jobs don't flash
}
function busyStart() { BUSY.n++; busyPaint(); }
function busyEnd() { BUSY.n = Math.max(0, BUSY.n - 1); busyPaint(); }
/* every request to DevOps (and the settings file) counts as busy */
const _hubFetch = window.fetch ? window.fetch.bind(window) : null;
if (_hubFetch) window.fetch = function (...args) { if (BUSY.quiet) return _hubFetch(...args); busyStart(); return _hubFetch(...args).finally(busyEnd); };
BUSY.quiet = 0;          // > 0 while a background refresh runs: no busy bar, and the screen waits if you're busy
/* waiting for the NetSuite window to send cases (ends when they arrive, or after 45 s) */
function nsBusyStart() { if (BUSY.nsT) clearTimeout(BUSY.nsT); BUSY.ns = 1; busyPaint(); BUSY.nsT = setTimeout(nsBusyEnd, 45000); }
function nsBusyEnd() { if (BUSY.nsT) clearTimeout(BUSY.nsT); BUSY.nsT = null; BUSY.ns = 0; busyPaint(); }
if (typeof getFromNetSuite === "function") {
  const _getNs = getFromNetSuite;
  getFromNetSuite = function (...args) {
    if (NSBG.mode === "frame" && NSBG.frame) { nsFrameReload(); return; }      // background frame running: just ask it for fresh cases
    const r = _getNs.apply(this, args);
    if (S.nsWaiting) nsBusyStart();
    if (S.nsLive && S.nsWin && !S.nsWin.closed) NSBG.mode = "window";
    return r;
  };
}
window.addEventListener("message", (e) => { const d = e.data; if (d && d.source === "aht-support-hub" && Array.isArray(d.columns)) nsBusyEnd(); });
/* screen changes: show "Loading…" first, then build the screen, so a click always gets a visible answer */
function busyThen(fn) {
  BUSY.n++; clearTimeout(BUSY.t); BUSY.t = null; $("busyText").textContent = "Loading…"; document.body.classList.add("busy");
  const run = () => { try { fn(); } finally { busyEnd(); } };
  if (window.requestAnimationFrame) requestAnimationFrame(() => setTimeout(run, 0)); else setTimeout(run, 16);
}

/* remember when the first full load has finished, so empty screens say "Loading…" until then */
if (typeof refresh === "function") {
  const _refreshCore = refresh;
  refresh = async function (...args) { try { return await _refreshCore.apply(this, args); } finally { HUB.dataLoaded = true; if (S.view === "day") bgRender(); startNsBackground(); if (typeof initSchedSync === "function") initSchedSync(); } };
}

/* ---------- background updates that never interrupt ---------- */
let lastInputAt = 0;
["keydown", "pointerdown", "wheel", "input"].forEach((ev) => document.addEventListener(ev, () => { lastInputAt = Date.now(); }, { passive: true, capture: true }));
/** Is the person in the middle of something? Then a background update waits. */
function userBusy() {
  const a = document.activeElement;
  if (a && a.closest && a.closest(".mainarea") && a.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select")) return true;
  if (document.querySelector(".mainarea details[open]")) return true;
  if (document.querySelector("dialog[open]:not(#insight)")) return true;
  try { if (String(window.getSelection ? window.getSelection() : "").trim()) return true; } catch (e) { /* ignore */ }
  return Date.now() - lastInputAt < 4000;
}
/** Redraw after a background update: now if the person is idle, otherwise as soon as they pause. */
function bgRender() { if (userBusy()) { HUB.pendingRender = true; return; } HUB.pendingRender = false; render(); }
setInterval(() => { if (HUB.pendingRender && !userBusy()) { HUB.pendingRender = false; render(); } }, 1500);
/* DevOps auto-refresh runs quietly too */
if (typeof schedule === "function") {
  schedule = function () {
    clearInterval(S.timer);
    const mins = Number(S.refresh) || 0;
    if (mins > 0 && !S.demo) S.timer = setInterval(() => { BUSY.quiet++; Promise.resolve(refresh()).finally(() => { BUSY.quiet = Math.max(0, BUSY.quiet - 1); }); }, mins * 60000);
  };
}

/* ---------- NetSuite in the background, every 2 minutes ----------
   1) Try a hidden frame inside the Hub (invisible). 2) If NetSuite doesn't allow that, open a small
   NetSuite window once, on the next click (browsers only allow windows on a click). 3) Watch it,
   and restart it on the next click if it stops (NetSuite signed out, window closed). */
const NSBG = { mode: "", frame: null, tried: 0, noted: store.get("sh.nsBgNoted", false) };
const nsAuto = () => store.get("sh.nsAuto", true);
function nsBgUrl(embed) {
  const u = new URL(S.nsUrl);
  u.searchParams.set("origin", location.origin); u.searchParams.set("live", "1"); u.searchParams.set("every", String(S.nsEvery || 2));
  if (embed) u.searchParams.set("embed", "1");
  return u.toString();
}
function nsCanRun() { return !!S.nsUrl && !S.demo && location.origin !== "null" && connected() && nsAuto() && (typeof nsLinkOk !== "function" || nsLinkOk(S.nsUrl)); }
function nsFrameReload() { if (NSQ.size) { setTimeout(nsFrameReload, 3000); return; } if (NSBG.frame) NSBG.frame.src = nsBgUrl(true) + "&t=" + Date.now(); }
function startNsBackground() {
  if (!nsCanRun() || NSBG.frame || NSBG.mode === "window" || NSBG.mode === "trying") return;
  if (S.nsWin && !S.nsWin.closed) { NSBG.mode = "window"; return; }
  if (NSBG.tried && NSBG.mode === "needs-window") return;               // the frame didn't work this session
  const f = document.createElement("iframe");
  f.title = "NetSuite background updates"; f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
  f.style.cssText = "position:absolute;width:1px;height:1px;border:0;left:-9999px;top:0;visibility:hidden";
  f.src = nsBgUrl(true);
  document.body.appendChild(f);
  NSBG.frame = f; NSBG.mode = "trying"; NSBG.tried = Date.now();
  setTimeout(() => { if (NSBG.mode === "trying") { f.remove(); NSBG.frame = null; NSBG.mode = "needs-window"; updateNsState(); } }, 20000);
  updateNsState();
}
/** Open the small NetSuite window: tucked into the bottom-right corner, with the focus handed straight
 *  back to the Hub. Browsers don't let a page open a window behind itself, so this is as quiet as it gets.
 *  Must run inside a click. */
function openNsWindow(url) {
  const w = 320, h = 150;
  const win = window.open(url || nsBgUrl(false), "ahtSupportHubNs", `width=${w},height=${h},left=${Math.max(0, (screen.availWidth || 1200) - w - 10)},top=${Math.max(0, (screen.availHeight || 800) - h - 10)}`);
  if (!win) return null;
  const back = () => { try { win.blur(); } catch (x) { /* not allowed */ } try { window.focus(); } catch (x) { /* the browser decides */ } };
  back(); setTimeout(back, 150); setTimeout(back, 800);
  return win;
}
/** Ask the open NetSuite window for fresh cases without reloading or showing it (connector version 5). */
function nsRefreshQuiet() {
  if (!(S.nsWin && !S.nsWin.closed && S.nsLive && NSBG.mode === "window" && (typeof NSCAP === "undefined" || NSCAP.version >= 5))) return false;
  try { S.nsWin.postMessage({ source: "aht-support-hub-dashboard", type: "refresh" }, (typeof NSCAP !== "undefined" && NSCAP.origin) || "*"); return true; } catch (x) { return false; }
}
/* the first click after the frame failed (or the window stopped) opens the small NetSuite window */
document.addEventListener("click", (e) => {
  if (NSBG.mode !== "needs-window" || !nsCanRun() || e.target.closest("#signOutBtn, #settings, #denied")) return;
  const win = openNsWindow();
  if (!win) { NSBG.mode = "blocked"; updateNsState(); return; }
  S.nsWin = win; S.nsLive = true; NSBG.mode = "window";
  if (!NSBG.noted) { NSBG.noted = true; store.set("sh.nsBgNoted", true); banner("info", "NetSuite updates every 2 minutes through a small NetSuite window in the corner of your screen. It works in the background: minimise it or leave it behind the Hub, but don't close it."); }
  updateNsState();
}, true);
/* the NetSuite window says the person was signed out of NetSuite */
window.addEventListener("message", (e) => {
  const d = e.data;
  if (!d || d.source !== "aht-support-hub" || d.type !== "status" || d.state !== "signedOut") return;
  let host = ""; try { host = new URL(e.origin).hostname; } catch (x) { return; }
  if (!/(^|\.)netsuite\.com$/i.test(host)) return;
  S.nsLive = false; NSBG.mode = "needs-window";
  banner("warn", "NetSuite signed you out. Click anywhere in the Hub to open the NetSuite window and sign in again.");
  updateNsState();
});
window.addEventListener("message", (e) => {
  const d = e.data;
  if (!d || d.source !== "aht-support-hub" || !Array.isArray(d.columns)) return;
  if (NSBG.frame && e.source === NSBG.frame.contentWindow) { NSBG.mode = "frame"; S.nsWin = NSBG.frame.contentWindow; S.nsLive = true; }
  NSBG.lastAt = Date.now();
  updateNsState();
});
/* watchdog: notice when updates stop */
setInterval(() => {
  if (!nsCanRun()) return;
  const late = S.nsLast && Date.now() - S.nsLast > ((S.nsEvery || 2) * 2 + 1) * 60000;
  if (NSBG.mode === "window" && (!S.nsWin || S.nsWin.closed || late)) { S.nsLive = false; NSBG.mode = "needs-window"; updateNsState(); }
  if (NSBG.mode === "frame" && late) { if (NSBG.frame) NSBG.frame.remove(); NSBG.frame = null; NSBG.mode = "needs-window"; updateNsState(); }
  if (!NSBG.mode) startNsBackground();
}, 30000);

$("ctAuto").checked = nsAuto();
$("ctAuto").addEventListener("change", () => {
  store.set("sh.nsAuto", $("ctAuto").checked);
  if ($("ctAuto").checked) { NSBG.mode = NSBG.mode === "off" ? "" : NSBG.mode; startNsBackground(); }
  else { if (NSBG.frame) NSBG.frame.remove(); NSBG.frame = null; NSBG.mode = "off"; }
  updateNsState();
});

/* ---------- colour theme: Day, Dusk, Dark ---------- */
function setTheme(t) {
  if (!["day", "dusk", "dark"].includes(t)) t = "day";
  document.documentElement.dataset.theme = t;
  store.set("sh.theme", t);
  document.querySelectorAll("[data-theme-pick]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themePick === t)));
}
document.querySelectorAll("[data-theme-pick]").forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.themePick)));
setTheme(document.documentElement.dataset.theme || store.get("sh.theme", "") || (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "day"));

/* ---------- one Refresh for DevOps and NetSuite ---------- */
async function refreshAll() {
  const b = $("refreshBtn");
  if (b.disabled) return;
  b.disabled = true; b.querySelector("span").textContent = "Refreshing…";
  try {
    // NetSuite: reload the live window, or open the connector once (it closes itself). Must start inside the click.
    if (S.nsUrl && !S.demo && connected()) { try { if (NSBG.mode === "frame") nsFrameReload(); else if (!nsRefreshQuiet()) getFromNetSuite(null, S.nsLive); } catch (e) { /* DevOps still refreshes */ } }
    HUB.cfgAt = 0;                                                   // re-read the settings too
    await refresh();
  } finally { b.disabled = false; b.querySelector("span").textContent = "Refresh"; }
}

/* ---------- sign-in screen ---------- */
function openLogin() {
  $("settings").classList.add("login");
  $("setH").textContent = "Sign in";
  openSettings();
}
$("settings").addEventListener("close", () => { $("settings").classList.remove("login"); $("setH").textContent = "Your account"; });
$("signOutBtn").addEventListener("click", () => {
  if (!confirm("Sign out of the AHT Support Hub on this computer?")) return;
  store.del("sh.pat"); try { sessionStorage.removeItem("sh.pat"); } catch (e) {}
  store.del("sh.cfgShared"); store.del("sh.me");
  if (typeof msaSignOut === "function") msaSignOut(); S.pat = "";
  if (HOST.on) { location.assign("/logout"); return; }                // also out of Microsoft 365 for the Hub
  location.reload();
});
$("deniedRetry").addEventListener("click", () => { HUB.cfgAt = 0; refresh(); });
$("deniedSwitch").addEventListener("click", () => { hideDenied(); openLogin(); });

/* ---------- start-up: use the last known role until DevOps confirms it ---------- */
(function () {
  S.me = S.me || store.get("sh.me", null);
  HUB.cfg = normaliseCfg(localCfg());
  if (!store.get("sh.v2seen", false)) { S.view = "day"; store.set("sh.v2seen", true); }
  if (S.ct && !S.ct.hideInit) { S.ct.hide = [...new Set([...(S.ct.hide || []), "Internal ID"])]; S.ct.hideInit = true; saveCt(); }
  applyRole();
  hostedCheck().then((on) => { if (!on) return; if (!HOST.me.ok) { HUB.role = null; showDenied(`You're signed in with Microsoft as <b>${esc(HOST.me.email || "")}</b>, but you can't use the Support Hub (${esc(HOST.me.why || "no access")}). Ask the administrator to add you under <b>Settings › People & access</b>. <a href="/logout">Sign out</a>`); return; } HUB.role = HOST.me.role === "admin" ? "admin" : "staff"; applyRole(); });
})();

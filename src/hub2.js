/* =====================================================================
   AHT Support Hub – portal layer: sign-in and access, navigation, My day,
   links, insights, KPIs, auto-allocation, automation, people & access.
   Uses ENGINE (src/engine.js) for the logic that is tested on its own.
   ===================================================================== */
const HUB = {
  cfg: null, mode: "local", src: null, role: "admin", err: "", cfgAt: 0,
  links: null, autoTodos: [], suggestions: [], draft: null,
};
const CFG_REPO = /^aht-support-hub-config$/i;
const CFG_PATH = "/hub-config.json";
/* Screens only the administrator sees. Consultants get My day, Schedule and All cases. */
/* users (non-administrators) see only My day and Schedule, with their own work */
const STAFF_VIEWS = new Set(["day", "mine", "sched"]);
const staffBlocked = (v) => !STAFF_VIEWS.has(v);
const ADMIN_VIEWS = new Set(["team", "assign", "perf", "follow", "auto", "access", "admin", "crm", "links", "prio"]);
const VIEW_SECTIONS = { sched: "vSched", unas: "vUnas", day: "vDay", mine: "vMine", team: "vTeam", assign: "vAssign", perf: "vPerf", follow: "vFollow", crmall: "vCrmAll", crm: "vCrm", links: "vLinks", prio: "vPrio", auto: "vAuto", access: "vAccess", admin: "vAdmin" };
const VIEW_GROUP = { sched: "sched", unas: "unas", day: "day", mine: "day", team: "team", assign: "team", perf: "team", follow: "team", crmall: "cases", crm: "cases", links: "cases", prio: "prio", auto: "auto", access: "admin", admin: "admin" };
const GROUP_TITLE = { sched: "Schedule", unas: "Not assigned", day: "My day", team: "Team", cases: "CRM Cases", prio: "Enhancements", auto: "Automation", admin: "Settings" };

/* ---------- shared settings (a JSON file in a DevOps Git repository) ---------- */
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
  clientTypes: { "Clover": "Strategic", "Toyota SA": "Strategic", "Hopelands": "Dealer", "Lindiwe Textiles": "Standard", "Sunbird Travel cc": "Standard" } };
}
function normaliseCfg(c) {
  const d = defaultCfg();
  const out = { ...d, ...(c || {}) };
  out.targets = { ...ENGINE.DEFAULT_TARGETS, ...((c && c.targets) || {}) };
  const saved = new Map(((c && c.rules) || []).map((r) => [r.id, r]));
  out.rules = hubRules().map((r) => (saved.has(r.id) ? { ...r, mode: r.modes.includes(saved.get(r.id).mode) ? saved.get(r.id).mode : r.mode, params: { ...r.params, ...(saved.get(r.id).params || {}) } } : r));
  out.people = ((c && c.people) || d.people).map((p) => ({ role: "staff", active: true, max: 10, products: [], clientTypes: [], strategic: false, leaveFrom: "", leaveTo: "", ...p, email: lc(p.email) }));
  // the main administrator (Michael du Plessis) is always an administrator; anyone else is an administrator or a user, as set in People & access
  const own = (c && c.owner && out.people.find((p) => p.email === lc(c.owner))) || out.people.find((p) => /michael\s*du\s*plessis/i.test(p.name || "") && p.role === "admin")
    || out.people.find((p) => /michael\s*du\s*plessis/i.test(p.name || "")) || out.people.find((p) => p.role === "admin") || out.people[0];
  out.owner = own ? own.email : "";
  out.people.forEach((p) => { p.role = p.email === out.owner || p.role === "admin" ? "admin" : "staff"; });
  out.netsuite = { connectorUrl: "", ...((c && c.netsuite) || {}) };
  out.allocations = ((c && c.allocations) || []).slice(-300);
  out.automations = Array.isArray(c && c.automations) ? c.automations : [];
  out.automation = { on: false, runnerHub: "", runnerName: "", ...((c && c.automation) || {}) };
  out.kpis = Array.isArray(c && c.kpis) && c.kpis.length ? c.kpis : ENGINE.kpisFromTargets(out.targets || {});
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
  return out;
}
const DATA_REPO = /^aht-support-hub-data$/i;     // staff can write here: shared schedules
/* Where the shared settings live: a DevOps repository (aht-support-hub-config), or Boards work items (wistore.js),
   which also work for Stakeholders. null = not set up yet; throws if it couldn't be checked. */
async function findCfgRepo() {
  let r = null, repoErr = null;
  try { r = await ado(`_apis/git/repositories?api-version=${API}`); } catch (e) { repoErr = e; }   // Stakeholders can't list repositories
  const dr = ((r && r.value) || []).find((x) => DATA_REPO.test(x.name || ""));
  HUB.dataSrc = dr ? { repoId: dr.id, repoName: dr.name, project: dr.project && dr.project.name, branch: dr.defaultBranch || "refs/heads/main" } : null;
  const repo = ((r && r.value) || []).find((x) => CFG_REPO.test(x.name || ""));
  if (repo) return { repoId: repo.id, repoName: repo.name, project: repo.project && repo.project.name, branch: repo.defaultBranch || "refs/heads/main", exists: false };
  let wi = null;
  try { wi = await wiFindCfg(); } catch (e) { throw repoErr || e; }
  return wi;
}
const repoBase = (src) => `${encodeURIComponent(src.project)}/_apis/git/repositories/${encodeURIComponent(src.repoId)}`;
async function readCfgFile(src) {
  if (src.kind === "wi") {
    const c = await wiReadCfg(src);
    const st = (c && c.storage) || {};
    if (!HUB.dataSrc && c) HUB.dataSrc = { kind: "wi", project: st.project || src.project, area: st.dataArea || src.cfgArea, repoName: "Boards work items" };
    return c;
  }
  try {
    const it = await ado(`${repoBase(src)}/items?path=${encodeURIComponent(CFG_PATH)}&includeContent=true&versionDescriptor.version=${encodeURIComponent(src.branch.replace(/^refs\/heads\//, ""))}&versionDescriptor.versionType=branch&api-version=${API}`);
    src.exists = true;
    return JSON.parse(it.content || "{}");
  } catch (e) {
    if (/^Not found/i.test(e.message) || /could not be found|TF401174|does not exist/i.test(e.message)) { src.exists = false; return null; }
    throw e;
  }
}
async function writeCfgFile(src, cfg, comment) {
  if (src.kind === "wi") { cfg.storage = cfg.storage || (HUB.cfg && HUB.cfg.storage) || undefined; return wiWriteCfg(src, cfg); }
  const refs = await ado(`${repoBase(src)}/refs?filter=${encodeURIComponent(src.branch.replace(/^refs\//, ""))}&api-version=${API}`);
  const head = (refs.value || []).find((x) => x.name === src.branch);
  const body = {
    refUpdates: [{ name: src.branch, oldObjectId: head ? head.objectId : "0000000000000000000000000000000000000000" }],
    commits: [{ comment, changes: [{ changeType: src.exists ? "edit" : "add", item: { path: CFG_PATH }, newContent: { content: JSON.stringify(cfg, null, 2), contentType: "rawtext" } }] }],
  };
  await ado(`${repoBase(src)}/pushes?api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  src.exists = true;
}
/* generic JSON files in a DevOps repository (used for shared schedules) */
async function readRepoJson(src, path) {
  if (src.kind === "wi") return wiRead(src, path);
  try {
    const it = await ado(`${repoBase(src)}/items?path=${encodeURIComponent(path)}&includeContent=true&versionDescriptor.version=${encodeURIComponent(src.branch.replace(/^refs\/heads\//, ""))}&versionDescriptor.versionType=branch&api-version=${API}`);
    return JSON.parse(it.content || "null");
  } catch (e) {
    if (/^Not found/i.test(e.message) || /could not be found|TF401174|does not exist/i.test(e.message)) return null;
    throw e;
  }
}
async function writeRepoJson(src, path, obj, comment, exists) {
  if (src.kind === "wi") return wiWrite(src, path, obj, src.area);
  const push = async () => {
    const refs = await ado(`${repoBase(src)}/refs?filter=${encodeURIComponent(src.branch.replace(/^refs\//, ""))}&api-version=${API}`);
    const head = (refs.value || []).find((x) => x.name === src.branch);
    await ado(`${repoBase(src)}/pushes?api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      refUpdates: [{ name: src.branch, oldObjectId: head ? head.objectId : "0000000000000000000000000000000000000000" }],
      commits: [{ comment, changes: [{ changeType: exists ? "edit" : "add", item: { path }, newContent: { content: JSON.stringify(obj, null, 2), contentType: "rawtext" } }] }] }) });
  };
  try { await push(); }
  catch (e) {                                                         // someone else saved at the same moment: try once more
    if (/already exists|TF401028|TF401027|stale|conflict|not the current/i.test(e.message)) { exists = true; await push(); }
    else if (!exists && /already exists/i.test(e.message)) { exists = true; await push(); }
    else throw e;
  }
}

/** Save the settings: to DevOps when shared settings are set up, otherwise on this computer. */
async function saveCfg(cfg, what) {
  cfg.updatedAt = new Date().toISOString();
  cfg.updatedBy = (S.me && (S.me.name || S.me.email)) || "";
  if (S.demo) { HUB.cfg = cfg; return "demo"; }
  if (HUB.mode === "shared" && HUB.src) {
    try {
      await writeCfgFile(HUB.src, cfg, `AHT Support Hub: ${what} (by ${cfg.updatedBy})`);
    } catch (e) {
      throw new Error(/not allowed|403|did not accept/i.test(e.message)
        ? "DevOps didn't let you save the shared settings. Only the administrator can change them: check the repository permissions, and that your token has Code (Read & write)."
        : e.message);
    }
    HUB.cfg = cfg; store.set("sh.cfgShared", cfg); return "shared";
  }
  HUB.cfg = cfg; store.set("sh.cfgLocal", cfg); return "local";
}

/* ---------- sign-in gate ---------- */
const people = () => (HUB.cfg ? HUB.cfg.people : []);
function findPerson(me) {
  if (!me) return null;
  return people().find((p) => me.email && lc(p.email) === lc(me.email)) || people().find((p) => me.name && ENGINE.samePerson(me.name, p)) || null;
}
const isAdmin = () => HUB.role === "admin";
async function hubGate(force) {
  if (S.demo) { HUB.cfg = normaliseCfg(demoCfg()); HUB.mode = "demo"; HUB.role = "admin"; applyCfg(); applyRole(); return true; }
  if (!force && HUB.cfg && Date.now() - HUB.cfgAt < 5 * 60000) return HUB.role !== null;
  HUB.err = "";
  let src;
  try { src = await findCfgRepo(); } catch (e) { src = undefined; HUB.err = e.message; }
  if (src === undefined) {
    const cached = store.get("sh.cfgShared", null);
    if (cached) { HUB.cfg = normaliseCfg(cached); HUB.mode = "cached"; } else { HUB.cfg = normaliseCfg(store.get("sh.cfgLocal", null)); HUB.mode = "local"; }
  } else if (!src) {
    HUB.src = null; HUB.cfg = normaliseCfg(store.get("sh.cfgLocal", null)); HUB.mode = "local";
  } else {
    HUB.src = src;
    try {
      const c = await readCfgFile(src);
      if (c) { HUB.cfg = normaliseCfg(c); HUB.mode = "shared"; store.set("sh.cfgShared", c); }
      else { HUB.cfg = normaliseCfg(store.get("sh.cfgLocal", null)); HUB.mode = "nofile"; }
    } catch (e) {
      HUB.err = e.message;
      const cached = store.get("sh.cfgShared", null);
      HUB.cfg = normaliseCfg(cached || store.get("sh.cfgLocal", null)); HUB.mode = cached ? "cached" : "local";
    }
  }
  HUB.cfgAt = Date.now();
  if (HUB.mode === "shared" || HUB.mode === "cached") {
    const p = findPerson(S.me);
    if (!p || p.active === false) {
      HUB.role = null;
      const admins = people().filter((x) => x.role === "admin" && x.active !== false).map((x) => x.name || x.email);
      showDenied(!S.me || !S.me.email
        ? "The Hub couldn't work out who you are from your DevOps token. Check the token and try again."
        : `You're signed in as <b>${esc(S.me.name || S.me.email)}</b> (${esc(S.me.email)}), but you aren't on the AHT Support Hub access list${p ? " (your access is switched off)" : ""}. Ask the administrator${admins.length ? ` (${esc(admins.join(", "))})` : ""} to add you.`);
      return false;
    }
    HUB.role = isUnlocked() ? "admin" : "staff";                       // the administrator sections open with the password (lock.js)
  } else {
    // no shared settings yet (not set up): this computer's own settings, single-user as before.
    // But if the shared settings exist and just couldn't be checked, only the main administrator gets the admin screens.
    HUB.role = isUnlocked() ? "admin" : "staff";
  }
  hideDenied(); applyCfg(); applyRole();
  return true;
}
function showDenied(html) { $("deniedText").innerHTML = html; $("denied").hidden = false; $("app").setAttribute("aria-hidden", "true"); }
function hideDenied() { $("denied").hidden = true; $("app").removeAttribute("aria-hidden"); }
function applyCfg() {
  const c = HUB.cfg; if (!c) return;
  if (c.netsuite && c.netsuite.connectorUrl && !store.get("sh.nsUrl", "") && typeof nsLinkOk === "function" && nsLinkOk(c.netsuite.connectorUrl)) { S.nsUrl = c.netsuite.connectorUrl; if (typeof renderNsInfo === "function") renderNsInfo(); }
  const st = document.querySelector('section[aria-labelledby="staffH"]');
  if (st) st.hidden = (HUB.mode === "shared" || HUB.mode === "cached") && !S.demo;
  if ((HUB.mode === "shared" || HUB.mode === "cached") && !S.demo) {
    S.staff = people().filter((p) => p.active !== false).map((p) => ({ id: p.email, name: p.name || p.email, email: p.email, max: Number(p.max) || 10, leave: ENGINE.onLeave(p) }));
  }
}
function applyRole() {
  if (S.demo) HUB.role = store.get("sh.demoAs", "admin") === "staff" ? "staff" : "admin";
  document.body.classList.toggle("role-staff", HUB.role === "staff");
  const me = S.me || {};
  $("whoName").textContent = S.demo ? "Sample data" : (me.name || me.email || "Not signed in");
  $("whoRole").innerHTML = S.demo
    ? `${HUB.role === "staff" ? "User (sample)" : "Administrator (sample)"} <button type="button" class="linkbtn" id="demoAsBtn" style="color:#7FD3D7;font-size:12px">See it as ${HUB.role === "staff" ? "the administrator" : "a user"}</button>`
    : esc(HUB.role === "admin" ? (HUB.mode === "shared" || HUB.mode === "cached" ? "Administrator sections unlocked" : "Unlocked · settings on this computer") : HUB.role === "staff" ? "Administrator sections locked" : "");
  document.querySelectorAll("#sideNav [data-view]").forEach((b) => { b.hidden = b.dataset.group === "prio"; });   // Enhancements is gone
  if (typeof lockApply === "function") lockApply();
  if (HUB.role === "staff" && isLockedGroup(VIEW_GROUP[S.view])) show("day");
}
document.addEventListener("click", (e) => { if (!e.target.closest || !e.target.closest("#demoAsBtn")) return; store.set("sh.demoAs", HUB.role === "staff" ? "admin" : "staff"); applyRole(); show(HUB.role === "staff" ? "day" : S.view); });

/* ---------- navigation ---------- */
function show(view) {
  if (!VIEW_SECTIONS[view] || view === "prio") view = "day";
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
  if (S.view === "day") renderDay();
  else if (S.view === "unas") renderUnas();
  else if (S.view === "sched") renderSched();
  else if (S.view === "assign") renderAssign();
  else if (S.view === "perf") renderPerf();
  else if (S.view === "links") renderLinks();
  else if (S.view === "auto") renderAuto();
  else if (S.view === "access") renderAccess();
  else renderOld();
  if (S.view === "admin" && typeof renderAiSettings === "function") renderAiSettings();
  if (S.view === "admin") renderRefreshTimes();
  if (S.view === "admin") renderRefreshTimes();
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
  return { created: find(/date\s*created|^created/i), modified: find(/last\s*modified|date\s*modified|^modified|last\s*updated/i), closedAt: find(/date\s*closed|closed\s*(date|on)/i), clientType: find(/client\s*type|customer\s*(type|category)|^category$/i), nsId: find(/^internal\s*id$/i), category: find(/case\s*category|issue\s*(type|category)|^category$|^case\s*type$|^type$/i), priority: find(/priority/i), escalatedTo: find(/escalat(ed|e|ion)\s*(to|assignee)|^escalat/i) };
}
function caseInfo(k) {
  const d = tabCrm(); if (!d || !d.rows[k]) return null;
  const r = d.rows[k], ci = crmCols(), at = (i) => (i >= 0 && r.all ? r.all[i] : "");
  const closed = isCrmClosed(r.status);
  const created = parseDate(at(ci.created)), modified = parseDate(at(ci.modified));
  const closedAt = parseDate(at(ci.closedAt)) || (closed ? modified : null);
  const clientType = at(ci.clientType) || clientTypeOf(r.client);
  return { key: k, status: r.status, closed, client: r.client, subject: r.subject, assigned: r.assigned, product: r.product || "", created, modified, closedAt, clientType, nsId: r.nsId || at(ci.nsId) || "", devops: r.devops || [], category: r.category || at(ci.category) || "", priority: r.priority || at(ci.priority) || "", escalatedTo: r.escalatedTo || at(ci.escalatedTo) || "", hasEscCol: ci.escalatedTo !== undefined && ci.escalatedTo !== -1 && ci.escalatedTo !== null };
}
function clientTypeOf(client) {
  const map = (HUB.cfg && HUB.cfg.clientTypes) || {};
  const hit = Object.keys(map).find((n) => lc(n) === lc(client) || (lc(client).includes(lc(n)) && n.length > 2));
  return hit ? map[hit] : "";
}
function isStrategicClient(client) {
  if (!client) return false;
  if (/strategic/i.test(clientTypeOf(client))) return true;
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
  HUB.links = ENGINE.linkCheck(devopsAll().map((i) => ({ id: i.id, crm: i.crm && !i.crmFromNs ? caseKey(i.crm) : "" })), d ? d.rows : {});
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
const noAuto = (key) => { try { return typeof AUTO !== "undefined" && AUTO.excl.some((x) => x.key === key) ? '<span class="noauto" title="Excluded from automation">No automation</span>' : ""; } catch (e) { return ""; } };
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
function personData(p) {
  const dos = devopsAll().filter((i) => lc(i.assignedEmail) === lc(p.email) || (!i.assignedEmail && ENGINE.samePerson(i.assignedName, p)));
  return {
    devops: dos.map((i) => ({ closed: isDoClosed(i), due: i.due, changed: i.changed })),
    cases: casesOf(p).map((c) => ({ closed: c.closed, created: c.created, modified: c.modified, closedAt: c.closedAt, readyToClose: readyToClose(c), status: c.status })),
    reminders: (S.remlog || []).filter((e) => lc(e.email) === lc(p.email)),
    closedKnown: crmCols().closedAt >= 0 || crmCols().modified >= 0,
  };
}
const ageDays = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / 86400000));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
function openLink(url) { const u = safeUrl(url); if (u) window.open(u, "_blank", "noopener"); }

/* ---------- My day ---------- */
S.dayKind = ""; S.dayLimit = 25;
S.autoDone = store.get("sh.autoDone", {});
/* Whose day is shown: the signed-in person, or (administrators only) the staff member picked in "Show My day for". */
S.dayAs = store.get("sh.dayAs", "");
/** "Show My day for" is Michael's only (the main administrator, recognised by his own DevOps sign-in), locked or not. */
function canViewOthersDay() {
  if (S.demo) return isAdmin();
  const me = S.me || {}, owner = lc((HUB.cfg && HUB.cfg.owner) || "");
  return !!((owner && lc(me.email) === owner) || /michael\s*du\s*plessis/i.test(me.name || ""));
}
function dayPerson() {
  if (canViewOthersDay() && S.dayAs) { const p = people().find((x) => lc(x.email) === lc(S.dayAs)); if (p) return { person: p, self: false }; }
  return { person: meP(), self: true };
}
function itemsOf(p, self) {
  if (self) return S.items;
  return devopsAll().filter((i) => lc(i.assignedEmail) === lc(p.email) || (!i.assignedEmail && ENGINE.samePerson(i.assignedName, p)));
}
/* reminders waiting on this person: my own come from DevOps notes; for someone else, from the reminders sent to them */
function remindersOf(p, self) {
  if (self) return new Map((S.myRem || []).filter((r) => !S.dismissed[r.key]).map((r) => [r.item.id, r]));
  return new Map((S.remlog || []).filter((e) => lc(e.email) === lc(p.email) && (e.status === "waiting" || e.status === "ignored")).map((e) => [e.itemId, { by: "you", entry: e }]));
}
function doNextRows(view = dayPerson()) {
  const me = view.person, T = HUB.cfg ? HUB.cfg.targets : ENGINE.DEFAULT_TARGETS, rows = [];
  const remOn = remindersOf(me, view.self);
  itemsOf(me, view.self).filter((i) => !isDoClosed(i)).forEach((i) => {
    const ck = i.crm ? caseKey(i.crm) : "", ci = ck ? caseInfo(ck) : null;
    // traffic light: red = urgent, orange = needs action soon, green = on track
    let rank = 6, tone = "green", why = i.state ? `In progress (${i.state})` : "In progress";
    if (isOver(i)) { rank = 0; tone = "red"; why = `Overdue by ${plural(-dayDiff(i.due), "day")}`; }
    else if (remOn.has(i.id)) { rank = 1; tone = "orange"; why = `Reminder from ${remOn.get(i.id).by || "your manager"}: please update`; }
    else if (ci && ci.closed) { rank = 2; tone = "orange"; why = `Case ${ck} is closed – close this DevOps item`; }
    else if (i.due && dayDiff(i.due) <= 2) { rank = 3; tone = "orange"; why = dayDiff(i.due) === 0 ? "Due today" : `Due in ${plural(dayDiff(i.due), "day")}`; }
    else if (i.changed && ageDays(i.changed) > T.updateDays) { rank = 4; tone = "orange"; why = `No update in ${plural(ageDays(i.changed), "day")}`; }
    const flags = { overdue: isOver(i), reminder: remOn.has(i.id), closeDo: !!(ci && ci.closed) };
    if (flags.closeDo && rank < 2) why += ` · case ${ck} is closed`;
    rows.push({ kind: "do", refs: refsOf({ devopsId: i.id }), id: i.id, nr: String(i.id), title: i.title, client: i.client || (ci && ci.client) || "", product: i.product || "", status: i.state, rank, tone, why, flags, url: i.url, action: "Update DevOps", age: i.changed });
  });
  casesOf(me).filter((c) => !c.closed).forEach((c) => {
    const ds = devopsOfCase(c.key).map(doById).filter(Boolean);
    const open = ds.filter((d) => !isDoClosed(d));
    let rank = 6, tone = "green", why = "In progress", action = "Open case";
    if (ds.length && !open.length) { rank = 2; tone = "orange"; why = `DevOps ${ds.map((d) => d.id).join(", ")} ${ds.length === 1 ? "is" : "are"} closed – close the case`; action = "Close case"; }
    else if (c.created && ageDays(c.created) <= 1) { rank = 3; tone = "orange"; why = "New case – first response"; }
    else if (c.modified && ageDays(c.modified) > T.updateDays) { rank = 4; tone = "orange"; why = `No update in ${plural(ageDays(c.modified), "day")}`; }
    else if (open.length) { rank = 5; why = `Waiting on DevOps ${open.map((d) => `${d.id} (${d.state})`).join(", ")}`; }
    const flags = { closeCase: ds.length > 0 && !open.length };
    rows.push({ kind: "case", key: c.key, nr: c.key, refs: refsOf({ caseKey: c.key }), title: c.subject || "(no subject)", client: c.client, product: c.product || (open[0] && open[0].product) || "", status: c.status, rank, tone, why, flags, url: caseUrl(c), action, age: c.modified || c.created });
  });
  return rows.sort((a, b) => a.rank - b.rank || (new Date(a.age || 0) - new Date(b.age || 0)));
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
function renderDay() {
  const view = dayPerson(), me = view.person;
  // Michael's "Show My day for" picker
  const asWrap = $("dayAs").closest("label"); if (asWrap) asWrap.hidden = !canViewOthersDay();
  if (canViewOthersDay()) {
    const opts = people().filter((p) => p.active !== false && lc(p.email) !== lc((S.me && S.me.email) || "")).sort((a, b) => String(a.name).localeCompare(b.name));
    $("dayAs").innerHTML = `<option value="">Me</option>` + opts.map((p) => `<option value="${esc(p.email)}" ${lc(p.email) === lc(S.dayAs) ? "selected" : ""}>${esc(p.name || p.email)}${ENGINE.onLeave(p) ? " (on leave)" : ""}</option>`).join("");
    if (S.dayAs && !opts.some((p) => lc(p.email) === lc(S.dayAs))) { S.dayAs = ""; store.set("sh.dayAs", ""); }
  }
  $("dayViewing").hidden = view.self;
  if (!view.self) $("dayViewing").innerHTML = `You're looking at <b>${esc(me.name || me.email)}</b>'s day, as they see it. Read-only: their personal to-dos stay private on their own computer. <button type="button" class="btn2 small" id="dayBack" style="margin-left:8px">Back to my day</button>`;
  const now = new Date();
  $("dayDate").textContent = now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
  const h = now.getHours();
  $("dayHello").textContent = view.self ? `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}${me.name && me.name !== "You" ? ", " + me.name.split(" ")[0] : ""}` : `${me.name || me.email}'s day`;
  const rows = doNextRows(view);
  const first = rows.filter((r) => r.rank <= 3);
  const loading = connected() && !S.demo && !HUB.dataLoaded;
  const who = view.self ? "You have" : `${esc((me.name || "They").split(" ")[0])} has`;
  $("daySub").innerHTML = loading && !rows.length ? "Loading work from DevOps and NetSuite…" : rows.length ? `${who} <b>${first.length} thing${first.length === 1 ? "" : "s"} to do first</b>.${view.self ? " Everything else can wait." : ""}` : connected() ? (view.self ? "Nothing open. Enjoy the quiet." : "Nothing open.") : "Sign in to see your work.";
  const myCases = rows.filter((r) => r.kind === "case").length, myDo = rows.filter((r) => r.kind === "do").length;
  const over = rows.filter((r) => r.flags.overdue).length;
  const closeCase = rows.filter((r) => r.flags.closeCase).length, closeDo = rows.filter((r) => r.flags.closeDo).length;
  const rem = rows.filter((r) => r.flags.reminder).length;
  const schedToday = view.self && S.sched ? (() => { const g = ENGINE.schedGroups(S.sched, Date.now()); return g.Overdue.length + g.Today.length; })() : 0;
  $("dayTiles").innerHTML = [
    { k: "", l: view.self ? "My open work" : "Open work", v: rows.length, s: `${plural(myCases, "case")} · ${plural(myDo, "DevOps item")}` },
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
  let list = rows.filter((r) => (!S.dayKind || r.kind === S.dayKind) && (!q || lc([r.nr, ...r.refs.cases, ...r.refs.dos, r.title, r.client, r.product].join(" ")).includes(q)));
  if (S.dayTile === "first") list = list.filter((r) => r.rank <= 3);
  if (S.dayTile === "closeCase") list = list.filter((r) => r.flags.closeCase);
  if (S.dayTile === "closeDo") list = list.filter((r) => r.flags.closeDo);
  if (S.dayTile === "rem") list = list.filter((r) => r.flags.reminder);
  // sort by the chosen column
  const sk = S.daySort.key, dir = S.daySort.dir;
  const sv = (r) => sk === "rank" ? r.rank : sk === "age" ? (r.age ? new Date(r.age).getTime() : null) : sk === "crm" ? (r.refs.cases.length ? Number(r.refs.cases[0]) || r.refs.cases[0] : null) : sk === "do" ? (r.refs.dos.length ? r.refs.dos[0] : null) : sk === "nr" ? (r.kind === "case" ? 0 : 1e7) + Number(r.nr) : r[sk];
  list = [...list].sort((a, b) => {
    const x = sv(a), y = sv(b);
    if ((x === null || x === undefined || x === "") && (y === null || y === undefined || y === "")) return a.rank - b.rank;
    if (x === null || x === undefined || x === "") return 1;
    if (y === null || y === undefined || y === "") return -1;
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
    return c * dir || a.rank - b.rank || (new Date(a.age || 0) - new Date(b.age || 0));
  });
  const COLS = [["rank", "Priority"], ["crm", "CRM nr"], ["do", "DevOps nr"], ["title", "Title"], ["client", "Client"], ["product", "Product"], ["status", "Status"], ["why", "What to do"], ["age", "Last update"]];
  const PRI = { red: "Urgent", orange: "Soon", green: "On track" };
  document.querySelectorAll("[data-dmode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dmode === S.dayMode)));
  { const lg = document.querySelector("#vDay .legend"); if (lg) lg.hidden = S.dayMode !== "table"; }
  if (S.dayMode !== "table" && typeof dayCards === "function") $("dayList").innerHTML = dayCards(list, rows, loading);
  else {
  $("dayList").innerHTML = list.length ? `<div class="tablebox"><table class="daytable"><thead><tr>${COLS.map(([k, l]) => { const on = sk === k;
      return `<th aria-sort="${on ? (dir === 1 ? "ascending" : "descending") : "none"}"><button type="button" class="sortbtn" data-dsort="${k}" title="Sort by ${l}">${l}<span class="arrow" aria-hidden="true">${on ? (dir === 1 ? "▲" : "▼") : ""}</span></button></th>`; }).join("")}<th><span class="sr">Actions</span></th></tr></thead><tbody>
    ${list.slice(0, S.dayLimit).map((r) => `<tr class="pri-${r.tone}">
      <td class="nowrap"><span class="pri ${r.tone}"><span class="dot" aria-hidden="true"></span>${PRI[r.tone]}</span></td>
      <td class="nowrap">${refCrmCell(r.refs)}${r.kind === "case" ? ' <span class="kind case">Case</span>' : ""}</td>
      <td class="nowrap">${refDoCell(r.refs)}${r.kind === "do" ? ' <span class="kind do">DevOps</span>' : ""}</td>
      <td class="title" style="min-width:200px;font-weight:600">${esc(r.title)}</td>
      <td>${esc(r.client || "—")}</td>
      <td class="proj">${esc(r.product || "—")}</td>
      <td class="proj">${esc(r.status || "")}</td>
      <td class="why-${r.tone}" style="min-width:180px;font-weight:600">${esc(r.why)}</td>
      <td class="nowrap muted">${r.age ? esc(ago(new Date(r.age))) : "—"}</td>
      <td class="nowrap"><span class="acts" style="display:flex;gap:6px"><button type="button" class="${r.tone !== "green" ? "btn" : "btn2"} small" data-insight-${r.kind === "case" ? "case" : "do"}="${esc(r.nr)}" data-wtab-open="${r.kind === "case" ? (r.flags.closeCase ? "overview" : "") : "devops"}" title="${esc(r.action)}">Work on it</button>${r.url ? `<button type="button" class="btn2 small" data-open="${esc(r.url)}" title="${esc(r.action)} in ${r.kind === "case" ? "NetSuite" : "DevOps"}">${r.kind === "case" ? "Open in NetSuite" : "Open DevOps"}</button>` : ""}<button type="button" class="btn2 small" data-sched-new data-case="${r.kind === "case" ? esc(r.nr) : ""}" data-do="${r.kind === "do" ? esc(r.nr) : ""}" data-client="${esc(r.client || "")}" title="Schedule a callback or follow-up" aria-label="Schedule a follow-up for ${esc(r.nr)}" ${view.self ? "" : "hidden"}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></button></span></td>
    </tr>`).join("")}</tbody></table></div>` : `<div class="empty" style="padding:24px 0">${rows.length ? "Nothing matches." : loading ? "Loading…" : "No open work right now."}</div>`;
  }
  $("dayMore").hidden = list.length <= S.dayLimit;
  $("dayMore").textContent = `Show all ${list.length} items`;
  // scorecard
  const k = ENGINE.computeKpisCfg(personData(me), me, HUB.cfg && HUB.cfg.kpis);
  $("dayOverall").innerHTML = `<span class="pill ${k.overall === "On track" ? "ok" : k.overall === "Off track" ? "bad" : "warn"}">${k.overall}</span>`;
  $("dayKpis").innerHTML = k.rows.map((r) => `<span>${esc(r.l)}<span class="muted" style="display:block;font-size:12px">${r.target !== null && r.target !== undefined ? `Target ${r.better === "high" ? "≥" : "≤"} ${r.target}${r.unit || ""}` : esc(r.s)}</span></span><span class="st ${r.status}">${r.value === null || r.value === undefined ? "–" : r.value + (r.unit || "")}</span>`).join("");
  // to-dos
  const td = dayTodos(view), open = td.filter((t) => !t.done), done = td.filter((t) => t.done).slice(0, 3);
  $("dayTodoForm").hidden = !view.self;
  $("daySchedPanel").hidden = false;
  $("daySchedH").textContent = view.self ? "Today's schedule" : `${(me.name || "Their").split(" ")[0]}'s schedule today`;
  renderDaySched(view);
  $("dayTodoH").textContent = view.self ? "My to-do list" : `${(me.name || "Their").split(" ")[0]}'s to-dos`;
  $("dayKpiH").textContent = view.self ? "My scorecard" : `${(me.name || "Their").split(" ")[0]}'s scorecard`;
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
$("dayQ").addEventListener("input", () => renderDay());
$("dayAs").addEventListener("change", () => { S.dayAs = $("dayAs").value; store.set("sh.dayAs", S.dayAs); S.dayTile = ""; busyThen(renderDay); });
$("dayViewing").addEventListener("click", (e) => { if (e.target.closest("#dayBack")) { S.dayAs = ""; store.set("sh.dayAs", ""); renderDay(); } });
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
  const res = list.map((p) => ({ p, k: ENGINE.computeKpisCfg(personData(p), p, HUB.cfg.kpis) }));
  const n = (s) => res.filter((r) => r.k.overall === s).length;
  $("pfTiles").innerHTML = [
    { l: "On track", v: n("On track"), s: "Meeting their targets", cls: "good" },
    { l: "Needs attention", v: n("Needs attention"), s: "Close to missing targets", cls: n("Needs attention") ? "warn" : "" },
    { l: "Off track", v: n("Off track"), s: "Missing two or more targets", cls: n("Off track") ? "bad" : "" },
    { l: "Team open work", v: res.reduce((a, r) => a + (Number(r.k.values.open) || 0), 0), s: "Cases + DevOps items" },
  ].map((t) => `<div class="tile ${t.cls}" style="cursor:default"><span class="l">${t.l}</span><span class="v">${t.v}</span><span class="s">${t.s}</span></div>`).join("");
  $("pfLive").textContent = `Live · ${S.nsLive ? "NetSuite live" : S.crmData ? "NetSuite " + ago(new Date(S.crmData.importedAt)) : "no NetSuite data"} · DevOps ${S.demo ? "sample" : "refreshes automatically"}`;
  const defs = (res[0] && res[0].k.rows) || [];
  $("pfHead").innerHTML = `<tr><th>Consultant</th><th>Overall</th>${defs.map((d) => `<th title="${esc(d.s)}">${esc(d.l)}</th>`).join("")}<th></th></tr>`;
  const order = { "Off track": 0, "Needs attention": 1, "On track": 2 };
  $("pfRows").innerHTML = res.sort((a, b) => order[a.k.overall] - order[b.k.overall] || String(a.p.name).localeCompare(b.p.name)).map(({ p, k }) => `<tr>
      <td><b>${esc(p.name)}</b>${ENGINE.onLeave(p) ? ' <span class="badge b-amber">On leave</span>' : ""}<span class="muted" style="display:block;font-size:12px">${esc(ENGINE.listOf(p.products).join(", ") || "No products set")}</span></td>
      <td><span class="pill ${k.overall === "On track" ? "ok" : k.overall === "Off track" ? "bad" : "warn"}">${k.overall}</span></td>
      ${k.rows.map((r) => `<td class="kc ${r.status}">${r.value === null || r.value === undefined ? "–" : r.value + (r.unit || "")}<span class="muted" style="display:block;font-weight:400;font-size:11.5px">${r.target !== null && r.target !== undefined ? (r.better === "high" ? "≥ " : "≤ ") + r.target + (r.unit || "") : ""}</span></td>`).join("")}
      <td><button class="btn2 small" type="button" data-perf-person="${esc(p.email)}">View work</button></td></tr>`).join("") || `<tr><td colspan="${defs.length + 3}" class="empty">Add your team under Settings › People &amp; access.</td></tr>`;
  if (typeof renderActivity === "function") renderActivity();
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
  if (!fields.length) throw new Error("No case number field was found in DevOps. Add its name under Settings › Connections & data.");
  if (S.demo) { [...(S.items || []), ...(S.team || []), ...(S.linked || []), ...(S.closed || [])].forEach((x) => { if (x && Number(x.id) === Number(id)) x.crm = String(k); }); return fields[0]; }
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
      } else notes.push(ci.nsId ? "Open the live NetSuite window (CRM Cases › Go live) to include emails and status changes from NetSuite." : "Update the AHT Support Hub Connector in NetSuite to see emails and status changes here.");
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
  try { const where = await saveCfg(next, "automation rules"); HUB.draftRules = null; HUB.draftDirty = false; runAutomation(); if (typeof tmPaint === "function") tmPaint(); banner("info", where === "shared" ? "Teams reminder settings saved for everyone." : where === "local" ? "Rules saved on this computer. Set up shared settings to apply them to your team." : "Rules saved (sample)."); renderAuto(); }
  catch (x) { banner("err", esc(x.message)); }
});


/* ---------- People & access, targets, clients ---------- */
const TARGET_LABEL = { updateDays: ["Update within (days)", "An item counts as 'no recent update' after this"], maxOverdue: ["Overdue items allowed", "Per person"], maxStale: ["Items without update allowed", "Per person"], maxReadyToClose: ["Ready-to-close cases allowed", "Cases left open after DevOps is closed"], closePerWeek: ["Cases closed per week", "Minimum"], maxAvgAge: ["Average case age (days)", "Maximum"], reminderPct: ["Reminders actioned (%)", "Minimum"] };
function renderAccess() {
  const c = HUB.cfg;
  if (!HUB.draft) HUB.draft = JSON.parse(JSON.stringify({ people: c.people, targets: c.targets, clientTypes: c.clientTypes, kpis: c.kpis, clientRules: c.clientRules || [], ns: c.netsuite.connectorUrl || S.nsUrl || "" }));
  const D = HUB.draft;
  const where = HUB.src ? (HUB.src.kind === "wi" ? `Azure DevOps › ${esc(HUB.src.project)} › Boards › work item ${esc(HUB.src.cfgId || "")} (area ${esc(HUB.src.cfgArea || "")})` : `Azure DevOps › ${esc(HUB.src.project)} › Repos › ${esc(HUB.src.repoName)} › hub-config.json`) : "";
  $("cfgPanel").innerHTML = S.demo ? '<h2>Shared settings</h2><div class="help">Sample mode: changes here aren\'t saved.</div>'
    : HUB.mode === "shared" || HUB.mode === "cached" ? `<h2>Shared settings</h2><div class="help">Stored in ${where || "DevOps"}${c.updatedBy ? ` · last saved by ${esc(c.updatedBy)} ${c.updatedAt ? esc(ago(new Date(c.updatedAt))) : ""}` : ""}. Everyone's Hub reads these settings. ${HUB.src && HUB.src.kind === "wi" ? "Only changes made by people on the access list count: if anyone else edits the work item, the Hub ignores it." : "Only people with permission to change that repository can save them."}${HUB.mode === "cached" ? ` <b>Couldn't reach DevOps just now (${esc(HUB.err)}), showing the last copy.</b>` : ""}</div>${HUB.cfgTampered ? `<div class="banner warn">Someone who isn't on the access list (${esc(HUB.cfgTampered.by)}) changed the settings work item${HUB.cfgTampered.at ? ` on ${esc(dfmt(HUB.cfgTampered.at))}` : ""}. The Hub ignored that change and uses the last settings saved from the Hub. Click Save changes below to write them back.</div>` : ""}<div><button class="btn2 small" type="button" id="cfgReload">Reload</button></div>`
    : HUB.mode === "nofile" ? `<h2>Shared settings: one step left</h2><div class="help">The repository <b>${esc(HUB.src.repoName)}</b> exists in ${esc(HUB.src.project)}. Click below to create the settings file with you as administrator. From then on, only people on the access list can sign in.</div><div><button class="btn" type="button" id="cfgCreate">Create the settings file</button></div>`
    : `<h2>Set up shared settings (one time, about 5 minutes)</h2>
      <div class="help">Right now these settings are only on this computer, so your team doesn't get them: their Hub shows every screen, and anyone with a DevOps token can use it. Shared settings are kept in Azure Boards work items, which everyone can read, Stakeholders too.</div>
      <ol style="margin:0;padding-left:20px;line-height:1.7">
        <li>Pick the project your support team uses. The Hub uses two areas in it, <b>Support Hub settings</b> and <b>Support Hub data</b>, and creates them if your DevOps account may. Otherwise create them first under <b>Project settings › Boards › Project configuration › Areas</b>.</li>
        <li>Make sure everyone on the list below has the right email address and access. Then click <b>Set up shared settings</b>. You become the administrator.</li>
        <li>Recommended: on the <b>Support Hub settings</b> area, deny <b>Edit work items in this node</b> to the Contributors group (see the steps below). Even without it, the Hub only accepts settings saved by an administrator.</li>
      </ol>
      <div style="display:flex;flex-wrap:wrap;gap:10px 12px;align-items:flex-end;margin-top:8px">
        <label class="field" style="flex:1 1 220px">Project<select class="inp small" id="wiProj"><option value="">Loading projects…</option></select></label>
        <label class="field" style="flex:1 1 200px">Settings area<input class="inp small" id="wiCfgArea" value="Support Hub settings"></label>
        <label class="field" style="flex:1 1 200px">Data area<input class="inp small" id="wiDataArea" value="Support Hub data"></label>
        <button class="btn" type="button" id="wiSetupBtn">Set up shared settings</button>
      </div>
      <details style="margin-top:8px"><summary style="cursor:pointer">Steps: only you can change the settings area</summary><ol style="margin:6px 0 0;padding-left:20px;line-height:1.7">
        <li>In DevOps, open the project › <b>Project settings</b> (bottom left) › <b>Boards</b> › <b>Project configuration</b> › <b>Areas</b>.</li>
        <li>On <b>Support Hub settings</b>, click <b>⋯</b> › <b>Security</b>.</li>
        <li>Select <b>Contributors</b> and set <b>Edit work items in this node</b> to <b>Deny</b>.</li>
        <li>Click <b>Add</b> (search for yourself) and set <b>Edit work items in this node</b> to <b>Allow</b> for your own account. If you still can't save afterwards, ask a Project Administrator to check, because a Deny on a group you're in can win over your own Allow.</li>
        <li>Leave <b>Support Hub data</b> as it is: everyone's Hub saves their schedule and Hub time there.</li></ol></details>
      <details style="margin-top:6px"><summary style="cursor:pointer">Prefer a DevOps repository? (needs Basic access for everyone)</summary><div class="help">Create Git repositories named <b>aht-support-hub-config</b> (Contribute for you only) and <b>aht-support-hub-data</b> (Contribute for the team), each with a README. The Hub uses them instead of work items. Stakeholders can't read repositories.</div></details>
      ${HUB.err ? `<div class="banner warn">${esc(HUB.err)}</div>` : ""}
      <div style="margin-top:8px"><button class="btn2" type="button" id="cfgReload">Check again</button></div>`;
  if (!S.demo) $("cfgPanel").innerHTML += HUB.dataSrc
    ? `<div class="help" style="margin-top:6px"><b>Shared storage: on.</b> Each person's schedule and Hub time, and the automation exclusions, are saved to ${esc(HUB.dataSrc.project)} › ${HUB.dataSrc.kind === "wi" ? `Boards (area ${esc(HUB.dataSrc.area || "")})` : `Repos › ${esc(HUB.dataSrc.repoName)}`}, so you can see them under Schedule › Show schedule for and Team › Performance.</div>`
    : `<div class="help" style="margin-top:6px"><b>Shared storage: off.</b> Schedules, Hub time and automation exclusions stay on each person's computer, so you can't see them. Setting up shared settings above switches this on too.</div>`;
  if ($("wiProj") && !$("wiProj").dataset.loaded) { $("wiProj").dataset.loaded = "1"; wiProjects().then((ps) => { const cur = store.get("sh.wiProj", "") || (devopsAll()[0] && devopsAll()[0].project) || ""; $("wiProj").innerHTML = ps.map((p) => `<option ${p === cur ? "selected" : ""}>${esc(p)}</option>`).join("") || '<option value="">No projects found</option>'; }).catch((x) => { $("wiProj").innerHTML = `<option value="">Couldn't list projects</option>`; }); }
  if (typeof lockPanel === "function") { const old = $("lockPanel"); if (old) old.outerHTML = lockPanel(); else $("cfgPanel").insertAdjacentHTML("afterend", lockPanel()); }
  renderPeopleCards(D); renderKpiSetup(D); renderKeyClients(D);
  $("acClients").value = Object.entries(D.clientTypes || {}).map(([n, t]) => `${n} = ${t}`).join("\n");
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
  if (e.target.closest("#cfgReload")) { HUB.cfgAt = 0; HUB.draft = null; await hubGate(true); render(); return; }
  if (e.target.closest("#wiSetupBtn")) {
    const project = $("wiProj").value, ca = $("wiCfgArea").value.trim(), da = $("wiDataArea").value.trim();
    if (!project) { banner("err", "Pick the project."); return; }
    if (!ca || !da || ca === da) { banner("err", "Give the settings and the data area different names."); return; }
    const me = S.me || {};
    if (!me.email) { banner("err", "The Hub doesn't know who you are yet. Click Refresh first."); return; }
    const cfg = normaliseCfg({ ...HUB.cfg, people: HUB.draft ? HUB.draft.people : HUB.cfg.people });
    if (!cfg.people.some((p) => lc(p.email) === lc(me.email))) cfg.people.unshift({ email: lc(me.email), name: me.name, role: "admin", active: true, max: 10, products: [], clientTypes: [], strategic: true, leaveFrom: "", leaveTo: "" });
    cfg.people.forEach((p) => { if (lc(p.email) === lc(me.email)) { p.role = "admin"; p.active = true; } });
    cfg.owner = lc(me.email);
    if (!confirm(`Set up shared settings in ${project}? From then on only the ${cfg.people.filter((p) => p.active !== false).length} active people on the list can open the Hub, with the access set on their card.`)) return;
    const btn = e.target.closest("#wiSetupBtn"); btn.disabled = true; btn.textContent = "Setting up…";
    try {
      store.set("sh.wiProj", project);
      cfg.updatedAt = new Date().toISOString(); cfg.updatedBy = me.name || me.email;
      await wiSetup(project, ca, da, cfg);
      HUB.draft = null; HUB.cfgAt = 0; await hubGate(true); render();
      banner("info", "Shared settings are set up. Your team gets them the next time their Hub refreshes.");
    } catch (x) { banner("err", esc(x.message)); btn.disabled = false; btn.textContent = "Set up shared settings"; }
    return;
  }
  if (e.target.closest("#cfgCreate")) {
    const cfg = normaliseCfg({ ...HUB.cfg, people: HUB.draft ? HUB.draft.people : HUB.cfg.people });
    const me = S.me || {};
    if (!cfg.people.some((p) => lc(p.email) === lc(me.email))) cfg.people.unshift({ email: lc(me.email), name: me.name, role: "admin", active: true, max: 10, products: [], clientTypes: [], strategic: true, leaveFrom: "", leaveTo: "" });
    cfg.people.forEach((p) => { if (lc(p.email) === lc(me.email)) { p.role = "admin"; p.active = true; } });
    try { HUB.mode = "shared"; await saveCfg(cfg, "settings created"); HUB.draft = null; banner("info", "Shared settings created. You're the administrator. Add your team below."); await hubGate(true); render(); }
    catch (x) { HUB.mode = "nofile"; banner("err", esc(x.message)); }
  }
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
  if (!S.demo && (HUB.mode === "shared") && !D.people.some((p) => lc(p.email) === lc(me.email) && p.active !== false) && !confirm("You're removing yourself from the access list, so you won't be able to open the Hub. Continue?")) return;
  if (D.ns && typeof nsLinkOk === "function" && !nsLinkOk(D.ns)) { banner("err", "The NetSuite connector link doesn't look right. It should contain netsuite.com and scriptlet.nl."); return; }
  const badRule = (D.clientRules || []).find((r) => String(r.client || "").trim() && !(r.people || []).some(Boolean));
  if (badRule) { banner("err", `Choose at least one consultant for the key client “${esc(badRule.client)}”.`); return; }
  const stale = (D.kpis || []).find((x) => x.k === "stale");
  const next = normaliseCfg({ ...HUB.cfg, people: D.people, targets: { ...D.targets, ...(stale && stale.days ? { updateDays: Number(stale.days) } : {}) }, kpis: D.kpis, clientRules: (D.clientRules || []).filter((r) => String(r.client || "").trim()).map((r) => ({ client: String(r.client).trim(), people: (r.people || []).filter(Boolean).map(lc), mode: r.mode === "prefer" ? "prefer" : "always" })), clientTypes: D.clientTypes, netsuite: { ...HUB.cfg.netsuite, connectorUrl: D.ns } });
  try {
    const where = await saveCfg(next, "people, targets and clients");
    if (D.ns && !store.get("sh.nsUrl", "")) { S.nsUrl = D.ns; if (typeof renderNsInfo === "function") renderNsInfo(); }
    HUB.draft = null; applyCfg();
    banner("info", where === "shared" ? "Saved. Everyone's Hub uses these settings from now on." : where === "local" ? "Saved on this computer. Set up shared settings (top of this page) to manage sign-in for your team." : "Saved (sample).");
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
    HUB.cfgAt = 0;                                                   // re-read shared settings too
    await refresh();
  } finally { b.disabled = false; b.querySelector("span").textContent = "Refresh"; }
}

/* ---------- sign-in screen ---------- */
function openLogin() {
  $("settings").classList.add("login");
  $("setH").textContent = "Sign in";
  openSettings();
}
$("settings").addEventListener("close", () => { $("settings").classList.remove("login"); $("setH").textContent = "Your connection"; });
$("signOutBtn").addEventListener("click", () => {
  if (!confirm("Sign out of the AHT Support Hub on this computer?")) return;
  store.del("sh.pat"); try { sessionStorage.removeItem("sh.pat"); } catch (e) {}
  store.del("sh.cfgShared"); store.del("sh.me");
  if (typeof msaSignOut === "function") msaSignOut(); S.pat = ""; location.reload();
});
$("deniedRetry").addEventListener("click", () => { HUB.cfgAt = 0; refresh(); });
$("deniedSwitch").addEventListener("click", () => { hideDenied(); openLogin(); });

/* ---------- start-up: use the last known role until DevOps confirms it ---------- */
(function () {
  const cached = store.get("sh.cfgShared", null);
  S.me = S.me || store.get("sh.me", null);
  if (cached && S.me) {
    HUB.cfg = normaliseCfg(cached); HUB.mode = "cached";
    const p = findPerson(S.me); HUB.role = p && p.role === "admin" ? "admin" : "staff";
  } else HUB.cfg = normaliseCfg(store.get("sh.cfgLocal", null));
  if (!store.get("sh.v2seen", false)) { S.view = "day"; store.set("sh.v2seen", true); }
  if (S.ct && !S.ct.hideInit) { S.ct.hide = [...new Set([...(S.ct.hide || []), "Internal ID"])]; S.ct.hideInit = true; saveCt(); }
  applyRole();
})();

// Your own KPI measurements and the scorecard's "This week" section. run: node tests/kpi_custom.test.js
const E = require("../src/engine.js");
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 400)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const DAY = 86400000;
// ---------- engine ----------
const now = new Date("2026-12-10T12:00:00").getTime();           // a Thursday
const ago = (d) => new Date(now - d * DAY).toISOString();
const d = {
  cases: [
    { key: "1", closed: true, created: ago(10), closedAt: ago(1), category: "Payroll", status: "Closed" },
    { key: "2", closed: true, created: ago(5), closedAt: ago(2), category: "Finance", status: "Closed" },
    { key: "3", closed: false, created: ago(2), modified: ago(1), category: "Payroll", status: "In Progress" },
    { key: "4", closed: false, created: ago(20), modified: ago(15), category: "HR", status: "Escalated" },
    { key: "5", closed: true, created: ago(30), closedAt: ago(9), category: "Payroll", status: "Closed" },
  ],
  devops: [
    { closed: true, closedDate: ago(1), state: "Closed", type: "Bug" },
    { closed: true, closedDate: ago(8), state: "Closed", type: "Bug" },
    { closed: false, changed: ago(3), state: "Active", type: "Bug", created: ago(4) },
    { closed: false, changed: ago(1), state: "New", type: "Task" },
  ],
  allocations: [{ caseKey: "9", at: ago(1) }, { caseKey: "3", at: ago(2) }, { caseKey: "8", at: ago(10) }],
};
const k = (x) => E.customKpiValue({ custom: true, k: "c_t", ...x }, d, now);
ok("count: cases closed in the last 7 days", k({ what: "cases", which: "closed", days: 7, calc: "count" }) === 2);
ok("count with words: Payroll cases closed in 7 days", k({ what: "cases", which: "closed", days: 7, field: "category", words: ["payroll"], calc: "count" }) === 1);
ok("doesn't contain", k({ what: "cases", which: "open", field: "category", words: ["Payroll"], not: true, calc: "count" }) === 1);
ok("percentage of open cases escalated", k({ what: "cases", which: "open", field: "status", words: ["Escalat"], calc: "pct" }) === 50);
ok("average days open of open cases", k({ what: "cases", which: "open", calc: "avgDays" }) === 11);
ok("DevOps: open bugs", k({ what: "devops", which: "open", field: "type", words: ["Bug"], calc: "count" }) === 1);
ok("DevOps: not updated in 2 days", k({ what: "devops", which: "notUpdated", days: 2, calc: "count" }) === 1);
ok("plain description", E.describeKpi({ what: "cases", which: "closed", days: 30, field: "category", words: ["Payroll", "Tax"], calc: "count" }) === "Cases closed in the last 30 days where Category contains Payroll or Tax", E.describeKpi({ what: "cases", which: "closed", days: 30, field: "category", words: ["Payroll", "Tax"], calc: "count" }));
{
  const kpis = [{ k: "open", on: true, target: 10 }, { k: "c_a", custom: true, on: true, label: "Payroll closed", what: "cases", which: "closed", days: 30, field: "category", words: ["Payroll"], calc: "count", better: "high", target: 3 }];
  const r = E.computeKpisCfg(d, { name: "X", kpiTargets: { c_a: 1 } }, kpis, now);
  const row = r.rows.find((y) => y.k === "c_a");
  ok("scorecard: own measurement is on it with its name", row && row.l === "Payroll closed" && row.value === 2);
  ok("scorecard: everyone has the same target (a personal one is ignored)", row && row.target === Number(kpis.find((y) => y.k === "c_a").target) && !row.own, row);
  ok("scorecard: switched off = not shown", !E.computeKpisCfg(d, {}, [{ ...kpis[1], on: false }], now).rows.length);
}
// week: Mon 7 Dec – Sun 13 Dec
const w = E.weekRange(now);
ok("week starts Monday", new Date(w.start).getDay() === 1 && new Date(w.start).getDate() === 7 && w.end - w.start === 7 * DAY);
const p = { name: "Lerato", workDays: ["1", "2", "3", "4", "5"], leaveFrom: "2026-12-07", leaveTo: "2026-12-08", halfDays: [{ date: "2026-12-11", part: "pm" }] };
ok("leave days this week: 2 full + 1 half", E.leaveDaysInWeek(p, now) === 2.5, E.leaveDaysInWeek(p, now));
ok("several leave stretches add up; project days aren't leave", E.leaveDaysInWeek({ away: [{ from: "2026-12-07", to: "2026-12-07", kind: "leave" }, { from: "2026-12-09", to: "2026-12-10", kind: "leave" }, { from: "2026-12-11", to: "2026-12-11", kind: "project" }] }, now) === 3);
ok("away on a project day: no cases then", E.onLeave({ away: [{ from: "2026-12-10", to: "2026-12-10", kind: "project" }] }, now) && !E.onLeave({ away: [{ from: "2026-12-11", to: "2026-12-12", kind: "project" }] }, now));
ok("older single leave dates still work", E.onLeave({ leaveFrom: "2026-12-09", leaveTo: "2026-12-11" }, now) && E.awayRanges({ leaveFrom: "2026-12-09", leaveTo: "2026-12-11", away: [{ from: "2026-12-20", to: "2026-12-21", kind: "project" }] }).length === 2);
ok("leave over a weekend doesn't count", E.leaveDaysInWeek({ leaveFrom: "2026-12-12", leaveTo: "2026-12-20" }, now) === 0);
const ws = E.weekStatus(d, p, now);
ok("cases assigned this week (given by the Hub + opened)", ws.assigned === 2, ws);   // 9 (given by the Hub) and 3 (given and opened); 8 was last week
ok("cases closed this week", ws.casesClosed === 2, ws);
ok("DevOps closed this week", ws.devopsClosed === 1, ws);
// ---------- screens ----------
(async () => {
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
    w.localStorage.setItem("sh.demoAs", JSON.stringify("admin"));
    require(require("path").join(__dirname, "./_unlock.js"))(w, html);
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true; w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
  } });
  const t = { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1500);
  t.E('show("day")'); await wait(200);
  const wk = t.d.getElementById("dayWeek");
  ok("My day scorecard: This week section", wk && /This week/.test(wk.textContent) && ["New cases to me", "Leave days", "CRM cases closed", "DevOps items closed"].every((x) => wk.textContent.includes(x)), wk && wk.textContent);
  t.E('show("perf")'); await wait(200);
  ok("Performance: This week columns", /This week/.test(t.d.getElementById("pfHead").textContent) && /DevOps closed/.test(t.d.getElementById("pfHead").textContent) && t.d.querySelectorAll("#pfRows tr:first-child td.pfwk").length === 4);
  t.E('show("access")'); await wait(200);
  t.d.getElementById("kbNew").click(); await wait(50);
  ok("Create your own: the form opens", !!t.d.getElementById("kpiBuild"));
  const set = (k, v) => { const el = t.d.querySelector(`[data-kb="${k}"]`); el.value = v; el.dispatchEvent(new t.w.Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); };
  set("label", "Open bugs"); set("what", "devops"); await wait(20); set("which", "open"); await wait(20); set("field", "type"); await wait(20);
  t.E('chipSet("kbwords", ["Bug"])'); await wait(20);
  set("better", "low"); await wait(20); set("target", "2");
  ok("Create your own: reads in plain words with a live preview", /DevOps items that are open where Type contains Bug/.test(t.d.getElementById("kbDesc").textContent) && /Right now/.test(t.d.getElementById("kbPrev").textContent), t.d.getElementById("kbDesc").textContent);
  t.d.getElementById("kbSave").click(); await wait(50);
  ok("Create your own: listed in KPI targets as Your own", /Open bugs/.test(t.d.getElementById("acKpis").textContent) && /Your own/.test(t.d.getElementById("acKpis").textContent) && !t.d.getElementById("kpiBuild"));
  t.d.getElementById("acSave").click(); await wait(300);
  const saved = t.E("HUB.cfg");
  ok("saved with the settings", saved.kpis.some((x) => x.custom && x.label === "Open bugs" && x.what === "devops" && x.words[0] === "Bug" && x.target === 2), saved.kpis.filter((x) => x.custom));
  t.E('show("day")'); await wait(200);
  ok("on My day's scorecard", /Open bugs/.test(t.d.getElementById("dayKpis").textContent));
  t.E('show("access")'); await wait(200);
  t.d.querySelector("[data-kedit]").click(); await wait(50);
  ok("Edit opens it again", t.d.querySelector('[data-kb="label"]').value === "Open bugs");
  t.d.getElementById("kbCancel").click(); await wait(20);
  t.d.querySelector("[data-kdel]").click(); await wait(50);
  ok("Remove takes it off", !/Open bugs/.test(t.d.getElementById("acKpis").textContent));
  // work that leaves the Hub counts as closed for its person
  {
    t.E('show("day")'); await wait(200);
    const me = t.E('JSON.stringify(meP())');
    const before = JSON.parse(t.E(`JSON.stringify(ENGINE.weekStatus(personData(${me}), ${me}))`));
    const ck = t.E('casesOf(meP()).find((c) => c && !c.closed).key');
    const doId = t.E('S.items.find((i) => !isDoClosed(i)).id');
    ok("gone: open work is remembered", !!t.E(`store.get("sh.seenOpen").c["${ck}"]`) && !!t.E(`store.get("sh.seenOpen").d["${doId}"]`));
    t.E(`delete tabCrm().rows["${ck}"]; S.items = S.items.filter((i) => i.id !== ${doId}); S.team = S.team.filter((i) => i.id !== ${doId}); S.linked = (S.linked || []).filter((i) => i.id !== ${doId})`);
    const after = JSON.parse(t.E(`JSON.stringify(ENGINE.weekStatus(personData(${me}), ${me}))`));
    ok("gone: a case no longer in the Hub counts as closed this week", after.casesClosed === (before.casesClosed || 0) + 1 && after.casesGone === 1, { before, after });
    ok("gone: a DevOps item no longer in the Hub counts as closed this week", after.devopsClosed === before.devopsClosed + 1 && after.devopsGone === 1, { before, after });
    t.E("renderDay()"); await wait(50);
    ok("gone: the This week tiles say so", /incl\. 1 no longer in the Hub/.test(t.d.getElementById("dayWeek").textContent));
    ok("gone: Cases closed KPI counts it too", t.E(`(() => { const k = ENGINE.computeKpisCfg(personData(meP()), meP(), [{ k: "closedWeek", on: true, target: 1, days: 7 }]); return k.rows[0].value; })()`) >= 1);
    // a half-loaded list is not taken as everything closed
    const nOpen = t.E('Object.keys(store.get("sh.seenOpen").c).length');
    t.E('window.__rows = tabCrm().rows; tabCrm().rows = Object.fromEntries(Object.entries(tabCrm().rows).slice(0, 1))');
    t.E('personData(meP())');
    ok("gone: a big drop at once is ignored", Object.keys(t.E('store.get("sh.gone").c')).length === 1 && t.E('Object.keys(store.get("sh.seenOpen").c).length') === nOpen);
    t.E('tabCrm().rows = window.__rows; personData(meP())');
  }
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

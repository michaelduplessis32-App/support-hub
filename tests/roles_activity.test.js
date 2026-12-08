// Administrator or user; users see only My day and Schedule; time on the Hub (run: node tests/roles_activity.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 400)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
function start(as) {
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
    w.localStorage.setItem("sh.demoAs", JSON.stringify(as));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true; w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
}
const vis = (t, v) => { const b = t.d.querySelector(`#sideNav [data-view="${v}"]`); return !!b && !b.hidden; };
(async () => {
  // ---------- a user ----------
  let t = start("staff");
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1500);
  ok("user: only My day and Schedule in the menu", vis(t, "day") && vis(t, "sched") && ["crmall", "team", "auto", "access", "prio"].every((v) => !vis(t, v)));
  for (const v of ["crmall", "crm", "links", "team", "perf", "access", "prio", "auto"]) { t.E(`show("${v}")`); await wait(30); ok(`user: ${v} can't be opened`, t.E("S.view") === "day"); }
  t.E('show("day")'); await wait(200);
  ok("user: no 'Show My day for'", t.E("getComputedStyle(document.getElementById('dayAs').closest('label')).display") === "none");
  ok("user: no 'Not assigned yet'", !t.d.getElementById("dayUnassigned").textContent.trim());
  t.E('S.dayAs = "lerato@example.com"; renderDay()'); await wait(100);
  ok("user: always their own day", t.E("dayPerson().self") === true);
  ok("user: labelled User", /User \(sample\)/.test(t.d.getElementById("whoRole").textContent));

  // ---------- the administrator ----------
  t = start("admin");
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1500);
  ok("admin: every screen", ["day", "sched", "crmall", "team", "auto", "access"].every((v) => vis(t, v)));
  t.E('show("access")'); await wait(200);
  const card = () => [...t.d.querySelectorAll("#acCards .pcard")].find((c) => /Lerato/.test(c.textContent));
  card().querySelector("[data-pa-open]").click(); await wait(50);
  const sel = card().querySelector('[data-k="role"]');
  ok("admin: access can be set per person", !!sel && sel.value === "staff" && /only their own work/.test(card().textContent));
  sel.value = "admin"; sel.dispatchEvent(new t.w.Event("input", { bubbles: true })); sel.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(50);
  ok("admin: card shows the new access", /Administrator/.test(card().querySelector(".pchips").textContent) && /every screen/.test(card().textContent));
  const ownSel = [...t.d.querySelectorAll("#acCards .pcard")].find((c) => /You/.test(c.querySelector(".pname b").textContent));
  ownSel.querySelector("[data-pa-open]").click(); await wait(50);
  ok("admin: the main administrator can't be made a user", [...t.d.querySelectorAll("#acCards .pcard")].find((c) => /You/.test(c.querySelector(".pname b").textContent)).querySelector("select[disabled]") !== null);
  t.d.getElementById("acSave").click(); await wait(500);
  ok("admin: saved, Lerato is now an administrator", t.E('HUB.cfg.people.find((p) => p.email === "lerato@example.com").role') === "admin");
  t.d.querySelector('[data-acf="admin"]').click(); await wait(50);
  ok("admin: filter administrators", t.d.querySelectorAll("#acCards .pcard").length === 2);
  ok("normalise keeps more than one administrator", t.E('normaliseCfg(HUB.cfg).people.filter((p) => p.role === "admin").length') === 2);

  // ---------- time on the Hub ----------
  t.E('show("perf")'); await wait(800);
  const panel = t.d.getElementById("actPanel");
  ok("activity: panel on Performance", !!panel && /Time on the Support Hub/.test(panel.textContent));
  ok("activity: a row per person with totals", panel.querySelectorAll("tbody tr").length === t.E("people().filter((p) => p.email).length") && /h/.test(panel.querySelector("tbody").textContent));
  ok("activity: 14 days of bars", panel.querySelector(".actspark").children.length === 14);
  ok("activity: says only time is recorded", /Only the time is recorded/.test(panel.textContent));
  panel.querySelector('[data-act-p="today"]').click(); await wait(50);
  ok("activity: sort by today", t.d.querySelector('#actPanel [data-act-p="today"]').getAttribute("aria-pressed") === "true");
  // the counter itself
  t.E('S.demo = false; S.me = { email: "a@x.com", name: "A" }; HUB.dataSrc = null; localStorage.removeItem("sh.actDays")');
  t.E("ACT.lastInput = Date.now()");
  ok("counter: an active minute counts", t.E("actTick()") === true && t.E('Object.values(store.get("sh.actDays", {}))[0].min') === 1);
  t.E("ACT.lastInput = Date.now() - 6 * 60000");
  ok("counter: idle for 5 minutes doesn't count", t.E("actTick()") === false && t.E('Object.values(store.get("sh.actDays", {}))[0].min') === 1);
  t.d.dispatchEvent(new t.w.Event("keydown"));
  ok("counter: typing makes it count again", t.E("actTick()") === true);
  // two computers add up; saving keeps the other computer's time
  const s = JSON.parse(t.E(`JSON.stringify(actSummary(actMerge({ devices: { a: { days: { [actDay()]: { min: 30, first: "08:00", last: "09:00" } } }, b: { days: { [actDay()]: { min: 45, first: "07:30", last: "12:00" } } } } })))`));
  ok("summary: computers add up", s.today === 75 && s.todayFirst === "07:30" && /12:00/.test(s.last), s);
  t.E(`HUB.dataSrc = { project: "p", repoId: "r", branch: "refs/heads/main" }; window.__w = null;
    readRepoJson = async () => ({ devices: { other: { days: { "2026-12-01": { min: 99 } } } } });
    writeRepoJson = async (src, path, obj) => { window.__w = { path, obj }; };
    ACT.dirty = 1; actSave();`);
  await wait(100);
  const w = JSON.parse(t.E("JSON.stringify(window.__w)"));
  ok("save: to /activity/<email>.json, other computers kept", w && w.path === "/activity/a@x.com.json" && w.obj.devices.other.days["2026-12-01"].min === 99 && Object.keys(w.obj.devices).length === 2, w);
  ok("save: nothing about what was done", !/case|devops|subject/i.test(JSON.stringify(w.obj.devices)));
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

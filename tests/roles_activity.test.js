// Administrator or user; users see only My day and Schedule; time on the Hub (run: node tests/roles_activity.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 400)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
function start(as) {
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
    try { if (!w.crypto || !w.crypto.subtle) Object.defineProperty(w, "crypto", { value: require("crypto").webcrypto, configurable: true }); } catch (e) { /* has one */ }
    w.localStorage.setItem("sh.demoAs", JSON.stringify(as));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true; w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
}
const vis = (t, v) => { const b = t.d.querySelector(`#sideNav [data-view="${v}"]`); return !!b && !b.hidden; };
(async () => {
  // ---------- locked: everyone sees every section, four are locked ----------
  const crypto = require("crypto");
  const salt = crypto.randomBytes(16).toString("base64"), TEST_PW = "test-only-pass-42";
  const testLock = JSON.stringify({ salt, iter: 1000, hash: crypto.pbkdf2Sync(TEST_PW, Buffer.from(salt, "base64"), 1000, 32, "sha256").toString("base64") });
  let t = start("staff");
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1500);
  t.E(`HUB.cfg.lock = ${testLock}`);
  ok("everyone sees every section; Enhancements is gone", ["day", "sched", "crmall", "team", "auto", "access"].every((v) => vis(t, v)) && !vis(t, "prio"));
  ok("Not assigned, Team, CRM Cases, Automation and Settings are locked", ["unas", "team", "crmall", "auto", "access"].every((v) => !!t.d.querySelector(`#sideNav [data-view="${v}"] .navlock`)) && !t.d.querySelector('#sideNav [data-view="sched"] .navlock'));
  t.E('show("day")'); await wait(200);
  ok("locked: no 'Show My day for'", t.E("getComputedStyle(document.getElementById('dayAs').closest('label')).display") === "none");
  ok("locked: no 'Not assigned yet'", !t.d.getElementById("dayUnassigned").textContent.trim());
  t.E('S.dayAs = "lerato@example.com"; renderDay()'); await wait(100);
  ok("locked: always their own day", t.E("dayPerson().self") === true);
  ok("locked: no count of unassigned cases", t.d.getElementById("unasCount").hidden);
  for (const v of ["unas", "crmall", "crm", "links", "team", "perf", "access", "auto"]) { t.E(`show("${v}")`); await wait(30); ok(`locked: ${v} doesn't open by itself`, t.E("S.view") === "day"); }
  // clicking a locked section asks for the password
  t.d.querySelector('#sideNav [data-view="team"]').click(); await wait(300);
  const dlg = t.d.getElementById("lockDlg");
  ok("click a locked section: asks for the administrator password", dlg && dlg.open && /Team is for the administrator/.test(dlg.textContent) && t.E("S.view") === "day");
  const pw = t.d.getElementById("lockPw"), form = dlg.querySelector("form");
  pw.value = "wrong"; form.dispatchEvent(new t.w.Event("submit", { bubbles: true, cancelable: true })); await wait(300);
  ok("wrong password: refused", /isn't right/.test(t.d.getElementById("lockMsg").textContent) && t.E("S.view") === "day" && t.E("HUB.role") === "staff");
  for (let i = 0; i < 4; i++) { pw.value = "wrong" + i; form.dispatchEvent(new t.w.Event("submit", { bubbles: true, cancelable: true })); await wait(200); }
  pw.value = TEST_PW; form.dispatchEvent(new t.w.Event("submit", { bubbles: true, cancelable: true })); await wait(300);
  ok("after 5 wrong tries: wait 30 seconds", /Wait \d+ seconds/.test(t.d.getElementById("lockMsg").textContent) && t.E("S.view") === "day");
  t.E("LOCK.waitUntil = 0"); t.E(`HUB.cfg.lock = ${testLock}`);
  pw.value = TEST_PW; form.dispatchEvent(new t.w.Event("submit", { bubbles: true, cancelable: true })); await wait(600);
  ok("right password: opens the section", !dlg.open && t.E("S.view") === "team" && t.E("HUB.role") === "admin");
  ok("unlocked: no locks, Lock button shown, My day's administrator parts back", !t.d.querySelector("#sideNav .navlock") && !t.d.getElementById("lockBtn").hidden);
  ok("the password itself is never stored", !JSON.stringify(t.w.localStorage).includes(TEST_PW) && !JSON.stringify(t.w.sessionStorage).includes(TEST_PW) && !/P@ss/.test(require("fs").readFileSync(__dirname + "/../index.html", "utf8")));
  // change the password
  t.E('show("access")'); await wait(300);
  t.d.getElementById("lockNew1").value = "a-new-long-pass"; t.d.getElementById("lockNew2").value = "a-new-long-pass";
  t.d.getElementById("lockChange").click(); await wait(1500);
  ok("password changed: the old one no longer works", (await t.E('lockVerify("a-new-long-pass")')) === true && (await t.E(`lockVerify("${TEST_PW}")`)) === false && t.E("isUnlocked()"));
  // lock again
  t.d.getElementById("lockBtn").click(); await wait(300);
  ok("Lock: back to My day, sections locked", t.E("S.view") === "day" && t.E("HUB.role") === "staff" && !!t.d.querySelector('#sideNav [data-view="team"] .navlock'));
  // "Show My day for": Michael only, locked or not
  const asShown = () => !t.d.getElementById("dayAs").closest("label").hidden;
  t.E('S.demo = false; HUB.role = "staff"; S.me = { name: "Michael du Plessis", email: "michael@altron.com" }; renderDay()');
  ok("Show My day for: Michael sees it, even locked", asShown() && /Me/.test(t.d.getElementById("dayAs").textContent));
  t.E('HUB.role = "admin"; S.me = { name: "Lerato Mokoena", email: "lerato@altron.com" }; S.dayAs = "you@example.com"; renderDay()');
  ok("Show My day for: nobody else, even unlocked", !asShown() && t.E("dayPerson().self") === true);
  t.E('S.demo = true; S.me = { name: "You", email: "you@example.com" }; S.dayAs = ""');
  // unlock for the rest
  t.E('store.set("sh.demoAs", "admin"); applyRole()');

  // ---------- time on the Hub ----------
  t.E('show("perf")'); await wait(1200);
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

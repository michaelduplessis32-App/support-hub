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
  ok("locked: only My day and Schedule in the menu; Enhancements and CRM Cases are gone", ["day", "sched"].every((v) => vis(t, v)) && !vis(t, "prio") && !t.d.querySelector('#sideNav [data-view="crmall"]'));
  ok("locked: Not assigned, Team, Automation and Settings are hidden until the PIN is typed in", ["unas", "team", "auto", "access"].every((v) => t.d.querySelector(`#sideNav [data-view="${v}"]`).hidden) && !t.d.querySelector("#sideNav .navlock"));
  ok("locked: Unlock button at the bottom left, next to Account and Sign out", !t.d.getElementById("lockBtn").hidden && /Unlock/.test(t.d.getElementById("lockBtn").textContent) && t.d.getElementById("lockBtn").parentElement === t.d.getElementById("settingsBtn").parentElement);
  t.E('show("day")'); await wait(200);
  ok("locked: no 'Show My day for'", t.E("getComputedStyle(document.getElementById('dayAs').closest('label')).display") === "none");
  ok("locked: no 'Not assigned yet'", !t.d.getElementById("dayUnassigned").textContent.trim());
  t.E('S.dayAs = "lerato@example.com"; renderDay()'); await wait(100);
  ok("locked: always their own day", t.E("dayPerson().self") === true);
  ok("locked: no count of unassigned cases", t.d.getElementById("unasCount").hidden);
  for (const v of ["unas", "crmall", "crm", "links", "team", "perf", "access", "auto"]) { t.E(`show("${v}")`); await wait(30); ok(`locked: ${v} doesn't open by itself`, t.E("S.view") === "day"); }
  // the Unlock button asks for the PIN
  t.d.getElementById("lockBtn").click(); await wait(300);
  const dlg = t.d.getElementById("lockDlg");
  ok("Unlock: asks for the administrator password", dlg && dlg.open && /Not assigned, Team, Automation and Settings are for the administrator/.test(dlg.textContent) && t.E("S.view") === "day");
  const pw = t.d.getElementById("lockPw"), form = dlg.querySelector("form");
  pw.value = "wrong"; form.dispatchEvent(new t.w.Event("submit", { bubbles: true, cancelable: true })); await wait(300);
  ok("wrong password: refused", /isn't right/.test(t.d.getElementById("lockMsg").textContent) && t.E("S.view") === "day" && t.E("HUB.role") === "staff");
  for (let i = 0; i < 4; i++) { pw.value = "wrong" + i; form.dispatchEvent(new t.w.Event("submit", { bubbles: true, cancelable: true })); await wait(200); }
  pw.value = TEST_PW; form.dispatchEvent(new t.w.Event("submit", { bubbles: true, cancelable: true })); await wait(300);
  ok("after 5 wrong tries: wait 30 seconds", /Wait \d+ seconds/.test(t.d.getElementById("lockMsg").textContent) && t.E("S.view") === "day");
  t.E("LOCK.waitUntil = 0"); t.E(`HUB.cfg.lock = ${testLock}`);
  pw.value = TEST_PW; form.dispatchEvent(new t.w.Event("submit", { bubbles: true, cancelable: true })); await wait(600);
  ok("right password: unlocked, still on My day", !dlg.open && t.E("S.view") === "day" && t.E("HUB.role") === "admin");
  ok("unlocked: the four sections appear; the button now says Lock", ["unas", "team", "auto", "access"].every((v) => vis(t, v)) && /Lock/.test(t.d.getElementById("lockBtn").textContent) && !/Unlock/.test(t.d.getElementById("lockBtn").textContent));
  ok("the password itself is never stored", !JSON.stringify(t.w.localStorage).includes(TEST_PW) && !JSON.stringify(t.w.sessionStorage).includes(TEST_PW) && !/P@ss/.test(require("fs").readFileSync(__dirname + "/../index.html", "utf8")));
  // change the password
  t.E('show("access")'); await wait(300);
  t.d.getElementById("lockNew1").value = "a-new-long-pass"; t.d.getElementById("lockNew2").value = "a-new-long-pass";
  t.d.getElementById("lockChange").click(); await wait(1500);
  ok("password changed: the old one no longer works", (await t.E('lockVerify("a-new-long-pass")')) === true && (await t.E(`lockVerify("${TEST_PW}")`)) === false && t.E("isUnlocked()"));
  // lock again
  t.d.getElementById("lockBtn").click(); await wait(300);
  ok("Lock: back to My day, sections hidden again", t.E("S.view") === "day" && t.E("HUB.role") === "staff" && t.d.querySelector('#sideNav [data-view="team"]').hidden && /Unlock/.test(t.d.getElementById("lockBtn").textContent));
  // "Show My day for": Michael only, locked or not
  const asShown = () => !t.d.getElementById("dayAs").closest("label").hidden;
  t.E('S.demo = false; HUB.role = "staff"; S.me = { name: "Michael du Plessis", email: "michael@altron.com" }; renderDay()');
  ok("Show My day for: Michael sees it, even locked", asShown() && /Me/.test(t.d.getElementById("dayAs").textContent));
  t.E('HUB.role = "admin"; S.me = { name: "Lerato Mokoena", email: "lerato@altron.com" }; S.dayAs = "you@example.com"; renderDay()');
  ok("Show My day for: nobody else, even unlocked", !asShown() && t.E("dayPerson().self") === true);
  t.E('S.demo = true; S.me = { name: "You", email: "you@example.com" }; S.dayAs = ""');
  // unlock for the rest
  t.E('store.set("sh.demoAs", "admin"); applyRole()');

  // ---------- time on the Hub: removed with shared storage ----------
  t.E('show("perf")'); await wait(300);
  ok("no Hub-time panel any more", !t.d.getElementById("actPanel"));
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

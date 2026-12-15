// 3CX calls, Phase A: who is calling, their cases, a new case, Call buttons (run: node tests/calls.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 500)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
function start(as = "admin", pre = {}, url = "https://michaelduplessis32-app.github.io/support-hub/") {
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url, beforeParse(w) {
    w.localStorage.setItem("sh.demoAs", JSON.stringify(as)); Object.entries(pre).forEach(([k, v]) => w.localStorage.setItem(k, JSON.stringify(v)));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event("close")); };
    w.confirm = () => true; w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
    w.URL.createObjectURL = () => "blob:pic"; w.URL.revokeObjectURL = () => {};
    if (!w.CSS) w.CSS = {}; if (!w.CSS.escape) w.CSS.escape = (s) => String(s).replace(/["\\]/g, "\\$&");
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
}
const fire = (t, el, ev) => el.dispatchEvent(new t.w.Event(ev, { bubbles: true }));
(async () => {
  const t = start();
  t.w.open = (u, n) => { t.w.__opened = [u, n]; return null; };
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1500);
  const q = (s) => t.d.querySelector("#callBody " + s), body = () => t.d.getElementById("callBody").textContent.replace(/\s+/g, " ");
  ok("Caller: a button at the top of every screen", !!t.d.querySelector("[data-caller]"));
  // a case for Cloverleaf in the Hub, so its cases show
  const k = t.E(`Object.keys(tabCrm().rows).find((k) => !caseInfo(k).closed)`);
  t.E(`tabCrm().rows["${k}"].client = "C3101 Cloverleaf Dental"`);
  await t.E('callShow("+27 21 555 7700", "incoming")'); await wait(700);
  ok("incoming call: the number, shown the South African way", /Call from 021 555 7700/.test(body()), body().slice(0, 200));
  ok("incoming call: NetSuite says who it is (the client's number)", /Cloverleaf Dental/.test(body()) && /C3101/.test(body()) && /Practice 0789012/.test(body()));
  ok("incoming call: the client's open CRM cases", new RegExp(`Open CRM cases \\(\\d+\\)`).test(body()) && !!q(`[data-call-case="${k}"]`));
  ok("incoming call: DevOps items and closed cases sections", /DevOps items \(\d+\)/.test(body()));
  ok("incoming call: + New case for this client and Call back", !!q("[data-call-new]") && !!q('[data-call="+27 21 555 7700"]'));
  // a contact's number: the contact is suggested too
  await t.E('callShow("0115550101", "incoming")'); await wait(700);
  ok("a contact's number: the contact and their client", /Thandi Mokoena/.test(body()) && /Cloverleaf Dental/.test(body()));
  q("[data-call-new]").click(); await wait(900);
  const nb = t.d.getElementById("ncBody");
  ok("New case from the call: the client, contact and number filled in", /Cloverleaf Dental/.test(nb.textContent) && nb.querySelector('[data-nc="contact"]').value === "c1" && nb.querySelector('[data-nc="phone"]').value === "011 555 0101", { contact: nb.querySelector('[data-nc="contact"]').value, phone: nb.querySelector('[data-nc="phone"]').value });
  t.d.querySelector("#ncBody [data-nc-close]").click();
  // an unknown number: search, and it's remembered
  await t.E('callShow("083 111 2222", "incoming")'); await wait(700);
  ok("unknown number: says so, with a search and New case", /isn't known yet/.test(body()) && !!q("#callQ") && !!q("[data-call-new]"));
  const qi = q("#callQ"); qi.value = "Hopelands"; fire(t, qi, "input"); q("[data-call-find]").click(); await wait(600);
  q("[data-call-use]").click(); await wait(100);
  ok("unknown number: choosing the client shows them", /Hopelands Farming/.test(body()) && /chosen by you/.test(body()));
  await t.E('callShow("0831112222", "incoming")'); await wait(700);
  ok("the same number again: the Hub remembers the client", /Hopelands Farming/.test(body()));
  // numbers seen on cases are remembered too
  t.E(`callRemember({ case: { company: "88", companyText: "Seen Practice", companyCode: "S088", phone: "012 345 6789", contact: "c9", contactText: "Mary Seen" }, contacts: [] })`);
  await t.E('callShow("+27123456789", "incoming")'); await wait(700);
  ok("a number seen on a case: client and contact from the Hub's memory", /Seen Practice/.test(body()) && /Mary Seen/.test(body()));
  // opening a case from the call
  t.d.querySelector("#callBody [data-call-close]").click();
  // making calls
  t.E('HUB.cfg.phone = { pbxUrl: "https://aht.3cx.co.za" }');
  t.E('callNumber("082 607 0943")');
  ok("Call: dials through the 3CX Web Client (one tab, reused)", t.w.__opened && t.w.__opened[0] === "https://aht.3cx.co.za/webclient/#/call?phone=0826070943" && t.w.__opened[1] === "aht3cx", t.w.__opened);
  t.E(`openWork({ caseKey: "${k}", tab: "overview" })`); await wait(1500);
  ok("the case: Call buttons for the contact and the practice", !!t.d.querySelector("#wBody .callbtn"));
  // Your account: with DevOps and NetSuite
  t.d.getElementById("wClose").click(); await wait(200);
  t.d.getElementById("settingsBtn").click(); await wait(300);
  const acct = t.d.getElementById("pbxAcct");
  ok("Your account: 3CX phone system under NetSuite CRM, with the 3CX address and the address for the 3CX Web Client", !!acct && acct.previousElementSibling && acct.previousElementSibling.contains(t.d.querySelector("#settings #nsH")) && t.d.getElementById("pbxUrl").value === "https://aht.3cx.co.za" && /\?call=%CallerNumber%/.test(t.d.getElementById("callAddr").textContent), acct && acct.textContent.slice(0, 200));
  ok("Settings › Connections & data: no 3CX section any more", (t.E('show("admin")'), !t.d.getElementById("phonePanel")));
  t.d.getElementById("settingsBtn").click(); await wait(200);
  const pi = t.d.getElementById("pbxUrl"); pi.value = "https://new.3cx.co.za/webclient/#/people"; t.d.querySelector("[data-pbx-save]").click(); await wait(300);
  ok("Your account: saving the 3CX address (the Web Client part is dropped)", t.E("pbxUrl()") === "https://new.3cx.co.za", t.E("pbxUrl()"));
  ok("Your account: it says it's saved, in the section itself (not behind the dialog)", /Saved/.test(t.d.getElementById("pbxAcct").textContent));
  const pi2 = t.d.getElementById("pbxUrl"); pi2.value = "https://aht.3cx.co.za:5001/#/people?x=1"; t.d.querySelector("[data-pbx-save]").click(); await wait(300);
  ok("Your account: the whole address bar pasted (with #/people): only the 3CX address is kept", t.E("pbxUrl()") === "https://aht.3cx.co.za:5001", t.E("pbxUrl()"));
  const pi3 = t.d.getElementById("pbxUrl"); pi3.value = "not an address !"; t.d.querySelector("[data-pbx-save]").click(); await wait(300);
  ok("Your account: not an address: a plain message where you can see it", /isn't a 3CX address/.test(t.d.getElementById("pbxAcct").textContent) && t.E("pbxUrl()") === "https://aht.3cx.co.za:5001");
  // the address 3CX opens
  ok("the call address: phoneKey treats +27, 27 and 0 the same", t.E('phoneKey("+27 82 607 0943") === phoneKey("082-607-0943") && phoneKey("27826070943") === phoneKey("0826070943")'));
  // 3CX opens the Hub with the caller's number
  const t2 = start("admin", {}, "https://michaelduplessis32-app.github.io/support-hub/?call=%2B27215557700");
  await wait(800); t2.d.getElementById("demoBtn").click(); await wait(4500);
  ok("…/support-hub/?call=<number>: the Hub opens with the caller screen", t2.d.getElementById("callDlg") && t2.d.getElementById("callDlg").open && /Cloverleaf Dental/.test(t2.d.getElementById("callBody").textContent), t2.d.getElementById("callBody") && t2.d.getElementById("callBody").textContent.slice(0, 200));
  ok("…/support-hub/?call=<number>: the number is taken out of the address (a refresh doesn't show it again)", !/call=/.test(t2.w.location.href), t2.w.location.href);
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

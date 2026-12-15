// A new CRM case from the Hub (run: node tests/newcase.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 500)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
function start(as = "admin", pre = {}) {
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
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
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1500);
  const q = (s) => t.d.querySelector("#ncBody " + s);
  const setv = (el, v) => { el.value = v; fire(t, el, "input"); fire(t, el, "change"); };
  ok("New case: a button at the top of every screen", !!t.d.querySelector("[data-new-case]") && /New case/.test(t.d.querySelector("[data-new-case]").textContent));
  t.d.querySelector("[data-new-case]").click(); await wait(800);
  ok("New case: the form opens with NetSuite's case fields", t.d.getElementById("ncDlg").open && !!q('[data-nc="title"]') && !!q('[data-nc="priority"]') && !!q('[data-nc="origin"]') && !!q('[data-nc="profile"]') && !!q('[data-nc="custevent_aht_category"]') && !!q('[data-nc="incomingmessage"]'));
  ok("New case: required fields are marked", q('[data-nc="origin"]').closest("label").querySelector(".req") && !q('[data-nc="category"]').closest("label").querySelector(".req"));
  ok("New case: other fields the form requires are shown too (Product)", !!q('[data-nc="custevent_aht_product"]') && /Also required on your case form/.test(t.d.getElementById("ncBody").textContent));
  ok("New case: assigned to me by default", q('[data-nc="assignedEmail"]').value === t.E("lc(dayTaker().email)") && /SECURITY CHECKED is set to/.test(t.d.getElementById("ncBody").textContent));
  // nothing filled in: it says what's missing
  q("[data-nc-save]").click(); await wait(200);
  ok("New case: missing required fields are named and outlined", /Fill in: .*Subject.*Client/.test(t.d.getElementById("ncBody").textContent) && !!q(".inp.bad") && !t.E("S.demoLastCreate"));
  // the client
  setv(q("#ncCoQ"), "Clover"); q("[data-nc-find]").click(); await wait(500);
  ok("New case: find the client by practice number or name", /Cloverleaf Dental/.test(t.d.getElementById("ncBody").textContent));
  [...t.d.querySelectorAll("#ncBody [data-nc-co]")].find((b) => /Cloverleaf/.test(b.closest("li").textContent)).click(); await wait(600);
  ok("New case: the client is chosen and its contacts are listed", /Cloverleaf Dental/.test(t.d.getElementById("ncBody").textContent) && q('[data-nc="contact"]').options.length >= 3);
  setv(q('[data-nc="contact"]'), "c1"); await wait(100);
  ok("New case: choosing the contact fills in their email and phone", q('[data-nc="email"]').value.startsWith("thandi@") && q('[data-nc="phone"]').value === "011 555 0101");
  setv(q('[data-nc="title"]'), "Claims rejected since this morning");
  setv(q('[data-nc="origin"]'), "1"); setv(q('[data-nc="profile"]'), "1");
  setv(q('[data-nc="custevent_aht_category"]'), "1"); await wait(600);
  ok("New case: the category brings its sub categories", [...q('[data-nc="custevent_aht_subcategory"]').options].map((o) => o.textContent).includes("Claims rejected"));
  setv(q('[data-nc="custevent_aht_subcategory"]'), "101"); setv(q('[data-nc="custevent_aht_product"]'), "1");
  setv(q('[data-nc="incomingmessage"]'), "All claims come back rejected.");
  q("[data-nc-save]").click(); await wait(900);
  const sent = t.E("S.demoLastCreate");
  ok("New case: saved with the values NetSuite needs", sent && sent.title === "Claims rejected since this morning" && sent.company && sent.contact === "c1" && sent.origin === "1" && sent.profile === "1" && sent.custevent_aht_category === "1" && sent.custevent_aht_subcategory === "101" && sent.custevent_aht_product === "1" && sent.incomingmessage === "All claims come back rejected.", sent);
  ok("New case: assigned to me, Security checked Yes", sent.assignedEmail === t.E("lc(dayTaker().email)") && sent.securityCheck === true);
  ok("New case: 'Case N made' with a button to open it", /Case \d+ made/.test(t.d.getElementById("ncBody").textContent) && !!q("[data-nc-openit]"));
  const k = /Case (\d+) made/.exec(t.d.getElementById("ncBody").textContent)[1];
  ok("New case: on My day straight away", t.E(`!!tabCrm().rows["${k}"] && ENGINE.samePerson(caseInfo("${k}").assigned, dayTaker())`));
  q("[data-nc-another]").click(); await wait(800);
  ok("New case: Make another case starts a clean form", q('[data-nc="title"]').value === "" && !/Cloverleaf/.test(t.d.getElementById("ncBody").textContent));
  // not assigned
  t.E("S.demoLastCreate = null");
  setv(q('[data-nc="assignedEmail"]'), ""); await wait(50);
  ok("New case: can be left unassigned (team queue)", q('[data-nc="assignedEmail"]').value === "" && !/SECURITY CHECKED is set/.test(t.d.getElementById("ncBody").textContent));
  // the anonymous account is never offered as the client
  t.E(`DEMO_COMPANIES.push({ id: "999", code: "N159462", name: "ANONYMOUS ACC FOR EMAIL SUPPORT CASES", email: "" })`);
  setv(q("#ncCoQ"), "ANONYMOUS"); q("[data-nc-find]").click(); await wait(500);
  ok("New case: NetSuite's anonymous account is never offered as the client", !/ANONYMOUS ACC/.test(t.d.querySelector("#ncBody .celist") ? t.d.querySelector("#ncBody .celist").textContent : ""));
  q("[data-nc-close]").click();
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

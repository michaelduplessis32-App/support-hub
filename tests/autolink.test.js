// DevOps numbers named in case subjects/descriptions link the case (run: node tests/autolink.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
const E = require("../src/engine.js");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 400)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
// ---------- the detector ----------
const K = new Set([2201, 2202, 2245, 12345, 2024]);
const T = [
  ["DevOps 2201 - export fails", [2201], []], ["RE: Payroll issue (DO#2202)", [2202], []], ["ADO-12345 follow up", [12345], []],
  ["DevOps: 2201, 2202 and 2245", [2201, 2202, 2245], []], ["Azure DevOps nr 2245", [2245], []], ["work item 9999 broken", [9999], []], ["DO 2201", [2201], []], ["Bug 2245", [2245], []],
  ["Cannot do 2024 tax returns", [], []], ["Invoice 2201 wrong", [], []], ["Case 10440 still open", [], []], ["Tel 011 555 2201", [], []], ["Amount R2201 owing", [], []],
  ["Payslips #2245 missing", [], [2245]], ["2245 still broken", [], [2245]], ["Payslips 3333 missing", [], []],
];
T.forEach(([s, a, b]) => { const r = E.devopsInText(s, { known: K, exclude: ["10440"] }); ok(`detect: ${s}`, JSON.stringify(r.sure.sort()) === JSON.stringify(a.sort()) && JSON.stringify(r.maybe.sort()) === JSON.stringify(b.sort()), r); });
ok("detect: never the case's own number", E.devopsInText("DevOps 10440", { exclude: ["10440"] }).sure.length === 0);
// ---------- links ----------
let L = E.linkCheck([{ id: 2201, crm: "" }, { id: 2245, crm: "10500" }, { id: 2202, crm: "10600" }], { "10600": { subject: "DevOps 2201 export", devops: [] }, "10601": { subject: "See DevOps 2245", devops: [] }, "10602": { subject: "Payslips #2201", devops: [] }, "10603": { subject: "DO#2202", devops: [] } });
ok("links: a named item counts as linked straight away", L.byCase.get("10600").get(2201).from.has("Subject"));
ok("links: listed to link in both systems", L.problems.some((p) => p.kind === "inSubject" && p.caseKey === "10600" && p.devopsId === 2201 && p.sure));
ok("links: an item that belongs to another case isn't taken", L.problems.some((p) => p.kind === "subjectConflict" && p.caseKey === "10601") && !(L.byCase.get("10601") || new Map()).has(2245));
ok("links: a bare number is only a suggestion", L.problems.some((p) => p.kind === "inSubject" && p.caseKey === "10602" && !p.sure) && !(L.byCase.get("10602") || new Map()).has(2201));
ok("links: already linked by DevOps → no subject row", !L.problems.some((p) => p.kind === "inSubject" && p.caseKey === "10603"));

function start(as, pre = {}) {
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
    w.localStorage.setItem("sh.demoAs", JSON.stringify(as)); Object.entries(pre).forEach(([k, v]) => w.localStorage.setItem(k, JSON.stringify(v)));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true; w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
}
let window_id1 = 0;
(async () => {
  let t = start("admin");
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(3500);
  ok("auto: the case whose subject names DevOps 2219 is linked in NetSuite", t.E('JSON.stringify(tabCrm().rows["10455"].devops)') === "[2219]", t.E('JSON.stringify(tabCrm().rows["10455"].devops)'));
  ok("auto: and the case number is on the DevOps item", t.E("String(doById(2219).crm)") === "10455");
  ok("auto: remembered, so it runs once", /10455\|2219/.test(t.E('localStorage.getItem("sh.autoLinked")')));
  ok("auto: the Hub shows them linked", t.E('devopsOfCase("10455").includes(2219)'));
  t.E('show("admin")'); await wait(200);
  ok("Settings › Connections & data: the auto-link setting and the recent list", !!t.d.getElementById("alOn") && t.d.getElementById("alOn").checked && /Case 10455 ↔ DevOps 2219/.test(t.d.getElementById("alPanel").textContent));
  // a bare number in the subject that matches a DevOps item: linked too
  t.E('tabCrm().rows["10492"].subject = "Statement cuts off, see 2252"; hubPrepare(); renderLinks()'); await t.E("autoLinkSubjects()"); await wait(300);
  ok("bare number in the subject: linked automatically", t.E('(tabCrm().rows["10492"].devops || []).includes(2252)'));
  // a bare number in a description: linked too (nobody links by hand)
  t.E('tabCrm().rows["10496"].description = "Recon 2262 failing"; hubPrepare(); renderLinks()'); await t.E("autoLinkSubjects()"); await wait(300);
  ok("bare number in a description: linked automatically", t.E('(tabCrm().rows["10496"].devops || []).includes(2262)'));
  // marked "Not a DevOps number" before it's linked: left alone
  t.E('tabCrm().rows["10496"].devops = []; tabCrm().rows["10496"].description = "Recon 2262 failing"; { const d = alDone(); delete d["10496|2262"]; store.set("sh.autoLinked", d); } hubPrepare(); renderLinks()');
  t.E('(() => { const g = alIgnored(); g["10496|2262"] = 1; store.set("sh.subjIgnore", g); })()');
  await t.E("autoLinkSubjects()"); await wait(200);
  ok("Not a DevOps number: not linked", !t.E('(tabCrm().rows["10496"].devops || []).includes(2262)'));
  ok("bare number: Not a DevOps number hides it", !/Recon 2262/.test(t.d.getElementById("alPanel").textContent));
  // 1. the case's DevOps field lists an item that has no case number: the case number is written on the DevOps item
  { const id = t.E('devopsAll().find((d) => !d.crm && !isDoClosed(d) && !casesOfDevops(d.id).length && ![2252, 2262, 2271].includes(d.id)).id'); window_id1 = id;
    t.E(`tabCrm().rows["10488"].devops = [${id}]; hubPrepare()`);
    ok("1. case lists the DevOps item, DevOps has no case number: found", t.E(`HUB.links.problems.some((p) => p.kind === "missingOnDevops" && p.devopsId === ${id})`));
    await t.E("autoLinkSubjects()"); await wait(300);
    ok("1. the case number is written on the DevOps item automatically", t.E(`String(doById(${id}).crm)`) === "10488" && /case's DevOps field/.test(t.E('localStorage.getItem("sh.autoLinked")'))); }
  // 2. a DevOps item names a case that doesn't list it: the DevOps number goes on the case
  { const id = t.E(`devopsAll().find((d) => !d.crm && !isDoClosed(d) && !casesOfDevops(d.id).length && ![2252, 2262, 2271, ${window_id1}].includes(d.id)).id`);
    t.E(`[...(S.items || []), ...(S.team || []), ...(S.linked || [])].forEach((x) => { if (x.id === ${id}) x.crm = "10496"; }); tabCrm().rows["10496"].devops = tabCrm().rows["10496"].devops || []; hubPrepare()`);
    ok("2. DevOps names the case, the case doesn't list it: found", t.E(`HUB.links.problems.some((p) => p.kind === "missingOnCase" && p.devopsId === ${id})`));
    await t.E("autoLinkSubjects()"); await wait(300);
    ok("2. the DevOps number is added to the case automatically", t.E(`(tabCrm().rows["10496"].devops || []).includes(${id})`) && /DevOps case number/.test(t.E('localStorage.getItem("sh.autoLinked")')));
    // removed by hand afterwards: not put back
    t.E(`tabCrm().rows["10496"].devops = []; hubPrepare()`); await t.E("autoLinkSubjects()"); await wait(200);
    ok("a link removed by hand isn't put back", !t.E(`(tabCrm().rows["10496"].devops || []).includes(${id})`)); }
  // switched off
  const cb = t.d.getElementById("alOn"); cb.checked = false; cb.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(300);
  ok("setting off is saved", t.E("HUB.cfg.autoLinkSubject") === false);
  t.E('tabCrm().rows["10488"].subject = "DevOps 2252 again"; hubPrepare(); render()'); await wait(2500);
  ok("setting off: nothing linked automatically", !t.E('(tabCrm().rows["10488"].devops || []).includes(2252)'));
  // in the case: description names an item: linked on opening (setting back on)
  { const cb2 = t.d.getElementById("alOn") || null; if (cb2) { cb2.checked = true; cb2.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(300); } }
  t.E('openWork({ caseKey: "10431", tab: "devops" })'); await wait(2500);
  ok("case: the description's DevOps number is linked on opening, not offered", t.E("W.ids.includes(2271)") && !t.d.querySelector("[data-w-mlink]") && /DevOps 2271 linked automatically \(named in the case description\)/.test(t.d.getElementById("wBody").textContent), t.d.getElementById("wBody").textContent.slice(0, 400));
  ok("case: linked in NetSuite too", t.E('(tabCrm().rows["10431"].devops || []).map(Number).includes(2271)'));
  // a consultant's Hub only links their own cases
  t = start("staff", { "sh.autoLinked": {} });
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(3500);
  ok("consultant: doesn't link someone else's case", !t.E('(tabCrm().rows["10455"].devops || []).includes(2219)') || /You/.test(t.E('tabCrm().rows["10455"].assigned')));
  // ---------- a DevOps number in the case description ----------
  {
    const t2 = start("admin");
    await wait(800); t2.d.getElementById("demoBtn").click(); await wait(3500);
    const k = t2.E('Object.entries(tabCrm().rows).find(([k, r]) => !r.closed && r.nsId !== "" && !devopsOfCase(k).length && !/devops|\\bdo\\b|ado/i.test(r.subject))[0]');
    const id = t2.E('devopsAll().find((d) => !d.crm && !isDoClosed(d) && !casesOfDevops(d.id).length).id');
    t2.E(`alDescSet("${k}", "Hi team, this is logged as DevOps ${id} last week. Thanks", "")`);
    t2.E("hubPrepare()"); await t2.E("autoLinkSubjects()"); await wait(300);
    ok("description: the case is linked to the DevOps item it names", t2.E(`JSON.stringify(tabCrm().rows["${k}"].devops)`) === `[${id}]` && t2.E(`devopsOfCase("${k}").includes(${id})`), [k, id, t2.E(`JSON.stringify(tabCrm().rows["${k}"].devops)`)]);
    ok("description: logged as found in the description", /named in the case description/.test(t2.E("JSON.stringify(S.autoLog)")), t2.E("JSON.stringify(S.autoLog.slice(-2))"));
    // a DevOps change by the Hub checks the descriptions again
    t2.E("window.__f = null; alFetchDescs = async (f) => { window.__f = f; return 0; }");
    await t2.E(`doPatch(${id}, [{ op: "add", path: "/fields/System.Tags", value: "x" }])`); await wait(1900);
    ok("description: checked again after the Hub changes DevOps", t2.E("window.__f") === true);
    // the case workspace keeps the description it reads
    t2.w.close();
  }
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

// DevOps items of any type (User Story, Bug, Feature…) link to CRM cases (run: node tests/anytype.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 500)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const calls = { wiql: [], patch: [] };
const ITEMS = {
  119432: { "System.Title": "Payroll export layout change", "System.WorkItemType": "User Story", "System.State": "Active", "System.TeamProject": "Payroll", "Custom.CRMCase": "141770", "System.AssignedTo": { displayName: "Dev Person", uniqueName: "dev@x.com" } },
  2002: { "System.Title": "Import duplicates", "System.WorkItemType": "Bug", "System.State": "Active", "System.TeamProject": "Finance", "System.AssignedTo": { displayName: "Dev Two", uniqueName: "dev2@x.com" } },
  5555: { "System.Title": "CRM 141790 report totals wrong", "System.WorkItemType": "Feature", "System.State": "New", "System.TeamProject": "Finance" },
};
const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.confirm = () => true;
  w.fetch = async (url, o = {}) => {
    const j = (d, status = 200) => ({ ok: status < 400, status, headers: { get: () => "application/json" }, json: async () => d });
    if (url.includes("connectionData")) return j({ authenticatedUser: { providerDisplayName: "Michael du Plessis", properties: { Account: { $value: "m@x.com" } } } });
    if (/_apis\/wit\/fields\?/.test(url)) return j({ value: [
      { name: "Case Number", referenceName: "Custom.CaseNumber", type: "string" }, { name: "CRM Case", referenceName: "Custom.CRMCase", type: "string" },
      { name: "Use Case Title", referenceName: "Custom.UseCaseTitle", type: "string" }, { name: "Test Case Id", referenceName: "Custom.TestCaseId", type: "string" } ] });
    if (url.includes("/wiql")) { const q = JSON.parse(o.body).query; calls.wiql.push(q);
      if (/Custom\.CRMCase\] IN/.test(q) && /141770/.test(q)) return j({ workItems: [{ id: 119432 }] });
      if (/System\.Title\] CONTAINS '141790'/.test(q)) return j({ workItems: [{ id: 5555 }] });
      return j({ workItems: [] }); }
    if (url.includes("workitemsbatch")) { const b = JSON.parse(o.body); calls.batch = (calls.batch || []).concat([b]); if (b.errorPolicy !== "Omit" && b.ids.some((id) => !ITEMS[id])) return j({ message: "TF401232: Work item 99999 does not exist" }, 404); return j({ value: b.ids.filter((id) => ITEMS[id]).map((id) => ({ id, fields: ITEMS[id] })) }); }
    if (/workitems\/\d+\?api-version/.test(url) && o.method === "PATCH") { const id = Number(/workitems\/(\d+)/.exec(url)[1]); const op = JSON.parse(o.body)[0]; calls.patch.push({ id, path: op.path });
      if (id === 2002 && op.path === "/fields/Custom.CaseNumber") return j({ message: "TF51535: Cannot find field Custom.CaseNumber." }, 400);
      return j({ id }); }
    return j({ value: [] });
  };
} });
const w = dom.window, d = w.document, E = (x) => w.eval(x);
(async () => {
  await wait(300);
  d.getElementById("sOrg").value = "contoso"; d.getElementById("sPat").value = "abc"; d.getElementById("connectBtn").click();
  await wait(1200);
  E(`S.crmData = { fileName: "x", importedAt: new Date().toISOString(), cols: ["Number","Subject","Status"], rows: {
    "141770": { status: "In Progress", subject: "Payroll export", client: "A" },
    "141780": { status: "In Progress", subject: "Duplicates on import", client: "B", devops: [2002] },
    "141790": { status: "In Progress", subject: "Report totals", client: "C" },
    "141800": { status: "In Progress", subject: "Old link", client: "D", devops: [99999] } } }; refresh();`);
  await wait(2500);
  const f = JSON.parse(E("JSON.stringify(crmFieldList())"));
  ok("fields: case number fields of every type are found", f.includes("Custom.CaseNumber") && f.includes("Custom.CRMCase") && !f.includes("Custom.UseCaseTitle") && !f.includes("Custom.TestCaseId"), f);
  ok("User Story with the case number in its own field is linked (DevOps 119432 ↔ CRM 141770)", E('devopsOfCase("141770").includes(119432)') && E("doById(119432).type") === "User Story");
  ok("lookup asks every case number field", calls.wiql.some((q) => /Custom\.CRMCase\] IN/.test(q)) && calls.wiql.some((q) => /Custom\.CaseNumber\] IN/.test(q)));
  ok("a Bug the case points to is read even though it's not the team's", !!E("doById(2002)") && E("doById(2002).type") === "Bug");
  E("hubPrepare()");
  ok("…and shown as missing its case number", E('HUB.links.problems.some((p) => p.kind === "missingOnDevops" && p.devopsId === 2002 && p.caseKey === "141780")'));
  ok("a Feature with the case number in its title is linked", E('devopsOfCase("141790").includes(5555)'));
  const used = await E('setCaseNrOnDevops(2002, "141780")');
  ok("writing the case number tries each field until the type has one", used === "Custom.CRMCase" && calls.patch.map((p) => p.path).join() === "/fields/Custom.CaseNumber,/fields/Custom.CRMCase", calls.patch);
  calls.patch.length = 0; E('S.linked.push({ id: 2003, type: "Bug", project: "Finance", crm: "" })');
  await E('setCaseNrOnDevops(2003, "141780")');
  ok("the field that worked for the type is tried first next time", calls.patch[0].path === "/fields/Custom.CRMCase", calls.patch);
  // a second refresh: quick, nothing asked twice
  const titleQ = () => calls.wiql.filter((q) => /System\.Title\] CONTAINS/.test(q)).length;
  const asked99999 = () => (calls.batch || []).filter((b) => b.ids.includes(99999)).length;
  ok("batch reads skip numbers that aren't DevOps items (no one-by-one retries)", (calls.batch || []).every((b) => b.errorPolicy === "Omit") && asked99999() === 1, calls.batch && calls.batch.map((b) => b.ids));
  const t1 = titleQ();
  await E("refresh()"); await wait(1500);
  ok("second refresh: the title search waits an hour", titleQ() === t1);
  ok("second refresh: a number that isn't a DevOps item isn't asked again today", asked99999() === 1);
  ok("refresh times are kept", E("!!(S.refreshTimes && S.refreshTimes.steps.total >= 0 && S.refreshTimes.steps['My work'] >= 0)"));
  E('S.crmField = "Custom.SupportCase, Custom.NSCase"');
  ok("several field names can be typed", E("JSON.stringify(manualCrmFields())") === '["Custom.SupportCase","Custom.NSCase"]');
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

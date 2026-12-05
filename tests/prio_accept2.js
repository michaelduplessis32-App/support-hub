// Acceptance tests for DevOps Prioritisation against a simulated Azure DevOps.
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync("/home/claude/support-hub/index.html", "utf8");
const day = (n) => new Date(Date.now() + n * 86400000).toISOString();
let results = [];
const check = (name, ok, info) => { results.push([ok ? "PASS" : "FAIL", name, info || ""]); };

// ---- fake DevOps ----
const DB = {};
const item = (id, o) => (DB[id] = {
  id, relations: (o.rel || []).map(([rel, to]) => ({ rel, url: "https://dev.azure.com/c/_apis/wit/workItems/" + to })),
  fields: {
    "System.Title": o.t, "System.Description": o.d || "", "System.State": o.state || "New", "System.WorkItemType": "User Story",
    "System.TeamProject": "Ops", "System.AreaPath": "Ops\\Team A", "System.IterationPath": o.it ? "Ops\\" + o.it : "Ops",
    "System.Tags": (o.tags || []).join("; "), "Custom.IssueClassification": o.cls || "", "Custom.ProductAffected": o.p || "",
    "Custom.ClientName": o.c || "", "Custom.ClientType": o.ct || "", "Custom.Dealer": o.dealer || "",
    "Custom.BusinessImpact": o.imp || "", "Microsoft.VSTS.Common.Priority": 3,
    "System.AssignedTo": o.who ? { displayName: o.who, uniqueName: o.who.toLowerCase().replace(/\W/g, "") + "@x.com" } : null,
    "System.CommentCount": o.cc || 0, "System.CreatedDate": day(-(o.age || 30)), "System.ChangedDate": day(-1),
  },
});
item(1, { t: "Export age analysis to Excel", d: "Debtors age analysis export to Excel", tags: ["Enhancement"], p: "Finance", c: "NWU", ct: "Corporate", imp: "High" });           // tag only
item(2, { t: "Age analysis export to Excel with filters", d: "Debtors age analysis Excel export", cls: "Enhancement", p: "Finance", c: "UJ", ct: "Corporate" });           // classification only
item(3, { t: "Bulk approve requisitions", tags: ["Enhancement"], cls: "Enhancement", p: "Procure", c: "Toyota", ct: "Corporate", who: "Sipho N", it: "Sprint 5" });      // both
item(4, { t: "Payslip leave balance", tags: ["Enhancement"], p: "Payroll", c: "Small Co", ct: "Standard" });                                                         // unassigned
item(5, { t: "Supplier duplicate warning", tags: ["Enhancement"], p: "Procure", c: "Small Co", ct: "Standard" });                                                    // same client twice (with 6)
item(6, { t: "Warn on duplicate supplier capture", tags: ["Enhancement"], p: "Procure", c: "Small Co", ct: "Standard", rel: [["System.LinkTypes.Duplicate-Forward", 5]] });
item(7, { t: "Dealer portal MFA login", tags: ["Enhancement"], p: "Portal; Finance", c: "Clover", ct: "Dealer", dealer: "Yes" });                                       // dealer + strategic + multi-product
item(8, { t: "Stock screen faster", tags: ["Enhancement"] });                                                                                                         // missing client and product
item(9, { t: "Not an enhancement bug", tags: ["Bug"], p: "Finance" });
item(10, { t: "Tagged but really a bug", tags: ["Enhancement"], cls: "Bug", p: "Finance" });
item(11, { t: "Change for Kgosi", tags: ["Enhancement"], p: "Procure", c: "Kgosi", ct: "Standard", cc: 2 });
item(12, { t: "Small change", tags: ["Enhancement"], p: "Procure", c: "Kgosi", ct: "Standard" });
const COMMENTS = { 11: ["The approval workflow needs a second approver step before routing to finance.", "Agreed, delegate approvals when the approver is away."] };
const ITERS = { name: "Ops", path: "\\Ops\\Iteration", children: [
  { name: "Sprint 5", path: "\\Ops\\Iteration\\Sprint 5", attributes: { startDate: day(-5), finishDate: day(9) } },
  { name: "Sprint 6", path: "\\Ops\\Iteration\\Sprint 6", attributes: { startDate: day(10), finishDate: day(24) } }] };
let failNext = false;
const isClosed = (st) => ["Closed", "Done", "Removed", "Resolved", "Completed", "Cut", "Cancelled", "Canceled", "Rejected"].includes(st);
function wiqlMatch(q) {
  return Object.values(DB).filter((w) => {
    const f = w.fields, tags = f["System.Tags"].split(";").map((x) => x.trim());
    const tag = /\[System\.Tags\] CONTAINS 'Enhancement'/.test(q) && tags.includes("Enhancement");
    const cls = /\[Custom\.IssueClassification\] IN \('Enhancement'\)/.test(q) && f["Custom.IssueClassification"] === "Enhancement";
    const open = !/NOT IN/.test(q) || !isClosed(f["System.State"]);
    return (tag || cls) && open;
  }).map((w) => ({ id: w.id }));
}

function makeDom(store) {
  return new JSDOM(html, { runScripts: "dangerously", url: "http://localhost/", beforeParse(w) {
    Object.entries(store || {}).forEach(([k, v]) => w.localStorage.setItem(k, v));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true; w.alert = () => {}; w.prompt = (m, d) => (/Reason/i.test(m) ? "test reason" : d || "x");
    w.Element.prototype.scrollIntoView = function () {};
    w.fetch = async (url, o) => {
      const j = (d) => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => d });
      if (failNext && /wiql|workitemsbatch/.test(url)) { throw new TypeError("network down"); }
      if (url.includes("connectionData")) return j({ authenticatedUser: { providerDisplayName: "Nomsa D", properties: { Account: { $value: "nomsa@x.com" } } } });
      if (url.includes("/_apis/wit/fields")) return j({ value: [
        { name: "Issue Classification", referenceName: "Custom.IssueClassification", type: "string" }, { name: "Product Affected", referenceName: "Custom.ProductAffected", type: "string" },
        { name: "Client Name", referenceName: "Custom.ClientName", type: "string" }, { name: "Client Type", referenceName: "Custom.ClientType", type: "string" },
        { name: "Dealer", referenceName: "Custom.Dealer", type: "string" }, { name: "Business Impact", referenceName: "Custom.BusinessImpact", type: "string" },
        { name: "Story Points", referenceName: "Microsoft.VSTS.Scheduling.StoryPoints", type: "double" }] });
      if (url.includes("classificationnodes")) return j(ITERS);
      const cm = url.match(/workItems\/(\d+)\/comments/); if (cm) return j({ comments: (COMMENTS[cm[1]] || []).map((t) => ({ text: "<p>" + t + "</p>" })) });
      if (url.includes("/wiql")) { const q = JSON.parse(o.body).query; return j({ workItems: /Enhancement/.test(q) ? wiqlMatch(q) : [] }); }
      if (url.includes("workitemsbatch")) { const b = JSON.parse(o.body); return j({ value: b.ids.map((id) => (DB[id] ? JSON.parse(JSON.stringify(DB[id])) : null)).filter(Boolean) }); }
      return j({ value: [] });
    };
  } });
}
const wait = (n = 400) => new Promise((r) => setTimeout(r, n));
(async () => {
  let dom = makeDom({ "sh.org": JSON.stringify("contoso"), "sh.pat": JSON.stringify("abc"), "sh.view": JSON.stringify("prio") });
  let w = dom.window, E = (x) => w.eval(x);
  await wait(800);
  await E("syncEnhancements(true)"); await wait();
  const recs = () => E("JSON.stringify(Object.values(P.records).filter(r=>r.active).map(r=>({id:r.id,m:r.matchedBy})))");
  const R = JSON.parse(recs());
  const by = (id) => R.find((r) => r.id === id);
  check("1 Tag only", by(1) && by(1).m.join() === "Tag");
  check("2 Issue Classification only", by(2) && by(2).m.join() === "Issue Classification");
  check("3 Both criteria, no duplicate record", by(3) && by(3).m.length === 2 && R.filter((r) => r.id === 3).length === 1);
  check("Non-enhancement excluded", !by(9));
  check("Tagged Enhancement but classified Bug is left out", !by(10) && /left out/.test(E("P.syncNote")), E("P.syncNote"));
  await wait(300);
  check("Theme read from the DevOps discussion", E("prioCalc().T.get(11).theme") === "Workflow improvements", E("prioCalc().T.get(11).theme + ' / ' + prioCalc().T.get(11).themeWhy"));
  check("Theme from title", E("prioCalc().T.get(8).theme") === "Performance", E("prioCalc().T.get(8).themeWhy"));
  check("Thin ticket stays Unclassified", E("prioCalc().T.get(12).theme") === "Unclassified", E("prioCalc().T.get(12).themeWhy"));
  check("4 Unassigned included", E("prioCalc().T.get(4).assignedEmail === ''"));
  const g56 = E("JSON.stringify((g=>g&&{n:g.members.length,c:g.clients.length,src:g.src})(prioCalc().T.get(5).group))");
  check("5 Same client twice: 2 requests, 1 independent client", g56 === JSON.stringify({ n: 2, c: 1, src: "DevOps link" }), g56);
  const g12 = E("JSON.stringify((g=>g&&{n:g.members.length,c:g.clients.length})(prioCalc().T.get(1).group))");
  check("6 Similar requests from different clients grouped", g12 === JSON.stringify({ n: 2, c: 2 }), g12);
  const f7 = E("JSON.stringify(prioCalc().T.get(7).parts.filter(p=>['dealer','strategic'].includes(p.k)).map(p=>p.v))");
  check("7 Dealer and strategic client recognised", f7 === "[1,0.7]", f7);
  check("8 Several products", E("prioCalc().T.get(7).products.length") === 2);
  const n8 = E("prioCalc().T.get(8).needs.join(', ')");
  check("9 Missing client/product flagged, not invented", /No product/.test(n8) && /No client/.test(n8) && E("prioCalc().T.get(8).parts.find(p=>p.k==='multiClients').known") === false, n8);
  check("Explanation present", /priority –/.test(E("prioCalc().T.get(1).why")));
  // 10 manual override
  E("setOverride('t:4', {priority:'Critical'}, 'Board decision', 'DevOps 4')");
  check("10 Manual override is effective", E("prioCalc().T.get(4).effective") === "Critical" && E("prioCalc().T.get(4).cls") !== "Critical");
  check("10 Override history recorded", E("P.history.some(h=>h.key==='t:4' && h.to==='Critical' && h.reason==='Board decision')"));
  // 11 recalculation after rule change
  const before = E("prioCalc().T.get(3).score");
  E("S.draft = clone(P.rules); S.draft.factors.strategic.w = 30; P.rules = clone(S.draft); PV++;");
  const after = E("prioCalc().T.get(3).score");
  check("11 Rule change recalculates scores", after !== before, `${before} -> ${after}`);
  check("11 Manual decision kept after recalculation", E("prioCalc().T.get(4).effective") === "Critical");
  // 12 reset
  E("P.rules = defaultRules(); PV++;");
  check("12 Reset to defaults", E("P.rules.factors.strategic.w") === 15 && E("prioCalc().T.get(3).score") === before && E("prioCalc().T.get(4).effective") === "Critical");
  // 13 sprint
  const s3 = E("JSON.stringify({st:prioCalc().T.get(3).status, sp:prioCalc().T.get(3).sprint && prioCalc().T.get(3).sprint.name})");
  check("13 Ticket in a sprint shown as accepted with sprint name", s3 === JSON.stringify({ st: "Accepted into a sprint", sp: "Sprint 5" }), s3);
  check("13 No sprint, no acceptance claimed", E("prioCalc().T.get(1).status") !== "Accepted into a sprint");
  // 14 moved between sprints
  DB[3].fields["System.IterationPath"] = "Ops\\Sprint 6";
  await E("syncEnhancements(true)"); await wait();
  check("14 Moved between sprints detected and recorded", E("prioCalc().T.get(3).sprint.name") === "Sprint 6" && E("P.history.some(h=>/moved between sprints/.test(h.text) && h.from==='Sprint 5' && h.to==='Sprint 6')"));
  // 15 completed and reopened
  DB[4].fields["System.State"] = "Closed";
  await E("syncEnhancements(true)"); await wait();
  check("15 Closed ticket leaves the active backlog", !E("prioCalc().T.has(4)") && E("P.records[4].active") === false && /Closed/.test(E("P.records[4].endReason")));
  check("15 Decisions kept for closed ticket", E("!!P.overrides['t:4']"));
  DB[4].fields["System.State"] = "Active";
  await E("syncEnhancements(true)"); await wait();
  check("15 Reopened ticket returns with its manual priority", E("prioCalc().T.has(4)") && E("prioCalc().T.get(4).effective") === "Critical" && E("P.history.some(h=>/reopened/.test(h.text))"));
  // 16 connection failure
  const lastOk = E("P.lastSync");
  failNext = true; await E("syncEnhancements(true)"); await wait(); failNext = false;
  check("16 Failure shown, cached data kept", !!E("P.syncErr") && E("P.lastSync") === lastOk && E("prioCalc().T.size") > 0, E("P.syncErr"));
  E("show('prio')"); await wait(100);
  check("16 Warning visible in the tab", /Couldn't refresh from DevOps/.test(w.document.getElementById("prNotice").textContent));
  await E("syncEnhancements(true)"); await wait();
  // 17 persistence after restart
  E("P.rules.factors.age.w = 9; createGroup([7,8], 'Joint requirement');");
  await E("prioSave(true)");
  const saved = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); saved[k] = w.localStorage.getItem(k); }
  dom.window.close();
  dom = makeDom(saved); w = dom.window; await wait(800);
  const E2 = (x) => w.eval(x);
  check("17 Rules, overrides and groups survive a restart", E2("P.rules.factors.age.w") === 9 && E2("P.overrides['t:4'].priority") === "Critical" && E2("P.groups.some(g=>g.name==='Joint requirement')"));
  check("17 Saved history survives", E2("P.history.length") > 3);
  // 18 restricted permissions
  E2("P.rules.planners = ['someone.else@x.com']; S.me = {name:'Nomsa D', email:'nomsa@x.com'}");
  const okSet = E2("setOverride('t:1', {priority:'Low'}, '', 'DevOps 1')");
  check("18 Non-planner can't change priorities", okSet === false && E2("!P.overrides['t:1']"));
  E2("P.rules.planners = ['nomsa@x.com']");
  check("18 Authorised planner can", E2("setOverride('t:1', {priority:'Low'}, '', 'DevOps 1')") === true);
  // drag-and-drop ranking key logic
  E2("show('prio'); S.pv='backlog'; renderPrio();"); await wait(100);
  const order = () => JSON.parse(E2("JSON.stringify(S.plist.map(u=>u.key))"));
  const o1 = order(), last = o1[o1.length - 1];
  E2(`moveTo('${last}', neighbourKey(S.plist, 0, -1))`); await wait(50);
  check("Manual ranking moves a ticket to the top", order()[0] === last, order().slice(0, 3).join(","));
  E2("PV++"); check("Manual ranking survives recalculation", order()[0] === last);
  // reports
  results.forEach((r) => console.log(r.join("  ")));
  console.log(results.filter((r) => r[0] === "PASS").length + "/" + results.length + " passed");
  process.exit(0);
})().catch((e) => { console.log("ERROR", e); process.exit(1); });

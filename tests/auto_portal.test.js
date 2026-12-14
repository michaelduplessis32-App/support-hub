// End-to-end tests for the Case workspace (run: node tests/work_portal.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : typeof info === "string" ? info.slice(0, 400) : JSON.stringify(info).slice(0, 400)); } };
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));
const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
const nsDate = (n) => { const d = new Date(Date.now() - n * 86400000); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
const NSO = "https://8589638.app.netsuite.com";

function world(opts = {}) {
  const calls = { ns: [], ado: [], posted: [] };
  const A = (n, e) => ({ displayName: n, uniqueName: e });
  const items = [
    { id: 2201, rev: 4, fields: { "System.Title": "Export missing tax line", "System.State": "Active", "System.WorkItemType": "Bug", "System.TeamProject": "Payroll", "System.AssignedTo": A("Michael du Plessis", "boss@x.com"), "System.ChangedDate": day(1), "Custom.CaseNumber": "10440", "System.IterationPath": "Payroll\\Release 3\\Sprint 24", "Microsoft.VSTS.Scheduling.TargetDate": day(-4), "System.Description": "<p>Tax line <b>missing</b></p><img src=\"https://dev.azure.com/contoso/_apis/wit/attachments/9\" alt=\"shot\"><script>window.__pwned=1</script><a href=\"javascript:alert(1)\">x</a><a href=\"https://ok.example.com/a\">ok</a>" },
      relations: [{ rel: "AttachedFile", url: "https://dev.azure.com/contoso/_apis/wit/attachments/abc", attributes: { name: "trace.log", resourceSize: 2048 } }] },
    { id: 2300, rev: 1, fields: { "System.Title": "Unlinked item", "System.State": "New", "System.WorkItemType": "Task", "System.TeamProject": "Payroll", "System.AssignedTo": A("Michael du Plessis", "boss@x.com"), "System.ChangedDate": day(1) } },
  ];
  const t0 = new Date(); t0.setDate(t0.getDate() - 2);
  const t1 = new Date(); t1.setDate(t1.getDate() + 8);
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) { if (!w.__locked) require(require("path").join(__dirname, "./_unlock.js"))(w, html);
    w.localStorage.setItem("sh.org", JSON.stringify("contoso")); w.localStorage.setItem("sh.pat", JSON.stringify("abc"));
    w.localStorage.setItem("sh.nsUrl", JSON.stringify(NSO + "/app/site/hosting/scriptlet.nl?script=1&deploy=1"));
    w.localStorage.setItem("sh.nsAuto", JSON.stringify(false));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event("close")); };
    w.confirm = () => (opts.confirm === undefined ? true : opts.confirm); w.alert = () => {}; w.prompt = () => (opts.prompt === undefined ? "Special arrangement with the client" : opts.prompt);
    w.URL.createObjectURL = () => "blob:x"; w.URL.revokeObjectURL = () => {};
    w.fetch = async (url, o = {}) => {
      const j = (d, status = 200) => ({ ok: status < 400, status, headers: { get: (k) => (k.toLowerCase() === "content-type" ? "application/json" : null) }, json: async () => d, blob: async () => new w.Blob(["x"]) });
      calls.ado.push({ url, method: o.method || "GET", body: o.body, ct: o.headers && o.headers["Content-Type"] });
      if (url.includes("connectionData")) return j({ authenticatedUser: { providerDisplayName: "Michael du Plessis", properties: { Account: { $value: "boss@x.com" } } } });
      if (url.includes("/_apis/wit/fields")) return j({ value: [{ name: "Case Number", referenceName: "Custom.CaseNumber", type: "string" }] });
      if (/_apis\/git\/repositories\?/.test(url)) return j({ value: [] });
      if (url.includes("/wiql")) return j({ workItems: items.map((i) => ({ id: i.id })) });
      if (url.includes("workitemsbatch")) { const b = JSON.parse(o.body); return j({ value: items.filter((i) => b.ids.includes(i.id)) }); }
      let m;
      if ((m = /_apis\/wit\/workitems\/(\d+)\?\$expand=all/.exec(url))) { const it = items.find((i) => i.id === Number(m[1])); return it ? j({ ...it, _links: { html: { href: `https://dev.azure.com/contoso/Payroll/_workitems/edit/${it.id}` } } }) : j({ message: "not found" }, 404); }
      if (/workItems\/\d+\/comments/.test(url) && o.method === "POST") { calls.posted.push(JSON.parse(o.body)); return j({ id: 9 }); }
      if (/workItems\/\d+\/comments/.test(url)) return j({ comments: [{ id: 1, text: "<div>Fix in <b>testing</b><script>window.__pwned2=1</script></div>", createdDate: day(1), createdBy: { displayName: "Dev team" } }] });
      if (url.includes("classificationnodes/Iterations/Release%203/Sprint%2024")) return j({ attributes: { startDate: t0.toISOString(), finishDate: t1.toISOString() } });
      if (/workitemtypes\/Bug\/states/.test(url)) return j({ value: [{ name: "New" }, { name: "Active" }, { name: "Resolved" }, { name: "Closed" }, { name: "Removed", hidden: true }] });
      if (/workitemtypes\?/.test(url)) return j({ value: [{ name: "Bug" }, { name: "Task" }, { name: "Epic" }] });
      if (/workitems\/\$Bug/.test(url)) return j({ id: 2400 });
      if (/_apis\/wit\/workitems\/\d+\?api-version/.test(url) && o.method === "PATCH") { if (opts.patchFail) return j({ message: "The update failed: rev mismatch" }, 412); return j({ id: 1 }); }
      if (/updates\?/.test(url)) return j({ value: [] });
      if (url.startsWith("https://dev.azure.com/contoso/_apis/wit/attachments/abc")) return j({});
      return j({ value: [] });
    };
  } });
  const t = { dom, w: dom.window, d: dom.window.document, calls, E: (x) => dom.window.eval(x) };
  // a pretend NetSuite connector window (version 3 unless told otherwise)
  t.case = { case: { id: "9100", number: "10440", title: "Invoice export missing tax line", status: "2", statusText: "In Progress", companyText: "Hopelands", contactText: "Thandi Nkosi", contactEmail: "thandi@hopelands.co.za", email: "", devops: "2201", assignedText: "Michael du Plessis", created: day(10), modified: day(1) },
    statuses: [{ id: "1", name: "Not Started" }, { id: "2", name: "In Progress" }, { id: "5", name: "Closed" }],
    messages: [{ id: "m1", date: day(1), author: "Thandi Nkosi", authorEmail: "thandi@hopelands.co.za", subject: "Any news?", body: "Our month-end is Friday.\n<script>window.__pwned3=1</script>", incoming: true, attachments: [{ id: "f1", name: "error.png", size: 2000 }] }],
    files: [{ id: "f2", name: "notes.pdf", size: 9000, date: day(5) }], tasks: [{ id: "t1", title: "Call Thandi", status: "NOTSTART", statusText: "Not Started", due: day(1) }], time: [{ date: day(2), who: "Michael du Plessis", minutes: 30, memo: "x" }], errors: [] };
  t.nsWin = { closed: false, postMessage: (m, target) => {
    calls.ns.push({ m: JSON.parse(JSON.stringify(m)), target });
    if (opts.dropFirst && calls.ns.filter((c) => c.m.action === m.action).length === 1) return;     // lost on the way: the Hub retries
    const reply = (o) => setTimeout(() => t.w.dispatchEvent(new t.w.MessageEvent("message", { origin: NSO, data: { source: "aht-support-hub", type: "response", reqId: m.reqId, ...o } })), 20);
    if (m.action === "case") return reply({ data: JSON.parse(JSON.stringify(t.case)) });
    if (m.action === "file") return reply({ data: { name: "error.png", base64: "iVBORw0KGgo=" } });
    if (m.action === "caseHistory") return reply({ data: { messages: [], changes: [] } });
    if (m.action === "setStatus") { if (opts.nsRefuse) return reply({ error: "You do not have permission to edit this case." }); t.case.case.status = m.params.status; t.case.case.statusText = t.case.statuses.find((s) => s.id === m.params.status).name; }
    return reply({ data: { ok: true, id: "900" } });
  } };
  t.goLive = (version = 3) => {
    t.E(`S.nsWin = window.__nsWin; S.nsLive = true;`);
    t.w.dispatchEvent(new t.w.MessageEvent("message", { origin: NSO, data: { source: "aht-support-hub", version, ...(version >= 3 ? { actions: ["case", "setStatus", "setDevops", "addTask", "completeTask", "logTime", "sendEmail", "file"] } : {}), user: "Michael", columns: ["Number", "Subject", "Status", "Company", "Assigned To", "Date Created", "Last Modified", "DevOps Number", "Product", "Internal ID"],
      rows: [["10440", "Invoice export missing tax line", "In Progress", "Hopelands", "Michael du Plessis", nsDate(10), nsDate(1), "2201", "Payroll", "9100"]] } }));
  };
  dom.window.__nsWin = t.nsWin;
  return t;
}
const nsCalls = (t, a) => t.calls.ns.filter((c) => c.m.action === a);
const body = (t) => t.d.getElementById("wBody");
const click = (t, sel) => { const el = typeof sel === "string" ? t.d.querySelector(sel) : sel; if (!el) throw new Error("missing " + sel); el.click(); };
const type = (t, sel, v) => { const el = t.d.querySelector(sel); el.value = v; el.dispatchEvent(new t.w.Event("input", { bubbles: true })); };
const pick = (t, sel, v) => { const el = t.d.querySelector(sel); el.value = v; el.dispatchEvent(new t.w.Event("change", { bubbles: true })); };
const tab = (t, k) => click(t, `#wTabs [data-wtab="${k}"]`);


const hist = (t) => JSON.parse(t.E("JSON.stringify(AUTO.hist)"));
const setItem = (t, id, fields) => t.E(`(function(){ const it = window.__items.find((i) => i.id === ${id}); Object.assign(it.fields, ${JSON.stringify(fields)}); })()`);
(async () => {
  let t = world();
  t.w.__items = null;
  await wait(1200); t.goLive(); await wait(300);
  // expose the fake DevOps items so the test can change them
  t.E(`window.__items = null`);
  // ---------- the screen ----------
  t.E('show("auto")'); await wait(200);
  ok("master switch, off by default", !!t.d.getElementById("auMasterOn") && !t.d.getElementById("auMasterOn").checked && /Off\./.test(t.d.getElementById("auMaster").textContent));
  ok("connection checks shown", /NetSuite/.test(t.d.getElementById("auMaster").textContent) && /Teams/.test(t.d.getElementById("auMaster").textContent));
  ok("Teams reminders kept", !!t.d.getElementById("tmCard"));
  ok("old rules gone", !/Auto-allocate new cases|To-do: close the case|Tell the administrator about cases/.test(t.d.getElementById("vAuto").textContent));
  // ---------- build one from a ready-made idea ----------
  click(t, '[data-au="new"]'); await wait(100);
  ok("ready-made ideas offered", t.d.querySelectorAll("[data-au-tpl]").length >= 6);
  click(t, '[data-au-tpl="ready"]'); await wait(200);
  ok("editor filled from the idea", t.d.querySelector('[data-auf="name"]').value === "Tell the client the fix is ready" && t.d.querySelector('[data-auf="event"]').value === "devopsState");
  ok("plain-English summary", /As soon as the DevOps state changes to Resolved or Closed, for DevOps items where the DevOps item has a linked CRM case and the CRM case is open: email the client\. Each time it happens, after you approve it\./.test(t.d.getElementById("auPrev").textContent), t.d.getElementById("auPrev").textContent);
  ok("preview counts matching tickets", /1 DevOps items match|DevOps items match/.test(t.d.getElementById("auPrev").textContent));
  // validation
  type(t, '[data-auf="name"]', ""); click(t, "#auDlgSave"); await wait(100);
  ok("missing name explained", !t.d.getElementById("auErr").hidden && /Give the automation a name/.test(t.d.getElementById("auErr").textContent));
  type(t, '[data-auf="name"]', "Fix is ready");
  // fill-in buttons insert into the message
  const body0 = t.d.querySelector('[data-aua="0|body"]').value;
  click(t, '#auDlg [data-au-var="{sprint}"]'); await wait(50);
  ok("fill-in inserted", t.d.querySelector('[data-aua="0|body"]').value.length === body0.length + "{sprint}".length && t.E("AUTO.edit.actions[0].body").includes("{sprint}"));
  click(t, "#auDlgSave"); await wait(300);
  ok("saved, off", t.E("autoList().length") === 1 && t.E("autoList()[0].on") === false && /Fix is ready/.test(t.d.getElementById("auList").textContent));
  // ---------- switch on ----------
  t.d.getElementById("auMasterOn").checked = true; t.d.getElementById("auMasterOn").dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(300);
  ok("master on: runs as me", t.E("autoCfg().on") === true && t.E("autoCfg().runnerHub") === "boss@x.com" && /recorded as <b>Michael du Plessis<\/b>/.test(t.d.getElementById("auMaster").innerHTML));
  const sw = t.d.querySelector("[data-au-on]"); sw.checked = true; sw.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(400);
  ok("automation on", t.E("autoList()[0].on") === true);
  await t.E("autoTick()"); await wait(200);
  ok("first check only takes a snapshot", hist(t).length === 0 && t.E("!!AUTO.snap"));
  // ---------- a DevOps change ----------
  t.E(`(function(){ const f = window.fetch; })()`);
  t.E(`S.team.forEach((i) => { if (i.id === 2201) i.state = "Resolved"; }); S.items.forEach((i) => { if (i.id === 2201) i.state = "Resolved"; });`);
  await t.E("autoTick()"); await wait(800);
  let H = hist(t);
  ok("change noticed: waiting for my OK", H.length === 1 && H[0].status === "waiting" && H[0].key === "devops:2201", H);
  ok("email planned to the case contact with fill-ins", H[0].plan && H[0].plan[0].to === "thandi@hopelands.co.za" && /case 10440/.test(H[0].plan[0].body) && /Resolved/.test(H[0].plan[0].body) && /Michael du Plessis/.test(H[0].plan[0].body), H[0].plan);
  ok("nothing sent yet", nsCalls(t, "sendEmail").length === 0);
  t.E('renderAutomations()'); await wait(50);
  ok("waiting list shown", !t.d.getElementById("auQueueWrap").hidden && /Fix is ready/.test(t.d.getElementById("auQueue").textContent));
  // edit then approve
  const ta = t.d.querySelector('#auQueue textarea[data-auq-f$="|body"]'); ta.value = ta.value + "\nP.S. edited"; ta.dispatchEvent(new t.w.Event("input", { bubbles: true }));
  click(t, "[data-auq-ok]"); await wait(800);
  const se = nsCalls(t, "sendEmail")[0];
  ok("approved: email sent through NetSuite on the case", se && se.m.params.caseId === "9100" && se.m.params.to === "thandi@hopelands.co.za" && /P\.S\. edited/.test(se.m.params.body), se && se.m.params);
  H = hist(t);
  ok("recorded as done by Michael", H[0].status === "done" && H[0].by === "Michael du Plessis" && /Emailed thandi@hopelands\.co\.za/.test(H[0].results[0].detail), H[0]);
  t.E('renderAutomations()');
  ok("activity list shows it", /Fix is ready/.test(t.d.getElementById("auHist").textContent) && /Done/.test(t.d.getElementById("auHist").textContent) && /Michael du Plessis/.test(t.d.getElementById("auHist").textContent));
  await t.E("autoTick()"); await wait(400);
  ok("same change not handled twice", hist(t).length === 1);

  // ---------- exclusion by a consultant ----------
  t.E('openWork({ caseKey: "10440" })'); await wait(500);
  ok("workspace offers exclusion", /Exclude it from automation/.test(body(t).textContent));
  click(t, '[data-w-excl="1"]'); await wait(100);
  const xd = t.d.getElementById("exclDlg");
  ok("exclude: asks why and until when (a date by default, a week ahead)", xd && xd.open && !!xd.querySelector("#exclUntil") && xd.querySelector('[name="exclFor"][value="date"]').checked && xd.querySelector("#exclUntil").value > new Date().toISOString().slice(0, 10));
  const inWeek = xd.querySelector("#exclUntil").value;
  xd.querySelector("#exclUntil").value = new Date().toISOString().slice(0, 10);
  xd.querySelector("#exclForm").dispatchEvent(new t.w.Event("submit", { cancelable: true })); await wait(50);
  ok("exclude: a date today or earlier refused", xd.open && t.E("AUTO.excl.length") === 0);
  xd.querySelector("#exclUntil").value = inWeek;
  xd.querySelector("#exclForm").dispatchEvent(new t.w.Event("submit", { cancelable: true })); await wait(400);
  ok("exclude: saved with the end date", t.E("AUTO.excl.length") === 1 && t.E("AUTO.excl[0].until") === inWeek);
  ok("excluded, with a reason and who", t.E("AUTO.excl.length") === 1 && t.E("AUTO.excl[0].key") === "case:10440" && t.E("AUTO.excl[0].reason") === "Special arrangement with the client" && t.E("AUTO.excl[0].byName") === "Michael du Plessis");
  ok("workspace says no automation", /No automation/.test(body(t).textContent));
  t.E('$("work").close(); show("day")'); await wait(200);
  ok("badge on the lists", /No automation/.test(t.d.getElementById("dayList").textContent));
  t.E(`S.team.forEach((i) => { if (i.id === 2201) i.state = "Closed"; }); S.items.forEach((i) => { if (i.id === 2201) i.state = "Closed"; });`);
  await t.E("autoTick()"); await wait(600);
  H = hist(t);
  ok("excluded ticket skipped (linked case excluded)", H.some((h) => h.status === "excluded" && h.key === "devops:2201" && /Special arrangement/.test(h.note)) && !H.some((h) => h.status === "waiting"), H.map((h) => h.status));
  t.E('show("auto")'); await wait(100);
  ok("exclusion listed on the Automation screen", /Special arrangement with the client/.test(t.d.getElementById("auExcl").textContent));
  ok("exclusion list shows the end date, and it can be changed", t.d.querySelector("[data-au-until]") && t.d.querySelector("[data-au-until]").value === inWeek);
  const ui = t.d.querySelector("[data-au-until]"); ui.value = ""; ui.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(200);
  ok("end date removed: until someone includes it again", t.E("AUTO.excl[0].until") === "" && t.E('exclusionFor({ caseKey: "10440" }) !== null'));
  // the date arrives: back with automation by itself
  t.E(`AUTO.excl[0].until = (() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })()`);
  ok("on the end date it no longer counts", t.E('exclusionFor({ caseKey: "10440" })') === null);
  await t.E("exclPurge()"); await wait(100);
  ok("on the end date it's taken off the list and noted in the activity", t.E("AUTO.excl.length") === 0 && hist(t).some((h) => h.autoName === "Exclusion ended" && /ran until/.test(h.note)));
  t.E(`AUTO.excl.push({ key: "case:10440", reason: "x", by: "", byName: "", at: new Date().toISOString(), until: "" })`); t.E("renderAutomations()");
  click(t, "[data-au-unexcl]"); await wait(300);
  ok("included again", t.E("AUTO.excl.length") === 0);

  // ---------- a scheduled automation that acts on its own ----------
  t.E(`saveAutos([...autoList(), { id: "s1", name: "Ask dev for a plan", on: true, activeFrom: "x", subject: "devops", trigger: { type: "schedule", days: [0,1,2,3,4,5,6], time: "00:00" }, match: "all",
    conditions: [{ field: "do.hasCase", op: "no" }], actions: [{ type: "devopsComment", text: "Please plan DevOps {devops} ({devopsTitle}). Thanks, {me}" }], repeat: { mode: "once" }, approval: "auto", startWith: "all" }], "test")`);
  await wait(200);
  await t.E("autoTick()"); await wait(800);
  ok("scheduled: comment posted as me with fill-ins", t.calls.posted.some((c) => c.text === "<div>Please plan DevOps 2300 (Unlinked item). Thanks, Michael du Plessis</div>"), t.calls.posted);
  ok("scheduled: only the matching item", !t.calls.posted.some((c) => /2201/.test(c.text)));
  const n1 = t.calls.posted.length;
  t.E(`AUTO.slots = {}`); await t.E("autoTick()"); await wait(500);
  ok("once per ticket", t.calls.posted.length === n1);

  // ---------- "only tickets that start matching from now" ----------
  t.E(`saveAutos([...autoList(), { id: "s2", name: "New only", on: true, activeFrom: "y", subject: "devops", trigger: { type: "schedule", days: [0,1,2,3,4,5,6], time: "00:00" }, match: "all",
    conditions: [{ field: "do.state", op: "is", value: "New" }], actions: [{ type: "devopsComment", text: "hello" }], repeat: { mode: "once" }, approval: "auto", startWith: "new" }], "test")`);
  await wait(200); await t.E("autoTick()"); await wait(500);
  ok("existing matches left alone at the start", !t.calls.posted.some((c) => c.text === "<div>hello</div>") && hist(t).some((h) => h.auto === "s2" && h.status === "seen"));

  // ---------- a failed action is recorded with the reason ----------
  t.E(`saveAutos([...autoList(), { id: "s3", name: "Teams test", on: true, activeFrom: "z", subject: "devops", trigger: { type: "schedule", days: [0,1,2,3,4,5,6], time: "00:00" }, match: "all",
    conditions: [{ field: "do.hasCase", op: "no" }], actions: [{ type: "teamsMessage", to: "devopsOwner", text: "hi" }], repeat: { mode: "once" }, approval: "auto", startWith: "all" }], "test")`);
  await wait(200); await t.E("autoTick()"); await wait(500);
  const f = hist(t).find((h) => h.auto === "s3");
  ok("failure recorded with a clear reason", f && f.status === "failed" && /Teams isn't connected/.test(f.results[0].error), f);
  t.E('renderAutomations()');
  ok("try again offered", !!t.d.querySelector("[data-au-retry]"));

  // ---------- Teams message from an automation: tracked as acted on / ignored ----------
  t.E(`MS.tok = { account: { username: "boss@x.com" }, refreshExp: Date.now() + 1e8, accessExp: Date.now() + 1e8, access: "x" }; window.__tms = []; teamsSendTo = async (email, html) => { window.__tms.push(email); return { at: new Date().toISOString(), chatUrl: "" }; };`);
  t.E(`saveAutos([...autoList(), { id: "s4", name: "Nudge owner", on: true, activeFrom: "z", subject: "devops", trigger: { type: "schedule", days: [0,1,2,3,4,5,6], time: "00:00" }, match: "all",
    conditions: [{ field: "do.hasCase", op: "no" }], actions: [{ type: "teamsMessage", to: "devopsOwner", text: "Please update {devops}" }], repeat: { mode: "once" }, approval: "auto", startWith: "all" }], "test")`);
  await wait(200); await t.E("autoTick()"); await wait(600);
  const tl = JSON.parse(t.E("JSON.stringify(S.teamsLog.filter((e) => e.trigger === 'automation'))"));
  ok("automation Teams message sent and listed with the Teams reminders", t.E("window.__tms.length") === 1 && tl.length === 1 && tl[0].autoName === "Nudge owner" && tl[0].items[0].nr === "2300", tl);
  const rl = JSON.parse(t.E("JSON.stringify(S.remlog.filter((e) => e.tmId === '" + (tl[0] && tl[0].id) + "'))"));
  ok("and tracked: waiting for the person to act", rl.length === 1 && rl[0].status === "waiting" && rl[0].itemId === 2300 && /automation: Nudge owner/.test(rl[0].channel), rl);
  t.E(`S.remlog.forEach((e) => { if (e.tmId === "${tl[0] && tl[0].id}") e.at = new Date(Date.now() - 6 * 864e5).toISOString(); })`);
  await t.E("evaluateFollowUps()"); await wait(400);
  ok("no change after the deadline: ignored", t.E(`S.remlog.find((e) => e.tmId === "${tl[0] && tl[0].id}").status`) === "ignored");
  t.E('renderAutomations()');
  ok("activity shows the outcome", /Ignored/.test(t.d.getElementById("auHist").textContent), t.d.getElementById("auHist").textContent.slice(0, 400));
  t.E('show("follow")'); await wait(300);
  ok("Teams reminders tab shows it with the automation's name", /Automation: Nudge owner/.test(t.d.getElementById("tmLogRows") ? t.d.getElementById("tmLogRows").textContent : ""), t.d.getElementById("tmLogRows") && t.d.getElementById("tmLogRows").textContent.slice(0, 300));
  t.E('show("auto")');

  // ---------- master off: nothing runs ----------
  t.E(`HUB.cfg.automation.on = false; AUTO.slots = {}`);
  const before = hist(t).length; await t.E("autoTick()"); await wait(300);
  ok("master off: nothing runs", hist(t).length === before);

  // ---------- another administrator's Hub doesn't run them ----------
  t = world();
  await wait(1200); t.goLive(); await wait(200);
  t.E(`HUB.cfg.automation = { on: true, runnerHub: "someone@x.com", runnerName: "Someone Else" }; HUB.cfg.automations = [{ id: "z", name: "Z", on: true, activeFrom: "", subject: "devops", trigger: { type: "schedule", days: [0,1,2,3,4,5,6], time: "00:00" }, match: "all", conditions: [], actions: [{ type: "devopsComment", text: "x" }], repeat: { mode: "once" }, approval: "auto", startWith: "all" }]`);
  await t.E("autoTick()"); await wait(300);
  ok("only the runner's Hub acts", t.calls.posted.length === 0 && hist(t).length === 0);
  t.E('show("auto")'); await wait(100);
  ok("says who runs them", /run from <b>Someone Else<\/b>'s Hub/.test(t.d.getElementById("auMaster").innerHTML) && /Run them from my Hub instead/.test(t.d.getElementById("auMaster").textContent));

  // ---------- sample data ----------
  t = world();
  await wait(1200);
  t.d.getElementById("demoBtn").click(); await wait(800);
  t.E('show("auto")'); await t.E("autoTick()"); await wait(1500);
  ok("sample: automations listed and switched on", t.d.querySelectorAll("#auList .aucard").length >= 3 && t.E("autoCfg().on"));
  t.E("renderAutomations()");
  ok("sample: some wait for OK", !t.d.getElementById("auQueueWrap").hidden, t.E("JSON.stringify(AUTO.demoHist.map((h) => h.status))"));
  ok("sample: nothing sent anywhere", t.calls.ns.length === 0 && !t.calls.ado.some((c) => (c.method === "POST" || c.method === "PATCH") && !/wiql|workitemsbatch/.test(c.url)));

  // ---------- "Only if" in plain sentences ----------
  click(t, '[data-au="new"]'); await wait(100); click(t, '[data-au-tpl=""]'); await wait(200); t.E("AUTO.edit.conditions = []; renderAutoEditor()");
  pick(t, "#auAddCond", "case.closed|no"); await wait(100);
  ok("yes/no facts are one sentence", t.E("JSON.stringify(AUTO.edit.conditions)") === JSON.stringify([{ field: "case.closed", op: "no", value: "" }]) && t.d.querySelector('[data-auc-pick="0"]').selectedOptions[0].textContent === "The CRM case is open");
  pick(t, "#auAddCond", "case.status"); await wait(100);
  ok("lists become buttons to pick", t.d.querySelectorAll('[data-au-pill^="1|"]').length >= 2 && t.E("AUTO.edit.conditions[1].op") === "oneOf");
  const p1 = t.d.querySelectorAll('[data-au-pill^="1|"]');
  click(t, p1[0]); await wait(50); click(t, t.d.querySelectorAll('[data-au-pill^="1|"]')[1]); await wait(50);
  ok("picked values saved", t.E("AUTO.edit.conditions[1].value").split(", ").length === 2 && t.d.querySelectorAll('[data-au-pill^="1|"][aria-pressed="true"]').length === 2);
  type(t, '[data-auc-add="1"]', "Waiting on client"); click(t, '[data-au-addval="1"]'); await wait(50);
  ok("a value not in the list can be added", /Waiting on client/.test(t.E("AUTO.edit.conditions[1].value")));
  ok("and/or joiner shown", /and/i.test(t.d.querySelector(".aujoin").textContent));
  pick(t, "#auAddCond", "case.daysIdle"); await wait(100);
  ok("numbers read as a sentence with days", /days/.test(t.d.querySelectorAll(".aucond2")[2].textContent) && t.E("AUTO.edit.conditions[2].op") === "gte");
  ok("summary in plain English", /CRM case is open/.test(t.d.getElementById("auPrev").textContent), t.d.getElementById("auPrev").textContent.slice(0, 300));
  // age of the CRM case and of the DevOps item, and the category fields
  t.E("AUTO.edit.conditions = []; renderAutoEditor()"); await wait(50);
  const opts = [...t.d.querySelectorAll("#auAddCond option")].map((o) => o.textContent);
  ok("picker: 'The CRM case is … days old or older' and 'The DevOps item is … days old or older'", opts.includes("The CRM case is … days old or older") && opts.includes("The DevOps item is … days old or older"), opts.slice(0, 8));
  ok("picker: CRM category, sub category and type near the top", ["The CRM category …", "The CRM sub category …", "The CRM type …"].every((x) => opts.indexOf(x) > -1 && opts.indexOf(x) < 6), opts.slice(0, 8));
  pick(t, "#auAddCond", "case.ageDays"); await wait(80);
  const row0 = t.d.querySelectorAll(".aucond2")[0];
  ok("age: just a number of days, 'days old or older' (no compare box)", !row0.querySelector('[data-auc="0|op"]') && /days old or older/.test(row0.textContent) && t.E("AUTO.edit.conditions[0].op") === "gte");
  t.E("AUTO.edit.conditions[0].value = '30'; AUTO.edit.conditions.push({ field: 'do.ageDays', op: 'gte', value: '14' }); renderAutoEditor()"); await wait(250);
  ok("summary: 'the CRM case is 30 days old or older and the DevOps item is 14 days old or older'", /the CRM case is 30 days old or older and the DevOps item is 14 days old or older/.test(t.d.getElementById("auPrev").textContent), t.d.getElementById("auPrev").textContent.slice(0, 300));
  const want = t.E(`allSubjects("case").filter((k) => { const f = subjectFacts("case", k).facts; return f["case.ageDays"] >= 30 && (f["do.ageDays"] || []).some((x) => x >= 14); }).length`);
  ok("matches: cases at least 30 days old with a DevOps item at least 14 days old", t.E(`allSubjects("case").filter((k) => ENGINE.matchConditions(AUTO.edit.conditions, "all", subjectFacts("case", k).facts).ok).length`) === want);
  pick(t, "#auAddCond", "case.category"); await wait(100);
  ok("category: the categories on the cases are buttons to pick", t.E("AUTO.edit.conditions[2].field") === "case.category" && t.E("AUTO.edit.conditions[2].op") === "oneOf" && t.d.querySelectorAll('[data-au-pill^="2|"]').length === t.E('Math.min(valuesFor("case.category").length, 24)') && t.d.querySelectorAll('[data-au-pill^="2|"]').length > 0);
  const cat = t.d.querySelector('[data-au-pill^="2|"]').textContent; click(t, t.d.querySelector('[data-au-pill^="2|"]')); await wait(60);
  ok("category: a picked category is part of the automation", t.E("AUTO.edit.conditions[2].value") === cat && t.E(`allSubjects("case").filter((k) => ENGINE.matchConditions([AUTO.edit.conditions[2]], "all", subjectFacts("case", k).facts).ok).every((k) => caseInfo(k).category === ${JSON.stringify(cat)})`));
  t.d.getElementById("auDlg").close && t.d.getElementById("auDlg").close();

  console.log(`${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL crashed", e && e.stack); process.exit(1); });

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
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) { w.localStorage.setItem("sh.dayMode", JSON.stringify("table"));
    w.localStorage.setItem("sh.org", JSON.stringify("contoso")); w.localStorage.setItem("sh.pat", JSON.stringify("abc"));
    w.localStorage.setItem("sh.nsUrl", JSON.stringify(NSO + "/app/site/hosting/scriptlet.nl?script=1&deploy=1"));
    w.localStorage.setItem("sh.nsAuto", JSON.stringify(false));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event("close")); };
    w.confirm = () => (opts.confirm === undefined ? true : opts.confirm); w.alert = () => {};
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
    if (m.action === "setStatus" && t.keepStatus) return reply({ data: { ok: true } });   // a workflow in NetSuite puts it back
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

(async () => {
  // ---------- live: a version 3 connector ----------
  let t = world();
  await wait(1200); t.goLive(); await wait(300);
  t.E('show("day")'); await wait(200);
  const dayRows = [...t.d.querySelectorAll("#dayList tbody tr")];
  const cells = (r) => [...r.querySelectorAll("td")].map((c) => c.textContent.replace(/\s+/g, " ").trim());
  const hdr = [...t.d.querySelectorAll("#dayList thead th")].map((h) => h.textContent.trim());
  ok("My day has CRM nr and DevOps nr columns", hdr[1].startsWith("CRM nr") && hdr[2].startsWith("DevOps nr"), hdr);
  const caseRow = dayRows.find((r) => /Case/.test(cells(r)[1]));
  ok("case row shows its DevOps number", caseRow && cells(caseRow)[1].startsWith("10440") && cells(caseRow)[2].startsWith("2201"), caseRow && cells(caseRow));
  const both = dayRows.filter((r) => cells(r)[1].startsWith("10440") || cells(r)[2].startsWith("2201"));
  ok("case 10440 and its DevOps 2201 (both mine) are one row, with both numbers", both.length === 1 && cells(both[0])[1].startsWith("10440") && cells(both[0])[2].startsWith("2201"), both.map(cells));
  ok("who has the CRM case is shown", both[0] && !!both[0].querySelector("td:nth-child(2) .owner") && /Michael du Plessis|You/.test(both[0].querySelector("td:nth-child(2) .owner").textContent), both[0] && both[0].querySelector("td:nth-child(2)").textContent);
  ok("who has the DevOps item is shown", caseRow && caseRow.querySelector("td:nth-child(3) .owner") && caseRow.querySelector("td:nth-child(3) .owner").textContent === "Michael du Plessis");
  const loneRow = dayRows.find((r) => cells(r)[2].startsWith("2300"));
  ok("DevOps item without a case shows a dash for CRM", loneRow && cells(loneRow)[1] === "—", loneRow && cells(loneRow));
  t.E('S.ct.hide = ["Number", "Linked DevOps", "Company"]; show("cases"); try { renderCrmTab(); } catch (e) {}'); await wait(200);
  const ctH = [...t.d.querySelectorAll("#ctHead th")].map((h) => h.textContent.trim());
  ok("Cases table always shows the CRM number and linked DevOps", ctH.some((h) => h.startsWith("Number")) && ctH.some((h) => h.startsWith("Linked DevOps")) && !ctH.some((h) => h.startsWith("Company")), ctH);
  t.E('show("day")'); await wait(200);
  const row = [...t.d.querySelectorAll("#dayList tr")].find((r) => /10440/.test(r.textContent) && /Case/.test(r.textContent));
  ok("My day row has Work on it and Open in NetSuite", row && /Work on it/.test(row.textContent) && /Open in NetSuite/.test(row.textContent));
  click(t, [...row.querySelectorAll("button")].find((b) => b.textContent === "Work on it")); await wait(600);
  ok("workspace opens", t.d.getElementById("work").open && /Invoice export missing tax line/.test(t.d.getElementById("wH").textContent));
  ok("tabs", ["Overview", "Emails", "Tasks & time", "DevOps", "Files", "History"].every((x) => t.d.getElementById("wTabs").textContent.includes(x)));
  ok("Open CRM case and Open DevOps kept", /Open CRM case \d+/.test(t.d.getElementById("wLinks").textContent) && /Open DevOps 2201/.test(t.d.getElementById("wLinks").textContent));
  const caseReq = nsCalls(t, "case")[0];
  ok("case loaded from NetSuite by its internal ID", caseReq && caseReq.m.params.caseId === "9100");
  ok("requests go only to the NetSuite address", t.calls.ns.every((c) => c.target === NSO), t.calls.ns.map((c) => c.target));
  ok("overview: summary, details, quick actions", /Summary/.test(body(t).textContent) && /Thandi Nkosi/.test(body(t).textContent) && /Email the client/.test(body(t).textContent));
  ok("overview: when DevOps is planned", /In the current sprint \(Sprint 24\)/.test(body(t).textContent), body(t).textContent);
  // status
  pick(t, '[data-wf="status"]', "5"); click(t, '[data-w="saveStatus"]'); await wait(500);
  ok("status saved through NetSuite", nsCalls(t, "setStatus").length === 1 && nsCalls(t, "setStatus")[0].m.params.status === "5" && /Status changed to Closed/.test(body(t).textContent));
  ok("case reloaded after the change", nsCalls(t, "case").length >= 2);
  ok("closed: the case shows as closed in the Hub straight away (before the saved search catches up)", t.E(`caseInfo(W.caseKey).closed`) === true && t.E(`caseInfo(W.caseKey).status`) === "Closed");
  // NetSuite keeps the old status (a workflow or script on the case puts it back)
  t.keepStatus = true; pick(t, '[data-wf="status"]', "1"); click(t, '[data-w="saveStatus"]'); await wait(600);
  ok("status not kept by NetSuite: said plainly, not 'Status changed'", /NetSuite didn't keep the new status: the case is still Closed/.test(body(t).textContent) && !/Status changed to Not Started/.test(body(t).textContent), body(t).textContent.slice(0, 300));
  ok("status not kept: the Hub doesn't pretend it changed", t.E(`caseInfo(W.caseKey).status`) === "Closed");
  t.keepStatus = false;
  // DevOps number
  type(t, '[data-wf="devnr"]', "2201, 2300"); click(t, '[data-w="saveDevNr"]'); await wait(600);
  ok("DevOps number saved on the case", nsCalls(t, "setDevops").length === 1 && nsCalls(t, "setDevops")[0].m.params.value === "2201, 2300");
  ok("case number written on the new DevOps item", t.calls.ado.some((c) => c.method === "PATCH" && /workitems\/2300/.test(c.url) && c.body.includes("Custom.CaseNumber") && c.body.includes("10440")));
  ok("existing link not rewritten", !t.calls.ado.some((c) => c.method === "PATCH" && /workitems\/2201\?/.test(c.url)));

  // emails
  tab(t, "emails"); await wait(100);
  ok("email thread shown", /Any news\?/.test(body(t).textContent) && /From the client/.test(body(t).textContent));
  ok("email text never runs as code", !t.w.__pwned3 && body(t).innerHTML.includes("&lt;script&gt;"));
  click(t, '[data-w="reply"]'); await wait(50);
  ok("reply fills To and Subject", t.E("W.f.eTo") === "thandi@hopelands.co.za" && /thandi@hopelands\.co\.za/.test(t.d.querySelector('[data-rcpt="eTo"]').textContent) && t.d.querySelector('[data-wf="eSubj"]').value === "Re: Any news?", t.E("W.f.eTo"));
  type(t, '[data-wf="eBody"]', "Hi Thandi,\n\nThe fix is in testing.\n\nKind regards");
  { const sel = t.d.querySelector('[data-wf="eStatus"]'), row = sel.closest(".wrow");
    ok("email: the case status choice sits next to Send email, in plain words", row.querySelector('[data-w="sendEmail"]') && /Case status after sending:/.test(row.textContent) && /^No change \(stays /.test(sel.options[0].textContent) && /Optional: change the CRM case's status when the email goes/.test(row.nextElementSibling.textContent) && !/After sending, set the status to|Keep it as/.test(body(t).textContent), row.textContent); }
  pick(t, '[data-wf="eStatus"]', "1");
  click(t, '[data-w="sendEmail"]'); await wait(500);
  const se = nsCalls(t, "sendEmail")[0];
  ok("email sent through NetSuite", se && se.m.params.to === "thandi@hopelands.co.za" && /fix is in testing/.test(se.m.params.body) && se.m.params.status === "1" && se.m.params.caseId === "9100");
  ok("confirmation shown", /Email sent to thandi@hopelands.co.za/.test(body(t).textContent));
  // a picture pasted into the message, with an older connector (version 3): sent as an attachment, not dropped
  click(t, '[data-w="reply"]'); await wait(50);
  t.E(`W.f.eBody = "See this:\\n«Picture 1»\\nThanks"; W.f.eBodyPics = [{ marker: "«Picture 1»", name: "screenshot.png", file: new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }), url: "" }]; wRender()`); await wait(50);
  ok("older connector: says pictures go as attachments", /sent as attachments instead/.test(body(t).textContent));
  click(t, '[data-w="sendEmail"]'); await wait(600);
  const se2 = nsCalls(t, "sendEmail")[1];
  ok("older connector: the picture is attached, with a note where it goes", se2 && se2.m.params.attachments.some((a) => a.name === "screenshot.png" && a.base64) && /\(see the attached picture: screenshot\.png\)/.test(se2.m.params.body) && !/«Picture/.test(se2.m.params.body) && !(se2.m.params.inline || []).length, se2 && se2.m.params);
  // attachment download
  ok("a picture attached to the email is shown in the email", nsCalls(t, "file").some((c) => c.m.params.fileId === "f1") && !!body(t).querySelector('.wpics [data-pic-file="f1"]'));
  const before = nsCalls(t, "file").length;
  click(t, '[data-w="nsFile"]'); await wait(300);
  ok("attachment downloaded through NetSuite", nsCalls(t, "file").length === before + 1 && nsCalls(t, "file").slice(-1)[0].m.params.fileId === "f1");

  // tasks & time
  tab(t, "work"); await wait(100);
  ok("tasks shown, overdue flagged", /Call Thandi/.test(body(t).textContent) && /overdue/.test(body(t).textContent));
  ok("one form: Log an activity, no separate time logging", !!t.d.querySelector('#wBody [data-w="saveAct"]') && !t.d.querySelector('#wBody [data-w="logTime"]') && !t.d.querySelector('#wBody [data-w="addTask"]'));
  click(t, '[data-w="saveAct"]'); await wait(50);
  ok("activity needs a task title", /Give the task a title first/.test(body(t).textContent) && !nsCalls(t, "addTask").length);
  ok("labels: Task title and What did you do - Detailed feedback required, both required, no (optional)", /Task title \*/.test(body(t).textContent) && /What did you do - Detailed feedback required \*/.test(body(t).textContent) && !/Notes \(optional\)/.test(body(t).textContent) && t.d.querySelector('[data-wf="acTitle"]').required && t.d.querySelector('[data-wf="acNotes"]').required);
  type(t, '[data-wf="acTitle"]', "Sent the fix to Thandi"); click(t, '[data-w="saveAct"]'); await wait(50);
  ok("activity needs the detailed feedback", /Fill in What did you do - Detailed feedback required/.test(body(t).textContent) && !nsCalls(t, "addTask").length);
  type(t, '[data-wf="acNotes"]', "Sent the corrected export file and asked her to test it."); click(t, '[data-w="saveAct"]'); await wait(500);
  const at = nsCalls(t, "addTask")[0];
  ok("activity without time: a Completed task on the case", at && at.m.params.title === "Sent the fix to Thandi" && at.m.params.notes === "Sent the corrected export file and asked her to test it." && at.m.params.done === true && /^\d{4}-\d{2}-\d{2}$/.test(at.m.params.date));
  t.E('W.f.acOpen = "1"; wRender()'); await wait(20);
  type(t, '[data-wf="acTitle"]', "Call back on Friday"); type(t, '[data-wf="acNotes"]', "Thandi asked for a call on Friday."); click(t, '[data-w="saveAct"]'); await wait(500);
  const at2 = nsCalls(t, "addTask")[1];
  ok("kept open when asked, with due date and priority", at2 && at2.m.params.done === false && /^\d{4}-\d{2}-\d{2}$/.test(at2.m.params.due) && at2.m.params.priority === "MEDIUM");
  click(t, '[data-w="taskDone"]'); await wait(500);
  ok("task marked done", nsCalls(t, "completeTask")[0] && nsCalls(t, "completeTask")[0].m.params.taskId === "t1");
  type(t, '[data-wf="tmTime"]', "1:30"); await wait(50);
  ok("time read back in words", /That's 1:30 \(h:mm\)/.test(body(t).textContent));
  type(t, '[data-wf="tmTime"]', "abc"); await wait(50);
  ok("bad time explained", /Type the time as h:mm/.test(body(t).textContent));
  click(t, '#work [data-w="tmQuick"][data-v="45"]'); await wait(50);
  type(t, '[data-wf="acTitle"]', "Call with Thandi"); type(t, '[data-wf="acNotes"]', "Went through the import steps with Thandi.");
  click(t, '[data-w="saveAct"]'); await wait(500);
  const lt = nsCalls(t, "logTime")[0];
  ok("activity with time: the time goes inside a new task, made open first", lt && lt.m.params.minutes === 45 && lt.m.params.taskTitle === "Call with Thandi" && lt.m.params.notes === "Went through the import steps with Thandi." && lt.m.params.done === false && !lt.m.params.taskId && /^\d{4}-\d{2}-\d{2}$/.test(lt.m.params.date));
  await wait(500);
  ok("activity with time: then the task is set to Completed", nsCalls(t, "completeTask").length >= 1, nsCalls(t, "completeTask").map((c) => c.m.params));
  ok("every write has its own request ID", new Set(t.calls.ns.map((c) => c.m.reqId)).size === t.calls.ns.length);

  // DevOps
  tab(t, "devops"); await wait(300);
  ok("DevOps facts and plan", /Sprint 24/.test(body(t).textContent) && /Target date/.test(body(t).textContent) && /In the current sprint/.test(body(t).textContent));
  ok("hidden states not offered", !/Removed/.test(t.d.querySelector('[data-wf="doState2201"]').innerHTML));
  ok("description: formatting kept, scripts and bad links removed", /<b>missing<\/b>/.test(body(t).innerHTML) && !t.w.__pwned && !/javascript:/.test(body(t).innerHTML) && /href="https:\/\/ok.example.com\/a"/.test(body(t).innerHTML));
  ok("pictures become a download button", !!t.d.querySelector("#wBody [data-w-doimg]") && !t.d.querySelector("#wBody img"));
  ok("discussion shown safely", /Fix in/.test(body(t).textContent) && !t.w.__pwned2);
  type(t, '[data-wf="dc"]', "Client says <urgent> & needs it Friday\nThanks"); click(t, '[data-w="doComment"]'); await wait(400);
  ok("comment posted, escaped, line breaks kept", t.calls.posted[0] && t.calls.posted[0].text === "<div>Client says &lt;urgent&gt; &amp; needs it Friday<br>Thanks</div>");
  pick(t, '[data-wf="doState2201"]', "Resolved"); click(t, '[data-w="doState"][data-id="2201"]'); await wait(400);
  const sp = t.calls.ado.find((c) => c.method === "PATCH" && /workitems\/2201\?/.test(c.url));
  ok("state changed, protected against someone else's change", sp && JSON.parse(sp.body).some((o) => o.op === "test" && o.path === "/rev" && o.value === 4) && JSON.parse(sp.body).some((o) => o.path === "/fields/System.State" && o.value === "Resolved"));
  click(t, '[data-w="doFile"]'); await wait(200);
  ok("DevOps attachment downloaded with the token", t.calls.ado.some((c) => c.url.startsWith("https://dev.azure.com/contoso/_apis/wit/attachments/abc?download=true")));
  // create
  click(t, '[data-w="create"]'); await wait(300);
  ok("create form prefilled from the case", t.d.querySelector('[data-wf="cTitle"]').value === "Invoice export missing tax line" && /CRM case: 10440/.test(t.d.querySelector('[data-wf="cDesc"]').value) && /month-end is Friday/.test(t.d.querySelector('[data-wf="cDesc"]').value));
  ok("only useful types offered", !/Epic/.test(t.d.querySelector('[data-wf="cType"]').innerHTML));
  click(t, '[data-w="doCreate"]'); await wait(800);
  const cr = t.calls.ado.find((c) => /workitems\/\$Bug/.test(c.url));
  ok("DevOps item created with title, description and case number", cr && cr.ct === "application/json-patch+json" && JSON.parse(cr.body).some((o) => o.path === "/fields/Custom.CaseNumber" && o.value === "10440") && JSON.parse(cr.body).some((o) => o.path === "/fields/System.Title"));
  ok("new item linked on the case in NetSuite", nsCalls(t, "setDevops").slice(-1)[0].m.params.value.includes("2400"));

  // files and history
  tab(t, "files"); await wait(100);
  ok("files from the case, the emails and DevOps", /notes.pdf/.test(body(t).textContent) && /error.png/.test(body(t).textContent) && /trace.log/.test(body(t).textContent));
  tab(t, "history"); await wait(400);
  ok("history loads", /History/.test(body(t).textContent) && !/Loading the history/.test(body(t).textContent));

  // ---------- NetSuite refuses ----------
  t = world({ nsRefuse: true });
  await wait(1200); t.goLive(); await wait(300);
  t.E('openWork({ caseKey: "10440" })'); await wait(400);
  pick(t, '[data-wf="status"]', "5"); click(t, '[data-w="saveStatus"]'); await wait(400);
  ok("NetSuite's refusal shown in plain words", /You do not have permission to edit this case/.test(body(t).textContent));

  // ---------- a lost message is retried with the same ID (the connector runs it only once) ----------
  t = world({ dropFirst: true });
  await wait(1200); t.goLive(); await wait(300);
  t.E("nsRequest0 = nsRequest; nsRequest = (a, p, to, id) => nsRequest0(a, p, 300, id)");
  t.E('openWork({ caseKey: "10440" })'); await wait(1200);
  pick(t, '[data-wf="status"]', "5"); click(t, '[data-w="saveStatus"]'); await wait(1200);
  const ss = nsCalls(t, "setStatus");
  ok("retried once with the same request ID", ss.length === 2 && ss[0].m.reqId === ss[1].m.reqId, ss.map((c) => c.m.reqId));
  ok("then succeeded", /Status changed to Closed/.test(body(t).textContent));

  // ---------- older connector ----------
  t = world();
  await wait(1200); t.goLive(2); await wait(300);
  t.E('openWork({ caseKey: "10440" })'); await wait(400);
  ok("older connector: asks for the update, Open CRM case still there", /older version/.test(body(t).textContent) && /Open CRM case \d+/.test(t.d.getElementById("wLinks").textContent));
  ok("older connector: nothing sent to NetSuite", nsCalls(t, "case").length === 0);
  ok("older connector: DevOps still works", t.calls.ado.some((c) => /workitems\/2201\?\$expand=all/.test(c.url)));

  // ---------- not connected ----------
  t = world();
  await wait(1200); t.goLive(); await wait(200);
  t.E("S.nsWin = null; S.nsLive = false;");
  t.E('openWork({ caseKey: "10440" })'); await wait(300);
  ok("not connected: Connect NetSuite offered", !!t.d.getElementById("wConnectNs"));
  ok("not connected: save disabled", t.d.querySelector('[data-w="saveStatus"]').disabled);

  // ---------- DevOps-only item ----------
  t = world();
  await wait(1200);
  t.E('openWork({ devopsId: 2300 })'); await wait(400);
  ok("DevOps item without a case opens on DevOps", /Unlinked item/.test(t.d.getElementById("wH").textContent) && !/Emails/.test(t.d.getElementById("wTabs").textContent));
  ok("not planned yet explained", /Not planned yet/.test(body(t).textContent));

  // ---------- sample data: everything works without NetSuite or DevOps ----------
  t = world();
  await wait(1200);
  t.d.getElementById("demoBtn").click(); await wait(1000); t.calls.ado.length = 0;
  const k = t.E("hubPrepare(); (devopsAll().find((i) => i.crm && caseInfo(caseKey(i.crm))) || {}).crm");
  t.E(`openWork({ caseKey: caseKey(${JSON.stringify(k)}) })`); await wait(800);
  ok("sample: case loads", /Thandi Nkosi/.test(body(t).textContent));
  pick(t, '[data-wf="status"]', "3"); click(t, '[data-w="saveStatus"]'); await wait(1000);
  ok("sample: status changes", /Status changed to Waiting on client/.test(body(t).textContent), body(t).textContent.slice(0, 600));
  tab(t, "emails"); click(t, '[data-w="compose"]'); await wait(50);
  type(t, '[data-wf="eBody"]', "Hi Thandi,\n\nUpdate: fixed.\n\nKind regards");
  click(t, '[data-w="sendEmail"]'); await wait(1000);
  ok("sample: email appears in the thread", /Update: fixed/.test(body(t).textContent) && /Email sent/.test(body(t).textContent));
  tab(t, "work"); type(t, '[data-wf="acTitle"]', "Followed up with the client"); type(t, '[data-wf="acNotes"]', "Asked whether the fix works."); type(t, '[data-wf="tmTime"]', "1.5h"); click(t, '[data-w="saveAct"]'); await wait(1000);
  ok("sample: activity saved as Completed with its time", /Activity saved as Completed with 1:30/.test(body(t).textContent) && /Followed up with the client/.test(body(t).textContent));
  tab(t, "devops"); await wait(200);
  type(t, '[data-wf="dc"]', "Client confirmed"); click(t, '[data-w="doComment"]'); await wait(600);
  ok("sample: comment posted", /Client confirmed/.test(body(t).textContent));
  ok("sample: nothing sent anywhere", t.calls.ns.length === 0 && !t.calls.ado.some((c) => c.method === "POST" || c.method === "PATCH"), [t.calls.ns.length, t.calls.ado.filter((c) => c.method !== "GET").map((c) => c.url)]);

  console.log(`${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL crashed", e && e.stack); process.exit(1); });

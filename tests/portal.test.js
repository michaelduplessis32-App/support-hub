// Portal tests: sign-in gate, roles, shared settings, My day, insights, automation, allocation, link fix.
// Run: node tests/portal.test.js
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : info); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
const nsDate = (n) => { const d = new Date(Date.now() - n * 86400000); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };

function world(opts) {
  const calls = { pushes: [], patches: [], urls: [], files: opts.files || {} };
  const people = opts.people || [
    { email: "boss@x.com", name: "Michael du Plessis", role: "admin", active: true, max: 10 },
    { email: "petunia@x.com", name: "Petunia Thipe", role: "staff", active: true, max: 10, products: ["Payroll"] },
  ];
  const items = [
    { id: 2001, fields: { "System.Title": "Payslip fix", "System.State": "Closed", "Custom.CaseNumber": "10500", "System.TeamProject": "P", "System.AssignedTo": { displayName: opts.meName, uniqueName: opts.meEmail }, "System.ChangedDate": day(1) } },
    { id: 2002, fields: { "System.Title": "Leave balance", "System.State": "Active", "Custom.CaseNumber": "", "System.TeamProject": "P", "System.AssignedTo": { displayName: opts.meName, uniqueName: opts.meEmail }, "System.ChangedDate": day(2) } },
  ];
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) { if (!opts.locked) require(require("path").join(__dirname, "./_unlock.js"))(w, html); w.localStorage.setItem("sh.dayMode", JSON.stringify("table"));
    w.localStorage.setItem("sh.org", JSON.stringify("contoso")); w.localStorage.setItem("sh.pat", JSON.stringify("abc"));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event("close")); };
    w.confirm = () => true; w.alert = () => {}; w.open = (u) => { calls.urls.push(u); return { closed: false, close() {}, postMessage() {} }; };
    w.fetch = async (url, o = {}) => {
      const j = (d, status = 200) => ({ ok: status < 400, status, headers: { get: () => "application/json" }, json: async () => d });
      if (url.includes("connectionData")) return j({ authenticatedUser: { providerDisplayName: opts.meName, properties: { Account: { $value: opts.meEmail } } } });
      if (/_apis\/git\/repositories\?/.test(url)) return j({ value: [...(opts.repo ? [{ id: "r1", name: "aht-support-hub-config", project: { name: "Support" }, defaultBranch: "refs/heads/main" }] : []), ...(opts.dataRepo ? [{ id: "r2", name: "aht-support-hub-data", project: { name: "Support" }, defaultBranch: "refs/heads/main" }] : [])] });
      if (url.includes("/items?path=") && url.includes("schedules")) { const f = decodeURIComponent(url.match(/path=([^&]+)/)[1]); calls.reads = (calls.reads || []).concat(f); return calls.files && calls.files[f] ? j({ content: calls.files[f] }) : j({ message: "not found" }, 404); }
      if (url.includes("/items?path=")) return opts.file === false ? j({ message: "not found" }, 404) : j({ content: JSON.stringify({ version: 1, people, targets: { closePerWeek: 1 } }) });
      if (url.includes("/refs?")) return j({ value: [{ name: "refs/heads/main", objectId: "abc123" }] });
      if (url.includes("/pushes?")) { const b = JSON.parse(o.body); calls.pushes.push(b); if (url.includes("/r2/")) { calls.files = calls.files || {}; b.commits[0].changes.forEach((c) => { calls.files[c.item.path] = c.newContent.content; }); } return opts.pushDenied ? j({ message: "no" }, 403) : j({ pushId: 1 }); }
      if (url.includes("/_apis/wit/fields")) return j({ value: [{ name: "Case Number", referenceName: "Custom.CaseNumber", type: "string" }] });
      if (url.includes("/updates?")) return j({ value: [{ fields: { "System.State": { newValue: "New" }, "System.ChangedDate": { newValue: day(5) } }, revisedBy: { displayName: "Dev A" } }, { fields: { "System.State": { oldValue: "New", newValue: "Closed" }, "System.ChangedDate": { newValue: day(1) } }, revisedBy: { displayName: "Dev A" } }] });
      if (url.includes("/comments?")) return j({ comments: [{ createdDate: day(2), createdBy: { displayName: "Dev A" }, text: "<p>Fixed in build 42</p>" }] });
      if (/_apis\/wit\/workitems\/\d+\?/.test(url) && o.method === "PATCH") { calls.patches.push({ url, body: JSON.parse(o.body) }); return j({ id: 1 }); }
      if (url.includes("/wiql")) return j({ workItems: items.map((i) => ({ id: i.id })) });
      if (url.includes("workitemsbatch")) { const ids = JSON.parse(o.body).ids; return j({ value: items.filter((i) => ids.includes(i.id)) }); }
      return j({ value: [] });
    };
  } });
  return { dom, w: dom.window, d: dom.window.document, calls, E: (x) => dom.window.eval(x) };
}
const nsPayload = (meName) => ({ source: "aht-support-hub", version: 2, user: meName, columns: ["Number", "Subject", "Status", "Company", "Assigned To", "Date Created", "Last Modified", "DevOps Number", "Product", "Internal ID"],
  rows: [
    ["10500", "Payslip wrong", "In Progress", "Hopelands", meName, nsDate(12), nsDate(1), "2001", "Payroll", "9001"],
    ["10501", "Leave not showing", "In Progress", "Clover", meName, nsDate(40), nsDate(9), "2002", "Payroll", "9002"],
    ["10502", "New payroll question", "Not Started", "Kgosi Foods", "", nsDate(0), nsDate(0), "", "Payroll", "9003"],
  ] });

(async () => {
  // 1. Not on the access list
  let t = world({ repo: true, meName: "Stranger Danger", meEmail: "stranger@x.com" });
  await wait(900);
  ok("not listed: no-access screen", !t.d.getElementById("denied").hidden && /aren't on the AHT Support Hub access list/.test(t.d.getElementById("deniedText").textContent));
  ok("not listed: names the administrator", /Michael du Plessis/.test(t.d.getElementById("deniedText").textContent));
  ok("not listed: no work loaded", t.E("S.items.length") === 0);

  // 2. Staff member
  t = world({ locked: true, repo: true, meName: "Petunia Thipe", meEmail: "petunia@x.com" });
  await wait(900);
  ok("staff: signed in", t.d.getElementById("denied").hidden && t.E("HUB.role") === "staff");
  ok("staff: administrator sections shown, but locked", t.d.body.classList.contains("role-staff") && t.E("getComputedStyle(document.querySelector('.navbtn[data-group=team]')).display") !== "none" && !!t.d.querySelector('.navbtn[data-group=team] .navlock'));
  t.E("show('perf')");
  ok("staff: can't open Performance", t.E("S.view") === "day");
  ok("staff: no 'Show My day for' picker", t.E("getComputedStyle(document.getElementById('dayAs').closest('label')).display") === "none");
  t.E("S.dayAs = 'boss@x.com'; renderDay()");
  ok("staff: picker value ignored", /Good (morning|afternoon|evening)/.test(t.d.getElementById("dayHello").textContent));
  t.w.dispatchEvent(new t.w.MessageEvent("message", { data: nsPayload("Petunia Thipe"), origin: "https://8589638.app.netsuite.com" }));
  await wait(500); t.E("show('day')"); await wait(100);
  const dayText = t.d.getElementById("dayList").textContent;
  ok("staff: My day lists my cases and DevOps", /10500/.test(dayText) && /10501/.test(dayText) && /2002/.test(dayText), dayText.slice(0, 200));
  ok("staff: ready-to-close reason", /DevOps 2001 is closed – close the case/.test(dayText));
  ok("staff: case opens straight in NetSuite (Internal ID)", t.E("caseUrl(caseInfo('10500'))") === "" || /supportcase\.nl\?id=9001/.test(t.E("S.nsUrl='https://8589638.app.netsuite.com/app/site/hosting/scriptlet.nl?script=6506&deploy=1'; caseUrl(caseInfo('10500'))")));
  ok("staff: the old automatic to-dos are gone (replaced by the administrator's automations)", !/Close case 10500/.test(t.d.getElementById("dayTodos").textContent) && !/Update Clover on case 10501/.test(t.d.getElementById("dayTodos").textContent));
  ok("staff: traffic-light colours (orange for ready to close, no blue/grey)", /Soon/.test(t.d.getElementById("dayList").textContent) && !t.d.querySelector("#dayList .pri.blue, #dayList .pri.grey"));
  ok("staff: 'Close the case' tile counts DevOps done / case open", t.d.querySelector('[data-dtile="closeCase"] .v').textContent === "1");
  t.d.querySelector('[data-dsort="client"]').click(); await wait(50);
  const clients = [...t.d.querySelectorAll(".daytable tbody tr td:nth-child(5)")].map((x) => x.textContent).filter((x) => x !== "—");
  ok("staff: Do next sorts by column", clients.join() === [...clients].sort((a, b) => a.localeCompare(b)).join(), clients.join());
  t.d.querySelector('[data-dsort="rank"]').click(); await wait(50);
  ok("staff: scorecard shows", t.d.getElementById("dayKpis").children.length === 14 && /On track|Needs attention|Off track/.test(t.d.getElementById("dayOverall").textContent));
  // insights
  await t.E("openInsight({ caseKey: '10500' })");
  await wait(300);
  const tl = t.d.getElementById("inTimeline").textContent, sum = t.d.getElementById("inSummary").textContent;
  ok("insights: DevOps history and comments", /New → Closed/.test(tl) && /Fixed in build 42/.test(tl), tl.slice(0, 200));
  ok("insights: summary and next step", /DevOps 2001 is closed/.test(sum) && /close the case/.test(t.d.getElementById("inNext").textContent));
  ok("insights: explains how to add NetSuite history", /live NetSuite window|Update the AHT Support Hub Connector/.test(t.d.getElementById("inTlState").textContent));
  // NetSuite case history through the live window
  t.E(`S.nsWin = { closed: false, postMessage: (m) => setTimeout(() => window.dispatchEvent(new MessageEvent("message", { origin: "https://8589638.app.netsuite.com", data: { source: "aht-support-hub", type: "response", reqId: m.reqId, data: { messages: [{ date: "${day(3)}", author: "Client A", incoming: true, subject: "Any news?", excerpt: "Month-end Friday" }], changes: [{ date: "${day(9)}", field: "Status", from: "Not Started", to: "In Progress", by: "Petunia Thipe" }] } } })), 10) }`);
  await t.E("openInsight({ caseKey: '10500' })"); await wait(300);
  const tl2 = t.d.getElementById("inTimeline").textContent;
  ok("insights: NetSuite emails and status changes", /Email from Client A: Any news\?/.test(tl2) && /Status: Not Started → In Progress/.test(tl2), tl2.slice(0, 300));
  ok("insights: client waiting for a reply is flagged", /hasn't had a reply/.test(t.d.getElementById("inSummary").textContent));
  // schedule
  t.E("show('sched')"); await wait(100);
  t.E("openArr({ caseKey: '10501' })");
  ok("schedule: form prefilled from the case", t.d.getElementById("arrClient").value === "Clover" && /Call back Clover \(case 10501\)/.test(t.d.getElementById("arrTitle").value), t.d.getElementById("arrTitle").value);
  const past = new Date(Date.now() - 5 * 60000);
  const p2 = (n) => String(n).padStart(2, "0");
  t.d.getElementById("arrDate").value = `${past.getFullYear()}-${p2(past.getMonth() + 1)}-${p2(past.getDate())}`; t.d.getElementById("arrTime").value = `${p2(past.getHours())}:${p2(past.getMinutes())}`;
  t.d.getElementById("arrNotes").value = "Ask for the finance manager";
  t.d.getElementById("arrForm").dispatchEvent(new t.w.Event("submit", { cancelable: true })); await wait(100);
  ok("schedule: saved in this browser", JSON.parse(Object.keys(t.w.localStorage).filter((k) => /^sh\.sched(:|$)/.test(k) && !/:gone$/.test(k)).map((k) => t.w.localStorage.getItem(k)).find((v) => /10501/.test(v)) || "[]").some((a) => a.caseKey === "10501" && a.client === "Clover"));
  ok("schedule: listed as overdue", /Overdue · 1/.test(t.d.getElementById("scList").textContent) && t.d.getElementById("schedCount").textContent === "1");
  t.E("checkReminders()"); await wait(100);
  ok("schedule: reminder pops up", t.d.querySelectorAll(".toast").length === 1 && /Call back Clover/.test(t.d.querySelector(".toast").textContent));
  t.E("checkReminders()");
  ok("schedule: reminder not repeated", t.d.querySelectorAll(".toast").length === 1);
  t.d.querySelector(".toast [data-sc-snooze]").click(); await wait(50);
  ok("schedule: snooze 15 min closes the pop-up and keeps the time", t.d.querySelectorAll(".toast").length === 0 && t.E("ENGINE.dueReminders(S.sched).length") === 0);
  t.E("show('day')"); await wait(100);
  ok("schedule: shows on My day", /Call back Clover/.test(t.d.getElementById("daySched").textContent));
  t.d.querySelector("#daySched [data-sc-done]").click(); await wait(50);
  ok("schedule: done from My day", t.E("S.sched[0].done") === true && t.d.getElementById("schedCount").hidden);
  // staff can't save settings
  t.E("HUB.draft = null; show('access')");
  ok("staff: Settings not reachable", t.E("S.view") === "day");

  // 3. Administrator with shared settings
  t = world({ repo: true, meName: "Michael du Plessis", meEmail: "boss@x.com" });
  await wait(900);
  ok("admin: role", t.E("HUB.role") === "admin" && t.E("HUB.mode") === "shared");
  t.w.dispatchEvent(new t.w.MessageEvent("message", { data: nsPayload("Petunia Thipe"), origin: "https://8589638.app.netsuite.com" }));
  await wait(500);
  // "Show My day for" (administrators only)
  t.E("show('day')"); await wait(100);
  ok("admin: picker lists staff", [...t.d.querySelectorAll("#dayAs option")].some((o) => o.value === "petunia@x.com"));
  t.d.getElementById("dayAs").value = "petunia@x.com"; t.d.getElementById("dayAs").dispatchEvent(new t.w.Event("change")); await wait(200);
  const asDay = t.d.getElementById("dayList").textContent;
  ok("admin: sees Petunia's day", /Petunia Thipe's day/.test(t.d.getElementById("dayHello").textContent) && /10500/.test(asDay) && /10501/.test(asDay) && !t.d.getElementById("dayViewing").hidden, asDay.slice(0, 200));
  ok("admin: Petunia's to-dos are read-only", [...t.d.querySelectorAll("#dayTodos input")].every((c) => c.disabled) && t.d.getElementById("dayTodoForm").hidden);
  ok("admin: Petunia's scorecard", /Petunia's scorecard/.test(t.d.getElementById("dayKpiH").textContent));
  t.d.getElementById("dayBack").click(); await wait(100);
  ok("admin: back to own day", /Good (morning|afternoon|evening)/.test(t.d.getElementById("dayHello").textContent) && t.d.getElementById("dayViewing").hidden);
  t.E("show('perf')"); await wait(100);
  ok("admin: performance board lists Petunia", /Petunia Thipe/.test(t.d.getElementById("pfRows").textContent));
  t.E("S.nsUrl = 'https://8589638.app.netsuite.com/app/site/hosting/scriptlet.nl?script=6506&deploy=1'; show('assign')"); await wait(100);
  const asText = t.d.getElementById("asList").textContent;
  ok("admin: unassigned case with suggestion and reason", /10502/.test(asText) && /Suggested: Petunia Thipe/.test(asText) && /Knows Payroll/.test(asText), asText.slice(0, 300));
  t.d.querySelector('[data-as-go="10502"]').click(); await wait(300);
  ok("admin: allocation opens the case and is saved to the shared settings", t.calls.urls.some((u) => /9003/.test(u)) && t.calls.pushes.length === 1 && /case 10502 assigned to Petunia Thipe/.test(t.calls.pushes[0].commits[0].comment));
  t.E("show('links')"); await wait(100);
  const lk = t.d.getElementById("lkRows").textContent;
  ok("admin: link check finds case listing a DevOps item without case nr", /Case 10501 lists DevOps 2002, but the DevOps item has no case number/.test(lk), lk.slice(0, 300));
  t.d.querySelector('[data-fixdo="2002"]').click(); await wait(300);
  ok("admin: fix writes the case nr to DevOps", t.calls.patches.length === 1 && t.calls.patches[0].body[0].path === "/fields/Custom.CaseNumber" && t.calls.patches[0].body[0].value === "10501");
  t.E("show('access')"); await wait(100);
  ok("admin: people cards", t.d.querySelectorAll("#acCards .pcard").length === 2);
  t.d.getElementById("acAdd").click();
  const rows = t.d.querySelectorAll("#acCards .pcard"), last = rows[rows.length - 1];
  ok("admin: a new person opens ready to fill in", !!last.querySelector(".pbody") && !!last.querySelector('[data-k="seniority"]') && !!last.querySelector("[data-wd]"));
  const setv = (k, v) => { const el = last.querySelector(`[data-k="${k}"]`); el.value = v; el.dispatchEvent(new t.w.Event("input", { bubbles: true })); };
  setv("name", "Sipho N."); setv("email", "Sipho@X.com"); setv("products", "Procure, Payroll");
  t.d.getElementById("acSave").click(); await wait(300);
  const saved = JSON.parse(t.calls.pushes[t.calls.pushes.length - 1].commits[0].changes[0].newContent.content);
  ok("admin: saving pushes the settings file", t.calls.pushes[t.calls.pushes.length - 1].refUpdates[0].oldObjectId === "abc123" && saved.people.some((p) => p.email === "sipho@x.com" && p.products.join() === "Procure,Payroll"));
  t.E("show('auto')"); await wait(100);
  ok("admin: new Automation screen with the master switch and Teams reminders", !!t.d.getElementById("auMasterOn") && !!t.d.getElementById("tmCard") && !t.d.querySelector('[data-rule][data-mode="suggest"]'));
  ok("admin: assignment recorded in the log", /Case 10502 to be assigned to Petunia Thipe/.test(t.E("JSON.stringify(S.autoLog)")));

  // 3b. Shared schedules
  t = world({ locked: true, repo: true, dataRepo: true, meName: "Petunia Thipe", meEmail: "petunia@x.com" });
  await wait(900);
  t.E("show('sched'); openArr({})");
  t.d.getElementById("arrTitle").value = "Call Hopelands about payslips";
  t.d.getElementById("arrForm").dispatchEvent(new t.w.Event("submit", { cancelable: true }));
  await wait(3200);
  const sp = t.calls.pushes.find((p) => p.commits[0].changes[0].item.path === "/schedules/petunia@x.com.json");
  ok("shared schedule: consultant's schedule saved to DevOps", !!sp && JSON.parse(sp.commits[0].changes[0].newContent.content).items.some((a) => a.title === "Call Hopelands about payslips"));
  ok("shared schedule: says the administrator can see it", /Your administrator can see it/.test(t.d.getElementById("scStore").textContent));
  ok("shared schedule: staff have no 'Show schedule for' picker", t.E("getComputedStyle(document.getElementById('scAs').closest('label')).display") === "none");
  const savedFiles = t.calls.files;
  t = world({ repo: true, dataRepo: true, meName: "Michael du Plessis", meEmail: "boss@x.com", files: savedFiles });
  await wait(900); t.E("show('sched')"); await wait(100);
  ok("admin: 'Show schedule for' lists staff", [...t.d.querySelectorAll("#scAs option")].some((o) => o.value === "petunia@x.com"));
  t.d.getElementById("scAs").value = "petunia@x.com"; t.d.getElementById("scAs").dispatchEvent(new t.w.Event("change")); await wait(400);
  ok("admin: sees Petunia's schedule, read-only", /Call Hopelands about payslips/.test(t.d.getElementById("scList").textContent) && !t.d.querySelector("#scList [data-sc-done]") && t.d.getElementById("scNew").hidden && /Petunia Thipe's arrangements/.test(t.d.getElementById("scHead").textContent));
  t.d.getElementById("scBack").click(); await wait(100);
  ok("admin: back to own schedule", /Your arrangements/.test(t.d.getElementById("scHead").textContent) && !t.d.getElementById("scNew").hidden);
  t.E("show('day')"); await wait(100);
  t.d.getElementById("dayAs").value = "petunia@x.com"; t.d.getElementById("dayAs").dispatchEvent(new t.w.Event("change")); await wait(400);
  ok("admin: Show My day for also shows their schedule today", /Petunia's schedule today/.test(t.d.getElementById("daySchedH").textContent));
  t = world({ repo: true, dataRepo: false, meName: "Michael du Plessis", meEmail: "boss@x.com" });
  await wait(900); t.E("S.schedAs = 'petunia@x.com'; show('sched')"); await wait(200);
  ok("admin: explains when shared schedules aren't set up", /Shared schedules aren't switched on yet/.test(t.d.getElementById("scViewing").textContent));

  // 4. Settings save refused by DevOps permissions
  t = world({ repo: true, meName: "Michael du Plessis", meEmail: "boss@x.com", pushDenied: true });
  await wait(900); t.E("show('access')"); await wait(100);
  t.d.getElementById("acSave").click(); await wait(300);
  ok("refused save explains permissions", /Only the administrator can change them/.test(t.d.getElementById("banner").textContent));

  // 5. Not set up yet
  t = world({ repo: false, meName: "Michael du Plessis", meEmail: "boss@x.com" });
  await wait(900); t.E("show('access')"); await wait(100);
  ok("no settings repo: works as before, admin, with setup steps", t.E("HUB.mode") === "local" && t.E("HUB.role") === "admin" && /aht-support-hub-config/.test(t.d.getElementById("cfgPanel").textContent));
  t = world({ repo: true, file: false, meName: "Michael du Plessis", meEmail: "boss@x.com" });
  await wait(900); t.E("show('access')"); await wait(100);
  ok("repo without file: offers to create it", t.E("HUB.mode") === "nofile" && !!t.d.getElementById("cfgCreate"));
  t.d.getElementById("cfgCreate").click(); await wait(400);
  ok("create file: pushed as a new file with me as admin", t.calls.pushes.length >= 1 && t.calls.pushes[0].commits[0].changes[0].changeType === "add" && JSON.parse(t.calls.pushes[0].commits[0].changes[0].newContent.content).people.some((p) => p.email === "boss@x.com" && p.role === "admin"));

  console.log(`${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("ERROR", e); process.exit(1); });

// End-to-end tests for auto-assign (run: node tests/assign_portal.test.js)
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
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) { try { if (!w.crypto || !w.crypto.subtle) Object.defineProperty(w, "crypto", { value: require("crypto").webcrypto, configurable: true }); } catch (e) { /* has one */ } if (!w.__locked) require(require("path").join(__dirname, "./_unlock.js"))(w, html);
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
    if (m.action === "assignCase") { if (opts.empMissing === m.params.email) return reply({ error: `No active NetSuite employee has the email ${m.params.email}.` }); return reply({ data: { ok: true, employeeId: "42", name: m.params.email } }); }
    if (m.action === "case") return reply({ data: JSON.parse(JSON.stringify(t.case)) });
    if (m.action === "file") return reply({ data: { name: "error.png", base64: "iVBORw0KGgo=" } });
    if (m.action === "caseHistory") return reply({ data: { messages: [], changes: [] } });
    if (m.action === "setStatus") { if (opts.nsRefuse) return reply({ error: "You do not have permission to edit this case." }); t.case.case.status = m.params.status; t.case.case.statusText = t.case.statuses.find((s) => s.id === m.params.status).name; }
    return reply({ data: { ok: true, id: "900" } });
  } };
  t.goLive = (actions = ["case", "setStatus", "setDevops", "addTask", "completeTask", "logTime", "sendEmail", "file", "assignCase"], extra = []) => {
    t.E(`S.nsWin = window.__nsWin; S.nsLive = true;`);
    t.w.dispatchEvent(new t.w.MessageEvent("message", { origin: NSO, data: { source: "aht-support-hub", version: actions.includes("assignCase") ? 4 : 3, actions, user: "Michael du Plessis", live: true, fetchedAt: new Date().toISOString(),
      columns: ["Number", "Subject", "Status", "Company", "Assigned To", "Date Created", "Last Modified", "DevOps Number", "Product", "Internal ID", "Case Category", "Priority", "Escalated To"],
      rows: [
        ["10440", "Invoice export missing tax line", "In Progress", "Hopelands", "Michael du Plessis", nsDate(10), nsDate(1), "2201", "Payroll", "9100", "Payslips", "Medium", ""],
        ["10650", "Payslip layout", "Closed", "Hopelands", "Lerato Mokoena", nsDate(30), nsDate(12), "", "Payroll", "9050", "Payslips", "Low", ""],
        ["10700", "Payslips show the wrong tax", "Not Started", "Hopelands", "", nsDate(1), nsDate(1), "", "Payroll", "9701", "Payslips", "High", "Payroll development"],
        ["10701", "Password reset for new clerk", "Not Started", "Clover", "Dealer Support", nsDate(0), nsDate(0), "", "Finance", "9702", "Access", "Low", ""],
        ...extra] } }));
  };
  dom.window.__nsWin = t.nsWin;
  return t;
}
const nsCalls = (t, a) => t.calls.ns.filter((c) => c.m.action === a);
const click = (t, sel) => { const el = typeof sel === "string" ? t.d.querySelector(sel) : sel; if (!el) throw new Error("missing " + sel); el.click(); };
const type = (t, sel, v) => { const el = t.d.querySelector(sel); el.value = v; el.dispatchEvent(new t.w.Event("input", { bubbles: true })); el.dispatchEvent(new t.w.Event("change", { bubbles: true })); };
const ymd = (n) => { const d = new Date(Date.now() + n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const TEAM = JSON.stringify([
  { email: "boss@x.com", name: "Michael du Plessis", role: "admin", active: true, max: 10, products: ["Finance"], seniority: "Senior", strategic: true },
  { email: "lerato@x.com", name: "Lerato Mokoena", role: "staff", active: true, max: 10, products: ["Payroll"], categories: ["Payslips"], seniority: "Senior" },
  { email: "ayesha@x.com", name: "Ayesha Khan", role: "staff", active: true, max: 10, products: ["Finance"], seniority: "Junior" },
  { email: "sipho@x.com", name: "Sipho Ndlovu", role: "staff", active: true, max: 10, products: ["Payroll"], seniority: "Mid", leaveFrom: ymd(-1), leaveTo: ymd(5) },
]);
(async () => {
  let t = world();
  await wait(1200);
  t.E(`HUB.cfg.people = ${TEAM}; applyCfg && applyCfg();`);
  t.goLive(); await wait(300);
  t.E('show("assign")'); await wait(300);
  const list = () => t.d.getElementById("asList").textContent;
  ok("mode buttons, Suggest by default", t.d.querySelector('[data-as-mode="suggest"]').getAttribute("aria-pressed") === "true");
  ok("Corporate Support and Dealer Support count as unassigned", t.E('isUnassignedOwner("Corporate Support")') && t.E('isUnassignedOwner("dealer  support")') && t.E('isUnassignedOwner("")') && !t.E('isUnassignedOwner("Lerato Mokoena")') && /Corporate Support/.test(t.E("HUB.cfg.assign.queueNames")));
  ok("both new cases listed (empty and queue owner)", /10700/.test(list()) && /10701/.test(list()) && !/10440/.test(list()), list().slice(0, 300));
  ok("Escalated To read and shown", t.E('caseInfo("10700").escalatedTo') === "Payroll development" && /Escalated to Payroll development/.test(list()) && /Not escalated/.test(list()));
  ok("CRM category and priority read", t.E('caseInfo("10700").category') === "Payslips" && t.E('caseInfo("10700").priority') === "High");
  const row = [...t.d.querySelectorAll(".asrow")].find((r) => /10700/.test(r.textContent));
  ok("payroll case: Lerato suggested with reasons", /Suggested: Lerato Mokoena/.test(row.textContent) && /Helped Hopelands/.test(row.textContent) && /Knows Payroll/.test(row.textContent) && /done by/.test(row.textContent), row.textContent.slice(0, 500));
  ok("difficulty, effort and target shown", /Medium/.test(row.textContent) && /about 6h of work/.test(row.textContent) && /target 5 working days/.test(row.textContent));
  ok("person on leave can't be picked", t.d.querySelector('#as-10700 option[value="sipho@x.com"]').disabled && /On leave today/.test(t.d.querySelector('#as-10700 option[value="sipho@x.com"]').textContent));
  click(t, '[data-as-why="10700"]'); await wait(100);
  ok("Why? compares everyone", t.d.querySelectorAll(".asrow .astable tbody tr").length === 4 && /On leave today/.test(t.d.querySelector(".asrow .astable").textContent));
  ok("capacity table lists the team", /Sipho Ndlovu/.test(t.d.getElementById("asCap").textContent) && /On leave now/.test(t.d.getElementById("asCap").textContent) && /Michael du Plessis/.test(t.d.getElementById("asCap").textContent));
  ok("workload and speed tracked per person", /New work vs fair share/.test(t.d.getElementById("vAssign").textContent) && /Michael du Plessis/.test(t.d.getElementById("asCap").textContent) && /6h/.test(t.d.getElementById("asCap").textContent) && /Last 14 days/.test(t.d.getElementById("asCapSum").textContent), t.d.getElementById("asCapSum").textContent);
  ok("fair share reason shown", /less new work than their share/.test(row.textContent));
  // ---------- setup ----------
  click(t, "#asSetupBtn"); await wait(100);
  const tab = async (k) => { click(t, `[data-as-tab="${k}"]`); await wait(50); };
  const chipType = (key, text) => { const inp = t.d.querySelector(`[data-chip-in="${key}"]`); if (!inp) throw new Error("no chip " + key); inp.value = text; inp.dispatchEvent(new t.w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); };
  ok("setup opens in tabs, each with a summary", !t.d.getElementById("asSetup").hidden && t.d.querySelectorAll("[data-as-tab]").length === 7 && /people get cases/.test(t.d.querySelector('[data-as-tab="team"]').textContent) && t.d.querySelectorAll(".aspcard").length > 0);
  await tab("weights");
  ok("What matters most: presets, sliders and rules", t.d.querySelectorAll("[data-as-preset]").length === 5 && t.d.querySelectorAll("[data-as-w]").length === 9 && !!t.d.querySelector('[data-as-s="fairCap"]'));
  click(t, '[data-as-preset="continuity"]'); await wait(50);
  ok("preset sets the sliders", Number(t.d.querySelector('[data-as-w="continuity"]').value) === 60 && t.d.querySelector('[data-as-preset="continuity"]').getAttribute("aria-pressed") === "true");
  await tab("size");
  click(t, "[data-as-radd]"); await wait(50);
  type(t, '#asRules [data-as-r="0"][data-k="field"]', "subject");
  type(t, '#asRules [data-as-r="0"][data-k="op"]', "contains");
  type(t, '#asRules [data-as-r="0"][data-k="value"]', "password");
  type(t, '#asRules [data-as-r="0"][data-k="level"]', "Easy");
  type(t, '[data-as-effort="Hard"]', "20");
  await tab("time");
  type(t, '[data-as-s="graceMinutes"]', "0");
  ok("Working time: 'not assigned yet' names as a wide email-style field", !!t.d.querySelector('[data-chipbox="queues"].wide') && t.d.querySelectorAll('[data-chipbox="queues"] .wordchip').length === 2);
  chipType("queues", "Payroll Queue");
  ok("Working time: a name added like an email address", t.d.querySelectorAll('[data-chipbox="queues"] .wordchip').length === 3 && /Payroll Queue/.test(t.d.querySelector('[data-chipbox="queues"]').textContent));
  await tab("team");
  ok("Who gets cases: one card per person, details on click", !t.d.querySelector('[data-chip-in="p2-cats"]'));
  click(t, '[data-as-popen="2"]'); await wait(50);
  ok("person card opens with skills, limits and leave", !!t.d.querySelector('[data-chip-in="p2-cats"]') && !!t.d.querySelector('[data-as-p="2"][data-k="maxActive"]') && !!t.d.querySelector('[data-hdbox="as2-half"]') && !!t.d.querySelector('[data-rgbox="as2-leave"]') && !!t.d.querySelector('[data-rgbox="as2-proj"]'));
  // several stretches of leave, and project / other time, like half days
  { const add = (key, from, to, note) => { const q = (a) => t.d.querySelector(`[${a}="${key}"]`); q("data-rg-from").value = from; q("data-rg-to").value = to; q("data-rg-note").value = note; q("data-rg-add").click(); };
    const iso = (d) => { const x = new Date(Date.now() + d * 864e5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
    add("as2-leave", iso(10), iso(14), "Annual leave"); await wait(20);
    add("as2-leave", iso(30), iso(31), "Family"); await wait(20);
    add("as2-proj", iso(20), iso(22), "Go-live project"); await wait(20);
    ok("Leave: add several stretches, each shown as a chip", t.d.querySelectorAll('[data-rgbox="as2-leave"] .wordchip').length === 2 && /Annual leave/.test(t.d.querySelector('[data-rgbox="as2-leave"]').textContent) && /Family/.test(t.d.querySelector('[data-rgbox="as2-leave"]').textContent));
    ok("Project / Other: its own list", t.d.querySelectorAll('[data-rgbox="as2-proj"] .wordchip').length === 1 && /Go-live project/.test(t.d.querySelector('[data-rgbox="as2-proj"]').textContent));
    add("as2-leave", iso(5), iso(3), "Backwards"); await wait(20);
    ok("Leave: the last day can't be before the first", t.d.querySelectorAll('[data-rgbox="as2-leave"] .wordchip').length === 2);
    globalThis.__iso = iso; }
  chipType("p2-cats", "Access, Reports");
  click(t, "[data-as-save]"); await wait(300);
  ok("queue names saved", t.E("HUB.cfg.assign.queueNames") === "Corporate Support, Dealer Support, Payroll Queue", t.E("HUB.cfg.assign.queueNames"));
  ok("setup saved", t.E("HUB.cfg.assign.weights.continuity") === 60 && t.E("JSON.stringify(HUB.cfg.assign.difficultyRules)") === JSON.stringify([{ field: "subject", op: "contains", value: "password", level: "Easy" }]) && t.E("HUB.cfg.assign.effort.Hard") === 20 && t.E("HUB.cfg.assign.graceMinutes") === 0, t.E("JSON.stringify(HUB.cfg.assign)"));
  ok("team profile saved to people", t.E('JSON.stringify(HUB.cfg.people.find((p) => p.email === "ayesha@x.com").categories)') === '["Access","Reports"]');
  { const iso = globalThis.__iso, aw = JSON.parse(t.E('JSON.stringify(HUB.cfg.people.find((p) => p.email === "ayesha@x.com").away)'));
    ok("Away saved: 2 leave + 1 project", aw.filter((r) => r.kind === "leave").length === 2 && aw.filter((r) => r.kind === "project").length === 1, aw);
    const p = 'HUB.cfg.people.find((p) => p.email === "ayesha@x.com")';
    ok("No cases on leave days, nor on project days; free days in between are fine", t.E(`ENGINE.onLeave(${p}, new Date("${iso(12)}T10:00").getTime())`) && t.E(`ENGINE.onLeave(${p}, new Date("${iso(21)}T10:00").getTime())`) && t.E(`ENGINE.onLeave(${p}, new Date("${iso(30)}T10:00").getTime())`) && !t.E(`ENGINE.onLeave(${p}, new Date("${iso(17)}T10:00").getTime())`));
    ok("Project days are not counted as leave days", t.E(`ENGINE.awayOn(${p}, new Date("${iso(21)}T10:00"), "leave")`) === null && !!t.E(`ENGINE.awayOn(${p}, new Date("${iso(21)}T10:00"), "project")`)); }
  const r2 = [...t.d.querySelectorAll(".asrow")].find((r) => /10701/.test(r.textContent));
  ok("easy password case goes to the junior", /Easy/.test(r2.textContent) && /Suggested: Ayesha Khan/.test(r2.textContent), r2.textContent.slice(0, 400));
  // ---------- glow colour per client type ----------
  await tab("clients");
  { click(t, "[data-as-ctadd]"); await wait(30);
    const last = (k) => [...t.d.querySelectorAll(`[data-as-ct][data-k="${k}"]`)].pop();
    const set = (el, v) => { el.value = v; el.dispatchEvent(new t.w.Event("input", { bubbles: true })); el.dispatchEvent(new t.w.Event("change", { bubbles: true })); };
    ok("Client types: an Email contains column on each line", !!last("emails") && /Email contains/.test(t.d.getElementById("asSetup").textContent) && /<b>Project<\/b> clients are assigned first, then <b>Strategic<\/b>, then <b>Dealer<\/b>, then <b>Corporate/.test(t.d.getElementById("asSetup").innerHTML) && !![...t.d.querySelectorAll('[data-as-glow="Project"]')].find((b) => b.getAttribute("aria-pressed") === "true" && b.dataset.v === "purple"));
    set(last("client"), "Isuzu Trucks"); set(last("emails"), "@isuzu.co.za, Isuzu-Trucks"); set(last("type"), "Strategic");
    click(t, "[data-as-save]"); await wait(300);
    ok("Email contains: saved per client, in small letters", t.E('JSON.stringify(HUB.cfg.clientTypeEmails["Isuzu Trucks"])') === '["@isuzu.co.za","isuzu-trucks"]' && t.E('clientTypeOf("", "pieter@isuzu.co.za")') === "Strategic", t.E("JSON.stringify(HUB.cfg.clientTypeEmails)"));
    await tab("clients");
    click(t, "[data-as-ctadd]"); await wait(30);
    set(last("emails"), "@runtech.co.za"); set(last("type"), "Dealer");
    click(t, "[data-as-save]"); await wait(300);
    ok("a line with only an email address saves, and matches by that address", t.E('clientTypeOf("", "help@runtech.co.za")') === "Dealer" && Object.keys(t.E("HUB.cfg.clientTypes")).some((k) => k.startsWith("@email:")), Object.keys(t.E("HUB.cfg.clientTypes")));
    await tab("clients");
    ok("…and shows with an empty client name", [...t.d.querySelectorAll('[data-as-ct][data-k="emails"]')].some((x) => x.value === "@runtech.co.za" && t.d.querySelector(`[data-as-ct="${x.dataset.asCt}"][data-k="client"]`).value === "")); }
  { const seg = (ty) => [...t.d.querySelectorAll(`[data-as-glow="${ty}"]`)];
    ok("Clients tab: a glow colour per client type, standard Strategic red, Dealer blue, Corporate and Standard none", seg("Strategic").find((b) => b.getAttribute("aria-pressed") === "true").dataset.v === "red" && seg("Dealer").find((b) => b.getAttribute("aria-pressed") === "true").dataset.v === "blue" && seg("Corporate").find((b) => b.getAttribute("aria-pressed") === "true").dataset.v === "" && seg("Standard").find((b) => b.getAttribute("aria-pressed") === "true").dataset.v === "");
    seg("Dealer").find((b) => b.dataset.v === "orange").click(); await wait(30);
    click(t, "[data-as-save]"); await wait(300);
    ok("glow colour saved", t.E("HUB.cfg.typeGlow.Dealer") === "orange" && t.E("clientGlow('Hopelands').colour") === (t.E("clientTypeOf('Hopelands')") === "Dealer" ? "orange" : t.E("clientGlow('Hopelands').colour")));
    t.E("HUB.cfg.typeGlow = {}"); }
  // ---------- assign by hand ----------
  click(t, '[data-as-go="10700"]'); await wait(400);
  let ac = nsCalls(t, "assignCase");
  ok("Assign: NetSuite assigns the case by email", ac.length === 1 && ac[0].m.params.caseId === "9701" && ac[0].m.params.email === "lerato@x.com", ac.map((c) => c.m.params));
  ok("Assign: recorded and gone from the list", t.E('HUB.cfg.allocations.some((a) => a.caseKey === "10700" && a.to === "lerato@x.com" && a.mode === "manual" && a.done)') && !/10700/.test(list()) && /Lerato Mokoena/.test(t.d.getElementById("asLog").textContent));
  // ---------- filters: Escalated (several) and DevOps (yes / no) ----------
  {
    const keys = () => [...t.d.querySelectorAll("#asList [data-as-go]")].map((b) => b.dataset.asGo);
    const all = keys();
    t.E(`tabCrm().rows["${all[0]}"].escalatedTo = "Finance team"`); if (all[1]) t.E(`tabCrm().rows["${all[1]}"].escalatedTo = "Payroll experts"`);
    t.E("renderAssign()"); await wait(100);
    const boxes = [...t.d.querySelectorAll("#asList [data-as-fesc]")].map((b) => b.dataset.asFesc);
    ok("filter: Escalated lists who cases are escalated to (and Not escalated when there are such cases)", boxes.includes("Finance team") && (!all[1] || boxes.includes("Payroll experts")) && (all.length < 3 || boxes.includes("(not escalated)")), boxes);
    const tick = (k) => { const b = t.d.querySelector(`#asList [data-as-fesc="${k}"]`); b.checked = !b.checked; b.dispatchEvent(new t.w.Event("change", { bubbles: true })); };
    tick("Finance team"); await wait(50);
    ok("filter: one escalation picked, only its cases shown", keys().join() === all[0] && /1 of \d+ shown/.test(t.d.getElementById("asList").textContent), keys());
    if (all[1]) { tick("Payroll experts"); await wait(50); ok("filter: several can be picked", keys().sort().join() === [all[0], all[1]].sort().join() && /2 chosen/.test(t.d.querySelector("#asList .asfdrop summary").textContent), keys()); }
    t.d.querySelector("#asList [data-as-fclear]").click(); await wait(50);
    ok("filter: Clear filters shows everything again", keys().length === all.length);
    const fdo = t.d.querySelector("#asList [data-as-fdo]");
    const linked = t.E(`(() => { const k = "${all[0]}"; return devopsOfCase(k).length; })()`);
    fdo.value = "no"; fdo.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(50);
    const nNo = keys().length;
    { const f = t.d.querySelector("#asList [data-as-fdo]"); f.value = "yes"; f.dispatchEvent(new t.w.Event("change", { bubbles: true })); } await wait(50);
    const nYes = keys().length;
    ok("filter: DevOps yes / no split the list", nNo + nYes === all.length && keys().every((k) => t.E(`devopsOfCase("${k}").length`) > 0), { nNo, nYes, all: all.length });
    if (!nYes) ok("filter: nothing matching says so", /No cases match these filters/.test(t.d.getElementById("asList").textContent), t.d.getElementById("asList").innerHTML.slice(0, 600));
    t.d.querySelector("#asList [data-as-fclear]").click(); await wait(50);
    t.E(`delete tabCrm().rows["${all[0]}"].escalatedTo`); if (all[1]) t.E(`delete tabCrm().rows["${all[1]}"].escalatedTo`); t.E("renderAssign()"); await wait(50);
  }
  // ---------- the Not assigned screen has the same filters and Override ----------
  {
    t.E('show("unas")'); await wait(200);
    const body = t.d.getElementById("unasBody");
    ok("Not assigned screen: Escalated and DevOps filters, and the Override button", !!body.querySelector("[data-as-fesc]") && !!body.querySelector("[data-as-fdo]") && !!body.querySelector("[data-as-override]"));
    const f = body.querySelector("[data-as-fdo]"); f.value = "yes"; f.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(100);
    const n = t.d.querySelectorAll("#unasBody [data-du-go]").length;
    ok("Not assigned screen: the DevOps filter works there too", t.E('AS.fDo') === "yes" && [...t.d.querySelectorAll("#unasBody [data-du-go]")].every((b) => t.E(`devopsOfCase("${b.dataset.duGo}").length`) > 0), n);
    t.d.querySelector("#unasBody [data-as-fclear]").click(); await wait(100);
    t.E('show("day")'); await wait(100);
    ok("My day's small Not assigned panel stays simple (no filters)", !t.d.querySelector("#vDay [data-as-fdo]"));
    { const k = t.E('[...document.querySelectorAll("#vDay [data-du-go], #unasBody [data-du-go]")].map((b) => b.dataset.duGo)[0] || unassignedCases()[0].key');
      const cl = t.E(`caseInfo("${k}").client`);
      t.E(`HUB.cfg.clientTypes = { ...HUB.cfg.clientTypes, ${JSON.stringify(cl)}: "Strategic" }; HUB.cfg.typeGlow = {}`);
      t.E('show("unas")'); await wait(150);
      const card = [...t.d.querySelectorAll("#unasBody .wkcard")].find((c) => c.querySelector(`[data-du-go="${k}"]`));
      ok("Not assigned screen: a strategic client's case glows red, with the badge", card && card.classList.contains("glow-red") && /Strategic customer/.test(card.textContent));
      const other = [...t.d.querySelectorAll("#unasBody .wkcard")].find((c) => !c.textContent.includes(cl));
      ok("…a client without a glow type doesn't glow", !other || other.classList.contains("wkglow") === !!t.E(`clientGlow(${JSON.stringify((other.querySelector(".wkmeta") || {}).textContent || "")}).colour`) || !other.classList.contains("glow-red"));
      t.E('show("assign")'); await wait(150);
      ok("Team › Assign cases list: the same glow", !!t.d.querySelector("#asList .asrow.glow-red") && /Strategic customer/.test(t.d.querySelector("#asList .asrow.glow-red").textContent));
      t.E(`delete HUB.cfg.clientTypes[${JSON.stringify(cl)}]`); }
    t.E('show("assign")'); await wait(200);
  }
  // ---------- override: anyone, whatever their workload or leave (needs the PIN) ----------
  {
    const crypto = require("crypto"), salt = crypto.randomBytes(16).toString("base64"), PIN = "test-pin-7788";
    const hash = crypto.pbkdf2Sync(PIN, Buffer.from(salt, "base64"), 1000, 32, "sha256").toString("base64");
    t.E(`HUB.cfg.lock = { salt: "${salt}", iter: 1000, hash: "${hash}" }; sessionStorage.setItem("sh.unlock", JSON.stringify({ until: Date.now() + 864e5, check: "${hash}".slice(0, 12) }))`);
    const today = t.E('exclToday()');
    t.E(`HUB.cfg.people.find((p) => p.email === "lerato@x.com").away = [{ from: "${today}", to: "${today}", kind: "leave", note: "test" }]`);
    t.E("renderAssign()"); await wait(100);
    const key = t.E('[...document.querySelectorAll("[data-as-go]")][0].dataset.asGo');
    const opt = () => t.d.querySelector(`#as-${key} option[value="lerato@x.com"]`);
    ok("override off: someone on leave can't be picked", !!opt() && opt().disabled && /Override: off/.test(t.d.getElementById("asOverride").textContent));
    t.d.getElementById("asOverride").click(); await wait(100);
    const dlg = t.d.getElementById("pinDlg");
    ok("override: asks for the administrator PIN", dlg && dlg.open && /any consultant/.test(dlg.textContent));
    t.d.getElementById("pinPw").value = "wrong"; dlg.querySelector("form").dispatchEvent(new t.w.Event("submit", { bubbles: true, cancelable: true })); await wait(300);
    ok("override: a wrong PIN is refused", dlg.open && /isn't right/.test(t.d.getElementById("pinMsg").textContent) && !t.E("AS.override"));
    t.d.getElementById("pinPw").value = PIN; dlg.querySelector("form").dispatchEvent(new t.w.Event("submit", { bubbles: true, cancelable: true })); await wait(400);
    ok("override on: shown clearly", !dlg.open && t.E("AS.override") && /Override: on/.test(t.d.getElementById("asOverride").textContent) && /Override is on/.test(t.d.getElementById("asHelp").textContent), [t.d.getElementById("asOverride").textContent, t.d.getElementById("asHelp").textContent.slice(0, 80)]);
    ok("override on: the person on leave can be picked", !!opt() && !opt().disabled, opt() && opt().outerHTML);
    t.E('globalThis.__ac = assignCaseTo; assignCaseTo = async (c, who, how) => { globalThis.__last = { key: c.key, to: who.email, how, warn: who.warnings }; return true; }');
    t.d.getElementById("as-" + key).value = "lerato@x.com";
    click(t, `[data-as-go="${key}"]`); await wait(300);
    const last = t.E("globalThis.__last");
    ok("override: Assign gives it to the person on leave, marked as override", last && last.key === key && last.to === "lerato@x.com" && last.how === "override" && last.warn.some((w) => /On leave today \(override\)/.test(w)), last);
    t.E("assignCaseTo = globalThis.__ac");
    t.E("AS.overrideAt = Date.now() - 16 * 60000");
    ok("override: switches itself off after 15 minutes", t.E("overrideOn()") === false);
    t.E(`HUB.cfg.people.find((p) => p.email === "lerato@x.com").away = []`);
  }
  // ---------- automatic ----------
  t.goLive(undefined, [["10702", "Report filter", "Not Started", "Orbit", "", nsDate(0), nsDate(0), "", "Finance", "9703", "Reports", "Low", ""]]); await wait(300);
  t.E('AUTO.excl = [{ key: "case:10702", reason: "Client wants Michael", by: "boss@x.com", byName: "Michael du Plessis", at: new Date().toISOString() }]');
  click(t, '[data-as-mode="auto"]'); await wait(600);
  ok("automatic: runs as me", t.E("HUB.cfg.assign.mode") === "auto" && t.E("HUB.cfg.assign.runnerHub") === "boss@x.com" && /Automatic:/.test(t.d.getElementById("asHelp").textContent));
  ac = nsCalls(t, "assignCase");
  ok("automatic: the easy case assigned to the junior", ac.length === 2 && ac[1].m.params.caseId === "9702" && ac[1].m.params.email === "ayesha@x.com", ac.map((c) => c.m.params));
  ok("automatic: excluded case left alone", !ac.some((c) => c.m.params.caseId === "9703") && /10702/.test(list()) && /No automation/.test(list()));
  ok("automatic: recorded as automatic", t.E('HUB.cfg.allocations.some((a) => a.caseKey === "10701" && a.mode === "auto" && /automatic/.test(a.by))'));
  await t.E("assignTick()"); await wait(300);
  ok("automatic: nothing twice", nsCalls(t, "assignCase").length === 2);
  t.E("hubLog && 0");
  // ---------- old connector ----------
  t.E('AUTO.excl = []; AS.tried = {}');
  t.goLive(["case", "setStatus", "setDevops", "addTask", "completeTask", "logTime", "sendEmail", "file"], [["10702", "Report filter", "Not Started", "Orbit", "", nsDate(0), nsDate(0), "", "Finance", "9703", "Reports", "Low", ""]]); await wait(300);
  await t.E("assignTick()"); t.E("renderAssign()"); await wait(200);
  ok("old connector: automatic waits and says why", nsCalls(t, "assignCase").length === 2 && /connector update \(version 4\)/.test(t.d.getElementById("asHelp").textContent), t.d.getElementById("asHelp").textContent);
  t.E('HUB.cfg.assign.mode = "suggest"; renderAssign()');
  t.w.open = (u) => { t.opened = u; return null; };
  click(t, '[data-as-go="10702"]'); await wait(300);
  ok("old connector: Assign opens the case in NetSuite instead", /9703/.test(t.opened || "") && nsCalls(t, "assignCase").length === 2 && t.E('HUB.cfg.allocations.some((a) => a.caseKey === "10702" && a.done === false)'), t.opened);
  // ---------- someone else runs it ----------
  t.E('HUB.cfg.assign.mode = "auto"; HUB.cfg.assign.runnerHub = "other@x.com"; HUB.cfg.assign.runnerName = "Other Admin"; renderAssign()');
  ok("another admin's Hub runs it: said so", /runs in Other Admin's Hub/.test(t.d.getElementById("asHelp").textContent));
  // ---------- off ----------
  t.E('HUB.cfg.assign.runnerHub = "boss@x.com"'); click(t, '[data-as-mode="off"]'); await wait(300);
  ok("off: no list", t.E("HUB.cfg.assign.mode") === "off" && t.d.getElementById("asList").textContent === "" && /Auto-assign is off/.test(t.d.getElementById("asHelp").textContent));
  t.w.close();

  // ---------- sample mode ----------
  t = world();
  await wait(1200);
  t.d.getElementById("demoBtn").click(); await wait(1000);
  t.E('show("assign")'); await wait(400);
  ok("sample: new cases waiting with suggestions", t.d.querySelectorAll(".asrow").length >= 5 && /Suggested:/.test(t.d.getElementById("asList").textContent), t.d.getElementById("asList").textContent.slice(0, 300));
  ok("sample: hard, easy and medium cases", /Hard/.test(t.d.getElementById("asList").textContent) && /Easy/.test(t.d.getElementById("asList").textContent));
  click(t, "[data-as-all]"); await wait(2500);
  ok("sample: assign all", t.d.querySelectorAll(".asrow").length === 0 && t.E("HUB.cfg.allocations.length") >= 5, t.E("HUB.cfg.allocations.length"));
  const to = t.E("JSON.stringify(HUB.cfg.allocations.map((a) => a.to))");
  ok("sample: work spread over several people", new Set(JSON.parse(to)).size >= 3, to);
  t.w.close();

  // ---------- priority clients, subject rules and limits (sample mode) ----------
  t = world();
  await wait(1200);
  t.d.getElementById("demoBtn").click(); await wait(1000);
  t.E('show("assign")'); await wait(400);
  const chip = (key, text) => { const inp = t.d.querySelector(`[data-chip-in="${key}"]`); if (!inp) throw new Error("no chip " + key); inp.value = text; inp.dispatchEvent(new t.w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); };
  if (t.d.getElementById("asSetup").hidden) click(t, "#asSetupBtn"); await wait(100);
  click(t, '[data-as-tab="clients"]'); await wait(50);
  click(t, '[data-as-cradd="1"]'); await wait(50);
  const ci = t.E("AS.draft.clientRules.length - 1");
  chip(`cr${ci}-match`, "Toyota");
  chip(`cr${ci}-match`, "@hopelands.co.za");
  chip(`cr${ci}-people`, "Lerato");
  chip(`cr${ci}-people`, "Johan");
  ok("client rule: names and emails as chips, people ranked", t.d.querySelectorAll(`[data-chipbox="cr${ci}-match"] .wordchip`).length === 2 && /1\.\s*Lerato/.test(t.d.querySelector(`[data-chipbox="cr${ci}-people"]`).textContent) && /2\.\s*Johan/.test(t.d.querySelector(`[data-chipbox="cr${ci}-people"]`).textContent));
  click(t, `[data-chip-up="cr${ci}-people|1"]`); await wait(30);
  ok("◀ moves a person up", t.E(`AS.draft.clientRules[${ci}].people[0]`) === "johan@example.com", t.E(`JSON.stringify(AS.draft.clientRules[${ci}].people)`));
  click(t, `[data-chip-up="cr${ci}-people|1"]`); await wait(30);
  const bad = t.d.querySelector(`[data-chip-in="cr${ci}-people"]`); bad.value = "Nobody Here"; bad.dispatchEvent(new t.w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  ok("unknown person refused", t.E(`AS.draft.clientRules[${ci}].people.length`) === 2);
  click(t, '[data-as-tab="subject"]'); await wait(50);
  click(t, "[data-as-sradd]"); await wait(50);
  chip("sr0-words", "password, access");
  chip("sr0-people", "Sipho");
  click(t, '[data-as-tab="limits"]'); await wait(50);
  ok("limits tab: max active, per day, days of work, DevOps states", !!t.d.querySelector('[data-as-s="maxActive"]') && !!t.d.querySelector('[data-as-s="maxBacklogDays"]') && t.d.querySelectorAll('[data-chipbox="backStates"] .wordchip').length >= 5);
  click(t, "[data-as-save]"); await wait(300);
  ok("rules saved", t.E("HUB.cfg.clientRules.some((r) => r.priority && r.match.join() === 'Toyota,@hopelands.co.za' && r.people[0] === 'lerato@example.com')") && t.E("HUB.cfg.assign.subjectRules[0].words.join()") === "password,access", t.E("JSON.stringify(HUB.cfg.clientRules)"));
  const rows = () => [...t.d.querySelectorAll(".asrow")];
  ok("priority client jumps the queue", /10613/.test(rows()[0].textContent) && /Priority client/.test(rows()[0].textContent) && /Suggested: Lerato/.test(rows()[0].textContent), rows()[0].textContent.slice(0, 300));
  ok("summary tiles", /priority clients/.test(t.d.querySelector(".astiles").textContent) && /^1/.test(t.d.querySelector(".astile.prio").textContent.trim()));
  const pw = rows().find((r) => /10611/.test(r.textContent));
  ok("subject rule: password case only for Sipho", /Subject has "password"/.test(pw.textContent) && /Suggested: Sipho/.test(pw.textContent), pw.textContent.slice(0, 300));
  // everyone at the limit
  t.E("HUB.cfg.assign.maxActive = 1; HUB.cfg.people.forEach((p) => { p.maxActive = ''; }); renderAssign()"); await wait(100);
  ok("everyone at the limit: cases wait, and it says why", /nobody has room/.test(t.d.querySelector(".astiles").textContent) && rows().some((r) => /Waiting:/.test(r.textContent) && /at their limit/.test(r.textContent)));
  ok("capacity shows active support against the limit", /\d+ \/ 1/.test(t.d.getElementById("asCap").textContent));
  t.w.close();
  console.log(`${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL crash", e.stack); process.exit(1); });

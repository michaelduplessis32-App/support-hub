// End-to-end tests for automatic Teams reminders, with DevOps, NetSuite and Microsoft Graph simulated.
// Run: node tests/teams_portal.test.js
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : typeof info === "string" ? info : JSON.stringify(info)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
const ymd = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const nsDate = (n) => { const d = new Date(Date.now() - n * 86400000); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };

const PEOPLE = [
  { email: "boss@x.com", name: "Michael du Plessis", role: "admin", active: true, max: 10 },
  { email: "petunia@x.com", name: "Petunia Thipe", role: "staff", active: true, max: 10 },
  { email: "lerato@x.com", name: "Lerato Mokoena", role: "staff", active: true, max: 10, leaveFrom: ymd(2), leaveTo: ymd(-5) },
  { email: "sipho@x.com", name: "Sipho Ndlovu", role: "staff", active: true, max: 10 },
  { email: "ghost@x.com", name: "Ghost User", role: "staff", active: true, max: 10 },
];
const RULE = (over = {}, mode = "auto") => ({ id: "teamsRemind", mode, params: { clientId: "11111111-2222-3333-4444-555555555555", tenantId: "66666666-7777-8888-9999-000000000000",
  senderHub: "boss@x.com", senderEmail: "michael@x.onmicrosoft.com", senderName: "Michael du Plessis", days: [0, 1, 2, 3, 4, 5, 6], time: "00:00", exclude: ["sipho@x.com"], ...over } });
const A = (n, e) => ({ displayName: n, uniqueName: e });

function world(opts = {}) {
  const calls = { graph: [], pushes: [], comments: [], token: [] };
  const P = A("Petunia Thipe", "petunia@x.com");
  const items = [
    { id: 3001, fields: { "System.Title": "Overdue payslip", "System.State": "Active", "System.TeamProject": "P", "System.AssignedTo": P, "System.ChangedDate": day(1), "Microsoft.VSTS.Scheduling.DueDate": day(3), "Custom.CaseNumber": "" } },
    { id: 3002, fields: { "System.Title": "Quiet one", "System.State": "Active", "System.TeamProject": "P", "System.AssignedTo": P, "System.ChangedDate": day(9), "Custom.CaseNumber": "" } },
    { id: 3003, fields: { "System.Title": "Fresh one", "System.State": "Active", "System.TeamProject": "P", "System.AssignedTo": P, "System.ChangedDate": day(0), "Custom.CaseNumber": "" } },
    { id: 3005, fields: { "System.Title": "Closed meanwhile", "System.State": "Active", "System.TeamProject": "P", "System.AssignedTo": P, "System.ChangedDate": day(8), "Custom.CaseNumber": "" } },
    { id: 3006, fields: { "System.Title": "Case is closed", "System.State": "Active", "System.TeamProject": "P", "System.AssignedTo": P, "System.ChangedDate": day(1), "Custom.CaseNumber": "10600" } },
    { id: 3010, fields: { "System.Title": "Lerato's overdue", "System.State": "Active", "System.TeamProject": "P", "System.AssignedTo": A("Lerato Mokoena", "lerato@x.com"), "System.ChangedDate": day(9), "Microsoft.VSTS.Scheduling.DueDate": day(4) } },
    { id: 3011, fields: { "System.Title": "Sipho's overdue", "System.State": "Active", "System.TeamProject": "P", "System.AssignedTo": A("Sipho Ndlovu", "sipho@x.com"), "System.ChangedDate": day(9), "Microsoft.VSTS.Scheduling.DueDate": day(4) } },
    { id: 3012, fields: { "System.Title": "Ghost's overdue", "System.State": "Active", "System.TeamProject": "P", "System.AssignedTo": A("Ghost User", "ghost@x.com"), "System.ChangedDate": day(9), "Microsoft.VSTS.Scheduling.DueDate": day(4) } },
  ];
  const cfg = { version: 1, people: PEOPLE, rules: [RULE(opts.rule, opts.mode)] };
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) { if (!w.__locked) require(require("path").join(__dirname, "./_unlock.js"))(w, html);
    w.localStorage.setItem("sh.org", JSON.stringify("contoso")); w.localStorage.setItem("sh.cfgLocal", JSON.stringify(cfg)); w.localStorage.setItem("sh.tmOpen", "true"); w.localStorage.setItem("sh.pat", JSON.stringify("abc"));
    if (opts.nsUrl !== false) w.localStorage.setItem("sh.nsUrl", JSON.stringify("https://8589638.app.netsuite.com/app/site/hosting/scriptlet.nl?script=1&deploy=1"));
    if (!w.crypto || !w.crypto.subtle) Object.defineProperty(w, "crypto", { value: require("crypto").webcrypto, configurable: true });
    w.TextEncoder = w.TextEncoder || TextEncoder;
    if (opts.tok !== false) w.localStorage.setItem("sh.msTok", JSON.stringify({ clientId: "11111111-2222-3333-4444-555555555555", tenant: "66666666-7777-8888-9999-000000000000", access: "AT", accessExp: Date.now() + (opts.accessExpired ? -1000 : 3600000), refresh: "RT", refreshExp: Date.now() + (opts.signinExpired ? -1000 : 20 * 3600000), account: { id: "me-id", name: "Michael du Plessis", email: "michael@x.onmicrosoft.com" } }));
    if (opts.last) w.localStorage.setItem("sh.tmLast", JSON.stringify(opts.last));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event("close")); };
    w.confirm = () => true; w.alert = () => {}; w.open = (u) => { (calls.opened = calls.opened || []).push(u); return { closed: false, close() {}, postMessage() {}, location: {} }; };
    w.fetch = async (url, o = {}) => {
      const j = (d, status = 200, hdr = {}) => ({ ok: status < 400, status, headers: { get: (k) => (k.toLowerCase() === "content-type" ? "application/json" : hdr[k] || null) }, json: async () => d });
      if (url.startsWith("https://login.microsoftonline.com/")) { calls.token.push(Object.fromEntries(new URLSearchParams(o.body))); return opts.refreshFails ? j({ error: "invalid_grant", error_description: "AADSTS700082: expired" }, 400) : j({ access_token: "AT2", refresh_token: "RT2", expires_in: 3600 }); }
      if (url.startsWith("https://graph.microsoft.com/")) {
        const path = url.replace("https://graph.microsoft.com/v1.0", ""), body = o.body ? JSON.parse(o.body) : null;
        calls.graph.push({ method: o.method || "GET", path, body, auth: o.headers.Authorization });
        if (path === "/chats" && o.method === "POST") {
          const who = body.members[1]["user@odata.bind"];
          if (/ghost/.test(who)) return j({ error: { code: "NotFound", message: "User not found" } }, 404);
          return j({ id: "chat-" + who.match(/'(.+)'/)[1], webUrl: "https://teams.microsoft.com/l/chat/" + encodeURIComponent(who) });
        }
        if (/\/chats\/.+\/messages$/.test(path) && o.method === "POST") { if (opts.throttleOnce && !calls.throttled) { calls.throttled = 1; return j({ error: { message: "slow down" } }, 429, { "Retry-After": "0" }); } return j({ id: "msg" + calls.graph.length, createdDateTime: new Date().toISOString() }); }
        if (/\/chats\/.+\/messages\?/.test(path)) return j({ value: [{ messageType: "message", createdDateTime: new Date(Date.now() + 60000).toISOString(), from: { user: { id: "petunia-id" } }, body: { content: "<p>On it, will update today</p>" } }, { messageType: "message", createdDateTime: new Date().toISOString(), from: { user: { id: "me-id" } }, body: { content: "mine" } }] });
        return j({});
      }
      if (url.includes("connectionData")) return j({ authenticatedUser: { providerDisplayName: "Michael du Plessis", properties: { Account: { $value: "boss@x.com" } } } });
      if (/_apis\/git\/repositories\?/.test(url)) return j({ value: [{ id: "r1", name: "aht-support-hub-config", project: { name: "Support" }, defaultBranch: "refs/heads/main" }] });
      if (url.includes("/items?path=")) return j({ content: JSON.stringify(cfg) });
      if (url.includes("/refs?")) return j({ value: [{ name: "refs/heads/main", objectId: "abc123" }] });
      if (url.includes("/pushes?")) { const b = JSON.parse(o.body); calls.pushes.push(b); cfg.rules = JSON.parse(b.commits[0].changes[0].newContent.content).rules; return j({ pushId: 1 }); }
      if (url.includes("/_apis/wit/fields")) return j({ value: [{ name: "Case Number", referenceName: "Custom.CaseNumber", type: "string" }] });
      if (url.includes("/comments?") && o.method === "POST") { calls.comments.push(url); return j({}); }
      if (url.includes("/updates?")) return j({ value: [] });
      if (url.includes("/wiql")) return j({ workItems: items.map((i) => ({ id: i.id })) });
      if (url.includes("workitemsbatch")) {
        const b = JSON.parse(o.body), verify = !b.fields.includes("System.Title");
        if (verify) calls.verify = (calls.verify || 0) + 1;
        return j({ value: items.filter((i) => b.ids.includes(i.id)).map((i) => (verify && i.id === 3005 ? { ...i, fields: { ...i.fields, "System.State": "Closed" } } : i)) });
      }
      return j({ value: [] });
    };
  } });
  return { dom, w: dom.window, d: dom.window.document, calls, E: (x) => dom.window.eval(x) };
}
const ns = (t) => t.w.dispatchEvent(new t.w.MessageEvent("message", { origin: "https://8589638.app.netsuite.com", data: { source: "aht-support-hub", version: 2, user: "Michael", columns: ["Number", "Subject", "Status", "Company", "Assigned To", "Date Created", "Last Modified", "DevOps Number", "Product", "Internal ID"],
  rows: [["10600", "Closed case", "Closed", "Hopelands", "Petunia Thipe", nsDate(20), nsDate(1), "3006", "Payroll", "9100"],
         ["10601", "Quiet case", "In Progress", "Clover", "Petunia Thipe", nsDate(30), nsDate(9), "", "Payroll", "9101"]] } }));
const msgPosts = (t) => t.calls.graph.filter((g) => /\/messages$/.test(g.path) && g.method === "POST");

(async () => {
  // 1. Scheduled run: sends on its own, one message per person, with the right items
  let t = world();
  await wait(1200);
  ok("waits for NetSuite cases before sending", msgPosts(t).length === 0 && /waiting for NetSuite/.test(t.d.getElementById("tmState").textContent));
  ns(t); await wait(1500);                            // the cases arriving starts the waiting send
  const posts = msgPosts(t);
  ok("one message sent automatically (Petunia only)", posts.length === 1, posts.map((p) => p.path));
  const body = posts[0] && posts[0].body.body;
  ok("sent as HTML", body && body.contentType === "html");
  ok("greets Petunia", body && /Hi Petunia,/.test(body.content));
  ok("overdue item included", body && /DevOps 3001/.test(body.content) && /Overdue by 3 days/.test(body.content));
  ok("item with no update included", body && /DevOps 3002/.test(body.content) && /No update in 9 days/.test(body.content));
  ok("fresh item left out", body && !/3003/.test(body.content));
  ok("item closed since the last refresh left out (checked live)", body && !/3005/.test(body.content) && t.calls.verify >= 1);
  ok("close DevOps when the case is closed", body && /DevOps 3006/.test(body.content) && /Case 10600 is closed/.test(body.content));
  ok("quiet case included", body && /Case 10601/.test(body.content) && /No update on the case in 9 days/.test(body.content));
  ok("DevOps link in the message", body && body.content.includes('href="https://dev.azure.com/contoso/P/_workitems/edit/3001"'));
  ok("chat started with Petunia from my account", t.calls.graph.some((g) => g.path === "/chats" && JSON.stringify(g.body).includes("users('me-id')") && JSON.stringify(g.body).includes("users('petunia@x.com')")));
  ok("person on leave skipped", !t.calls.graph.some((g) => /lerato/.test(JSON.stringify(g.body || ""))));
  ok("person not on the list skipped", !t.calls.graph.some((g) => /sipho/.test(JSON.stringify(g.body || ""))));
  ok("bearer token used", posts[0] && posts[0].auth === "Bearer AT");
  let log = t.E("JSON.parse(JSON.stringify(S.teamsLog))");
  ok("delivered message logged", log.some((e) => e.to === "petunia@x.com" && e.status === "sent" && e.items.length === 4), log.map((e) => [e.to, e.status, e.items.length]));
  ok("unknown Teams user logged as not delivered with a clear reason", log.some((e) => e.to === "ghost@x.com" && e.status === "failed" && /no Teams user with the email ghost@x.com/.test(e.error)));
  const rl = t.E("JSON.parse(JSON.stringify(S.remlog))");
  ok("each item tracked for follow-up", rl.filter((e) => e.channel === "Teams (automatic)" && e.email === "petunia@x.com").length === 4);
  ok("close-DevOps item tracked as kind A", rl.some((e) => e.itemId === 3006 && e.kind === "A"));
  ok("case update tracked as kind C", rl.some((e) => e.crm === "10601" && e.kind === "C" && !e.itemId));
  // runs once per day only
  const n1 = msgPosts(t).length;
  await t.E("teamsTick()"); await wait(200);
  ok("not sent twice for the same time", msgPosts(t).length === n1);
  // reminders tab
  t.E('show("follow")'); await wait(200);
  ok("Teams reminders tab lists the messages", /Petunia Thipe/.test(t.d.getElementById("tmLogRows").textContent) && /Delivered/.test(t.d.getElementById("tmLogRows").textContent) && /Not delivered/.test(t.d.getElementById("tmLogRows").textContent));
  ok("sub tab renamed", [...t.d.querySelectorAll("#subnav .sub")].some((b) => b.textContent === "Teams reminders"));
  // replies
  await t.E("teamsCheckReplies(true)"); await wait(100);
  log = t.E("JSON.parse(JSON.stringify(S.teamsLog))");
  ok("reply from Petunia picked up", log.some((e) => e.to === "petunia@x.com" && e.repliedAt && /On it/.test(e.replyText)), log.map((e) => e.replyText));
  t.E("renderFollow()");
  ok("reply shown", /Replied/.test(t.d.getElementById("tmLogRows").textContent) && /On it, will update today/.test(t.d.getElementById("tmLogRows").textContent));
  // pause an item
  const pz = t.d.querySelector('[data-tm-pause="do:3002"]');
  ok("pause button per item", !!pz);
  pz.click(); await wait(300);
  ok("pause saved in the settings", JSON.parse(t.w.localStorage.getItem("sh.cfgLocal")).rules.find((r) => r.id === "teamsRemind").params.skip["do:3002"]);
  // retry a failed one: still fails, error kept
  t.d.querySelector("[data-tm-retry]").click(); await wait(300);
  ok("retry keeps the failure visible", /Still couldn't send to Ghost User/.test(t.d.getElementById("banner").textContent));

  // 2. Next day's preview: repeat interval holds back what was just sent
  const res = await t.E("teamsRun({ send: false }).then((r) => r.plan.map((g) => ({ n: g.person.email, send: (g.send || []).length, held: (g.held || []).map((x) => x.why) })))");
  const pet = res.find((g) => g.n === "petunia@x.com");
  ok("same items held back by the repeat interval", pet.send === 0 && pet.held.length >= 4 && pet.held.some((w) => /Next reminder from/.test(w)), pet);
  ok("paused item held back", pet.held.some((w) => /Paused until/.test(w)), pet);

  // 3. Sign-in expired: nothing sent, the administrator is asked, and it sends after signing in
  t = world({ signinExpired: true });
  await wait(1200); ns(t); await wait(200);
  await t.E("teamsTick()"); await wait(200);
  ok("expired: nothing sent", msgPosts(t).length === 0);
  ok("expired: asks to sign in and send", /Sign in and send/.test(t.d.getElementById("banner").innerHTML) && t.E("!!MS.due"));
  ok("expired: sidebar says so", /sign in to send/i.test(t.d.getElementById("tmState").textContent));
  ok("expired: send time not used up", t.E('store.get("sh.tmLast", null)') === null);
  // simulate a successful sign-in (the popup part needs a real browser)
  t.E(`MS.tok.refreshExp = Date.now() + 86400000; MS.tok.accessExp = Date.now() + 3600000;`);
  await t.E("teamsTick()"); await wait(300);
  ok("after sign-in: reminders go out", msgPosts(t).length === 1);

  // 4. Access token expired: refreshed silently with the refresh token
  t = world({ accessExpired: true });
  await wait(1200); ns(t); await wait(200);
  await t.E("teamsTick()"); await wait(300);
  ok("access token refreshed silently", t.calls.token.some((f) => f.grant_type === "refresh_token" && f.refresh_token === "RT") && msgPosts(t).length === 1 && msgPosts(t)[0].auth === "Bearer AT2");

  // 5. Refresh token rejected by Microsoft: stops cleanly and asks for sign-in
  t = world({ accessExpired: true, refreshFails: true });
  await wait(1200); ns(t); await wait(200);
  await t.E("teamsTick()"); await wait(300);
  ok("rejected refresh: nothing sent, sign-in asked", msgPosts(t).length === 0 && /Sign in and send/.test(t.d.getElementById("banner").innerHTML));

  // 6. Not the sending Hub: does nothing
  t = world({ rule: { senderHub: "someoneelse@x.com" } });
  await wait(1200); ns(t); await wait(200);
  await t.E("teamsTick()"); await wait(200);
  ok("other administrator's Hub doesn't send", msgPosts(t).length === 0);

  // 7. Off: does nothing
  t = world({ mode: "off" });
  await wait(1200); ns(t); await wait(200);
  await t.E("teamsTick()"); await wait(200);
  ok("rule off: nothing sent", msgPosts(t).length === 0);

  // 8. Not today / later today: nothing yet
  t = world({ rule: { time: "23:59" } });
  await wait(1200); ns(t);
  await t.E("teamsTick()"); await wait(200);
  ok("before the time: nothing sent", new Date().getHours() === 23 && new Date().getMinutes() === 59 ? true : msgPosts(t).length === 0);

  // 9. NetSuite not set up: case reminders left out, DevOps ones still sent
  t = world({ nsUrl: false });
  await wait(1200);
  t.E('S.nsUrl = ""');                                              // the default link is always there; this is the no-link path
  await t.E("teamsTick()"); await wait(300);
  const b9 = msgPosts(t)[0] && msgPosts(t)[0].body.body.content;
  ok("no NetSuite data: DevOps reminders still sent", b9 && /DevOps 3001/.test(b9));
  ok("no NetSuite data: case reminders left out", b9 && !/Case 10601/.test(b9) && !/Case 10600 is closed/.test(b9));
  const run9 = t.E("JSON.parse(JSON.stringify(S.tmRuns.slice(-1)[0]))");
  ok("no NetSuite data: the run says why", run9.notes.some((n) => /No NetSuite cases are loaded/.test(n)));

  // 10. Throttled by Microsoft: waits and retries
  t = world({ throttleOnce: true });
  await wait(1200); ns(t); await wait(200);
  await t.E("teamsTick()"); await wait(400);
  ok("throttled once: retried and delivered", t.calls.throttled === 1 && t.E('S.teamsLog.filter((e) => e.status === "sent").length') === 1);

  // 11. Automation screen: the setup card, editing and saving
  t = world({ mode: "off" });
  await wait(1200);
  t.E('show("auto")'); await wait(200);
  t.E('store.set("sh.tmOpen", false); renderAuto()'); await wait(50);
  { const mini = t.d.getElementById("tmCard");
    ok("Teams card: shows less by default, a one-line summary", mini.classList.contains("tmmin") && /Sending as Michael du Plessis/.test(mini.textContent) && !/When to send/.test(mini.textContent) && !!mini.querySelector("#tmPreview") && /Show more/.test(t.d.getElementById("tmToggle").textContent)); }
  t.d.getElementById("tmToggle").click(); await wait(50);
  ok("Teams card: Show more opens every setting", /When to send/.test(t.d.getElementById("tmCard").textContent) && /Show less/.test(t.d.getElementById("tmToggle").textContent) && t.E('store.get("sh.tmOpen", false)') === true);
  const card = t.d.getElementById("tmCard");
  ok("Teams card on the Automation screen", !!card && /Remind staff in Teams/.test(card.textContent));
  ok("shows it's connected and who sends", /Sending as Michael du Plessis/.test(card.textContent));
  ok("the steps are there", ["Connect your Teams", "When to send", "What to remind people about", "How often", "Who gets reminders", "The message"].every((s) => card.textContent.includes(s)));
  ok("Sipho unticked, Petunia ticked", !t.d.querySelector('[data-tmwho="sipho@x.com"]').checked && t.d.querySelector('[data-tmwho="petunia@x.com"]').checked);
  ok("Lerato shown as on leave", /On leave: skipped/.test(card.textContent));
  t.d.querySelector('[data-tmday="6"]').click();
  const tm = t.d.querySelector('[data-tm="time"]'); tm.value = "07:45"; tm.dispatchEvent(new t.w.Event("input", { bubbles: true }));
  const st = t.d.querySelector('[data-tm="staleDays"]'); st.value = "12"; st.dispatchEvent(new t.w.Event("input", { bubbles: true }));
  const ov = t.d.querySelector('[data-tmon="overdue"]'); ov.checked = false; ov.dispatchEvent(new t.w.Event("change", { bubbles: true }));
  t.d.getElementById("auSave").click(); await wait(400);
  const saved = JSON.parse(t.w.localStorage.getItem("sh.cfgLocal")).rules.find((r) => r.id === "teamsRemind").params;
  ok("time saved", saved.time === "07:45");
  ok("day toggled off", !saved.days.includes(6));
  ok("number saved as a number", saved.staleDays === 12);
  ok("condition switched off", saved.on.overdue === false && saved.on.staleDo === true);
  ok("connection kept on save", saved.clientId === "11111111-2222-3333-4444-555555555555" && saved.senderHub === "boss@x.com");
  // preview
  ns(t); await wait(200);
  t.E('show("auto")'); await wait(100);
  t.d.getElementById("tmPreview").click(); await wait(300);
  ok("preview opens", t.d.getElementById("tmDlg").open && /Petunia Thipe/.test(t.d.getElementById("tmDlgBody").textContent));
  ok("preview sends nothing", msgPosts(t).length === 0);
  ok("preview shows the message", /Hi Petunia/.test(t.d.getElementById("tmDlgBody").innerHTML));
  ok("preview shows why someone is skipped", /On leave/.test(t.d.getElementById("tmDlgBody").textContent) && /Not on the reminder list/.test(t.d.getElementById("tmDlgBody").textContent));
  // send now
  t.d.getElementById("tmDlgClose").click();
  t.d.getElementById("tmSendNow").click(); await wait(300);
  ok("Send now shows a confirmation first", t.d.getElementById("tmDlg").open && !t.d.getElementById("tmDlgSend").hidden && msgPosts(t).length === 0);
  t.d.getElementById("tmDlgSend").click(); await wait(600);
  ok("Send now sends (even with automatic off)", msgPosts(t).length === 1 && /Teams reminders sent/.test(t.d.getElementById("banner").textContent));

  // 12. Not connected: setup steps with the exact redirect address
  t = world({ tok: false, rule: { clientId: "", tenantId: "", senderHub: "" } });
  await wait(1200);
  t.E('show("auto")'); await wait(200);
  const c2 = t.d.getElementById("tmCard");
  ok("setup steps shown", /App registrations/.test(c2.textContent) && /Single-page application/.test(c2.textContent));
  ok("exact redirect address shown", t.d.getElementById("tmRedir").textContent === "https://michaelduplessis32-app.github.io/support-hub/");
  ok("Connect Teams button", [...c2.querySelectorAll("[data-ms-signin]")].some((b) => /Connect Teams/.test(b.textContent)));
  ok("Send now disabled until connected", t.d.getElementById("tmSendNow").disabled);
  t.d.querySelector("[data-ms-signin]").click(); await wait(100);
  ok("connect without IDs explains what's missing", /Application \(client\) ID/.test(t.d.getElementById("banner").textContent));

  // 13. Sign-in window hand-back (the script at the top of the page)
  const relay = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/?code=abc&state=ahtms.xyz" });
  await wait(100);
  const got = JSON.parse(relay.window.localStorage.getItem("sh.msAuthRelay") || "null");
  ok("sign-in window hands back the code", got && got.code === "abc" && got.state === "ahtms.xyz");
  ok("sign-in window doesn't start the Hub", relay.window.__ahtMsRelay === true && typeof relay.window.teamsRun === "undefined");

  // 14. Full sign-in exchange (PKCE): window -> code -> tokens -> /me
  t = world({ tok: false });
  await wait(1200);
  t.E(`window.__win = { closed: false, close() {}, location: {} }; window.open = () => window.__win;`);
  t.E(`msSignIn({ clientId: "11111111-2222-3333-4444-555555555555", tenantId: "66666666-7777-8888-9999-000000000000" }).then((a) => { window.__acct = a; }, (e) => { window.__err = e.message; })`);
  await wait(300);
  const authUrl = new URL(t.E("window.__win.location.href || ''") || "https://x/");
  const q = authUrl.searchParams;
  ok("goes to Microsoft's sign-in page for the tenant", authUrl.href.startsWith("https://login.microsoftonline.com/66666666-7777-8888-9999-000000000000/oauth2/v2.0/authorize"), authUrl.href);
  ok("asks for the right permissions", ["Chat.Create", "ChatMessage.Send", "Chat.Read", "offline_access"].every((x) => (q.get("scope") || "").includes(x)));
  ok("comes back to the Hub's own address", q.get("redirect_uri") === "https://michaelduplessis32-app.github.io/support-hub/");
  ok("uses PKCE", q.get("code_challenge_method") === "S256" && (q.get("code_challenge") || "").length >= 43);
  t.E(`localStorage.setItem("sh.msAuthRelay", JSON.stringify({ source: "aht-ms-auth", state: "WRONG", code: "nope" }))`);
  await wait(900);
  ok("a hand-back with the wrong state is ignored", !t.E("window.__acct") && !t.E("window.__err") && t.calls.token.length === 0);
  t.calls.graph.length = 0;
  t.E(`localStorage.setItem("sh.msAuthRelay", JSON.stringify({ source: "aht-ms-auth", state: ${JSON.stringify(q.get("state"))}, code: "THE-CODE" }))`);
  await wait(1000);
  const tk = t.calls.token[0] || {};
  ok("code exchanged with the verifier", tk.grant_type === "authorization_code" && tk.code === "THE-CODE" && tk.code_verifier && tk.redirect_uri === "https://michaelduplessis32-app.github.io/support-hub/");
  const crypto = require("crypto");
  const chal = crypto.createHash("sha256").update(tk.code_verifier || "").digest("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  ok("verifier matches the challenge", chal === q.get("code_challenge"));
  ok("signed in", t.E("window.__err") === undefined && t.E("msSignedIn()") && t.E("!!MS.tok.refresh"), t.E("window.__err"));
  ok("sign-in lasts at most 24 hours", t.E("MS.tok.refreshExp - Date.now()") <= 24 * 3600000);
  ok("tokens not kept in the settings", !/AT2|RT2/.test(t.w.localStorage.getItem("sh.cfgLocal") || ""));
  t.E(`window.open = () => ({ closed: false, close() {}, location: {} });`);
  t.E(`msSignIn({ clientId: "11111111-2222-3333-4444-555555555555", tenantId: "66666666-7777-8888-9999-000000000000" }).catch((e) => { window.__err2 = e.message; })`);
  await wait(200); t.E(`MS.waiting && MS.waiting.cancel()`); await wait(50);
  ok("cancel ends the wait", /cancelled/.test(t.E("window.__err2") || ""));
  t.E(`window.open = () => null;`);
  t.E(`msSignIn({ clientId: "11111111-2222-3333-4444-555555555555", tenantId: "66666666-7777-8888-9999-000000000000" }).catch((e) => { window.__err3 = e.message; })`);
  await wait(100);
  ok("blocked pop-up explained", /blocked the Microsoft sign-in window/.test(t.E("window.__err3") || ""));

  // 15. Remind dialog: "Send in Teams now" sends straight away, no Teams window
  t = world({ mode: "off" });
  await wait(1200); ns(t); await wait(200);
  t.E('show("team")'); await wait(200);
  t.E(`openRemind(S.team.filter((i) => i.id === 3001), false)`); await wait(300);
  const sendBtn = t.d.querySelector("[data-tsend]");
  ok("Send in Teams now button in the Remind box", !!sendBtn);
  const opened = (t.calls.opened || []).length;
  sendBtn.click(); await wait(500);
  const mp = msgPosts(t);
  ok("sent through Teams directly", mp.length === 1 && /DevOps 3001/.test(mp[0].body.body.content) && /Hi Petunia/.test(mp[0].body.body.content), mp.map((x) => x.body.body.content));
  ok("no Teams window opened", (t.calls.opened || []).length === opened);
  ok("confirms in the box", /Sent\./.test(t.d.querySelector("[data-warn]").textContent));
  ok("tracked under Teams reminders", t.E(`S.teamsLog.some((e) => e.trigger === "manual" && e.status === "sent")`) && t.E(`S.remlog.some((e) => e.channel === "Teams (sent by Hub)" && e.itemId === 3001)`));
  t = world({ mode: "off", tok: false });
  await wait(1200);
  t.E('show("team")'); await wait(200);
  t.E(`openRemind(S.team.filter((i) => i.id === 3001), false)`); await wait(300);
  ok("not connected: the old Open in Teams way only", !t.d.querySelector("[data-tsend]") && !!t.d.querySelector("a[data-open]"));

  // 16. Sample data: try it all without sending anything
  t = world({ tok: false, mode: "off" });
  await wait(1200);
  t.d.getElementById("demoBtn").click(); await wait(400);
  t.E('show("auto")'); await wait(200);
  ok("sample: card explains nothing is really sent", /aren't really sent/.test(t.d.getElementById("tmCard").textContent));
  t.d.getElementById("tmSendNow").click(); await wait(400);
  const dsend = t.d.getElementById("tmDlgSend");
  ok("sample: people would get messages", !dsend.disabled && /Send \d+ messages? now/.test(dsend.textContent), dsend.textContent + " | " + t.d.getElementById("tmDlgBody").textContent.slice(0, 300));
  dsend.click(); await wait(800);
  ok("sample: nothing went to Microsoft", t.calls.graph.length === 0);
  ok("sample: messages appear in the log", t.E(`S.teamsLog.filter((e) => e.demo && e.status === "sent").length`) > 0);
  t.E('show("follow")'); await wait(200);
  ok("sample: Teams reminders tab shows them", t.d.querySelectorAll("#tmLogRows tr").length > 0 && /Delivered/.test(t.d.getElementById("tmLogRows").textContent));

  // ---------- words that stop reminders ----------
  t.E('show("auto")'); await wait(200);
  const win = t.d.getElementById("tmWordIn");
  ok("words: a box like the email address box", !!win && !!t.d.getElementById("tmWordBox"));
  const key = (k) => win.dispatchEvent(new t.w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  win.value = "Training"; key("Enter");
  win.value = "data fix"; key(",");
  win.value = "training"; key("Enter");                                // the same word again is ignored
  win.value = "Test"; key("Tab");
  const chips = () => [...t.d.querySelectorAll("#tmWordBox .wordchip")].map((c) => c.firstChild.textContent);
  ok("words: Enter, comma and Tab add a word; no doubles", JSON.stringify(chips()) === '["Training","data fix","Test"]', chips());
  win.value = ""; key("Backspace");
  ok("words: Backspace removes the last one", JSON.stringify(chips()) === '["Training","data fix"]', chips());
  t.d.querySelector('[data-tmword-rm="1"]').click();
  ok("words: ✕ removes one", JSON.stringify(chips()) === '["Training"]' && t.E("HUB.draftDirty") === true);
  ok("words: kept with the rules", t.E("JSON.stringify(tmSettings(tmDraft()).excludeWords)") === '["Training"]');
  ok("words: whole words, any capitals", t.E('reminderSkipWord("TRAINING session for new users", ["training"])') === "training" && t.E('reminderSkipWord("Constraining the export", ["training"])') === "" && t.E('reminderSkipWord("Year-end data fix please", ["Data Fix"])') === "Data Fix");
  // a case with the word in its subject: no reminders about it or its DevOps item
  const ck = t.E("Object.keys(tabCrm().rows).find((k) => devopsOfCase(k).length && !tabCrm().rows[k].closed)"), doId = t.E(`devopsOfCase("${ck}")[0]`);
  t.E(`tabCrm().rows["${ck}"].subject = "Training: " + tabCrm().rows["${ck}"].subject; hubPrepare()`);
  t.E('HUB.cfg.rules = HUB.draftRules');
  const keys = JSON.parse(t.E("JSON.stringify(people().flatMap((p) => tmItemsFor(p).map((x) => x.key)))"));
  ok("words: the case gets no reminders, nor its DevOps item", !keys.includes("case:" + ck) && !keys.includes("do:" + doId) && keys.length > 0, { ck, doId });
  const rm = JSON.parse(t.E("JSON.stringify(people().flatMap((p) => rmRows(p).map((r) => r.kind + ':' + r.nr)))"));
  ok("words: left out of the Reminders list too", !rm.includes("case:" + ck) && !rm.includes("do:" + doId) && rm.length > 0);

  // only when the CRM case and its DevOps item are both theirs
  {
    t.E('HUB.cfg.rules = HUB.draftRules || HUB.cfg.rules');
    const pair = JSON.parse(t.E(`JSON.stringify((() => { for (const p of people()) { const c = casesOf(p).find((c) => c && !c.closed && devopsOfCase(c.key).length && !reminderSkipWord(c.subject)); if (c) return { email: p.email, ck: c.key, ids: devopsOfCase(c.key) }; } return null; })())`));
    ok("match: found a case with a DevOps item", !!pair);
    const other = t.E(`people().find((p) => lc(p.email) !== lc("${pair.email}")).email`);
    const keysFor = (m) => JSON.parse(t.E(`JSON.stringify(tmItemsFor(people().find((p) => lc(p.email) === lc("${pair.email}")), { match: ${JSON.stringify(m)} }).map((x) => x.key))`));
    const src = (ids) => `[...(S.linked || []), ...(S.closed || []), ...S.team, ...S.items].filter((d) => d && ${JSON.stringify(ids)}.includes(d.id))`;
    t.E(`${src(pair.ids)}.forEach((d) => { d.assignedEmail = "${pair.email}"; d.assignedName = people().find((p) => lc(p.email) === lc("${pair.email}")).name; })`);
    ok("match: both theirs, so the case is in", keysFor({ both: true, noDevops: true }).includes("case:" + pair.ck), { pair, keys: keysFor({ both: true, noDevops: true }), off: keysFor({ both: false, noDevops: true }) });
    t.E(`${src([pair.ids[0]])}.forEach((d) => { d.assignedEmail = "${other}"; d.assignedName = "Someone Else"; })`);
    ok("match: DevOps item someone else's, so no reminder about the case", !keysFor({ both: true, noDevops: true }).includes("case:" + pair.ck));
    ok("match: switched off, the case is in again", keysFor({ both: false, noDevops: true }).includes("case:" + pair.ck));
    const noDo = t.E(`(() => { const p = people().find((p) => lc(p.email) === lc("${pair.email}")); const c = casesOf(p).find((c) => c && !c.closed && !devopsOfCase(c.key).length); return c ? c.key : ""; })()`);
    if (noDo) ok("match: cases with no DevOps item only when ticked", keysFor({ both: true, noDevops: true }).includes("case:" + noDo) && !keysFor({ both: true, noDevops: false }).includes("case:" + noDo));
    t.E('store.set("sh.tmOpen", true); show("auto")'); await wait(200);
    const cb = t.d.querySelector('[data-tmmatch="both"]');
    ok("match: the choice is on the card, on by default", !!cb && cb.checked && !!t.d.querySelector('[data-tmmatch="noDevops"]'));
    cb.checked = false; cb.dispatchEvent(new t.w.Event("change", { bubbles: true }));
    t.d.getElementById("auSave").click(); await wait(400);
    { const pr = t.E('HUB.cfg.rules.find((r) => r.id === "teamsRemind").params');
      ok("match: saved", !!pr.match && pr.match.both === false, Object.keys(pr)); }
  }
  console.log(`${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL crashed", e && e.stack); process.exit(1); });

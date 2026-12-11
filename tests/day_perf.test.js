// My day › Today's performance, the reworded targets (scorecard), and the reminder board that starts again every Monday.
// run: node tests/day_perf.test.js
const E = require("../src/engine.js");
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 500)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const H = 3600000;

// ---------- engine: today's numbers ----------
const now = new Date("2026-12-10T15:00:00").getTime();          // Thursday 15:00
const t = (h) => new Date(now - h * H).toISOString();           // h hours ago (more than 15 = yesterday)
const d = {
  cases: [
    { key: "1", closed: true, created: t(50), closedAt: t(2), modified: t(2) },     // closed today
    { key: "2", closed: false, created: t(3), modified: t(1) },                     // new today, activity
    { key: "3", closed: false, created: t(80), modified: t(30) },                   // nothing today
    { key: "4", closed: true, created: t(90), closedAt: t(20), modified: t(20) },   // closed yesterday
    { key: "5", closed: true, closedAt: t(4), modified: t(4), gone: true },         // left the Hub today: closed, not "activity"
  ],
  devops: [{ closed: true, closedDate: t(1), changed: t(1) }, { closed: false, changed: t(5) }, { closed: false, changed: t(40) }],
  allocations: [{ caseKey: "7", at: t(6) }, { caseKey: "2", at: t(3) }, { caseKey: "8", at: t(30) }],
  reminders: [{ status: "acted", actedAt: t(2) }, { status: "late", actedAt: t(30) }, { status: "waiting" }],
};
const s = E.dayStats(d, now);
ok("closed today: cases (incl. one that left the Hub) and DevOps", s.casesClosed === 2 && s.devopsClosed === 1 && s.closed === 3, s);
ok("activity today: tickets changed today (not the one that left the Hub)", s.activity === 4, s);   // cases 1,2 + DevOps 1,2
ok("new in today: given by the Hub or opened today, once each", s.newIn === 2, s);                   // 7 and 2
ok("open now and reminders attended today", s.open === 4 && s.reminders === 1, s);

// ---------- engine: reminder board ----------
const wk = E.weekRange(now).start;
const log = [
  { id: 1, email: "lerato@x.co", name: "Lerato", itemId: 2201, at: new Date(wk + 2 * H).toISOString(), status: "ignored" },
  { id: 2, email: "lerato@x.co", name: "Lerato", itemId: 2201, at: new Date(wk + 30 * H).toISOString(), status: "acted", actedAt: new Date(wk + 31 * H).toISOString() },   // same ticket: the latest counts
  { id: 3, email: "lerato@x.co", name: "Lerato", crm: "10440", at: new Date(wk + 40 * H).toISOString(), status: "waiting" },
  { id: 4, email: "sam@x.co", name: "Sam", itemId: 2300, at: new Date(wk + 5 * H).toISOString(), status: "ignored" },
  { id: 5, email: "sam@x.co", name: "Sam", itemId: 2301, at: new Date(wk + 6 * H).toISOString(), status: "gone" },
  { id: 6, email: "sam@x.co", name: "Sam", itemId: 2302, at: new Date(wk - 30 * H).toISOString(), status: "acted" },   // last week
];
const b = E.remBoard(log, wk, now), L = b.find((x) => x.email === "lerato@x.co"), Sm = b.find((x) => x.email === "sam@x.co");
ok("board: a ticket reminded twice counts once, the latest reminder decides", L.reminded === 2 && L.attended === 1 && L.waiting === 1 && L.ignored === 0 && L.pct === 50, L);
ok("board: a ticket that left the Hub counts as attended; last week's reminders don't count", Sm.reminded === 2 && Sm.attended === 1 && Sm.ignored === 1, Sm);
ok("board: a reset point later in the week starts the count again", E.remBoard(log, wk + 35 * H, now).reduce((a, x) => a + x.reminded, 0) === 1);

// ---------- screens ----------
(async () => {
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
    w.localStorage.setItem("sh.demoAs", JSON.stringify("admin"));
    require(require("path").join(__dirname, "./_unlock.js"))(w, html);
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true; w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
  } });
  const T = { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
  await wait(800); T.d.getElementById("demoBtn").click(); await wait(1500);
  T.E('show("day")'); await wait(300);
  const box = T.d.getElementById("dayPerf");
  const txt = () => box.textContent.replace(/\s+/g, " ");
  ok("Today's performance: on My day, live", box && !box.hidden && /Today's performance/.test(txt()) && /Live · updated \d\d:\d\d/.test(txt()), box && txt().slice(0, 200));
  ok("…my four numbers, each with the team average", box.querySelectorAll(".dpt").length === 4 && [...box.querySelectorAll(".dpt .cmp")].every((c) => /Team average \d/.test(c.textContent)) && /Closed today/.test(txt()) && /Activity today/.test(txt()) && /New in today/.test(txt()), txt().slice(0, 400));
  const team = T.E("supportPeople().filter((p) => p.active !== false && p.email).length"), devs = T.E("people().filter((p) => isDev(p)).map((p) => p.name)");
  const rows = [...box.querySelectorAll(".dptable tbody tr")];
  ok("…the support team in a table, me marked; not the Development team", rows.length === team && rows.filter((r) => r.classList.contains("me")).length === 1 && !devs.some((n) => txt().includes(n)), { rows: rows.length, team, devs });
  ok("…the numbers in the table are each person's own", (() => { const p = T.E("supportPeople().filter((p) => p.active !== false && p.email)[0]"); const st = T.E(`ENGINE.dayStats(personData(supportPeople().filter((p) => p.active !== false && p.email)[0]))`); const r = rows.find((x) => x.textContent.includes(p.name)); return r && r.children[1].textContent.trim().endsWith(String(st.closed)) && r.children[5].textContent.trim() === String(st.open); })());
  box.querySelector("[data-dperf-tog]").click(); await wait(100);
  ok("…Show less hides the team table (remembered)", !T.d.querySelector("#dayPerf .dptable") && T.d.querySelectorAll("#dayPerf .dpt").length === 4 && T.E('store.get("sh.dperfOpen")') === false);
  T.d.querySelector("#dayPerf [data-dperf-tog]").click(); await wait(100);
  // scorecard (targets) in plain words
  ok("targets: renamed, plain wording", T.d.getElementById("dayKpiH").textContent === "My targets" && /Aim: /.test(T.d.getElementById("dayKpis").textContent) && /My open tickets/.test(T.d.getElementById("dayKpis").textContent) && !/Target [≤≥]/.test(T.d.getElementById("dayKpis").textContent), T.d.getElementById("dayKpis").textContent.slice(0, 300));
  ok("targets: overall in words", /On target|Some targets need attention|Behind on targets/.test(T.d.getElementById("dayOverall").textContent), T.d.getElementById("dayOverall").textContent);
  // reminder board
  T.E('show("follow")'); await wait(300);
  const rb = T.d.getElementById("remBoard");
  ok("reminders: one board at the top, counting since Monday", rb && /Reminded tickets attended to/.test(rb.textContent) && /starts again every Monday/.test(rb.textContent) && rb.compareDocumentPosition(T.d.getElementById("fuMore")) & 4, rb && rb.textContent.slice(0, 200));
  ok("reminders: the detailed statistics fold away below it", T.d.getElementById("fuMore").tagName === "DETAILS" && !T.d.getElementById("fuMore").open && T.d.getElementById("fuMore").contains(T.d.getElementById("fuPeople")) && T.d.getElementById("fuMore").contains(T.d.querySelector("#vFollow .kpis")));
  T.E("renderFollow()"); await wait(50);
  const n = T.E("ENGINE.remBoard(myLog(), remSince(), Date.now()).reduce((a, x) => a + x.reminded, 0)");
  ok("reminders: every support person listed, with their counts", rb.querySelectorAll("tbody tr").length >= T.E("supportPeople().filter((p) => p.active !== false && p.email).length") && new RegExp(n ? `of ${n} reminded tickets` : "No reminders sent").test(rb.textContent), { n, t: rb.textContent.slice(0, 300) });
  const first = rb.querySelector("[data-remp]"); first.click(); await wait(50);
  ok("reminders: click a name to see their tickets", !!T.d.querySelector("#remBoard .remtk"));
  T.d.getElementById("remReset").click(); await wait(400);
  ok("reminders: Start again now counts from now (saved for everyone)", T.E("HUB.cfg.remReset") > Date.now() - 60000 && /No reminders sent in this period yet/.test(T.d.getElementById("remBoard").textContent), T.d.getElementById("remBoard").textContent.slice(0, 300));
  ok("reminders: the history is still there", T.E("myLog().length") > 0 || n === 0);
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

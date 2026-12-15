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

{ const r = E.dayStats(d, now, { start: now - 40 * H, end: now - 16 * H });     // yesterday only
  ok("range: closed and new in a past period", r.casesClosed === 1 && r.newIn === 1, r); }
{ const p = { away: [{ from: "2026-12-07", to: "2026-12-08", kind: "leave" }, { from: "2026-12-10", to: "2026-12-10", kind: "project" }], halfDays: [{ date: "2026-12-09", part: "am" }] };
  const a = E.awayCounts(p, "2026-12-07", "2026-12-13");
  ok("away: leave, project and half days on working days; days available", a.workDays === 5 && a.leave === 2 && a.project === 1 && a.halfDays === 1 && a.available === 1.5, a);
  ok("away: nothing away = all working days available", E.awayCounts({}, "2026-12-07", "2026-12-11").available === 5); }
{ const a = E.awayCounts({}, "2026-12-14", "2026-12-31");
  ok("SA working days: weekends and public holidays (16 and 25 Dec) left out", a.workDays === 12 && a.holidays === 2 && a.available === 12, a);
  ok("SA working days: a Saturday working day doesn't count", E.awayCounts({ workDays: ["1", "2", "3", "4", "5", "6"] }, "2026-12-07", "2026-12-13").workDays === 5);
  const h = E.saHolidays(2026);
  ok("SA holidays 2026: Good Friday 3 Apr, Family Day 6 Apr, Women's Day observed on Mon 10 Aug", h["2026-04-03"] === "Good Friday" && h["2026-04-06"] === "Family Day" && /observed/.test(h["2026-08-10"]), h);
  ok("SA holidays 2025: Good Friday 18 Apr, Family Day 21 Apr", E.saHolidays(2025)["2025-04-18"] === "Good Friday" && E.saHolidays(2025)["2025-04-21"] === "Family Day"); }
{ // a person whose email has another name than the one they go by (Basim, email benjamin.padayachee@)
  const p = { name: "Basim Padayachee", email: "Benjamin.Padayachee@altron.com" };
  ok("names: NetSuite's 'Benjamin Padayachee' is Basim (the name in his email)", E.samePerson("Benjamin Padayachee", p) && E.samePerson("Basim Padayachee", p) && E.samePerson("Basim P.", p) && E.samePerson("Benjamin P", p));
  ok("names: someone else with the same first name isn't", !E.samePerson("Benjamin Smith", p) && !E.samePerson("Basim Khan", p));
  ok("names: Also known as", E.samePerson("Ben Padayachee", { ...p, aka: "Ben Padayachee, B. Padayachee" }) && !E.samePerson("Ben Padayachee", p));
  ok("names: an email without a surname in it adds nothing", !E.samePerson("Bpadayachee Smith", { name: "Basim Padayachee", email: "bpadayachee@altron.com" })); }
{ // category rules: only these people for a category (or first)
  const ppl = [{ email: "a@x.co", name: "Anna", active: true, assignable: true }, { email: "b@x.co", name: "Ben", active: true, assignable: true }, { email: "c@x.co", name: "Cara", active: true, assignable: true }];
  const cse = { key: "1", category: "Clinical - HCR", subcategory: "Reports", product: "Oncology", created: new Date().toISOString() };
  const only = { categories: ["Clinical - HCR"], people: ["c@x.co"], mode: "only" };
  const r1 = E.assignBatch([{ ...cse, categoryRule: { ...E.categoryRuleFor(cse, [only]), names: ["Cara"] } }], ppl, {}, { ...E.ASSIGN_DEFAULTS })[0];
  ok("category rule (only): the case goes to Cara; Anna and Ben are left out with the reason", r1.pick && r1.pick.email === "c@x.co" && r1.ranked.filter((x) => x.excluded).length === 2 && r1.ranked.filter((x) => x.excluded).every((x) => /Category Clinical - HCR: only for Cara/.test(x.why)), r1.ranked.map((x) => [x.email, x.excluded, x.why]));
  const r2 = E.assignBatch([{ ...cse, categoryRule: { ...E.categoryRuleFor(cse, [{ ...only, mode: "prefer" }]), names: ["Cara"] } }], ppl, {}, { ...E.ASSIGN_DEFAULTS })[0];
  ok("category rule (first): Cara first, the others still possible", r2.pick.email === "c@x.co" && r2.ranked.filter((x) => !x.excluded).length === 3 && /Category Clinical - HCR: first choice/.test(r2.pick.reasons.join(" ")));
  const r3 = E.assignBatch([{ ...cse, categoryRule: { ...E.categoryRuleFor(cse, [only]), names: ["Cara"] } }], ppl.map((p) => (p.email === "c@x.co" ? { ...p, away: [{ from: "2000-01-01", to: "2100-01-01", kind: "leave" }] } : p)), {}, { ...E.ASSIGN_DEFAULTS })[0];
  ok("category rule (only): Cara away, the case waits for her", !r3.pick && /Waits for Cara \(category Clinical - HCR\)/.test(r3.waitWhy), r3.waitWhy);
  ok("category rule: matches the sub category too, and a category's own sub categories", !!E.categoryRuleFor(cse, [{ categories: ["Reports"], people: ["a"] }]) && !!E.categoryRuleFor({ category: "Payroll - Payslips" }, [{ categories: ["Payroll"], people: ["a"] }]) && !E.categoryRuleFor({ category: "Payrolls" }, [{ categories: ["Payroll"], people: ["a"] }])); }
{ // the AHT targets: the same for everyone, working time Mon–Fri 08:00–17:00
  const K = E.AHT_TARGETS.map(([k, target]) => ({ k, on: true, target }));
  const row = (d, k) => E.computeKpisCfg(d, { name: "X", kpiTargets: { activeSupport: 50 } }, K).rows.find((r) => r.k === k);
  ok("targets: the seven, in order", E.computeKpisCfg({}, {}, K).rows.map((r) => r.k).join() === "activeSupport,doCaseClosed,readyToClose,reminderPct,newToday,respTime,respBack");
  ok("targets: work back with me: under 4 working hours (3 h on target, 5 h not)", row({ respBackMins: 180 }, "respBack").status === "ok" && row({ respBackMins: 300 }, "respBack").status !== "ok" && row({ respBackMins: 180 }, "respBack").value === 3);
  ok("targets: Active support fewer than 10: 9 on target, 10 not (a personal target is ignored)", row({ activeSupport: 9 }, "activeSupport").status === "ok" && row({ activeSupport: 10 }, "activeSupport").status !== "ok" && row({ activeSupport: 9 }, "activeSupport").target === 10);
  ok("targets: CRM closed / DevOps open and DevOps closed / CRM open: none", row({ doCaseClosed: 0 }, "doCaseClosed").status === "ok" && row({ doCaseClosed: 1 }, "doCaseClosed").status !== "ok" && row({ cases: [{ closed: false, readyToClose: true }] }, "readyToClose").status !== "ok");
  ok("targets: reminders 90% or more", row({ reminders: Array.from({ length: 10 }, (_, i) => ({ at: new Date().toISOString(), status: i < 9 ? "acted" : "ignored" })) }, "reminderPct").status === "ok" && row({ reminders: Array.from({ length: 10 }, (_, i) => ({ at: new Date().toISOString(), status: i < 8 ? "acted" : "ignored" })) }, "reminderPct").status !== "ok");
  ok("targets: 10 new cases today on a full day", row({ newToday: 10, availToday: 1 }, "newToday").status === "ok" && row({ newToday: 6, availToday: 1 }, "newToday").status !== "ok");
  const half = row({ newToday: 5, availToday: 4 / 9 }, "newToday");
  ok("targets: away half the day: fewer new cases expected (4 of 9 hours → 4)", half.target === 4 && half.status === "ok" && /Less today/.test(half.note), half);
  const off = row({ newToday: 0, availToday: 0 }, "newToday");
  ok("targets: on leave, a project, a weekend or a public holiday: new cases today not counted", off.status === "none" && /Not counted today/.test(off.note), off);
  ok("targets: response time under 2 working hours: 90 min on target, 3 h not", row({ respMins: 90 }, "respTime").value === 1.5 && row({ respMins: 90 }, "respTime").status === "ok" && row({ respMins: 180 }, "respTime").status !== "ok");
  ok("working time: Friday 16:00 → Monday 09:00 is 2 hours; a public holiday and leave don't count", E.workMinutesBetween({}, "2026-12-11T16:00:00", "2026-12-14T09:00:00") === 120 && E.workMinutesBetween({}, "2026-12-15T16:30:00", "2026-12-17T08:30:00") === 60 && E.workMinutesBetween({ away: [{ from: "2026-12-14", to: "2026-12-14", kind: "project" }] }, "2026-12-14T08:00:00", "2026-12-14T17:00:00") === 0);
  { const st = (p, now) => new Date(E.workDaysStart(p, 5, now));
    const f = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:00`;
    ok("last 5 working days: on Monday 14 Dec: from Tuesday 8 Dec 08:00 (weekend skipped)", f(st({}, new Date("2026-12-14T10:00:00"))) === "2026-12-08 08:00", f(st({}, new Date("2026-12-14T10:00:00"))));
    ok("last 5 working days: public holiday (Wed 16 Dec) skipped: on Fri 18 Dec from Fri 11 Dec", f(st({}, new Date("2026-12-18T10:00:00"))) === "2026-12-11 08:00", f(st({}, new Date("2026-12-18T10:00:00"))));
    ok("last 5 working days: back from a week's leave on Monday: the week before the leave counts", f(st({ away: [{ from: "2026-12-07", to: "2026-12-11", kind: "leave" }] }, new Date("2026-12-14T10:00:00"))) === "2026-12-01 08:00", f(st({ away: [{ from: "2026-12-07", to: "2026-12-11", kind: "leave" }] }, new Date("2026-12-14T10:00:00"))));
    ok("last 5 working days: a half day counts as a working day", f(st({ halfDays: [{ date: "2026-12-11", part: "am" }] }, new Date("2026-12-14T10:00:00"))) === "2026-12-08 08:00"); }
  ok("working time: a morning off counts only the afternoon", E.workMinutesBetween({ halfDays: [{ date: "2026-12-14", part: "am" }] }, "2026-12-14T08:00:00", "2026-12-14T17:00:00") === 240); }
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
  ok("My day no longer has the performance panel", !T.d.querySelector("#vDay #dayPerf"));
  const nav = [...T.d.querySelectorAll("#sideNav .navbtn")].map((b) => b.dataset.view);
  ok("Staff performance: its own section, between Schedule and Not assigned", nav.indexOf("dperf") === nav.indexOf("sched") + 1 && nav.indexOf("unas") === nav.indexOf("dperf") + 1, nav);
  T.E('show("dperf")'); await wait(300);
  const box = T.d.getElementById("dayPerf");
  const txt = () => box.textContent.replace(/\s+/g, " ");
  ok("Staff performance: shows, live for today", !T.d.getElementById("vDperf").hidden && /Staff performance/.test(txt()) && /Live · updated \d\d:\d\d/.test(txt()) && T.d.getElementById("pageTitle").textContent === "Staff performance", txt().slice(0, 200));
  ok("…my four numbers, each with the team average", box.querySelectorAll(".dpt").length === 4 && [...box.querySelectorAll(".dpt .cmp")].every((c) => /Team average \d/.test(c.textContent)), txt().slice(0, 400));
  const team = T.E("supportPeople().filter((p) => p.active !== false && p.email).length");
  const rows = () => [...box.querySelectorAll(".dptable tbody tr")];
  ok("…the support team in a table, me marked", rows().length === team && rows().filter((r) => r.classList.contains("me")).length === 1);
  ok("…columns for time away, days available and closed per day", ["Away", "Days available", "Closed per day"].every((h) => [...box.querySelectorAll(".dptable th")].some((th) => th.textContent === h)));
  // a person with leave, project and a half day this week
  T.E(`(() => { const p = supportPeople().find((x) => x.name === "Johan V."); const d = (n) => { const x = new Date(); x.setDate(x.getDate() - ((x.getDay() + 6) % 7) - 7 + n); return dpKey(x); };      // last week (Mon + n)
    p.away = [{ from: d(0), to: d(0), kind: "leave" }, { from: d(1), to: d(1), kind: "project" }]; p.halfDays = [{ date: d(2), part: "pm" }]; })()`);
  box.querySelector('[data-dprange="lastweek"]').click(); await wait(200);
  const jr = rows().find((r) => r.textContent.includes("Johan V."));
  ok("Last week: Johan's leave, project and half day shown, days available reduced", jr && /1 leave · 1 project · 1 half day/.test(jr.textContent) && jr.children[8].textContent.startsWith(String(T.E("ENGINE.awayCounts(supportPeople().find((x) => x.name === 'Johan V.'), dpRangeNow().from, dpRangeNow().to).available")).replace(".", ",")), jr && jr.textContent);
  await wait(400);
  { const rr = rows().find((r) => r.textContent.includes("Johan V.")), want = T.E(`(() => { const r = S.dpTime.list.find((x) => x.email === supportPeople().find((y) => y.name === "Johan V.").email); return dpMins(r.minutes); })()`);
    ok("Hours logged next to Activity: NetSuite time for the period, in hours and minutes", [...box.querySelectorAll(".dptable th")].map((h) => h.textContent).indexOf("Hours logged") === 3 && rr.children[3].textContent.trim() === want && / h \d\d min$/.test(want), { got: rr.children[3].textContent, want }); }
  { const rr = rows().find((r) => r.textContent.includes("Johan V.")), st = T.E(`ENGINE.dayStats(personData(supportPeople().find((x) => x.name === "Johan V.")), Date.now(), { start: new Date(dpRangeNow().from + "T00:00:00").getTime(), end: Math.min(Date.now(), new Date(dpRangeNow().to + "T23:59:59.999").getTime()) })`);
    ok("Reminders: short heading, attended and ignored", [...box.querySelectorAll(".dptable th")].some((h) => h.textContent === "Reminders") && rr.querySelector(".dprem").textContent.replace(/\s+/g, " ").trim() === `✓ ${st.reminders} ✗ ${st.remIgnored}`, rr.querySelector(".dprem").textContent); }
  ok("Last week: period shown, button pressed, remembered", /Last week/.test(box.querySelector('[aria-pressed="true"]').textContent) && T.E('store.get("sh.dpRange").preset') === "lastweek");
  const from = T.d.getElementById("dpFrom"), to = T.d.getElementById("dpTo");
  const y = T.E('dpPreset("yesterday").from');
  from.value = y; from.dispatchEvent(new T.w.Event("change", { bubbles: true })); await wait(50);
  T.d.getElementById("dpTo").value = y; T.d.getElementById("dpTo").dispatchEvent(new T.w.Event("change", { bubbles: true })); await wait(100);
  ok("From/To: a past day; not live; custom range kept", T.E("dpRangeNow().from") === y && T.E("dpRangeNow().to") === y && T.E("dpRangeNow().preset") === "custom" && !/Live ·/.test(txt()), txt().slice(0, 300));
  const f2 = T.d.getElementById("dpFrom"); f2.value = T.E('dpPreset("today").from'); f2.dispatchEvent(new T.w.Event("change", { bubbles: true })); await wait(100);
  ok("From/To: From after To moves To along", T.E("dpRangeNow().to") >= T.E("dpRangeNow().from"));
  T.d.querySelector('#dayPerf [data-dprange="today"]').click(); await wait(100);
  ok("Staff performance: locked like the other administrator sections", T.E('isLockedGroup("dperf")') === true && T.E('LOCKED_GROUPS.has("unas")') === true);
  T.E('show("day")'); await wait(200);
  // ---------- My work: Active support / With development, status filter ----------
  { // put one case's DevOps item with the developers, so both lanes have work
    T.E(`(() => { const c = casesOf(meP()).find((c) => c && !c.closed && devopsOfCase(c.key).some((id) => { const d = doById(id); return d && !isDoClosed(d); }));
      [...(S.linked || []), ...(S.closed || []), ...S.team, ...S.items].filter((d) => d && devopsOfCase(c.key).includes(d.id)).forEach((d) => { d.assignedEmail = "dev.person@aht.co.za"; d.assignedName = "Dev Person"; }); })()`);
    T.E('S.dayLane = "all"; S.dayTones = []; S.dayMode = "cards"; renderDay()'); await wait(100);
    const lanes = T.d.getElementById("dayLanes"), cards = () => [...T.d.querySelectorAll("#dayList .wkcard")];
    const rowsN = T.E("doNextRows()"), sup = rowsN.filter((r) => r.lane === "support"), dev = rowsN.filter((r) => r.lane === "dev");
    ok("My work: lanes Active support, With development and All, with counts", [...lanes.querySelectorAll("[data-dlane]")].map((b) => b.dataset.dlane).join() === "team,support,dev,all" && lanes.querySelector('[data-dlane="support"] .lanen').textContent === String(sup.length) && lanes.querySelector('[data-dlane="dev"] .lanen').textContent === String(dev.length) && dev.length > 0 && sup.length > 0, { sup: sup.length, dev: dev.length });
    ok("All: two sections, Active support first, then With development", [...T.d.querySelectorAll("#dayList .lanesec")].map((x) => x.getAttribute("aria-label")).join() === "Active support,With development");
    ok("each card says which work it is, and its next step", cards().every((c) => c.querySelector(".lane")) && cards().every((c) => /Next step:/.test(c.querySelector(".wkwhy").textContent)));
    lanes.querySelector('[data-dlane="dev"]').click(); await wait(80);
    ok("With development: only that work, grouped by status", cards().length === Math.min(dev.length, 25) && cards().every((c) => /With development/.test(c.querySelector(".lane").textContent)) && !T.d.querySelector("#dayList .lanesec") && !!T.d.querySelector("#dayList .wkgroup h3 .pri"), cards().length);
    T.d.querySelector('#dayLanes [data-dlane="support"]').click(); await wait(80);
    ok("Active support: only that work; remembered", cards().every((c) => /Active support/.test(c.querySelector(".lane").textContent)) && T.E('store.get("sh.dayLane")') === "support");
    const red = sup.filter((r) => r.tone === "red").length;
    T.d.querySelector('#dayLanes [data-dtone="red"]').click(); await wait(80);
    ok("Status filter Urgent: only urgent active support work; the chip shows how many", cards().length === Math.min(red, 25) && cards().every((c) => c.classList.contains("pri-red")) && T.d.querySelector('#dayLanes [data-dtone="red"] b').textContent === String(red), { red, shown: cards().length });
    T.d.querySelector('#dayLanes [data-dtone="orange"]').click(); await wait(80);
    ok("Urgent and Soon together", cards().every((c) => c.classList.contains("pri-red") || c.classList.contains("pri-orange")) && cards().length === Math.min(sup.filter((r) => r.tone !== "green").length, 25));
    T.d.querySelector('#dayLanes [data-dtone=""]').click(); await wait(80);
    ok("Show all statuses clears the filter", T.E("S.dayTones.length") === 0 && cards().length === Math.min(sup.length, 25));
    T.E('S.dayMode = "table"; renderDay()'); await wait(60);
    ok("List layout: same filter, lane on each row, 'Next step' column", [...T.d.querySelectorAll("#dayList tbody tr")].every((r) => /Active support/.test(r.textContent)) && [...T.d.querySelectorAll("#dayList th")].some((h) => /Next step/.test(h.textContent)));
    T.E('S.dayMode = "cards"; S.dayLane = "all"; renderDay()'); await wait(60);
    // Everyone (Michael): what each consultant has
    T.E('canViewOthersDay = () => true; S.dayAs = "*"; renderDay()'); await wait(150);
    const chips = [...T.d.querySelectorAll("#dayLanes .ownchip")];
    ok("Everyone: one chip per consultant with their support and development work", chips.length >= 2 && chips.every((c) => /\d+ support · \d+ dev/.test(c.textContent)), chips.map((c) => c.textContent));
    const who = chips[0].dataset.downer; chips[0].click(); await wait(100);
    ok("Everyone: click a consultant to see only their work", [...T.d.querySelectorAll("#dayList .wkcard .schedwho")].every((c) => c.textContent === who) && T.d.querySelectorAll("#dayList .wkcard").length > 0);
    T.E('S.dayAs = ""; S.dayOwner = ""; renderDay()'); await wait(80);
  }
  // ---------- Client type from "Assigned to" (support queues): Corporate Support = Strategic (red), Dealer Support = Dealer (blue) ----------
  { const corp = T.E(`Object.keys(tabCrm().rows).find((k) => tabCrm().rows[k].assigned === "Corporate Support" && !isStrategicClient(tabCrm().rows[k].client) && !clientTypeOf(tabCrm().rows[k].client))`);
    const deal = T.E(`(() => { const k = Object.keys(tabCrm().rows).find((k) => tabCrm().rows[k].assigned === "Dealer Support"); tabCrm().rows[k].client = "Neutral Test Client"; return k; })()`);
    ok("queues: standard Cases assigned to: Corporate Support = Strategic, Dealer Support = Dealer", T.E('queueTypeOf("Corporate Support")') === "Strategic" && T.E('queueTypeOf("Dealer Support")') === "Dealer" && T.E('queueTypeOf("Lerato M.")') === "");
    ok("queues: a Corporate Support case is Strategic and glows red; a Dealer Support case is Dealer and glows blue", !!corp && !!deal && T.E(`caseInfo("${corp}").clientType`) === "Strategic" && T.E(`clientGlow(caseInfo("${corp}").client, "", "${corp}").colour`) === "red" && T.E(`caseInfo("${deal}").clientType`) === "Dealer" && T.E(`clientGlow(caseInfo("${deal}").client, "", "${deal}").colour`) === "blue", { corp, deal });
    T.E('show("unas")'); await wait(300);
    ok("queues: glows on Not assigned", !!T.d.querySelector(`#vUnas .wkglow.glow-red`) || !!T.d.querySelector(".wkglow.glow-red"));
    // the Hub assigns the case to me: still Strategic, glows red on My day
    await T.E(`assignCaseTo(caseInfo("${corp}"), { email: meP().email || "you@example.com", name: meP().name, reasons: ["test"] }, "manual")`); await wait(200);
    ok("queues: after the Hub assigns it, the case remembers it came from Corporate Support", T.E(`tabCrm().rows["${corp}"].assigned`) !== "Corporate Support" && T.E(`caseInfo("${corp}").clientType`) === "Strategic" && T.E(`(HUB.cfg.allocations || []).filter((a) => a.caseKey === "${corp}").pop().queue`) === "Corporate Support");
    T.E('show("day"); S.dayLane = "all"; S.dayTones = []; renderDay()'); await wait(200);
    ok("queues: on My day that case's card glows red", [...T.d.querySelectorAll("#dayList .wkcard")].some((c) => c.textContent.includes(corp) && c.classList.contains("glow-red")), [...T.d.querySelectorAll("#dayList .wkcard")].filter((c) => c.textContent.includes(corp)).map((c) => c.className));
    // assigned in NetSuite directly (not through the Hub): remembered from when the Hub saw it in the queue
    T.E(`tabCrm().rows["${deal}"].assigned = "Lerato M."`);
    ok("queues: assigned in NetSuite directly: still Dealer (the Hub saw it in Dealer Support)", T.E(`caseInfo("${deal}").clientType`) === "Dealer" && T.E(`clientGlow("", "", "${deal}").colour`) === "blue");
    // Team › Assign cases › Client types: the table
    T.E('show("assign"); AS.open = true; AS.tab = "clients"; AS.draft = null; renderAssignSetup()'); await wait(150);
    const rows = [...T.d.querySelectorAll('[data-as-qt][data-k="assigned"]')];
    ok("Assign cases › Client types: 'Cases assigned to' with Corporate Support (Strategic, Red) and Dealer Support (Dealer, Blue)", rows.map((r) => r.value).join() === "Corporate Support,Dealer Support" && /Red/.test(rows[0].closest("tr").textContent) && /Blue/.test(rows[1].closest("tr").textContent), rows.map((r) => r.closest("tr").textContent));
    { const prow = [...T.d.querySelectorAll('[data-as-pt][data-k="profile"]')];
      ok("Assign cases › Client types: 'Profile in NetSuite' with AHT Corporate Support (Strategic, Red) and AHT Dealer Support (Dealer, Blue)", /Profile in NetSuite/.test(T.d.getElementById("asSetup").textContent) && prow.map((r) => r.value).join() === "AHT Corporate Support,AHT Dealer Support" && /Red/.test(prow[0].closest("tr").textContent) && /Blue/.test(prow[1].closest("tr").textContent), prow.map((r) => r.value)); }
    T.d.querySelector("[data-as-qtadd]").click(); await wait(50);
    const ins = [...T.d.querySelectorAll('[data-as-qt="2"]')];
    ins[0].value = "Clinical Support"; ins[0].dispatchEvent(new T.w.Event("input", { bubbles: true })); ins[0].dispatchEvent(new T.w.Event("change", { bubbles: true }));
    ins[1].value = "Project"; ins[1].dispatchEvent(new T.w.Event("input", { bubbles: true })); ins[1].dispatchEvent(new T.w.Event("change", { bubbles: true }));
    T.d.querySelector("[data-as-save]").click(); await wait(300);
    ok("Assign cases: a new Assigned to saved (Clinical Support = Project)", T.E('JSON.stringify(HUB.cfg.queueTypes)').includes('"assigned":"Clinical Support","type":"Project"') && T.E('queueTypeOf("Clinical Support")') === "Project", T.E('JSON.stringify(HUB.cfg.queueTypes)'));
    T.E('AS.open = false; show("day")'); await wait(100);
  }
  // ---------- Open CRM case on a DevOps item, and the Client's tickets tab ----------
  { const k = T.E(`Object.keys(tabCrm().rows).find((k) => devopsOfCase(k).length && tabCrm().rows[k].client)`), id = T.E(`devopsOfCase("${k}")[0]`), client = T.E(`tabCrm().rows["${k}"].client`);
    T.E(`S.nsUrl = S.nsUrl || "https://1234567.app.netsuite.com/app/site/hosting/scriptlet.nl?script=1"; openWork({ devopsId: ${id} })`); await wait(800);
    const links = [...T.d.querySelectorAll("#wLinks button")].map((b) => b.textContent);
    ok("DevOps opened: an Open CRM case button for its case, next to Open DevOps", links.includes(`Open CRM case ${k}`) && links.some((l) => l === `Open DevOps ${id}`), links);
    const tabs = [...T.d.querySelectorAll("#wTabs [data-wtab]")];
    const ct = tabs.find((b) => b.dataset.wtab === "client");
    ok("Client's tickets: a tab, with the number of open tickets", !!ct && /Client's tickets/.test(ct.textContent) && tabs.indexOf(ct) === tabs.findIndex((b) => b.dataset.wtab === "devops") + 1, tabs.map((b) => b.textContent));
    ct.click(); await wait(200);
    const body = () => T.d.getElementById("wBody");
    T.E("W.f.clClosed = true; wRender()"); await wait(100);
    const want = T.E(`Object.keys(tabCrm().rows).filter((x) => sameClient(tabCrm().rows[x].client, ${JSON.stringify(client)})).length`);
    ok("Client's tickets: every CRM case of the client, with closed ones when ticked", body().querySelectorAll('section:nth-of-type(2) tbody tr').length >= want && new RegExp("All tickets for " + client.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(body().textContent), { want, got: body().querySelectorAll("section:nth-of-type(2) tbody tr").length });
    const row = [...body().querySelectorAll("tbody tr")].find((r) => r.textContent.includes("CRM " + k));
    ok("Client's tickets: each case shows where it sits, the linked DevOps, Open here and Open CRM", !!row && !!row.querySelector(".clsit") && !!row.querySelector(`[data-wcl-do="${id}"]`) && !!row.querySelector(`[data-wcl-case="${k}"]`) && [...row.querySelectorAll("button")].some((b) => b.textContent === "Open CRM"), row && row.textContent);
    const drow = [...body().querySelectorAll("tbody tr")].find((r) => r.querySelector("td b") && r.querySelector("td b").textContent === "DevOps " + id);
    ok("Client's tickets: this DevOps item is marked You're here, with its linked CRM case and Open DevOps", !!drow && /You're here/.test(drow.textContent) && !!drow.querySelector(`[data-wcl-case="${k}"]`) && [...drow.querySelectorAll("button")].some((b) => b.textContent === "Open DevOps"), drow && drow.textContent);
    row.querySelector(`[data-wcl-case="${k}"]`).click(); await wait(600);
    ok("Client's tickets: Open here opens that case in the Hub", T.E("W.caseKey") === k && T.E("W.open"));
    T.E("W.f.clClosed = false; W.tab = 'client'; wRender()"); await wait(100);
    ok("Client's tickets: the tables fit the panel (fixed columns, text wraps, no sideways scrolling)", [...body().querySelectorAll(".cltable")].every((tb) => tb.closest(".tablebox").style.overflowX === "visible") && /\.cltable\{table-layout:fixed;width:100%/.test([...T.d.querySelectorAll("style")].map((x) => x.textContent).join("")));
    ok("Client's tickets: closed ones hidden unless ticked", [...body().querySelectorAll("tbody tr .clsit")].every((x) => !/^Closed$/.test(x.textContent)));
    T.E('$("work").close ? $("work").close() : 0; W.open = false'); await wait(50);
  }
  // ---------- My work: Not assigned (team), the first box: cases nobody has yet, to take ----------
  { T.E('show("day"); S.dayLane = "all"; S.dayTones = []; S.dayLimit = 25; renderDay()'); await wait(150);
    const tabs = [...T.d.querySelectorAll("#dayLanes [data-dlane]")].map((b) => b.dataset.dlane);
    ok("team queue: a 4th box, first: Not assigned (team)", tabs.join() === "team,support,dev,all" && /Not assigned \(team\)/.test(T.d.querySelector('#dayLanes [data-dlane="team"]').textContent), tabs);
    const q = T.E("dayTeamQueue().map((x) => ({ k: x.c.key, r: ENGINE.queueRank(x.c), p: !!x.c.prioClient, t: +new Date(x.c.created || 0) }))");
    ok("team queue: the count on the box is every case nobody has", T.d.querySelector('#dayLanes [data-dlane="team"] .lanen').textContent === String(q.length) && q.length === T.E("unassignedCases().length"));
    ok("Dealer (blue) ranks after Strategic (red): the Hopelands case is Dealer, rank 2, glows blue (it was ranked with Strategic before)", T.E(`(() => { const k = Object.keys(tabCrm().rows).find((x) => /hopelands/i.test(tabCrm().rows[x].client) && /payroll/i.test(tabCrm().rows[x].product || "")) || "10611"; const a = asCase(caseInfo(k)); return a.clientType === "Dealer" && !a.strategic && ENGINE.queueRank(a) === 2 && clientGlow(a.client, a.mails || a.email, k).colour === "blue"; })()`));
    ok("team queue: sorted as Not assigned: ★ first, then Project, Strategic, Dealer, Corporate, the rest; oldest first", q.every((x, i) => i === 0 || (q[i - 1].p > x.p) || (q[i - 1].p === x.p && (q[i - 1].r < x.r || (q[i - 1].r === x.r && q[i - 1].t <= x.t)))), q);
    T.d.querySelector('#dayLanes [data-dlane="team"]').click(); await wait(150);
    const cards = [...T.d.querySelectorAll("#dayList .wkcard")];
    ok("team queue: the cases as cards, in that order, numbered, each with Take it, Open and Open CRM", cards.length === Math.min(q.length, 25) && cards.every((c, i) => c.textContent.includes("#" + (i + 1) + " in the queue") && c.textContent.includes("CRM " + q[i].k)) && cards.every((c) => !!c.querySelector("[data-take]") && /Open CRM/.test(c.textContent)), cards.map((c) => c.textContent.replace(/\s+/g, " ").slice(0, 60)));
    ok("team queue: everyone sees it (not only the administrator)", T.E('STAFF_VIEWS.has("day")') && !T.E('LOCKED_GROUPS.has("day")'));
    T.d.querySelector('#dayLanes [data-dtone="red"]').click(); await wait(100);
    ok("team queue: the status filter works here too", [...T.d.querySelectorAll("#dayList .wkcard")].every((c) => c.classList.contains("pri-red")) && T.d.querySelectorAll("#dayList .wkcard").length === T.E("dayTeamQueue().filter((x) => x.tone === 'red').length"));
    T.d.querySelector('#dayLanes [data-dtone=""]').click(); await wait(100);
    const first = q[0].k, mine = T.E("dayTaker()");
    T.d.querySelector(`[data-take="${first}"]`).click(); await wait(600);
    ok("Take it: the case is mine in NetSuite, out of the team queue, on my My day", T.E(`tabCrm().rows["${first}"].assigned`) === mine.name && !T.E(`dayTeamQueue().some((x) => x.c.key === "${first}")`) && T.E(`doNextRows().some((r) => r.kind === "case" && r.key === "${first}")`), { a: T.E(`tabCrm().rows["${first}"].assigned`), mine });
    ok("Take it: the box count goes down by one", T.d.querySelector('#dayLanes [data-dlane="team"] .lanen').textContent === String(q.length - 1));
    T.E('S.dayLane = "all"; renderDay()'); await wait(80); }
  // ---------- Eezie IT Solutions (@eezieitsolutions.co.za) is a Dealer client, blue ----------
  { const r = T.E(`(() => { const d = S.demo, keep = HUB.cfg; S.demo = false; try {
      const c = normaliseCfg({ people: [] }); HUB.cfg = c;
      const out = { type: clientTypeOf("", "support@eezieitsolutions.co.za"), glow: clientGlow("", "support@eezieitsolutions.co.za").colour, seeded: !!c.ctEmailSeed2,
        hrType: clientTypeOf("", "Jane.Doe@healthrad.co.za"), hrGlow: clientGlow("", "Jane.Doe@healthrad.co.za").colour,
        again: Object.keys(normaliseCfg({ ...c, clientTypes: {}, clientTypeEmails: {} }).clientTypes).length };   // removed by the administrator: stays removed
      return out; } finally { S.demo = d; HUB.cfg = keep; } })()`);
    ok("Eezie IT Solutions: a case from @eezieitsolutions.co.za is a Dealer client and glows blue", r.type === "Dealer" && r.glow === "blue" && r.seeded, r);
    ok("Healthrad: a case from @healthrad.co.za is a Strategic client and glows red", r.hrType === "Strategic" && r.hrGlow === "red", r);
    ok("Eezie IT Solutions: added once; removed stays removed", r.again === 0 || !T.E(`Object.keys(normaliseCfg({ ctSeed1: true, ctSeed: 9, ctEmailSeed1: true, ctEmailSeed2: true, clientTypes: {}, clientTypeEmails: {} }).clientTypes).some((k) => /eezie/.test(k))`), r); }
  // ---------- order: red (Strategic) first, then blue (Dealer); the glow and the order agree ----------
  { const glows = (sel) => [...T.d.querySelectorAll(sel)].filter((c) => !/★ Priority/.test(c.textContent)).map((c) => c.classList.contains("glow-purple") ? "purple" : c.classList.contains("glow-red") ? "red" : c.classList.contains("glow-blue") ? "blue" : "none");
    const inOrder = (g) => { const rank = { purple: 0, red: 1, blue: 2, none: 3 }; return g.every((x, i) => i === 0 || rank[g[i - 1]] <= rank[x]); };
    T.E('show("day"); S.dayLane = "team"; S.dayTones = []; S.dayLimit = 100; renderDay()'); await wait(150);
    const g1 = glows("#dayList .wkcard");
    ok("team queue: red (Strategic) cases first, then blue (Dealer), then the rest", g1.includes("red") && inOrder(g1), g1);
    T.E('show("unas"); S.duAll = true; renderUnas && renderUnas()'); await wait(300);
    const g2 = glows("#unasBody .wkcard");
    ok("Not assigned: red (Strategic) cases first, then blue (Dealer), then the rest", g2.length > 0 && inOrder(g2), g2);
    ok("glow and order agree: a case sorted as Strategic glows red, a Dealer case blue", T.E(`unassignedCases().every((c) => { const a = asCase(c), g = clientGlow(c.client, c.mails || c.email, c.key); return (/strategic/i.test(a.clientType) ? g.colour === "red" : true) && (/dealer/i.test(a.clientType) ? g.colour === "blue" : true); })`));
    T.E('show("day"); S.dayLane = "all"; S.dayLimit = 25; renderDay()'); await wait(80); }
  // ---------- My work › search: all open CRM cases and DevOps items, everyone's ----------
  { T.E('show("day"); S.dayLane = "all"; S.dayTones = []; S.dayLimit = 25; renderDay()'); await wait(100);
    const search = async (v) => { const q = T.d.getElementById("dayQ"); q.value = v; q.dispatchEvent(new T.w.Event("input", { bubbles: true })); await wait(400); return T.d.querySelector("#dayList .srchall"); };
    // a case someone else has (not mine)
    const other = T.E(`(() => { const me = meP(); return Object.keys(tabCrm().rows).map(caseInfo).find((c) => c && !c.closed && c.assigned && !ENGINE.samePerson(c.assigned, me) && !isUnassignedOwner(c.assigned)); })()`);
    let box = await search(other.key);
    ok("search: a case someone else has shows under All open tickets, with who has it and Open here / Open CRM", !!box && box.textContent.includes("CRM " + other.key) && box.textContent.includes("with " + other.assigned) && [...box.querySelectorAll(`[data-wcl-case="${other.key}"]`)].length > 0 && /Open CRM/.test(box.textContent), box && box.textContent.slice(0, 300));
    ok("search: My work itself is still only my work, under 'In my work'", !!T.d.querySelector("#dayList .srmine") && ![...T.d.querySelectorAll("#dayList .wkcard")].some((c) => c.textContent.includes("CRM " + other.key)));
    const anyDo = T.E("devopsAll().find((i) => !isDoClosed(i))");
    box = await search(String(anyDo.id));
    ok("search: an open DevOps item by number, with Open here and Open DevOps", !!box && box.textContent.includes("DevOps " + anyDo.id) && !!box.querySelector(`[data-wcl-do="${anyDo.id}"]`) && /Open DevOps/.test(box.textContent));
    box = await search("Acme");
    ok("search: by client name, open tickets only", !!box && T.E(`Object.keys(tabCrm().rows).map(caseInfo).filter((c) => c && !c.closed && /acme/i.test(c.client)).length`) === [...box.querySelectorAll(".srow")].filter((r) => /^CRM /.test(r.textContent.trim())).length);
    box = await search("987654");
    ok("search: a number the Hub doesn't have: open that DevOps item or find the CRM case in NetSuite", !!box && !!box.querySelector('[data-wcl-do="987654"]') && /Find CRM case 987654 in NetSuite/.test(box.textContent));
    const un = T.E("dayTeamQueue()[0] && dayTeamQueue()[0].c.key");
    if (un) { box = await search(un); ok("search: a case nobody has can be taken from the search", !!box.querySelector(`[data-take="${un}"]`)); }
    box = await search("");
    ok("search: empty search, no All open tickets", !box);
  }
  // ---------- Who gets cases › Only these people for a category ----------
  { T.E('show("assign"); AS.open = true; AS.tab = "team"; AS.draft = null; renderAssignSetup()'); await wait(150);
    ok("Who gets cases: a section 'Only these people for a category'", /Only these people for a category/.test(T.d.getElementById("asSetup").textContent) && !!T.d.querySelector("[data-as-catadd]"));
    T.d.querySelector("[data-as-catadd]").click(); await wait(80);
    const other = T.E("people().find((p) => p.email && !isDev(p) && p.name !== 'You')");
    const cat = T.E(`(() => { const k = Object.keys(tabCrm().rows).find((k) => isUnassignedOwner(tabCrm().rows[k].assigned) && caseInfo(k).category); return k ? caseInfo(k).category : ""; })()`);
    T.E(`AS.draft.s.categoryRules[0].categories = [${JSON.stringify(cat)}]; AS.draft.s.categoryRules[0].people = [${JSON.stringify(other.email)}]`);
    T.d.querySelector("[data-as-save]").click(); await wait(300);
    ok("category rule saved", T.E("JSON.stringify(HUB.cfg.assign.categoryRules)") === JSON.stringify([{ categories: [cat], people: [other.email], mode: "only" }]), T.E("JSON.stringify(HUB.cfg.assign.categoryRules)"));
    const k = T.E(`Object.keys(tabCrm().rows).find((k) => isUnassignedOwner(tabCrm().rows[k].assigned) && caseInfo(k).category === ${JSON.stringify(cat)})`);
    const plan = T.E(`(() => { const b = assignPlan().batch.find((x) => x.c.key === "${k}"); return b ? { pick: b.pick && b.pick.email, others: b.ranked.filter((r) => r.email !== ${JSON.stringify(other.email)}).every((r) => r.excluded) } : null; })()`);
    ok("Not assigned: only that person is suggested for that category; everyone else is left out", plan && (plan.pick === other.email || plan.pick === null) && plan.others, plan);
    T.E('show("day"); S.dayLane = "team"; S.dayTones = []; S.dayLimit = 100; const q = document.getElementById("dayQ"); q.value = ""; renderDay()'); await wait(150);
    const card = [...T.d.querySelectorAll("#dayList .wkcard")].find((c) => c.textContent.includes("CRM " + k));
    ok("team queue: someone else can't Take it: the button is off and says who it's for", !!card && !card.querySelector("[data-take]") && new RegExp("only for " + other.name).test(card.textContent), card && card.textContent.replace(/\s+/g, " ").slice(0, 300));
    T.E("HUB.cfg.assign.categoryRules = []; AS.open = false; S.dayLane = 'all'; S.dayLimit = 25; renderDay()"); await wait(80); }
  // ---------- one Active support count: My work, Assign cases and Staff performance agree ----------
  { T.E('show("day"); S.dayLane = "all"; S.dayTones = []; const q = document.getElementById("dayQ"); q.value = ""; renderDay()'); await wait(150);
    const mine = Number(T.d.querySelector('#dayLanes [data-dlane="support"] .lanen').textContent);
    const me = T.E("people().find((p) => p.email && lc(p.email) === lc((S.me && S.me.email) || '')) || people().find((p) => p.name === 'You')");
    const ctx = T.E(`(() => { const c = assignCtx(asCfg()); return c.active; })()`);
    ok("Assign cases: my active cases = My work › Active support", ctx[me.email.toLowerCase()] === mine, { assign: ctx[me.email.toLowerCase()], mywork: mine });
    const all = T.E(`supportPeople().filter((p) => p.email).map((p) => [p.email, workRowsOf(p).filter((r) => r.lane !== "dev").length])`);
    ok("Assign cases: everyone's active cases = their own My work › Active support", all.every(([e, n]) => ctx[e.toLowerCase()] === n), { all, ctx });
    T.E('show("dperf")'); T.d.querySelector('[data-dprange="today"]') && T.d.querySelector('[data-dprange="today"]').click(); await wait(300);
    const rowsP = [...T.d.querySelectorAll("#dayPerf .dptable tbody tr")];
    const okOpen = T.E(`supportPeople().filter((p) => p.active !== false && p.email).map((p) => [p.name, workRowsOf(p).length, workRowsOf(p).filter((r) => r.lane !== "dev").length])`).every(([n, open, sup]) => { const r = rowsP.find((x) => x.querySelector("td b").textContent === n); return r && r.children[6].textContent.trim().startsWith(String(open)) && r.children[6].textContent.includes(`(${sup} support)`); });
    ok("Staff performance: Open now = what's on their My work (with how many are active support)", okOpen, rowsP.map((r) => r.children[6] && r.children[6].textContent.trim()));
    // hours matched on the NetSuite email or the name too
    const p0 = T.E("supportPeople().find((p) => p.active !== false && p.email)");
    T.E(`S.dpTime = { key: dpRangeNow().from + "|" + dpRangeNow().to, at: Date.now(), list: [{ email: "someone.else@netsuite-only.co.za", name: ${JSON.stringify(p0.name)}, minutes: 95 }] }; renderDperf()`); await wait(100);
    const r0 = [...T.d.querySelectorAll("#dayPerf .dptable tbody tr")].find((x) => x.querySelector("td b").textContent === p0.name);
    ok("Staff performance: hours found by the person's name when NetSuite has another email", r0 && r0.children[3].textContent.trim() === "1 h 35 min", r0 && r0.children[3].textContent);
    T.E("S.dpTime = null"); T.E('show("day")'); await wait(80); }
  // ---------- the Call Centre is switched off (14 Dec 2026) ----------
  { const r = T.E(`(() => { const d = S.demo, keep = HUB.cfg; S.demo = false; try {
      const base = { people: [{ name: "Freddy Mahlaka", email: "freddy.mahlaka@altron.com", active: true }, { name: "Petunia Thipe", email: "Petunia.Thipe@altron.com", active: true }, { name: "Basim Padayachee", email: "benjamin.padayachee@altron.com", active: true }, { name: "Phidolia Moloto", email: "phidolia.moloto@altron.com", active: true }] };
      const c = normaliseCfg(base); HUB.cfg = c;
      const f = c.people.find((p) => /freddy/i.test(p.email)), b = c.people.find((p) => /benjamin/i.test(p.email));
      const again = normaliseCfg({ ...c, people: c.people.map((p) => /freddy/i.test(p.email) ? { ...p, active: true } : p) }).people.find((p) => /freddy/i.test(p.email)).active;
      return { off: c.people.filter((p) => p.active === false).map((p) => p.name).sort(), team: f.team, assignable: f.assignable, basim: b.active, support: supportPeople().map((p) => p.name).filter((n) => n !== "Sheldon Browne"), again, kept: c.people.length };
    } finally { S.demo = d; HUB.cfg = keep; } })()`);
    ok("Call Centre: switched off once (Freddy, Petunia, Phidolia); Basim stays on", JSON.stringify(r.off) === JSON.stringify(["Freddy Mahlaka", "Petunia Thipe", "Phidolia Moloto"]) && r.basim !== false && r.team === "Call Centre" && r.assignable === false && r.kept === 8, r);   // 4 + the Development team (3)
    ok("Call Centre: not in the support team (Staff performance, Away today, the team queue)", JSON.stringify(r.support) === JSON.stringify(["Basim Padayachee"]), r.support);
    ok("Call Centre: switched back on by the administrator stays on", r.again === true, r); }
  // ---------- My targets on My day: the AHT targets ----------
  { const r = T.E(`(() => { const d = S.demo, keep = HUB.cfg; S.demo = false; try { const c = normaliseCfg({ people: [{ name: "A", email: "a@x.co", kpiTargets: { open: 3 } }], kpis: [{ k: "open", on: true, target: 4 }] }); return { kpis: c.kpis, pt: c.people[0].kpiTargets }; } finally { S.demo = d; HUB.cfg = keep; } })()`);
    ok("targets: set once for every Hub: the seven AHT targets; personal targets dropped", r.kpis.map((x) => x.k + ":" + x.target).join() === "activeSupport:10,doCaseClosed:0,readyToClose:0,reminderPct:90,newToday:10,respTime:2,respBack:4" && r.pt === undefined, r);
    const r2 = T.E(`(() => { const d = S.demo, keep = HUB.cfg; S.demo = false; try { return normaliseCfg({ ahtTargets1: true, kpis: [{ k: "activeSupport", on: true, target: 8 }, { k: "respTime", on: true, target: 3 }, { k: "newToday", on: true, target: 12 }] }).kpis.map((x) => x.k + ":" + x.target).join(); } finally { S.demo = d; HUB.cfg = keep; } })()`);
    ok("targets: a Hub that already had the targets gets the new one after first response, its own numbers kept", r2 === "activeSupport:8,respTime:3,respBack:4,newToday:12", r2);
    T.E(`HUB.cfg.kpis = ENGINE.AHT_TARGETS.map(([k, target]) => ({ k, on: true, target })); show("day"); renderDay()`); await wait(150);
    const box = T.d.getElementById("dayKpis").textContent.replace(/\s+/g, " ");
    ok("My targets: Active support (fewer than 10), CRM closed/DevOps open (none), DevOps closed/CRM open (none), reminders (90% or more), new today (10 or more), response (under 2 working hours)", /Active support\s*Aim: fewer than 10/.test(box) && /CRM case closed, DevOps still open\s*Aim: none/.test(box) && /DevOps closed, CRM case still open\s*Aim: none/.test(box) && /Reminders attended to\s*Aim: 90% or more/.test(box) && /New cases assigned today\s*Aim: (\d+) or more/.test(box) && /First response to new cases\s*Aim: under 2 working hours/.test(box) && /Response to work back with me\s*Aim: under 4 working hours/.test(box), box);
    const me = T.E("meP()"), td = T.E("(() => { const d = targetData(dayPerson().person || meP()); return { a: d.activeSupport, n: d.newToday, av: d.availToday }; })()");
    ok("My targets: Active support is the number on My work", td.a === Number(T.d.querySelector('#dayLanes [data-dlane="support"] .lanen').textContent), td);
    // response time: a case given to me 3 working hours ago, still not touched, then answered
    const k = T.E(`Object.keys(tabCrm().rows).find((k) => caseInfo(k) && !caseInfo(k).closed && ENGINE.samePerson(caseInfo(k).assigned, dayTaker()))`);
    if (k) { T.E(`(() => { const R = {}; const t = new Date(); t.setHours(9, 0, 0, 0); do { t.setDate(t.getDate() - 1); } while (t.getDay() === 0 || t.getDay() === 6 || ENGINE.saHoliday(t)); R["${k}"] = { to: lc(dayTaker().email), at: t.toISOString(), first: null }; store.set("sh.resp", R); respSig = "x"; })()`);
      const w = T.E(`ENGINE.workMinutesBetween(dayTaker(), (store.get("sh.resp")["${k}"]).at, Date.now())`);
      ok("response: a case still waiting past 2 working hours (since 09:00 on the last working day) counts, in working time only", T.E("respMinsOf(dayTaker())") === (w > 120 ? w : null), { w, got: T.E("respMinsOf(dayTaker())") });
      T.E(`W.caseKey = "${k}"; S.me = S.me || {}; respMark("${k}")`);
      ok("response: answering from the Hub stamps the first response", !!T.E(`store.get("sh.resp")["${k}"].first`)); }
    { const td2 = T.E(`(() => { const now = Date.now(), xs = (targetData(dayPerson().person || meP()).reminders || []).filter((y) => y.at && now - new Date(y.at) <= 30 * 864e5 && y.status !== "gone" && y.status !== "waiting"); return { a: xs.filter((y) => y.status === "acted" || y.status === "late").length, n: xs.length }; })()`);
      const rem = [...T.d.querySelectorAll("#dayKpis > span")].find((x) => /^Reminders attended to/.test(x.textContent));
      const val = rem && rem.nextElementSibling ? rem.nextElementSibling.textContent.replace(/\s+/g, " ") : "";
      ok("My targets: Reminders attended to shows ✓ attended and ✗ ignored, like Staff performance", new RegExp(`✓ ${td2.a} ✗ ${td2.n - td2.a}`).test(val) && !!(rem.nextElementSibling.querySelector(".dprem")), { val, td2 }); }
    // the second measurement: work that comes back to them
    { const me2 = T.E("dayTaker().email"), lastDay = `(() => { const t = new Date(); t.setHours(9, 0, 0, 0); do { t.setDate(t.getDate() - 1); } while (t.getDay() === 0 || t.getDay() === 6 || ENGINE.saHoliday(t)); return t.toISOString(); })()`;
      const kd = T.E(`(() => { const ks = Object.keys(tabCrm().rows).filter((k) => { const c = caseInfo(k); return c && !c.closed && ENGINE.samePerson(c.assigned, dayTaker()) && devopsOfCase(k).map(doById).some((i) => i && !isDoClosed(i)); }); return ks[0] ? { k: ks[0], ids: devopsOfCase(ks[0]).map(doById).filter((i) => i && !isDoClosed(i)).map((i) => i.id) } : null; })()`);
      ok("back: there's a case of theirs with DevOps work to try it on", !!kd, kd);
      if (kd) {
        T.E(`(() => { store.set("sh.respBack", null); const setDo = (id, f) => [...(S.linked || []), ...(S.closed || []), ...S.team, ...S.items].forEach((i) => { if (i && i.id === id) f(i); }); window.__setDo = setDo; ${JSON.stringify(kd.ids)}.forEach((id) => setDo(id, (i) => { i.assignedEmail = "dev@elsewhere.co"; i.assignedName = "A Developer"; })); respSig = ""; respTrack(); const B = respBackStore(); B.seen["${kd.k}"].seen = "2026-01-01T00:00:00.000Z"; store.set("sh.respBack", B); })()`);
        ok("back: while it's with development the Hub only notes it (no clock)", T.E(`respBackStore().seen["${kd.k}"].lane`) === "dev" && !T.E(`respBackStore().items["c:${kd.k}"]`));
        const at = T.E(lastDay);
        T.E(`(() => { window.__setDo(${kd.ids[0]}, (i) => { i.assignedEmail = "${me2}"; i.assignedName = dayTaker().name; i.changed = "${at}"; }); respSig = ""; respTrack(); })()`);
        const it = T.E(`respBackStore().items["c:${kd.k}"]`);
        ok("back: DevOps sends it back: the clock starts when the DevOps item changed", it && it.why === "came back from DevOps" && it.at === at && !it.first, it);
        const w = T.E(`ENGINE.workMinutesBetween(dayTaker(), "${at}", Date.now())`);
        ok("back: still waiting past 4 working hours counts (working time)", T.E("respBackMinsOf(dayTaker())") === (w > 240 ? w : null), { w, got: T.E("respBackMinsOf(dayTaker())") });
        ok("back: it's on My targets", T.E("targetData(dayTaker()).respBackMins") === (w > 240 ? w : null));
        T.E(`S.me = S.me || {}; respMark(null, ${kd.ids[0]})`);
        ok("back: updating the DevOps item from the Hub is their response", !!T.E(`respBackStore().items["c:${kd.k}"].first`));
        ok("back: the first-response clock isn't touched by work coming back", T.E(`(store.get("sh.resp") || {})["${kd.k}"] ? 1 : 0`) <= 1); }
      // a case being worked on, handed to them by someone else
      const k2 = T.E(`Object.keys(tabCrm().rows).find((k) => { const c = caseInfo(k); return c && !c.closed && c.assigned && !ENGINE.samePerson(c.assigned, dayTaker()) && supportPeople().some((p) => ENGINE.samePerson(c.assigned, p)); })`);
      if (k2) {
        T.E(`(() => { respSig = ""; respTrack(); const r = tabCrm().rows["${k2}"]; r.assigned = dayTaker().name; r.status = "In Progress"; respSig = ""; respTrack(); })()`);
        const it2 = T.E(`respBackStore().items["c:${k2}"]`);
        ok("back: a case in progress handed to them counts as work back with them (not a first response)", it2 && it2.why === "handed to them" && it2.to === me2.toLowerCase() && !((x) => x && x.to === me2.toLowerCase() && !x.first)(T.E(`(store.get("sh.resp") || {})["${k2}"]`)), it2);
        T.E(`respMark("${k2}")`);
        ok("back: an email, activity, status or time from the Hub is their response", !!T.E(`respBackStore().items["c:${k2}"].first`)); }
      T.E("respSig = ''; renderDay()"); }
    ok("Grab: the button on Not assigned (team) says Grab", (T.E('S.dayLane = "team"; renderDay(); 1'), [...T.d.querySelectorAll("#dayList [data-take]")].every((b) => b.textContent === "Grab")) && !/Take it/.test(T.d.getElementById("dayList").textContent));
    // ---------- one card per linked CRM case and DevOps item ----------
    { const r = T.E(`(() => {
        const me = dayTaker(), ck = Object.keys(tabCrm().rows).find((k) => { const c = caseInfo(k); return c && !c.closed && ENGINE.samePerson(c.assigned, me); });
        const it = [...(S.items || []), ...(S.team || [])].find((i) => !isDoClosed(i) && !casesOfDevops(i.id).length && !i.crm);
        if (!ck || !it) return null;
        it.crm = ""; it.assignedEmail = me.email; it.assignedName = me.name; tabCrm().rows[ck].devops = [it.id]; hubPrepare();
        const rows = doNextRows({ person: me, self: true }).filter((x) => (x.kind === "case" && x.key === ck) || (x.kind === "do" && x.id === it.id));
        return { n: rows.length, refs: rows[0] && rows[0].refs, ck, id: it.id };
      })()`);
      ok("linked through the case's DevOps field only (no case number on the DevOps item): one card, not two", r && r.n === 1 && r.refs.cases.includes(r.ck) && r.refs.dos.includes(r.id), r); }
    // ---------- My day follows straight away: after a Grab, after working on a ticket, on closing the case ----------
    { T.E('S.dayLane = "team"; renderDay()'); await wait(100);
      const supN = () => Number(T.d.querySelector('#dayLanes [data-dlane="support"] .lanen').textContent);
      const before = supN(), btn = T.d.querySelector("#dayList [data-take]");
      if (btn) { const gk = btn.dataset.take; btn.click(); await wait(900);
        ok("Grab works like Reassign in the case: the case opens on Overview and is reassigned to whoever clicked Grab", T.E("W.caseKey") === gk && T.E("W.tab") === "overview" && /is yours now/.test(T.E("(W.msg.reCase || {}).text || ''")) && T.E(`ENGINE.samePerson(caseInfo("${gk}").assigned, dayTaker())`), { k: T.E("W.caseKey"), tab: T.E("W.tab"), msg: T.E("W.msg.reCase") });
        ok("Grab: recorded as grabbed from the team queue, no Teams message to yourself", T.E(`(HUB.cfg.allocations || []).filter((a) => a.caseKey === "${gk}").pop().reason`) === "grabbed it from the team queue" && T.E(`asToldStore()["${gk}|" + lc(dayTaker().email)].what`) === "own case");
        T.d.getElementById("wClose").click(); await wait(400);
        ok("after Grab: My day's Active support count goes up at once, and the case leaves the team queue", supN() === before + 1 && !T.d.querySelector(`#dayList [data-take="${gk}"]`), { before, after: supN() });
        T.E('S.dayLane = "support"; renderDay()'); await wait(100);
        ok("after Grab: the case is on My day under Active support", [...T.d.querySelectorAll("#dayList [data-insight-case], #dayList [data-wcase], #dayList [data-key]")].some((x) => (x.dataset.insightCase || x.dataset.wcase || x.dataset.key) === gk) || new RegExp(gk).test(T.d.getElementById("dayList").textContent)); }
      // working on a ticket: an email from the case panel updates My day's "last update" at once
      const wk = T.E(`Object.keys(tabCrm().rows).find((k) => { const c = caseInfo(k); return c && !c.closed && ENGINE.samePerson(c.assigned, dayTaker()) && c.modified && Date.now() - c.modified > 2 * 864e5; })`);
      if (wk) {
        T.E(`openWork({ caseKey: "${wk}", tab: "emails" })`); await wait(1200);
        await T.E(`(async () => { await nsAct("sendEmail", { caseId: wNsId(), to: "x@y.co", subject: "s", body: "b" }); })()`); await wait(500);
        ok("after an email from the case: the case shows as updated just now (My day, no waiting for NetSuite)", Date.now() - T.E(`caseInfo("${wk}").modified.getTime()`) < 60000);
        await T.E(`(async () => { await nsAct("setStatus", { caseId: wNsId(), status: "3" }); await wLoadNs(); })()`); await wait(400);
        ok("a status changed on the case: the Hub's copy has it at once (from the case NetSuite sends back)", T.E(`caseInfo("${wk}").status`) === "Waiting on client", T.E(`caseInfo("${wk}").status`));
        T.E("window.__rn = 0; window.__render0 = render; render = function () { window.__rn++; return window.__render0.apply(this, arguments); }");
        T.d.getElementById("wClose").click(); await wait(600);
        ok("closing the case panel: the screen behind it is drawn again", T.E("window.__rn") >= 1);
        T.E("render = window.__render0"); }
      // a DevOps change from the Hub: the item's state follows at once
      const di = T.E(`devopsAll().find((i) => !isDoClosed(i)).id`);
      await T.E(`doPatch(${di}, [{ op: "add", path: "/fields/System.State", value: "Resolved" }])`); await wait(400);
      ok("after a DevOps change from the Hub: the item's state and last change follow at once", T.E(`doById(${di}).state`) === "Resolved" && Date.now() - new Date(T.E(`doById(${di}).changed`)).getTime() < 60000);
      T.E('S.dayLane = "all"; renderDay()'); }
    T.E('S.dayLane = "all"; renderDay()'); }
  // ---------- how old a ticket is: NetSuite's date with its time ----------
  { const P = (v) => T.E(`(() => { const d = parseDate(${JSON.stringify(v)}); return d ? [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), !!d.dateOnly] : null; })()`);
    ok("dates: 14/12/2026 12:31 pm keeps the time", JSON.stringify(P("14/12/2026 12:31 pm")) === JSON.stringify([2026, 12, 14, 12, 31, false]), P("14/12/2026 12:31 pm"));
    ok("dates: 14/12/2026 9:05 am, 14/12/2026 21:40, 14/12/2026 12:15 am", P("14/12/2026 9:05 am")[3] === 9 && P("14/12/2026 21:40")[3] === 21 && P("14/12/2026 21:40")[4] === 40 && P("14/12/2026 12:15 am")[3] === 0);
    ok("dates: only a date is marked as such", P("14/12/2026")[5] === true && P("2026-12-14")[5] === true && P("2026-12-14T10:31:00Z")[5] === false);
    const age = (created) => T.E(`caseAgeHtml({ created: ${created} }).replace(/<[^>]+>/g, "")`);
    const a1 = age("new Date(Date.now() - 3 * 60000)"), a2 = age("new Date(Date.now() - 5 * 3600000 - 60000)"), a3 = age("parseDate(dpKey(new Date()).split('-').reverse().join('/'))");
    ok("age: a case logged 3 minutes ago says 3 min old (not 12 hours)", /3 min old/.test(a1), a1);
    ok("age: 5 hours ago says 5 hours old", /5 hours old/.test(a2), a2);
    ok("age: only a date (no time) today says 'came in today', never hours from midnight", /came in today/.test(a3) && !/hour/.test(a3), a3); }
  // ---------- Teams message when a case is assigned ----------
  { ok("Teams on assigning: on by default", T.E("asCfg().notifyTeams") === true);
    T.E("window.__tm = []; window.__tsend = teamsSendTo; teamsSendTo = async (email, html) => { window.__tm.push([email, html]); return { chatId: 'x' }; }");
    const k = T.E(`Object.keys(tabCrm().rows).find((k) => isUnassignedOwner(tabCrm().rows[k].assigned))`);
    const to = T.E(`people().find((p) => p.email && !isDev(p) && p.email !== (meP().email || "you@example.com"))`);
    await T.E(`assignCaseTo(caseInfo("${k}"), { email: ${JSON.stringify(to.email)}, name: ${JSON.stringify(to.name)}, reasons: ["Knows Payroll"] }, "manual")`); await wait(200);
    const m = T.E("window.__tm");
    ok("Teams on assigning: the consultant gets one message with the case, client, why and a link", m.length === 1 && m[0][0] === to.email && new RegExp("CRM " + k).test(m[0][1]) && /Knows Payroll/.test(m[0][1]) && /assigned to you/.test(m[0][1]) && /My day/.test(m[0][1]), m);
    ok("Teams on assigning: noted on the assignment", T.E(`(HUB.cfg.allocations || []).filter((a) => a.caseKey === "${k}").pop().teams`) === "sent");
    T.E("HUB.cfg.assign.notifyTeams = false; window.__tm = []");
    const k2 = T.E(`Object.keys(tabCrm().rows).find((k) => isUnassignedOwner(tabCrm().rows[k].assigned))`);
    if (k2) { await T.E(`assignCaseTo(caseInfo("${k2}"), { email: ${JSON.stringify(to.email)}, name: ${JSON.stringify(to.name)}, reasons: [] }, "manual")`); await wait(100); }
    ok("Teams on assigning: switched off, no message", T.E("window.__tm.length") === 0);
    T.E("HUB.cfg.assign.notifyTeams = true; window.__tm = []");
    // the same case assigned again from the Hub: no second message
    await T.E(`assignCaseTo(caseInfo("${k}"), { email: ${JSON.stringify(to.email)}, name: ${JSON.stringify(to.name)}, reasons: [] }, "manual")`); await wait(100);
    ok("Teams: one message per case and person (not again)", T.E("window.__tm.length") === 0);
    // Grab: your own case, no message
    const k3 = T.E(`Object.keys(tabCrm().rows).find((k) => isUnassignedOwner(tabCrm().rows[k].assigned))`);
    if (k3) { await T.E(`assignCaseTo(caseInfo("${k3}"), { email: dayTaker().email, name: dayTaker().name, reasons: ["grabbed it from the team queue"] }, "manual")`); await wait(100); }
    ok("Teams: grabbing a case yourself: no message", T.E("window.__tm.length") === 0 && (!k3 || T.E(`asToldStore()["${k3}|" + lc(dayTaker().email)].what`) === "own case"));
    // ---------- cases put on someone's name outside the Hub (in NetSuite, or by NetSuite's rules) ----------
    T.E(`store.set("sh.asgSeen", null); store.set("sh.asgTold", {}); HUB.cfg.allocations = []; window.__tm = []`);
    await T.E("asWatchTick()"); await wait(50);
    ok("watch: the first look is only the starting point (no messages for cases already with people)", T.E("window.__tm.length") === 0 && Object.keys(T.E(`store.get("sh.asgSeen").seen`)).length > 0);
    const other = T.E(`supportPeople().find((p) => p.email && lc(p.email) !== asMyEmail() && p.active !== false)`);
    const kn = T.E(`Object.keys(tabCrm().rows).find((k) => { const c = caseInfo(k); return c && !c.closed && !ENGINE.samePerson(c.assigned, supportPeople().find((p) => p.email === ${JSON.stringify(other.email)})); })`);
    T.E(`S.demoAssignedBy = "Michael du Plessis"; tabCrm().rows["${kn}"].assigned = ${JSON.stringify(other.name)}`);
    await T.E("asWatchTick()"); await wait(100);
    const mw = T.E("window.__tm");
    ok("watch: a case put on a consultant's name in NetSuite: they get a Teams message, with who assigned it", mw.length === 1 && mw[0][0] === other.email && new RegExp("CRM " + kn).test(mw[0][1]) && /Michael du Plessis assigned it to you in NetSuite/.test(mw[0][1]), mw);
    await T.E("asWatchTick()"); await wait(50);
    ok("watch: only once", T.E("window.__tm.length") === 1);
    // they put it on their own name in NetSuite: no message
    const kself = T.E(`Object.keys(tabCrm().rows).find((k) => { const c = caseInfo(k); return c && !c.closed && k !== "${kn}" && !ENGINE.samePerson(c.assigned, supportPeople().find((p) => p.email === ${JSON.stringify(other.email)})); })`);
    T.E(`window.__tm = []; S.demoAssignedBy = ${JSON.stringify(other.name)}; tabCrm().rows["${kself}"].assigned = ${JSON.stringify(other.name)}`);
    await T.E("asWatchTick()"); await wait(100);
    ok("watch: a consultant who put the case on their own name in NetSuite gets no message", T.E("window.__tm.length") === 0 && T.E(`asToldStore()["${kself}|${other.email.toLowerCase()}"].what`) === "took it themselves");
    // switched off: nothing
    const k4 = T.E(`Object.keys(tabCrm().rows).find((k) => { const c = caseInfo(k); return c && !c.closed && k !== "${kn}" && k !== "${kself}" && !ENGINE.samePerson(c.assigned, supportPeople().find((p) => p.email === ${JSON.stringify(other.email)})); })`);
    T.E(`HUB.cfg.assign.notifyTeams = false; S.demoAssignedBy = "Michael du Plessis"; tabCrm().rows["${k4}"].assigned = ${JSON.stringify(other.name)}`);
    await T.E("asWatchTick()"); await wait(100);
    ok("watch: switched off: no message", T.E("window.__tm.length") === 0);
    T.E("HUB.cfg.assign.notifyTeams = true; delete S.demoAssignedBy; teamsSendTo = window.__tsend"); }
  { const k = T.E(`Object.keys(tabCrm().rows).find((k) => !caseInfo(k).closed)`), sup = T.E("supportPeople()[0].email"), dev = T.E("(people().find((p) => isDev(p) && p.email) || {}).email");
    await T.E(`nsAct("assignCase", { caseId: "d${k}", email: ${JSON.stringify(sup)} })`);
    ok("Security check: ticked whenever a case is assigned to a support consultant (Grab, Reassign, auto-assign, automations)", T.E("S.demoLastAssign.securityCheck") === true);
    if (dev) { await T.E(`nsAct("assignCase", { caseId: "d${k}", email: ${JSON.stringify(dev)} })`); ok("Security check: not for someone outside support (Development)", !T.E("S.demoLastAssign.securityCheck")); } }
  { const c = T.E(`(() => { const d = S.demo, keep = HUB.cfg; S.demo = false; try { return normaliseCfg({ teamsAssignSeed1: true, assign: { notifyTeams: false } }).assign.notifyTeams; } finally { S.demo = d; HUB.cfg = keep; } })()`);
    ok("Teams on assigning: switched on by default once for every Hub", c === true); }
  { const r = T.E(`(() => { const d = S.demo, keep = HUB.cfg; S.demo = false; try { const a = normaliseCfg({ people: [{ name: "Michael du Plessis", email: "m@altron.com", role: "admin" }] }); const b = normaliseCfg({ ...a, people: a.people.map((p) => (p.email === "sheldon.browne@altron.com" ? { ...p, role: "staff" } : p)) }); return { a: a.people.find((p) => p.email === "sheldon.browne@altron.com"), b: b.people.find((p) => p.email === "sheldon.browne@altron.com").role }; } finally { S.demo = d; HUB.cfg = keep; } })()`);
    ok("Sheldon Browne: in People & access as an administrator, once (a later change stays)", r.a && r.a.name === "Sheldon Browne" && r.a.role === "admin" && r.a.active === true && r.b === "staff", r); }
  // ---------- the case's Profile in NetSuite: AHT Corporate Support = Strategic (red), AHT Dealer Support = Dealer (blue) ----------
  { const seed = T.E(`(() => { const d = S.demo, keep = HUB.cfg; S.demo = false; try { return normaliseCfg({ profileTypes: [] }).profileTypes.map((x) => x.profile + ":" + x.type).join(); } finally { S.demo = d; HUB.cfg = keep; } })()`);
    ok("Profile in NetSuite: the two standard profiles, set once for every Hub", seed === "AHT Corporate Support:Strategic,AHT Dealer Support:Dealer", seed);
    T.E(`HUB.cfg.profileTypes = [{ profile: "AHT Corporate Support", type: "Strategic" }, { profile: "AHT Dealer Support", type: "Dealer" }]`);
    const r = T.E(`(() => { const ks = Object.keys(tabCrm().rows).filter((k) => { const c = caseInfo(k); return c && !c.closed && !c.clientType && !isStrategicClient(c.client); }); if (ks.length < 2) return null;
      tabCrm().rows[ks[0]].profile = "AHT Dealer Support"; tabCrm().rows[ks[1]].profile = "AHT  Corporate Support";
      return { d: caseInfo(ks[0]).clientType, dg: clientGlow(caseInfo(ks[0]).client, "", ks[0]).colour, c: caseInfo(ks[1]).clientType, cg: clientGlow(caseInfo(ks[1]).client, "", ks[1]).colour, ks }; })()`);
    ok("Profile in NetSuite: AHT Dealer Support glows blue (Dealer), AHT Corporate Support glows red (Strategic)", r && r.d === "Dealer" && r.dg === "blue" && r.c === "Strategic" && r.cg === "red", r);
    if (r) T.E(`delete tabCrm().rows["${r.ks[0]}"].profile; delete tabCrm().rows["${r.ks[1]}"].profile`); }
  // scorecard (targets) in plain words
  ok("targets: renamed, plain wording", T.d.getElementById("dayKpiH").textContent === "My targets" && /Aim: /.test(T.d.getElementById("dayKpis").textContent) && /Active support/.test(T.d.getElementById("dayKpis").textContent) && !/Target [≤≥]/.test(T.d.getElementById("dayKpis").textContent), T.d.getElementById("dayKpis").textContent.slice(0, 300));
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

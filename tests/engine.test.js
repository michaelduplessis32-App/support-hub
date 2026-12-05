// Unit tests for src/engine.js (run: node tests/engine.test.js)
const E = require("../src/engine.js");
let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) pass++; else { fail++; console.log("FAIL", name, info || ""); } };
const NOW = new Date("2026-12-07T10:00:00Z").getTime();

// --- samePerson / onLeave
ok("same person by initial", E.samePerson("Lerato Mokoena", { name: "Lerato M.", email: "l@x" }));
ok("same person by email", E.samePerson("L@X", { name: "Lerato M.", email: "l@x" }));
ok("different surname", !E.samePerson("Lerato Smith", { name: "Lerato Mokoena", email: "l@x" }));
ok("different first name", !E.samePerson("Thabo M.", { name: "Lerato M.", email: "l@x" }));
ok("on leave in range", E.onLeave({ leaveFrom: "2026-12-01", leaveTo: "2026-12-10" }, NOW));
ok("not on leave after range", !E.onLeave({ leaveFrom: "2026-11-01", leaveTo: "2026-11-10" }, NOW));
ok("leave flag", E.onLeave({ leave: true }, NOW));

// --- assignment
const people = [
  { email: "petunia@x", name: "Petunia T.", max: 10, products: ["Payroll"], clientTypes: ["Dealer"], strategic: false },
  { email: "nomsa@x", name: "Nomsa D.", max: 8, products: ["Finance Cloud"], clientTypes: ["Corporate"], strategic: true },
  { email: "sipho@x", name: "Sipho N.", max: 10, products: ["Procure", "Payroll"], strategic: false },
  { email: "away@x", name: "Away P.", max: 10, products: ["Payroll"], leaveFrom: "2026-12-01", leaveTo: "2026-12-31" },
  { email: "off@x", name: "Off Q.", max: 10, products: ["Payroll"], active: false },
];
let r = E.scoreCandidates({ client: "Hopelands", product: "Payroll" }, people, { load: { "petunia@x": 2, "sipho@x": 9 }, now: NOW });
ok("payroll case goes to the payroll person with room", r[0].email === "petunia@x", JSON.stringify(r.map((x) => [x.email, x.score])));
ok("person on leave excluded", r.find((x) => x.email === "away@x").excluded && r.find((x) => x.email === "away@x").why === "On leave");
ok("inactive person not considered", !r.some((x) => x.email === "off@x"));
ok("reasons in plain language", r[0].reasons.includes("Knows Payroll") && r[0].reasons.some((s) => /Has room/.test(s)));
r = E.scoreCandidates({ client: "Clover", product: "Finance Cloud" }, people, { load: {}, isStrategic: (c) => c === "Clover", now: NOW });
ok("strategic client goes to strategic person", r[0].email === "nomsa@x" && r[0].reasons.includes("Handles strategic clients"));
r = E.scoreCandidates({ client: "X", product: "Payroll" }, people, { load: { "petunia@x": 10, "sipho@x": 3 }, now: NOW });
ok("full person excluded when others have room", r.find((x) => x.email === "petunia@x").excluded && r[0].email === "sipho@x");
r = E.scoreCandidates({ client: "X", product: "Payroll" }, people.slice(0, 1), { load: { "petunia@x": 12 }, now: NOW });
ok("if everyone is full, still suggest someone", !r[0].excluded);
r = E.scoreCandidates({ client: "Kgosi", product: "Procure" }, people, { load: {}, clientHistory: { "nomsa@x": ["Kgosi"] }, now: NOW });
ok("product beats continuity", r[0].email === "sipho@x");
r = E.scoreCandidates({ client: "Y", product: "Unknown" }, people, { load: {}, today: { "petunia@x": 3 }, now: NOW });
ok("round robin spreads equal candidates", r[0].email !== "petunia@x");

// --- links
const L = E.linkCheck(
  [{ id: 2001, crm: "10500" }, { id: 2002, crm: "" }, { id: 2003, crm: "10600" }, { id: 2004, crm: "10700" }],
  { "10500": { devops: [2001] }, "10501": { devops: [2002] }, "10502": { devops: [2003] }, "10700": { devops: [] } });
ok("link from both systems", [...L.byCase.get("10500").get(2001).from].sort().join() === "DevOps,NetSuite");
ok("reverse map", L.byDevops.get(2003).has("10600") && L.byDevops.get(2003).has("10502"));
ok("conflict found", L.problems.some((p) => p.kind === "conflict" && p.caseKey === "10502" && p.devopsId === 2003));
ok("missing case nr on DevOps found", L.problems.some((p) => p.kind === "missingOnDevops" && p.devopsId === 2002));
ok("missing on NetSuite case found", L.problems.some((p) => p.kind === "missingOnCase" && p.caseKey === "10700"));
ok("no problem for a matching link", !L.problems.some((p) => p.caseKey === "10500"));

// --- KPIs
const day = (n) => new Date(NOW - n * 86400000).toISOString();
const k = E.computeKpis({
  devops: [{ closed: false, due: day(2), changed: day(1) }, { closed: false, changed: day(10) }, { closed: true }],
  cases: [{ closed: false, created: day(30), modified: day(1), readyToClose: true }, { closed: false, created: day(10), modified: day(8) }, { closed: true, closedAt: day(2) }, { closed: true, closedAt: day(20) }],
  reminders: [{ status: "acted", at: day(3) }, { status: "late", at: day(4) }, { status: "ignored", at: day(5) }, { status: "waiting", at: day(0) }, { status: "acted", at: day(60) }],
}, { max: 4 }, { updateDays: 3, closePerWeek: 2 }, NOW);
ok("open count", k.values.open === 4);
ok("overdue", k.values.overdue === 1);
ok("stale (DevOps + case)", k.values.stale === 2);
ok("ready to close", k.values.readyToClose === 1);
ok("closed this week", k.values.closedWeek === 1);
ok("average age", k.values.avgAge === 20);
ok("reminder % (waiting not counted, old ignored)", k.values.reminderPct === 67, k.values.reminderPct);
ok("open at max is a warning", k.rows.find((x) => x.k === "open").status === "warn");
ok("overall status", ["Off track", "Needs attention", "On track"].includes(k.overall) && k.overall === "Needs attention", k.overall);
const k2 = E.computeKpis({ devops: [], cases: [], reminders: [] }, { max: 10 }, {}, NOW);
ok("no data is not a failure", k2.rows.find((x) => x.k === "avgAge").status === "none" && k2.overall !== "Off track");

// --- summary
const s1 = E.summarise({ closed: false, created: day(12), modified: day(1) }, [{ id: 2201, state: "Closed", closed: true }], [{ at: day(9), source: "NetSuite", kind: "message-out" }], NOW);
ok("ready to close advice", /close the case/.test(s1.next));
const s2 = E.summarise({ closed: false, created: day(20) }, [{ id: 2245, state: "Active", closed: false, changed: day(1), assignedName: "Dev A" }], [{ at: day(10), source: "NetSuite", kind: "message-out" }, { at: day(2), source: "NetSuite", kind: "message-in" }], NOW);
ok("client waiting for reply", /Reply to the client/.test(s2.next) && s2.lines.some((l) => /hasn't had a reply/.test(l.text)));
const s3 = E.summarise({ closed: false, created: day(20) }, [{ id: 2245, state: "Active", closed: false, changed: day(1) }], [{ at: day(12), source: "NetSuite", kind: "message-out" }], NOW);
ok("progress update advice", /progress update/.test(s3.next));
const s4 = E.summarise({ closed: true, created: day(20) }, [{ id: 2273, state: "Active", closed: false }], [], NOW);
ok("closed case with open DevOps", /still open/.test(s4.next));

// --- schedule
const at = (h) => new Date(NOW + h * 3600000).toISOString();
const A = [
  { id: 1, when: at(-3), remind: 15 }, { id: 2, when: at(1), remind: 60 }, { id: 3, when: at(26), remind: 0 },
  { id: 4, when: at(24 * 4), remind: 1440 }, { id: 5, when: at(24 * 20), remind: -1 }, { id: 6, when: at(-30), done: true, remind: 0 },
];
const G = E.schedGroups(A, NOW, true);
ok("schedule: overdue", G.Overdue.map((a) => a.id).join() === "1");
ok("schedule: today", G.Today.map((a) => a.id).join() === "2" || G.Tomorrow.some((a) => a.id === 2));
ok("schedule: later", G.Later.map((a) => a.id).join() === "5");
ok("schedule: done listed only when asked", G.Done.length === 1 && E.schedGroups(A, NOW).Done.length === 0);
ok("reminder 60 min before", E.remindAt(A[1]) === new Date(A[1].when).getTime() - 3600000);
ok("no reminder when switched off", E.remindAt(A[4]) === null && E.remindAt(A[5]) === null);
const due = E.dueReminders(A, NOW).map((a) => a.id);
ok("due now: overdue one and the one an hour away (60 min before)", due.join() === "1,2", due.join());
ok("not shown twice", E.dueReminders([{ ...A[0], notifiedFor: A[0].when }], NOW).length === 0);
const snoozed = { ...A[0], snoozeUntil: at(0.25), notifiedFor: A[0].when };
ok("snooze delays the reminder", E.dueReminders([snoozed], NOW).length === 0 && E.dueReminders([snoozed], NOW + 20 * 60000).length === 1);

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);

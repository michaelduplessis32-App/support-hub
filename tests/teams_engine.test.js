// Unit tests for the automatic Teams reminder logic in src/engine.js (run: node tests/teams_engine.test.js)
const E = require("../src/engine.js");
let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) pass++; else { fail++; console.log("FAIL", name, info === undefined ? "" : JSON.stringify(info)); } };
const T = (s) => new Date(s).getTime();                     // local time strings
const MON = T("2026-12-07T10:00:00"), FRI = T("2026-12-11T16:00:00"), SAT = T("2026-12-12T10:00:00");

// --- working days
ok("Fri to Mon is 1 working day", E.workDaysBetween("2026-12-11T09:00:00", "2026-12-14T08:00:00") === 1);
ok("same day is 0", E.workDaysBetween("2026-12-07T08:00:00", "2026-12-07T17:00:00") === 0);
ok("Mon to Wed is 2", E.workDaysBetween("2026-12-07T09:00:00", "2026-12-09T09:00:00") === 2);
ok("add 2 working days from Thu = Mon", E.addWorkDays("2026-12-10T09:00:00", 2).getDay() === 1);

// --- schedule
const s = { days: [1, 2, 3, 4, 5], time: "09:00" };
ok("due at 10:00 on Monday", !!E.teamsSlotDue(s, null, MON));
ok("not due before the time", !E.teamsSlotDue(s, null, T("2026-12-07T08:59:00")));
ok("not due twice", !E.teamsSlotDue(s, "2026-12-07T09:00:05", MON));
ok("due again next day", !!E.teamsSlotDue(s, "2026-12-07T09:00:05", T("2026-12-08T09:01:00")));
ok("not on Saturday", !E.teamsSlotDue(s, null, SAT));
ok("missed day is not caught up the next morning before the time", !E.teamsSlotDue(s, "2026-12-04T09:00:00", T("2026-12-08T08:00:00")));
ok("next slot after Friday's send is Monday", E.teamsNextSlot(s, "2026-12-11T09:00:01", FRI).getDay() === 1);
ok("next slot today when not sent yet", E.teamsNextSlot(s, null, MON).getDate() === 7);
ok("next slot later today", E.teamsNextSlot({ days: [1], time: "15:30" }, null, MON).getHours() === 15);
ok("no days: no next slot", E.teamsNextSlot({ days: [], time: "09:00" }, null, MON) === null);

// --- picking
const items = [
  { key: "do:1", kind: "do", nr: "1", title: "Overdue one", overdueDays: 3, dueInDays: -3, idleDays: 1 },
  { key: "do:2", kind: "do", nr: "2", title: "Due tomorrow", overdueDays: 0, dueInDays: 1, idleDays: 0 },
  { key: "do:3", kind: "do", nr: "3", title: "Stale", overdueDays: 0, dueInDays: null, idleDays: 9 },
  { key: "do:4", kind: "do", nr: "4", title: "Fresh", overdueDays: 0, dueInDays: null, idleDays: 1 },
  { key: "do:5", kind: "do", nr: "5", title: "Case closed", overdueDays: 4, closeDo: true, caseNr: "10440", idleDays: 1 },
  { key: "case:10500", kind: "case", nr: "10500", title: "Ready", closeCase: true, devopsNrs: ["2001"], idleDays: 1 },
  { key: "case:10501", kind: "case", nr: "10501", title: "Quiet case", idleDays: 12 },
];
let r = E.pickReminders(items, {}, [], MON);
const kinds = Object.fromEntries(r.send.map((x) => [x.key, x.reasonKind]));
ok("overdue picked", kinds["do:1"] === "overdue");
ok("due soon picked", kinds["do:2"] === "dueSoon");
ok("stale picked", kinds["do:3"] === "staleDo");
ok("fresh item left out", !kinds["do:4"]);
ok("close DevOps beats overdue", kinds["do:5"] === "closeDo");
ok("close case picked", kinds["case:10500"] === "closeCase");
ok("quiet case picked", kinds["case:10501"] === "staleCase");
ok("'Please close' listed first", r.send[0].group === "Please close" && r.send[r.send.length - 1].group === "No recent update");
ok("reason text", /Overdue by 3 days/.test(r.send.find((x) => x.key === "do:1").reason));

r = E.pickReminders(items, { on: { overdue: false, dueSoon: false, staleDo: false, staleCase: false, closeDo: false, closeCase: false } }, [], MON);
ok("all switched off: nothing", r.send.length === 0);
r = E.pickReminders(items, { on: { overdue: false } }, [], MON);
ok("overdue off: item 1 not sent", !r.send.some((x) => x.key === "do:1"));
r = E.pickReminders(items, { staleDays: 10 }, [], MON);
ok("stale threshold respected", !r.send.some((x) => x.key === "do:3"));

// repeat interval
r = E.pickReminders(items, { repeatDays: 2 }, [{ key: "do:1", at: "2026-12-04T09:00:00" }], MON);
ok("reminded last Friday, 2 working days: held", r.held.some((x) => x.key === "do:1" && /Next reminder from/.test(x.why)), r.held);
r = E.pickReminders(items, { repeatDays: 1 }, [{ key: "do:1", at: "2026-12-04T09:00:00" }], MON);
ok("1 working day: sent again on Monday", r.send.some((x) => x.key === "do:1"));
r = E.pickReminders(items, { repeatDays: 1 }, [{ key: "do:1", at: "2026-12-07T09:00:00" }], MON);
ok("never twice on the same day", r.held.some((x) => x.key === "do:1"));
// max per item
const many = [1, 2, 3].map((n) => ({ key: "do:1", at: new Date(MON - n * 3 * 86400000).toISOString() }));
r = E.pickReminders(items, { maxPerItem: 3, repeatDays: 1 }, many, MON);
ok("stops after max reminders", r.held.some((x) => x.key === "do:1" && /Follow up in person/.test(x.why)));
r = E.pickReminders(items, { maxPerItem: 0, repeatDays: 1 }, many, MON);
ok("0 = no limit", r.send.some((x) => x.key === "do:1"));
// pause
r = E.pickReminders(items, { skip: { "do:3": "2026-12-20T00:00:00" } }, [], MON);
ok("paused item held", r.held.some((x) => x.key === "do:3" && /Paused/.test(x.why)) && !r.send.some((x) => x.key === "do:3"));
r = E.pickReminders(items, { skip: { "do:3": "2026-12-01T00:00:00" } }, [], MON);
ok("expired pause ignored", r.send.some((x) => x.key === "do:3"));
// message limit
r = E.pickReminders(items, { maxItems: 2 }, [], MON);
ok("message limit", r.send.length === 2 && r.held.filter((x) => /Message limit/.test(x.why)).length === 4);

// --- message
r = E.pickReminders(items, {}, [], MON);
const withUrls = r.send.map((x) => ({ ...x, url: x.kind === "do" ? `https://dev.azure.com/o/p/_workitems/edit/${x.nr}` : "javascript:alert(1)" }));
const html = E.teamsMessage({ name: "Lerato Mokoena" }, withUrls, { senderName: "Michael" });
ok("greets by first name", html.startsWith("<p>Hi Lerato,</p>"));
ok("has groups in order", html.indexOf("Please close") < html.indexOf("Overdue") && html.indexOf("Overdue") < html.indexOf("No recent update"));
ok("DevOps link", html.includes('<a href="https://dev.azure.com/o/p/_workitems/edit/1">DevOps 1</a>'));
ok("unsafe link dropped", !html.includes("javascript:"));
ok("says who it's from", /Sent automatically by the AHT Support Hub for Michael/.test(html));
const evil = E.teamsMessage({ name: "<b>x" }, [{ ...withUrls[0], title: "<script>bad()</script>" }], { intro: "a<b>" });
ok("escapes text", !/<script>/.test(evil) && evil.includes("&lt;script&gt;") && evil.includes("a&lt;b&gt;"));

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);

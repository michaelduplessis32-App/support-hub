// Half-day leave, links from case descriptions (engine). run: node tests/leave_links.test.js
const E = require("../src/engine.js");
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) pass++; else { fail++; console.log("FAIL", n, i === undefined ? "" : JSON.stringify(i)); } };
const at = (h, m = 0, day = 10) => new Date(2026, 11, day, h, m).getTime();     // Thu 10 Dec 2026
const am = { email: "a@x", halfDays: [{ date: "2026-12-10", part: "am" }] }, pm = { email: "b@x", halfDays: [{ date: "2026-12-10", part: "pm" }] };
ok("morning off: away in the morning", E.onLeave(am, at(9)) && !E.onLeave(am, at(13, 5)));
ok("afternoon off: away from 13:00", !E.onLeave(pm, at(12, 59)) && E.onLeave(pm, at(13)) && E.onLeave(pm, at(16)));
ok("half day: only on that date", !E.onLeave(am, at(9, 0, 11)));
ok("both halves = the whole day", E.halfDayOn({ halfDays: [{ date: "2026-12-10", part: "am" }, { date: "2026-12-10", part: "pm" }] }, at(9)) === "day");
const s = { hoursPerDay: 6, meetingMinutes: 45 };
const full = E.finishPlan({ email: "c@x" }, 0, 5, s, [], at(8)), half = E.finishPlan(am, 0, 5, s, [], at(8));
ok("a half day off halves that day's case time: 5h of work doesn't fit in the afternoon", full.finish === "2026-12-10" && half.finish === "2026-12-11", [full, half]);
ok("afternoon off: what's left this morning", E.finishPlan(pm, 0, 2, s, [], at(8)).finish === "2026-12-10" && E.finishPlan(pm, 0, 4, s, [], at(8)).finish === "2026-12-11");
ok("a half day off doesn't count as leave coming up", E.finishPlan({ email: "d", halfDays: [{ date: "2026-12-11", part: "pm" }] }, 0, 1, s, [], at(8)).leaveSoon === null);
const P = [{ email: "a@x", name: "A", seniority: "Mid", halfDays: [{ date: "2026-12-10", part: "am" }] }, { email: "b@x", name: "B", seniority: "Mid" }];
const r = E.rankConsultants({ key: "1", subject: "x", created: new Date(at(8)).toISOString() }, P, {}, {}, at(9));
ok("no new cases during a half day off", r.ranked.find((x) => x.name === "A").excluded && /On leave/.test(r.ranked.find((x) => x.name === "A").why) && r.ranked[0].name === "B");
// links from the description
const L = E.linkCheck([{ id: 2201, crm: "" }, { id: 2301, crm: "" }], { "10440": { subject: "Payslips wrong", description: "Logged as DevOps 2201 last week.\nSee also 2301", devops: [] }, "10441": { subject: "DevOps 2301 follow-up", description: "DevOps 2301", devops: [] } });
const p1 = L.problems.find((p) => p.kind === "inSubject" && p.caseKey === "10440" && p.devopsId === 2201);
ok("description: a DevOps number found and linked", p1 && p1.sure && p1.where === "description" && /description names DevOps 2201/.test(p1.text) && L.byCase.get("10440").has(2201), L.problems);
const p2 = L.problems.find((p) => p.caseKey === "10440" && p.devopsId === 2301);
ok("description: a bare number is only a suggestion", p2 && !p2.sure);
const p3 = L.problems.filter((p) => p.caseKey === "10441" && p.devopsId === 2301);
ok("subject and description name the same item: once, as the subject's", p3.length === 1 && p3[0].where === "subject");
ok("no description: as before", E.linkCheck([{ id: 2201, crm: "" }], { "1": { subject: "DevOps 2201" } }).problems[0].where === "subject");
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);

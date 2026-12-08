// Unit tests for auto-assign (run: node tests/assign_engine.test.js)
const E = require("../src/engine.js");
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) pass++; else { fail++; console.log("FAIL", n, i === undefined ? "" : JSON.stringify(i)); } };
const NOW = new Date("2026-12-07T09:00:00").getTime();          // a Monday morning
const ymd = (n) => { const d = new Date(NOW + n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const ago = (n) => new Date(NOW - n * 86400000).toISOString();

// difficulty
const rules = [{ field: "category", op: "is", value: "Data migration", level: "Hard" }, { field: "subject", op: "contains", value: "password", level: "Easy" }, { field: "priority", op: "is", value: "High", level: "Hard" }];
ok("rule: category", E.caseDifficulty({ category: "data migration" }, rules).level === "Hard");
ok("rule: subject contains", E.caseDifficulty({ subject: "Reset PASSWORD please" }, rules).level === "Easy");
ok("first rule wins", E.caseDifficulty({ category: "Data migration", subject: "password" }, rules).level === "Hard");
ok("default", E.caseDifficulty({ subject: "x" }, rules, "Medium").level === "Medium" && E.caseDifficulty({}, [], "Easy").level === "Easy");

// pace
const pace = E.measurePace({ fast: [1, 1, 2, 2, 1, 2], slow: [8, 9, 10, 7, 9], few: [1, 2] });
ok("fast is < 1", pace.people.fast.factor < 1 && pace.people.fast.measured);
ok("slow is > 1, capped", pace.people.slow.factor > 1 && pace.people.slow.factor <= 1.8);
ok("too few cases: normal", pace.people.few.factor === 1 && !pace.people.few.measured);

// finish plan
const S = { hoursPerDay: 6, meetingMinutes: 60 };
let f = E.finishPlan({ email: "a" }, 0, 6, S, [], NOW);
ok("free person: starts today", f.start === ymd(0) && f.finish === ymd(1), f);
f = E.finishPlan({ email: "a" }, 30, 6, S, [], NOW);
ok("backlog pushes the start", f.start > ymd(3) && f.backlogDays === 5, f);
f = E.finishPlan({ email: "a", leaveFrom: ymd(1), leaveTo: ymd(4) }, 0, 12, S, [], NOW);
ok("leave days don't count, leave noticed", f.finish === ymd(8) && f.leaveSoon === ymd(1), f);   // Mon 5.3h, Tue–Fri leave, weekend, Mon 6h, Tue
f = E.finishPlan({ email: "a" }, 0, 9, S, [ymd(1) + "T10:00:00", ymd(1) + "T11:00:00", ymd(1) + "T14:00:00"], NOW);
ok("appointments take time", f.finish === ymd(2) && E.finishPlan({ email: "a" }, 0, 9, S, [], NOW).finish === ymd(1), f);
f = E.finishPlan({ email: "a" }, 0, 3, S, [], new Date("2026-12-05T10:00:00").getTime());   // Saturday
ok("weekends skipped", f.start === "2026-12-07", f);

// ranking
const P = [
  { email: "lerato@x", name: "Lerato", products: ["Payroll"], categories: ["Payslips"], seniority: "Senior", max: 10 },
  { email: "johan@x", name: "Johan", products: ["Payroll", "Finance"], seniority: "Mid", max: 10 },
  { email: "ayesha@x", name: "Ayesha", products: ["Finance"], seniority: "Junior", max: 10 },
  { email: "sipho@x", name: "Sipho", products: ["Payroll"], seniority: "Mid", max: 10, leaveFrom: ymd(0), leaveTo: ymd(5) },
];
const caseA = { key: "1", client: "Hopelands", product: "Payroll", category: "Payslips", created: ago(0) };
let r = E.rankConsultants(caseA, P, { history: { "johan@x": [{ client: "Hopelands", at: ago(5) }] } }, {}, NOW);
ok("person on leave excluded", r.ranked.find((x) => x.name === "Sipho").excluded && /leave/i.test(r.ranked.find((x) => x.name === "Sipho").why));
ok("recent helper preferred", r.ranked[0].name === "Johan", r.ranked.map((x) => [x.name, x.score, x.parts]));
ok("reasons in plain words", r.ranked[0].reasons.some((x) => /Helped Hopelands 5 days ago/.test(x)) && r.ranked[0].reasons.some((x) => /Knows Payroll/.test(x)) && r.ranked[0].reasons.some((x) => /done by/.test(x)), r.ranked[0].reasons);
// recent helper is overloaded -> someone else, as allowed
r = E.rankConsultants(caseA, P, { history: { "johan@x": [{ client: "Hopelands", at: ago(5) }] }, backlog: { "johan@x": 60 } }, {}, NOW);
ok("recent helper too busy: goes to another", r.ranked[0].name !== "Johan" && r.ranked.find((x) => x.name === "Johan").reasons.concat(r.ranked.find((x) => x.name === "Johan").why || "").join(" ").match(/can't finish within the target|too long/), r.ranked.map((x) => [x.name, x.score, x.excluded, x.why, x.daysToFinish]));
// hard cases and juniors
const hard = { ...caseA, category: "Data migration" };
r = E.rankConsultants(hard, P, {}, { difficultyRules: rules }, NOW);
ok("hard: difficulty found", r.difficulty.level === "Hard" && r.targetDays === 10);
ok("hard: junior excluded", r.ranked.find((x) => x.name === "Ayesha").excluded && /juniors/.test(r.ranked.find((x) => x.name === "Ayesha").why));
ok("hard: senior first", r.ranked[0].name === "Lerato");
const easy = { ...caseA, subject: "password reset", product: "Finance", category: "" };
r = E.rankConsultants(easy, P, {}, { difficultyRules: rules }, NOW);
ok("easy: junior preferred", r.ranked[0].name === "Ayesha", r.ranked.map((x) => [x.name, x.score]));
// require product
r = E.rankConsultants({ ...caseA, product: "Finance" }, P, {}, { requireProduct: true }, NOW);
ok("only people who know the product", r.ranked.filter((x) => !x.excluded).every((x) => /Johan|Ayesha/.test(x.name)));
// full
r = E.rankConsultants(caseA, P.map((p) => ({ ...p, max: 3 })), { open: { "lerato@x": 3 } }, {}, NOW);
ok("full person skipped while others have room", r.ranked.find((x) => x.name === "Lerato").excluded);
r = E.rankConsultants(caseA, P.map((p) => ({ ...p, max: 1 })), { open: { "lerato@x": 1, "johan@x": 1, "ayesha@x": 1 } }, {}, NOW);
ok("everyone full: still a pick", r.ranked.some((x) => !x.excluded));
// leave coming up vs a free colleague
const P2 = [{ email: "a@x", name: "Away soon", products: ["Payroll"], seniority: "Mid", leaveFrom: ymd(1), leaveTo: ymd(10) }, { email: "b@x", name: "Here", products: ["Payroll"], seniority: "Mid" }];
r = E.rankConsultants({ ...caseA, category: "" }, P2, {}, {}, NOW);
ok("leave soon: the one who's here gets it", r.ranked[0].name === "Here" && r.ranked.find((x) => x.name === "Away soon").warnings.some((w) => /On leave from/.test(w)) || r.ranked.find((x) => x.name === "Away soon").excluded, r.ranked.map((x) => [x.name, x.score, x.warnings, x.why]));
// slow vs fast
const P3 = [{ email: "s@x", name: "Slow", products: ["Payroll"], pace: "slow" }, { email: "f@x", name: "Fast", products: ["Payroll"], pace: "fast" }];
r = E.rankConsultants({ ...caseA, category: "" }, P3, {}, {}, NOW);
ok("fast worker preferred", r.ranked[0].name === "Fast" && r.ranked[0].effortH < r.ranked[1].effortH);
// old case: finishing soon matters more
r = E.rankConsultants({ ...caseA, created: ago(9) }, P, {}, {}, NOW);
ok("ranked without error for old cases", r.ageDays === 9 && r.ranked.length === 4);
// fairness / max per day
r = E.rankConsultants(caseA, P, { today: { "lerato@x": 2 } }, { maxPerDay: 2 }, NOW);
ok("max new cases per day", r.ranked.find((x) => x.name === "Lerato").excluded);
// batch: work spreads out
const many = [1, 2, 3, 4].map((i) => ({ key: String(i), client: "C" + i, product: "Payroll", created: ago(i) }));
const b = E.assignBatch(many, P.slice(0, 2), {}, { weights: E.ASSIGN_PRESETS.even.w }, NOW);
const who = b.map((x) => x.pick && x.pick.name);
ok("batch: oldest first", b[0].c.key === "4");
ok("batch: spread over people", new Set(who).size === 2, who);
ok("hours left: new medium case", E.hoursLeft({ kind: "case", ageDays: 0 }) === 6);
ok("hours left: older case less", E.hoursLeft({ kind: "case", ageDays: 5 }) === 3 && E.hoursLeft({ kind: "case", ageDays: 50 }) === 1.8);
ok("hours left: waiting on DevOps / ready to close", E.hoursLeft({ kind: "case", waitingDevops: true }) === 1.5 && E.hoursLeft({ kind: "case", readyToClose: true }) === 0.5);
ok("hours left: DevOps remaining or 2h", E.hoursLeft({ kind: "devops", remaining: 5 }) === 5 && E.hoursLeft({ kind: "devops" }) === 2);
ok("hours left: slow worker + hard rule", E.hoursLeft({ kind: "case", category: "Data migration" }, { difficultyRules: rules }, 1.35) === 21.6);
// fair share over two weeks
const FP = [{ email: "a@x", name: "A" }, { email: "b@x", name: "B" }, { email: "c@x", name: "C", hoursPerDay: 3 }];
let fsh = E.fairShare(FP, { "a@x": 30, "b@x": 10, "c@x": 10 }, {}, NOW);
ok("fair share: expected allows part-time", fsh.people["c@x"].expected * 2 === fsh.people["a@x"].expected && fsh.total === 50, fsh);
ok("fair share: over and under", fsh.people["a@x"].ratio > 1.3 && fsh.people["b@x"].ratio < 0.8, fsh.people);
fsh = E.fairShare([{ email: "a@x" }, { email: "b@x", leaveFrom: ymd(-14), leaveTo: ymd(-8) }], { "a@x": 20, "b@x": 10 }, {}, NOW);
ok("fair share: leave lowers what was expected", fsh.people["b@x"].expected < fsh.people["a@x"].expected * 0.6 && Math.abs(fsh.people["b@x"].ratio - 1) < 0.1 && fsh.people["b@x"].available < fsh.people["a@x"].available, fsh.people);
const FP2 = [{ email: "a@x", name: "A", products: ["Payroll"] }, { email: "b@x", name: "B", products: ["Payroll"] }];
const fair = E.fairShare(FP2, { "a@x": 40, "b@x": 4 }, {}, NOW).people;
r = E.rankConsultants({ ...caseA, category: "" }, FP2, { fair }, {}, NOW);
ok("fairness: the one with less new work first", r.ranked[0].name === "B" && r.ranked[0].reasons.some((x) => /less new work/.test(x)), r.ranked.map((x) => [x.name, x.score, x.why]));
ok("fairness cap: way over their share is skipped", r.ranked.find((x) => x.name === "A").excluded && /fair share/.test(r.ranked.find((x) => x.name === "A").why));
r = E.rankConsultants({ ...caseA, category: "" }, FP2, { fair }, { fairCap: false }, NOW);
ok("fairness cap can be switched off", !r.ranked.find((x) => x.name === "A").excluded);
const b2 = E.assignBatch([1, 2, 3, 4, 5, 6].map((i) => ({ key: String(i), client: "C" + i, product: "Payroll", created: ago(i) })), FP2, { received: { "a@x": 0, "b@x": 0 }, fair: E.fairShare(FP2, {}, {}, NOW).people }, {}, NOW);
const cnt = b2.reduce((m, x) => ((m[x.pick.name] = (m[x.pick.name] || 0) + 1), m), {});
ok("batch: shared out evenly", cnt.A === 3 && cnt.B === 3, cnt);
// whoever created the linked DevOps item gets the case
const withDo = { ...caseA, devopsCreated: [{ id: 2281, email: "ayesha@x", name: "Ayesha" }] };
r = E.rankConsultants(withDo, P, { history: { "johan@x": [{ client: "Hopelands", at: ago(5) }] } }, {}, NOW);
ok("DevOps creator suggested first", r.ranked[0].name === "Ayesha" && /Created DevOps 2281 for this case/.test(r.ranked[0].reasons[0]), r.ranked.map((y) => [y.name, y.score]));
r = E.rankConsultants(withDo, P, { history: { "johan@x": [{ client: "Hopelands", at: ago(5) }] } }, { preferDevopsCreator: false }, NOW);
ok("can be switched off", r.ranked[0].name === "Johan");
r = E.rankConsultants({ ...caseA, devopsCreated: [{ id: 2281, email: "sipho@x" }] }, P, {}, {}, NOW);
ok("creator on leave: explained, someone else suggested", r.ranked[0].name !== "Sipho" && /Created the DevOps item, but: On leave today/.test(r.ranked.find((y) => y.name === "Sipho").why));
ok("presets exist", Object.keys(E.ASSIGN_PRESETS).length === 5 && E.ASSIGN_FACTORS.length === 9);
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);

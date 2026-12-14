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
ok("recent helper too busy: goes to another", r.ranked[0].name !== "Johan" && r.ranked.find((x) => x.name === "Johan").reasons.concat(r.ranked.find((x) => x.name === "Johan").why || "").join(" ").match(/can't finish within the target|too long|work waiting/), r.ranked.map((x) => [x.name, x.score, x.excluded, x.why, x.daysToFinish]));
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
r = E.rankConsultants(caseA, P.map((p) => ({ ...p, maxActive: 3 })), { active: { "lerato@x": 3 } }, {}, NOW);
ok("person at their limit skipped", r.ranked.find((x) => x.name === "Lerato").excluded && /At their limit: 3 of 3 active support cases/.test(r.ranked.find((x) => x.name === "Lerato").why));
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
// key clients
const keyC = { ...caseA, client: "Clover Industries", keyRule: { client: "Clover", people: ["ayesha@x", "johan@x"], mode: "always" } };
r = E.rankConsultants(keyC, P, { history: { "lerato@x": [{ client: "Clover Industries", at: ago(1) }] } }, {}, NOW);
ok("key client: first choice gets it", r.ranked[0].name === "Ayesha" && /Client rule: first choice/.test(r.ranked[0].reasons[0]), r.ranked.map((y) => [y.name, y.excluded, y.why]));
ok("key client always: others can't", r.ranked.find((y) => y.name === "Lerato").excluded && /goes to its own consultants/.test(r.ranked.find((y) => y.name === "Lerato").why));
r = E.rankConsultants({ ...keyC, keyRule: { ...keyC.keyRule, people: ["sipho@x"] } }, P, {}, {}, NOW);
ok("key client always, but their consultant is away: someone else, with a warning", !r.ranked[0].excluded && r.ranked[0].name !== "Sipho" && r.ranked[0].warnings.some((w) => /own consultants aren't available/.test(w)));
r = E.rankConsultants({ ...keyC, keyRule: { ...keyC.keyRule, mode: "prefer", people: ["johan@x"] } }, P, {}, {}, NOW);
ok("key client prefer: first, others still possible", r.ranked[0].name === "Johan" && r.ranked.filter((y) => !y.excluded).length >= 2);
// working days
f = E.finishPlan({ email: "a", workDays: ["1", "3"] }, 0, 12, { hoursPerDay: 6 }, [], NOW);
ok("working days: only Mon and Wed count (Mon part-day + Wed, then next Mon)", f.finish === ymd(7), f);
f = E.finishPlan({ email: "a", workDays: ["1", "3"] }, 0, 8, { hoursPerDay: 6 }, [], NOW);
ok("working days: skips Tuesday", f.finish === ymd(2), f);
// configurable KPIs
const kd = { devops: [{ closed: false, due: ago(2), changed: ago(10) }], cases: [{ closed: false, created: ago(40), modified: ago(1), status: "Escalated" }, { closed: true, created: ago(20), closedAt: ago(10) }, { closed: true, created: ago(9), closedAt: ago(6) }], reminders: [] };
const kr = E.computeKpisCfg(kd, { max: 10, kpiTargets: { oldCases: 1 } }, [{ k: "oldCases", on: true, target: 0, days: 30 }, { k: "escalated", on: true, target: 0 }, { k: "closeDays", on: true, target: 5 }, { k: "closedWeek", on: true, target: 1, days: 14 }, { k: "stale", on: false }], NOW);
ok("KPIs: only the ones switched on", kr.rows.map((y) => y.k).join() === "oldCases,escalated,closeDays,closedWeek");
ok("KPIs: the same target for everyone (a personal one is ignored)", kr.rows[0].value === 1 && kr.rows[0].target === 0 && !kr.rows[0].own && kr.rows[0].status !== "ok");
ok("KPIs: escalated, time to close, closed in 14 days", kr.rows[1].value === 1 && kr.rows[1].status !== "ok" && kr.rows[2].value === 6.5 && kr.rows[3].value === 2 && /14 days/.test(kr.rows[3].s), kr.rows);
ok("KPIs: old targets carry over", E.kpisFromTargets({ closePerWeek: 8, updateDays: 5 }).find((y) => y.k === "closedWeek").target === 8 && E.kpisFromTargets({ updateDays: 5 }).find((y) => y.k === "stale").days === 5);
ok("presets exist", Object.keys(E.ASSIGN_PRESETS).length === 5 && E.ASSIGN_FACTORS.length === 9);
// ---------- limits, active support work, subject and priority rules ----------
r = E.rankConsultants(caseA, P, { active: { "johan@x": 12, "lerato@x": 12, "ayesha@x": 12 } }, {}, NOW);
ok("everyone at the default limit (12): nobody, and the case waits with a reason", r.ranked.every((x) => x.excluded) && /at their limit/.test(r.waitWhy), r.waitWhy);
r = E.rankConsultants(caseA, P.map((p) => (p.name === "Ayesha" ? { ...p, maxActive: 20 } : p)), { active: { "johan@x": 12, "lerato@x": 12, "ayesha@x": 12 } }, {}, NOW);
ok("a personal limit beats the team default", r.ranked[0].name === "Ayesha" && !r.ranked[0].excluded);
r = E.rankConsultants(caseA, P, {}, { maxActive: 0 }, NOW);
ok("limit 0 = no limit", r.ranked.filter((x) => !x.excluded).length === 3);
r = E.rankConsultants(caseA, P, { backlog: { "johan@x": 60 } }, { maxBacklogDays: 3 }, NOW);
ok("flood guard: too many days of work waiting", r.ranked.find((x) => x.name === "Johan").excluded && /days of work waiting \(limit 3\)/.test(r.ranked.find((x) => x.name === "Johan").why));
ok("whole words in the subject", E.wordHit("Payslips missing TAX line", ["tax"]) === "tax" && !E.wordHit("Taxonomy report", ["tax"]) && E.wordHit("Need a data fix today", ["Data fix"]) === "Data fix");
const sr = E.subjectRuleFor({ subject: "Month-end journal won't post" }, [{ words: ["payslip"], people: ["a@x"] }, { words: ["journal", "month-end"], people: ["lerato@x", "johan@x"], mode: "only" }]);
ok("subject rule found", sr && sr.hit === "journal" && sr.people[0] === "lerato@x");
r = E.rankConsultants({ ...caseA, subjectRule: { ...sr, names: ["Lerato", "Johan"] } }, P, {}, {}, NOW);
ok("subject rule (only): only those people, in their order", r.ranked[0].name === "Lerato" && r.ranked.find((x) => x.name === "Ayesha").excluded && /only for Lerato, Johan/.test(r.ranked.find((x) => x.name === "Ayesha").why) && /Subject has "journal": first choice/.test(r.ranked[0].reasons[0]), r.ranked.map((x) => [x.name, x.why]));
r = E.rankConsultants({ ...caseA, subjectRule: { ...sr, mode: "prefer" } }, P, { active: { "lerato@x": 12, "johan@x": 12 } }, {}, NOW);
ok("subject rule (prefer): someone else when they're full", r.ranked[0].name === "Ayesha" && !r.ranked[0].excluded);
r = E.rankConsultants({ ...caseA, subjectRule: { ...sr, names: ["Lerato", "Johan"] } }, P, { active: { "lerato@x": 12, "johan@x": 12 } }, {}, NOW);
ok("subject rule (only), all full: waits for them", r.ranked.every((x) => x.excluded) && /at their limit|Waits for Lerato/.test(r.waitWhy), r.waitWhy);
const cr = [{ match: ["@toyota.co.za", "Toyota"], people: ["ayesha@x", "johan@x"], mode: "prefer", priority: true }, { match: ["Clover"], people: ["lerato@x"] }];
ok("client rule by email domain", E.clientRuleFor({ client: "TSA Holdings", email: "it@toyota.co.za" }, cr).hit === "@toyota.co.za");
ok("client rule by name", E.clientRuleFor({ client: "Clover Industries", email: "" }, cr).people[0] === "lerato@x" && !E.clientRuleFor({ client: "Acme" }, cr));
ok("client rule by exact email", E.clientRuleFor({ client: "x", email: "boss@acme.com" }, [{ match: ["boss@acme.com"], people: ["a@x"] }]) !== null && !E.clientRuleFor({ client: "x", email: "other@acme.com" }, [{ match: ["boss@acme.com"], people: ["a@x"] }]));
const vip = { ...caseA, client: "TSA Holdings", email: "it@toyota.co.za", prioClient: true, keyRule: E.clientRuleFor({ client: "TSA Holdings", email: "it@toyota.co.za" }, cr) };
r = E.rankConsultants(vip, P, { active: { "ayesha@x": 12 } }, {}, NOW);
ok("priority client: its first consultant even over the limit", r.ranked[0].name === "Ayesha" && r.ranked[0].warnings.some((w) => /priority client/.test(w)) && /Priority client: first choice/.test(r.ranked[0].reasons[0]), r.ranked.map((x) => [x.name, x.why, x.warnings]));
r = E.rankConsultants(vip, P, { active: { "ayesha@x": 12 } }, { priorityOverLimit: false }, NOW);
ok("priority client, over the limit not allowed: the backup", r.ranked[0].name === "Johan");
r = E.rankConsultants({ ...vip }, P, { active: { "lerato@x": 12 } }, {}, NOW);
ok("priority over the limit only for its own consultants", r.ranked.find((x) => x.name === "Lerato").excluded);
const bq = E.assignBatch([{ ...caseA, key: "old", created: ago(5) }, { ...vip, key: "vip", created: ago(0.1) }], P, {}, {}, NOW);
ok("priority clients jump the queue", bq[0].c.key === "vip" && bq[1].c.key === "old");
// active support work
const BACK = E.ASSIGN_DEFAULTS.devopsBackStates;
ok("no DevOps: support work", E.isSupportWork([], "a@x", BACK));
ok("DevOps still with the developers: not support work", !E.isSupportWork([{ state: "Active", closed: false, assignedEmail: "dev@x" }], "a@x", BACK));
ok("DevOps resolved: back with support", E.isSupportWork([{ state: "Resolved", closed: false }], "a@x", BACK));
ok("DevOps assigned to the consultant: support work", E.isSupportWork([{ state: "Active", closed: false, assignedEmail: "A@x" }], "a@x", BACK));
ok("one DevOps closed: support work", E.isSupportWork([{ state: "Closed", closed: true }, { state: "Active", closed: false }], "a@x", BACK));
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);

// Unit tests for the automation engine (run: node tests/auto_engine.test.js)
const E = require("../src/engine.js");
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) pass++; else { fail++; console.log("FAIL", n, i === undefined ? "" : JSON.stringify(i)); } };
const facts = { "case.status": "In Progress", "case.client": "Hopelands", "case.daysIdle": 9, "case.closed": false, "case.hasDevops": true,
  "do.state": ["Active", "Resolved"], "do.sprint": [null, "Sprint 24"], "do.owner": ["Dev A", "Dev B"], "do.closed": [false, true] };
const T = (field, op, value) => E.testCondition({ field, op, value }, facts);
ok("is (case-insensitive)", T("case.status", "is", "in progress"));
ok("is not", T("case.status", "isNot", "Closed") && !T("case.status", "isNot", "In Progress"));
ok("one of", T("case.client", "oneOf", "Clover, Hopelands") && !T("case.client", "oneOf", "Clover"));
ok("none of", T("case.client", "notOneOf", "Clover; UJ") && !T("case.client", "notOneOf", "hopelands"));
ok("contains", T("case.client", "contains", "hope") && T("case.client", "notContains", "xyz"));
ok("numbers", T("case.daysIdle", "gt", 7) && !T("case.daysIdle", "lt", 7) && T("case.daysIdle", "gte", 9) && T("case.daysIdle", "eq", "9"));
ok("bool", T("case.hasDevops", "yes") && T("case.closed", "no") && !T("case.closed", "yes"));
ok("any linked item matches a positive test", T("do.state", "is", "Resolved"));
ok("a negative test needs all items", !T("do.state", "isNot", "Resolved") && T("do.state", "isNot", "Closed"));
ok("empty / not empty over several items", T("do.sprint", "notEmpty") && !T("do.sprint", "empty"));
ok("no linked items", E.testCondition({ field: "do.state", op: "is", value: "Active" }, { "do.state": [] }) === false && E.testCondition({ field: "do.state", op: "isNot", value: "Active" }, { "do.state": [] }) === true && E.testCondition({ field: "do.sprint", op: "empty" }, { "do.sprint": [] }) === true);
ok("missing number never passes > or <", !E.testCondition({ field: "case.daysIdle", op: "gt", value: 1 }, {}) && !E.testCondition({ field: "case.daysIdle", op: "lt", value: 1 }, {}));
let m = E.matchConditions([{ field: "case.status", op: "is", value: "In Progress" }, { field: "case.daysIdle", op: "gt", value: 30 }], "all", facts);
ok("all", !m.ok && m.results[0].ok && !m.results[1].ok);
m = E.matchConditions([{ field: "case.status", op: "is", value: "In Progress" }, { field: "case.daysIdle", op: "gt", value: 30 }], "any", facts);
ok("any", m.ok);
ok("no conditions = everything", E.matchConditions([], "all", facts).ok);

// events
const prev = { caseStatus: "In Progress", caseOwner: "Lerato", dos: { 2201: { state: "Active", owner: "Dev A", sprint: "Sprint 23", target: "2026-12-10", comments: 2 } } };
const cur = { caseStatus: "Waiting on client", caseOwner: "Lerato", dos: { 2201: { state: "Resolved", owner: "Dev B", sprint: "Sprint 24", target: "2026-12-10", comments: 3 } } };
const ev = E.diffEvents(prev, cur);
const types = ev.map((e) => e.type).sort();
ok("events found", JSON.stringify(types) === JSON.stringify(["caseStatus", "devopsAssigned", "devopsComment", "devopsPlanned", "devopsState"]), types);
const st = ev.find((e) => e.type === "devopsState");
ok("state from → to", st.from === "Active" && st.to === "Resolved" && st.ref === "2201");
ok("first sight is not a change", E.diffEvents(undefined, cur).length === 0);
ok("new case only when flagged", E.diffEvents(undefined, cur, { isNewCase: true })[0].type === "newCase");
ok("no change, no events", E.diffEvents(cur, JSON.parse(JSON.stringify(cur))).length === 0);
ok("trigger matches type and to", E.eventMatches({ type: "change", event: "devopsState", to: ["Resolved", "Closed"] }, st));
ok("trigger to filter", !E.eventMatches({ type: "change", event: "devopsState", to: ["Closed"] }, st));
ok("trigger from filter", E.eventMatches({ type: "change", event: "devopsState", from: ["active"] }, st) && !E.eventMatches({ type: "change", event: "devopsState", from: ["New"] }, st));
ok("wrong event", !E.eventMatches({ type: "change", event: "caseStatus" }, st));

// repeat
const NOW = Date.now(), d = (n) => new Date(NOW - n * 86400000).toISOString();
const A = (repeat) => ({ id: "a1", repeat });
const H = [{ auto: "a1", key: "case:1", at: d(3), status: "done", sig: "x" }];
ok("once: blocked after one", !E.repeatAllows(A({ mode: "once" }), "case:1", H, NOW).ok && E.repeatAllows(A({ mode: "once" }), "case:2", H, NOW).ok);
ok("every N days", !E.repeatAllows(A({ mode: "days", days: 7 }), "case:1", H, NOW).ok && E.repeatAllows(A({ mode: "days", days: 2 }), "case:1", H, NOW).ok);
ok("each change: once per change", !E.repeatAllows(A({ mode: "each" }), "case:1", H, NOW, "x").ok && E.repeatAllows(A({ mode: "each" }), "case:1", H, NOW, "y").ok);
ok("failed attempts don't count", E.repeatAllows(A({ mode: "once" }), "case:1", [{ ...H[0], status: "failed" }], NOW).ok);
ok("waiting for OK blocks a second one", !E.repeatAllows(A({ mode: "each" }), "case:1", [{ ...H[0], status: "waiting" }], NOW, "z").ok);

// templates
ok("fill-ins", E.fillTemplate("Hi {contact}, case {case} is {devopsState}. {unknown}", { contact: "Thandi", case: "10440", devopsState: "Resolved" }) === "Hi Thandi, case 10440 is Resolved. {unknown}");
ok("empty fill-in", E.fillTemplate("[{sprint}]", { sprint: null }) === "[]");

// describe + validate
const auto = { name: "Keep client updated", subject: "case", trigger: { type: "schedule", days: [1, 2, 3, 4, 5], time: "09:00" }, match: "all",
  conditions: [{ field: "case.closed", op: "no" }, { field: "case.daysIdle", op: "gte", value: 7 }], actions: [{ type: "emailClient", subject: "Update", body: "x" }], repeat: { mode: "days", days: 7 }, approval: "review" };
const txt = E.describeAutomation(auto);
ok("description", txt === "Every weekday at 09:00, for CRM cases where the CRM case is open and Days since the case was last updated at least 7: email the client. At most every 7 days per ticket, after you approve it.", txt);
const t2 = E.describeAutomation({ ...auto, subject: "devops", trigger: { type: "change", event: "devopsState", to: ["Resolved"] }, conditions: [], actions: [{ type: "devopsComment", text: "x" }, { type: "teamsMessage", to: "devopsOwner", text: "y" }], repeat: { mode: "each" }, approval: "auto" });
ok("description 2", t2 === "As soon as the DevOps state changes to Resolved, for DevOps items: add to the devops discussion, then send a Teams message to the DevOps owner. Each time it happens.", t2);
ok("valid", E.validateAutomation(auto).length === 0, E.validateAutomation(auto));
const bad = E.validateAutomation({ name: "", trigger: { type: "schedule", days: [], time: "" }, conditions: [{ field: "case.daysIdle", op: "gt", value: "abc" }, { field: "x", op: "is" }], actions: [{ type: "emailClient", subject: "", body: "" }] });
ok("invalid explained", bad.length === 5 && bad.some((e) => /needs a number/.test(e)) && bad.some((e) => /choose a field/.test(e)), bad);
ok("no actions", E.validateAutomation({ ...auto, actions: [] }).some((e) => /at least one action/.test(e)));
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);

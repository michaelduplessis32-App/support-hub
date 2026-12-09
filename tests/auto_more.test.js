// More automation options: new actions, Teams people / group chats, more criteria, every few hours 08:00–17:00
// run: node tests/auto_more.test.js
const E = require("../src/engine.js");
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) pass++; else { fail++; console.log("FAIL", n, i === undefined ? "" : typeof i === "string" ? i.slice(0, 400) : JSON.stringify(i).slice(0, 400)); } };
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));
const at = (h, m = 0, dayOffset = 0) => { const d = new Date(2026, 11, 9 + dayOffset); d.setHours(h, m, 0, 0); return d.getTime(); };   // Wed 9 Dec 2026

/* ---------- engine ---------- */
ok("slots of every 2 hours", E.everySlots(2).join(",") === "08:00,10:00,12:00,14:00,16:00", E.everySlots(2));
ok("slots of every 3 hours end at 17:00", E.everySlots(3).join(",") === "08:00,11:00,14:00,17:00");
const tr = { type: "schedule", days: [1, 2, 3, 4, 5], every: 2 };
ok("nothing before 08:00", E.everySlotDue(tr, null, at(7, 59)) === null);
ok("08:00 slot due at 08:05", +E.everySlotDue(tr, null, at(8, 5)) === at(8));
ok("10:00 slot due at 11:30", +E.everySlotDue(tr, null, at(11, 30)) === at(10));
ok("not again in the same slot", E.everySlotDue(tr, new Date(at(10, 1)).toISOString(), at(11, 30)) === null);
ok("next slot after the last run", +E.everySlotDue(tr, new Date(at(10, 1)).toISOString(), at(12, 0)) === at(12));
ok("after 17:00 only the 16:00 slot (catch-up), never later", +E.everySlotDue(tr, new Date(at(14, 1)).toISOString(), at(21, 0)) === at(16));
ok("not on a Saturday", E.everySlotDue(tr, null, at(10, 0, 3)) === null);
ok("work hours", E.inWorkHours(at(8)) && E.inWorkHours(at(17)) && !E.inWorkHours(at(17, 1)) && !E.inWorkHours(at(7, 59)));
const a = { id: "x", repeat: { mode: "hours", hours: 2 } };
const H = (h) => [{ auto: "x", key: "case:1", at: new Date(h).toISOString(), status: "done" }];
ok("hours: first time in hours", E.repeatAllows(a, "case:1", [], at(9)).ok);
ok("hours: not within 2 hours", !E.repeatAllows(a, "case:1", H(at(9)), at(10, 30)).ok);
ok("hours: again after 2 hours", E.repeatAllows(a, "case:1", H(at(9)), at(11, 1)).ok);
const late = E.repeatAllows(a, "case:1", H(at(9)), at(18));
ok("hours: not after 17:00, and marked for later", !late.ok && late.later && /08:00 and 17:00/.test(late.why));
ok("hours: not before 08:00", !E.repeatAllows(a, "case:1", [], at(6)).ok);
const auto1 = { name: "n", subject: "case", trigger: { type: "schedule", days: [1, 2, 3, 4, 5], every: 2 }, conditions: [{ field: "case.unassigned", op: "yes" }, { field: "case.hoursOpen", op: "gte", value: "2" }],
  actions: [{ type: "teamsMessage", to: "people", people: ["a@x.com"], text: "hi" }, { type: "assignCase", who: "suggested" }, { type: "devopsTag", tag: "Waiting" }, { type: "devopsPriority", priority: "1" }, { type: "scheduleFollowUp", who: "caseOwner", title: "Check" }, { type: "assignDevops", who: "caseOwner" }],
  repeat: { mode: "hours", hours: 2 } };
ok("valid", E.validateAutomation(auto1).length === 0, E.validateAutomation(auto1));
const d1 = E.describeAutomation(auto1);
ok("describe: every 2 hours between 08:00 and 17:00", /every 2 hours between 08:00 and 17:00/.test(d1) && /at most every 2 hours per ticket, only between 08:00 and 17:00/i.test(d1), d1);
ok("describe: new actions", /a@x.com/.test(d1) && /auto-assign suggests/.test(d1) && /tag "Waiting"/.test(d1) && /priority to 1/.test(d1) && /follow-up/.test(d1), d1);
ok("describe: new criteria", /isn't assigned to a consultant/.test(d1) && /Hours since the case was opened at least 2/.test(d1), d1);
const bad = E.validateAutomation({ ...auto1, trigger: { type: "schedule", days: [1], every: 12 }, actions: [{ type: "teamsMessage", to: "people", people: [], text: "x" }, { type: "teamsMessage", to: "chat", text: "x" }, { type: "devopsPriority", priority: "7" }, { type: "devopsTag", tag: " " }, { type: "assignCase", who: "nobody" }, { type: "scheduleFollowUp", title: "" }] });
ok("validation of the new options", bad.length === 7 && bad.some((x) => /9 hours/.test(x)) && bad.some((x) => /at least one person/.test(x)) && bad.some((x) => /group chat/.test(x)) && bad.some((x) => /1 to 4/.test(x)), bad);
ok("new conditions test right", E.testCondition({ field: "case.hoursIdle", op: "gte", value: "3" }, { "case.hoursIdle": 5 }) && E.testCondition({ field: "do.comments", op: "gt", value: "2" }, { "do.comments": [0, 4] }) && E.testCondition({ field: "case.ownerOnLeave", op: "yes" }, { "case.ownerOnLeave": true }));

/* ---------- in the Hub (sample mode) ---------- */
(async () => {
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
    require(require("path").join(__dirname, "./_unlock.js"))(w, html);
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event("close")); };
    w.confirm = () => true; w.alert = () => {}; w.prompt = () => "";
    w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
  } });
  const t = { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
  const click = (sel) => { const b = t.d.querySelector(sel); if (!b) throw new Error("no " + sel); b.click(); };
  await wait(1200);
  t.d.getElementById("demoBtn").click(); await wait(1200);
  t.E('show("auto")'); await wait(300);
  t.E("openAutoEditor(null)"); await wait(100);
  ok("new templates offered", !!t.d.querySelector('[data-au-tpl="unas"]') && !!t.d.querySelector('[data-au-tpl="owneraway"]'));
  click('[data-au-tpl="unas"]'); await wait(200);
  const body = () => t.d.getElementById("auDlgBody");
  ok("every few hours chosen, slots shown", /08:00, 10:00, 12:00, 14:00, 16:00/.test(body().textContent) && t.d.querySelector('[data-auf-tmode="every"]').getAttribute("aria-pressed") === "true", body().textContent.slice(0, 600));
  ok("How often: every N hours only 08:00–17:00", !!t.d.querySelector('[data-auf-rep="hours"]:checked') && /only between 08:00 and 17:00/.test(body().textContent));
  ok("all new actions offered", ["assignCase", "assignDevops", "devopsTag", "devopsPriority", "scheduleFollowUp"].every((k) => t.d.querySelector(`[data-au-addact="${k}"]`)));
  ok("new conditions in the picker", ["case.unassigned|yes", "case.ownerOnLeave|yes", "case.hoursIdle", "case.priority", "do.comments", "do.createdBy", "do.hasDue|no"].every((k) => t.d.querySelector(`#auAddCond option[value="${k}"]`)));
  // Teams: specific people
  ok("Teams: people box", !!t.d.querySelector("[data-au-ppl-in]"));
  const inp = t.d.querySelector("[data-au-ppl-in]"); inp.value = "someone.new@altron.com";
  inp.dispatchEvent(new t.w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await wait(50);
  ok("Teams: any email can be added", t.E("JSON.stringify(AUTO.edit.actions[0].people)") === '["someone.new@altron.com"]', t.E("JSON.stringify(AUTO.edit.actions[0])"));
  ok("Teams: people from the connected Teams' chats suggested", t.d.querySelectorAll("[data-au-ppl-in] + datalist option, datalist[id^=aup-] option").length >= 3);
  // Teams: a group chat
  const sel = t.d.querySelector('[data-aua="0|to"]'); sel.value = "chat"; sel.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(200);
  const chats = [...t.d.querySelectorAll("[data-aua-chat] option")].map((o) => o.textContent);
  ok("Teams: group chats listed", chats.includes("Support team") && chats.includes("Support managers"), chats);
  const cs = t.d.querySelector("[data-aua-chat]"); cs.value = "demo-g1"; cs.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(50);
  ok("Teams: chat chosen", t.E("AUTO.edit.actions[0].chatId") === "demo-g1" && t.E("AUTO.edit.actions[0].chatName") === "Support team");
  // add the other actions
  for (const k of ["assignCase", "devopsTag", "devopsPriority", "scheduleFollowUp", "caseTask"]) { click(`[data-au-addact="${k}"]`); await wait(30); }
  t.E('AUTO.edit.actions[2].tag = "Waiting on client"; AUTO.edit.actions[3].priority = "1"; AUTO.edit.actions[5].title = "Checked {case}"; AUTO.edit.actions[5].done = true;');
  ok("completed-activity option on CRM task", !!t.d.querySelector('[data-aua-chk="5|done"]'));
  ok("saves", t.E("ENGINE.validateAutomation(AUTO.edit).length") === 0, t.E("JSON.stringify(ENGINE.validateAutomation(AUTO.edit))"));
  // plan on a case
  const key = t.E("allSubjects('case').find((k) => { const c = caseInfo(k); return c && !c.closed && devopsOfCase(k).map(doById).filter(Boolean).some((d) => !isDoClosed(d)); })");
  const plan = JSON.parse(await t.E(`planActions(AUTO.edit, "case", "${key}", null).then((p) => JSON.stringify(p))`));
  ok("plan: Teams to the group chat", plan[0].to === "chat" && plan[0].chatId === "demo-g1", plan[0]);
  ok("plan: auto-assign suggests someone", !!plan[1].email && !!plan[1].name, plan[1]);
  ok("plan: tag and priority on DevOps", plan[2].tag === "Waiting on client" && plan[2].ids.length > 0 && plan[3].priority === 1, [plan[2], plan[3]]);
  ok("plan: follow-up for the case owner", plan[4].title.includes(key) && !!plan[4].when, plan[4]);
  ok("plan: completed activity", plan[5].done === true && plan[5].title === `Checked ${key}`, plan[5]);
  const res = JSON.parse(await t.E(`runPlan(${JSON.stringify(plan)}, "case", "${key}").then((r) => JSON.stringify(r))`));
  ok("run: all done in sample mode", res.every((r) => r.ok), res);
  ok("run: Teams group chat", /group chat "Support team"/.test(res[0].detail), res[0]);
  ok("run: follow-up in the schedule", t.E(`S.sched.some((x) => x.title.includes("${key}") && x.by && /Automation/.test(x.by))`), res[4]);
  ok("run: preview text for each", plan.every((o, j) => t.E(`auPlanHtml(${JSON.stringify(o)}, "x", ${j})`).length > 10));
  // facts for the new criteria
  const f = JSON.parse(t.E(`JSON.stringify(subjectFacts("case", "${key}").facts)`));
  ok("facts: new criteria filled in", typeof f["case.hoursOpen"] === "number" && typeof f["case.devopsCount"] === "number" && typeof f["case.unassigned"] === "boolean" && typeof f["case.ownerOnLeave"] === "boolean" && Array.isArray(f["do.comments"]), f);
  t.w.close();
  console.log(`${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL crash", e.stack); process.exit(1); });

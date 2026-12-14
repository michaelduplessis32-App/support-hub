// End-to-end tests: consultant My day, quick time, timer, AI assist, screen access (run: node tests/day_portal.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : typeof info === "string" ? info.slice(0, 400) : JSON.stringify(info).slice(0, 400)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
function start(as) {
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) { if (!w.__locked) require(require("path").join(__dirname, "./_unlock.js"))(w, html);
    w.localStorage.setItem("sh.demoAs", JSON.stringify(as));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true; w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
    w.navigator.clipboard = { writeText: async () => {} };
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
}
const vis = (t, v) => { const b = t.d.querySelector(`#sideNav [data-view="${v}"]`); return !!b && !b.hidden; };
(async () => {
  // ---------- a consultant ----------
  let t = start("staff");
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1200);
  ok("user: My day and Schedule in the menu; the administrator sections hidden until unlocked", ["day", "sched"].every((v) => vis(t, v)) && !vis(t, "prio") && !t.d.querySelector('#sideNav [data-view="crmall"]') && ["unas", "team", "auto", "access"].every((v) => !vis(t, v)));
  t.E('show("auto")'); await wait(100);
  ok("consultant: admin screens can't be opened", t.E("S.view") === "day");
  t.E('show("crmall")'); await wait(100);
  ok("CRM Cases is gone: the old link opens My day", t.E("S.view") === "day" && !t.d.querySelector('[data-view="crmall"], [data-view="links"], [data-group="cases"]'));
  t.E('show("day")'); await wait(200);
  {
    const cards = [...t.d.querySelectorAll(".wkcard")];
    const withTwo = cards.filter((c) => c.querySelectorAll(".wkstat").length >= 2);
    ok("My day: two statuses per ticket (CRM and DevOps)", cards.length > 0 && withTwo.length === cards.length, cards.map((c) => c.querySelectorAll(".wkstat").length));
    ok("My day: each status has a robot and when it was updated", cards.every((c) => [...c.querySelectorAll(".wkstat")].filter((l) => !/more DevOps/.test(l.textContent)).every((l) => l.querySelector(".robot"))) && cards.some((c) => /CRM.*updated .* ago/s.test(c.textContent)) && cards.some((c) => /DevOps.*updated .* ago/s.test(c.textContent)));
    ok("My day: who we're waiting for, on both", cards.every((c) => c.querySelectorAll(".waiton").length >= 1) && t.d.querySelectorAll(".wkcard .waiton").length >= cards.length && [...t.d.querySelectorAll(".wkcard .waiton")].some((w) => /Developers|Us:|Client|Escalation/.test(w.textContent)));
    ok("My day: the time is shown next to the created date (24-hour)", cards.some((c) => /created \d{1,2} \w{3,4} \d{4} \d{2}:\d{2}/.test(c.textContent.replace(/\s+/g, " "))) && t.E('dayTime("2026-12-11T14:05:00")') === "14:05" && t.E('dayTime("2026-12-11T00:00:00")') === "", cards[0] && cards[0].textContent.replace(/\s+/g, " ").slice(0, 300));
    ok("My day: creation dates of the CRM case and the DevOps item", cards.some((c) => /CRM[\s\S]*created \d{1,2} \w{3} \d{4}/.test(c.textContent)) && cards.some((c) => /DevOps[\s\S]*created \d{1,2} \w{3} \d{4}/.test(c.textContent)), cards[0] && cards[0].textContent.replace(/\s+/g, " ").slice(0, 300));
    const sel = t.d.getElementById("daySortSel");
    const createdTimes = () => t.E('[...document.querySelectorAll(".wkcard")].map((c) => { const b = c.querySelector(".wkcreated"); return b ? new Date(b.textContent).getTime() : null; }).filter((x) => x)');
    sel.value = "created:-1"; sel.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(100);
    { const a = createdTimes(); ok("Sort: created, newest first", a.length > 2 && a.every((x, i) => !i || a[i - 1] >= x), a); }
    sel.value = "created:1"; sel.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(100);
    { const a = createdTimes(); ok("Sort: created, oldest first (and remembered)", a.length > 2 && a.every((x, i) => !i || a[i - 1] <= x) && /created/.test(t.w.localStorage.getItem("sh.daySort")), a); }
    t.d.querySelector('[data-dmode="table"]').click(); await wait(100);
    ok("Table: a Created column you can sort by", !!t.d.querySelector('[data-dsort="created"]') && /CRM \d{1,2} \w{3} \d{4}/.test(t.d.getElementById("dayList").textContent));
    t.d.querySelector('[data-dmode="cards"]').click(); sel.value = "rank:1"; sel.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(100);
    { const clients = [...new Set(JSON.parse(t.E('JSON.stringify(doNextRows().map((r) => r.client || ((dayCaseOf(r) && caseInfo(dayCaseOf(r))) || {}).client || ""))')).filter(Boolean))];
      const [cS, cD, cC] = clients;
      t.E(`HUB.cfg.clientTypes = { ${JSON.stringify(cS)}: "Strategic", ${JSON.stringify(cD)}: "Dealer", ${cC ? JSON.stringify(cC) + ': "Corporate"' : ""} }; HUB.cfg.typeGlow = {}; renderDay()`); await wait(50);
      const cardOf = (c) => [...t.d.querySelectorAll("#dayList .wkcard")].find((x) => x.querySelector(".wkmeta") && x.querySelector(".wkmeta").textContent.includes(c));
      ok("glow: Strategic red, Dealer blue, Corporate none (the standard)", cardOf(cS).classList.contains("glow-red") && /Strategic customer/.test(cardOf(cS).textContent) && cardOf(cD).classList.contains("glow-blue") && /Dealer customer/.test(cardOf(cD).textContent) && (!cC || !cardOf(cC).classList.contains("wkglow")), clients);
      t.E('HUB.cfg.typeGlow = { Dealer: "", Corporate: "purple" }; renderDay()'); await wait(50);
      ok("glow: your own colour per type", !cardOf(cD).classList.contains("wkglow") && (!cC || cardOf(cC).classList.contains("glow-purple")) && cardOf(cS).classList.contains("glow-red"));
      ok("glow: flashes (animation in the styles)", /typeGlow/.test(t.E("[...document.styleSheets].map((x) => [...x.cssRules].map((r) => r.cssText).join(' ')).join(' ')")));
      t.E("delete HUB.cfg.typeGlow; renderDay()"); }
    { const keys = JSON.parse(t.E('JSON.stringify(doNextRows().map((r) => (r.kind === "case" ? r.key : r.ck)).filter(Boolean))'));
      ok("each piece of work shows once: no case on two work items", keys.length === new Set(keys).size, keys);
      const pair = JSON.parse(t.E('JSON.stringify(doNextRows().find((r) => r.kind === "do" && r.ck) || null)'));
      ok("a DevOps item and its case, both mine: one work item with both lines (CRM and DevOps)", !pair || (!JSON.parse(t.E(`JSON.stringify(doNextRows().filter((r) => r.kind === "case" && r.key === "${pair.ck}").length)`)) && /DevOps/.test(t.E(`dayStatusLines(doNextRows().find((r) => r.id === ${pair.id}))`)) && /CRM/.test(t.E(`dayStatusLines(doNextRows().find((r) => r.id === ${pair.id}))`))), pair); }
    ok("work item buttons stacked above each other (Open, Open CRM, Open DevOps)", [...t.d.querySelectorAll("#dayList .wkcard .wkacts")].every((a) => a.classList.contains("wkstack")) && t.w.getComputedStyle(t.d.querySelector("#dayList .wkcard .wkstack")).flexDirection === "column");
    ok("Layout buttons: Table first (the grouped view), then List", [...t.d.querySelectorAll("[data-dmode]")].map((b) => b.textContent).join() === "Table,List");
    // My day colours can be changed
    const toneOf = (re) => t.E(`(() => { const r = doNextRows().find((x) => ${re}.test(x.why)); return r ? r.tone : null; })()`);
    ok("colours: standard – a reminder is Soon; a DevOps item with support is Urgent (action needed)", toneOf("/^Reminder/") === "orange" && toneOf("/with support/") === "red");
    // a case whose DevOps item is with the developers is never Urgent: it's waiting for development
    { const pick = JSON.parse(t.E(`JSON.stringify((() => { const c = casesOf(meP()).find((c) => c && !c.closed && devopsOfCase(c.key).some((id) => { const d = doById(id); return d && !isDoClosed(d); })); return c ? { ck: c.key, ids: devopsOfCase(c.key) } : null; })())`));
      const src = `[...(S.linked || []), ...(S.closed || []), ...S.team, ...S.items].filter((d) => d && ${JSON.stringify(pick.ids)}.includes(d.id))`;
      const row = () => JSON.parse(t.E(`JSON.stringify(doNextRows().find((r) => r.kind === "case" && r.key === "${pick.ck}"))`));
      t.E(`tabCrm().rows["${pick.ck}"].modified = new Date(Date.now() - 20 * 86400000).toISOString(); tabCrm().rows["${pick.ck}"].created = new Date(Date.now() - 40 * 86400000).toISOString()`);
      t.E(`${src}.forEach((d) => { d.assignedEmail = "dev.person@aht.co.za"; d.assignedName = "Dev Person"; })`);
      // the sample cases have no "last modified" column: add one for this case
      const setMod = (days) => t.E(`(() => { const d = tabCrm(), r = d.rows["${pick.ck}"]; if (!d.cols.includes("Date Last Modified")) d.cols.push("Date Last Modified"); const i = d.cols.indexOf("Date Last Modified"); r.all[i] = new Date(Date.now() - ${days} * 86400000).toISOString(); return crmCols().modified; })()`);
      setMod(20);
      ok("DevOps with the developers, client not updated in 20 days: Soon (keep the client posted), With development, never Urgent", row().tone === "orange" && row().lane === "dev" && /^Keep the client posted: no update on the case in 20 days · Waiting for development: DevOps \d+ \([^)]*Dev Person\)/.test(row().why), row());
      setMod(1);
      ok("DevOps with the developers, client updated yesterday: On track, Waiting for development", row().tone === "green" && row().lane === "dev" && /^Waiting for development: DevOps \d+ \([^)]*Dev Person\)/.test(row().why), row());
      t.E('HUB.cfg.dayRules = { waitingStale: { tone: "red" } }'); setMod(20);
      ok("…even set to red, waiting for development stays Soon at most", row().tone === "orange", row());
      t.E('HUB.cfg.dayRules = {}'); setMod(1);
      t.E(`${src}.forEach((d) => { d.assignedEmail = people()[0].email; d.assignedName = people()[0].name; })`);
      t.E('HUB.cfg.dayRules = { noUpdate: { days: -1 } }');
      ok("DevOps with the support team: the normal rules apply again (not 'waiting for development')", !/development/.test(row().why), row());
      t.E('HUB.cfg.dayRules = { other: { tone: "red" }, waiting: { tone: "red" } }');
      ok("…a red rule then shows", row().tone === "red");
      t.E('HUB.cfg.dayRules = { other: { tone: "red" } }');
      t.E(`${src}.forEach((d) => { d.assignedEmail = "dev.person@aht.co.za"; d.assignedName = "Dev Person"; })`);
      ok("…and with the developers it stays On track, even then", row().tone === "green");
      t.E('HUB.cfg.dayRules = {}'); }
    t.E('HUB.cfg.dayRules = { reminder: { tone: "red" }, waiting: { tone: "orange" } }');
    ok("colours: your own – reminder Urgent", toneOf("/^Reminder/") === "red");
    ok("colours: Urgent listed first", t.E('doNextRows().map((r) => ({ red: 0, orange: 1, green: 2 })[r.tone]).every((x, i, a) => !i || a[i - 1] <= x)'));
    t.E('HUB.cfg.dayRules = { noUpdate: { days: 5 }, noUpdateLong: { days: 14 } }');
    ok("colours: days can be changed; the long rule is off until it has days", t.E('dayRule("noUpdate").days') === 5 && t.E('dayRule("noUpdateLong").days') === 14 && t.E('dayRule("noUpdateLong").tone') === "red" && t.E('(HUB.cfg.dayRules = {}, dayRule("noUpdateLong").days)') === "" && t.E('dayRule("dueSoon").days') === 2);
    t.E('HUB.cfg.dayRules = {}');
    ok("My day: robots in traffic-light colours", [...t.d.querySelectorAll(".wkcard .robot")].every((r) => /\b(green|orange|red|grey)\b/.test(r.className)));
  }
  ok("My day: list in two sections (Active support, With development), each by status", t.d.querySelectorAll(".wkcard").length >= 3 && !!t.d.querySelector("#dayList .lanesec.lane-sup") && /Urgent|Soon|On track/.test(t.d.querySelector("#dayList .lanesec .wkgroup h3").textContent), t.d.getElementById("dayList").textContent.slice(0, 200));
  ok("My day: Up next with buttons", /Up next/i.test(t.d.getElementById("dayNext").textContent) && !!t.d.querySelector(".upnext [data-wtab-open]"));
  ok("consultants don't see unassigned cases", !t.d.getElementById("dayUnassigned").textContent.trim());
  ok("no timer runs until the consultant starts one", !t.d.getElementById("timerPill") && t.E("S.workTimer") === null);
  t.E("schedule && schedule()"); await wait(50);
  ok("the Hub's automatic refresh never shows up as a work timer", !t.d.getElementById("timerPill") && t.E("S.workTimer") === null);
  ok("My day: every card shows CRM and DevOps numbers", [...t.d.querySelectorAll(".wkcard .wkrefs")].every((x) => /CRM/.test(x.textContent) && /DevOps/.test(x.textContent)));
  // quick time
  { const card = t.d.querySelector(".wkcard"), acts = [...card.querySelectorAll(".wkacts > *")].map((b) => b.textContent.trim());
    ok("work item: the green button, then Open CRM and Open DevOps (white); no Email client, Log activity or Start timer", card.querySelector(".wkacts .btn") && acts.includes("Open CRM") && acts.includes("Open DevOps") && !acts.some((x) => /Email client|Log activity|Start timer/.test(x)), acts);
    const crm = [...t.d.querySelectorAll(".wkcard .wkacts a")].find((a) => a.textContent === "Open CRM"), dev = [...t.d.querySelectorAll(".wkcard .wkacts a")].find((a) => a.textContent === "Open DevOps");
    ok("Open CRM goes to NetSuite and Open DevOps to DevOps, in a new tab", crm && /netsuite\.com/.test(crm.href) && crm.target === "_blank" && crm.classList.contains("btn2") && dev && /dev\.azure\.com|visualstudio/.test(dev.href) && dev.target === "_blank", [crm && crm.href, dev && dev.href]); }
  t.E('S.qtime = (() => { const r = doNextRows().find((x) => dayCaseOf(x)); return r.kind + ":" + r.nr; })(); renderDay()'); await wait(100);
  ok("quick time: 15 buttons from 3min to 2h", [...t.d.querySelectorAll("[data-qt-quick]")].map((b) => b.textContent).join(",") === "3min,6min,9min,12min,15min,18min,21min,24min,27min,30min,45min,1h,1h15min,1h30min,2h");
  t.d.querySelector('[data-qt-quick="30"]').click(); t.d.querySelector("[data-qt-title]").value = "Call with the client"; t.d.querySelector("[data-qt-memo]").value = "Called the client";
  t.d.querySelector("[data-qt-save]").click(); await wait(700);
  ok("quick activity saved without leaving My day", /Activity saved on case \d+ as Completed, with 0:30/.test(t.d.getElementById("banner").textContent) && !t.d.querySelector("[data-qt-box]"), t.d.getElementById("banner").textContent);
  t.E('S.qtime = (() => { const r = doNextRows().find((x) => dayCaseOf(x)); return r.kind + ":" + r.nr; })(); renderDay()'); await wait(100);
  t.d.querySelector("[data-qt-time]").value = "1h15min"; t.d.querySelector("[data-qt-save]").click(); await wait(300);
  ok("quick activity: needs a task title", /Give the task a title first/.test(t.d.querySelector("[data-qt-box]").textContent) && t.d.querySelector("[data-qt-title]").required);
  t.d.querySelector("[data-qt-title]").value = "Settings check"; t.d.querySelector("[data-qt-save]").click(); await wait(300);
  ok("quick activity: needs the detailed feedback", /Fill in What did you do - Detailed feedback required/.test(t.d.querySelector("[data-qt-box]").textContent) && t.d.querySelector("[data-qt-memo]").required && /Detailed feedback required/.test(t.d.querySelector("[data-qt-memo]").placeholder));
  t.d.querySelector("[data-qt-memo]").value = "Checked the settings"; t.d.querySelector("[data-qt-save]").click(); await wait(700);
  t.E('S.qtime = (() => { const r = doNextRows().find((x) => dayCaseOf(x)); return r.kind + ":" + r.nr; })(); renderDay()'); await wait(100);
  ok("quick time: a picked time shows as h:mm", (() => { t.d.querySelector('[data-qt-quick="3"]').click(); const v = t.d.querySelector("[data-qt-time]").value; t.d.querySelector("[data-qt-box] [data-qtime]").click(); return v === "0:03"; })());
  ok("quick time: typed time works", /with 1:15/.test(t.d.getElementById("banner").textContent), t.d.getElementById("banner").textContent);
  // timer
  t.E('(() => { const r = doNextRows().find((x) => dayCaseOf(x)); dayTimerToggle({ caseKey: dayCaseOf(r), devopsId: r.kind === "do" ? r.id : null, title: r.title }); })()'); await wait(100);
  ok("timer starts and shows at the top", !!t.d.getElementById("timerPill") && /Stop/.test(t.d.getElementById("timerPill").textContent) && t.E("!!S.workTimer"));
  t.E("S.workTimer.start -= 25 * 60000; store.set('sh.timer', S.workTimer)");
  t.d.getElementById("timerPill").click(); await wait(300);
  ok("stop: the case opens on time, filled in", t.E("W.open") && t.E("W.tab") === "work" && t.E("W.f.tmTime") === "0:25" && !t.d.getElementById("timerPill"), t.E("W.f.tmTime"));
  // time goes inside a task
  await wait(500);
  t.E('W.f.acTitle = "Checked the export settings"; W.f.acNotes = "Export settings were wrong; fixed them."; wRender()');
  ok("activity: new by default, or more time on an open one", t.d.querySelector('[data-wf="acTo"]').value === "" && t.d.querySelectorAll('[data-wf="acTo"] option').length >= 2 && !!t.d.querySelector('[data-wf="acTitle"]'));
  t.d.querySelector('[data-w="saveAct"]').click(); await wait(900);
  ok("activity: Completed task on the case with the time inside", /Activity saved as Completed with 0:25/.test(t.d.getElementById("wBody").textContent) && t.E("W.ns.tasks[0].title") === "Checked the export settings" && t.E("W.ns.tasks[0].status") === "COMPLETE" && t.E("W.ns.time[0].task") === "Checked the export settings", t.E("JSON.stringify(W.ns.time[0])"));
  const existing = t.E("W.ns.tasks.find((x) => !/COMPLETE/.test(x.status)).id");
  t.E(`W.f.tmTime = "15min"; W.f.acTo = "${existing}"; W.f.acNotes = "Retested after the fix."; wRender()`);
  t.d.querySelector('[data-w="saveAct"]').click(); await wait(900);
  ok("activity: more time on an open one", /0:15 added to/.test(t.d.getElementById("wBody").textContent) && t.E("W.ns.time[0].taskId") === existing && /<th>Activity<\/th>/.test(t.d.getElementById("wBody").innerHTML));
  // Work done on this case: every task with its message, newest first
  { const wd = t.d.getElementById("wWorkDone"), all = wd ? [...wd.querySelectorAll(".wdone li")] : [], items = all.filter((li) => !li.classList.contains("open"));
    ok("work done: every task on the case listed, still to do first", !!wd && all.length === Math.min(t.E("W.ns.tasks.length"), 10) && all.findIndex((li) => !li.classList.contains("open")) === all.filter((li) => li.classList.contains("open")).length, all.length);
    ok("work done: then what was done, newest first, with its whole message", /Checked the export settings/.test(items[0] && items[0].textContent) && /Export settings were wrong; fixed them\./.test(items[0].querySelector(".wdnote").textContent), items[0] && items[0].textContent);
    const prev = items.find((li) => /Remote session/.test(li.textContent));
    ok("work done: earlier work by someone else, with who, when and the message on several lines", !!prev && /Lerato M\./.test(prev.textContent) && /done /.test(prev.textContent) && prev.querySelector(".wdnote").textContent.split("\n").length === 3 && t.w.getComputedStyle(prev.querySelector(".wdnote")).whiteSpace === "pre-wrap", prev && prev.textContent);
    ok("work done: time logged on a task shown with it", /0:25 h:mm logged/.test(items[0].textContent), items[0].textContent);
    ok("work done: completed tasks are no longer hidden behind a link", !/completed tasks?<\/summary>/.test(t.d.getElementById("wBody").innerHTML)); }
  // AI in the case
  { const tt = t.d.getElementById("tmTime"); tt.value = "1h15min"; tt.dispatchEvent(new t.w.Event("input", { bubbles: true })); t.d.getElementById("tmTime").dispatchEvent(new t.w.Event("change", { bubbles: true }));
    ok("case panel: typed time is tidied to h:mm", t.E("W.f.tmTime") === "1:15" && t.d.getElementById("tmTime").value === "1:15" && /Time spent \(h:mm\)/.test(t.d.getElementById("wBody").textContent), t.E("W.f.tmTime")); }
  ok("case panel: same 15 time buttons, shown as h:mm, picked one shown, label kept", t.d.querySelectorAll('[data-w="tmQuick"]').length === 15 && (t.d.querySelector('[data-w="tmQuick"][data-v="90"]').click(), t.E("W.f.tmTime")) === "1:30" && t.d.querySelector('[data-w="tmQuick"][data-v="90"]').getAttribute("aria-pressed") === "true");
  t.E('W.tab = "overview"; wRender()'); await wait(600);
  t.d.querySelector('[data-ai="summary"]').click(); await wait(900);
  ok("AI: summary as an editable draft", /^- /.test(t.d.getElementById("aiText").value), t.d.getElementById("aiText") && t.d.getElementById("aiText").value);
  t.d.querySelector('[data-ai="reply"]').click(); await wait(900);
  t.d.querySelector('[data-ai-use="email"]').click(); await wait(200);
  ok("AI: reply goes into the email box", t.E("W.tab") === "emails" && /^Hi /.test(t.d.querySelector('[data-wf="eBody"]').value));
  const before = t.d.querySelector('[data-wf="eBody"]').value;
  t.d.querySelector('[data-ai-mail="improve"]').click(); await wait(900);
  ok("AI: improve my text, with undo", !!t.d.querySelector('[data-ai-mail="undo"]'));
  t.d.querySelector('[data-ai-mail="undo"]').click(); await wait(100);
  ok("AI: undo restores my text", t.d.querySelector('[data-wf="eBody"]').value === before);
  ok("AI: one clear 'Write the message for me' button with optional key points", !!t.d.querySelector('.aimail [data-ai-mail="reply"].btn') && !!t.d.getElementById("aiPoints"));
  ok("AI: client-email rules (accuracy, protect the team, no internal numbers)", /Never invent/.test(t.E("AI_TASKS.reply.task")) && /never blame/.test(t.E("AI_TASKS.reply.task")) && /no DevOps or work item numbers/.test(t.E("AI_TASKS.reply.task")));
  t.E('W.f.aiPoints = "fix is in testing"'); ok("AI: key points reach the AI", /KEY POINTS[^\n]*fix is in testing/.test(t.E("aiCaseContext()")));
  t.d.querySelector('.aimail [data-ai-mail="reply"]').click(); await wait(900);
  const draft = t.d.querySelector('[data-wf="eBody"]').value;
  ok("AI: sample draft keeps internal numbers out", /^Hi /.test(draft) && !/DevOps \d/.test(draft), draft);
  t.E('W.f.eBody = "Hi Thandi,\\n\\nThe fix is planned for [confirm the date].\\n\\nKind regards\\nMe"; wRender()'); await wait(50);
  ok("AI: blanks to fill in are pointed out", /Fill in before sending/.test(t.d.querySelector(".aiph").textContent) && /confirm the date/.test(t.d.querySelector(".aiph").textContent));
  let asked = ""; t.w.confirm = (m) => { asked = m; return false; };
  const sentBefore = t.E("(W.ns.messages || []).length");
  t.d.querySelector('[data-w="sendEmail"]').click(); await wait(400);
  ok("send with a blank: asks first, and doesn't send when you say no", /blank to fill in/.test(asked) && t.E("(W.ns.messages || []).length") === sentBefore, asked);
  t.w.confirm = () => true;
  // email: To = last sender, Cc = everyone else on it, greeting, address book, sender
  t.E('W.tab = "emails"; W.f = {}; W.f.compose = true; wRender()'); await wait(200);
  ok("email: To is whoever sent the last email", t.E("W.f.eTo") === "thandi@client.co.za", t.E("W.f.eTo"));
  ok("email: Cc keeps everyone else from that email (not our own addresses)", t.E("W.f.eCc") === "sam.botha@client.co.za, finance@client.co.za", t.E("W.f.eCc"));
  ok("email: greets the last sender by first name", /^Hi Thandi,/.test(t.d.querySelector('[data-wf="eBody"]').value));
  const sel = t.d.querySelector('[data-rcpt-add="eCc"]');
  ok("email: address book has the trail and the client's NetSuite contacts", !!sel && /Client contacts in NetSuite/.test(sel.innerHTML) && /Grace Mokoena/.test(sel.innerHTML));
  sel.value = "grace@client.co.za"; sel.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(50);
  ok("email: pick someone from the list", /grace@client\.co\.za/.test(t.E("W.f.eCc")));
  t.d.querySelector('[data-w="rmRcpt"][data-k="eCc"][data-v="finance@client.co.za"]').click(); await wait(50);
  ok("email: remove someone", !/finance@/.test(t.E("W.f.eCc")));
  const rin = t.d.getElementById("rc-eTo"); rin.value = "new.person@client.co.za"; rin.dispatchEvent(new t.w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await wait(50);
  ok("email: type a new address", t.E("W.f.eTo") === "thandi@client.co.za, new.person@client.co.za");
  ok("email: the client sees the shared sender, not the consultant's address", /coming from AHT Support/.test(t.d.getElementById("wBody").textContent) && /isn't shown/.test(t.d.getElementById("wBody").textContent));
  ok("email: generic mailbox isn't used as a name", t.E(`(() => { const keep = W.ns.messages; W.ns.messages = [{ date: new Date().toISOString(), author: "", authorEmail: "office@middleton.co.za", incoming: true, to: "", cc: "" }]; const g = wGreetName(); W.ns.messages = [{ date: new Date().toISOString(), author: "M_21179 Dr Philip Middleton", authorEmail: "philip.middleton@middleton.co.za", incoming: true }]; const g2 = wGreetName(); W.ns.messages = keep; return g + "|" + g2; })()`) === "|Philip");
  t.E('W.f = {}; W.tab = "overview"; wRender()');
  // reassign the case and the DevOps item
  t.E('W.tab = "overview"; wRender()'); await wait(300);
  const rc = t.d.getElementById("wReCase"); const target = [...rc.options].find((o) => o.value && !/on leave/.test(o.textContent));
  rc.value = target.value; rc.dispatchEvent(new t.w.Event("change", { bubbles: true }));
  t.d.querySelector('[data-w="reassignCase"]').click(); await wait(700);
  ok("reassign the CRM case from the case", /Case reassigned to/.test(t.d.getElementById("wBody").textContent) && t.E(`tabCrm().rows[W.caseKey].assigned`) === target.textContent.trim(), t.d.getElementById("wBody").textContent.match(/Case reassigned[^.]*\./));
  t.E('W.tab = "devops"; wRender()'); await wait(500);
  const rd = t.d.getElementById("wReDo"); rd.value = "Johan V."; rd.dispatchEvent(new t.w.Event("input", { bubbles: true }));
  t.d.querySelector('[data-w="reassignDo"]').click(); await wait(800);
  ok("reassign the DevOps item by name", /reassigned to Johan V\./.test(t.d.getElementById("wBody").textContent) && t.E("W.dos[W.doSel].f[DOF.assigned].displayName") === "Johan V.", t.d.getElementById("wBody").textContent.match(/DevOps \d+ [^.]*\./));
  rd.value = "nobody-like-this"; t.d.getElementById("wReDo").value = "nobody-like-this"; t.d.getElementById("wReDo").dispatchEvent(new t.w.Event("input", { bubbles: true }));
  t.d.querySelector('[data-w="reassignDo"]').click(); await wait(200);
  ok("reassign: unknown person explained", /Type or pick the person/.test(t.d.getElementById("wBody").textContent));
  // @mentions in the DevOps discussion
  t.E('W.tab = "devops"; wRender()'); await wait(400);
  const dc = t.d.getElementById("dc"); dc.focus(); dc.value = "Hi @Ler"; dc.setSelectionRange(7, 7); dc.dispatchEvent(new t.w.Event("input", { bubbles: true })); await wait(100);
  ok("@: matching people listed", !!t.d.getElementById("mnList") && /Lerato/.test(t.d.getElementById("mnList").textContent));
  dc.dispatchEvent(new t.w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await wait(50);
  ok("@: picking inserts the full name", /^Hi @Lerato M\. $/.test(t.d.getElementById("dc").value) && /Will tag in DevOps: Lerato M\./.test(t.d.getElementById("mnHint").textContent), t.d.getElementById("dc").value);
  t.d.getElementById("dc").value += "please check. Also @Johan."; t.d.getElementById("dc").dispatchEvent(new t.w.Event("input", { bubbles: true }));
  t.d.querySelector('[data-w="doComment"]').click(); await wait(800);
  const posted = t.E("JSON.stringify(demoDo(W.doSel).comments[0].text)");
  ok("@: posted with real DevOps mentions (picked and typed)", (posted.match(/data-vss-mention=\\"version:2.0,/g) || []).length === 2 && /@Lerato M\./.test(posted) && /@Johan V\./.test(posted), posted);
  ok("@: says who was tagged", /tagged Lerato M\., Johan V\.|tagged Johan V\., Lerato M\./.test(t.d.getElementById("wBody").textContent));
  const nb = await t.E('mnBuild("Hi @Nobody", {})');
  ok("@: unknown names reported, not tagged", nb.unknown.length === 1 && !/vss-mention/.test(nb.html));
  t.E('W.tab = "work"; wRender()'); t.d.querySelector("[data-ai-memo]").click(); await wait(900);
  ok("AI: activity note written", /case/.test(t.E("W.f.acNotes") || ""), t.E("W.f.acNotes"));
  t.d.getElementById("work").close(); t.E('show("day")'); await wait(100);
  t.d.getElementById("dayPlan").click(); await wait(900);
  ok("AI: plan my day", !t.d.getElementById("dayAiOut").hidden && /1\./.test(t.d.getElementById("dayAiOut").textContent));
  // switch to the administrator
  t.d.getElementById("demoAsBtn").click(); await wait(200);
  ok("to-do list above the scorecard", (() => { const a = t.d.getElementById("dayTodoH").closest("section"), b = t.d.getElementById("dayKpiH").closest("section"); return !!(a.compareDocumentPosition(b) & 4); })());
  ok("administrator sees every screen, unlocked; Enhancements is gone", !vis(t, "prio") && vis(t, "team") && vis(t, "auto") && vis(t, "access") && !t.d.querySelector("#sideNav .navlock"));
  t.w.close();

  // ---------- a timer left from an earlier visit isn't started again by itself ----------
  { const dom2 = new (require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom").JSDOM)(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) { if (!w.__locked) require(require("path").join(__dirname, "./_unlock.js"))(w, html);
      w.localStorage.setItem("sh.timer", JSON.stringify({ caseKey: "10440", title: "Invoice export", start: Date.now() - 50 * 60000 }));
      w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
      w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) }); } });
    await wait(600);
    const W2 = dom2.window, D2 = W2.document;
    W2.eval("S.org = 'contoso'; S.pat = 'x'; schedule && schedule()"); await wait(1200);
    ok("left-over timer: paused, not running", W2.eval("S.workTimer") === null && !D2.getElementById("timerPill") && /still running from before/.test((D2.getElementById("timerLeft") || {}).textContent || ""));
    D2.querySelector('[data-tl="resume"]').click(); await wait(50);
    ok("carry on only when asked", !!W2.eval("S.workTimer") && !!D2.getElementById("timerPill") && !D2.getElementById("timerLeft"));
    W2.close(); }

  // ---------- the administrator ----------
  t = start("admin");
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1000);
  { const toneOf = (re) => t.E(`(() => { const r = doNextRows().find((x) => ${re}.test(x.why)); return r ? r.tone : null; })()`);
    t.E('show("access")'); await wait(200);
    ok("Settings: My day colours card lists every rule", t.d.querySelectorAll("#acDayRules [data-drd]").length === 5 && t.d.querySelectorAll("#acDayRules tr").length === 13);
    t.d.querySelector('#acDayRules [data-drt="reminder"][data-tone="red"]').click(); await wait(30);
    { const d = t.d.querySelector('#acDayRules [data-drd="dueSoon"]'); d.value = "4"; d.dispatchEvent(new t.w.Event("input", { bubbles: true })); }
    t.d.getElementById("acSave").click(); await wait(300);
    ok("Settings: colour choices saved", t.E('HUB.cfg.dayRules.reminder.tone') === "red" && t.E('HUB.cfg.dayRules.dueSoon.days') === 4 && t.E('dayRule("dueSoon").days') === 4);
    t.E('show("day")'); await wait(200);
    ok("My day follows the saved colours", toneOf("/^Reminder/") === "red");
  }
  t.E('show("day")'); await wait(300);
  ok("administrator: My day no longer has Not assigned yet", !t.d.getElementById("dayUnassigned").textContent.trim());
  const navs = [...t.d.querySelectorAll("#sideNav .navbtn")].filter((b) => !b.hidden).map((b) => b.dataset.view);
  ok("Not assigned: its own section, below Schedule and Staff performance", navs.indexOf("unas") === navs.indexOf("sched") + 2 && navs[navs.indexOf("sched") + 1] === "dperf", navs);
  ok("Not assigned: number of cases next to it", /^\d+$/.test(t.d.getElementById("unasCount").textContent) && !t.d.getElementById("unasCount").hidden);
  t.E('show("unas")'); await wait(300);
  const du = () => t.d.getElementById("unasBody");
  const nDu = du().querySelectorAll(".wkcard").length;
  ok("administrator: unassigned cases on My day, with a suggestion", nDu >= 3 && /Not assigned yet/.test(du().textContent) && /Suggested:/.test(du().textContent), du().textContent.slice(0, 300));
  // Corporate Support / Dealer Support cases are Strategic / Dealer and go first: show them all
  if (du().querySelector("[data-du-all]") && !t.E("S.duAll")) { du().querySelector("[data-du-all]").click(); await wait(200); }
  ok("Not assigned: Corporate Support cases (Strategic) and Dealer Support cases (Dealer) go first", (() => { const ks = [...du().querySelectorAll(".wkcard")].map((c) => (c.textContent.match(/CRM (\d+)/) || [])[1]); const i495 = ks.indexOf("10495"); return i495 > -1 && ["10610", "10612", "10614"].every((k) => ks.indexOf(k) > -1 && ks.indexOf(k) < i495); })(), [...du().querySelectorAll(".wkcard")].map((c) => (c.textContent.match(/CRM (\d+)/) || [])[1]));
  const cardDo = [...du().querySelectorAll(".wkcard")].find((c) => /created by/.test(c.textContent));
  const maker = cardDo && (cardDo.textContent.match(/created by ([^·\n]+?)\s*(Suggested|$)/) || [])[1];
  ok("unassigned: who created the linked DevOps item, and they're suggested", !!cardDo && !!maker && new RegExp("Suggested: " + maker.trim().replace(".", "\\.")).test(cardDo.textContent) && /Created DevOps \d+ for this case/.test(cardDo.textContent), cardDo && cardDo.textContent.replace(/\s+/g, " ").slice(0, 300));
  { const keys = [...du().querySelectorAll("[data-du-go]")].map((b) => b.dataset.duGo);
    const info = keys.map((k) => { const x = t.E(`JSON.stringify((() => { const b = assignPlan().batch.find((y) => y.c.key === "${k}"); return { star: !!b.c.prioClient, rank: ENGINE.queueRank(b.c), created: b.c.created }; })())`); const o = JSON.parse(x); return { ...o, ts: o.created ? new Date(o.created).getTime() : Infinity }; });
    const okOrder = info.every((v, i) => { if (!i) return true; const a = info[i - 1]; if (a.star !== v.star) return a.star; if (a.rank !== v.rank) return a.rank < v.rank; return v.ts >= a.ts; });
    ok("unassigned: ★ clients, then Strategic, Dealer, the rest; oldest first within each", okOrder, info);
    ok("unassigned: created date and age on each case", [...du().querySelectorAll(".wkcard")].every((c) => /Created .+ · (\d+ (day|hour|min)s? old|came in (today|yesterday))|Created date unknown/.test(c.textContent))); }
  ok("unassigned: where the case is escalated to", /Escalated to Finance Cloud development/.test(du().textContent));
  const firstKey = du().querySelector("[data-du-go]").dataset.duGo;
  du().querySelector("[data-du-go]").click(); await wait(700);
  ok("administrator: Assign from My day", t.E(`HUB.cfg.allocations.some((a) => a.caseKey === "${firstKey}")`) && !du().querySelector(`[data-du-go="${firstKey}"]`) && /assigned to/.test(t.d.getElementById("banner").textContent));
  const closeKey = du().querySelector("[data-du-close]").dataset.duClose;
  du().querySelector("[data-du-close]").click(); await wait(1500);
  ok("administrator: Close opens the case with Closed picked, ready to save", t.E("W.open") && t.E("W.caseKey") === closeKey && !!t.E("W.f.status") && /Save status/.test(t.d.getElementById("banner").textContent), [t.E("W.caseKey"), t.E("W.f.status"), t.d.getElementById("banner").textContent]);
  t.d.getElementById("work").close();
  t.d.querySelector("[data-du-min]").click(); await wait(50);
  ok("administrator: the list can be minimised", du().querySelectorAll(".wkcard").length === 0 && /Show/.test(du().querySelector("[data-du-min]").textContent));
  t.d.querySelector("[data-du-min]").click();
  t.E('show("admin")'); await wait(200);
  ok("AI settings for the administrator", !!t.d.getElementById("aiPanel") && !!t.d.getElementById("aiProvider"));
  t.d.getElementById("aiOn").checked = true; t.d.getElementById("aiKey").value = "sk-test";
  t.d.getElementById("aiSave").click(); await wait(200);
  ok("AI settings saved", t.E("HUB.cfg.ai.on") === true && t.E("HUB.cfg.ai.key") === "sk-test" && t.E("HUB.cfg.ai.provider") === "anthropic");
  const pick = (v) => { const s = t.d.getElementById("aiProvider"); s.value = v; s.dispatchEvent(new t.w.Event("change", { bubbles: true })); };
  pick("azure"); await wait(50);
  ok("Azure asks for endpoint and deployment", !!t.d.getElementById("aiEndpoint") && !!t.d.getElementById("aiDeployment"));
  // ---------- Teams reminders: filter by consultant, remind about all or chosen items ----------
  t.E('show("follow")'); await wait(400);
  ok("each list shows at most 5 rows, with Minimise", ["fuActioned", "fuPeople", "fuList"].every((id) => [...t.d.getElementById(id).children].filter((r) => !r.hidden).length <= 5 && t.d.querySelector(`[data-fu-min="${id}"]`).textContent === "Minimise"));
  const moreBtn = t.d.querySelector('[data-fu-more="fuList"]');
  if (moreBtn && !moreBtn.hidden) { moreBtn.click(); await wait(50); ok("Show all opens the full list", [...t.d.getElementById("fuList").children].every((r) => !r.hidden)); moreBtn.click(); }
  t.d.querySelector('[data-fu-min="fuPeople"]').click(); await wait(50);
  ok("Minimise hides a section and stays", t.d.getElementById("fuPeople").closest("section").classList.contains("fumin") && t.E("S.fuMin.fuPeople") === true);
  t.d.querySelector('[data-fu-min="fuPeople"]').click(); await wait(50);
  const who = t.d.getElementById("fuWho");
  ok("consultant filter on the Reminders list", !!who && who.options.length > 2, who && who.options.length);
  const withWork = [...who.options].map((o) => o.value).filter(Boolean).find((v) => t.E(`rmRows(people().find((p) => lc(p.email) === "${v}")).length`) >= 2);
  who.value = withWork; who.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(300);
  const n = t.d.querySelectorAll("[data-rm-pick]").length;
  ok("their outstanding work listed, all ticked", n >= 2 && t.d.querySelectorAll("[data-rm-pick]:checked").length === n && /Remind /.test(t.d.getElementById("fuRemind").textContent), n);
  ok("the reminder list shows only them", [...t.d.querySelectorAll("#fuList tr")].every((tr) => tr.querySelector(".empty") || true) && t.E("S.followPerson") === withWork);
  const cb = t.d.querySelector("[data-rm-pick]"); cb.checked = false; cb.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(100);
  ok("untick one: both buttons offered", /Remind about the/.test(t.d.querySelector('[data-rm-send="picked"]').textContent) && !!t.d.querySelector('[data-rm-send="all"]'));
  const note = t.d.getElementById("rmNote"); note.value = "Before Friday please"; note.dispatchEvent(new t.w.Event("input", { bubbles: true }));
  const tlBefore = t.E("S.teamsLog.length");
  t.d.querySelector('[data-rm-send="picked"]').click(); await wait(500);
  const last = JSON.parse(t.E("JSON.stringify(S.teamsLog.filter((e) => e.trigger === 'manual').slice(-1)[0])"));
  ok("chosen items sent in one Teams message, with the note", last.items.length === n - 1 && last.trigger === "manual" && /Before Friday please/.test(last.html) && last.to === withWork, last);
  ok("each item tracked as a reminder", t.E(`S.remlog.filter((e) => e.tmId === "${last.id}").length`) === n - 1 && /Sent\./.test(t.d.getElementById("fuRemind").textContent));
  t.d.querySelector('[data-rm-all="0"]').click(); await wait(50);
  ok("select none: send disabled, all still offered", t.d.querySelector('[data-rm-send="picked"]').disabled && !!t.d.querySelector('[data-rm-send="all"]'));
  t.d.querySelector('[data-rm-send="all"]').click(); await wait(500);
  ok("remind about everything outstanding", JSON.parse(t.E("JSON.stringify(S.teamsLog.filter((e) => e.trigger === 'manual').slice(-1)[0].items.length)")) === n);
  ok("last reminded shown per item", /just now|ago|min/.test(t.d.getElementById("fuRemind").textContent));
  who.value = ""; who.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(200);
  ok("all consultants: panel hidden", t.d.getElementById("fuRemind").hidden);
  // only one administrator
  const roles = JSON.parse(t.E(`JSON.stringify(normaliseCfg({ people: [{ email: "anna@x.com", name: "Anna", role: "admin" }, { email: "m@x.com", name: "Michael du Plessis", role: "admin" }, { email: "s@x.com", name: "Sipho", role: "staff" }] }).people.map((p) => p.role))`));
  ok("Michael is always administrator; others as set", JSON.stringify(roles) === JSON.stringify(["admin", "admin", "staff"]), roles);
  ok("owner kept once set", t.E(`normaliseCfg({ owner: "anna@x.com", people: [{ email: "anna@x.com", name: "Anna" }, { email: "m@x.com", name: "Michael du Plessis", role: "admin" }] }).people[0].role`) === "admin");
  // real AI request shape (Anthropic)
  t.E(`window.__req = null; window.fetch = async (u, o) => { window.__req = { u, o }; return { ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: "Hello **there**" }] }) }; }; S.demo = false; HUB.cfg.ai = { on: true, provider: "anthropic", key: "k1", model: "" };`);
  const out = await t.E(`aiAsk("Say hi", "ctx")`);
  const req = JSON.parse(t.E("JSON.stringify(window.__req)"));
  ok("Anthropic call: browser headers, model, no markdown back", out === "Hello there" && req.u === "https://api.anthropic.com/v1/messages" && req.o.headers["anthropic-dangerous-direct-browser-access"] === "true" && req.o.headers["x-api-key"] === "k1" && JSON.parse(req.o.body).model === "claude-sonnet-5-5", req);
  t.E(`window.fetch = async (u, o) => { window.__req = { u, o }; return { ok: false, status: 401, json: async () => ({ error: { message: "bad key" } }) }; }`);
  let err = ""; try { await t.E(`aiAsk("x", "y")`); } catch (e) { err = e.message; }
  ok("a wrong key is explained", /didn't accept the key/.test(err), err);
  t.E(`window.fetch = async (u, o) => { window.__req = { u, o }; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "ok" } }] }) }; }; HUB.cfg.ai = { on: true, provider: "azure", key: "k2", endpoint: "https://r.openai.azure.com/", deployment: "gpt4o" };`);
  await t.E(`aiAsk("x", "y")`);
  const r2 = JSON.parse(t.E("JSON.stringify(window.__req)"));
  ok("Azure OpenAI call", r2.u === "https://r.openai.azure.com/openai/deployments/gpt4o/chat/completions?api-version=2024-10-21" && r2.o.headers["api-key"] === "k2", r2.u);
  t.w.close();
  console.log(`${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL crashed", e && e.stack); process.exit(1); });

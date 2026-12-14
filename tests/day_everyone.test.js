// My day for Everyone, half days off, and cases of people who are away (sample mode). run: node tests/day_everyone.test.js
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 400)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
function start(as) {
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
    w.localStorage.setItem("sh.demoAs", JSON.stringify(as));
    require(require("path").join(__dirname, "./_unlock.js"))(w, html);
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true; w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
(async () => {
  const t = start("admin");
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1500);
  t.E('show("day")'); await wait(200);
  const opts = [...t.d.querySelectorAll("#dayAs option")].map((o) => o.value);
  ok("Show My day for: Everyone is offered", opts[0] === "" && opts[1] === "*", opts);
  const mine = t.d.querySelectorAll(".wkcard").length || t.d.querySelectorAll("#dayList tbody tr").length;
  t.d.getElementById("dayAs").value = "*"; t.d.getElementById("dayAs").dispatchEvent(new t.w.Event("change")); await wait(600);
  ok("Everyone: heading and read-only note", /Everyone's day/.test(t.d.getElementById("dayHello").textContent) && /everyone's/.test(t.d.getElementById("dayViewing").textContent) && !t.d.getElementById("dayViewing").hidden);
  const rows = JSON.parse(t.E("JSON.stringify(doNextRows(dayPerson()).map((r) => r.owner))"));
  ok("Everyone: the whole team's work, each with whose it is", rows.length > mine && new Set(rows).size >= 3 && rows.every(Boolean), [mine, rows.length, [...new Set(rows)]]);
  ok("Everyone: names on the tickets", t.d.querySelectorAll("#dayList .schedwho").length > 0);
  ok("Everyone: scorecard and to-dos hidden, schedule shows everyone", t.d.getElementById("dayKpis").closest("section").hidden && t.d.getElementById("dayTodos").closest("section").hidden && /everyone/i.test(t.d.getElementById("daySchedH").textContent));
  const tile = t.d.querySelector('[data-dtile="issues"]');
  const iss = JSON.parse(t.E("(() => { const x = dayIssues(doNextRows(dayPerson())); return JSON.stringify({ total: x.total, both: x.both, c: x.crmOnly, d: x.doOnly, lead: x.lead.size }); })()"));
  ok("Everyone: a Total issues bubble", tile && /Total issues/.test(tile.textContent) && Number(tile.querySelector(".v").textContent) === iss.total && /in CRM and DevOps/.test(tile.textContent), iss);
  ok("issues: a case and its DevOps items count once", iss.total === iss.both + iss.c + iss.d && iss.total < rows.length && iss.both > 0 && iss.lead === iss.total, iss);
  tile.click(); await wait(300);
  ok("issues: clicking shows one ticket per issue", (t.d.querySelectorAll("#dayList .wkcard").length || t.d.querySelectorAll("#dayList tbody tr").length) === Math.min(iss.total, t.E("S.dayLimit")));
  tile.click(); await wait(100);
  const unit = JSON.parse(t.E(`JSON.stringify((() => { const x = dayIssues([
    { kind: "case", nr: "1", refs: { cases: ["1"], dos: [10] }, rank: 5 }, { kind: "do", id: 10, nr: "10", refs: { cases: ["1"], dos: [10] }, rank: 2 },
    { kind: "do", id: 11, nr: "11", refs: { cases: ["1"], dos: [11] }, rank: 4 }, { kind: "case", nr: "2", refs: { cases: ["2"], dos: [] }, rank: 6 },
    { kind: "do", id: 12, nr: "12", refs: { cases: [], dos: [12] }, rank: 1 }]); return { total: x.total, both: x.both, c: x.crmOnly, d: x.doOnly, lead: [...x.lead].map((r) => r.nr) }; })())`));
  ok("issues: a case with two DevOps items is one issue, led by the case", unit.total === 3 && unit.both === 1 && unit.c === 1 && unit.d === 1 && unit.lead.includes("1") && !unit.lead.includes("10"), unit);
  t.E('S.dayAs = "*"; S.dayTile = ""'); t.d.getElementById("dayBack").click(); await wait(300);
  ok("Back to my day", t.E("S.dayAs") === "" && !t.d.getElementById("dayKpis").closest("section").hidden && !t.d.querySelector('[data-dtile="issues"]'));
  // ---------- half days ----------
  t.E('show("assign")'); await wait(300);
  t.E('AS.open = true; AS.tab = "team"; AS.draft = null; AS.openP.add(2); renderAssignSetup()'); await wait(50);
  const box = t.d.querySelector('[data-hdbox="as2-half"]');
  ok("Assign cases › Who gets cases: half days off per person", !!box && /Half days off/.test(box.textContent));
  const tm = new Date(); tm.setDate(tm.getDate() + 1); const tmK = `${tm.getFullYear()}-${String(tm.getMonth() + 1).padStart(2, "0")}-${String(tm.getDate()).padStart(2, "0")}`;
  t.d.querySelector('[data-hd-date="as2-half"]').value = tmK; t.d.querySelector('[data-hd-part="as2-half"]').value = "pm";
  t.d.querySelector('[data-hd-part="as2-half"]').dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(30);
  ok("choosing the afternoon keeps the date typed", t.d.querySelector('[data-hd-date="as2-half"]').value === tmK);
  t.d.querySelector('[data-hd-add="as2-half"]').click(); await wait(50);
  ok("half day added: afternoon", t.E("JSON.stringify(AS.draft.people[2].halfDays)") === JSON.stringify([{ date: tmK, part: "pm" }]) && /afternoon/.test(t.d.querySelector('[data-hdbox="as2-half"]').textContent));
  t.d.querySelector('[data-hd-date="as2-half"]').value = "2020-01-01"; t.d.querySelector('[data-hd-add="as2-half"]').click(); await wait(50);
  ok("a past date isn't added", t.E("AS.draft.people[2].halfDays.length") === 1);
  t.d.querySelector("[data-as-save]").click(); await wait(300);
  ok("half day saved on the person", t.E(`JSON.stringify(people().find((p) => p.email === AS_EMAIL2).halfDays)`.replace("AS_EMAIL2", JSON.stringify(t.E("people()[2] && people()[2].email") || ""))) === JSON.stringify([{ date: tmK, part: "pm" }]));
  t.E('AS.open = true; AS.tab = "team"; AS.draft = null; AS.openP.add(2); renderAssignSetup()'); await wait(50);
  t.d.querySelector('[data-hd-rm="as2-half|0"]').click(); await wait(50);
  ok("half day removed", t.E("AS.draft.people[2].halfDays.length") === 0);
  t.E("AS.draft = null; AS.open = false; renderAssign()");
  // ---------- away today: their cases need someone ----------
  const who = t.E('(() => { const counts = people().filter((p) => p.active !== false).map((p) => [p, casesOf(p).filter((c) => !c.closed).length]).sort((a, b) => b[1] - a[1]); return counts[0][0].email; })()');
  t.E(`HUB.cfg.people.find((p) => p.email === "${who}").halfDays = [{ date: "${today()}", part: "am" }, { date: "${today()}", part: "pm" }]`);
  t.E('show("assign")'); await wait(400);
  ok("Assign cases: no longer has the away list", !t.d.querySelector("#vAssign #asAway"));
  const tabs = [...t.d.querySelectorAll('#subnav .sub[data-group="team"]')].map((b) => b.dataset.view);
  ok("Team: new tab Away today, between Assign cases and Performance", tabs.indexOf("away") === tabs.indexOf("assign") + 1 && tabs.indexOf("perf") === tabs.indexOf("away") + 1, tabs);
  // one of their cases has its DevOps item with the developers: With development, so not listed
  const devCase = t.E(`(() => { const p = people().find((x) => x.email === "${who}"); const c = casesOf(p).find((c) => !c.closed && devopsOfCase(c.key).some((id) => { const d = doById(id); return d && !isDoClosed(d); }));
    if (!c) return ""; [...(S.linked || []), ...(S.closed || []), ...S.team, ...S.items].filter((d) => d && devopsOfCase(c.key).includes(d.id)).forEach((d) => { d.assignedEmail = "dev.person@aht.co.za"; d.assignedName = "Dev Person"; }); return c.key; })()`);
  t.E('show("away")'); await wait(400);
  const away = t.d.getElementById("asAway");
  ok("Away today: the away person's active support cases are listed, with their name", !t.d.getElementById("vAway").hidden && /Away today/.test(away.textContent) && away.querySelectorAll("[data-as-reassign]").length > 0 && away.textContent.includes(t.E(`people().find((p) => p.email === "${who}").name`)), away.textContent.slice(0, 300));
  const want = t.E(`(() => { const p = people().find((x) => x.email === "${who}"); return casesOf(p).filter((c) => !c.closed && !(() => { const o = devopsOfCase(c.key).map(doById).filter((d) => d && !isDoClosed(d)); return o.length && o.every((d) => !doWithUs(d)); })()).length; })()`);
  ok("Away today: only Active support (a case waiting for development isn't listed)", away.querySelectorAll("[data-as-reassign]").length === want && (!devCase || !away.querySelector(`[data-as-reassign="${devCase}"]`)), { want, n: away.querySelectorAll("[data-as-reassign]").length, devCase });
  ok("Away today: the number shows on the tab", t.d.getElementById("awayCount").textContent === String(want) && !t.d.getElementById("awayCount").hidden);
  // one person who doesn't get cases automatically: still a choice here
  const nonRot = t.E(`(() => { const p = supportPeople().find((p) => p.email && p.email !== "${who}" && p.active !== false); p.assignable = false; return p.email; })()`);
  t.E("renderAway()"); await wait(100);
  { const sel = away.querySelector("select[id^='aw-']"), opts = [...sel.querySelectorAll("option")].map((o) => o.value.toLowerCase());
    const staff = t.E(`supportPeople().filter((p) => p.email && p.active !== false && p.email !== "${who}").map((p) => p.email.toLowerCase())`);
    ok("Away today: Give it to lists every support person (not the one who's away), those with room first", staff.every((e) => opts.includes(e)) && !opts.includes("${who}".toLowerCase()) && sel.querySelector("optgroup").label === "Have room (best first)" && [...sel.querySelectorAll("optgroup")].pop().label === "Everyone else", { staff, opts });
    // give it to someone the Hub wouldn't pick: asks first, then does it
    const other = [...sel.querySelectorAll("optgroup")].pop().querySelector("option");
    if (other) { let asked = ""; t.w.confirm = (m) => { asked = m; return true; };
      const k = sel.id.slice(3); sel.value = other.value; away.querySelector(`[data-as-reassign="${k}"]`).click(); await wait(500);
      ok("Away today: someone the Hub wouldn't pick: the administrator is asked, then it's theirs", /anyway\?/.test(asked) && t.E(`tabCrm().rows["${k}"].assigned`) === t.E(`people().find((p) => p.email.toLowerCase() === "${other.value}".toLowerCase()).name`), { asked, a: t.E(`tabCrm().rows["${k}"].assigned`) });
      t.w.confirm = () => true; } }
  ok("away: each with someone else suggested", [...away.querySelectorAll("select")].every((s) => ![...s.options].some((o) => o.value === who)));
  const k = away.querySelector("[data-as-reassign]").dataset.asReassign;
  away.querySelector("[data-as-reassign]").click(); await wait(500);
  ok("Reassign: the case goes to someone else", t.E(`tabCrm().rows["${k}"].assigned`) !== t.E(`people().find((p) => p.email === "${who}").name`) && t.E(`HUB.cfg.allocations.some((a) => a.caseKey === "${k}" && /is away/.test(a.reason))`), t.E(`JSON.stringify(HUB.cfg.allocations.slice(-1))`));
  // ---------- logging time: on an open task, then Completed (NetSuite refuses time on a completed task) ----------
  t.E(`window.__c = []; window.__nsa = nsAct; nsAct = async (a, p) => { window.__c.push([a, JSON.parse(JSON.stringify(p))]); return a === "logTime" ? { ok: true, taskId: p.taskId || "6254803", newTask: !p.taskId } : { ok: true }; }`);
  await t.E('nsLogTime({ caseId: "1", minutes: 15, memo: "x", taskTitle: "x", done: true })');
  const c1 = JSON.parse(t.E("JSON.stringify(window.__c)"));
  ok("time: the new task is made open, then set to Completed", c1.length === 2 && c1[0][0] === "logTime" && c1[0][1].done === false && c1[1][0] === "completeTask" && c1[1][1].taskId === "6254803", c1);
  t.E("window.__c = []"); await t.E('nsLogTime({ caseId: "1", minutes: 15, memo: "x", taskTitle: "x", done: false })');
  ok("time: kept open when asked", JSON.parse(t.E("JSON.stringify(window.__c)")).length === 1);
  t.E("window.__c = []"); await t.E('nsLogTime({ caseId: "1", minutes: 15, memo: "x", taskId: "77" })');
  ok("time: on an existing task, nothing else changes", JSON.parse(t.E("JSON.stringify(window.__c)")).map((x) => x[0]).join() === "logTime");
  t.E("nsAct = window.__nsa");
  // ---------- email: addresses from the email trail ----------
  const en = JSON.parse(t.E(`(() => { const d = { case: { contactText: "Thandi Nkosi", contactEmail: "thandi@client.co.za", email: "help@client.co.za", companyText: "Client Ltd", companyEmail: "" },
    contacts: [{ name: "Sam Botha", email: "sam.botha@client.co.za" }],
    messages: [
      { id: "1", incoming: true, author: "Sam Botha", authorEmail: "", to: "", cc: "", body: "Hi, any news?" },
      { id: "2", incoming: true, author: "Jo Smit", authorEmail: "", to: "", cc: "", body: "Please help.\\n\\nKind regards\\nJo Smit | Finance\\njo.smit@client.co.za\\n\\nFrom: Thandi Nkosi <thandi@client.co.za>\\nCc: Peter Mokoena <peter@client.co.za>" },
      { id: "3", incoming: true, author: "Unknown person", authorEmail: "", to: "", cc: "", body: "no address here" },
      { id: "4", incoming: false, author: "Michael", authorEmail: "", to: "", cc: "", body: "Reply from support@aht.co.za" } ] };
    wEnrichMsgs(d); return JSON.stringify({ a: d.messages.map((m) => m.authorEmail), t: d.textAddrs }); })()`));
  ok("email: a sender's address found from the client's contacts by name", en.a[0] === "sam.botha@client.co.za", en);
  ok("email: a sender's address found from their own signature", en.a[1] === "jo.smit@client.co.za", en);
  ok("email: otherwise the case's email address", en.a[2] === "help@client.co.za" && en.a[3] === "", en);
  ok("email: other people named in the emails are kept, with their names", en.t.some((x) => x.email === "peter@client.co.za" && x.name === "Peter Mokoena") && !en.t.some((x) => /aht\.co\.za/.test(x.email)), en.t);
  t.E("typeof closeWork === 'function' && closeWork()");
  const ek = t.E("Object.entries(tabCrm().rows).find(([k, r]) => !r.closed)[0]");
  t.E(`openWork({ caseKey: "${ek}", tab: "emails" })`); await wait(1500);
  t.E("W.f.compose = true; delete W.f.eTo; delete W.f.eCc; wRender()"); await wait(100);
  const sugg = [...t.d.querySelectorAll('[data-w="rcptSugg"]')];
  ok("email: To is the last sender, and others from the case are suggested", /thandi@client\.co\.za/.test(t.E('wf("eTo")') + t.E("JSON.stringify(wReplyDefaults())")) && sugg.length > 0, [t.E('wf("eTo")'), sugg.map((b) => b.dataset.v)]);
  if (sugg.length) { const v = sugg[0].dataset.v, kk = sugg[0].dataset.k; sugg[0].click(); await wait(100); ok("email: one click adds a suggestion", t.E(`wf("${kk}")`).includes(v)); }
  t.w.close();
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL crash", e.stack); process.exit(1); });

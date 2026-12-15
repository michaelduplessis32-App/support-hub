// Pictures in emails and DevOps descriptions, maximised workspace, DevOps form groups/tags/priority, per-person schedules (run: node tests/pics_sched.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 500)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
function start(as = "admin", pre = {}) {
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
    w.localStorage.setItem("sh.demoAs", JSON.stringify(as)); Object.entries(pre).forEach(([k, v]) => w.localStorage.setItem(k, JSON.stringify(v)));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event("close")); };
    w.confirm = () => true; w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
    w.URL.createObjectURL = () => "blob:pic"; w.URL.revokeObjectURL = () => {};
    if (!w.CSS) w.CSS = {}; if (!w.CSS.escape) w.CSS.escape = (s) => String(s).replace(/["\\]/g, "\\$&");
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
}
const fire = (t, el, ev) => el.dispatchEvent(new t.w.Event(ev, { bubbles: true }));
(async () => {
  let t = start();
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1500);
  const q = (s) => t.d.querySelector("#wBody " + s);
  // ---------- emails with pictures ----------
  t.E('openWork({ caseKey: "10440", tab: "emails" })'); await wait(2000);
  ok("email: shown with its formatting", !!q(".whtml b") && /month-end/.test(q(".whtml").textContent));
  ok("email: the screenshot in the body is shown", !!q('.whtml .wpic[data-pic-file="f2"] img') && /^data:image\/png;base64,/.test(q('.whtml .wpic[data-pic-file="f2"] img').getAttribute("src")));
  ok("email: other pictures attached show as pictures too", !!q('.wpics .wpic[data-pic-file="f4"] img') && !q('.wpics .wpic[data-pic-file="f2"]'));
  q('.whtml .wpic[data-pic-file="f2"]').click(); await wait(50);
  ok("email: click a picture to see it full size", t.d.getElementById("picBox") && t.d.getElementById("picBox").open && !!t.d.querySelector("#picBox img"));
  t.d.querySelector("#picBox [data-pic-close]").click();
  // pictures saved on the case (not on the email): matched to the client's email by time, the rest in a gallery; also no extension (file type)
  { const mid = t.E('W.ns.messages.filter((m) => m.incoming !== false && m.date).sort((a, b) => new Date(b.date) - new Date(a.date))[0].id');
    t.E(`(() => { const m = W.ns.messages.find((x) => x.id === "${mid}"), at = new Date(new Date(m.date).getTime() + 2 * 60000).toISOString();
      W.ns.files.push({ id: "f20", name: "image001", type: "PNGIMAGE", size: 4000, date: at }, { id: "f21", name: "scan.jpg", size: 9000, date: "2020-01-01T08:00:00Z" });
      W.ns = { ...W.ns }; wRender(); })()`); await wait(1500);
    ok("case picture saved with the email (2 minutes later, no .png in the name): shown in that email", !!t.d.querySelector('#wBody .wmail .wpic[data-pic-file="f20"]'));
    ok("case picture that matches no email: under 'Pictures on the case'", !!t.d.querySelector('#wCasePics .wpic[data-pic-file="f21"]') && !t.d.querySelector('#wCasePics .wpic[data-pic-file="f20"]'));
    t.E('W.tab = "files"; wRender()'); await wait(200);
    ok("Files: pictures have View as well as Download", !!t.d.querySelector('#wBody [data-pic-view="f21"]') && !t.d.querySelector('#wBody [data-pic-view="f3"]'));
    t.d.querySelector('#wBody [data-pic-view="f21"]').click(); await wait(700);
    ok("Files: View shows the picture full size", t.d.getElementById("picBox").open && !!t.d.querySelector("#picBox img"));
    t.d.querySelector("#picBox [data-pic-close]").click(); t.E('W.tab = "emails"; wRender()'); await wait(100); }
  // maximise
  t.d.querySelector("#wLinks [data-w-max]").click(); await wait(30);
  ok("maximise: the workspace fills the screen", t.d.getElementById("work").classList.contains("wmax") && /Restore/.test(t.d.querySelector("#wLinks [data-w-max]").textContent));
  // a picture in the message
  t.d.querySelector('#wBody [data-w="compose"]').click(); await wait(100);
  ok("compose: Maximise and Add a picture", !!q(".wcompose [data-w-max]") && !!q('[data-pic-input="eBody"]'));
  const ta = q('[data-wf="eBody"]'); ta.selectionStart = ta.selectionEnd = ta.value.indexOf("\n\n") + 2;
  const file = new t.w.File([new Uint8Array([137, 80, 78, 71])], "image.png", { type: "image/png" });
  const ev = new t.w.Event("paste", { bubbles: true, cancelable: true }); ev.clipboardData = { items: [{ kind: "file", type: "image/png", getAsFile: () => file }] };
  ta.dispatchEvent(ev); await wait(50);
  ok("compose: a pasted screenshot goes where the cursor is", /«Picture 1»/.test(q('[data-wf="eBody"]').value) && !!q(".picthumb img"));
  q('[data-w="sendEmail"]').click(); await wait(1500);
  const sent = JSON.parse(t.E("JSON.stringify(DEMO_W.ns['d10440'].messages[0])"));
  ok("compose: sent with the picture in the body", /<img src="data:image\/png;base64,/.test(sent.html || "") && !/«Picture/.test(sent.html), sent);
  // ---------- DevOps Support Request ----------
  t.E('W.tab = "devops"; wRender()'); await wait(100);
  q('[data-w="create"]').click(); await wait(1200);
  ok("DevOps: Support request is the type", q('[data-wf="cType"]').value === "Support Request");
  ok("DevOps: priority starts at 3", q('[data-wf="cf:Microsoft.VSTS.Common.Priority"]').value === "3");
  const legends = [...t.d.querySelectorAll("#wBody .dogroup legend")].map((l) => l.textContent);
  ok("DevOps: fields in the form's groups", ["Information", "Client Information", "Tariff Information", "Conversion Information"].every((g) => legends.includes(g)), legends);
  ok("DevOps: client details from the case", q('[data-wf="cf:Custom.CaseNumber"]').value === "10440" && !!q('[data-wf="cf:Custom.ClientName"]').value && q('[data-wf="cf:Custom.PracticeNumber"]').value === "0123456" && q('[data-wf="cf:Custom.ClientCode"]').value === "C1042" && /Thandi/.test(q('[data-wf="cf:Custom.ContactPerson"]').value) && /@/.test(q('[data-wf="cf:Custom.ContactEmail"]').value) && /\d/.test(q('[data-wf="cf:Custom.ContactNumber"]').value));
  ok("DevOps: subject without the client's name", !/^[^:]{2,60}: /.test(q('[data-wf="cTitle"]').value) && q('[data-wf="cTitle"]').value.length > 5, q('[data-wf="cTitle"]').value);
  ok("DevOps: Client Discipline Type starts empty (even with a DevOps default)", !!q('[data-wf="cf:Custom.ClientDisciplineType"]') && q('[data-wf="cf:Custom.ClientDisciplineType"]').value === "");
  ok("DevOps: Area set to the Support area", q('[data-wf="cf:System.AreaPath"]').value === "Finance Dev\\Support" && t.E('docArea("Altron HealthTech")') === "Altron HealthTech\\Support", q('[data-wf="cf:System.AreaPath"]').value);
  ok("DevOps: a Yes/No field is a choice", [...q('[data-wf="cf:Custom.ConversionRequired"]').options].map((o) => o.textContent).join() === "Choose…,Yes,No");
  // tags
  const pick = q("[data-tag-pick]"); pick.value = "Month-end"; fire(t, pick, "change"); await wait(30);
  const tt = q("[data-tag-type]"); tt.value = "Client X special"; tt.dispatchEvent(new t.w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await wait(30);
  ok("DevOps: tags from the list and typed, no Support Hub tag by default", ![...t.d.querySelectorAll("#wBody .tagrow .chip")].some((c) => /Support Hub/.test(c.textContent)) && /Month-end/.test(q(".tagrow").textContent) && /Client X special/.test(q(".tagrow").textContent), q(".tagrow").textContent);
  // a client's screenshot into the description
  q('[data-pic-case="f2"]').click(); await wait(800);
  ok("DevOps: the client's screenshot goes into the description", /«Picture 1»/.test(q('[data-wf="cDesc"]').value) && !!q(".picthumb"));
  for (const [ref, v] of [["Custom.Environment", "Production"], ["Custom.Product", "Payroll"]]) { const el = q(`[data-wf="cf:${ref}"]`); if (el && !el.value) { el.value = v; fire(t, el, "change"); } }
  q('[data-w="doCreate"]').click(); await wait(1500);
  const made = JSON.parse(t.E("JSON.stringify(Object.values(DEMO_W.do).find((d) => d.ops))"));
  const g = (r) => (made.ops.find((o) => o.path === "/fields/" + r) || {}).value;
  ok("DevOps: description has the screenshot", /<img src="[^"]+" alt="export-error\.png">/.test(g("System.Description")) && made.ops.some((o) => o.path === "/relations/-" && o.value.rel === "AttachedFile"), g("System.Description"));
  // a picture pasted into "Add to the discussion"
  t.E('W.tab = "devops"; wRender()'); await wait(400);
  ok("Discussion: Add a picture next to the comment box", !!q('[data-pic-input="dc"]'));
  { const ta = q('[data-wf="dc"]'); ta.value = "See the screenshot:"; fire(t, ta, "input");
    const f = t.E('new File([new Uint8Array([137,80,78,71])], "image.png", { type: "image/png" })');
    const ev = new t.w.Event("paste", { bubbles: true, cancelable: true }); ev.clipboardData = { items: [{ kind: "file", type: "image/png", getAsFile: () => f }] };
    q('[data-wf="dc"]').dispatchEvent(ev); await wait(50); }
  ok("Discussion: pasting a picture puts «Picture 1» in the text", /«Picture 1»/.test(q('[data-wf="dc"]').value) && !!q(".picthumb"), q('[data-wf="dc"]').value);
  q('[data-w="doComment"]').click(); await wait(1200);
  ok("Discussion: the comment is posted with the picture in it", t.E('(() => { const d = Object.values(DEMO_W.do).find((x) => (x.comments || []).some((c) => /<img /.test(c.text))); return !!d && !/«Picture/.test(d.comments.find((c) => /<img /.test(c.text)).text); })()'));
  ok("DevOps: area sent, no discipline type", g("System.AreaPath") === "Finance Dev\\Support" && g("Custom.ClientDisciplineType") === undefined, made.ops.map((o) => o.path));
  ok("DevOps: tags, priority 3 and client details sent", g("System.Tags") === "Month-end; Client X special" && g("Microsoft.VSTS.Common.Priority") === 3 && g("Custom.CaseNumber") === "10440" && g("Custom.PracticeNumber") === "0123456", made.ops.map((o) => o.path));

  // ---------- each person's schedule ----------
  t = start("staff");
  await wait(800);
  t.E('S.demo = false; S.me = { email: "anna@x.com", name: "Anna" }; schedLoadFor("anna@x.com")');
  const mk = (id, h, extra = "") => `{ id: "${id}", type: "Callback", title: "${id}", when: (() => { const d = new Date(); d.setHours(${h}, 0, 0, 0); return d.toISOString(); })(), done: false, updatedAt: new Date().toISOString() ${extra} }`;
  t.E(`S.sched.push(${mk("anna1", 23)}); saveSched()`);
  ok("schedule: kept under the person's own name", /anna1/.test(t.w.localStorage.getItem("sh.sched:anna@x.com")));
  t.E('S.me = { email: "ben@x.com", name: "Ben" }; initSchedSync()'); await wait(50);
  ok("schedule: someone else signing in doesn't see it", t.E("S.sched.length") === 0 && t.E("S.schedOwner") === "ben@x.com");
  t.E('show("sched")'); await wait(100);
  ok("schedule: Today is their own (empty)", /Nothing left for today/.test(t.d.getElementById("scSub").textContent));
  t.E('S.me = { email: "anna@x.com", name: "Anna" }; initSchedSync()'); await wait(50);
  ok("schedule: back to Anna, her arrangement is there", t.E("S.sched.map((a) => a.id).join()") === "anna1");
  // kept in NetSuite: the other computer's (or NetSuite's) changes come in
  const today = (h, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
  const ymdL = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  t.E(`S.nsWin = { closed: false }; S.nsLive = true; NSCAP.actions = ["case", "schedList", "schedSave", "schedCancel"]; window.__ns = [];
    nsAct = async (a, p) => { window.__ns.push({ a, p: JSON.parse(JSON.stringify(p)) });
      if (a === "schedSave") return { nsId: p.item.nsId || "n-" + p.item.id };
      if (a === "schedCancel") return { ok: true };
      if (a === "schedList") return { people: { "anna@x.com": { found: true, items: window.__remote } } };
      return {}; };
    window.__remote = [];`);
  await t.E("syncMySched()");
  ok("schedule: saved to NetSuite as Anna's event", t.E("__ns.some((x) => x.a === 'schedSave' && x.p.email === 'anna@x.com' && x.p.item.id === 'anna1')") && t.E("S.sched[0].nsId") === "n-anna1");
  t.E(`window.__remote = [{ id: "anna1", nsId: "n-anna1", type: "Callback", title: "moved on laptop", date: "${ymdL(today(21))}", time: "21:00" }, { id: "other1", nsId: "n-other1", type: "Meeting", title: "other1", date: "${ymdL(today(22))}", time: "22:00" }]`);
  await t.E("syncMySched()");
  ok("schedule: the other computer's arrangements come in; NetSuite's change wins when not changed here", t.E("S.sched.find((a) => a.id === 'other1') !== undefined") && t.E("S.sched.find((a) => a.id === 'anna1').title") === "moved on laptop" && t.E("new Date(S.sched.find((a) => a.id === 'anna1').when).getHours()") === 21);
  t.E(`openArr({ id: "other1" })`); t.d.getElementById("arrDelete").click();
  t.E(`window.__remote = window.__remote.filter((x) => x.id !== "other1").concat([{ id: "other1", nsId: "n-other1", cancelled: true }])`);
  await t.E("syncMySched()");
  ok("schedule: deleting cancels it in NetSuite, and it stays deleted", t.E("__ns.some((x) => x.a === 'schedCancel' && x.p.nsId === 'n-other1' && x.p.id === 'other1')") && !t.E("S.sched.some((a) => a.id === 'other1')") && t.E("S.schedNsGone.length") === 0);
  t.E(`window.__remote = []`); await t.E("syncMySched()");
  ok("schedule: removed in NetSuite, removed here", t.E("S.sched.length") === 0);
  t.E(`window.__remote = [{ id: "anna1", nsId: "n-anna1", type: "Callback", title: "moved on laptop", date: "${ymdL(today(23, 30))}", time: "23:30" }]`); await t.E("syncMySched()");
  t.E('show("day")'); await wait(100);
  t.E("renderDaySched()");
  ok("My day: Today's schedule shows the person's own items", /moved on laptop/.test(t.d.getElementById("daySched").textContent));
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

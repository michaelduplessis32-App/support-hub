// End-to-end tests: People & access cards, KPI setup, key clients, DevOps Support request from a case, case edits (run: node tests/people_case.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : typeof info === "string" ? info.slice(0, 500) : JSON.stringify(info).slice(0, 500)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
function start(as) {
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
    w.localStorage.setItem("sh.demoAs", JSON.stringify(as));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true; w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
    w.navigator.clipboard = { writeText: async () => {} };
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
}
const fire = (t, el, ev = "input") => el.dispatchEvent(new t.w.Event(ev, { bubbles: true }));
const setv = (t, el, v, ev) => { el.value = v; fire(t, el, ev || (el.tagName === "SELECT" ? "change" : "input")); };
(async () => {
  const t = start("admin");
  await wait(800); t.d.getElementById("demoBtn").click(); await wait(1200);
  t.E('show("access")'); await wait(200);
  const cards = () => [...t.d.querySelectorAll("#acCards .pcard")];
  ok("people: one card per person, closed by default", cards().length >= 3 && !t.d.querySelector("#acCards .pbody"), cards().length);
  ok("people: header shows who they are, not how they get cases", !/\b(Mid|Senior|Junior)\b/.test(cards()[1].querySelector(".pchips").textContent) && !cards()[1].querySelector('[data-k="role"]'));
  // open someone
  const who = cards()[1]; const name = who.querySelector(".pname b").textContent;
  who.querySelector("[data-pa-open]").click(); await wait(50);
  const open = cards()[1];
  ok("people: card has only who they are, working days and targets", ["Who they are", "Working days", "Targets"].every((h) => open.textContent.includes(h)) && !["How they work", "What they know", "Away"].some((h) => open.textContent.includes(h)));
  ok("people: no case-assignment fields on the card", !open.querySelector('[data-k="seniority"], [data-k="hoursPerDay"], [data-k="products"], [data-k="assignable"], [data-k="leaveFrom"], [data-hdbox]') && /Team › Assign cases › Set up/.test(open.textContent));
  ok("Settings: no client rules or client types any more", !t.d.getElementById("acKey") && !t.d.getElementById("acClients"));
  await wait(20);
  const open2 = cards()[1];
  const sat = open2.querySelector('[data-wd][value="6"]'); sat.checked = true; fire(t, sat, "change");
  ok("people: no personal targets: everyone has the same targets", !open2.querySelector("[data-pk]") && /same targets/.test(open2.textContent));
  // search and filter
  setv(t, t.d.getElementById("acSearch"), name.slice(0, 4));
  ok("people: search narrows the list", cards().length >= 1 && cards().every((c) => c.textContent.includes(name.slice(0, 4)) || /@/.test(c.textContent)));
  setv(t, t.d.getElementById("acSearch"), "");
  // KPIs
  const kOn = t.d.querySelector('[data-kon="escalated"]');
  ok("KPIs: catalogue with switches", t.d.querySelectorAll("#acKpis [data-kon]").length >= 10 && !!kOn);
  kOn.checked = true; fire(t, kOn, "change"); await wait(20);
  setv(t, t.d.querySelector('[data-kt="escalated"]'), "2");
  const oc = t.d.querySelector('[data-kon="oldCases"]'); oc.checked = true; fire(t, oc, "change"); await wait(20);
  setv(t, t.d.querySelector('[data-kd="oldCases"]'), "45");
  // client rules moved to Team › Assign cases › Set up; People & access points there and keeps them
  t.E('HUB.cfg.clientRules = [{ client: "Clover", match: ["Clover"], people: [HUB.cfg.people[1].email], mode: "always", priority: true }]');
  t.E("renderAccess()");
  const email = t.E("HUB.cfg.people[1].email");
  t.d.getElementById("acSave").click(); await wait(600);
  const cfg = JSON.parse(t.E("JSON.stringify(HUB.cfg)"));
  const p = cfg.people.find((x) => x.name === name);
  ok("save: person settings kept", p && p.workDays.includes("6") && !p.kpiTargets, p);
  ok("save: KPIs kept", cfg.kpis.find((x) => x.k === "escalated").on !== false && cfg.kpis.find((x) => x.k === "escalated").target === 2 && cfg.kpis.find((x) => x.k === "oldCases").days === 45);
  ok("save: client rules kept as they were", cfg.clientRules.length === 1 && cfg.clientRules[0].client === "Clover" && cfg.clientRules[0].people[0] === email && cfg.clientRules[0].priority === true, cfg.clientRules);
  ok("client rule reaches auto-assign", t.E('JSON.stringify(keyRuleFor("Clover Industries (Pty) Ltd"))').includes(email));
  t.E("PA.open.add(1); renderPeopleCards(HUB.draft)"); await wait(50);
  t.d.querySelector("[data-go-asteam]").click(); await wait(300);
  ok("Open it: goes to Assign cases › Who gets cases", t.E("S.view") === "assign" && t.d.querySelector('[data-as-tab="team"]').getAttribute("aria-selected") === "true" && t.d.querySelectorAll(".aspcard").length > 0);
  t.d.querySelector('[data-as-popen="1"]').click(); await wait(50);
  ok("Who gets cases: a person's card has client types, leave and half days", /Client types/.test(t.d.querySelector(".aspcard.open").textContent) && /Half days off/.test(t.d.querySelector(".aspcard.open").textContent) && /works Mon/.test(t.d.querySelector(".aspcard.open").textContent));
  t.d.querySelector('[data-as-tab="clients"]').click(); await wait(50);
  ok("client types moved to Priority & client rules", /Client types/.test(t.d.getElementById("asSetup").textContent) && t.d.querySelectorAll("[data-as-ct]").length >= 0 && !!t.d.querySelector("[data-as-ctadd]"));
  t.d.querySelector("[data-as-ctadd]").click(); await wait(50);
  const cts = t.d.querySelectorAll('[data-as-ct][data-k="client"]'); const ci = cts[cts.length - 1].dataset.asCt;
  setv(t, t.d.querySelector(`[data-as-ct="${ci}"][data-k="client"]`), "Clover", "change"); setv(t, t.d.querySelector(`[data-as-ct="${ci}"][data-k="type"]`), "Strategic", "change");
  t.d.querySelector("[data-as-save]").click(); await wait(400);
  ok("client types saved from Assign cases", t.E('HUB.cfg.clientTypes["Clover"]') === "Strategic", t.E("JSON.stringify(HUB.cfg.clientTypes)"));
  t.E('show("access")'); await wait(100);
  // performance uses the admin's KPIs
  t.E('show("team")'); await wait(300);
  ok("performance: escalated KPI appears", /Escalated cases/.test(t.d.body.textContent));

  // ---------- a case: DevOps Support request ----------
  const key = t.E("Object.keys(tabCrm().rows)[0]");
  t.E(`openWork({ caseKey: "${key}", tab: "devops" })`); await wait(1200);
  t.d.querySelector('[data-w="create"]').click(); await wait(900);
  const q = (s) => t.d.querySelector("#wBody " + s);
  ok("create: Support Request chosen", q('[data-wf="cType"]').value === "Support Request", q('[data-wf="cType"]').value);
  ok("create: required DevOps fields shown", ["Client Name", "Product", "Severity", "Environment", "Case Number", "Priority"].every((n) => q(".wform").textContent.includes(n)));
  ok("create: filled in from the case", q('[data-wf="cf:Custom.CaseNumber"]').value === key && !!q('[data-wf="cf:Custom.ClientName"]').value && q(".wform").querySelectorAll(".dofrom").length >= 3);
  ok("create: short subject", q('[data-wf="cTitle"]').value.length > 8 && q('[data-wf="cTitle"]').value.length <= 120);
  const desc = q('[data-wf="cDesc"]').value;
  ok("create: description uses the DevOps template, filled in", /Client: \S/.test(desc) && new RegExp(`Case Number: ${key}`).test(desc) && /Problem description:\s*\n\S/.test(desc) && /Contact person: Thandi/.test(desc), desc);
  ok("create: tells what's still missing", /Still to fill in:[^.]*Environment/.test(q(".wform").textContent));
  setv(t, q('[data-wf="cLayout"]'), "hub", "change"); await wait(50);
  ok("create: Support Hub layout available", /Issue reported:/.test(q('[data-wf="cDesc"]').value) && /Steps to reproduce:/.test(q('[data-wf="cDesc"]').value));
  t.d.querySelector('[data-w="doCreate"]').click(); await wait(400);
  ok("create: refuses with a required field empty", /Fill in [^.]*Environment/.test(q(".wform").textContent));
  setv(t, q('[data-wf="cf:Custom.Environment"]'), "Production", "change");
  if (q('[data-wf="cf:Custom.Product"]').value === "") setv(t, q('[data-wf="cf:Custom.Product"]'), "Payroll", "change");
  t.d.querySelector('[data-w="doCreate"]').click(); await wait(1200);
  const made = JSON.parse(t.E("JSON.stringify(Object.values(DEMO_W.do).find((d) => d.ops))"));
  const g = (r) => (made.ops.find((o) => o.path === "/fields/" + r) || {}).value;
  ok("create: Support Request made with every field", made && made.f["System.WorkItemType"] === "Support Request" && g("Custom.Environment") === "Production" && g("Custom.CaseNumber") === key && g("Microsoft.VSTS.Common.Priority") > 0 && /<b>Issue reported:<\/b>/.test(g("System.Description")), made && made.ops);
  ok("create: linked to the case", t.E("W.ids.length") >= 1 && /linked to case/.test(t.d.getElementById("wBody").textContent + t.d.body.textContent));

  // ---------- case edits ----------
  t.E('W.tab = "overview"; wRender()'); await wait(100);
  ok("case: editable details card", !!q("#wCaseEdit") && q('[data-wf="ceCat"]').value === "3" && q('[data-wf="ceSub"]').value === "31");
  // the case's own category and sub category always show, even when NetSuite's lists leave them out
  { const keep = t.E("JSON.stringify({ c: W.ns.case, cats: W.ns.categories, subs: W.ns.subcategories })");
    t.E('W.ns.case.categoryId = "77"; W.ns.case.category = "Payroll (old)"; W.ns.case.subcategoryId = "771"; W.ns.case.subcategory = "Tax certificates"; W.ns.categories = W.ns.categories.filter((c) => c.id !== "77"); W.ns.subcategories = []; delete W.f.ceCat; delete W.f.ceSub; wRender()'); await wait(50);
    const cat = q('[data-wf="ceCat"]'), sub = q('[data-wf="ceSub"]');
    ok("case: its category shows even when it isn't in NetSuite's list", cat.value === "77" && cat.options[cat.selectedIndex].textContent === "Payroll (old)", cat && cat.value);
    ok("case: its sub category shows too", sub && sub.value === "771" && sub.options[sub.selectedIndex].textContent === "Tax certificates", sub && sub.value);
    ok("case: nothing counts as changed (Save category stays off)", q('[data-ce="saveCat"]').disabled);
    ok("case: the details list shows the sub category", /Sub category\s*Tax certificates/.test(t.d.getElementById("wBody").textContent.replace(/\s+/g, " ")) || /Tax certificates/.test(t.d.getElementById("wBody").textContent));
    const k = JSON.parse(keep); t.E(`W.ns.case = ${JSON.stringify(k.c)}; W.ns.categories = ${JSON.stringify(k.cats)}; W.ns.subcategories = ${JSON.stringify(k.subs)}; wRender()`); await wait(50); }
  { // connector before version 10: reads the standard Category, so a note, and no saving into the wrong field
    const row = (v) => t.E(`(() => { const d = S.demo, k = NSCAP.version; S.demo = false; NSCAP.version = ${v}; try { return wCategoryRow(); } finally { S.demo = d; NSCAP.version = k; } })()`);
    const h8 = row(8), h10 = row(10);
    ok("old connector: the case says the category may differ from AHT|CATEGORY until version 10", /AHT\|CATEGORY/.test(h8) && /version 10/.test(h8), h8.slice(0, 300));
    ok("old connector: category can't be changed or saved", /data-wf="ceCat" disabled/.test(h8) && /data-ce="saveCat"\s+disabled/.test(h8), h8.slice(0, 600));
    ok("connector version 10: no note", !/AHT\|CATEGORY/.test(h10));
  }
  // saved search columns: "Category" is the category, "Type" isn't when there is one; "Sub Category" is its own column
  ok("columns: Category over Type; Sub Category found", t.E(`(() => { const keep = S.crmData; S.crmData = { cols: ["Case Number", "Type", "Sub Category", "Category"], rows: {} }; const c = crmCols(); S.crmData = keep; return c.category === 3 && c.subcategory === 2; })()`) && t.E(`(() => { const keep = S.crmData; S.crmData = { cols: ["Case Number", "Type"], rows: {} }; const c = crmCols(); S.crmData = keep; return c.category === 1 && c.subcategory === -1; })()`));
  ok("columns: AHT|CATEGORY and AHT|SUB-CATEGORY win over the standard Category and Sub Category", t.E(`(() => { const keep = S.crmData; S.crmData = { cols: ["Case Number", "Category", "Sub Category", "AHT|CATEGORY", "AHT|SUB-CATEGORY"], rows: {} }; const c = crmCols(); S.crmData = keep; return c.category === 3 && c.subcategory === 4; })()`));
  setv(t, q('[data-wf="ceCat"]'), "1", "change"); await wait(500);
  ok("case: sub categories follow the category", [...q('[data-wf="ceSub"]').options].map((o) => o.textContent).join() === "(none),How to,Licensing");
  setv(t, q('[data-wf="ceSub"]'), "12", "change");
  q('[data-ce="saveCat"]').click(); await wait(1200);
  ok("case: category saved", t.E("W.ns.case.category") === "Question" && t.E("W.ns.case.subcategory") === "Licensing", t.E("W.ns.case.category"));
  { const box = q("#wRequired"), miss = t.E("W.ns.mandatory.filter((x) => x.empty).length");
    ok("case: Required in NetSuite: every required field with its value, missing ones flagged", !!box && box.querySelectorAll(".wreqrow").length === t.E("W.ns.mandatory.length") && box.querySelectorAll(".wreqrow.miss").length === miss && (miss ? new RegExp(miss + " missing").test(box.textContent) && /Missing/.test(box.textContent) : /all filled in/.test(box.textContent)) && /Subject/.test(box.textContent), box && box.textContent); }
  ok("case: category and sub category sit with the Status, as NetSuite lists them", !!q('.cecat [data-wf="ceCat"]') && q('[data-wf="ceCat"]').options.length === t.E("W.ns.categories.length") + 1 && q('[data-wf="ceCat"]').closest(".wcard") === q('[data-w="saveStatus"]').closest(".wcard"));
  // closing: the category is checked, and a change is saved with the close
  const closedId = t.E('W.ns.statuses.find((x) => /closed/i.test(x.name)).id');
  t.E('W.ns.case.status = W.ns.statuses.find((x) => !/closed|resolved/i.test(x.name)).id; delete W.f.status; wRender()');
  setv(t, q('[data-wf="ceCat"]'), "", "change"); await wait(300);
  setv(t, q('[data-wf="status"]'), closedId, "change"); await wait(100);
  t.E("wRender()"); await wait(50);
  ok("closing: asks for the category first", /Before closing/.test(q(".cecat").parentElement.textContent));
  q('[data-w="saveStatus"]').click(); await wait(400);
  ok("closing: refused without a category", t.E("W.ns.case.status") !== closedId && /Choose the category/.test(t.d.getElementById("wBody").textContent), t.E("W.ns.case.statusText"));
  setv(t, q('[data-wf="ceCat"]'), "3", "change"); await wait(500);
  setv(t, q('[data-wf="ceSub"]'), "32", "change"); await wait(50);
  q('[data-w="saveStatus"]').click(); await wait(1500);
  ok("closing: category, sub category and status saved together", t.E("W.ns.case.status") === closedId && t.E("W.ns.case.categoryId") === "3" && t.E("W.ns.case.subcategoryId") === "32", [t.E("W.ns.case.statusText"), t.E("W.ns.case.categoryId"), t.E("W.ns.case.subcategoryId")]);
  // Type and Priority, changed with the category
  ok("case: Type and Priority next to the category, with NetSuite's lists", !!q('.cecat [data-wf="ceType"]') && q('[data-wf="ceType"]').value === t.E("W.ns.case.typeId") && q('[data-wf="ceType"]').options.length === t.E("W.ns.types.length") + 1 && !!q('.cecat [data-wf="cePri"]') && q('[data-wf="cePri"]').value === t.E("W.ns.case.priority"));
  setv(t, q('[data-wf="ceType"]'), "3", "change"); await wait(50); setv(t, q('[data-wf="cePri"]'), "3", "change"); await wait(50);
  ok("case: changing Type and Priority turns on Save changes", !q('[data-ce="saveCat"]').disabled && /Save changes/.test(q('[data-ce="saveCat"]').textContent));
  q('[data-ce="saveCat"]').click(); await wait(1200);
  ok("case: Type and Priority saved on the case (category unchanged)", t.E("W.ns.case.type") === "Training" && t.E("W.ns.case.priorityText") === "Low" && t.E("W.ns.case.categoryId") === "3", [t.E("W.ns.case.type"), t.E("W.ns.case.priorityText")]);
  // escalation
  { const row = () => q(".ceesc") ? q(".ceesc").textContent.replace(/\s+/g, " ") : "";
    ok("escalation: shown with the status; Escalate to is a search box with every choice", !!q(".ceesc") && q('[data-wf="ceEscName"]').getAttribute("list") === "ceEscList" && t.d.querySelectorAll("#ceEscList option").length > 3 && q('[data-ce="esc"]').disabled, row());
    { const box = q('[data-wf="ceEscName"]'); box.value = "fin"; box.dispatchEvent(new t.w.Event("input", { bubbles: true })); await wait(30);
      ok("escalate to: typing part of a name finds it and switches Escalate on", /Escalates to Finance/.test(t.d.getElementById("ceEscHint").textContent) && !q('[data-ce="esc"]').disabled, t.d.getElementById("ceEscHint").textContent);
      box.value = "zzz"; box.dispatchEvent(new t.w.Event("input", { bubbles: true })); await wait(30);
      ok("escalate to: no match says so; Escalate stays off", /Nobody by that name/.test(t.d.getElementById("ceEscHint").textContent) && q('[data-ce="esc"]').disabled);
      box.value = "o"; box.dispatchEvent(new t.w.Event("input", { bubbles: true })); await wait(30);
      ok("escalate to: several matches are listed to pick from", /\d+ match: /.test(t.d.getElementById("ceEscHint").textContent) && q('[data-ce="esc"]').disabled, t.d.getElementById("ceEscHint").textContent);
      box.value = ""; box.dispatchEvent(new t.w.Event("input", { bubbles: true })); }
    t.E('W.ns.escalation.to = []; DEMO_W.ns[W.ns.case.id] && (DEMO_W.ns[W.ns.case.id].escalation.to = []); wRender()'); await wait(30);
    setv(t, q('[data-wf="ceEscName"]'), "Development"); q('[data-wf="ceEscName"]').dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(30); setv(t, q('[data-wf="ceEscMsg"]'), "Needs a developer");
    t.E("wRender()"); await wait(30);
    q('[data-ce="esc"]').click(); await wait(1200);
    ok("escalate: escalated to Development, status Escalated, message kept", /Development/.test(row()) && /Escalated/.test(t.E("W.ns.case.statusText")) && t.E("W.ns.escalation.message") === "Needs a developer", [row(), t.E("W.ns.case.statusText")]);
    ok("escalate: Development isn't offered again", ![...t.d.querySelectorAll("#ceEscList option")].some((o) => o.value === "Development"));
    setv(t, q('[data-wf="ceEscName"]'), "Finance"); q('[data-wf="ceEscName"]').dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(30); t.E("wRender()"); await wait(30);
    q('[data-ce="esc"]').click(); await wait(1200);
    ok("escalate: a second department; De-escalate all appears", /Development/.test(row()) && /Finance/.test(row()) && !!q('[data-ce="deescAll"]'), row());
    q('[data-ce="deesc"][data-id="603"]').click(); await wait(1200);
    ok("de-escalate: taken off Development, still with Finance and Escalated", !/Development/.test(row()) && /Finance/.test(row()) && /Escalated/.test(t.E("W.ns.case.statusText")), [row(), t.E("W.ns.case.statusText")]);
    q('[data-ce="deesc"][data-id="604"]').click(); await wait(1200);
    ok("de-escalate: nobody left: Not escalated, status In Progress", /Not escalated/.test(row()) && t.E("W.ns.case.statusText") === "In Progress", [row(), t.E("W.ns.case.statusText")]);
  }
  ok("case: all the company's contacts, also without email", q("#wCaseEdit").textContent.includes("Reception") && /Case contact/.test(q("#wCaseEdit").textContent));
  q('[data-ce="addOpen"]').click(); await wait(50);
  setv(t, q('[data-wf="ceFirst"]'), "Nomsa"); setv(t, q('[data-wf="ceLast"]'), "Dlamini"); setv(t, q('[data-wf="ceMail"]'), "not-an-email");
  q('[data-ce="addContact"]').click(); await wait(100);
  ok("case: checks the email", /doesn't look right/.test(q("#wCaseEdit").textContent));
  setv(t, q('[data-wf="ceMail"]'), "nomsa@client.co.za");
  q('[data-ce="addContact"]').click(); await wait(1200);
  ok("case: contact added and made the case contact", t.E("W.ns.case.contactText") === "Nomsa Dlamini" && t.E("W.ns.contacts.some((c) => c.email === 'nomsa@client.co.za')"));
  ok("case: new contact in the email address book", t.E("wAddressBook().some((b) => b.email === 'nomsa@client.co.za')"));
  q('[data-ce="coOpen"]').click(); await wait(50);
  setv(t, q('[data-wf="ceCoQ"]'), "0456789");
  q('[data-ce="coFind"]').click(); await wait(800);
  ok("case: company found by practice number", /Clover Industries/.test(q("#wCaseEdit").textContent) && !/Cloverleaf/.test(q("#wCaseEdit").textContent));
  setv(t, q('[data-wf="ceCoQ"]'), "clover"); q('[data-ce="coFind"]').click(); await wait(800);
  ok("case: company found by name", /Cloverleaf Dental/.test(q("#wCaseEdit").textContent));
  q('[data-ce="coUse"][data-i="0"]').click(); await wait(1500);
  ok("case: moved to the new company, contact cleared", t.E("W.ns.case.companyText") === "Clover Industries" && !t.E("W.ns.case.contact") && t.E(`tabCrm().rows["${key}"].client`) === "Clover Industries");
  q('[data-ce="mkContact"]').click(); await wait(1200);
  ok("case: new company's contact made the case contact", t.E("W.ns.case.contactText") === "Pieter Venter");

  // ---------- a consultant sees no People & access ----------
  const s = start("staff"); await wait(800); s.d.getElementById("demoBtn").click(); await wait(1200);
  s.E('show("access")'); await wait(100);
  ok("consultants can't open People & access", s.E("S.view") !== "access");
    // ---------- NetSuite's anonymous account: never the client ----------
  { const key = t.E(`Object.keys(tabCrm().rows).find((k) => !caseInfo(k).closed && k !== W.caseKey)`);
    t.E(`(() => { const c = demoCase("d${key}"); c.case.companyText = "N159462 ANONYMOUS  ACC FOR EMAIL  SUPPORT CASES"; c.case.company = "1"; c.case.contact = ""; c.case.contactEmail = ""; c.case.email = "pieter@clover.co.za"; c.case.description = "Hi, practice 0789012 can't print"; c.contacts = []; c.messages.forEach((m) => { if (m.incoming !== false) { m.authorEmail = "pieter@clover.co.za"; m.author = "Pieter Venter"; } }); tabCrm().rows["${key}"].client = c.case.companyText; })()`);
    t.E(`DEMO_W.ns["${key}"] = demoCase("d${key}")`);
    t.E(`openWork({ caseKey: "${key}", tab: "overview" })`); await wait(1800);
    const card = t.d.getElementById("wAnon");
    ok("anonymous client: a red 'Link the real client' card at the top of Overview", !!card && /anonymous account/.test(card.textContent) && /pieter@clover\.co\.za/.test(card.textContent), card && card.textContent.slice(0, 300));
    ok("anonymous client: suggests the client from the practice number in the email", /Cloverleaf Dental/.test(card.textContent) && /practice number 0789012 in the email/.test(card.textContent), card.textContent);
    ok("anonymous client: numbers in the email can be searched with one click", !!card.querySelector('[data-ce="anonNr"][data-q="0789012"]'));
    t.E("CE.suggFor = W.seq; CE.sugg = { companies: [], contacts: [] }"); setv(t, q('[data-wf="ceCoQ"]'), "Hopelands"); q('[data-ce="coFind"]').click(); await wait(800);
    ok("anonymous client: search by practice number, name or description", /Hopelands Farming/.test(t.d.getElementById("wAnon").textContent));
    // closing is blocked
    const closed = t.E("W.ns.statuses.find((x) => /closed/i.test(x.name)).id"); setv(t, q('[data-wf="status"]'), closed, "change"); q('[data-w="saveStatus"]').click(); await wait(600);
    ok("anonymous client: the case can't be closed until the real client is linked", /anonymous account\. Link the real client/.test(t.d.getElementById("wBody").textContent) && t.E("W.ns.case.statusText") !== "Closed");
    // My day flags it
    t.E('show("day"); S.dayLane = "all"; renderDay()'); await wait(200);
    // link the suggested one
    t.E("CE.suggFor = null; CE.res = null; wRender()"); await wait(800);
    const pick = [...t.d.getElementById("wAnon").querySelectorAll('[data-ce="anonPick"]')].find((b) => /Cloverleaf/.test(b.closest("li").textContent));
    pick.click(); await wait(1500);
    ok("anonymous client: Link this client puts the real client on the case", t.E("W.ns.case.companyText") === "Cloverleaf Dental" && !t.d.getElementById("wAnon") && t.E(`tabCrm().rows["${key}"].client`) === "Cloverleaf Dental", t.E("W.ns.case.companyText"));
    // the contact: the sender isn't a contact there yet: add them, prefilled
    const sb = t.d.getElementById("ceSenderBox");
    ok("contact: the email's sender is offered as the case contact", !!sb && /pieter@clover\.co\.za/.test(sb.textContent) && !!sb.querySelector('[data-ce="senderAdd"]'), sb && sb.textContent);
    sb.querySelector('[data-ce="senderAdd"]').click(); await wait(100);
    ok("contact: the Add contact form is filled in from the email (name and address)", q('[data-wf="ceMail"]').value === "pieter@clover.co.za" && q('[data-wf="ceFirst"]').value === "Pieter" && q('[data-wf="ceLast"]').value === "Venter" && q('[data-wf="ceOnCase"]').checked);
  }
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

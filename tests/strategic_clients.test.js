// AHT's strategic clients are in every Hub's client types by default. run: node tests/strategic_clients.test.js
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info)); } };
const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
} });
const E = (x) => dom.window.eval(x);
setTimeout(() => {
  const c = E("JSON.stringify(normaliseCfg({}).clientTypes)");
  const m = JSON.parse(c);
  { const em = JSON.parse(E("JSON.stringify(normaliseCfg({}).clientTypeEmails)"));
    ok("their email addresses are standard too", Object.keys(em).length === 41 && em["@email:@healthrad.co.za"][0] === "@healthrad.co.za" && em["N1581259 Isuzu Motors South Af"][0] === "@isuzu.co.za" && em["M_113761 UNIVERSITY OF PTA"][0] === "@up.ac.za" && em["2581 Cancer Care HealthOne"][0] === "@cancercare.co.za" && em["19693 SANDTON ONCOLOGY"][0] === "@sandtononcology.co.za", em);
    { const m = JSON.parse(E('JSON.stringify(normaliseCfg({ clientTypes: { "135192 Hopelands Cancer Centre Pty Ltd": "Strategic", "M_113397 TOYOTA SA MANUFAC": "Strategic" }, clientTypeEmails: { "M_113397 TOYOTA SA MANUFAC": ["@toyotasa.co.za"] } }).clientTypeEmails)'));
      ok("…given to a client line typed with its full name, and not over addresses already filled in", m["135192 Hopelands Cancer Centre Pty Ltd"][0] === "@hopelands.co.za" && m["M_113397 TOYOTA SA MANUFAC"].join() === "@toyotasa.co.za", m); }
    ok("…once: addresses removed later stay removed", E('Object.keys(normaliseCfg({ clientTypes: {}, ctSeed1: true, ctSeed: 3, ctEmailSeed1: true, ctEmailSeed2: true }).clientTypeEmails || {}).length') === 0); }
  ok("standard client types: 17 strategic (with Isuzu, SABN and @healthrad.co.za) and 24 dealer lines (with @eezieitsolutions.co.za)", Object.values(m).filter((v) => v === "Strategic").length === 17 && Object.values(m).filter((v) => v === "Dealer").length === 24 && m["N1581259 Isuzu Motors South Af"] === "Strategic" && m["N189288 South African Bank"] === "Strategic", m);
  ok("a client already typed in with its full name isn't added twice", E('Object.keys(normaliseCfg({ clientTypes: { "135192 Hopelands Cancer Centre Pty Ltd": "Strategic" } }).clientTypes).filter((k) => /Hopelands/.test(k)).length') === 1);
  ok("a Hub that already had the first 14 gets Isuzu too, once", E('Object.keys(normaliseCfg({ clientTypes: {}, ctSeed1: true }).clientTypes).includes("N1581259 Isuzu Motors South Af")') && !E('Object.keys(normaliseCfg({ clientTypes: {}, ctSeed1: true }).clientTypes).includes("M_113397 TOYOTA SA MANUFAC")') && E('normaliseCfg({ clientTypes: {}, ctSeed1: true }).ctSeed') === 3);
  ok("added only once: a client removed later stays removed", E('Object.keys(normaliseCfg({ clientTypes: {}, ctSeed1: true, ctSeed: 3, ctEmailSeed1: true, ctEmailSeed2: true }).clientTypes).length') === 0);
  ok("a client set to another type keeps that type", E('normaliseCfg({ clientTypes: { "M_113347 University of Pretoria": "Corporate" } }).clientTypes["M_113347 University of Pretoria"]') === "Corporate");
  E("HUB.cfg = normaliseCfg({})");
  ok("NetSuite's full names count as strategic", E('isStrategicClient("M_113397 TOYOTA SA MANUFACTURING (PTY) LTD")') && E('isStrategicClient("2581 Cancer Care HealthOne Oncology")') && E('isStrategicClient("19693 SANDTON ONCOLOGY")') && E('isStrategicClient("m_112092 mosselbay cancer care")') && E('isStrategicClient("N1581259 Isuzu Motors South Africa (Pty) Ltd")'));
  ok("other clients don't", !E('isStrategicClient("12581 Something else")') && !E('isStrategicClient("Lindiwe Textiles")'));
  // the client's type from the case's email address, when NetSuite didn't link the customer
  E(`HUB.cfg.clientTypes = { ...HUB.cfg.clientTypes, "Barloworld Dealers": "Dealer" }; HUB.cfg.clientTypeEmails = { "N1581259 Isuzu Motors South Af": ["@isuzu.co.za"], "Barloworld Dealers": ["barloworld", "@bwdealer.co.za"] }`);
  ok("email: a case with no customer but an @isuzu.co.za address is Strategic", E('clientTypeOf("", "thandi.m@isuzu.co.za")') === "Strategic" && E('isStrategicClient("", "Thandi.M@ISUZU.co.za")'));
  ok("email: a dealer recognised by part of the address", E('clientTypeOf("Unknown customer", "ops@barloworld-motors.co.za")') === "Dealer" && E('clientTypeOf("", "x@bwdealer.co.za")') === "Dealer");
  ok("name OR email: either one is enough; other addresses don't match", E('clientTypeOf("M_113347 University of Pretoria", "a@gmail.com")') === "Strategic" && E('clientTypeOf("Some other customer", "a@isuzu.co.za")') === "Strategic" && E('clientTypeOf("", "someone@gmail.com")') === "" && E('clientTypeOf("", "")') === "");
  E(`HUB.cfg.clientTypes = { ...HUB.cfg.clientTypes, "Go-live client": "Project" }; HUB.cfg.clientTypeEmails = { ...HUB.cfg.clientTypeEmails, "Go-live client": ["@golive.co.za"] }`);
  ok("Project wins over Strategic when both match; glows purple by default", E('clientTypeOf("M_113347 University of Pretoria", "a@golive.co.za")') === "Project" && E('clientGlow("Go-live client").colour') === "purple");
  ok("name OR email: when they point to different types, Strategic wins over Dealer", E('clientTypeOf("Barloworld Dealers", "x@isuzu.co.za")') === "Strategic" && E('clientTypeOf("Barloworld Dealers", "x@gmail.com")') === "Dealer");
  ok("glow: follows the email too", E('clientGlow("", "thandi@isuzu.co.za").colour') === "red" && E('clientGlow("", "ops@barloworld.co.za").colour') === "blue");
  // batch 3: Dealers and SABN, also lines with only an email address
  E("HUB.cfg = normaliseCfg({})");
  ok("Dealers by name or by email glow blue; SABN is Strategic (red)", E('clientGlow("1580473 Elsolve Billing Services (Pty) Ltd").colour') === "blue" && E('clientGlow("", "accounts@fxsos.co.za").colour') === "blue" && E('clientGlow("", "Simon@Maysolve.co.za").colour') === "blue" && E('clientGlow("N189288 South African Bank Note Company").colour') === "red" && E('clientGlow("", "it@sabn.co.za").colour') === "red");
  ok("a line with only an email address: matched by that address, never by a name", E('clientTypeOf("", "helpdesk@runtech.co.za")') === "Dealer" && E('clientTypeOf("", "zirk@3gi.co.za")') === "Dealer" && E('clientTypeOf("", "other@3gi.co.za")') === "" && E('clientTypeOf("@email:", "")') === "");
  ok("a Hub that already lists a client keeps its type and gets the addresses", E('JSON.stringify((() => { const c = normaliseCfg({ clientTypes: { "158064 Flexitron Support Cases": "Corporate" }, clientTypeEmails: {}, ctSeed1: true, ctSeed: 2, ctEmailSeed1: true }); return [c.clientTypes["158064 Flexitron Support Cases"], c.clientTypeEmails["158064 Flexitron Support Cases"]]; })())') === '["Corporate",["@fxsos.co.za"]]');
  ok("an email-only address already on another line isn't added again", E('Object.keys(normaliseCfg({ clientTypes: { "Runtech": "Dealer" }, clientTypeEmails: { "Runtech": ["@runtech.co.za"] }, ctSeed1: true, ctSeed: 2, ctEmailSeed1: true }).clientTypes).filter((k) => /runtech/i.test(k)).length') === 1);
  // a case with no customer linked: the type comes from its email address, wherever the Hub found it
  E(`window.__keep = S.crmData; S.crmData = { cols: ["Case Number", "Subject", "Company", "Assigned To", "Status"], rows: { "90001": { client: "", subject: "Printer", status: "Not Started", all: [] }, "90002": { client: "", subject: "Login", status: "Not Started", all: [] }, "90003": { client: "", subject: "Report", status: "Not Started", all: [] }, "90004": { client: "", subject: "Other", status: "Not Started", all: [] } } }`);
  E(`store.set("sh.caseDesc", { "90001": { text: "From: Pieter <pieter@isuzu.co.za> the printer is broken", mod: "" }, "90002": { text: "", email: "ops@runtech.co.za" } }); if (typeof AL !== "undefined") AL.descs = null; store.set("sh.caseMail", { "90003": "helpdesk@sabn.co.za" })`);
  ok("no customer: Strategic from an address in the description", E('caseInfo("90001").clientType') === "Strategic" && E('clientGlow("", caseInfo("90001").mails).colour') === "red", E('JSON.stringify(caseInfo("90001"))'));
  ok("no customer: Dealer from the case's own email address (read with the descriptions)", E('caseInfo("90002").clientType') === "Dealer" && E('clientGlow("", caseInfo("90002").mails).colour') === "blue");
  ok("no customer: Strategic from the people on its emails, once someone opened it", E('caseInfo("90003").clientType') === "Strategic");
  ok("no customer and no known address: no type, no glow", E('caseInfo("90004").clientType') === "" && E('clientGlow("", caseInfo("90004").mails).colour') === "");
  E("caseMailRemember('90004', { case: { email: 'x@fxsos.co.za' }, messages: [{ authorEmail: 'cases.8589638_1@8589638.email.netsuite.com' }] })");
  ok("opening a case remembers its addresses (not NetSuite's own)", E('store.get("sh.caseMail")["90004"]') === "x@fxsos.co.za" && E('caseInfo("90004").clientType') === "Dealer");
  E("S.crmData = window.__keep");
  // queue: ★ jump-the-queue, then Strategic, then Dealer, then the rest; oldest first within each
  const EN = require("../src/engine.js");
  ok("queue rank: Project, Strategic, Dealer, Corporate, the rest", EN.queueRank({ clientType: "Project" }) === 0 && EN.queueRank({ clientType: "Projects" }) === 0 && EN.queueRank({ strategic: true }) === 1 && EN.queueRank({ clientType: "Strategic" }) === 1 && EN.queueRank({ clientType: "Dealer" }) === 2 && EN.queueRank({ clientType: "Corporate" }) === 3 && EN.queueRank({ clientType: "Standard" }) === 4 && EN.queueRank({}) === 4 && EN.queueRank({ clientType: "Project", strategic: true }) === 0);
  const day = (n) => new Date(Date.UTC(2026, 11, n)).toISOString();
  const cases = [{ key: "old-std", created: day(1) }, { key: "dealer", clientType: "Dealer", created: day(5) }, { key: "strat-new", strategic: true, created: day(9) }, { key: "strat-old", strategic: true, created: day(3) }, { key: "star", prioClient: true, created: day(10) }, { key: "corp", clientType: "Corporate", created: day(2) }, { key: "proj", clientType: "Project", created: day(8) }];
  const order = EN.assignBatch(cases, [], {}, {}, Date.UTC(2026, 11, 11)).map((x) => x.c.key);
  ok("queue: ★ client, Project, Strategic (oldest first), Dealer, Corporate, then the rest", order.join() === "star,proj,strat-old,strat-new,dealer,corp,old-std", order);
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
}, 800);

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
  ok("all 15 strategic clients are there by default (with Isuzu)", Object.keys(m).length === 15 && m["N1581259 Isuzu Motors South Af"] === "Strategic" && Object.values(m).every((v) => v === "Strategic"), m);
  ok("a client already typed in with its full name isn't added twice", E('Object.keys(normaliseCfg({ clientTypes: { "135192 Hopelands Cancer Centre Pty Ltd": "Strategic" } }).clientTypes).filter((k) => /Hopelands/.test(k)).length') === 1);
  ok("a Hub that already had the first 14 gets Isuzu too, once", E('JSON.stringify(Object.keys(normaliseCfg({ clientTypes: {}, ctSeed1: true }).clientTypes))') === '["N1581259 Isuzu Motors South Af"]' && E('normaliseCfg({ clientTypes: {}, ctSeed1: true }).ctSeed') === 2);
  ok("added only once: a client removed later stays removed", E('Object.keys(normaliseCfg({ clientTypes: {}, ctSeed1: true, ctSeed: 2 }).clientTypes).length') === 0);
  ok("a client set to another type keeps that type", E('normaliseCfg({ clientTypes: { "M_113347 University of Pretoria": "Corporate" } }).clientTypes["M_113347 University of Pretoria"]') === "Corporate");
  E("HUB.cfg = normaliseCfg({})");
  ok("NetSuite's full names count as strategic", E('isStrategicClient("M_113397 TOYOTA SA MANUFACTURING (PTY) LTD")') && E('isStrategicClient("2581 Cancer Care HealthOne Oncology")') && E('isStrategicClient("19693 SANDTON ONCOLOGY")') && E('isStrategicClient("m_112092 mosselbay cancer care")') && E('isStrategicClient("N1581259 Isuzu Motors South Africa (Pty) Ltd")'));
  ok("other clients don't", !E('isStrategicClient("12581 Something else")') && !E('isStrategicClient("Lindiwe Textiles")'));
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
}, 800);

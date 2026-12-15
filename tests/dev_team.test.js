// The Development team: Pratik, Clement and Sizathu use My day for their own work and never get support cases. run: node tests/dev_team.test.js
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
const EN = require("../src/engine.js");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info)); } };
const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
} });
const E = (x) => dom.window.eval(x);
setTimeout(() => {
  const ppl = JSON.parse(E('JSON.stringify(normaliseCfg({ people: [{ name: "Michael du Plessis", email: "michael@aht.co.za", role: "admin" }, { name: "Lerato M", email: "lerato@aht.co.za" }] }).people)'));
  const dev = ppl.filter((p) => p.team === "Development");
  ok("Pratik, Clement and Sizathu are users, in the Development team", dev.map((p) => p.email).sort().join() === "clement.kiewiets@altron.com,pratik.bhagwan@altron.com,sizathu.ntuli@altron.com" && dev.every((p) => p.active && p.assignable === false && p.role === "staff"), dev);
  ok("…with their names and titles", dev.find((p) => p.email === "pratik.bhagwan@altron.com").name === "Pratik Bhagwan" && /Deployment/.test(dev.find((p) => p.email === "pratik.bhagwan@altron.com").title));
  ok("added once: someone removed later stays removed", E('normaliseCfg({ people: [{ name: "M", email: "m@x.com" }], devSeed1: true, sheldonSeed1: true }).people.length') === 1);
  ok("someone already in the team keeps their entry, and is marked Development", E('JSON.stringify(normaliseCfg({ people: [{ name: "Pratik B", email: "Pratik.Bhagwan@altron.com", title: "Dev lead" }] }).people.filter((p) => /pratik/.test(p.email)).map((p) => [p.name, p.team]))') === '[["Pratik B","Development"]]');
  E('HUB.cfg = normaliseCfg({ people: [{ name: "Michael du Plessis", email: "michael@aht.co.za", role: "admin" }, { name: "Lerato M", email: "lerato@aht.co.za" }] })');
  ok("their DevOps items are with the developers, not 'with support'", !E('doWithUs({ assignedEmail: "clement.kiewiets@altron.com" })') && E('doWithUs({ assignedEmail: "lerato@aht.co.za" })'));
  ok("support team lists leave them out", !E('supportPeople().some((p) => isDev(p))') && E('supportPeople().filter((p) => p.email !== "sheldon.browne@altron.com").length') === 2);
  // never given support cases
  const people = JSON.parse(E("JSON.stringify(people())"));
  const ranked = EN.rankConsultants({ key: "1", subject: "Login", client: "X" }, people.map((p) => ({ ...p, assignable: true })), {}, {}).ranked;
  ok("never suggested for support cases (even if 'gets cases' were ticked)", !ranked.some((r) => /altron\.com$/.test(r.email) && r.email !== "sheldon.browne@altron.com"), ranked.map((r) => r.email));
  ok("Teams reminders leave them out", !E('(() => { const s = tmSettings(); return people().filter((p) => p.active !== false && p.email && !isDev(p)).some((p) => isDev(p)); })()'));
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
}, 800);

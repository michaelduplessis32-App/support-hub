// Build number at the bottom left (run: node tests/build_version.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
const log = require("fs").readFileSync(__dirname + "/../CHANGELOG.md", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 300)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const top = Number(/^## Build (\d+)/m.exec(log)[1]);
const count = Number(require("child_process").execSync("git rev-list --count HEAD", { cwd: __dirname + "/.." }).toString().trim());
ok("CHANGELOG: newest build is the next commit (or this one)", top === count + 1 || top === count, { top, count });
ok("page carries the build number", html.includes(`<meta name="hub-build" content="${top}">`));
const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
  w.localStorage.setItem("sh.lastBuild", JSON.stringify(top - 2));
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.fetch = async (url) => (/\?build=/.test(url) ? { ok: true, text: async () => `<meta name="hub-build" content="${top + 1}">` } : { ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ value: [] }) });
} });
const w = dom.window, d = w.document, E = (x) => w.eval(x);
(async () => {
  await wait(2000);
  ok("bottom left shows the build", new RegExp(`^Build ${top} · `).test(d.getElementById("buildBtn").textContent), d.getElementById("buildBtn").textContent);
  ok("build time is shown as SAST", / SAST$/.test(d.getElementById("buildBtn").textContent));
  ok("times are shown in SAST on a 24-hour clock", E('new Date("2026-12-08T13:58:00Z").toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })') === "15:58" && /15:58/.test(E('new Date("2026-12-08T13:58:00Z").toLocaleString()')));
  ok("after an update: says the Hub is on the new build", new RegExp(`updated to build ${top}`, "i").test(d.getElementById("banner").textContent), d.getElementById("banner").textContent);
  ok("remembers the build it has shown", w.localStorage.getItem("sh.lastBuild") === String(top));
  d.getElementById("buildBtn").click(); await wait(50);
  const dlg = d.getElementById("buildDlg");
  ok("click: what's new, newest first", dlg.open && dlg.querySelectorAll(".buildentry").length >= 5 && new RegExp(`Build ${top}`).test(dlg.querySelector(".buildentry h3").textContent));
  const n = await E("checkNewBuild()");
  ok("a newer published build is noticed", n === top + 1 && !d.getElementById("buildNew").hidden && new RegExp(`Build ${top + 1} is ready`).test(d.getElementById("buildNew").textContent));
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

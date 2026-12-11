// The Hub on Azure Static Web Apps: Microsoft 365 sign-in decides who gets in and as what; settings on the server.
// run: node tests/hosted.test.js   (a fake /api stands in for Azure)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 400)); } };
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

function start(server, local) {
  const calls = [];
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://supporthub.azurestaticapps.net/", beforeParse(w) {
    if (local) w.localStorage.setItem("sh.cfgLocal", JSON.stringify(local));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true;
    const res = (status, body) => ({ ok: status < 400, status, headers: { get: (h) => (/content-type/i.test(h) ? "application/json" : null) }, json: async () => body, text: async () => JSON.stringify(body) });
    w.fetch = async (url, o = {}) => {
      const u = String(url), m = (o.method || "GET").toUpperCase();
      if (u === "/api/me") { calls.push(["me"]); return res(server.me.status || 200, server.me); }
      if (u === "/api/audit") { calls.push(["audit"]); return server.me.role === "admin" ? res(200, { ok: true, entries: [{ at: "2026-12-11T18:20:00Z", who: "michael.duplessis@altron.com", what: "Lerato switched off", detail: "changed lerato.m@altron.com" }] }) : res(403, { ok: false, error: "Only the administrator can see the change log." }); }
      if (u === "/api/config" && m === "GET") { calls.push(["get"]); return res(200, { ok: true, cfg: server.cfg, etag: server.etag }); }
      if (u === "/api/config" && m === "PUT") {
        const b = JSON.parse(o.body); calls.push(["put", b]);
        if (server.me.role !== "admin") return res(403, { ok: false, error: "Only the administrator can change the Hub's settings." });
        if (b.etag !== server.etag) return res(412, { ok: false, error: "Someone else saved the settings in the meantime." });
        server.cfg = b.cfg; server.etag = 'W/"' + (Number(server.etag.replace(/\D/g, "")) + 1) + '"';
        return res(200, { ok: true, etag: server.etag });
      }
      return res(200, { value: [] });
    };
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x), calls };
}
const PEOPLE = [{ name: "Michael du Plessis", email: "michael.duplessis@altron.com", role: "admin" }, { name: "Lerato M", email: "lerato.m@altron.com" }];

(async () => {
  // ---------- administrator ----------
  {
    const server = { me: { hosted: true, ok: true, email: "michael.duplessis@altron.com", name: "Michael du Plessis", role: "admin", configured: true }, cfg: { people: PEOPLE, rules: [{ id: "teamsRemind", on: true }], ctSeed1: true, ctSeed: 3, ctEmailSeed1: true, devSeed1: true }, etag: 'W/"1"' };
    const t = start(server);
    await wait(500);
    ok("hosted: the Hub notices it's on Azure", t.E("HOST.on") === true && t.E("HOST.me.role") === "admin");
    await t.E("hubGate(true)"); await wait(100);
    ok("admin: role from the server, no PIN needed; settings from the server", t.E("HUB.role") === "admin" && t.E("HUB.mode") === "server" && t.E("HUB.cfg.rules.some((r) => r.id === 'teamsRemind')"));
    ok("admin: the administrator sections show; no Unlock button", ["unas", "team", "auto", "access"].every((v) => !t.d.querySelector(`#sideNav [data-view="${v}"]`).hidden) && t.d.getElementById("lockBtn").hidden);
    ok("admin: name and 'signed in with Microsoft' at the bottom left", /Michael du Plessis/.test(t.d.getElementById("whoName").textContent) && /signed in with Microsoft/i.test(t.d.getElementById("whoRole").textContent));
    const where = await t.E('saveCfg({ ...HUB.cfg, targets: { ...HUB.cfg.targets, updateDays: 4 } }, "test save")');
    const put = t.calls.filter((c) => c[0] === "put").pop();
    ok("admin: saving goes to the server, with the version it was based on", where === "server" && put && put[1].etag === 'W/"1"' && put[1].what === "test save" && server.cfg.targets.updateDays === 4 && t.E("HOST.etag") === 'W/"2"');
    server.etag = 'W/"9"';   // someone else saved
    let err = ""; try { await t.E('saveCfg({ ...HUB.cfg }, "second")'); } catch (e) { err = e.message; }
    ok("admin: a save over someone else's newer one is refused and the settings reload", /Someone else saved/.test(err) && t.E("HOST.etag") === 'W/"9"');
    ok("hosted: nothing is kept in this browser's settings store", !t.w.localStorage.getItem("sh.cfgLocal"));
    // make Lerato an administrator in People & access
    server.etag = t.E("HOST.etag");
    t.E('show("access")'); await wait(200);
    const idx = t.E('HUB.draft.people.findIndex((p) => p.email === "lerato.m@altron.com")');
    t.d.querySelector(`[data-pa-open="${idx}"]`).click(); await wait(50);
    const sel = t.d.querySelector(`select[data-pi="${idx}"][data-k="role"]`);
    ok("People & access: an Access choice per person (User / Administrator); the main administrator has none", !!sel && /Administrator/.test(sel.textContent) && !t.d.querySelector(`select[data-pi="${t.E('HUB.draft.people.findIndex((p) => p.email === "michael.duplessis@altron.com")')}"][data-k="role"]`));
    ok("People & access: 'Can sign in' explains the Microsoft 365 sign-in", /Microsoft 365 account/.test(t.d.getElementById("acCards").textContent));
    sel.value = "admin"; sel.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(30);
    t.d.getElementById("acSave").click(); await wait(400);
    ok("…saved on the server: Lerato is an administrator", server.cfg.people.find((p) => p.email === "lerato.m@altron.com").role === "admin", server.cfg.people);
    ok("Settings: says they're kept on the server for everyone", /Settings for everyone/.test(t.d.getElementById("cfgPanel").textContent) && !/saved in this browser/.test(t.d.getElementById("cfgPanel").textContent));
    const ab = t.d.getElementById("auditBox"); ab.open = true; ab.dispatchEvent(new t.w.Event("toggle")); await wait(200);
    ok("Change log: who changed what, by name, in SAST", /Michael du Plessis/.test(ab.textContent) && /Lerato switched off/.test(ab.textContent) && /20:20/.test(ab.textContent), ab.textContent);
  }
  // ---------- user ----------
  {
    const server = { me: { hosted: true, ok: true, email: "lerato.m@altron.com", name: "Lerato M", role: "staff" }, cfg: { people: PEOPLE, ctSeed1: true, ctSeed: 3, ctEmailSeed1: true, devSeed1: true }, etag: 'W/"1"' };
    const t = start(server);
    await wait(500); await t.E("hubGate(true)"); await wait(100);
    ok("user: role from the server; administrator sections hidden, no way to unlock them with a PIN", t.E("HUB.role") === "staff" && t.d.querySelector('#sideNav [data-view="team"]').hidden && t.d.getElementById("lockBtn").hidden && t.E("isUnlocked()") === false);
    t.E('sessionStorage.setItem("sh.unlock", JSON.stringify({ until: Date.now() + 9e6, check: lockCheck().hash.slice(0, 12) }))');
    ok("user: an old PIN unlock in the browser doesn't make them an administrator", t.E("isUnlocked()") === false);
    let err = ""; try { await t.E('saveCfg({ ...HUB.cfg }, "x")'); } catch (e) { err = e.message; }
    ok("user: can't save settings", /Only the administrator/.test(err) && !t.calls.some((c) => c[0] === "put"));
  }
  // ---------- not on the list ----------
  {
    const server = { me: { hosted: true, ok: false, status: 403, email: "someone@altron.com", name: "Someone", why: "not on the Hub's user list" }, cfg: null, etag: "" };
    const t = start(server);
    await wait(500);
    ok("not on the list: the Hub says so, names the account, offers Sign out", !t.d.getElementById("denied").hidden && /someone@altron\.com/.test(t.d.getElementById("deniedText").textContent) && /not on the Hub's user list/.test(t.d.getElementById("deniedText").textContent) && !!t.d.querySelector('#deniedText a[href="/logout"]'));
    ok("not on the list: hubGate refuses", (await t.E("hubGate(true)")) === false && t.E("HUB.role") === null);
  }
  // ---------- first time on the server: move this computer's settings up ----------
  {
    const local = { people: PEOPLE, targets: { updateDays: 6 }, rules: [{ id: "teamsRemind", on: true }], ctSeed1: true, ctSeed: 3, ctEmailSeed1: true, devSeed1: true };
    const server = { me: { hosted: true, ok: true, email: "michael.duplessis@altron.com", name: "Michael du Plessis", role: "admin", configured: false }, cfg: null, etag: "" };
    const t = start(server, local);
    await wait(500); await t.E("hubGate(true)"); await wait(100);
    const btn = t.d.getElementById("hostMoveBtn");
    ok("first time: the administrator is offered to move this computer's settings to the server", !!btn && /aren't on the server yet/.test(t.d.body.textContent));
    btn.click(); await wait(300);
    ok("…moved: the server has them", server.cfg && server.cfg.targets.updateDays === 6 && t.calls.some((c) => c[0] === "put" && /Moved this computer/.test(c[1].what)));
  }
  // ---------- coming from the old address: load the settings file ----------
  {
    const server = { me: { hosted: true, ok: true, email: "michael.duplessis@altron.com", name: "Michael du Plessis", role: "admin", configured: false }, cfg: null, etag: "" };
    const t = start(server);
    await wait(500); await t.E("hubGate(true)"); await wait(100);
    ok("first time, new address: the banner explains how to bring the settings from the old address", /Download all Hub settings/.test(t.d.body.textContent) && !!t.d.getElementById("hubCfgFile"));
    const file = { kind: "support-hub-cfg", version: 1, cfg: { people: PEOPLE, targets: { updateDays: 5 }, ctSeed1: true, ctSeed: 3, ctEmailSeed1: true, devSeed1: true } };
    const inp = t.d.getElementById("hubCfgFile");
    Object.defineProperty(inp, "files", { value: [new t.w.File([JSON.stringify(file)], "s.json", { type: "application/json" })], configurable: true });
    inp.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(400);
    ok("…loaded from the file onto the server", server.cfg && server.cfg.targets.updateDays === 5 && server.cfg.people.length >= 2 && t.calls.some((c) => c[0] === "put" && /from a file/.test(c[1].what)), server.cfg);
    Object.defineProperty(inp, "files", { value: [new t.w.File(["{\"x\":1}"], "bad.json")], configurable: true });
    const before = t.calls.length; inp.dispatchEvent(new t.w.Event("change", { bubbles: true })); await wait(300);
    ok("…a wrong file is refused", t.calls.slice(before).every((c) => c[0] !== "put") && /isn't a Hub settings file/.test(t.d.body.textContent));
  }
  // ---------- GitHub Pages: as before ----------
  {
    const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) { w.HTMLDialogElement.prototype.showModal = function () {}; w.fetch = async () => ({ ok: false, status: 404, headers: { get: () => "text/html" }, json: async () => ({}) }); } });
    await wait(500);
    ok("GitHub Pages: no server, works as before (settings on this computer)", dom.window.eval("HOST.on") === false && (await dom.window.eval("hostedCheck()")) === false);
  }
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

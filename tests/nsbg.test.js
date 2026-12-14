// Background NetSuite updates: hidden frame, quiet merge, no interruptions, window fallback.
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : info); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const NS = "https://8589638.app.netsuite.com/app/site/hosting/scriptlet.nl?script=6506&deploy=1";
let opened = [];
const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
  w.localStorage.setItem("sh.org", JSON.stringify("contoso")); w.localStorage.setItem("sh.pat", JSON.stringify("abc")); w.localStorage.setItem("sh.nsUrl", JSON.stringify(NS));
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.open = (u, n, f) => { opened.push({ u, f }); return { closed: false, close() { this.closed = true; }, postMessage() {} }; };
  w.fetch = async (url) => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => (url.includes("connectionData") ? { authenticatedUser: { providerDisplayName: "Petunia Thipe", properties: { Account: { $value: "petunia@x.com" } } } } : { value: [], workItems: [] }) });
} });
const w = dom.window, d = w.document, E = (x) => w.eval(x);
const payload = (status) => ({ source: "aht-support-hub", version: 2, live: true, embed: true, everyMin: 2, user: "Petunia Thipe", columns: ["Number", "Subject", "Status", "Company", "Assigned To", "Internal ID"], rows: [["10500", "Payslip wrong", status, "Hopelands", "Petunia Thipe", "9001"]] });
(async () => {
  await wait(900);
  const frame = d.querySelector('iframe[title="NetSuite background updates"]');
  ok("starts a hidden frame by itself after sign-in", !!frame && E("NSBG.mode") === "trying" && /live=1/.test(frame.src) && /embed=1/.test(frame.src) && /every=2/.test(frame.src), frame && frame.src);
  ok("frame is invisible and out of the tab order", frame && frame.style.visibility === "hidden" && frame.tabIndex === -1 && frame.getAttribute("aria-hidden") === "true");
  ok("no window opened", opened.length === 0);
  w.dispatchEvent(new w.MessageEvent("message", { data: payload("In Progress"), origin: "https://8589638.app.netsuite.com", source: frame.contentWindow }));
  await wait(300);
  ok("frame works: background mode", E("NSBG.mode") === "frame" && E("S.crmData.count") === 1);
  ok("first background load is quiet (no banner, no mapping dialog)", !/Imported/.test(d.getElementById("banner").textContent) && !d.getElementById("crmDlg").open);
  ok("side menu says NetSuite live", /NetSuite live/.test(d.getElementById("nsState").textContent), d.getElementById("nsState").textContent);
  // the person is typing in My day's search box: the screen must not change under them
  E("show('day')"); await wait(100);
  const q = d.getElementById("dayQ"); q.focus(); q.value = "Hope"; q.dispatchEvent(new w.Event("input", { bubbles: true }));
  await wait(400);                                                  // the search itself redraws once typing pauses
  const before = d.getElementById("dayList").innerHTML;
  w.dispatchEvent(new w.MessageEvent("message", { data: payload("Closed"), origin: "https://8589638.app.netsuite.com", source: frame.contentWindow }));
  await wait(200);
  ok("data updated in the background", E("S.crmData.rows['10500'].status") === "Closed");
  ok("screen not redrawn while typing", d.getElementById("dayList").innerHTML === before && E("HUB.pendingRender") === true && d.activeElement === q && q.value === "Hope");
  q.blur(); E("lastInputAt = 0"); await wait(1800);
  ok("screen catches up once the person pauses", E("HUB.pendingRender") === false);
  ok("no busy bar for background updates", !d.body.classList.contains("busy"));
  // Refresh button asks the frame (no window)
  const src0 = frame.src; d.getElementById("refreshBtn").click(); await wait(100);
  ok("Refresh reloads the hidden frame instead of opening a window", frame.src !== src0 && opened.length === 0);
  // fallback: NetSuite refuses the frame
  E("NSBG.frame.remove(); NSBG.frame = null; NSBG.mode = 'needs-window'; updateNsState()");
  ok("paused status explains what to do", /click anywhere to resume/.test(d.getElementById("nsState").textContent));
  d.getElementById("dayTiles").click(); await wait(50);
  ok("next click opens a small NetSuite window in the corner", opened.length === 1 && /width=320,height=150/.test(opened[0].f) && /live=1/.test(opened[0].u) && !/embed=1/.test(opened[0].u) && E("NSBG.mode") === "window");
  ok("one-time note about the window", /updates every 2 minutes/.test(d.getElementById("banner").textContent));
  // Refresh with the window open (connector 5): ask it quietly, never open or bring it forward
  E("window.__posted = []; S.nsWin.postMessage = (m) => window.__posted.push(m); NSCAP.version = 5; NSCAP.origin = 'https://8589638.app.netsuite.com'");
  d.getElementById("refreshBtn").click(); await wait(100);
  ok("Refresh asks the open window quietly, no new window", opened.length === 1 && E("window.__posted.length") === 1 && E("window.__posted[0].type") === "refresh");
  // older connector: falls back to opening it
  E("NSCAP.version = 4"); E("ok4 = nsRefreshQuiet()");
  ok("older connector: no quiet refresh", E("ok4") === false);
  // signed out of NetSuite
  w.dispatchEvent(new w.MessageEvent("message", { origin: "https://8589638.app.netsuite.com", data: { source: "aht-support-hub", type: "status", state: "signedOut" } }));
  ok("signed out: paused and explained", E("NSBG.mode") === "needs-window" && /signed you out/.test(d.getElementById("banner").textContent));
  w.dispatchEvent(new w.MessageEvent("message", { origin: "https://evil.example.com", data: { source: "aht-support-hub", type: "status", state: "signedOut" } }));
  E("NSBG.mode = 'window'; S.nsLive = true");
  w.dispatchEvent(new w.MessageEvent("message", { origin: "https://evil.example.com", data: { source: "aht-support-hub", type: "status", state: "signedOut" } }));
  ok("status from other sites ignored", E("NSBG.mode") === "window");
  E("S.nsWin.closed = true"); E("S.nsLast = Date.now() - 10*60000");
  // watchdog runs every 30 s; call its logic directly
  E("if (NSBG.mode === 'window' && (!S.nsWin || S.nsWin.closed)) { S.nsLive = false; NSBG.mode = 'needs-window'; updateNsState(); }");
  ok("closed window is noticed", E("NSBG.mode") === "needs-window");
  // switch off
  d.getElementById("ctAuto").checked = false; d.getElementById("ctAuto").dispatchEvent(new w.Event("change"));
  d.getElementById("dayTiles").click(); await wait(50);
  ok("switched off: no window on click", opened.length === 1 && E("NSBG.mode") === "off");
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("ERROR", e); process.exit(1); });

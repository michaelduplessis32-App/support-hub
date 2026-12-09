// Sign in with Microsoft (Entra), no DevOps token (run: node tests/msauth.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const { webcrypto } = require("crypto");
const base = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
const TEN = "11111111-2222-3333-4444-555555555555", CID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const html = (extra = {}) => base.replace(/window\.HUB_AUTH = \{[^;]*\};/, "window.HUB_AUTH = " + JSON.stringify({ tenantId: TEN, clientId: CID, org: "altron-healthtech", allowTokens: true, ...extra }) + ";");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 400)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const idTok = "x." + Buffer.from(JSON.stringify({ preferred_username: "michael@altron.com", name: "Michael du Plessis" })).toString("base64url") + ".y";
function start({ url = "https://michaelduplessis32-app.github.io/support-hub/", pre = {}, sess = {}, auth } = {}) {
  const calls = { token: [], ado: [] };
  let tokN = 0;
  const dom = new JSDOM(html(auth), { runScripts: "dangerously", url, beforeParse(w) {
    try { if (!w.crypto || !w.crypto.subtle) Object.defineProperty(w, "crypto", { value: webcrypto, configurable: true }); } catch (e) { /* has one */ }
    if (!w.TextEncoder) w.TextEncoder = TextEncoder;
    Object.entries(pre).forEach(([k, v]) => w.localStorage.setItem(k, JSON.stringify(v)));
    Object.entries(sess).forEach(([k, v]) => w.sessionStorage.setItem(k, JSON.stringify(v)));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.__msaGo = (u) => { calls.go = u; };
    w.fetch = async (u, o = {}) => {
      const j = (d, status = 200) => ({ ok: status < 400, status, headers: { get: () => "application/json" }, json: async () => d });
      if (u.startsWith("https://login.microsoftonline.com/")) { const f = Object.fromEntries(new URLSearchParams(o.body)); calls.token.push(f); if (f.refresh_token === "bad") return j({ error: "invalid_grant", error_description: "AADSTS700084: expired" }, 400); tokN++; return j({ access_token: "AT" + tokN, refresh_token: "RT" + tokN, expires_in: 3600, id_token: idTok }); }
      calls.ado.push({ u, auth: o.headers && o.headers.Authorization });
      if (u.includes("connectionData")) return j({ authenticatedUser: { providerDisplayName: "Michael du Plessis", properties: { Account: { $value: "michael@altron.com" } } } });
      return j({ value: [] });
    };
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x), calls };
}
(async () => {
  // 1. the sign-in screen
  let t = start(); await wait(600); 
  ok("sign-in screen: Sign in with Microsoft first, token sign-in hidden", !!t.d.getElementById("msaSignInBtn") && t.d.getElementById("connectBtn").hidden && t.d.getElementById("sPat").closest("label").hidden);
  t.d.getElementById("msPatToggle").click();
  ok("token sign-in still possible", !t.d.getElementById("connectBtn").hidden);
  t.d.getElementById("msaSignInBtn").click(); await wait(200);
  const go = new URL(t.calls.go || "https://x/");
  const pk = JSON.parse(t.w.sessionStorage.getItem("sh.msPkce") || "{}");
  ok("goes to Altron's Microsoft sign-in with PKCE", go.host === "login.microsoftonline.com" && go.pathname === `/${TEN}/oauth2/v2.0/authorize` && go.searchParams.get("client_id") === CID && go.searchParams.get("code_challenge_method") === "S256" && go.searchParams.get("state") === pk.state && /499b84ac-1321-427f-aa17-267ca6975798\/user_impersonation/.test(go.searchParams.get("scope")) && go.searchParams.get("redirect_uri") === "https://michaelduplessis32-app.github.io/support-hub/", t.calls.go);
  // 2. back from Microsoft
  t = start({ url: `https://michaelduplessis32-app.github.io/support-hub/?code=C0DE&state=${pk.state}`, sess: { "sh.msPkce": pk } }); await wait(1500);
  ok("code swapped for a token, with the verifier", t.calls.token[0] && t.calls.token[0].grant_type === "authorization_code" && t.calls.token[0].code === "C0DE" && t.calls.token[0].code_verifier === pk.verifier, t.calls.token);
  ok("the code is removed from the address", t.w.location.search === "");
  ok("DevOps is called with the Microsoft sign-in, never a token", t.calls.ado.length > 0 && t.calls.ado.every((c) => c.auth === "Bearer AT1"), t.calls.ado.slice(0, 3));
  ok("signed in as the person", t.E("S.me && S.me.email") === "michael@altron.com" && t.E("S.pat") === "@ms" && t.E("S.org") === "altron-healthtech");
  // 3. renewing
  t.E("MSI.exp = Date.now()"); await t.E('ado("_apis/projects?api-version=7.1")');
  ok("renews the sign-in when it runs out", t.calls.token.slice(-1)[0].grant_type === "refresh_token" && t.calls.token.slice(-1)[0].refresh_token === "RT1" && t.calls.ado.slice(-1)[0].auth === "Bearer AT2");
  // 4. next day: reload keeps working from the stored sign-in
  t = start({ pre: { "sh.org": "altron-healthtech", "sh.pat": "@ms", "sh.msRt": "RT9" } }); await wait(1200);
  ok("reopening the Hub: signs in quietly", t.calls.token[0] && t.calls.token[0].refresh_token === "RT9" && t.calls.ado.some((c) => c.auth === "Bearer AT1"));
  // expired for good
  t = start({ pre: { "sh.org": "altron-healthtech", "sh.pat": "@ms", "sh.msRt": "bad" } }); await wait(1200);
  ok("sign-in expired: asks to sign in again", /expired\. Sign in again/.test(t.d.getElementById("banner").textContent + t.d.body.textContent));
  // 5. Microsoft says no
  t = start({ url: "https://michaelduplessis32-app.github.io/support-hub/?error=consent_required&error_description=AADSTS65001%3A+The+user+or+administrator+has+not+consented&state=S1", sess: { "sh.msPkce": { verifier: "v", state: "S1" } } }); await wait(800);
  ok("consent needed: explained in plain words", /approve the AHT Support Hub app once/.test(t.d.getElementById("banner").textContent));
  t = start({ url: "https://michaelduplessis32-app.github.io/support-hub/?code=C&state=forged", sess: { "sh.msPkce": { verifier: "v", state: "real" } } }); await wait(800);
  ok("a code that isn't from our own sign-in is left alone (e.g. the Teams connection)", !t.calls.token.length && /code=C/.test(t.w.location.search));
  // 6. Microsoft only
  t = start({ auth: { allowTokens: false } }); await wait(500);
  ok("Microsoft only: no token sign-in", t.d.getElementById("msPatToggle").hidden && t.d.getElementById("connectBtn").hidden);
  // 7. sign out
  t = start({ pre: { "sh.org": "altron-healthtech", "sh.pat": "@ms", "sh.msRt": "RT9" } }); await wait(1200);
  t.E("msaSignOut()");
  ok("sign out forgets the Microsoft sign-in", !t.w.localStorage.getItem("sh.msRt"));
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

/* =====================================================================
   AHT Support Hub – "Sign in with Microsoft" (the person's Altron work account), no DevOps token needed.
   Standard sign-in for web pages (OAuth 2.0 authorisation code with PKCE). The Hub then calls Azure DevOps with that
   sign-in, so everything is still done, and recorded, under the person's own name. No password ever reaches the Hub.

   Needs an app registration in Altron's Microsoft Entra (see README › Sign in with Microsoft): its Directory (tenant)
   ID and Application (client) ID go in auth-config.json. Neither is a secret. Until they're set, the Hub signs in
   with DevOps tokens, as before.
   ===================================================================== */
const MSA = window.HUB_AUTH || {};
const MSA_ON = !!(MSA.clientId && MSA.tenantId);
const MSA_DEVOPS = "499b84ac-1321-427f-aa17-267ca6975798/user_impersonation";      // Azure DevOps, on the person's behalf
const MSA_SCOPE = `${MSA_DEVOPS} offline_access openid profile email`;
const MSA_FLAG = "@ms";                                                              // S.pat when signed in with Microsoft
const msaBase = () => `https://login.microsoftonline.com/${encodeURIComponent(MSA.tenantId)}/oauth2/v2.0`;
const msaRedirect = () => location.origin + location.pathname;
const msaOn = () => S.pat === MSA_FLAG;
const MSI = { at: "", exp: 0, refreshing: null, pending: null };
const msaB64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const msaRand = (n = 48) => { const a = new Uint8Array(n); (window.crypto || crypto).getRandomValues(a); return msaB64url(a); };

/** Go to Microsoft to sign in; comes back to this page with a code. */
async function msaSignIn(opts = {}) {
  if (!MSA_ON) return;
  const verifier = msaRand(48), state = msaRand(16);
  const challenge = msaB64url(await (window.crypto || crypto).subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem("sh.msPkce", JSON.stringify({ verifier, state, at: Date.now() }));
  const q = new URLSearchParams({ client_id: MSA.clientId, response_type: "code", redirect_uri: msaRedirect(), response_mode: "query", scope: MSA_SCOPE, code_challenge: challenge, code_challenge_method: "S256", state });
  const hint = store.get("sh.msUser", "");
  if (hint) q.set("login_hint", hint);
  if (opts.prompt) q.set("prompt", opts.prompt);
  const url = `${msaBase()}/authorize?${q}`;
  if (typeof window.__msaGo === "function") window.__msaGo(url); else location.assign(url);
}
async function msaTokenCall(params) {
  const r = await fetch(`${msaBase()}/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: MSA.clientId, scope: MSA_SCOPE, ...params }).toString() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw Object.assign(new Error(msaWhy(j.error_description || j.error || `sign-in failed (${r.status})`)), { code: j.error });
  MSI.at = j.access_token; MSI.exp = Date.now() + (Number(j.expires_in) || 3600) * 1000;
  if (j.refresh_token) store.set("sh.msRt", j.refresh_token);
  sessionStorage.setItem("sh.msAt", JSON.stringify({ at: MSI.at, exp: MSI.exp }));
  if (j.id_token) { try { const c = JSON.parse(decodeURIComponent(escape(atob(j.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))))); if (c.preferred_username) store.set("sh.msUser", c.preferred_username); } catch (e) { /* not needed */ } }
  return MSI.at;
}
/** Explain Microsoft's sign-in errors in plain words. */
function msaWhy(t) {
  const s = String(t || "");
  if (/AADSTS65001|AADSTS90094|consent|admin approval/i.test(s)) return "Altron's Microsoft settings need an administrator to approve the AHT Support Hub app once (Grant admin consent). Ask IT, or the person who registered the app.";
  if (/AADSTS50105|not assigned|AADSTS50177/i.test(s)) return "Your Microsoft account hasn't been given access to the AHT Support Hub app. Ask IT to add you to it.";
  if (/AADSTS700016|AADSTS90002|not found in the directory|tenant/i.test(s)) return "The Hub's Microsoft sign-in isn't set up correctly (the app or directory ID is wrong). Tell the administrator.";
  if (/AADSTS50011|redirect/i.test(s)) return "The Hub's web address isn't on the app's list of redirect addresses (Single-page application). Tell the administrator.";
  if (/AADSTS700084|AADSTS70008|expired|invalid_grant/i.test(s)) return "Your Microsoft sign-in has expired. Sign in again.";
  return `Microsoft sign-in didn't work: ${s.replace(/\s*Trace ID[\s\S]*$/i, "").slice(0, 300)}`;
}
/** A DevOps access token, renewed when it's about to run out. */
async function msaAccessToken() {
  if (MSI.pending) { try { await MSI.pending; } catch (e) { /* handled below */ } MSI.pending = null; }
  if (MSI.at && Date.now() < MSI.exp - 120000) return MSI.at;
  if (MSI.refreshing) return MSI.refreshing;
  const rt = store.get("sh.msRt", "");
  if (!rt) throw new Error("Your Microsoft sign-in has expired. Sign in again.");
  MSI.refreshing = msaTokenCall({ grant_type: "refresh_token", refresh_token: rt })
    .catch((e) => { store.del("sh.msRt"); throw new Error("Your Microsoft sign-in has expired. Sign in again."); })
    .finally(() => { MSI.refreshing = null; });
  return MSI.refreshing;
}
/** The Authorization header for DevOps, whichever way the person signed in. */
async function adoAuthHeader() { return msaOn() ? "Bearer " + (await msaAccessToken()) : "Basic " + btoa(":" + S.pat); }
function msaSignOut() { store.del("sh.msRt"); sessionStorage.removeItem("sh.msAt"); MSI.at = ""; MSI.exp = 0; }

/* ---------- back from Microsoft: swap the code for tokens ---------- */
(function msaStart() {
  if (!MSA_ON) return;
  if (!MSA.org) return;
  try { const c = JSON.parse(sessionStorage.getItem("sh.msAt") || "null"); if (c && c.exp > Date.now()) { MSI.at = c.at; MSI.exp = c.exp; } } catch (e) { /* none */ }
  const q = new URLSearchParams(location.search);
  const clean = () => history.replaceState(null, "", location.pathname + location.hash);
  // only our own sign-in: the Teams connection comes back to this page too, in its own window, and reads its code itself
  const p = JSON.parse(sessionStorage.getItem("sh.msPkce") || "null");
  if (window.opener || !p || !q.get("state") || p.state !== q.get("state")) return;
  sessionStorage.removeItem("sh.msPkce");
  if (q.get("error")) { clean(); setTimeout(() => banner("err", esc(msaWhy(q.get("error_description") || q.get("error")))), 300); return; }
  if (q.get("code")) {
    clean();
    S.org = MSA.org; S.pat = MSA_FLAG; S.demo = false;
    store.set("sh.org", S.org); store.set("sh.pat", MSA_FLAG);
    MSI.pending = msaTokenCall({ grant_type: "authorization_code", code: q.get("code"), redirect_uri: msaRedirect(), code_verifier: p.verifier })
      .catch((e) => { S.pat = ""; store.del("sh.pat"); setTimeout(() => { banner("err", esc(e.message)); if (typeof openSettings === "function") openSettings(); }, 300); throw e; });
    return;
  }
  if (S.pat === MSA_FLAG && !store.get("sh.msRt", "") && !MSI.at) { S.pat = ""; store.del("sh.pat"); }   // signed out elsewhere: ask again
})();

/* ---------- the sign-in screen ---------- */
(function msaScreen() {
  if (!MSA_ON) return;
  const form = $("settings") && $("settings").querySelector("form.dlg"); if (!form) return;
  form.insertAdjacentHTML("afterbegin", `<div id="msBox" class="msbox">
    <button class="btn msbtn" type="button" id="msaSignInBtn"><svg width="18" height="18" viewBox="0 0 21 21" aria-hidden="true"><rect x="1" y="1" width="9" height="9" fill="#f25022"/><rect x="11" y="1" width="9" height="9" fill="#7fba00"/><rect x="1" y="11" width="9" height="9" fill="#00a4ef"/><rect x="11" y="11" width="9" height="9" fill="#ffb900"/></svg> Sign in with Microsoft</button>
    <div class="help" style="margin:0">Use your Altron work account, the same one as Outlook and Teams. No DevOps token needed.</div>
    <button type="button" class="linkbtn" id="msPatToggle" style="align-self:flex-start;color:var(--accent);font-size:13px">Use a DevOps token instead</button>
  </div>`);
  const patBits = [...form.querySelectorAll("#sOrg, #sPat, #sRemember")].map((el) => el.closest("label")).concat([...form.querySelectorAll(".help")].filter((h) => /How to get a token/.test(h.textContent)));
  const connect = $("connectBtn");
  const showPat = (on) => { patBits.forEach((el) => { if (el) el.hidden = !on; }); connect.hidden = !on; $("msPatToggle").textContent = on ? "Hide the token sign-in" : "Use a DevOps token instead"; };
  showPat(MSA.allowTokens === false ? false : !!(S.pat && S.pat !== MSA_FLAG));
  if (MSA.allowTokens === false) $("msPatToggle").hidden = true;
  $("msPatToggle").addEventListener("click", () => showPat(connect.hidden));
  $("msaSignInBtn").addEventListener("click", () => { const b = $("msaSignInBtn"); b.disabled = true; b.lastChild.textContent = " Going to Microsoft…"; msaSignIn().catch((e) => { b.disabled = false; banner("err", esc(e.message)); }); });
})();

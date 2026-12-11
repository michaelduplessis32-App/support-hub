/* =====================================================================
   AHT Support Hub – automatic Teams reminders.
   The administrator connects their own Microsoft 365 account once (Microsoft Entra app, sign-in
   with PKCE, no secret). On the days and time set in Automation, the Hub works out what each
   staff member needs to attend to, checks it against DevOps, and sends each person ONE Teams
   chat message from the administrator's account through Microsoft Graph – nobody presses Send.
   Every message is kept in Team › Teams reminders: delivered or not, replies, and whether the
   person acted on each item.
   Tokens stay in this browser only. Microsoft limits browser sign-ins to 24 hours, so the
   administrator signs in again about once a day (one click).
   ===================================================================== */
const MS_SCOPES = "openid profile offline_access User.Read Chat.Create ChatMessage.Send Chat.Read";
const MS = { tok: store.get("sh.msTok", null), chats: store.get("sh.msChats", {}), due: null, running: false, waiting: null, replyAt: 0, replyErr: "", startedAt: Date.now(), askedAt: 0 };
const NS_WAIT_MIN = 5;                               // after opening the Hub, wait up to 5 min for NetSuite cases before sending
S.teamsLog = store.get("sh.teamsLog", []);          // one entry per Teams message
S.tmRuns = store.get("sh.tmRuns", []);              // one entry per run (scheduled or Send now)
const TM_KEEP = 400;
const tmRuleOf = (rules) => (rules || []).find((r) => r.id === "teamsRemind") || null;
const tmRule = () => tmRuleOf(HUB.cfg && HUB.cfg.rules);
function tmSettings(r = tmRule()) {
  const p = (r && r.params) || {};
  return { ...ENGINE.TEAMS_DEFAULTS, ...p, match: { both: true, noDevops: true, ...(p.match || {}) }, on: { ...ENGINE.TEAMS_DEFAULTS.on, ...(p.on || {}) }, skip: { ...(p.skip || {}) }, exclude: (p.exclude || []).map(lc), excludeWords: tmWords(p.excludeWords), days: (p.days || ENGINE.TEAMS_DEFAULTS.days).map(Number) };
}
const msRedirect = () => location.origin + location.pathname;
const myTeamsLog = () => S.teamsLog.filter((e) => !!e.demo === !!S.demo);
function saveTeamsLog() { S.teamsLog = S.teamsLog.slice(-TM_KEEP); store.set("sh.teamsLog", S.teamsLog); }

/* ---------- Microsoft sign-in (authorization code + PKCE, in a small window) ---------- */
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const randStr = (n = 32) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); };
const needSignIn = (why) => Object.assign(new Error(why || "Your Microsoft sign-in has expired. Sign in again to send Teams reminders."), { needSignIn: true });
const msAccount = () => (S.demo ? { id: "demo", name: (S.me && S.me.name) || "You", email: "you@example.com" } : (MS.tok && MS.tok.account) || null);
const msSignedIn = () => S.demo || !!(MS.tok && MS.tok.account && MS.tok.refreshExp > Date.now());
function msSaveTok() { store.set("sh.msTok", MS.tok); }
function msSignOut() { MS.tok = null; MS.chats = {}; store.del("sh.msTok"); store.del("sh.msChats"); }
function msFriendly(code, desc) {
  const d = String(desc || ""), c = String(code || "");
  if (/AADSTS65001|consent_required/i.test(d + c)) return "Your organisation needs an administrator to approve the AHT Support Hub app first. Ask IT to open the app in Microsoft Entra › API permissions and click Grant admin consent.";
  if (/AADSTS50011/i.test(d)) return `The sign-in address doesn't match the app registration. In Microsoft Entra › the app › Authentication, add this exact address under Single-page application: ${msRedirect()}`;
  if (/AADSTS9002326|AADSTS9002327/i.test(d)) return `The address ${msRedirect()} is registered under the wrong platform. In Microsoft Entra › the app › Authentication, remove it under Web and add it under Single-page application.`;
  if (/AADSTS700016/i.test(d)) return "Microsoft can't find an app with that Application (client) ID in that directory. Check both IDs.";
  if (/AADSTS90002|AADSTS900023/i.test(d)) return "Microsoft doesn't recognise that Directory (tenant) ID. Copy it again from the app's Overview page.";
  if (/AADSTS50105|AADSTS50020/i.test(d)) return "Your account isn't allowed to use this app. Ask IT to assign you to it in Microsoft Entra › Enterprise applications.";
  if (/access_denied/i.test(c)) return "Sign-in was cancelled.";
  if (/invalid_grant/i.test(c)) return "Your Microsoft sign-in has expired. Sign in again.";
  return (d.split(/\r?\n/)[0] || c || "Microsoft sign-in failed.").replace(/^AADSTS\d+:\s*/, "");
}
/* The sign-in window comes back to this page; a tiny script at the top of the page (msauth.html)
   hands the result back here through BroadcastChannel / localStorage / postMessage, then closes. */
function msWaitRelay(state) {
  return new Promise((resolve, reject) => {
    let done = false, bc = null, iv = null, to = null;
    const finish = (fn, v) => {
      if (done) return; done = true;
      clearInterval(iv); clearTimeout(to); try { bc && bc.close(); } catch (e) { /* ignore */ }
      window.removeEventListener("message", onMsg); window.removeEventListener("storage", onStore);
      MS.waiting = null; fn(v);
    };
    const take = (m) => { if (m && m.source === "aht-ms-auth" && m.state === state) { store.del("sh.msAuthRelay"); finish(resolve, m); } };
    const onMsg = (e) => { if (e.origin === location.origin) take(e.data); };
    const onStore = (e) => { if (e.key === "sh.msAuthRelay" && e.newValue) { try { take(JSON.parse(e.newValue)); } catch (x) { /* ignore */ } } };
    try { bc = new BroadcastChannel("aht-ms-auth"); bc.onmessage = (e) => take(e.data); } catch (e) { bc = null; }
    window.addEventListener("message", onMsg); window.addEventListener("storage", onStore);
    iv = setInterval(() => take(store.get("sh.msAuthRelay", null)), 700);
    to = setTimeout(() => finish(reject, new Error("Microsoft sign-in took too long. Try again.")), 5 * 60000);
    MS.waiting = { cancel: () => finish(reject, new Error("Sign-in was cancelled.")) };
  });
}
async function msTokenCall(tenant, form) {
  let res, d;
  try {
    res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form).toString() });
    d = await res.json();
  } catch (e) { throw new Error("The browser couldn't reach Microsoft. Check your internet connection."); }
  if (!res.ok || d.error) throw Object.assign(new Error(msFriendly(d.error, d.error_description)), { code: d.error });
  return d;
}
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Must be called straight from a click (browsers only allow a new window on a click). */
async function msSignIn(conf) {
  if (S.demo) return msAccount();
  const clientId = String(conf.clientId || "").trim(), tenant = String(conf.tenantId || "").trim();
  if (location.origin === "null" || !/^https?:/.test(location.protocol)) throw new Error("Teams can only be connected when the Hub is opened from its web link (GitHub Pages), not as a file.");
  if (!GUID.test(clientId)) throw new Error("Paste the Application (client) ID from Microsoft Entra first. It looks like 1a2b3c4d-….");
  if (!GUID.test(tenant) && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(tenant)) throw new Error("Paste the Directory (tenant) ID from Microsoft Entra first.");
  if (MS.waiting) MS.waiting.cancel();
  const w = window.open("about:blank", "ahtMsSignIn", "width=520,height=700");
  if (!w) throw new Error("The browser blocked the Microsoft sign-in window. Allow pop-ups for the Hub and try again.");
  const verifier = randStr(48), state = "ahtms." + randStr(16);
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const q = new URLSearchParams({ client_id: clientId, response_type: "code", redirect_uri: msRedirect(), response_mode: "query", scope: MS_SCOPES, state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account" });
  if (S.me && S.me.email) q.set("login_hint", S.me.email);
  store.del("sh.msAuthRelay");
  w.location.href = `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/authorize?${q}`;
  const m = await msWaitRelay(state);
  if (m.error) throw new Error(msFriendly(m.error, m.desc));
  const d = await msTokenCall(tenant, { client_id: clientId, grant_type: "authorization_code", code: m.code, redirect_uri: msRedirect(), code_verifier: verifier, scope: MS_SCOPES });
  const now = Date.now();
  MS.tok = { clientId, tenant, access: d.access_token, accessExp: now + (Number(d.expires_in) || 3600) * 1000, refresh: d.refresh_token || "", refreshExp: now + 24 * 3600000 - 10 * 60000, signedInAt: new Date(now).toISOString(), account: null };
  const me = await graph("/me?$select=id,displayName,userPrincipalName,mail");
  MS.tok.account = { id: me.id, name: me.displayName || "", email: lc(me.mail || me.userPrincipalName || "") };
  if (MS.tok.account.id !== (store.get("sh.msChatsOwner", ""))) { MS.chats = {}; store.set("sh.msChats", {}); store.set("sh.msChatsOwner", MS.tok.account.id); }
  msSaveTok();
  return MS.tok.account;
}
async function msAccessToken(force) {
  if (S.demo) return "demo";
  const t = MS.tok;
  if (!t || (!t.account && !t.access)) throw needSignIn("Teams isn't connected yet. Connect it under Automation › Remind staff in Teams.");
  if (!force && t.access && t.accessExp - 120000 > Date.now()) return t.access;
  if (!t.refresh || t.refreshExp <= Date.now()) throw needSignIn();
  try {
    const d = await msTokenCall(t.tenant, { client_id: t.clientId, grant_type: "refresh_token", refresh_token: t.refresh, scope: MS_SCOPES });
    t.access = d.access_token; t.accessExp = Date.now() + (Number(d.expires_in) || 3600) * 1000; if (d.refresh_token) t.refresh = d.refresh_token;
    msSaveTok(); return t.access;
  } catch (e) {
    if (/invalid_grant|interaction_required/i.test(e.code || "")) { t.refreshExp = 0; msSaveTok(); throw needSignIn(); }
    throw e;
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function graph(path, opts = {}, retry = 0) {
  const token = await msAccessToken(retry === 1 && opts._forced);
  let res;
  try {
    res = await fetch(path.startsWith("https://") ? path : "https://graph.microsoft.com/v1.0" + path, {
      method: opts.method || "GET",
      headers: { Authorization: "Bearer " + token, Accept: "application/json", ...(opts.body ? { "Content-Type": "application/json" } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) { throw new Error("The browser couldn't reach Microsoft Teams. Check your internet connection."); }
  if (res.status === 401 && retry === 0) { opts._forced = true; return graph(path, opts, 1); }
  if ((res.status === 429 || res.status === 503 || res.status === 504) && retry < 2) {
    const ra = res.headers.get("Retry-After"), wait = Math.min(15, ra !== null && ra !== "" && isFinite(Number(ra)) ? Number(ra) : 3);
    await sleep(wait * 1000); return graph(path, opts, retry + 1);
  }
  let d = null; try { d = await res.json(); } catch (e) { d = null; }
  if (!res.ok) {
    const msg = (d && d.error && d.error.message) || `Microsoft Teams returned an error (${res.status}).`;
    throw Object.assign(new Error(msg), { status: res.status, code: d && d.error && d.error.code });
  }
  return d || {};
}

/* ---------- sending one Teams message ---------- */
const memberOf = (who) => ({ "@odata.type": "#microsoft.graph.aadUserConversationMember", roles: ["owner"], "user@odata.bind": `https://graph.microsoft.com/v1.0/users('${String(who).replace(/'/g, "''")}')` });
async function teamsChatWith(email) {
  const k = lc(email), me = msAccount();
  if (MS.chats[k]) return MS.chats[k];
  let c;
  try { c = await graph("/chats", { method: "POST", body: { chatType: "oneOnOne", members: [memberOf(me.id), memberOf(k)] } }); }
  catch (e) {
    if (e.status === 404 || e.status === 400 && /not found|does not exist|ResourceNotFound|Invalid user/i.test(e.message + " " + (e.code || ""))) throw new Error(`Microsoft 365 has no Teams user with the email ${k}. Check their email under Settings › People & access.`);
    if (e.status === 403) throw new Error("Microsoft didn't allow the Hub to start a chat (Chat.Create). Ask IT to grant admin consent for the app.");
    throw e;
  }
  MS.chats[k] = { id: c.id, url: c.webUrl || "" }; store.set("sh.msChats", MS.chats);
  return MS.chats[k];
}
async function teamsSendTo(email, html) {
  if (S.demo) { await sleep(60); return { chatId: "demo-" + lc(email), chatUrl: "", messageId: "m" + Date.now(), at: new Date().toISOString() }; }
  const me = msAccount();
  if (me && lc(email) === lc(me.email)) throw new Error("That's your own account, so there's no one to send it to.");
  let chat = await teamsChatWith(email), m;
  try { m = await graph(`/chats/${encodeURIComponent(chat.id)}/messages`, { method: "POST", body: { body: { contentType: "html", content: html } } }); }
  catch (e) {
    if (e.status === 404) { delete MS.chats[lc(email)]; chat = await teamsChatWith(email); m = await graph(`/chats/${encodeURIComponent(chat.id)}/messages`, { method: "POST", body: { body: { contentType: "html", content: html } } }); }
    else if (e.status === 403) throw new Error("Microsoft didn't allow the Hub to send the message (ChatMessage.Send). Ask IT to grant admin consent for the app.");
    else throw e;
  }
  return { chatId: chat.id, chatUrl: chat.url, messageId: m.id || "", at: m.createdDateTime || new Date().toISOString() };
}

/** Send to a Teams group chat the connected account is in. */
async function teamsSendToChat(chatId, html) {
  if (S.demo) { await sleep(60); return { chatId, chatUrl: "", messageId: "m" + Date.now(), at: new Date().toISOString() }; }
  let m;
  try { m = await graph(`/chats/${encodeURIComponent(chatId)}/messages`, { method: "POST", body: { body: { contentType: "html", content: html } } }); }
  catch (e) {
    if (e.status === 404) throw new Error("That Teams group chat wasn't found. The connected account may have left it: choose the chat again in the automation.");
    if (e.status === 403) throw new Error("Microsoft didn't allow the Hub to post in that chat (ChatMessage.Send).");
    throw e;
  }
  return { chatId, chatUrl: "", messageId: m.id || "", at: m.createdDateTime || new Date().toISOString() };
}
/** The connected Teams account's chats: group chats to send to, and everyone in them (to suggest people). */
async function teamsDirectory(force) {
  if (MS.dir && !force && Date.now() - MS.dir.at < 10 * 60000) return MS.dir;
  if (S.demo) {
    MS.dir = { at: Date.now(), groups: [{ id: "demo-g1", name: "Support team" }, { id: "demo-g2", name: "Support managers" }, { id: "demo-g3", name: "DevOps – AHT development" }],
      people: (S.demoStaff || []).map((x) => ({ email: lc(x.email), name: x.name })) };
    return MS.dir;
  }
  if (!msSignedIn()) throw new Error("Connect Teams first (Automation › Teams reminders).");
  const me = msAccount(), groups = [], ppl = new Map();
  let url = "/me/chats?$expand=members&$top=50", pages = 0;
  while (url && pages++ < 4) {
    const r = await graph(url);
    (r.value || []).forEach((c) => {
      const mem = (c.members || []).filter((m) => m.email && (!me || lc(m.email) !== lc(me.email)));
      mem.forEach((m) => { if (!ppl.has(lc(m.email))) ppl.set(lc(m.email), { email: lc(m.email), name: m.displayName || m.email }); });
      if (c.chatType === "group" || c.chatType === "meeting") groups.push({ id: c.id, name: c.topic || mem.map((m) => (m.displayName || m.email).split(" ")[0]).slice(0, 4).join(", ") + (mem.length > 4 ? ` +${mem.length - 4}` : ""), url: c.webUrl || "" });
    });
    url = r["@odata.nextLink"] ? r["@odata.nextLink"].replace(/^https:\/\/graph\.microsoft\.com\/v1\.0/, "") : "";
  }
  MS.dir = { at: Date.now(), groups: groups.sort((a, b) => a.name.localeCompare(b.name)), people: [...ppl.values()].sort((a, b) => a.name.localeCompare(b.name)) };
  return MS.dir;
}

/* ---------- words in a case subject that mean "no reminders about this case" ---------- */
const tmWords = (list) => [...new Set((Array.isArray(list) ? list : String(list || "").split(/[,;\n]/)).map((w) => String(w).replace(/\s+/g, " ").trim().slice(0, 60)).filter(Boolean).map((w) => w))];
const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The excluded word (or phrase) in this case subject, or "". Whole words, any capitals: "test" matches "TEST case", not "attestation". */
function reminderSkipWord(subject, words) {
  const list = words || (typeof tmRule === "function" && tmRule() ? tmSettings(tmRule()).excludeWords : []);
  const s = String(subject || "");
  if (!s || !list || !list.length) return "";
  return list.find((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${reEsc(w)}(?=$|[^\\p{L}\\p{N}])`, "iu").test(s)) || "";
}
/** No reminders about a case whose subject has an excluded word, nor about its DevOps items. */
function reminderSkipped(item) {
  const ck = item.kind === "case" ? item.nr : item.caseNr;
  if (!ck) return "";
  const ci = caseInfo(ck);
  return ci ? reminderSkipWord(ci.subject) : "";
}

/* ---------- what each person should be reminded about ---------- */
const tmDoMine = (i, p) => !!i && (lc(i.assignedEmail) === lc(p.email) || (!i.assignedEmail && ENGINE.samePerson(i.assignedName, p)));
function tmItemsFor(p, set) {
  const out = [], m = (set || tmSettings()).match || { both: true, noDevops: true };
  const myCases = new Set(casesOf(p).filter(Boolean).map((c) => String(c.key)));
  devopsAll().filter((i) => !isDoClosed(i) && tmDoMine(i, p)).forEach((i) => {
    const ck = i.crm ? caseKey(i.crm) : "", ci = ck ? caseInfo(ck) : null;
    if (m.both && ck && ci && !myCases.has(String(ck))) return;          // its CRM case belongs to someone else
    if (m.both && !ck && !m.noDevops) return;
    out.push({ key: "do:" + i.id, kind: "do", id: i.id, nr: String(i.id), title: i.title, client: i.client || (ci && ci.client) || "", url: i.url, project: i.project, product: i.product || "",
      overdueDays: isOver(i) ? -dayDiff(i.due) : 0, dueInDays: i.due ? dayDiff(i.due) : null, idleDays: i.changed ? ageDays(i.changed) : 0,
      closeDo: !!(ci && ci.closed), caseNr: ck, caseUrl: ci ? caseUrl(ci) : "", crmStatus: ci ? ci.status : "" });
  });
  casesOf(p).filter((c) => c && !c.closed).forEach((c) => {
    const ds = devopsOfCase(c.key).map(doById).filter(Boolean);
    if (m.both && ds.length && !ds.every((d) => tmDoMine(d, p))) return;    // a DevOps item of this case is someone else's
    if (!ds.length && !m.noDevops) return;
    out.push({ key: "case:" + c.key, kind: "case", nr: c.key, title: c.subject || "(no subject)", client: c.client || "", url: caseUrl(c), product: c.product || "",
      overdueDays: 0, dueInDays: null, idleDays: c.modified ? ageDays(c.modified) : 0,
      closeCase: ds.length > 0 && ds.every(isDoClosed), devopsNrs: ds.map((d) => String(d.id)), devopsIds: ds.map((d) => d.id), caseNr: c.key, project: ds[0] ? ds[0].project : "" });
  });
  return out.filter((x) => !reminderSkipped(x));
}
const tmHist = (email) => myTeamsLog().filter((e) => e.status === "sent" && lc(e.to) === lc(email)).flatMap((e) => (e.items || []).map((x) => ({ key: x.key, at: e.at })));
const nsAgeMin = () => (S.crmData && S.crmData.importedAt ? (Date.now() - new Date(S.crmData.importedAt)) / 60000 : Infinity);
/** Re-read every DevOps item from DevOps just before sending, so nobody is reminded about something already closed, reassigned or updated. */
async function tmVerify(plan) {
  if (S.demo) return;
  const ids = [...new Set(plan.flatMap((g) => (g.items || []).filter((x) => x.kind === "do").map((x) => x.id)))];
  const live = new Map();
  for (let i = 0; i < ids.length; i += 200) {
    const r = await ado(`_apis/wit/workitemsbatch?api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: ids.slice(i, i + 200), fields: ["System.State", "System.AssignedTo", "System.ChangedDate", "Microsoft.VSTS.Scheduling.DueDate", "Microsoft.VSTS.Scheduling.TargetDate"] }) });
    (r.value || []).forEach((w) => live.set(w.id, w.fields || {}));
  }
  plan.forEach((g) => {
    if (!g.items) return;
    g.dropped = g.dropped || [];
    g.items = g.items.filter((x) => {
      if (x.kind !== "do") return true;
      const f = live.get(x.id);
      if (!f) { g.dropped.push({ ...x, why: "No longer exists in DevOps" }); return false; }
      if (CLOSED.includes(f["System.State"])) { g.dropped.push({ ...x, why: `Now ${f["System.State"]}` }); return false; }
      const a = f["System.AssignedTo"];
      if (!a || (lc(a.uniqueName) !== lc(g.person.email) && !ENGINE.samePerson(a.displayName, g.person))) { g.dropped.push({ ...x, why: `Now assigned to ${a ? a.displayName : "nobody"}` }); return false; }
      if (f["System.ChangedDate"]) x.idleDays = ageDays(f["System.ChangedDate"]);
      const due = f["Microsoft.VSTS.Scheduling.DueDate"] || f["Microsoft.VSTS.Scheduling.TargetDate"];
      x.dueInDays = due ? dayDiff(due) : null; x.overdueDays = due && dayDiff(due) < 0 ? -dayDiff(due) : 0;
      return true;
    });
  });
}
/** Work out who gets what. With send=true, verify against DevOps and send. */
async function teamsRun({ trigger = "now", settings, send = true } = {}) {
  const s = settings || tmSettings();
  hubPrepare();
  const acct = msAccount(), senderEmail = lc((acct && acct.email) || (S.me && S.me.email) || ""), senderHub = lc((S.me && S.me.email) || "");
  const nsOk = S.demo || nsAgeMin() <= 60;
  const notes = [];
  if (!nsOk) notes.push(S.crmData ? `NetSuite cases are ${Math.round(nsAgeMin())} minutes old, so reminders about cases were left out (they need data from the last hour).` : "No NetSuite cases are loaded, so reminders about cases were left out.");
  const plan = people().filter((p) => p.active !== false && p.email && !isDev(p) && lc(p.email) !== senderEmail && lc(p.email) !== senderHub)
    .sort((a, b) => String(a.name).localeCompare(b.name)).map((p) => {
      if (s.exclude.includes(lc(p.email))) return { person: p, skip: "Not on the reminder list" };
      if (ENGINE.onLeave(p)) return { person: p, skip: "On leave" };
      let items = tmItemsFor(p, s);
      if (!nsOk) items = items.filter((x) => x.kind === "do").map((x) => ({ ...x, closeDo: false }));
      return { person: p, items };
    });
  if (send) await tmVerify(plan);
  else { try { await tmVerify(plan); } catch (e) { notes.push("Couldn't check the items against DevOps just now (" + e.message + "). They're checked again before sending."); } }
  const senderName = (acct && acct.name) || (S.me && S.me.name) || "";
  plan.forEach((g) => {
    if (g.skip) return;
    const r = ENGINE.pickReminders(g.items, s, tmHist(g.person.email));
    g.send = r.send; g.held = r.held;
    g.html = g.send.length ? ENGINE.teamsMessage(g.person, g.send, { ...s, senderName }) : "";
  });
  if (!send) return { plan, notes };
  const run = { id: "r" + Date.now().toString(36), demo: !!S.demo, at: new Date().toISOString(), trigger, sent: 0, failed: 0, items: 0, held: 0, notes, people: [] };
  for (const g of plan) {
    const name = g.person.name || g.person.email;
    if (g.skip) { run.people.push({ email: g.person.email, name, result: g.skip }); continue; }
    run.held += g.held.length;
    if (!g.send.length) { run.people.push({ email: g.person.email, name, result: g.held.length ? `Nothing new (${plural(g.held.length, "item")} held back)` : "Nothing to remind about", held: g.held.map((x) => ({ nr: x.nr, kind: x.kind, why: x.why })) }); continue; }
    const entry = { id: "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), demo: !!S.demo, at: new Date().toISOString(), runId: run.id, trigger,
      to: lc(g.person.email), name, from: senderName, html: g.html,
      items: g.send.map((x) => ({ key: x.key, kind: x.kind, nr: x.nr, title: x.title, reason: x.reason, reasonKind: x.reasonKind, url: x.url, crm: x.caseNr || "", id: x.id || null, devopsIds: x.devopsIds || [], project: x.project || "", product: x.product || "", crmStatus: x.crmStatus || "" })),
      held: g.held.length, status: "sending" };
    try {
      const res = await teamsSendTo(g.person.email, g.html);
      Object.assign(entry, { status: "sent", chatId: res.chatId, chatUrl: res.chatUrl, messageId: res.messageId, at: res.at || entry.at });
      run.sent++; run.items += entry.items.length;
      tmLogItems(entry, g.person);
      run.people.push({ email: g.person.email, name, result: `Sent ${plural(entry.items.length, "item")}`, held: g.held.map((x) => ({ nr: x.nr, kind: x.kind, why: x.why })) });
    } catch (e) {
      Object.assign(entry, { status: "failed", error: e.message });
      run.failed++;
      run.people.push({ email: g.person.email, name, result: "Not sent: " + e.message });
      if (e.needSignIn) { S.teamsLog.push(entry); saveTeamsLog(); run.stopped = e.message; break; }
    }
    S.teamsLog.push(entry); saveTeamsLog();
    if (!S.demo) await sleep(400);                     // be gentle with Microsoft's limits
  }
  S.tmRuns = [...S.tmRuns, run].slice(-60); store.set("sh.tmRuns", S.tmRuns);
  hubLog("teams", `Teams reminders (${trigger === "schedule" ? "scheduled" : "sent now"}): ${plural(run.sent, "message")} sent${run.failed ? `, ${run.failed} not sent` : ""}${run.held ? `, ${plural(run.held, "item")} held back` : ""}.`);
  if (run.stopped) throw Object.assign(needSignIn(run.stopped), { run });
  return run;
}
/* each delivered item also goes on the reminder list, so the Hub tracks whether the person acted on it */
function tmLogItems(entry, person) {
  const KIND = { closeDo: "A", closeCase: "B", staleCase: "C" };
  entry.items.forEach((x) => {
    const devopsId = x.kind === "do" ? x.id : (x.devopsIds && x.devopsIds[0]) || null;
    const doUrl = x.kind === "do" ? x.url : (devopsId && doById(devopsId) ? doById(devopsId).url : "");
    S.remlog.push({ id: "m" + Date.now() + Math.random().toString(36).slice(2, 6), demo: !!S.demo, itemId: devopsId, title: x.title, crm: x.crm || "", url: doUrl || "", caseUrl: x.kind === "case" ? x.url : "", project: x.project || "", product: x.product || "",
      email: lc(person.email), name: person.name || person.email, at: entry.at, channel: entry.trigger === "manual" ? "Teams (sent by Hub)" : "Teams (automatic)",
      status: "waiting", actedAt: null, kind: KIND[x.reasonKind] || "", tmId: entry.id, key: x.key, reason: x.reason });
    if (x.kind === "do") S.reminded[x.id] = entry.at; else S.reminded["crm:" + x.crm] = entry.at;
  });
  saveLog(); store.set("sh.reminded", S.reminded);
  const notes = entry.items.filter((x) => x.kind === "do").map((x) => ({ id: x.id, project: x.project, crm: x.crm, crmStatus: x.crmStatus, kind: x.reasonKind === "closeDo" ? "A" : "" }));
  if (notes.length) postReminderNotes(person, notes);
}

/* ---------- replies in Teams ---------- */
const stripHtml = (h) => String(h || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
async function teamsCheckReplies(force) {
  if (S.demo || !msSignedIn() || (!force && Date.now() - MS.replyAt < 10 * 60000)) return;
  MS.replyAt = Date.now();
  const me = msAccount(), since = Date.now() - 14 * 86400000;
  const open = myTeamsLog().filter((e) => e.status === "sent" && e.chatId && new Date(e.at) > since);
  const byChat = new Map();
  open.forEach((e) => { if (!byChat.has(e.chatId)) byChat.set(e.chatId, []); byChat.get(e.chatId).push(e); });
  let changed = false;
  for (const [chatId, entries] of byChat) {
    if (entries.every((e) => e.repliedAt)) continue;
    let msgs;
    try { msgs = (await graph(`/chats/${encodeURIComponent(chatId)}/messages?$top=50`)).value || []; MS.replyErr = ""; }
    catch (e) { MS.replyErr = e.status === 403 ? "Reply tracking needs the Chat.Read permission on the app (ask IT to grant admin consent)." : e.message; if (e.needSignIn) break; continue; }
    const theirs = msgs.filter((m) => m.messageType === "message" && m.from && m.from.user && m.from.user.id !== me.id && m.createdDateTime).sort((a, b) => new Date(a.createdDateTime) - new Date(b.createdDateTime));
    const sorted = entries.slice().sort((a, b) => new Date(a.at) - new Date(b.at));
    sorted.forEach((e, i) => {
      if (e.repliedAt) return;
      const until = sorted[i + 1] ? new Date(sorted[i + 1].at) : Infinity;
      const r = theirs.find((m) => new Date(m.createdDateTime) > new Date(e.at) && new Date(m.createdDateTime) <= until);
      if (r) {
        e.repliedAt = r.createdDateTime; e.replyText = stripHtml(r.body && r.body.content).slice(0, 240); changed = true;
        S.remlog.filter((x) => x.tmId === e.id).forEach((x) => { x.repliedAt = e.repliedAt; });
      }
    });
  }
  if (changed) { saveTeamsLog(); saveLog(); }
  if (S.view === "follow") renderFollow();
}

/* ---------- the schedule ---------- */
async function teamsTick() {
  const r = tmRule();
  if (!r || r.mode !== "auto" || S.demo || !connected() || !isAdmin() || !HUB.dataLoaded) { MS.due = null; tmPaint(); return; }
  const s = tmSettings(r);
  if (!s.senderHub || !S.me || lc(s.senderHub) !== lc(S.me.email)) { MS.due = null; tmPaint(); return; }      // only the sender's Hub sends
  const last = store.get("sh.tmLast", null);
  const slot = ENGINE.teamsSlotDue(s, last);
  if (!slot) { MS.due = null; tmPaint(); teamsCheckReplies(); return; }
  if (MS.running) return;
  if (!msSignedIn()) { MS.due = slot; tmAskSignIn(); tmPaint(); return; }
  // reminders about cases need fresh NetSuite cases: give the NetSuite connection a few minutes after the Hub opens
  const needsNs = ["closeDo", "closeCase", "staleCase"].some((k) => s.on[k]);
  if (needsNs && S.nsUrl && nsAgeMin() > 60 && Date.now() - MS.startedAt < NS_WAIT_MIN * 60000) { MS.waitNs = true; tmPaint(); return; }
  MS.waitNs = false;
  if (Date.now() - store.get("sh.tmLock", 0) < 180000) return;       // another tab is sending
  store.set("sh.tmLock", Date.now()); store.set("sh.tmLast", new Date().toISOString());
  MS.running = true; tmPaint();
  try {
    if (!HUB.lastRefreshAt || Date.now() - HUB.lastRefreshAt > 10 * 60000) { MS.skipTick = true; try { await refresh(); } finally { MS.skipTick = false; } }
    const run = await teamsRun({ trigger: "schedule" });
    MS.due = null;
    if (run.failed) banner("warn", `Teams reminders: ${plural(run.sent, "message")} sent, <b>${run.failed} not sent</b>. See <button class="linkbtn" type="button" data-go="follow" style="color:var(--accent);font-weight:600">Team › Teams reminders</button>.`);
  } catch (e) {
    if (e.needSignIn) { store.set("sh.tmLast", last); MS.due = slot; tmAskSignIn(); }
    else {
      store.set("sh.tmLast", last);                                   // nothing went out: try again next minute
      S.tmRuns = [...S.tmRuns, { id: "r" + Date.now().toString(36), at: new Date().toISOString(), trigger: "schedule", sent: 0, failed: 0, items: 0, held: 0, error: e.message, people: [] }].slice(-60); store.set("sh.tmRuns", S.tmRuns);
      MS.lastErr = e.message;
    }
  } finally { MS.running = false; store.set("sh.tmLock", 0); tmPaint(); if (S.view === "follow") renderFollow(); }
}
function tmAskSignIn() {
  if ($("banner").querySelector('[data-ms-signin="send"]')) return;           // already showing (an auto-refresh may clear it, then it comes back)
  banner("warn", `Teams reminders are due, but your Microsoft sign-in has expired (Microsoft asks for it once a day). <button class="btn small" type="button" data-ms-signin="send">Sign in and send</button>`);
  if (Date.now() - MS.askedAt < 3600000) return; MS.askedAt = Date.now();
  try { if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") new Notification("AHT Support Hub", { body: "Sign in to Microsoft to send today's Teams reminders.", tag: "aht-teams-signin" }); } catch (e) { /* optional */ }
}
setInterval(teamsTick, 60000);
if (typeof refresh === "function") {
  const _refreshTm = refresh;
  refresh = async function (...args) { try { return await _refreshTm.apply(this, args); } finally { HUB.lastRefreshAt = Date.now(); if (!MS.skipTick) setTimeout(teamsTick, 0); } };
}

/* NetSuite cases arrived while a send was waiting for them: go now */
window.addEventListener("message", (e) => { const d = e.data; if (MS.waitNs && d && d.source === "aht-support-hub" && Array.isArray(d.columns)) setTimeout(teamsTick, 800); });

/* sidebar line */
function tmPaint() {
  const el = $("tmState"); if (!el) return;
  const r = tmRule(), s = tmSettings(r);
  const on = r && r.mode === "auto" && isAdmin();
  el.hidden = !on;
  if (!on) return;
  const mine = S.demo || (s.senderHub && S.me && lc(s.senderHub) === lc(S.me.email));
  const next = ENGINE.teamsNextSlot(s, store.get("sh.tmLast", null));
  const text = MS.running ? "Teams: sending reminders…"
    : !mine ? `Teams reminders: sent from ${s.senderName || "another Hub"}`
    : MS.due ? "Teams: sign in to send reminders"
    : MS.waitNs ? "Teams: waiting for NetSuite cases before sending"
    : !msSignedIn() ? "Teams: sign in before " + (next ? hm(next) : "the next run")
    : next ? `Teams reminders · next ${dayWord(next)} ${hm(next)}` : "Teams reminders: no days chosen";
  const bad = mine && (MS.due || !msSignedIn());
  el.innerHTML = `<span class="dot ${bad ? "err" : "ok"}"></span>${bad ? `<button type="button" class="linkbtn" data-ms-signin="${MS.due ? "send" : ""}" style="color:var(--red);font-weight:600;text-align:left">${esc(text)}</button>` : `<span>${esc(text)}</span>`}`;
}
function dayWord(d) {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - t0) / 86400000);
  return diff === 0 ? "today" : diff === 1 ? "tomorrow" : new Date(d).toLocaleDateString([], { weekday: "short" });
}

/* ---------- sign-in buttons anywhere ---------- */
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-ms-signin]"); if (!b) return;
  const then = b.dataset.msSignin;
  const conf = tmConnConf();
  try {
    b.disabled = true;
    const acct = await msSignIn(conf);
    banner("info", `Teams is connected as <b>${esc(acct.name || acct.email)}</b> until ${esc(shortDT(MS.tok ? MS.tok.refreshExp : Date.now() + 86400000))}.`);
    await tmRememberSender(acct);
    if (then === "send" && MS.due) { await teamsTick(); }
  } catch (x) { banner("err", esc(x.message)); }
  finally { b.disabled = false; tmPaint(); if (S.view === "auto") renderAuto(); if (S.view === "follow") renderFollow(); }
});
function tmConnConf() {
  const d = tmRuleOf(HUB.draftRules), s = tmRule();
  const p = (d && d.params && d.params.clientId ? d.params : (s && s.params)) || {};
  return { clientId: p.clientId || "", tenantId: p.tenantId || "" };
}
/* After connecting: this Hub becomes the one that sends, and the IDs are saved for everyone. */
async function tmRememberSender(acct) {
  const conf = tmConnConf();
  const rules = JSON.parse(JSON.stringify(HUB.draftRules || HUB.cfg.rules));
  const r = tmRuleOf(rules);
  Object.assign(r.params, { clientId: conf.clientId, tenantId: conf.tenantId, senderHub: lc((S.me && S.me.email) || ""), senderEmail: lc(acct.email || ""), senderName: acct.name || (S.me && S.me.name) || "" });
  if (HUB.draftRules) { const dr = tmRuleOf(HUB.draftRules); Object.assign(dr.params, r.params); }
  const saved = tmRule();
  const same = saved && ["clientId", "tenantId", "senderHub", "senderEmail", "senderName"].every((k) => saved.params[k] === r.params[k]);
  if (same) return;
  try {
    const next = { ...HUB.cfg, rules: HUB.cfg.rules.map((x) => (x.id === "teamsRemind" ? { ...x, params: { ...x.params, ...pick(r.params, ["clientId", "tenantId", "senderHub", "senderEmail", "senderName"]) } } : x)) };
    await saveCfg(next, "Teams connection");
  } catch (x) { banner("warn", "Teams is connected, but the settings couldn't be saved: " + esc(x.message)); }
}
const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));

/* ---------- Automation › "Remind staff in Teams" ---------- */
const TM_ON = [
  ["closeDo", "The case is closed but the DevOps item is still open", "Asks them to close the DevOps item (or reopen the case)"],
  ["closeCase", "The DevOps work is closed but the case is still open", "Asks them to update the client and close the case"],
  ["overdue", "DevOps items past their due date", ""],
  ["dueSoon", "DevOps items due within {dueSoonDays} days", ""],
  ["staleDo", "DevOps items with no update for {staleDays} days", ""],
  ["staleCase", "Cases with no update for {caseStaleDays} days", ""],
];
const numIn = (k, v, min, max) => `<input class="inp small" type="number" min="${min}" max="${max}" data-tm="${k}" value="${esc(v)}" style="width:64px;display:inline-block;min-height:30px;padding:2px 6px" aria-label="${esc(k)}">`;
function tmCard(r, i) {
  const p = r.params || {}, s = tmSettings(r), acct = msAccount(), signed = msSignedIn();
  const label = { off: "Off", auto: "Automatic" };
  const me = lc((S.me && S.me.email) || "");
  const otherSender = !S.demo && p.senderHub && p.senderHub !== me;
  const ready = S.demo || (p.clientId && p.tenantId && p.senderHub);
  const next = ENGINE.teamsNextSlot(s, store.get("sh.tmLast", null));
  const lastRun = myRuns().slice(-1)[0];
  const sender = lc((acct && acct.email) || "");
  const ppl = people().filter((x) => x.active !== false && x.email && !isDev(x) && lc(x.email) !== me && lc(x.email) !== sender).sort((a, b) => String(a.name).localeCompare(b.name));
  const conn = S.demo ? `<div class="banner info">Sample mode: messages aren't really sent. Preview and Send now show exactly what would go out.</div>`
    : signed && !otherSender ? `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span class="pill ok">Connected</span><span>Sending as <b>${esc(acct.name)}</b> (${esc(acct.email)}). Signed in until <b>${esc(shortDT(MS.tok.refreshExp))}</b>.</span>
        <button class="btn2 small" type="button" data-ms-signin="">Renew sign-in</button><button class="btn2 small" type="button" id="tmDisconnect">Disconnect</button></div>
        <div class="help">Microsoft asks for a fresh sign-in every 24 hours. If it runs out before a send time, the Hub shows <b>Sign in and send</b> and sends as soon as you click it.</div>`
    : `${otherSender ? `<div class="banner warn">Reminders are currently sent from <b>${esc(p.senderName || p.senderHub)}</b>'s Hub. Connect here to send them from your account instead.</div>` : ""}
      ${p.clientId && p.tenantId && p.senderHub === me ? `<div class="banner warn">Your Microsoft sign-in has expired. Teams reminders can't go out until you sign in again.</div>` : ""}
      <details ${p.clientId ? "" : "open"} class="tmsetup"><summary style="cursor:pointer;font-weight:600">One-time setup in Microsoft Entra (about 5 minutes, or send these steps to IT)</summary>
        <ol style="margin:8px 0;padding-left:20px;line-height:1.7;font-size:13.5px">
          <li>Open <b>entra.microsoft.com</b> › <b>App registrations</b> › <b>New registration</b>. Name it <b>AHT Support Hub</b>, choose <b>Accounts in this organizational directory only</b>.</li>
          <li>Under <b>Redirect URI</b> pick <b>Single-page application (SPA)</b> and paste this exact address: <code id="tmRedir" style="user-select:all;background:var(--bg);padding:2px 6px;border-radius:6px">${esc(msRedirect())}</code> <button class="btn2 small" type="button" id="tmCopyRedir">Copy</button>. Click <b>Register</b>.</li>
          <li>On the app's <b>Overview</b>, copy the <b>Application (client) ID</b> and <b>Directory (tenant) ID</b> into the boxes below.</li>
          <li><b>API permissions</b> › <b>Add a permission</b> › <b>Microsoft Graph</b> › <b>Delegated</b>: tick <b>Chat.Create</b>, <b>ChatMessage.Send</b>, <b>Chat.Read</b> (User.Read is already there). Then click <b>Grant admin consent</b>. Only an IT administrator can do this in most organisations.</li>
          <li>Click <b>Connect Teams</b> below and sign in with your work account.</li>
        </ol>
        <div class="help">No password or secret is stored. Messages are sent from your own Teams account, only to the people below, and only while your Hub is open.</div>
      </details>
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end">
        <label class="field" style="flex:1 1 260px;font-size:12.5px">Application (client) ID<input class="inp small" data-tm="clientId" value="${esc(p.clientId || "")}" placeholder="1a2b3c4d-…" autocomplete="off" spellcheck="false"></label>
        <label class="field" style="flex:1 1 260px;font-size:12.5px">Directory (tenant) ID<input class="inp small" data-tm="tenantId" value="${esc(p.tenantId || "")}" placeholder="9z8y7x6w-…" autocomplete="off" spellcheck="false"></label>
        <button class="btn" type="button" data-ms-signin="">Connect Teams</button>
      </div>`;
  const dayBtns = WEEK_ORDER.map((d) => `<button type="button" data-tmday="${d}" aria-pressed="${s.days.includes(d)}">${DAY_NAMES[d]}</button>`).join("");
  const onRows = TM_ON.map(([k, l, sub]) => `<label class="check" style="align-items:flex-start;gap:8px"><input type="checkbox" class="cb" data-tmon="${k}" ${s.on[k] ? "checked" : ""}><span>${l.replace(/\{(\w+)\}/, (m, f) => numIn(f, s[f], 0, 60))}${sub ? `<span class="muted" style="display:block;font-size:12px">${sub}</span>` : ""}</span></label>`).join("");
  const pplRows = ppl.length ? ppl.map((x) => `<label class="check" style="min-width:210px"><input type="checkbox" class="cb" data-tmwho="${esc(lc(x.email))}" ${s.exclude.includes(lc(x.email)) ? "" : "checked"}><span>${esc(x.name || x.email)}${ENGINE.onLeave(x) ? ' <span class="badge b-amber">On leave: skipped</span>' : ""}</span></label>`).join("")
    : '<span class="muted">Add your team under Settings › People &amp; access.</span>';
  const open = !!store.get("sh.tmOpen", false);
  const status = S.demo ? "Sample mode" : signed && !otherSender ? `Sending as ${acct.name}` : otherSender ? `Sent from ${p.senderName || p.senderHub}'s Hub` : "Teams not connected";
  const nPeople = ppl.filter((x) => !s.exclude.includes(lc(x.email))).length;
  const toggle = `<button class="btn2 small" type="button" id="tmToggle" aria-expanded="${open}" aria-controls="tmBody">${open ? "Show less ▴" : "Show more ▾"}</button>`;
  if (!open) return `<div class="rule tmcard tmmin ${r.mode === "off" ? "off" : ""}" id="tmCard">
    <div class="head"><h3 style="margin:0;font-size:15.5px">${esc(r.name)}</h3>
      <div class="seg" role="group" aria-label="Mode for ${esc(r.name)}">${r.modes.map((m) => `<button type="button" data-rule="${i}" data-mode="${m}" aria-pressed="${r.mode === m}">${label[m]}</button>`).join("")}</div>${toggle}</div>
    <div class="tmsum"><span class="pill ${S.demo || (signed && !otherSender) ? "ok" : "warn"}">${esc(status)}</span>
      <span>${esc(s.days.length ? WEEK_ORDER.filter((d) => s.days.includes(d)).map((d) => DAY_NAMES[d]).join(", ") : "No days")} at ${esc(s.time)}</span>
      <span>${nPeople} ${nPeople === 1 ? "person" : "people"}</span>
      <span class="muted">${r.mode !== "auto" ? "Off: nothing is sent automatically" : next ? `Next: <b>${esc(shortDT(next))}</b>` : "Choose at least one day"}</span>
      <span class="spacer"></span>
      <button class="btn2 small" type="button" id="tmPreview">Preview</button><button class="btn2 small" type="button" id="tmSendNow" ${ready ? "" : "disabled title=\"Connect Teams first\""}>Send now</button></div>
    ${HUB.draftDirty ? '<div class="banner warn" style="margin:0">You have unsaved changes. Click <b>Save rules</b> at the top to use them.</div>' : ""}
  </div>`;
  return `<div class="rule tmcard ${r.mode === "off" ? "off" : ""}" id="tmCard">
    <div class="head"><h3 style="margin:0;font-size:15.5px">${esc(r.name)}</h3>
      <div class="seg" role="group" aria-label="Mode for ${esc(r.name)}">${r.modes.map((m) => `<button type="button" data-rule="${i}" data-mode="${m}" aria-pressed="${r.mode === m}">${label[m]}</button>`).join("")}</div>${toggle}</div>
    <div class="ww"><b>When</b><span>${esc(r.when)}</span><b>Why</b><span>${esc(r.why)}</span></div>
    <div class="tmstep"><h4>1 · Connect your Teams</h4>${conn}</div>
    <div class="tmstep"><h4>2 · When to send</h4>
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><div class="seg" role="group" aria-label="Days">${dayBtns}</div>
        <label class="check">at <input class="inp small" type="time" data-tm="time" value="${esc(s.time)}" style="width:120px;min-height:34px" aria-label="Send time"></label></div>
      <div class="help">Sent while your Hub is open. If the Hub is closed at that time, the reminders go out as soon as you open it the same day. Days that are missed completely are skipped, so nobody gets a reminder at an odd hour.</div></div>
    <div class="tmstep"><h4>3 · What to remind people about</h4><div style="display:flex;flex-direction:column;gap:6px">${onRows}</div>
      <div style="margin-top:12px;font-weight:600;font-size:13.5px">Only remind them when</div>
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px">
        <label class="check" style="align-items:flex-start;gap:8px"><input type="checkbox" class="cb" data-tmmatch="both" ${s.match.both ? "checked" : ""}><span>The CRM case and its DevOps item are both assigned to them<span class="muted" style="display:block;font-size:12.5px">Not when the DevOps item (or the case) is assigned to someone else</span></span></label>
        <label class="check" style="align-items:flex-start;gap:8px"><input type="checkbox" class="cb" data-tmmatch="noDevops" ${s.match.noDevops ? "checked" : ""}><span>Also about cases with no DevOps item, and DevOps items with no case</span></label>
      </div>
      <div class="help">Only work that is assigned to the person counts. The Hub checks each DevOps item again just before sending. Anything closed, reassigned or updated in the meantime is left out. Reminders about cases need NetSuite cases from the last hour.</div></div>
    <div class="tmstep"><h4>Leave out cases whose subject contains</h4>
      <div class="wordbox" id="tmWordBox" role="group" aria-label="Words that stop reminders">${tmWordChips(s.excludeWords)}<input class="wordin" id="tmWordIn" data-tmword placeholder="${s.excludeWords.length ? "Add another…" : "Type a word and press Enter, e.g. Training"}" aria-label="Add a word" autocomplete="off" spellcheck="false"></div>
      <div class="help">Type a word or a few words and press <b>Enter</b>, a comma or Tab, the same as adding an email address. Backspace in the empty box removes the last one. A case whose subject contains one of them (any capitals, whole words only) gets no reminders, and neither do its DevOps items. This applies to the automatic Teams reminders and to the Reminders list under Team.</div></div>
    <div class="tmstep"><h4>4 · How often</h4>
      <div style="display:flex;flex-direction:column;gap:6px;font-size:14px">
        <span>Remind about the same item again after ${numIn("repeatDays", s.repeatDays, 1, 20)} working days if it still needs attention.</span>
        <span>Stop after ${numIn("maxPerItem", s.maxPerItem, 0, 50)} reminders about the same item in 30 days, so you can follow up in person (0 = never stop).</span>
        <span>Put at most ${numIn("maxItems", s.maxItems, 1, 50)} items in one message. The rest go in the next one.</span></div></div>
    <div class="tmstep"><h4>5 · Who gets reminders</h4><div style="display:flex;flex-wrap:wrap;gap:6px 14px">${pplRows}</div>
      <div class="help">People on leave are skipped automatically. You never get a reminder from yourself.</div></div>
    <div class="tmstep"><h4>6 · The message</h4>
      <label class="field" style="font-size:12.5px">Opening line<textarea class="inp" data-tm="intro" rows="2" style="font-family:inherit">${esc(s.intro)}</textarea></label>
      <label class="field" style="font-size:12.5px">Closing line<textarea class="inp" data-tm="closing" rows="2" style="font-family:inherit">${esc(s.closing)}</textarea></label>
      <div class="help">Each message starts with "Hi" and the person's first name, lists their items with links to DevOps and NetSuite under <b>Please close</b>, <b>Overdue</b>, <b>Due soon</b> and <b>No recent update</b>, and ends with a line saying it was sent automatically.</div></div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;border-top:1px solid var(--border);padding-top:12px">
      <button class="btn2" type="button" id="tmPreview">Preview who gets what</button>
      <button class="btn2" type="button" id="tmSendNow" ${ready ? "" : "disabled title=\"Connect Teams first\""}>Send now</button>
      <button class="linkbtn" type="button" data-go="follow" style="color:var(--accent);font-weight:600">See sent reminders</button>
      <span class="spacer"></span>
      <span class="muted" style="font-size:13px">${r.mode !== "auto" ? "Off: nothing is sent automatically." : next ? `Next: <b>${esc(shortDT(next))}</b>` : "Choose at least one day."}${lastRun ? ` · Last run ${esc(shortDT(lastRun.at))}: ${esc(runText(lastRun))}` : ""}</span>
    </div>
    ${HUB.draftDirty ? '<div class="banner warn" style="margin:0">You have unsaved changes. Click <b>Save rules</b> at the top to use them.</div>' : ""}
  </div>`;
}
function tmWordChips(words) { return (words || []).map((w, i) => `<span class="wordchip">${esc(w)}<button type="button" data-tmword-rm="${i}" aria-label="Remove ${esc(w)}">✕</button></span>`).join(""); }
/** Add (or remove) words, then redraw only the chips so typing carries on in the same box. */
function tmWordsSet(fn) {
  const r = tmDraft(); if (!r) return;
  r.params.excludeWords = tmWords(fn(tmSettings(r).excludeWords.slice()));
  HUB.draftDirty = true;
  const box = $("tmWordBox"), inp = $("tmWordIn"); if (!box || !inp) return;
  box.querySelectorAll(".wordchip").forEach((c) => c.remove());
  inp.insertAdjacentHTML("beforebegin", tmWordChips(r.params.excludeWords));
  inp.placeholder = r.params.excludeWords.length ? "Add another…" : "Type a word and press Enter, e.g. Training";
}
const tmWordAdd = (text) => { const add = tmWords(text); if (add.length) tmWordsSet((cur) => [...cur, ...add.filter((w) => !cur.some((c) => lc(c) === lc(w)))]); };
document.addEventListener("keydown", (e) => {
  const inp = e.target.closest && e.target.closest("#tmWordIn"); if (!inp) return;
  if ((e.key === "Enter" || e.key === "," || e.key === ";" || (e.key === "Tab" && inp.value.trim())) && inp.value.trim()) { e.preventDefault(); tmWordAdd(inp.value); inp.value = ""; return; }
  if (e.key === "Enter") { e.preventDefault(); return; }
  if (e.key === "Backspace" && !inp.value) { tmWordsSet((cur) => cur.slice(0, -1)); }
});
document.addEventListener("paste", (e) => {
  const inp = e.target.closest && e.target.closest("#tmWordIn"); if (!inp) return;
  const t = (e.clipboardData && e.clipboardData.getData("text")) || "";
  if (/[,;\n]/.test(t)) { e.preventDefault(); tmWordAdd(inp.value + t); inp.value = ""; }
});
document.addEventListener("focusout", (e) => { const inp = e.target.closest && e.target.closest("#tmWordIn"); if (inp && inp.value.trim()) { tmWordAdd(inp.value); inp.value = ""; } });
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-tmword-rm]"); if (b) { const i = Number(b.dataset.tmwordRm); tmWordsSet((cur) => cur.filter((_w, k) => k !== i)); $("tmWordIn") && $("tmWordIn").focus(); return; }
  const box = e.target.closest && e.target.closest("#tmWordBox"); if (box && !e.target.closest("button")) $("tmWordIn").focus();
});
const myRuns = () => S.tmRuns.filter((x) => !!x.demo === !!S.demo);
const runText = (x) => x.error ? "failed: " + x.error : `${plural(x.sent, "message")} sent${x.failed ? `, ${x.failed} not sent` : ""}${x.held ? `, ${plural(x.held, "item")} held back` : ""}`;
function tmDraft() { const r = tmRuleOf(HUB.draftRules); if (r) { r.params.on = r.params.on || { ...ENGINE.TEAMS_DEFAULTS.on }; } return r; }
$("vAuto").addEventListener("input", (e) => {
  const f = e.target.closest("[data-tm]"); if (!f) return;
  const r = tmDraft(); if (!r) return;
  const k = f.dataset.tm;
  r.params[k] = f.type === "number" ? Math.max(Number(f.min) || 0, Math.min(Number(f.max) || 999, Number(f.value) || 0)) : f.value.trim ? (k === "intro" || k === "closing" ? f.value : f.value.trim()) : f.value;
  HUB.draftDirty = true;
});
$("vAuto").addEventListener("change", (e) => {
  const r = tmDraft(); if (!r) return;
  const on = e.target.closest("[data-tmon]");
  if (on) { r.params.on = { ...tmSettings(r).on, [on.dataset.tmon]: on.checked }; HUB.draftDirty = true; return; }
  const mt = e.target.closest("[data-tmmatch]");
  if (mt) { r.params.match = { ...tmSettings(r).match, [mt.dataset.tmmatch]: mt.checked }; HUB.draftDirty = true; return; }
  const who = e.target.closest("[data-tmwho]");
  if (who) { const ex = new Set(tmSettings(r).exclude); if (who.checked) ex.delete(who.dataset.tmwho); else ex.add(who.dataset.tmwho); r.params.exclude = [...ex]; HUB.draftDirty = true; return; }
  if (e.target.closest("[data-tm]")) HUB.draftDirty = true;
});
$("vAuto").addEventListener("click", async (e) => {
  const d = e.target.closest("[data-tmday]");
  if (d) { const r = tmDraft(); const days = new Set(tmSettings(r).days); const n = Number(d.dataset.tmday); if (days.has(n)) days.delete(n); else days.add(n); r.params.days = [...days].sort(); HUB.draftDirty = true; d.setAttribute("aria-pressed", String(days.has(n))); return; }
  if (e.target.closest("#tmCopyRedir")) { try { await navigator.clipboard.writeText(msRedirect()); e.target.textContent = "Copied ✓"; } catch (x) { const c = $("tmRedir"); const rg = document.createRange(); rg.selectNodeContents(c); getSelection().removeAllRanges(); getSelection().addRange(rg); } return; }
  if (e.target.closest("#tmDisconnect")) { if (confirm("Disconnect Teams on this computer? Automatic Teams reminders stop until you connect again.")) { msSignOut(); renderAuto(); tmPaint(); } return; }
  if (e.target.closest("#tmPreview")) { await tmOpenPreview(tmSettings(tmDraft() || tmRule())); return; }
  if (e.target.closest("#tmSendNow")) {
    if (HUB.draftDirty && !confirm("Save your changes to the rules first, then send?")) return;
    if (HUB.draftDirty) { try { await saveCfg({ ...HUB.cfg, rules: HUB.draftRules }, "automation rules"); HUB.draftRules = null; HUB.draftDirty = false; } catch (x) { banner("err", esc(x.message)); return; } }
    await tmOpenPreview(tmSettings(), true);
  }
});

/* ---------- preview / send-now dialog ---------- */
async function tmOpenPreview(settings, forSend) {
  const dlg = $("tmDlg");
  $("tmDlgH").textContent = forSend ? "Send Teams reminders now" : "Who would get what";
  $("tmDlgBody").innerHTML = '<div class="muted">Working it out…</div>';
  $("tmDlgSend").hidden = !forSend; $("tmDlgSend").disabled = true;
  if (!dlg.open) dlg.showModal();
  let res;
  try { res = await teamsRun({ settings, send: false }); } catch (x) { $("tmDlgBody").innerHTML = `<div class="banner err">${esc(x.message)}</div>`; return; }
  const plan = res.plan, sending = plan.filter((g) => g.send && g.send.length);
  const total = sending.reduce((a, g) => a + g.send.length, 0);
  $("tmDlgBody").innerHTML = `<div class="help">${sending.length ? `<b>${sending.length} ${sending.length === 1 ? "person" : "people"}</b> would get a message now, with <b>${plural(total, "item")}</b> in total.` : "Nobody needs a reminder right now."} Just before sending, the Hub checks every DevOps item again and leaves out anything closed, reassigned or updated.</div>
    ${res.notes.map((n) => `<div class="banner warn">${esc(n)}</div>`).join("")}
    ${plan.map((g, gi) => `<section class="group" style="display:flex;flex-direction:column;gap:6px">
      <div class="sechead"><h2 style="font-size:15px">${esc(g.person.name || g.person.email)}</h2><span class="muted" style="font-size:12.5px">${g.skip ? esc(g.skip) : g.send.length ? plural(g.send.length, "item") + (g.held.length ? ` · ${g.held.length} held back` : "") : g.held.length ? `Nothing new · ${g.held.length} held back` : "Nothing to remind about"}</span></div>
      ${g.send && g.send.length ? `<details ${gi < 2 ? "open" : ""}><summary class="help" style="cursor:pointer">The message</summary><div class="tmmsg">${g.html}</div></details>` : ""}
      ${g.held && g.held.length ? `<details><summary class="help" style="cursor:pointer">Held back (${g.held.length})</summary><ul style="margin:4px 0;padding-left:18px">${g.held.map((x) => `<li style="font-size:13px">${esc(refsText(x.kind === "do" ? { devopsId: x.id } : { caseKey: x.nr, devopsIds: x.devopsIds || [] }))} · ${esc(x.title)} – <span class="muted">${esc(x.why)}</span></li>`).join("")}</ul></details>` : ""}
    </section>`).join("")}`;
  $("tmDlgSend").disabled = !sending.length;
  $("tmDlgSend").textContent = sending.length ? `Send ${plural(sending.length, "message")} now` : "Nothing to send";
  HUB.tmPreviewSettings = settings;
}
$("tmDlgClose").addEventListener("click", () => $("tmDlg").close());
$("tmDlgSend").addEventListener("click", async () => {
  const b = $("tmDlgSend");
  if (!msSignedIn()) { banner("warn", "Sign in to Microsoft first: click <b>Renew sign-in</b> or <b>Connect Teams</b>."); $("tmDlg").close(); return; }
  b.disabled = true; b.textContent = "Sending…";
  try {
    const run = await teamsRun({ trigger: "now", settings: tmSettings() });
    $("tmDlg").close();
    banner(run.failed ? "warn" : "info", `Teams reminders sent: ${esc(runText(run))}. <button class="linkbtn" type="button" data-go="follow" style="color:var(--accent);font-weight:600">See them</button>`);
  } catch (x) { $("tmDlg").close(); banner(x.needSignIn ? "warn" : "err", esc(x.message) + (x.needSignIn ? ' <button class="btn small" type="button" data-ms-signin="">Sign in</button>' : "")); }
  finally { b.disabled = false; render(); }
});

/* ---------- Team › Teams reminders: the messages ---------- */
function renderTeamsLog() {
  const box = $("tmLogRows"); if (!box) return;
  const r = tmRule(), s = tmSettings(r), signed = msSignedIn();
  const since = Date.now() - S.followPeriod * 86400000;
  let list = myTeamsLog().filter((e) => new Date(e.at) >= since);
  if (S.followPerson) list = list.filter((e) => lc(e.to) === S.followPerson);
  list = list.slice().sort((a, b) => (a.at < b.at ? 1 : -1));
  const on = r && r.mode === "auto";
  const mine = S.demo || (s.senderHub && S.me && lc(s.senderHub) === lc(S.me.email));
  const next = on ? ENGINE.teamsNextSlot(s, store.get("sh.tmLast", null)) : null;
  $("tmLogStatus").innerHTML = !on ? '<span class="pill warn">Automatic: off</span>'
    : !mine ? `<span class="pill ok">On</span> <span class="muted" style="font-size:13px">sent from ${esc(s.senderName || "another administrator")}'s Hub</span>`
    : MS.due ? `<span class="pill bad">Due: sign in to send</span> <button class="btn small" type="button" data-ms-signin="send">Sign in and send</button>`
    : !signed ? `<span class="pill warn">Microsoft sign-in needed</span> <button class="btn2 small" type="button" data-ms-signin="">Sign in</button>`
    : `<span class="pill ok">On</span> <span class="muted" style="font-size:13px">${esc(daysText(s.days))} at ${esc(s.time)}${next ? ` · next ${esc(shortDT(next))}` : ""}</span>`;
  const sent = list.filter((e) => e.status === "sent"), failed = list.filter((e) => e.status === "failed");
  const replied = sent.filter((e) => e.repliedAt).length;
  const lastRun = myRuns().slice(-1)[0];
  $("tmLogSummary").innerHTML = `${plural(sent.length, "message")} delivered in this period${failed.length ? `, <b style="color:var(--red)">${failed.length} not delivered</b>` : ""} · ${replied} replied in Teams.${lastRun ? ` Last run ${esc(shortDT(lastRun.at))}: ${esc(runText(lastRun))}.` : ""}${MS.replyErr ? ` <b>${esc(MS.replyErr)}</b>` : ""}`;
  const itemSt = (e, x) => { const m = S.remlog.find((y) => y.tmId === e.id && y.key === x.key); return m ? STATUS[m.status] || STATUS.waiting : null; };
  const acted = (e) => { const ms = S.remlog.filter((y) => y.tmId === e.id); const a = ms.filter((y) => y.status === "acted" || y.status === "late").length; const ig = ms.filter((y) => y.status === "ignored").length; return { a, ig, n: ms.length }; };
  box.innerHTML = list.length ? list.map((e) => {
    const ac = acted(e);
    return `<tr>
      <td class="nowrap">${fmtDT(e.at)}<span class="sub">${e.trigger === "schedule" ? "Scheduled" : e.trigger === "manual" ? "From Remind" : e.trigger === "automation" ? `Automation${e.autoName ? ": " + esc(e.autoName) : ""}` : "Send now"}</span></td>
      <td style="font-weight:600">${esc(e.name)}</td>
      <td style="min-width:260px"><details><summary style="cursor:pointer">${plural((e.items || []).length, "item")}${e.held ? ` <span class="muted">· ${e.held} held back</span>` : ""}</summary>
        <ul style="margin:6px 0;padding-left:18px">${(e.items || []).map((x) => { const st = itemSt(e, x); const paused = s.skip[x.key] && new Date(s.skip[x.key]) > Date.now();
          return `<li style="font-size:13px;margin:3px 0">${refsHtml(x.kind === "do" ? { devopsId: x.id || Number(x.nr) } : { caseKey: x.nr, devopsIds: x.devopsIds || [] })} · ${esc(x.title)}<span class="muted" style="display:block">${esc(x.reason)}</span>
            ${st ? `<span class="badge ${st.cls}">${st.label}</span>` : ""} ${isAdmin() ? (paused ? `<span class="badge b-own">Paused until ${esc(new Date(s.skip[x.key]).toLocaleDateString(undefined, { day: "numeric", month: "short" }))}</span> <button class="linkbtn" type="button" data-tm-unpause="${esc(x.key)}" style="font-size:12.5px;color:var(--accent)">Resume</button>` : `<button class="linkbtn" type="button" data-tm-pause="${esc(x.key)}" style="font-size:12.5px;color:var(--accent)" title="Stop automatic Teams reminders about this item for 7 days">Pause 1 week</button>`) : ""}</li>`; }).join("")}</ul></details></td>
      <td>${e.status === "sent" ? '<span class="badge b-green">Delivered</span>' : e.status === "failed" ? `<span class="badge b-red">Not delivered</span><span class="sub" style="max-width:260px;white-space:normal">${esc(e.error || "")}</span>` : '<span class="badge b-own">Sending…</span>'}</td>
      <td>${e.repliedAt ? `<span class="badge b-do">Replied ${esc(ago(new Date(e.repliedAt)))}</span>${e.replyText ? `<span class="sub" style="max-width:240px;white-space:normal">“${esc(e.replyText)}”</span>` : ""}` : e.status === "sent" ? '<span class="muted">No reply yet</span>' : '<span class="muted">—</span>'}</td>
      <td>${ac.n ? `${ac.a} of ${ac.n} acted on${ac.ig ? `<span class="sub" style="color:var(--red)">${ac.ig} ignored</span>` : ""}` : '<span class="muted">—</span>'}</td>
      <td class="nowrap stick"><span style="display:flex;gap:6px;flex-wrap:wrap">${e.chatUrl && safeUrl(e.chatUrl) ? `<a class="btn2 small" href="${esc(safeUrl(e.chatUrl))}" target="_blank" rel="noopener">Open chat</a>` : ""}<button class="btn2 small" type="button" data-tm-view="${esc(e.id)}">View message</button>${e.status === "failed" && isAdmin() ? `<button class="btn small" type="button" data-tm-retry="${esc(e.id)}">Send again</button>` : ""}</span></td></tr>`;
  }).join("") : `<tr><td colspan="7" class="empty">${on ? "No Teams reminders sent in this period yet." : 'Automatic Teams reminders are off. <button class="linkbtn" type="button" data-go="auto" style="color:var(--accent);font-weight:600">Set them up in Automation</button>'}</td></tr>`;
}
async function tmSetPause(key, until) {
  const rules = HUB.cfg.rules.map((x) => { if (x.id !== "teamsRemind") return x; const skip = { ...(x.params.skip || {}) }; if (until) skip[key] = until; else delete skip[key];
    Object.keys(skip).forEach((k) => { if (new Date(skip[k]) < Date.now()) delete skip[k]; }); return { ...x, params: { ...x.params, skip } }; });
  try { await saveCfg({ ...HUB.cfg, rules }, until ? `paused Teams reminders for ${key}` : `resumed Teams reminders for ${key}`); HUB.draftRules = null; }
  catch (x) { banner("err", esc(x.message)); }
  renderFollow();
}
document.addEventListener("click", async (e) => {
  const pz = e.target.closest("[data-tm-pause]");
  if (pz) { const d = new Date(); d.setDate(d.getDate() + 7); await tmSetPause(pz.dataset.tmPause, d.toISOString()); return; }
  const up = e.target.closest("[data-tm-unpause]");
  if (up) { await tmSetPause(up.dataset.tmUnpause, null); return; }
  const v = e.target.closest("[data-tm-view]");
  if (v) {
    const m = S.teamsLog.find((x) => x.id === v.dataset.tmView); if (!m) return;
    $("tmDlgH").textContent = `Message to ${m.name} · ${shortDT(m.at)}`;
    $("tmDlgBody").innerHTML = `<div class="tmmsg">${m.html || ""}</div>${m.repliedAt ? `<div class="help"><b>Reply</b> (${esc(shortDT(m.repliedAt))}): “${esc(m.replyText || "")}”</div>` : ""}`;
    $("tmDlgSend").hidden = true; $("tmDlg").showModal(); return;
  }
  const rt = e.target.closest("[data-tm-retry]");
  if (rt) {
    const m = S.teamsLog.find((x) => x.id === rt.dataset.tmRetry); if (!m) return;
    if (!msSignedIn()) { banner("warn", 'Sign in to Microsoft first. <button class="btn small" type="button" data-ms-signin="">Sign in</button>'); return; }
    rt.disabled = true; rt.textContent = "Sending…";
    const p = people().find((x) => lc(x.email) === lc(m.to)) || { email: m.to, name: m.name };
    try {
      const res = await teamsSendTo(m.to, m.html);
      Object.assign(m, { status: "sent", error: "", chatId: res.chatId, chatUrl: res.chatUrl, messageId: res.messageId, at: res.at, retried: true });
      tmLogItems(m, p); saveTeamsLog(); banner("info", `Sent to ${esc(m.name)}.`);
    } catch (x) { m.error = x.message; saveTeamsLog(); banner("err", `Still couldn't send to ${esc(m.name)}: ${esc(x.message)}`); }
    renderFollow();
  }
  if (e.target.closest("#tmLogCheck")) { e.target.closest("#tmLogCheck").disabled = true; await teamsCheckReplies(true); await evaluateFollowUps(); renderFollow(); }
  if (e.target.closest("#tmLogPreview")) { await tmOpenPreview(tmSettings()); }
});

/* ---------- Remind dialog: "Send in Teams now" (no Teams window, no Send button) ---------- */
$("remGroups").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-tsend]"); if (!b) return;
  const gi = Number(b.dataset.tsend), g = REM[gi];
  const text = document.querySelector(`[data-msg="${gi}"]`).value.trim();
  const items = g.items.filter((i) => g.checked.has(i.id));
  if (!text || !items.length) { alert("Tick at least one item."); return; }
  if (g.validating) { document.querySelector(`[data-warn="${gi}"]`).textContent = "Still checking the reminder is valid. Try again in a moment."; return; }
  if (!msSignedIn()) { document.querySelector(`[data-warn="${gi}"]`).innerHTML = 'Your Microsoft sign-in has expired. <button class="btn small" type="button" data-ms-signin="">Sign in</button>, then click Send in Teams again.'; return; }
  b.disabled = true; b.textContent = "Sending…";
  const html = richMessage(text, items).html.replace(/<span style="padding-left:18px;display:inline-block">/g, "&nbsp;&nbsp;&nbsp;&nbsp;<span>");
  const entry = { id: "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), demo: !!S.demo, at: new Date().toISOString(), trigger: "manual", to: lc(g.person.email), name: g.person.name || g.person.email, from: (msAccount() || {}).name || "", html,
    items: items.map((i) => ({ key: i.kind === "B" ? "case:" + i.crm : "do:" + i.id, kind: i.kind === "B" ? "case" : "do", nr: i.kind === "B" ? i.crm : String(i.id), title: i.title, reason: i.kind === "A" ? "Case closed: close the DevOps item" : i.kind === "B" ? "DevOps closed: close the case" : reasonOf(i) || "Please update", reasonKind: i.kind === "A" ? "closeDo" : i.kind === "B" ? "closeCase" : "manual", url: i.url, crm: i.crm || "", id: i.kind === "B" ? null : i.id, devopsIds: i.kind === "B" ? (i.devops || []).map((d) => d.id) : [], project: i.project || "", product: i.product || "", crmStatus: i.crmStatus || "" })),
    held: 0, status: "sending" };
  try {
    const res = await teamsSendTo(g.person.email, html);
    Object.assign(entry, { status: "sent", chatId: res.chatId, chatUrl: res.chatUrl, messageId: res.messageId, at: res.at || entry.at });
    tmLogItems(entry, g.person);
    b.textContent = "Sent in Teams ✓";
    document.querySelector(`[data-warn="${gi}"]`).innerHTML = `<b>Sent.</b> ${esc(g.person.name)} has the message in Teams from you. It's tracked under Team › Teams reminders.`;
  } catch (x) {
    Object.assign(entry, { status: "failed", error: x.message });
    b.disabled = false; b.textContent = "Send in Teams now";
    document.querySelector(`[data-warn="${gi}"]`).innerHTML = `<span style="color:var(--red)">Not sent: ${esc(x.message)}</span>`;
  }
  S.teamsLog.push(entry); saveTeamsLog();
  setTimeout(renderTeam, 100);
});

/* start-up */
setTimeout(tmPaint, 0);

document.addEventListener("click", (e) => {
  if (!e.target.closest || !e.target.closest("#tmToggle")) return;
  store.set("sh.tmOpen", !store.get("sh.tmOpen", false));
  if (S.view === "auto" && typeof renderAuto === "function") renderAuto();
});

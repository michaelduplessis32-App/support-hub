/* =====================================================================
   AHT Support Hub – Case workspace.
   Everything a consultant needs to work on a case without opening NetSuite or DevOps:
   Overview · Emails · Tasks & time · DevOps · Files · History.
   NetSuite changes go through the NetSuite connector (version 3) under the consultant's own
   NetSuite login and role. DevOps changes use the consultant's own DevOps token.
   In sample mode everything works on made-up data and nothing leaves the browser.
   ===================================================================== */
const NSCAP = { version: 0, actions: [], origin: "" };
window.addEventListener("message", (e) => {
  let host = ""; try { host = new URL(e.origin).hostname; } catch (x) { return; }
  if (!/(^|\.)netsuite\.com$/i.test(host)) return;
  const d = e.data;
  if (d && d.source === "aht-support-hub" && Array.isArray(d.columns)) { NSCAP.version = Number(d.version) || 1; NSCAP.actions = Array.isArray(d.actions) ? d.actions : []; NSCAP.origin = e.origin; if (W.open) wRender(); }
});
const nsLiveNow = () => S.demo || !!(S.nsWin && !S.nsWin.closed && S.nsLive);
const nsCan = (a) => S.demo || NSCAP.actions.includes(a);
/**
 * Log time inside a task on the case. NetSuite only lets a time entry go on an OPEN task, so a new task is made open,
 * the time goes in, and then the task is set to Completed (works with connector version 7 and 8).
 */
async function nsLogTime(p) {
  const finish = !p.taskId && p.done !== false;
  const r = await nsAct("logTime", { ...p, done: finish ? false : p.done });
  if (finish && r && r.taskId) {
    try { await nsAct("completeTask", { taskId: r.taskId }); }
    catch (e) { throw new Error(`The time is saved in a new task on the case, but the task couldn't be set to Completed: ${e.message}`); }
  }
  return r;
}
const WRITE_ACTIONS = ["setStatus", "setDevops", "addTask", "completeTask", "logTime", "sendEmail", "assignCase"];
/** One NetSuite action through the live connector window; a write that times out is retried once with the same ID (the connector runs it only once). */
/** A change made on a case from the Hub: My day and the counts show it straight away (hub2.js). */
function wTouched(action, params) {
  if (!WRITE_ACTIONS.includes(action) && !/^(setCategory|escalate|deescalate)$/.test(action)) return;
  const k = W.caseKey || (params && params.caseKey); if (!k || typeof hubCaseTouched !== "function") return;
  hubCaseTouched(k);
}
async function nsAct(action, params) {
  // a case put on a support consultant's name: tick NetSuite's Security check in the same save
  if (action === "assignCase" && params && params.email && typeof supportPeople === "function" && supportPeople().some((p) => lc(p.email) === lc(params.email))) params = { ...params, securityCheck: true };
  if (S.demo) { const r = await demoNs(action, params); wTouched(action, params); return r; }
  if (!nsLiveNow()) throw new Error("NetSuite isn't connected right now. Click Connect NetSuite at the top of this panel, then try again.");
  if (!nsCan(action)) throw new Error(NSCAP.version ? "Your NetSuite connector is an older version. Ask the NetSuite administrator to update it so you can do this from the Hub." : "NetSuite is still connecting. Try again in a moment.");
  const reqId = "w" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const timeout = action === "sendEmail" || action === "file" ? 60000 : 30000;
  try { const r = await nsRequest(action, params, timeout, reqId);
    // the consultant did something on the case from the Hub: that's their first response (for the response-time target)
    if (/^(sendEmail|addTask|logTime|setStatus|completeTask)$/.test(action) && typeof respMark === "function" && W.caseKey) respMark(W.caseKey);
    wTouched(action, params);
    return r; }
  catch (e) {
    if (e.message !== "timeout") {
      // the live connector (version 10) looks people up in NetSuite's employee list, which some roles can't search
      if (action === "assignCase" && /permission to access employee data/i.test(e.message || "")) throw new Error("Your NetSuite role can't look up employees, so NetSuite connector version 10 can't assign the case. Version 11 (waiting for the NetSuite administrator) lets you grab cases without it; until then, ask the administrator to give your role Lists › Employees (View), or set Assigned To in NetSuite.");
      throw e;
    }
    try { const r = await nsRequest(action, params, timeout, reqId);
    // the consultant did something on the case from the Hub: that's their first response (for the response-time target)
    if (/^(sendEmail|addTask|logTime|setStatus|completeTask)$/.test(action) && typeof respMark === "function" && W.caseKey) respMark(W.caseKey);
    wTouched(action, params);
    return r; }
    catch (e2) { throw new Error(e2.message === "timeout" ? (WRITE_ACTIONS.includes(action) ? "NetSuite didn't answer in time. Refresh this panel to check whether the change was made before trying again." : "NetSuite didn't answer in time. Try again.") : e2.message); }
  }
}

/* ---------- DevOps ---------- */
const DOF = {
  type: "System.WorkItemType", state: "System.State", reason: "System.Reason", assigned: "System.AssignedTo", iteration: "System.IterationPath", area: "System.AreaPath",
  priority: "Microsoft.VSTS.Common.Priority", severity: "Microsoft.VSTS.Common.Severity", tags: "System.Tags", created: "System.CreatedDate", createdBy: "System.CreatedBy",
  changed: "System.ChangedDate", start: "Microsoft.VSTS.Scheduling.StartDate", target: "Microsoft.VSTS.Scheduling.TargetDate", due: "Microsoft.VSTS.Scheduling.DueDate",
  original: "Microsoft.VSTS.Scheduling.OriginalEstimate", remaining: "Microsoft.VSTS.Scheduling.RemainingWork", completed: "Microsoft.VSTS.Scheduling.CompletedWork",
  effort: "Microsoft.VSTS.Scheduling.Effort", points: "Microsoft.VSTS.Scheduling.StoryPoints", desc: "System.Description", repro: "Microsoft.VSTS.TCM.ReproSteps", accept: "Microsoft.VSTS.Common.AcceptanceCriteria",
  title: "System.Title", project: "System.TeamProject",
};
const W_CACHE = { iter: {}, states: {}, types: {} };
async function doDetails(id) {
  if (S.demo) return demoDo(id);
  const w = await ado(`_apis/wit/workitems/${id}?$expand=all&api-version=${API}`);
  const f = w.fields || {}, project = f[DOF.project] || "";
  const out = { id, project, url: (w._links && w._links.html && w._links.html.href) || `https://dev.azure.com/${encodeURIComponent(S.org)}/${encodeURIComponent(project)}/_workitems/edit/${id}`, f, rev: w.rev,
    attachments: (w.relations || []).filter((r) => r.rel === "AttachedFile").map((r) => ({ url: r.url, name: (r.attributes && r.attributes.name) || "file", size: (r.attributes && r.attributes.resourceSize) || 0, date: r.attributes && r.attributes.resourceCreatedDate })),
    comments: [], iter: null, states: [] };
  const jobs = [];
  jobs.push(ado(`${encodeURIComponent(project)}/_apis/wit/workItems/${id}/comments?api-version=${COMMENTS_API}&$top=200&order=desc`).then((c) => { out.comments = c.comments || []; }).catch(() => { out.commentsErr = true; }));
  const ip = String(f[DOF.iteration] || "");
  if (ip.includes("\\")) {
    const k = ip;
    if (!W_CACHE.iter[k]) W_CACHE.iter[k] = ado(`${encodeURIComponent(project)}/_apis/wit/classificationnodes/Iterations/${ip.split("\\").slice(1).map(encodeURIComponent).join("/")}?api-version=${API}`).then((n) => (n && n.attributes) || {}).catch(() => ({}));
    jobs.push(W_CACHE.iter[k].then((a) => { out.iter = { path: ip, start: a.startDate || "", finish: a.finishDate || "" }; }));
  }
  const tk = project + "|" + f[DOF.type];
  if (!W_CACHE.states[tk]) W_CACHE.states[tk] = ado(`${encodeURIComponent(project)}/_apis/wit/workitemtypes/${encodeURIComponent(f[DOF.type])}/states?api-version=${API}`).then((s) => (s.value || []).filter((x) => !x.hidden).map((x) => ({ name: x.name, category: x.category }))).catch(() => []);
  jobs.push(W_CACHE.states[tk].then((s) => { out.states = s; }));
  await Promise.all(jobs);
  return out;
}
async function doPatch(id, ops) {
  if (typeof respMark === "function") respMark(null, id);      // they responded on the DevOps item
  if (typeof alSoon === "function") alSoon(true);              // the Hub changed DevOps: check the case descriptions for DevOps numbers again
  const r = S.demo ? demoDoPatch(id, ops) : await ado(`_apis/wit/workitems/${id}?api-version=${API}`, { method: "PATCH", headers: { "Content-Type": "application/json-patch+json" }, body: JSON.stringify(ops) });
  if (typeof hubDoTouched === "function") hubDoTouched(id, ops);           // My day follows straight away
  return r;
}
async function doComment(id, project, text, htmlIn) {
  if (typeof respMark === "function") respMark(null, id);
  const html = htmlIn || `<div>${esc(text).replace(/\r?\n/g, "<br>")}</div>`;
  if (S.demo) { const d = demoDo(id); d.comments.unshift({ id: Date.now(), text: html, createdDate: new Date().toISOString(), createdBy: { displayName: (S.me && S.me.name) || "You" } }); if (typeof hubDoTouched === "function") hubDoTouched(id, []); return {}; }
  const r = await ado(`${encodeURIComponent(project)}/_apis/wit/workItems/${id}/comments?api-version=${COMMENTS_API}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: html }) });
  if (typeof hubDoTouched === "function") hubDoTouched(id, []);
  return r;
}
async function doAttach(id, project, fileObj) {
  if (S.demo) { demoDo(id).attachments.push({ url: "", name: fileObj.name, size: fileObj.size, date: new Date().toISOString() }); return; }
  if (fileObj.size > 60 * 1024 * 1024) throw new Error("DevOps accepts files up to 60 MB.");
  const a = await ado(`${encodeURIComponent(project)}/_apis/wit/attachments?fileName=${encodeURIComponent(fileObj.name)}&api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: fileObj });
  await doPatch(id, [{ op: "add", path: "/relations/-", value: { rel: "AttachedFile", url: a.url, attributes: { comment: "Added from the AHT Support Hub" } } }]);
}
async function doTypes(project) {
  if (S.demo) return ["Support Request", "Bug", "Task", "User Story"];
  if (!W_CACHE.types[project]) W_CACHE.types[project] = ado(`${encodeURIComponent(project)}/_apis/wit/workitemtypes?api-version=${API}`).then((r) => {
    const names = (r.value || []).filter((t) => !t.isDisabled).map((t) => t.name);
    const pref = ["Support Request", "Support request", "Bug", "Task", "Issue", "User Story", "Product Backlog Item", "Requirement"];
    return pref.filter((n) => names.includes(n)).concat(names.filter((n) => !pref.includes(n) && !/^(Test |Shared |Code Review|Feedback|Epic|Feature)/.test(n)));
  }).catch(() => ["Bug", "Task"]);
  return W_CACHE.types[project];
}
async function doCreate({ project, type, title, description, priority, caseKey: ck }) {
  const field = crmFieldList()[0];
  const ops = [{ op: "add", path: "/fields/System.Title", value: title }, { op: "add", path: "/fields/System.Description", value: `<div>${esc(description).replace(/\r?\n/g, "<br>")}</div>` }];
  if (priority) ops.push({ op: "add", path: "/fields/Microsoft.VSTS.Common.Priority", value: Number(priority) });
  if (field && ck) ops.push({ op: "add", path: "/fields/" + field, value: String(ck) });
  ops.push({ op: "add", path: "/fields/System.Tags", value: "Support Hub" });
  if (S.demo) { const id = 2300 + Math.floor(Math.random() * 600); DEMO_W.do[id] = { id, project, url: "", f: { [DOF.title]: title, [DOF.type]: type, [DOF.state]: "New", [DOF.priority]: Number(priority) || 2, [DOF.desc]: ops[1].value, [DOF.created]: new Date().toISOString() }, comments: [], attachments: [], states: demoStates(), iter: null }; return { id }; }
  return ado(`${encodeURIComponent(project)}/_apis/wit/workitems/$${encodeURIComponent(type)}?api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/json-patch+json" }, body: JSON.stringify(ops) });
}
async function doDownload(url, name) {
  if (S.demo || !url) { saveBlob(new Blob([`Sample attachment "${name}" from the Support Hub sample data.`], { type: "text/plain" }), name.replace(/\.[^.]+$/, "") + ".txt"); return; }
  let res;
  try { res = await fetch(url + (url.includes("?") ? "&" : "?") + "download=true&api-version=" + API, { headers: { Authorization: await adoAuthHeader() } }); }
  catch (e) { throw new Error("The browser couldn't reach Azure DevOps."); }
  if (!res.ok) throw new Error(`DevOps didn't return the file (${res.status}).`);
  saveBlob(await res.blob(), name);
}
function saveBlob(blob, name) {
  const u = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = u; a.download = String(name || "file").replace(/[\\/:*?"<>|]/g, "_"); document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30000);
}
const b64ToBlob = (b64, type) => { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: type || "application/octet-stream" }); };
const fileToB64 = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(new Error("Couldn't read " + f.name)); r.readAsDataURL(f); });
const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round((n || 0) / 1024)) + " KB");

/* DevOps descriptions and comments are HTML: keep only safe formatting */
function cleanHtml(html) {
  const doc = new DOMParser().parseFromString(`<div>${html || ""}</div>`, "text/html");
  const root = doc.body.firstChild;
  if (!root) return "";
  const ALLOW = new Set(["P", "BR", "DIV", "SPAN", "B", "STRONG", "I", "EM", "U", "S", "UL", "OL", "LI", "CODE", "PRE", "BLOCKQUOTE", "H1", "H2", "H3", "H4", "H5", "TABLE", "THEAD", "TBODY", "TR", "TD", "TH", "A", "IMG", "HR"]);
  const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "LINK", "META", "FORM", "INPUT", "BUTTON", "TEXTAREA", "SELECT", "SVG", "MATH", "TEMPLATE", "NOSCRIPT"]);
  const walk = (n) => {
    [...n.childNodes].forEach((c) => {
      if (c.nodeType === 3) return;
      if (c.nodeType !== 1) { c.remove(); return; }
      if (DROP.has(c.tagName)) { c.remove(); return; }
      if (!ALLOW.has(c.tagName)) { walk(c); c.replaceWith(...c.childNodes); return; }
      const href = c.getAttribute("href"), src = c.getAttribute("src"), alt = c.getAttribute("alt");
      [...c.attributes].forEach((a) => c.removeAttribute(a.name));
      if (c.tagName === "A" && href && /^https:\/\/[^\s"'<>]+$/i.test(href)) { c.setAttribute("href", href); c.setAttribute("target", "_blank"); c.setAttribute("rel", "noopener noreferrer"); }
      if (c.tagName === "IMG") {
        const b = doc.createElement("button"); b.type = "button"; b.className = "linkbtn wimg"; b.textContent = "🖼 " + (alt || "Picture");
        if (src && /^https:\/\/dev\.azure\.com\/[^\s"'<>]+$/i.test(src)) b.setAttribute("data-w-doimg", src);
        c.replaceWith(b); return;
      }
      walk(c);
    });
  };
  walk(root);
  return root.innerHTML;
}

/* ---------- the workspace ---------- */
const W = { open: false, seq: 0, caseKey: null, ids: [], doSel: null, tab: "overview", ns: null, nsErr: "", nsLoading: false, dos: {}, doErr: {}, doLoading: {}, hist: null, histNotes: [], f: {}, busy: {}, msg: {}, showAll: {} };
const W_TABS = [["overview", "Overview"], ["emails", "Emails"], ["work", "Tasks & time"], ["devops", "DevOps"], ["client", "Client's tickets"], ["files", "Files"], ["history", "History"]];
function openWork({ caseKey: k, devopsId, tab } = {}) {
  hubPrepare();
  let ck = k ? String(k) : null, ids = [];
  if (ck) ids = devopsOfCase(ck);
  else if (devopsId) { const ks = casesOfDevops(Number(devopsId)); if (ks.length) ck = ks[0]; ids = [...new Set([Number(devopsId), ...(ck ? devopsOfCase(ck) : [])])]; }
  if (typeof AI !== "undefined") { AI.out = null; AI.err = ""; AI.undo = null; }
  if (typeof CE !== "undefined") { CE.subs = null; CE.subsFor = ""; CE.res = null; }   // nothing of the last case's category choice carries over
  Object.assign(W, { histLoading: false, open: true, seq: W.seq + 1, caseKey: ck, ids: ids.map(Number), doSel: devopsId ? Number(devopsId) : ids[0] ? Number(ids[0]) : null, tab: tab || (ck ? "overview" : "devops"), ns: null, nsErr: "", nsLoading: false, dos: {}, doErr: {}, doLoading: {}, hist: null, histNotes: [], f: {}, busy: {}, msg: {}, showAll: {} });
  if (!ck && W.tab === "overview") W.tab = "devops";
  wRender();
  if (!$("work").open) $("work").showModal();
  wLoadAll();
}
const wCase = () => (W.caseKey ? caseInfo(W.caseKey) : null);
const wNsId = () => { const c = wCase(); return c ? c.nsId || (S.demo ? "d" + c.key : "") : ""; };
function wLoadAll() { const seq = W.seq; Promise.all([wLoadNs(), ...W.ids.map((id) => wLoadDo(id))]).then(() => { if (seq === W.seq && !W.hist) wLoadHistory(); }); }
async function wLoadNs() {
  const seq = W.seq, id = wNsId();
  if (!W.caseKey || !id) return;
  if (!nsLiveNow() || !nsCan("case")) { wRender(); return; }
  W.nsLoading = true; wRender();
  try {
    const d = await nsAct("case", { caseId: id }); if (seq !== W.seq) return; wEnrichMsgs(d); W.ns = d; W.nsErr = ""; if (d && d.case && typeof hubCaseFromNs === "function") hubCaseFromNs(W.caseKey, d.case); if (typeof callRemember === "function") callRemember(d); if (typeof wAutoMention === "function") setTimeout(() => { if (seq === W.seq) wAutoMention().catch(() => {}); }, 0); try { caseMailRemember(W.caseKey, d); } catch (e) { /* only a help */ }
    // the description names a DevOps number? keep it for the link check (autolink.js)
    if (d && d.case && typeof alDescSet === "function" && W.caseKey) { const ci = caseInfo(W.caseKey); const had = (alDescs()[W.caseKey] || {}).text; alDescSet(W.caseKey, d.case.description || "", ci && ci.modified ? ci.modified.toISOString() : ""); if ((d.case.description || "") !== (had || "")) { hubPrepare(); alSoon(); } }
  }
  catch (e) { if (seq !== W.seq) return; W.nsErr = e.message; }
  W.nsLoading = false; wRender();
}
async function wLoadDo(id) {
  const seq = W.seq;
  W.doLoading[id] = true; wRender();
  try { const d = await doDetails(id); if (seq !== W.seq) return; W.dos[id] = d; delete W.doErr[id]; }
  catch (e) { if (seq !== W.seq) return; W.doErr[id] = e.message; }
  W.doLoading[id] = false; wRender();
}
async function wLoadHistory() {
  if (W.histLoading) return;
  W.histLoading = true;
  const seq = W.seq, ci = wCase(), events = [], notes = [];
  if (S.demo) events.push(...demoTimeline(ci, W.ids.map(doById).filter(Boolean)));
  else {
    await Promise.all(W.ids.slice(0, 5).map(async (id) => {
      try {
        const u = await ado(`_apis/wit/workItems/${id}/updates?api-version=${API}`);
        (u.value || []).forEach((v) => {
          const f = v.fields || {}, at = (f["System.ChangedDate"] && f["System.ChangedDate"].newValue) || v.revisedDate, by = v.revisedBy ? v.revisedBy.displayName : "";
          if (f["System.State"] && f["System.State"].newValue) events.push({ at, source: "DevOps", ref: id, kind: "state", text: `${f["System.State"].oldValue ? `${f["System.State"].oldValue} → ` : "Created as "}${f["System.State"].newValue}${by ? ` (${by})` : ""}` });
          if (f["System.AssignedTo"] && f["System.AssignedTo"].newValue) events.push({ at, source: "DevOps", ref: id, kind: "assigned", text: `Assigned to ${f["System.AssignedTo"].newValue.displayName || f["System.AssignedTo"].newValue}${by ? ` by ${by}` : ""}` });
        });
      } catch (x) { notes.push(`DevOps ${id} history couldn't be read.`); }
      const d = W.dos[id];
      (d ? d.comments : []).forEach((m) => events.push({ at: m.createdDate, source: "DevOps", ref: id, kind: "comment", text: `${m.createdBy ? m.createdBy.displayName + ": " : ""}${fieldValue(m.text).replace(/\s+/g, " ").slice(0, 220)}` }));
    }));
    if (ci && ci.nsId && nsLiveNow()) {
      try {
        const h = await nsRequest("caseHistory", { caseId: ci.nsId });
        (h.changes || []).filter((n) => n.date).forEach((n) => events.push({ at: n.date, source: "NetSuite", kind: "status", text: `${n.field}: ${n.from ? n.from + " → " : ""}${n.to}${n.by ? ` (${n.by})` : ""}` }));
      } catch (x) { notes.push("Status changes from NetSuite couldn't be read."); }
    }
  }
  ((W.ns && W.ns.messages) || []).forEach((m) => events.push({ at: m.date, source: "NetSuite", kind: m.incoming ? "message-in" : "message-out", text: `${m.incoming ? "Email from " : "Email by "}${m.author || "?"}: ${m.subject || ""}` }));
  W.histLoading = false;
  if (seq !== W.seq) return;
  W.hist = events; W.histNotes = notes; wRender();
}

/* small view helpers */
/** Quick time buttons, used in the case panel and on My day. Any other time can be typed. */
const TIME_CHIPS = [["3min", 3], ["6min", 6], ["9min", 9], ["12min", 12], ["15min", 15], ["18min", 18], ["21min", 21], ["24min", 24], ["27min", 27], ["30min", 30], ["45min", 45], ["1h", 60], ["1h15min", 75], ["1h30min", 90], ["2h", 120]];
/** Time spent is always shown as h:mm, e.g. 0:03, 1:15. */
const fmtHM = (m) => { m = Math.max(0, Math.round(Number(m) || 0)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
const wf = (k, d = "") => (W.f[k] !== undefined ? W.f[k] : d);
const wBusy = (k) => !!W.busy[k];
/* ---------- reassigning: the case to a consultant, a DevOps item to anyone in DevOps ---------- */
/** People to hand a DevOps item to: the Hub's team plus everyone seen in DevOps (developers too). */
function wDoPeople() {
  if (typeof mnCollect === "function") mnCollect();
  const m = new Map();
  people().filter((p) => p.active !== false && p.email).forEach((p) => m.set(lc(p.email), { name: p.name || p.email, email: lc(p.email) }));
  if (typeof MENTION !== "undefined") MENTION.dir.forEach((p) => { if (p.email && /@/.test(p.email) && !m.has(p.email)) m.set(p.email, { name: p.name, email: p.email }); });
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
}
const wResolvePerson = (v, list) => { const s = lc(String(v || "").trim()); if (!s) return null; return list.find((p) => p.email === s || lc(p.name) === s || lc(`${p.name} <${p.email}>`) === s) || (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? { name: s, email: s } : null); };
const wTeamsTick = (k) => (typeof msSignedIn === "function" && msSignedIn() ? `<label class="wcheck" style="font-size:13px"><input type="checkbox" data-wf="${k}" ${wf(k, "1") ? "checked" : ""}> Let them know in Teams</label>` : "");
async function wTellReassigned(email, what, ref) {
  if (!email || typeof msSignedIn !== "function" || !msSignedIn() || (S.me && lc(email) === lc(S.me.email))) return;
  try { await teamsSendTo(email, `<p>Hi, ${esc((S.me && S.me.name) || "a colleague")} has passed ${esc(what)} to you in the AHT Support Hub.</p><p><b>${ref}</b></p>`); } catch (e) { /* the reassignment itself worked */ }
}
/* ---------- email: who to send to, and how to greet them ---------- */
document.addEventListener("keydown", (e) => {
  const t = e.target; if (!t || !t.dataset || !t.dataset.rcptType) return;
  if (e.key === "Enter" || e.key === "," || e.key === ";" || e.key === "Tab") { if (t.value.trim()) { e.preventDefault(); const k = t.dataset.rcptType; if (wRcptAdd(k, t.value)) { wRender(); const n = document.getElementById("rc-" + k); if (n) n.focus(); } } }
  else if (e.key === "Backspace" && !t.value) { const k = t.dataset.rcptType, cur = wAddrs(wf(k)); if (cur.length) { cur.pop(); W.f[k] = cur.join(", "); wRender(); const n = document.getElementById("rc-" + k); if (n) n.focus(); } }
});
const MAIL_RE = /[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const GENERIC_BOX = /^(info|office|admin|accounts?|finance|support|help|helpdesk|it|sales|reception|enquiries|inquiries|noreply|no-reply|mail|hello|contact|billing|payroll|hr)$/i;
/** Our own addresses never go to the client lists: the team's domains and NetSuite's case-capture addresses. */
function wInternal(email) {
  const e = lc(email); if (!e) return true;
  if (/netsuite\.com$/.test(e)) return true;
  const doms = new Set(people().map((p) => lc(String(p.email || "").split("@")[1] || "")).concat(S.me && S.me.email ? [lc(S.me.email.split("@")[1])] : []).filter((d) => d && !/^(gmail|outlook|hotmail|yahoo|icloud)\./.test(d)));
  return doms.has(e.split("@")[1]) || (S.me && lc(S.me.email) === e) || e === "support@aht.co.za";
}
const wAddrs = (s) => [...new Set((String(s || "").match(MAIL_RE) || []).map(lc))];
/**
 * NetSuite doesn't always give the sender's email address on an email (only their name). Fill it in from:
 * the client's contacts (by name), the case's contact / company / email, or the sender's own signature in the message.
 * Every other address written in the emails (signatures, quoted "From:" / "Cc:" lines) is kept for the address book.
 */
function wEnrichMsgs(d) {
  if (!d || !Array.isArray(d.messages)) return;
  const n = d.case || {}, byName = new Map();
  const nm = (s) => lc(String(s || "").replace(/["']/g, "").replace(/\s+/g, " ").trim());
  (d.contacts || []).forEach((c) => { if (c.email && c.name) byName.set(nm(c.name), lc(c.email)); });
  if (n.contactText && n.contactEmail) byName.set(nm(n.contactText), lc(n.contactEmail));
  if (n.companyText && n.companyEmail) byName.set(nm(n.companyText), lc(n.companyEmail));
  const QUOTE = /^(>|-{2,}\s*original message|_{5,}|from:\s|on .{6,80} wrote:|sent from my )/im;
  const found = new Map();                                                // email -> name, from the text of the emails
  d.messages.forEach((m) => {
    const body = String(m.body || "");
    // "Name <email>" anywhere (quoted headers, signatures)
    body.replace(/(?:^|[:\s,;])"?([A-Za-z][A-Za-z .'-]{1,60}?)"?\s*[<\[]\s*([A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,})\s*[>\]]/gi, (_x, name, e) => { if (!found.has(lc(e)) || !found.get(lc(e))) found.set(lc(e), name.trim()); return _x; });
    (body.match(MAIL_RE) || []).forEach((e) => { if (!found.has(lc(e))) found.set(lc(e), ""); });
    if (m.authorEmail) return;
    m.authorEmail = byName.get(nm(m.author)) || "";
    if (!m.authorEmail && m.incoming !== false) {
      // their own signature: the first outside address above the quoted part of the email
      const own = body.split(QUOTE)[0], sig = (own.match(MAIL_RE) || []).map(lc).find((e) => !wInternal(e));
      m.authorEmail = sig || (m.incoming && n.email && !wInternal(n.email) ? lc(n.email) : "");
      if (m.authorEmail) m.authorGuessed = true;
    }
  });
  d.textAddrs = [...found.entries()].filter(([e]) => !wInternal(e)).map(([email, name]) => ({ email, name }));
}
/** Everyone the consultant may want to email: the email trail and the client's contacts in NetSuite. */
function wAddressBook() {
  const n = W.ns && W.ns.case, book = new Map();
  const add = (email, name, src) => { const e = lc(email); if (!e || wInternal(e)) return; const x = book.get(e) || { email: e, name: "", src: new Set() }; if (name && !x.name && !/^\S+@\S+$/.test(name)) x.name = name; x.src.add(src); book.set(e, x); };
  ((W.ns && W.ns.messages) || []).forEach((m) => { add(m.authorEmail, m.author, "trail"); wAddrs(m.to).forEach((e) => add(e, "", "trail")); wAddrs(m.cc).forEach((e) => add(e, "", "trail")); });
  ((W.ns && W.ns.textAddrs) || []).forEach((x) => add(x.email, x.name, "trail"));
  if (n) { add(n.contactEmail, n.contactText, "contact"); add(n.email, "", "case"); add(n.companyEmail, n.companyText, "customer"); }
  ((W.ns && W.ns.contacts) || []).forEach((c) => add(c.email, c.name, "contact"));
  return [...book.values()];
}
const wLastIn = () => ((W.ns && W.ns.messages) || []).slice().sort((a, b) => new Date(b.date) - new Date(a.date)).find((m) => m.incoming || (m.incoming === null && m.authorEmail && !wInternal(m.authorEmail)));
/** Reply to whoever sent the last email; copy everyone else who was on it. */
function wReplyDefaults() {
  const n = (W.ns && W.ns.case) || {}, last = wLastIn();
  let to = [];
  if (last && last.authorEmail && !wInternal(last.authorEmail)) to = [lc(last.authorEmail)];
  else if (n.contactEmail || n.email || n.companyEmail) to = [lc(n.contactEmail || n.email || n.companyEmail)];
  const cc = last ? wAddrs(`${last.to || ""}, ${last.cc || ""}`).filter((e) => !wInternal(e) && !to.includes(e)) : [];
  return { to, cc, last };
}
/** First name of the person we're answering: their name on the last email, else their contact record, else their address. */
function wGreetName() {
  const n = (W.ns && W.ns.case) || {}, last = wLastIn();
  const person = (s) => { s = String(s || "").trim(); return s && !/[\d_@]/.test(s) && s.split(/\s+/).length <= 4 && lc(s) !== lc(n.companyText || "") ? s.split(/\s+/)[0] : ""; };
  if (last) {
    const a = person(last.author); if (a) return a;
    const c = ((W.ns && W.ns.contacts) || []).find((x) => lc(x.email) === lc(last.authorEmail)); if (c && person(c.name)) return person(c.name);
    if (lc(n.contactEmail) === lc(last.authorEmail) && person(n.contactText)) return person(n.contactText);
    const local = lc(last.authorEmail || "").split("@")[0].split(/[._-]/)[0];
    if (local && !GENERIC_BOX.test(local) && /^[a-z]{2,}$/.test(local)) return local[0].toUpperCase() + local.slice(1);
    return "";
  }
  return person(n.contactText);
}
function wRcptField(k, label) {
  const list = wAddrs(wf(k)), book = wAddressBook(), name = (e) => (book.find((b) => b.email === e) || {}).name;
  const left = book.filter((b) => !list.includes(b.email));
  const trail = left.filter((b) => b.src.has("trail")), contacts = left.filter((b) => !b.src.has("trail"));
  const opt = (b) => `<option value="${esc(b.email)}">${esc(b.name ? `${b.name} <${b.email}>` : b.email)}</option>`;
  return `<div class="field"><span>${label}</span><div class="rcpt" data-rcpt="${k}">
    ${list.map((e) => `<span class="rchip" title="${esc(e)}">${esc(name(e) ? `${name(e)} <${e}>` : e)}<button type="button" data-w="rmRcpt" data-k="${k}" data-v="${esc(e)}" aria-label="Remove ${esc(e)}">✕</button></span>`).join("")}
    <label class="sr" for="rc-${k}">Add someone to ${label}</label><input class="rcin" id="rc-${k}" data-rcpt-type="${k}" placeholder="${list.length ? "Add…" : "Type an email address"}" autocomplete="off">
    ${left.length ? `<select class="inp small rcsel" data-rcpt-add="${k}" aria-label="Add from the email trail or the client's contacts"><option value="">+ Add from the case…</option>${trail.length ? `<optgroup label="In the email trail">${trail.map(opt).join("")}</optgroup>` : ""}${contacts.length ? `<optgroup label="Client contacts in NetSuite">${contacts.map(opt).join("")}</optgroup>` : ""}</select>` : ""}
  </div></div>`;
}
/** Others from the email trail (senders, To/Cc, signatures and quoted emails) who aren't on this email yet: one click adds them. */
function wRcptSuggest() {
  const on = new Set([...wAddrs(wf("eTo")), ...wAddrs(wf("eCc"))]);
  const left = wAddressBook().filter((b) => !on.has(b.email)).sort((a, b) => (b.src.has("trail") - a.src.has("trail")) || (b.src.has("contact") - a.src.has("contact")));
  if (!left.length) return "";
  const k = wAddrs(wf("eTo")).length ? "eCc" : "eTo";
  return `<div class="rsugg"><span class="muted">Also on this case:</span> ${left.slice(0, 10).map((b) => `<button type="button" class="chip" data-w="rcptSugg" data-k="${k}" data-v="${esc(b.email)}" title="${esc([b.email, b.src.has("trail") ? "in the email trail" : "", b.src.has("contact") ? "client contact" : "", b.src.has("case") ? "the case's email" : ""].filter(Boolean).join(" · "))}">+ ${esc(b.name || b.email)}</button>`).join("")}${left.length > 10 ? `<span class="muted">and ${left.length - 10} more in the list above</span>` : ""}
    <span class="muted" style="display:block;font-size:12px">Click to add to ${k === "eTo" ? "To" : "Cc"}.</span></div>`;
}
function wRcptAdd(k, v) {
  const add = wAddrs(v); if (!add.length) return false;
  const cur = wAddrs(wf(k)); add.forEach((e) => { if (!cur.includes(e)) cur.push(e); });
  W.f[k] = cur.join(", "); return true;
}
const wMsg = (k) => (W.msg[k] && W.msg[k].text ? `<div class="wmsg ${W.msg[k].ok ? "ok" : "err"}" role="status">${esc(W.msg[k].text)}</div>` : "");
const dateIso = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const dfmt = (d) => (d ? new Date(d).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) : "—");
const facts = (rows) => `<dl class="wfacts">${rows.filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== "").map(([k, v, raw]) => `<dt>${esc(k)}</dt><dd>${raw ? v : esc(v)}</dd>`).join("")}</dl>`;
const nsBanner = () => {
  if (!W.caseKey || S.demo) return "";
  if (!S.nsUrl) return `<div class="banner warn">The NetSuite connector isn't set up, so you can't change the case from here yet. An administrator can set it up under Settings. Until then, use <b>Open CRM case</b>.</div>`;
  if (!wCase() || !wCase().nsId) return `<div class="banner warn">The Hub doesn't know this case's NetSuite ID yet (it comes with the next NetSuite update). Use <b>Open CRM case</b> for now.</div>`;
  if (!nsLiveNow()) return `<div class="banner warn">NetSuite isn't connected right now, so changes can't be saved. <button class="btn small" type="button" id="wConnectNs">Connect NetSuite</button> <span class="muted">(a small NetSuite window opens. You can minimise it.)</span></div>`;
  if (NSCAP.version && NSCAP.version < 3) return `<div class="banner warn">Your NetSuite connector is an older version, so emails, tasks, time and status changes can't be done here yet. Ask the NetSuite administrator to update it (see the Hub's README › Updating the NetSuite connector). Until then, use <b>Open CRM case</b>.</div>`;
  if (!NSCAP.version) return `<div class="banner info">Connecting to NetSuite…</div>`;
  if (W.nsErr) return `<div class="banner err">NetSuite: ${esc(W.nsErr)} <button class="btn2 small" type="button" data-w="reloadNs">Try again</button></div>`;
  return "";
};
const nsReady = () => !!W.ns && (S.demo || (nsLiveNow() && nsCan("case")));
const disabledIfNs = () => (nsReady() ? "" : "disabled");

function wRender() {
  if (!W.open) return;
  const ci = wCase(), dos = W.ids.map(doById);
  const n = W.ns && W.ns.case;
  $("wKind").innerHTML = ci ? `<span class="kind case">Case</span> ${esc(ci.key)}${ci.client ? ` · ${esc(ci.client)}` : ""}` : `<span class="kind do">DevOps</span> ${esc(W.doSel || "")}`;
  const d0 = W.doSel ? W.dos[W.doSel] : null;
  $("wH").textContent = ci ? (n ? n.title : ci.subject) || "(no subject)" : d0 ? d0.f[DOF.title] : (doById(W.doSel) || {}).title || `DevOps ${W.doSel}`;
  const st = ci ? (n ? n.statusText : ci.status) : d0 ? d0.f[DOF.state] : (doById(W.doSel) || {}).state;
  const doOwners = W.ids.map((id) => { const dd = W.dos[id]; const w = (dd && dd.f[DOF.assigned] && (dd.f[DOF.assigned].displayName || dd.f[DOF.assigned])) || doOwner(id); return w ? `DevOps ${id}: ${w}` : ""; }).filter(Boolean);
  $("wMeta").innerHTML = [st ? `<span class="pill ${/closed|done|resolved|removed/i.test(st) ? "ok" : "warn"}">${esc(st)}</span>` : "", ci ? `Case with <b>${esc((n ? n.assignedText : ci.assigned) || "nobody")}</b>` : "", ...doOwners.map((x) => esc(x)), ci && ci.product ? esc(ci.product) : ""].filter(Boolean).join(" · ");
  const links = [
    // Open CRM case: also when a DevOps item is opened and its case isn't in the Hub's list (closed, or not in the saved search)
    ...(() => { const k = ci ? ci.key : W.caseKey || (() => { const d = W.ids.map(doById).find((x) => x && x.crm); return d ? caseKey(d.crm) : ""; })(); const u = k ? caseUrl(ci || { key: k }) : "";
      return k ? [`<button class="btn2 small" type="button" data-open="${esc(u)}" ${u ? "" : 'disabled title="Connect NetSuite under Settings first"'}>Open CRM case ${esc(k)}</button>`] : []; })(),
    ...W.ids.map((id) => { const d = doById(id), dd = W.dos[id]; return `<button class="btn2 small" type="button" data-open="${esc((dd && dd.url) || (d && d.url) || `https://dev.azure.com/${encodeURIComponent(S.org)}/_workitems/edit/${id}`)}">Open DevOps ${id}</button>`; }),
    `<button class="btn2 small" type="button" data-sched-new data-case="${ci ? esc(ci.key) : ""}" data-do="${!ci && W.doSel ? W.doSel : ""}" data-client="${esc((ci && ci.client) || "")}">Schedule a follow-up</button>`,
    `<button class="btn2 small" type="button" data-w="refresh" title="Load everything again">Refresh</button>`,
    `<button class="btn2 small" type="button" data-w-max title="Use the whole screen">Maximise</button>`,
  ];
  $("wLinks").innerHTML = links.join("");
  const tabs = W_TABS.filter(([k]) => (ci || !["emails", "work"].includes(k)) && (k !== "client" || !!wClientName()));
  const count = { emails: W.ns ? W.ns.messages.length : null, work: W.ns ? W.ns.tasks.filter((t) => !/COMPLETE/i.test(t.status)).length : null, devops: W.ids.length, client: wClientCount() || null, files: wFiles().length || null };
  $("wTabs").innerHTML = tabs.map(([k, l]) => `<button type="button" role="tab" class="wtab" data-wtab="${k}" aria-selected="${W.tab === k}">${l}${count[k] ? ` <span class="wcount">${count[k]}</span>` : ""}</button>`).join("");
  const body = { overview: wOverview, emails: wEmails, work: wWork, devops: wDevops, client: wClientTab, files: wFilesTab, history: wHistory }[W.tab] || wOverview;
  const active = document.activeElement && $("wBody").contains(document.activeElement) ? document.activeElement : null;
  const keep = active && active.dataset ? (active.dataset.wf || active.id) : null, pos = active && "selectionStart" in active ? active.selectionStart : null;
  $("wBody").innerHTML = nsBanner() + (typeof wExclBar === "function" && (W.tab === "overview" || (!W.caseKey && W.tab === "devops")) ? wExclBar() : "") + body();
  if (keep) { const el = $("wBody").querySelector(`[data-wf="${keep}"]`) || document.getElementById(keep); if (el) { el.focus(); try { if (pos !== null) el.setSelectionRange(pos, pos); } catch (e) { /* not a text box */ } } }
  if (typeof wLoadPics === "function") wLoadPics();
  if (typeof wMaxApply === "function") wMaxApply();
}

/* ---------- Client's tickets: every CRM case and DevOps item of this client, what's linked, and where each sits ---------- */
function wClientName() {
  const ci = wCase(); if (ci && ci.client) return ci.client;
  const d = W.ids.map(doById).find((x) => x && x.client); return d ? d.client : "";
}
const sameClient = (a, b) => { const x = lc(a), y = lc(b); if (!x || !y) return false; if (x === y) return true;
  const num = (z) => (z.match(/^[a-z]?\d{4,}/) || [""])[0];                                   // customer number at the start (e.g. N189288)
  if (num(x) && num(x) === num(y)) return true;
  const strip = (z) => z.replace(/^[a-z]?\d{4,}\s*/, "").replace(/\b(pty|ltd|inc|cc|\(pty\))\b|[().,]/g, " ").replace(/\s+/g, " ").trim();
  const sx = strip(x), sy = strip(y); return sx.length > 4 && sy.length > 4 && (sx === sy || sx.includes(sy) || sy.includes(sx)); };
/** Open CRM cases + open DevOps items of the client: worked out once per ticket opened (for the number on the tab). */
function wClientCount() {
  if (W.clientCnt && W.clientCnt.seq === W.seq) return W.clientCnt.n;
  let n = 0; try { const X = wClientData(); n = X ? X.cases.filter((c) => !c.closed).length + X.dos.filter((i) => !isDoClosed(i)).length : 0; } catch (e) { n = 0; }
  W.clientCnt = { seq: W.seq, n }; return n;
}
function wClientData() {
  const name = wClientName(); if (!name) return null;
  const d = tabCrm(), keys = new Set();
  if (d) Object.keys(d.rows).forEach((k) => { if (sameClient(d.rows[k].client, name)) keys.add(k); });
  const dos = new Map();
  devopsAll().forEach((i) => { if (sameClient(i.client, name)) dos.set(i.id, i); });
  [...keys].forEach((k) => devopsOfCase(k).forEach((id) => { const it = doById(id); if (it) dos.set(it.id, it); }));
  dos.forEach((i) => { const ks = refsOf({ devopsId: i.id }).cases; ks.forEach((k) => { if (d && d.rows[k]) keys.add(k); }); });
  const cases = [...keys].map(caseInfo).filter(Boolean);
  return { name, cases, dos: [...dos.values()] };
}
function wClientTab() {
  const X = wClientData();
  if (!X) return `<div class="muted">The client isn't known for this ticket.</div>`;
  const showClosed = !!W.f.clClosed;
  const cases = X.cases.filter((c) => showClosed || !c.closed).sort((a, b) => (a.closed - b.closed) || String(b.created || "").localeCompare(String(a.created || "")));
  const dos = X.dos.filter((i) => showClosed || !isDoClosed(i)).sort((a, b) => (isDoClosed(a) - isDoClosed(b)) || String(b.created || "").localeCompare(String(a.created || "")));
  const here = (k, id) => (k && String(k) === String(W.caseKey)) || (id && W.ids.includes(Number(id)));
  const sup = typeof supportPeople === "function" ? supportPeople() : people();
  const caseSits = (c) => { const ds = devopsOfCase(c.key).map(doById).filter(Boolean), open = ds.filter((x) => !isDoClosed(x));
    if (c.closed) return { t: "Closed", cls: "ok" };
    if (typeof isUnassignedOwner === "function" && isUnassignedOwner(c.assigned)) return { t: `Not assigned yet${c.assigned ? " (" + c.assigned + ")" : ""}`, cls: "bad" };
    if (open.length && open.every((x) => !doWithUs(x))) return { t: "With development", cls: "dev" };
    if (ds.length && !open.length) return { t: "DevOps done: case to close", cls: "warn" };
    return { t: "Active support", cls: "sup" }; };
  const doSits = (i) => isDoClosed(i) ? { t: "Closed", cls: "ok" } : doWithUs(i) ? { t: "With support", cls: "sup" } : { t: i.assignedName ? "With development" : "Not assigned yet", cls: i.assignedName ? "dev" : "bad" };
  const pill = (x) => `<span class="clsit clsit-${x.cls}">${esc(x.t)}</span>`;
  const openBtns = (inHub, ext, extLabel) => `<span class="clbtns"><button type="button" class="btn2 small" ${inHub}>Open here</button>${ext ? `<button type="button" class="btn2 small" data-open="${esc(ext)}">${extLabel}</button>` : ""}</span>`;
  const dates = (a, aL, b, bL) => [a ? `${aL} ${esc(dfmt(a))}` : "", b ? `${bL} ${esc(ago(new Date(b)))}` : ""].filter(Boolean).join("<br>") || "–";
  return `<section class="wcard"><h3>All tickets for ${esc(X.name)}</h3>
    <div class="wrow" style="flex-wrap:wrap;gap:12px;align-items:center"><span class="muted">${plural(X.cases.filter((c) => !c.closed).length, "open CRM case")} · ${plural(X.dos.filter((i) => !isDoClosed(i)).length, "open DevOps item")}</span>
      <label class="wcheck" style="font-size:13px"><input type="checkbox" data-wf="clClosed" ${showClosed ? "checked" : ""}> Show closed ones too</label></div>
    <div class="help" style="margin-top:0">Every CRM case and DevOps item the Hub knows for this client, with what's linked to what and where each one sits. <b>Open here</b> opens it in the Hub; the other button opens it in NetSuite or DevOps. This ticket is marked <b>You're here</b>.</div>
  </section>
  <section class="wcard"><h3>CRM cases <span class="wcount">${cases.length}</span></h3>
    ${cases.length ? `<div class="tablebox" style="overflow-x:visible"><table class="cltable"><thead><tr><th>Case</th><th>Where it sits</th><th>Linked DevOps</th><th>Dates</th></tr></thead><tbody>
      ${cases.map((c) => { const ds = devopsOfCase(c.key).map(Number), sit = caseSits(c), unas = sit.cls === "bad";
        return `<tr class="${here(c.key) ? "here" : ""}"><td><b>CRM ${esc(c.key)}</b>${here(c.key) ? ' <span class="pill">You\'re here</span>' : ""}<span class="clsub">${esc(c.subject || "")}</span><span class="muted clsub">${[c.status, c.product, c.category].filter(Boolean).map(esc).join(" · ")}</span>${openBtns(`data-wcl-case="${esc(c.key)}"`, caseUrl(c), "Open CRM")}</td>
          <td>${pill(sit)}${!unas && c.assigned ? `<span class="clsub">with <b>${esc(c.assigned)}</b></span>` : ""}</td>
          <td>${ds.length ? ds.map((id) => { const it = doById(id); return `<button type="button" class="linkbtn" data-wcl-do="${id}">DevOps ${id}</button>${it ? ` <span class="muted">${esc(it.state || "")}${it.assignedName ? ", " + esc(it.assignedName) : ""}</span>` : ""}`; }).join("<br>") : '<span class="muted">None</span>'}</td>
          <td class="muted">${dates(c.created, "logged", c.modified, "updated")}</td></tr>`; }).join("")}
    </tbody></table></div>` : `<div class="muted">${showClosed ? "No CRM cases for this client in the Hub." : "No open CRM cases. Tick <b>Show closed ones too</b> to see the rest."}</div>`}
  </section>
  <section class="wcard"><h3>DevOps items <span class="wcount">${dos.length}</span></h3>
    ${dos.length ? `<div class="tablebox" style="overflow-x:visible"><table class="cltable"><thead><tr><th>DevOps</th><th>Where it sits</th><th>Linked CRM case</th><th>Dates</th></tr></thead><tbody>
      ${dos.map((i) => { const ks = refsOf({ devopsId: i.id }).cases;
        return `<tr class="${here(null, i.id) ? "here" : ""}"><td><b>DevOps ${i.id}</b>${here(null, i.id) ? ' <span class="pill">You\'re here</span>' : ""}<span class="clsub">${esc(i.title || "")}</span><span class="muted clsub">${[i.state, i.type, isOver(i) ? "past due" : ""].filter(Boolean).map(esc).join(" · ")}</span>${openBtns(`data-wcl-do="${i.id}"`, i.url || `https://dev.azure.com/${encodeURIComponent(S.org || "")}/_workitems/edit/${i.id}`, "Open DevOps")}</td>
          <td>${pill(doSits(i))}${i.assignedName ? `<span class="clsub">with <b>${esc(i.assignedName)}</b></span>` : ""}</td>
          <td>${ks.length ? ks.map((k) => { const c = caseInfo(k); return `<button type="button" class="linkbtn" data-wcl-case="${esc(k)}">CRM ${esc(k)}</button>${c ? ` <span class="muted">${esc(c.status || "")}${c.assigned ? ", " + esc(c.assigned) : ""}</span>` : ""}`; }).join("<br>") : '<span class="muted">None</span>'}</td>
          <td class="muted">${dates(i.created, "created", i.changed, "changed")}</td></tr>`; }).join("")}
    </tbody></table></div>` : `<div class="muted">${showClosed ? "No DevOps items for this client in the Hub." : "No open DevOps items. Tick <b>Show closed ones too</b> to see the rest."}</div>`}
  </section>`;
}
document.addEventListener("click", (e) => {
  const c = e.target.closest && e.target.closest("[data-wcl-case]"); if (c) { openWork({ caseKey: c.dataset.wclCase }); return; }
  const d = e.target.closest && e.target.closest("[data-wcl-do]"); if (d) { openWork({ devopsId: Number(d.dataset.wclDo) }); }
});
document.addEventListener("change", (e) => { if (e.target && e.target.dataset && e.target.dataset.wf === "clClosed" && W.open) { W.f.clClosed = e.target.checked; wRender(); } });
/* ---------- Overview ---------- */
/** The fields NetSuite's case form requires, with what's filled in; missing ones in red (connector version 10). */
function wRequiredCard() {
  if (!W.ns || !W.ns.case) return "";
  const list = W.ns.mandatory;
  if (!Array.isArray(list)) return `<section class="wcard"><h3>Required in NetSuite</h3><div class="help" style="margin:0">The fields NetSuite needs on this case show here once the NetSuite connector is updated (version 11).</div></section>`;
  if (!list.length) return "";
  const missing = list.filter((x) => x.empty);
  return `<section class="wcard" id="wRequired"><h3>Required in NetSuite${missing.length ? ` <span class="pill bad" style="font-size:12px;margin-left:6px">${missing.length} missing</span>` : ` <span class="pill ok" style="font-size:12px;margin-left:6px">all filled in</span>`}</h3>
    <div class="wreq">${list.map((x) => `<div class="wreqrow${x.empty ? " miss" : ""}"><span class="wreql">${esc(x.label)}</span><span class="wreqv">${x.empty ? "Missing" : esc(x.value)}</span></div>`).join("")}</div>
    ${missing.length ? `<div class="help">NetSuite's case form needs ${missing.length === 1 ? "this field" : "these fields"} filled in. Fill ${missing.length === 1 ? "it" : "them"} in on the case in NetSuite (<b>Open CRM case</b> at the top), then <b>Refresh</b>.</div>` : ""}
  </section>`;
}
function wOverview() {
  const ci = wCase();
  if (!ci) return wDevops();
  const n = W.ns && W.ns.case;
  const dos = W.ids.map(doById).filter(Boolean);
  const s = ENGINE.summarise({ status: n ? n.statusText : ci.status, closed: ci.closed, created: ci.created, modified: (n && n.modified) || ci.modified, client: ci.client },
    dos.map((d) => ({ id: d.id, state: d.state, closed: isDoClosed(d), changed: d.changed, assignedName: d.assignedName })), W.hist || [], Date.now(), HUB.cfg && HUB.cfg.targets);
  const allClosed = dos.length > 0 && dos.every(isDoClosed);
  const closedStatus = W.ns && (W.ns.statuses || []).find((x) => /^closed$/i.test(x.name)) || W.ns && (W.ns.statuses || []).find((x) => /closed|resolved/i.test(x.name));
  const statusSel = W.ns && W.ns.statuses && W.ns.statuses.length ? `<select class="inp small" data-wf="status" aria-label="Case status">${W.ns.statuses.map((x) => `<option value="${esc(x.id)}" ${wf("status", n.status) === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>` : `<select class="inp small" disabled><option>${esc(ci.status || "Status")}</option></select>`;
  const plannedRows = W.ids.map((id) => { const d = W.dos[id], it = doById(id); const p = wPlanned(id); const own = (d && d.f[DOF.assigned] && (d.f[DOF.assigned].displayName || d.f[DOF.assigned])) || doOwner(id) || "Unassigned"; return `<li><button type="button" class="linkbtn" data-wgo-do="${id}" style="font-weight:700;color:var(--do)">DevOps ${id}</button> · ${esc((d && d.f[DOF.state]) || (it && it.state) || "")} · with <b>${esc(own)}</b> · ${esc((d && d.f[DOF.title]) || (it && it.title) || "")}<span class="wplan ${p.tone}">${esc(p.text)}</span></li>`; }).join("");
  return `
  ${typeof wAnonCard === "function" ? wAnonCard() : ""}
  <section class="wcard"><h3>Summary</h3>
    <div style="display:flex;flex-direction:column;gap:6px">${s.lines.map((l) => `<div class="sumline ${l.tone}"><span class="ic" aria-hidden="true"></span><span>${esc(l.text)}</span></div>`).join("")}</div>
    ${s.next ? `<div class="nextbox">Next step: ${esc(s.next)}</div>` : ""}
  </section>
  ${typeof aiCard === "function" ? aiCard() : ""}
  <section class="wcard"><h3>Do something</h3>
    <div class="wquick">
      <button class="btn" type="button" data-wtab="emails" data-wcompose="1">Email the client</button>
      <button class="btn2" type="button" data-wtab="work" data-wfocus="acTitle">Log an activity</button>
      ${W.ids.length ? `<button class="btn2" type="button" data-wtab="devops" data-wfocus="dc">Add to the DevOps discussion</button>` : `<button class="btn2" type="button" data-wtab="devops">Link or create a DevOps item</button>`}
      ${allClosed && closedStatus && n && n.status !== closedStatus.id ? `<button class="btn" type="button" data-w="closeCase" data-status="${esc(closedStatus.id)}" ${wBusy("status") ? "disabled" : ""}>Close the case (DevOps is done)</button>` : ""}
    </div>
    ${typeof wCategoryRow === "function" ? wCategoryRow() : ""}
    <div class="wrow"><label class="wlabel">Status</label>${statusSel}<button class="btn small" type="button" data-w="saveStatus" ${disabledIfNs()} ${wBusy("status") ? "disabled" : ""}>${wBusy("status") ? "Saving…" : "Save status"}</button></div>
    ${wMsg("status")}
    <div class="wrow"><label class="wlabel" for="wDevNr">DevOps number</label><input class="inp small" id="wDevNr" data-wf="devnr" value="${esc(wf("devnr", n ? n.devops : (ci.devops || []).join(", ")))}" placeholder="e.g. 2201" style="max-width:220px" inputmode="numeric"><button class="btn small" type="button" data-w="saveDevNr" ${disabledIfNs()} ${wBusy("devnr") ? "disabled" : ""}>${wBusy("devnr") ? "Saving…" : "Save"}</button></div>
    ${n && !String(n.devops || "").trim() && W.ids.length && wf("devnr", "") === "" ? `<div class="help">The DevOps number isn't filled in on the case yet, but DevOps ${W.ids.join(", ")} ${W.ids.length === 1 ? "points" : "point"} to this case. <button type="button" class="linkbtn" data-w="fillDev" style="color:var(--accent);font-weight:600">Fill in ${W.ids.join(", ")}</button></div>` : ""}
    ${wMsg("devnr")}
    ${typeof wEscalationRow === "function" ? wEscalationRow() : ""}
  </section>
  ${wRequiredCard()}
  <section class="wcard"><h3>Details</h3>
    ${facts([
      ["Client", n ? n.companyText : ci.client],
      ["Contact", n ? [n.contactText, n.contactEmail || n.email, n.phone].filter(Boolean).join(" · ") : ""],
      ["Assigned to", n ? n.assignedText : ci.assigned], ["Priority", n ? n.priorityText : ""], ["Product", ci.product],
      ["Opened", dfmt((n && n.created) || ci.created)], ["Last update", (n && n.modified) || ci.modified ? ago(new Date((n && n.modified) || ci.modified)) : ""],
      ["Origin", n && n.origin], ["Category", n && n.category], ["Sub category", n && (n.subcategory || (ci && ci.subcategory))],
    ])}
    ${typeof callBtn === "function" && n && (n.phone || n.companyPhone) ? `<div class="wrow" style="flex-wrap:wrap;margin:4px 0">${n.phone ? callBtn(n.phone, `Call ${n.contactText || "the contact"} (${phoneShow(n.phone)})`) : ""}${n.companyPhone && phoneKey(n.companyPhone) !== phoneKey(n.phone) ? callBtn(n.companyPhone, `Call the practice (${phoneShow(n.companyPhone)})`) : ""}</div>` : ""}
    ${(() => { const canNs = S.demo || (nsLiveNow() && nsCan("assignCase")); const ps = people().filter((p) => p.active !== false && p.email);
      return `<div class="wrow" style="flex-wrap:wrap"><label class="wlabel" for="wReCase">Reassign the case to</label><select class="inp small" id="wReCase" data-wf="reCase"><option value="">Choose a consultant…</option>${ps.map((p) => `<option value="${esc(lc(p.email))}" ${wf("reCase") === lc(p.email) ? "selected" : ""}>${esc(p.name || p.email)}${typeof ENGINE !== "undefined" && ENGINE.onLeave(p) ? " (on leave)" : ""}</option>`).join("")}</select>
        <button class="btn2 small" type="button" data-w="reassignCase" ${wBusy("reCase") || !canNs ? "disabled" : ""}>${wBusy("reCase") ? "Saving…" : "Reassign"}</button>${wTeamsTick("reCaseTeams")}
</div>${canNs ? "" : `<div class="help" style="margin-top:4px">${typeof assignWhyNot === "function" ? assignWhyNot().replace("<b>Assign</b> only opens the case in NetSuite", "reassigning only works in NetSuite") : "Needs NetSuite connected and connector version 4 or later."}</div>`}${wMsg("reCase")}`; })()}
    ${W.nsLoading ? '<span class="muted">Loading the case from NetSuite…</span>' : ""}
  </section>
  ${typeof wCaseEdit === "function" ? wCaseEdit() : ""}
  <section class="wcard"><h3>DevOps</h3>${typeof wMentionHint === "function" ? wMentionHint() : ""}${W.ids.length ? `<ul class="wlist">${plannedRows}</ul>` : '<span class="muted">No DevOps item is linked to this case.</span>'}</section>`;
}
function wPlanned(id) {
  const d = W.dos[id], it = doById(id);
  if (!d) return { text: W.doLoading[id] ? "Loading the plan…" : W.doErr[id] ? "Couldn't read the plan." : "", tone: "" };
  return ENGINE.plannedText({ closed: CLOSED.includes(d.f[DOF.state]) || (it && isDoClosed(it)), iteration: d.f[DOF.iteration], start: d.iter && d.iter.start, finish: d.iter && d.iter.finish, target: d.f[DOF.target], due: d.f[DOF.due] });
}

/* ---------- Emails ---------- */
function wEmails() {
  const n = W.ns && W.ns.case;
  if (!nsReady()) return W.nsLoading ? '<div class="muted">Loading emails from NetSuite…</div>' : '<div class="muted">The emails come from NetSuite. Connect NetSuite to see and send them here.</div>';
  const msgs = W.ns.messages || [];
  const lastIn = wLastIn();
  if (W.f.compose && W.f.eTo === undefined) { const d = wReplyDefaults(); W.f.eTo = d.to.join(", "); W.f.eCc = d.cc.join(", "); }
  const first = wGreetName();
  const to = wf("eTo", "");
  const subj = wf("eSubj", lastIn && lastIn.subject ? (/^re:/i.test(lastIn.subject) ? lastIn.subject : "Re: " + lastIn.subject) : `Case ${n.number}: ${n.title}`);
  const body = wf("eBody", `Hi ${first || "there"},\n\n\n\nKind regards\n${(S.me && S.me.name) || ""}`);
  const files = W.f.eFiles || [];
  const total = files.reduce((a, f) => a + f.size, 0) + (typeof picsSent === "function" ? picsSent("eBody").reduce((a, p) => a + (p.file.size || 0), 0) : 0);
  const compose = W.f.compose ? `
  <section class="wcard wcompose" aria-label="Email the client">
    <div class="wrow" style="justify-content:space-between;margin:0"><h3 style="margin:0">Email the client</h3><button type="button" class="btn2 small" data-w-max>Maximise</button></div>
    ${wRcptField("eTo", "To")}
    ${wRcptField("eCc", "Cc")}
    ${wRcptSuggest()}
    ${lastIn ? `<div class="help" style="margin:-4px 0 0">Replying to ${esc(lastIn.author || lastIn.authorEmail)}'s email of ${esc(dfmt(lastIn.date))}. Everyone else on it is in Cc.</div>` : ""}
    <label class="field">Subject<input class="inp" data-wf="eSubj" value="${esc(subj)}"></label>
    <label class="field">Message<textarea class="inp" data-wf="eBody" rows="${store.get("sh.wMax", false) ? 18 : 9}" style="font-family:inherit">${esc(body)}</textarea></label>
    ${typeof picRow === "function" ? picRow("eBody", "Add a picture to the message") : ""}
    ${!S.demo && typeof NSCAP !== "undefined" && NSCAP.version && Number(NSCAP.version) < 8 && (typeof picsSent === "function" && picsSent("eBody").length) ? `<div class="help" style="color:var(--amber)">Your NetSuite connector is version ${esc(String(NSCAP.version))}, which can't put pictures inside the message. They're sent as attachments instead, with a note in the text where each one goes. Connector version 8 shows them inside the message.</div>` : ""}
    ${typeof aiEmailBar === "function" ? aiEmailBar() : ""}
    <div class="wrow" style="flex-wrap:wrap"><label class="btn2 small" style="cursor:pointer">Attach files<input type="file" multiple id="wEFiles" hidden></label>
      ${files.map((f, i) => `<span class="chip">${esc(f.name)} · ${kb(f.size)} <button type="button" class="linkbtn" data-w="eUnattach" data-i="${i}" aria-label="Remove ${esc(f.name)}">✕</button></span>`).join("")}
      ${total > 5 * 1048576 ? '<span style="color:var(--red);font-weight:600">Over 5 MB in total. Remove a file.</span>' : files.length ? `<span class="muted">${kb(total)} of 5 MB</span>` : ""}</div>
    <div class="help">Saved on case ${esc(n.number)} in NetSuite, just like sending it from NetSuite.</div>
    ${wMsg("email")}
    ${(() => { const sd = (W.ns && W.ns.sender) || {}; return sd.shared ? `<div class="help">The client sees this email as coming from <b>${esc(sd.name || "the support team")}</b>, signed with your name. Your own email address isn't shown.</div>` : S.demo ? "" : `<div class="help" style="color:var(--amber)">The client will see your own email address as the sender until the NetSuite administrator sets up the shared support sender.</div>`; })()}
    <div class="wrow wsendrow" style="flex-wrap:wrap;align-items:center"><button class="btn" type="button" data-w="sendEmail" ${wBusy("email") || total > 5 * 1048576 ? "disabled" : ""}>${wBusy("email") ? "Sending…" : "Send email"}</button><button class="btn2" type="button" data-w="cancelEmail">Cancel</button>
      <label class="wlabel" for="wEStatus" style="margin-left:12px">Case status after sending:</label><select class="inp small" id="wEStatus" data-wf="eStatus"><option value="">No change (stays ${esc(n.statusText || "as it is")})</option>${(W.ns.statuses || []).filter((x) => x.id !== n.status).map((x) => `<option value="${esc(x.id)}" ${wf("eStatus") === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>
    <div class="help" style="margin-top:-4px">Optional: change the CRM case's status when the email goes, e.g. <b>Waiting on client</b> when you've asked them for something, or <b>Closed</b> if this email resolves it.</div>
  </section>` : `<div class="wrow"><button class="btn" type="button" data-w="compose">Email the client</button><button type="button" class="btn2 small" data-w-max>Maximise</button>${wMsg("email")}</div>`;
  const list = msgs.map((m) => {
    const long = m.body.length > 700 && !W.showAll[m.id];
    return `<article class="wmail ${m.incoming ? "in" : "out"}">
      <header><span class="badge ${m.incoming ? "b-amber" : "b-do"}">${m.incoming ? "From the client" : "Sent by us"}</span> <b>${esc(m.author || m.authorEmail || "?")}</b>${m.authorEmail && m.author ? ` <span class="muted">&lt;${esc(m.authorEmail)}&gt;</span>` : ""}<span class="spacer"></span><span class="muted">${esc(shortDT(m.date))}</span></header>
      <div class="wsubj">${esc(m.subject || "(no subject)")}</div>
      ${m.to || m.cc ? `<div class="muted" style="font-size:12.5px">To ${esc(m.to)}${m.cc ? ` · Cc ${esc(m.cc)}` : ""}</div>` : ""}
      ${typeof wEmailBody === "function" ? wEmailBody(m, long) : `<div class="wbody">${esc(long ? m.body.slice(0, 700) + "…" : m.body)}</div>`}
      ${long ? `<button type="button" class="linkbtn" data-w="more" data-id="${esc(m.id)}" style="color:var(--accent);font-weight:600">Show the whole email</button>` : ""}
      ${m.attachments.length ? `<div class="wrow" style="flex-wrap:wrap">${m.attachments.map((a) => `<button type="button" class="chip" data-w="nsFile" data-id="${esc(a.id)}" data-name="${esc(a.name)}">📎 ${esc(a.name)}${a.size ? ` · ${kb(a.size)}` : ""}</button>`).join("")}</div>` : ""}
      ${m.incoming ? `<div><button class="btn2 small" type="button" data-w="reply" data-id="${esc(m.id)}">Reply</button></div>` : ""}
    </article>`;
  }).join("");
  return compose + (typeof casePicsGallery === "function" ? casePicsGallery() : "") + (list || '<div class="muted">No emails on this case yet.</div>');
}

/* ---------- Work done on this case: every task (activity), newest first, with its whole message ---------- */
function wWorkDone(tasks, time) {
  if (!tasks.length) return "";
  const when = (t) => t.completed || t.due || "";
  const mins = {}; time.forEach((x) => { if (x.taskId) mins[x.taskId] = (mins[x.taskId] || 0) + (x.minutes || 0); });
  // still to do first (soonest due first), then what was done, newest first
  const isDone = (t) => /COMPLETE/i.test(t.status);
  const list = [...tasks.filter((t) => !isDone(t)).sort((a, b) => String(a.due || "9").localeCompare(String(b.due || "9"))), ...tasks.filter(isDone).sort((a, b) => String(when(b)).localeCompare(String(when(a))))];
  const n = W.showAll.workDone ? list.length : 10;
  return `<section class="wcard" id="wWorkDone"><h3>Work done on this case <span class="wcount">${tasks.length}</span></h3>
    <div class="help" style="margin-top:0">Every task and activity on the case with what was written in it: still to do first, then what was done, newest first.</div>
    <ol class="wdone">${list.slice(0, n).map((t) => { const done = /COMPLETE/i.test(t.status);
      return `<li class="${done ? "" : "open"}"><div class="wdhead"><b>${esc(t.title || "(no title)")}</b><span class="pill ${done ? "ok" : ""}">${esc(t.statusText || (done ? "Completed" : "Not started"))}</span></div>
        <div class="muted wdmeta">${[t.assigned, done && t.completed ? "done " + dfmt(t.completed) : t.due ? "due " + dfmt(t.due) : "", mins[t.id] ? fmtHM(mins[t.id]) + " h:mm logged" : ""].filter(Boolean).map(esc).join(" · ")}</div>
        ${t.notes ? `<div class="wdnote">${esc(t.notes)}</div>` : '<div class="muted wdnote" style="font-style:italic">No message on this task.</div>'}</li>`; }).join("")}</ol>
    ${list.length > 10 ? `<button type="button" class="btn2 small" data-w="showAll" data-k="workDone">${W.showAll.workDone ? "Show fewer" : `Show all ${list.length}`}</button>` : ""}
  </section>`;
}
/* ---------- Tasks & time ---------- */
function wWork() {
  if (!nsReady()) return W.nsLoading ? '<div class="muted">Loading tasks and time from NetSuite…</div>' : '<div class="muted">Tasks and time come from NetSuite. Connect NetSuite to see and add them here.</div>';
  const tasks = W.ns.tasks || [], time = W.ns.time || [];
  const open = tasks.filter((t) => !/COMPLETE/i.test(t.status)), done = tasks.filter((t) => /COMPLETE/i.test(t.status));
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + (tomorrow.getDay() === 5 ? 3 : tomorrow.getDay() === 6 ? 2 : 1));
  const mins = ENGINE.parseDuration(wf("tmTime"));
  const totalMin = time.reduce((a, t) => a + (t.minutes || 0), 0), mine = time.filter((t) => S.me && ENGINE.samePerson(t.who, S.me)).reduce((a, t) => a + (t.minutes || 0), 0);
  return `
  <section class="wcard"><h3>Tasks</h3>
    ${open.length ? `<ul class="wlist">${open.map((t) => `<li class="wtask"><span><b>${esc(t.title)}</b><span class="muted" style="display:block;font-size:12.5px">${[t.statusText || "Not started", t.due ? "due " + dfmt(t.due) : "", t.assigned, t.priority && t.priority + " priority"].filter(Boolean).map(esc).join(" · ")}${t.due && new Date(t.due) < new Date(new Date().toDateString()) ? ' · <b style="color:var(--red)">overdue</b>' : ""}</span>${t.notes ? `<span style="display:block;font-size:13px;white-space:pre-wrap">${esc(t.notes)}</span>` : ""}</span>
      <button class="btn2 small" type="button" data-w="taskDone" data-id="${esc(t.id)}" ${wBusy("task" + t.id) ? "disabled" : ""}>${wBusy("task" + t.id) ? "Saving…" : "Mark done"}</button></li>`).join("")}</ul>` : '<span class="muted">No open tasks on this case.</span>'}
    ${wMsg("task")}
  </section>
  ${wWorkDone(tasks, time)}
  <section class="wcard"><h3>Time</h3>
    <div class="muted">${time.length ? `${fmtHM(totalMin)} (h:mm) logged on this case${mine && mine !== totalMin ? `, ${fmtHM(mine)} by you` : ""}. Time is always part of an activity.` : "No time logged on this case yet."}</div>
    ${time.length ? `<div class="tablebox"><table><thead><tr><th>Date</th><th>Who</th><th>Time (h:mm)</th><th>Activity</th><th>Note</th></tr></thead><tbody>${time.slice(0, W.showAll.time ? 300 : 8).map((t) => `<tr><td class="nowrap">${esc(dfmt(t.date))}</td><td>${esc(t.who)}</td><td class="nowrap">${esc(fmtHM(t.minutes))}</td><td>${t.task ? esc(t.task) : '<span class="muted">On the case</span>'}</td><td>${esc(t.memo)}</td></tr>`).join("")}</tbody></table></div>${time.length > 8 && !W.showAll.time ? '<button type="button" class="linkbtn" data-w="moreTime" style="color:var(--accent);font-weight:600">Show all</button>' : ""}` : ""}
  </section>
  <section class="wcard" id="wActForm"><h3>Log an activity</h3>
    ${wMsg("act")}
    <div class="wform" style="margin-top:0">
      ${(() => { const sel = wf("acTo", "");
        return `<label class="field">This is<select class="inp small" data-wf="acTo"><option value="" ${sel === "" ? "selected" : ""}>A new activity on this case</option>${open.map((t) => `<option value="${esc(t.id)}" ${sel === String(t.id) ? "selected" : ""}>More time on: ${esc(t.title)}</option>`).join("")}</select></label>`; })()}
      ${wf("acTo", "") === "" ? `<label class="field"><span>Task title <span class="req" aria-hidden="true">*</span></span><input class="inp" data-wf="acTitle" id="acTitle" value="${esc(wf("acTitle"))}" placeholder="e.g. Called Thandi about the export" maxlength="200" required aria-required="true"></label>` : ""}
      <div class="wrow" style="flex-wrap:wrap;align-items:flex-end">
        <label class="field" style="flex:0 1 170px">Date<input class="inp small" type="date" data-wf="acDate" value="${esc(wf("acDate", dateIso(new Date())))}" max="${dateIso(new Date())}"></label>
        <label class="field" style="flex:0 1 170px">Time spent (h:mm)<input class="inp small" data-wf="tmTime" id="tmTime" value="${esc(wf("tmTime"))}" placeholder="0:00" inputmode="numeric" style="font-variant-numeric:tabular-nums"></label>
        <span class="wchips">${TIME_CHIPS.map(([l, v]) => `<button type="button" class="chip" data-w="tmQuick" data-v="${v}" aria-pressed="${ENGINE.parseDuration(wf("tmTime")) === v}">${l}</button>`).join("")}</span>
      </div>
      <span class="muted" style="font-size:12.5px">${wf("tmTime") ? (mins ? `That's <b>${fmtHM(mins)}</b> (h:mm).` : '<b style="color:var(--red)">Type the time as h:mm, for example 0:45 or 1:15.</b>') : "Pick a time, or type it as h:mm, for example 0:45 or 1:15."}</span>
      <label class="field"><span>What did you do - Detailed feedback required <span class="req" aria-hidden="true">*</span></span><textarea class="inp" data-wf="acNotes" id="acNotes" rows="3" style="font-family:inherit" required aria-required="true" placeholder="What you did, what you found, and what happens next">${esc(wf("acNotes"))}</textarea></label>
      ${typeof aiMemoBtn === "function" && aiMemoBtn() ? `<div class="wrow">${aiMemoBtn()}</div>` : ""}
      ${wf("acTo", "") === "" ? `<label class="wcheck" style="font-size:13px"><input type="checkbox" data-wf="acOpen" ${wf("acOpen") ? "checked" : ""}> Still to do: keep it open (otherwise it's saved as <b>Completed</b>)</label>
      ${wf("acOpen") ? `<div class="wrow" style="flex-wrap:wrap">
        <label class="field" style="flex:0 1 170px">Due<input class="inp small" type="date" data-wf="tDue" value="${esc(wf("tDue", dateIso(tomorrow)))}"></label>
        <label class="field" style="flex:0 1 150px">Priority<select class="inp small" data-wf="tPri">${["HIGH", "MEDIUM", "LOW"].map((p) => `<option value="${p}" ${wf("tPri", "MEDIUM") === p ? "selected" : ""}>${p[0] + p.slice(1).toLowerCase()}</option>`).join("")}</select></label></div>` : ""}` : ""}
      ${!S.demo && typeof NSCAP !== "undefined" && NSCAP.version && NSCAP.version < 8 ? `<div class="banner warn" style="margin:6px 0 0">Your NetSuite connector is version ${esc(String(NSCAP.version))}: NetSuite saves activities from the Hub on the <b>customer</b>, not on the case. Connector <b>version 8</b> saves them on the case. It's item 1 on the list for the CRM administrator.</div>` : ""}
      <div class="wrow"><button class="btn" type="button" data-w="saveAct" ${wBusy("act") ? "disabled" : ""}>${wBusy("act") ? "Saving…" : "Save activity"}</button><span class="muted" style="font-size:12.5px">Saved as a task on this case in NetSuite, assigned to you, with your time inside it.</span></div>
    </div>
  </section>`;
}

/* ---------- DevOps ---------- */
function wDevops() {
  const ci = wCase();
  const link = ci ? `
    <section class="wcard"><h3>${W.ids.length ? "Link another DevOps item" : "No DevOps item is linked yet"}</h3>
      <div class="wrow"><label class="wlabel" for="wLinkNr">DevOps number</label><input class="inp small" id="wLinkNr" data-wf="linkNr" value="${esc(wf("linkNr"))}" placeholder="e.g. 2201" inputmode="numeric" style="max-width:160px"><button class="btn small" type="button" data-w="linkDo" ${wBusy("link") ? "disabled" : ""}>${wBusy("link") ? "Linking…" : "Link"}</button></div>
      <div class="help">Saves the number on the case in NetSuite and the case number on the DevOps item, so both systems point to each other.</div>
      ${wMsg("link")}
      ${W.f.create ? wCreateForm() : `<div><button class="btn2 small" type="button" data-w="create">Create a new DevOps item for this case</button></div>`}
    </section>` : "";
  const hint = typeof wMentionHint === "function" && ci ? wMentionHint() : "";
  if (!W.ids.length) return hint + link;
  const sel = W.doSel && W.ids.includes(W.doSel) ? W.doSel : W.ids[0];
  const pick = W.ids.length > 1 ? `<div class="seg" role="group" aria-label="DevOps item">${W.ids.map((id) => `<button type="button" data-wdo="${id}" aria-pressed="${id === sel}">DevOps ${id}</button>`).join("")}</div>` : "";
  const d = W.dos[sel];
  if (!d) return hint + pick + (W.doErr[sel] ? `<div class="banner err">DevOps ${sel}: ${esc(W.doErr[sel])} <button class="btn2 small" type="button" data-w="reloadDo" data-id="${sel}">Try again</button></div>` : '<div class="muted">Loading the DevOps item…</div>') + link;
  const f = d.f, p = wPlanned(sel);
  const hours = (v) => (v === undefined || v === null || v === "" ? "" : `${v}h`);
  const desc = f[DOF.repro] || f[DOF.desc] || "";
  const comments = (d.comments || []).slice().sort((a, b) => new Date(b.createdDate) - new Date(a.createdDate));
  const states = d.states && d.states.length ? d.states : [{ name: f[DOF.state] }];
  return hint + pick + `
  <section class="wcard"><div class="wrow" style="justify-content:space-between;flex-wrap:wrap"><h3 style="margin:0">DevOps ${sel} · ${esc(f[DOF.title] || "")}</h3><span class="muted">${esc(f[DOF.type] || "")}</span></div>
    <div class="wplan ${p.tone}" style="font-size:14px">${esc(p.text)}</div>
    ${facts([
      ["State", `${esc(f[DOF.state] || "")}${f[DOF.reason] ? ` <span class="muted">(${esc(f[DOF.reason])})</span>` : ""}`, true],
      ["Assigned to", f[DOF.assigned] ? f[DOF.assigned].displayName || f[DOF.assigned] : "Nobody"],
      ["Sprint", f[DOF.iteration] ? `${String(f[DOF.iteration]).split("\\").pop()}${d.iter && d.iter.start ? ` (${dfmt(d.iter.start)} – ${dfmt(d.iter.finish)})` : ""}` : ""],
      ["Start date", f[DOF.start] ? dfmt(f[DOF.start]) : ""], ["Target date", f[DOF.target] ? dfmt(f[DOF.target]) : ""], ["Due date", f[DOF.due] ? dfmt(f[DOF.due]) : ""],
      ["Priority", f[DOF.priority]], ["Severity", f[DOF.severity]],
      ["Effort", [f[DOF.original] !== undefined ? "estimate " + hours(f[DOF.original]) : "", f[DOF.completed] !== undefined ? "done " + hours(f[DOF.completed]) : "", f[DOF.remaining] !== undefined ? "remaining " + hours(f[DOF.remaining]) : "", f[DOF.effort] !== undefined ? "effort " + f[DOF.effort] : "", f[DOF.points] !== undefined ? f[DOF.points] + " points" : ""].filter(Boolean).join(" · ")],
      ["Tags", f[DOF.tags]], ["Area", f[DOF.area]], ["Created", f[DOF.created] ? `${dfmt(f[DOF.created])}${f[DOF.createdBy] ? " by " + (f[DOF.createdBy].displayName || f[DOF.createdBy]) : ""}` : ""],
      ["Last change", f[DOF.changed] ? ago(new Date(f[DOF.changed])) : ""],
    ])}
    <div class="wrow"><label class="wlabel">Change the state</label><select class="inp small" data-wf="doState${sel}">${states.map((s) => `<option ${wf("doState" + sel, f[DOF.state]) === s.name ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select><button class="btn small" type="button" data-w="doState" data-id="${sel}" ${wBusy("doState") ? "disabled" : ""}>${wBusy("doState") ? "Saving…" : "Save"}</button></div>
    ${wMsg("doState")}
    ${(() => { const ps = wDoPeople(); return `<div class="wrow" style="flex-wrap:wrap"><label class="wlabel" for="wReDo">Reassign to</label><input class="inp small" id="wReDo" data-wf="reDo${sel}" list="wReDoList" value="${esc(wf("reDo" + sel))}" placeholder="Type a name or email" style="min-width:240px" autocomplete="off"><datalist id="wReDoList">${ps.map((p) => `<option value="${esc(p.name)} <${esc(p.email)}>">`).join("")}</datalist>
      <button class="btn2 small" type="button" data-w="reassignDo" data-id="${sel}" ${wBusy("reDo") ? "disabled" : ""}>${wBusy("reDo") ? "Saving…" : "Reassign"}</button>${f[DOF.assigned] ? `<button class="linkbtn" type="button" data-w="unassignDo" data-id="${sel}" style="font-size:12.5px;color:var(--accent)">Unassign</button>` : ""}${wTeamsTick("reDoTeams")}</div>${wMsg("reDo")}`; })()}
    ${desc ? `<details ${desc.length < 1200 ? "open" : ""}><summary style="cursor:pointer;font-weight:600">${f[DOF.repro] ? "Steps to reproduce" : "Description"}</summary><div class="wrich">${cleanHtml(desc)}</div></details>` : ""}
    ${f[DOF.accept] ? `<details><summary style="cursor:pointer;font-weight:600">Acceptance criteria</summary><div class="wrich">${cleanHtml(f[DOF.accept])}</div></details>` : ""}
  </section>
  <section class="wcard"><h3>Discussion</h3>
    <label class="field">Add to the discussion<textarea class="inp" data-wf="dc" id="dc" rows="3" style="font-family:inherit" placeholder="e.g. @Bruwer the client confirmed it happens on every export. Please prioritise for month-end." aria-autocomplete="list" aria-expanded="false">${esc(wf("dc"))}</textarea></label>
    <span class="muted" id="mnHint" style="font-size:12.5px">${(() => { const t = Object.keys(W.f.dcMentions || {}).filter((n) => String(wf("dc")).includes("@" + n)); return t.length ? `Will tag in DevOps: <b>${t.map(esc).join(", ")}</b>` : "Type @ and a name to tag someone. They get a DevOps notification."; })()}</span>
    ${typeof picRow === "function" ? picRow("dc", "Add a picture") : ""}
    ${typeof aiDevBtn === "function" && aiDevBtn() ? `<div class="wrow">${aiDevBtn()}</div>` : ""}
    <div class="wrow"><button class="btn" type="button" data-w="doComment" data-id="${sel}" ${wBusy("dc") ? "disabled" : ""}>${wBusy("dc") ? "Posting…" : "Post"}</button><span class="muted" style="font-size:12.5px">Posted under your name. DevOps lets the people following the item know.</span></div>
    ${wMsg("dc")}
    ${d.commentsErr ? '<div class="muted">The discussion couldn\'t be read.</div>' : comments.length ? comments.map((c) => `<article class="wcomment"><header><b>${esc(c.createdBy ? c.createdBy.displayName : "?")}</b><span class="spacer"></span><span class="muted">${esc(shortDT(c.createdDate))}</span></header><div class="wrich">${cleanHtml(c.text)}</div></article>`).join("") : '<div class="muted">No discussion yet.</div>'}
  </section>
  <section class="wcard"><h3>Attachments</h3>
    ${d.attachments.length ? `<div class="wrow" style="flex-wrap:wrap">${d.attachments.map((a, i) => `<button type="button" class="chip" data-w="doFile" data-id="${sel}" data-i="${i}">📎 ${esc(a.name)}${a.size ? ` · ${kb(a.size)}` : ""}</button>`).join("")}</div>` : '<span class="muted">No attachments.</span>'}
    <div class="wrow"><label class="btn2 small" style="cursor:pointer">${wBusy("doAttach") ? "Uploading…" : "Attach a file"}<input type="file" id="wDoFile" data-id="${sel}" hidden ${wBusy("doAttach") ? "disabled" : ""}></label><span class="muted" style="font-size:12.5px">For example the client's screenshot or export.</span></div>
    ${wMsg("doAttach")}
  </section>` + link;
}
/* wCreateForm: see docreate.js */

/* ---------- Files ---------- */
function wFiles() {
  const out = [];
  if (W.ns) {
    (W.ns.files || []).forEach((f) => out.push({ src: "Case", name: f.name, size: f.size, date: f.date, ns: f.id, type: f.type }));
    (W.ns.messages || []).forEach((m) => m.attachments.forEach((a) => out.push({ src: `Email: ${m.subject || ""}`, name: a.name, size: a.size, date: m.date, ns: a.id, type: a.type })));
  }
  W.ids.forEach((id) => { const d = W.dos[id]; if (d) d.attachments.forEach((a, i) => out.push({ src: `DevOps ${id}`, name: a.name, size: a.size, date: a.date, doId: id, i })); });
  return out;
}
function wFilesTab() {
  const list = wFiles();
  return `<section class="wcard"><h3>All attachments</h3>
    ${list.length ? `<div class="tablebox"><table><thead><tr><th>File</th><th>Where</th><th>Size</th><th>Date</th><th></th></tr></thead><tbody>${list.map((f) => `<tr><td style="font-weight:600">${esc(f.name)}</td><td>${esc(f.src)}</td><td class="nowrap">${f.size ? kb(f.size) : "—"}</td><td class="nowrap">${f.date ? esc(dfmt(f.date)) : "—"}</td>
      <td class="nowrap">${f.ns && typeof isPic === "function" && isPic(f) ? `<button class="btn2 small" type="button" data-pic-view="${esc(f.ns)}" data-name="${esc(f.name)}">View</button> ` : ""}<button class="btn2 small" type="button" ${f.ns ? `data-w="nsFile" data-id="${esc(f.ns)}" data-name="${esc(f.name)}"` : `data-w="doFile" data-id="${f.doId}" data-i="${f.i}"`}>Download</button></td></tr>`).join("")}</tbody></table></div>`
    : `<span class="muted">${W.caseKey && !nsReady() ? "Connect NetSuite to see the case's files." : "No attachments."}</span>`}
    ${wMsg("file")}
  </section>`;
}

/* ---------- History ---------- */
function wHistory() {
  if (!W.hist) { if (!W.histLoading) setTimeout(wLoadHistory, 0); return '<div class="muted">Loading the history…</div>'; }
  const ev = W.hist.slice().sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 150);
  return `<section class="wcard"><h3>History</h3>${W.histNotes.length ? `<div class="muted">${esc(W.histNotes.join(" "))}</div>` : ""}
    <ul class="tl">${ev.map((e) => `<li><span class="when">${esc(shortDT(e.at))}</span><span><span class="src ${e.source === "NetSuite" ? "ns" : "do"}">${e.source === "NetSuite" ? "NetSuite" : "DevOps " + (e.ref || "")}</span>${esc(e.text)}</span></li>`).join("") || '<li><span></span><span class="muted">Nothing yet.</span></li>'}</ul></section>`;
}

/* ---------- actions ---------- */
async function wDo(key, fn, okText) {
  if (W.busy[key]) return;
  W.busy[key] = true; delete W.msg[key]; wRender();
  try { await fn(); W.msg[key] = { ok: true, text: okText }; }
  catch (e) { W.msg[key] = { ok: false, text: e.message || String(e) }; }
  W.busy[key] = false; wRender();
}
/* after a NetSuite change: reload the case here, and ask NetSuite for fresh case data for the rest of the Hub */
/** The status changed in NetSuite: show it straight away on My work and the lists (the saved search catches up later). */
function wStatusHere(statusName) {
  try {
    const d = tabCrm(), r = d && d.rows && d.rows[W.caseKey];
    if (!r || !statusName) return;
    r.status = statusName;
    if (typeof respSig !== "undefined") respSig = "";
    renderAll();
  } catch (e) { /* the next NetSuite refresh shows it */ }
}
async function wAfterNs() { await wLoadNs(); W.hist = null; setTimeout(nsRefreshSoon, 1500); }
function nsRefreshSoon() {
  if (S.demo) { renderAll(); return; }
  if (NSQ.size) { setTimeout(nsRefreshSoon, 3000); return; }
  if (NSBG.mode === "frame") nsFrameReload();
  else if (S.nsWin && !S.nsWin.closed) { try { S.nsWin.location.reload(); } catch (e) { /* the NetSuite window refreshes itself every 2 minutes */ } }
}
const renderAll = () => { try { render(); } catch (e) { /* the view refreshes on the next change */ } };
async function wSetDevopsOnCase(ids) {
  const n = W.ns && W.ns.case;
  const now = String((n && n.devops) || "").split(/[^\d]+/).filter(Boolean);
  const next = [...new Set([...now, ...ids.map(String)])];
  await nsAct("setDevops", { caseId: wNsId(), value: next.join(", ") });
  return next;
}
async function wSetCaseNrOnDevops(id) {
  const ci = wCase();
  if (!crmFieldList().length || !ci) return false;
  const it = doById(id);
  if (it && it.crm && caseKey(it.crm) === ci.key) return true;
  const d = W.dos[id];
  if (d && d.f && crmFieldList().some((f) => d.f[f] !== undefined && String(d.f[f]).trim())) return true;   // already has a case number (maybe another case: the Links screen shows that)
  if (S.demo) { if (it) it.crm = ci.key; return true; }
  await setCaseNrOnDevops(id, ci.key);
  return true;
}
document.addEventListener("input", (e) => {
  const el = e.target.closest("#work [data-wf]"); if (!el) return;
  W.f[el.dataset.wf] = el.type === "checkbox" ? (el.checked ? "1" : "") : el.value;
  if (el.dataset.wf === "tmTime") wRender();
});
document.addEventListener("change", async (e) => {
  const el = e.target.closest("#work [data-wf]");
  if (el && el.tagName === "SELECT") { W.f[el.dataset.wf] = el.value; if (el.dataset.wf === "cProj") wRender(); return; }
  if (el && el.type === "checkbox") { W.f[el.dataset.wf] = el.checked ? "1" : ""; return; }
  if (e.target.dataset && e.target.dataset.rcptAdd && e.target.value) { wRcptAdd(e.target.dataset.rcptAdd, e.target.value); wRender(); return; }
  if (e.target.dataset && e.target.dataset.rcptType && e.target.value.trim()) { if (wRcptAdd(e.target.dataset.rcptType, e.target.value)) wRender(); return; }
  if (el && el.dataset.wf === "tmTime") { const m = ENGINE.parseDuration(el.value); if (m) { W.f.tmTime = fmtHM(m); wRender(); } return; }
  if (e.target.id === "wEFiles") { W.f.eFiles = [...(W.f.eFiles || []), ...e.target.files]; wRender(); return; }
  if (e.target.id === "wDoFile" && e.target.files[0]) {
    const id = Number(e.target.dataset.id), file = e.target.files[0], d = W.dos[id];
    await wDo("doAttach", async () => { await doAttach(id, d.project, file); await wLoadDo(id); }, `${file.name} is attached to DevOps ${id}.`);
  }
});
document.addEventListener("click", async (e) => {
  if (!e.target.closest("#work")) return;
  const tab = e.target.closest("[data-wtab]");
  if (tab) {
    W.tab = tab.dataset.wtab;
    if (tab.dataset.wcompose) W.f.compose = true;
    wRender();
    if (tab.dataset.wfocus) setTimeout(() => { const el = document.getElementById(tab.dataset.wfocus); if (el) el.focus(); }, 30);
    return;
  }
  const gd = e.target.closest("[data-wgo-do]"); if (gd) { W.tab = "devops"; W.doSel = Number(gd.dataset.wgoDo); wRender(); return; }
  const sd = e.target.closest("[data-wdo]"); if (sd) { W.doSel = Number(sd.dataset.wdo); wRender(); return; }
  const img = e.target.closest("[data-w-doimg]"); if (img) { try { await doDownload(img.dataset.wDoimg, "picture.png"); } catch (x) { banner("err", esc(x.message)); } return; }
  if (e.target.closest("#wClose")) { $("work").close(); return; }

  if (e.target.closest("#wConnectNs")) { wConnectNs(); return; }
  const b = e.target.closest("[data-w]"); if (!b) return;
  const a = b.dataset.w, n = W.ns && W.ns.case, ci = wCase();
  switch (a) {
    case "refresh": W.ns = null; W.dos = {}; W.hist = null; wLoadAll(); wRender(); break;
    case "reloadNs": W.nsErr = ""; wLoadNs(); break;
    case "reloadDo": wLoadDo(Number(b.dataset.id)); break;
    case "saveStatus": case "closeCase": {
      const status = a === "closeCase" ? b.dataset.status : wf("status", n && n.status);
      if (!status || (n && status === n.status && a !== "closeCase")) { W.msg.status = { ok: false, text: "Pick a different status first." }; wRender(); break; }
      const name = ((W.ns && W.ns.statuses) || []).find((x) => x.id === status);
      // closing: the category (and sub category) must be chosen, and any change to them is saved first
      // (a connector before version 10 reads the wrong category field, so it neither blocks closing nor saves it)
      const cc = typeof ceChosen === "function" && W.ns && W.ns.categories && !(typeof ceOldCat === "function" && ceOldCat()) ? ceChosen() : null;
      if (typeof isAnonClient === "function" && n && isAnonClient(n.companyText) && typeof ceIsClosing === "function" && ceIsClosing(status)) { W.f.status = status; W.msg.status = { ok: false, text: "This case is on NetSuite's anonymous account. Link the real client (top of Overview) before closing it." }; wRender(); const t = $("wAnon"); if (t && t.scrollIntoView) t.scrollIntoView({ block: "start" }); break; }
      if (cc && typeof ceIsClosing === "function" && ceIsClosing(status)) {
        if ((W.ns.categories || []).length && (!cc.cat || (cc.needsSub && !cc.sub))) { W.f.status = status; W.msg.status = { ok: false, text: `Choose the category${cc.needsSub ? " and sub category" : ""} before closing the case.` }; wRender(); const f = $("wBody").querySelector(cc.cat ? '[data-wf="ceSub"]' : '[data-wf="ceCat"]'); if (f) f.focus(); break; }
      }
      await wDo("status", async () => {
        if (cc && cc.changed && ceCan("setCategory")) { await nsAct("setCategory", ceParams(cc)); ceClear(); }
        await nsAct("setStatus", { caseId: wNsId(), status }); delete W.f.status; await wAfterNs();
        // check NetSuite really kept it (a workflow or script on the case can put it back)
        const got = W.ns && W.ns.case;
        if (got && String(got.status) !== String(status)) throw new Error(`NetSuite didn't keep the new status: the case is still ${got.statusText || "unchanged"}. A workflow or script in NetSuite may be changing it back. Ask the NetSuite administrator to check the case workflows, or change it in NetSuite to see its message.`);
        wStatusHere(name ? name.name : "");
      }, `Status changed to ${name ? name.name : status}${cc && cc.changed ? ", with the category" : ""}.`);
      break;
    }
    case "saveDevNr": {
      const ids = String(wf("devnr", n ? n.devops : "")).split(/[^\d]+/).filter(Boolean);
      await wDo("devnr", async () => {
        await nsAct("setDevops", { caseId: wNsId(), value: ids.join(", ") });
        const fixed = []; for (const id of ids) { try { if (await wSetCaseNrOnDevops(Number(id))) fixed.push(id); } catch (x) { /* the DevOps side is optional */ } }
        W.ids = [...new Set([...W.ids, ...ids.map(Number)])]; ids.forEach((id) => { if (!W.dos[id]) wLoadDo(Number(id)); });
        delete W.f.devnr; await wAfterNs();
      }, ids.length ? `Saved. DevOps ${ids.join(", ")} ${ids.length === 1 ? "is" : "are"} linked to the case.` : "Saved. No DevOps number on the case.");
      break;
    }
    case "fillDev": W.f.devnr = W.ids.join(", "); wRender(); break;
    case "compose": W.f.compose = true; wRender(); setTimeout(() => { const el = $("wBody").querySelector('[data-wf="eBody"]'); if (el) { el.focus(); el.setSelectionRange(el.value.indexOf("\n\n") + 2, el.value.indexOf("\n\n") + 2); } }, 30); break;
    case "reply": {
      const m = W.ns.messages.find((x) => x.id === b.dataset.id);
      W.f.compose = true; W.f.eTo = m.authorEmail || wf("eTo"); W.f.eSubj = /^re:/i.test(m.subject) ? m.subject : "Re: " + m.subject;
      const first = String(m.author || "").trim().split(/\s+/)[0];
      W.f.eBody = `Hi ${first || "there"},\n\n\n\nKind regards\n${(S.me && S.me.name) || ""}\n\n--- On ${shortDT(m.date)}, ${m.author || m.authorEmail} wrote:\n${m.body.split("\n").map((l) => "> " + l).join("\n").slice(0, 4000)}`;
      wRender(); $("wBody").scrollTop = 0; break;
    }
    case "cancelEmail": W.f.compose = false; ["eTo", "eCc", "eSubj", "eBody", "eStatus", "eFiles"].forEach((k) => delete W.f[k]); wRender(); break;
    case "eUnattach": W.f.eFiles.splice(Number(b.dataset.i), 1); wRender(); break;
    case "rcptSugg": { wRcptAdd(b.dataset.k, b.dataset.v); wRender(); break; }
    case "rmRcpt": { const k = b.dataset.k; W.f[k] = wAddrs(wf(k)).filter((e) => e !== b.dataset.v).join(", "); wRender(); break; }
    case "sendEmail": {
      const lastIn = (W.ns.messages || []).find((m) => m.incoming);
      const to = wAddrs(wf("eTo", "")).join(", ");
      const subject = wf("eSubj", lastIn && lastIn.subject ? (/^re:/i.test(lastIn.subject) ? lastIn.subject : "Re: " + lastIn.subject) : `Case ${n.number}: ${n.title}`).trim();
      const body = wf("eBody", "").trim();
      if (!to) { W.msg.email = { ok: false, text: "Add the client's email address in To." }; wRender(); break; }
      if (!body || /^Hi [^,]*,\s*Kind regards/.test(body.replace(/\s+/g, " ").trim())) { W.msg.email = { ok: false, text: "Write your message first." }; wRender(); break; }
      { const ph = body.match(/\[[^\]\n]{1,80}\]/g); if (ph && !confirm(`The message still has ${ph.length === 1 ? "a blank to fill in" : "blanks to fill in"}: ${[...new Set(ph)].join(", ")}\n\nSend it anyway?`)) break; }
      if (!confirm(`Send this email to ${to}${wAddrs(wf("eCc")).length ? ` (Cc ${wAddrs(wf("eCc")).join(", ")})` : ""} now? It's saved on case ${n.number} in NetSuite.`)) break;
      await wDo("email", async () => {
        const attachments = [];
        for (const f of W.f.eFiles || []) attachments.push({ name: f.name, base64: await fileToB64(f) });
        const inline = [];
        let text = body;
        // pictures in the message: connector version 8 puts them in the body; an older connector would drop them, so they go as attachments
        const oldConn = !S.demo && typeof NSCAP !== "undefined" && !(Number(NSCAP.version) >= 8);
        for (const p of (typeof picsSent === "function" ? picsSent("eBody") : [])) {
          const b64 = await fileToB64(p.file);
          if (oldConn) { attachments.push({ name: p.name, base64: b64 }); text = text.split(p.marker).join(`(see the attached picture: ${p.name})`); }
          else inline.push({ marker: p.marker, name: p.name, base64: b64 });
        }
        await nsAct("sendEmail", { caseId: wNsId(), to, cc: wAddrs(wf("eCc")).join(", "), subject, body: text, attachments, inline, status: wf("eStatus") || "" });
        W.f.compose = false; ["eTo", "eCc", "eSubj", "eBody", "eStatus", "eFiles", "eBodyPics", "eBodyPicN"].forEach((k) => delete W.f[k]);
        await wAfterNs();
      }, `Email sent to ${to} and saved on the case.`);
      break;
    }
    case "more": W.showAll[b.dataset.id] = true; wRender(); break;
    case "moreTime": W.showAll.time = true; wRender(); break;
    case "showAll": W.showAll[b.dataset.k] = !W.showAll[b.dataset.k]; wRender(); break;
    case "nsFile": {
      await wDo("file", async () => { const r = await nsAct("file", { fileId: b.dataset.id }); saveBlob(b64ToBlob(r.base64, mimeOf(r.name)), r.name || b.dataset.name); }, `${b.dataset.name} downloaded.`);
      break;
    }
    case "doFile": {
      const d = W.dos[Number(b.dataset.id)], f = d && d.attachments[Number(b.dataset.i)];
      if (f) await wDo("file", () => doDownload(f.url, f.name), `${f.name} downloaded.`);
      break;
    }
    case "taskDone": {
      const id = b.dataset.id, t = W.ns.tasks.find((x) => x.id === id);
      await wDo("task" + id, async () => { await nsAct("completeTask", { taskId: id }); await wAfterNs(); }, "");
      W.msg.task = W.msg["task" + id] && !W.msg["task" + id].ok ? W.msg["task" + id] : { ok: true, text: `Done: ${t ? t.title : "task"}.` }; delete W.msg["task" + id]; wRender();
      break;
    }
    case "tmQuick": W.f.tmTime = fmtHM(Number(b.dataset.v)); wRender(); break;
    case "saveAct": {
      const to = wf("acTo", ""), task = to ? ((W.ns && W.ns.tasks) || []).find((t) => String(t.id) === String(to)) : null;
      const title = String(wf("acTitle", "")).trim(), notes = String(wf("acNotes", "")).trim();
      const raw = String(wf("tmTime", "")).trim(), mins = ENGINE.parseDuration(raw);
      if (!to && !title) { W.msg.act = { ok: false, text: "Give the task a title first." }; wRender(); const f = $("acTitle"); if (f) f.focus(); break; }
      if (!notes) { W.msg.act = { ok: false, text: "Fill in What did you do - Detailed feedback required." }; wRender(); const f = $("acNotes"); if (f) f.focus(); break; }
      if (raw && !mins) { W.msg.act = { ok: false, text: "Enter the time spent as h:mm, for example 0:45 or 1:15." }; wRender(); break; }
      if (to && !mins) { W.msg.act = { ok: false, text: "Enter the extra time spent on this activity." }; wRender(); break; }
      if (mins > 12 * 60 && !confirm(`Log ${fmtHM(mins)}? That's more than 12 hours.`)) break;
      const date = wf("acDate", dateIso(new Date())), keepOpen = !to && !!wf("acOpen");
      const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + (tomorrow.getDay() === 5 ? 3 : tomorrow.getDay() === 6 ? 2 : 1));
      const extra = keepOpen ? { due: wf("tDue", dateIso(tomorrow)), priority: wf("tPri", "MEDIUM") } : {};
      await wDo("act", async () => {
        if (to) await nsLogTime({ caseId: wNsId(), date, minutes: mins, memo: notes, notes, taskId: to });
        else if (mins) await nsLogTime({ caseId: wNsId(), date, minutes: mins, memo: notes, notes, taskTitle: title, done: !keepOpen, ...extra });
        else await nsAct("addTask", { caseId: wNsId(), title, notes, date, done: !keepOpen, ...extra });
        ["acTo", "acTitle", "acNotes", "acDate", "acOpen", "tmTime", "tDue", "tPri"].forEach((k) => delete W.f[k]);
        await wAfterNs();
      }, to ? `${fmtHM(mins)} added to “${task ? task.title : "the activity"}”.` : `Activity saved${keepOpen ? " (open)" : " as Completed"}${mins ? ` with ${fmtHM(mins)}` : ""}: ${title}.`);
      break;
    }
    case "reassignCase": {
      const email = wf("reCase"); const who = people().find((p) => lc(p.email) === email);
      if (!who) { W.msg.reCase = { ok: false, text: "Choose who should take the case." }; wRender(); break; }
      const ci = wCase();
      await wDo("reCase", async () => {
        const r = await nsAct("assignCase", { caseId: wNsId(), email: who.email });
        const d = tabCrm(); if (d && d.rows[W.caseKey]) d.rows[W.caseKey].assigned = (r && r.name) || who.name;
        if (W.ns && W.ns.case) W.ns.case.assignedText = (r && r.name) || who.name;
        hubLog("allocate", `Case ${W.caseKey} reassigned to ${who.name} by ${(S.me && S.me.name) || ""}`);
        // Teams: the case is theirs (once; not when they put it on their own name). Unticked: no message, and the watcher won't send one either.
        if (wf("reCaseTeams", "1") && asCfg().notifyTeams !== false) await asTellOnce(W.caseKey, ci || { key: W.caseKey }, who, `${(S.me && S.me.name) || "a colleague"} passed it to you`, "manual");
        else asToldMark(W.caseKey, who.email, "no message (unticked)");
        delete W.f.reCase; setTimeout(nsRefreshSoon, 1500);
      }, `Case reassigned to ${String(who.name).replace(/\.$/, "")}.`);
      break;
    }
    case "reassignDo": case "unassignDo": {
      const id = Number(b.dataset.id), d = W.dos[id];
      const who = a === "unassignDo" ? null : wResolvePerson(wf("reDo" + id), wDoPeople());
      if (a === "reassignDo" && !who) { W.msg.reDo = { ok: false, text: "Type or pick the person's name or email." }; wRender(); break; }
      await wDo("reDo", async () => {
        await doPatch(id, [{ op: "test", path: "/rev", value: d.rev }, who ? { op: "add", path: "/fields/System.AssignedTo", value: who.email } : { op: "remove", path: "/fields/System.AssignedTo" }].filter((o) => o.op !== "test" || o.value !== undefined));
        const it = doById(id); if (it) { it.assignedName = who ? who.name : ""; it.assignedEmail = who ? who.email : ""; }
        if (who && wf("reDoTeams", "1")) await wTellReassigned(who.email, "a DevOps item", `DevOps ${id} · ${esc(d.f[DOF.title] || "")}`);
        delete W.f["reDo" + id]; await wLoadDo(id); setTimeout(() => refresh(), 500);
      }, who ? `DevOps ${id} reassigned to ${String(who.name).replace(/\.$/, "")}.` : `DevOps ${id} is now unassigned.`);
      if (W.msg.reDo && !W.msg.reDo.ok && /rev|conflict|changed/i.test(W.msg.reDo.text)) { W.msg.reDo.text = "Someone changed this item in the meantime. It has been reloaded, so check it and try again."; wLoadDo(id); }
      else if (W.msg.reDo && !W.msg.reDo.ok && /identity|AssignedTo|unknown/i.test(W.msg.reDo.text)) W.msg.reDo.text = "DevOps doesn't know that person. Check the email address, or ask them to sign in to DevOps once.";
      break;
    }
    case "doState": {
      const id = Number(b.dataset.id), d = W.dos[id], to = wf("doState" + id, d.f[DOF.state]);
      if (to === d.f[DOF.state]) { W.msg.doState = { ok: false, text: "Pick a different state first." }; wRender(); break; }
      await wDo("doState", async () => { await doPatch(id, [{ op: "test", path: "/rev", value: d.rev }, { op: "add", path: "/fields/System.State", value: to }].filter((o) => o.op !== "test" || o.value !== undefined)); delete W.f["doState" + id]; await wLoadDo(id); setTimeout(() => refresh(), 500); }, `DevOps ${id} is now ${to}.`);
      if (W.msg.doState && !W.msg.doState.ok && /rev|conflict|changed/i.test(W.msg.doState.text)) { W.msg.doState.text = "Someone changed this item in the meantime. It has been reloaded, so check it and try again."; wLoadDo(id); }
      break;
    }
    case "doComment": {
      const id = Number(b.dataset.id), text = wf("dc").trim(), d = W.dos[id];
      if (!text) { W.msg.dc = { ok: false, text: "Write something first." }; wRender(); break; }
      const mn = typeof mnBuild === "function" ? await mnBuild(text, W.f.dcMentions || {}) : { html: null, tagged: [], unknown: [] };
      if (mn.unknown.length && !confirm(`The Hub couldn't tell who ${mn.unknown.map((w) => "@" + w).join(", ")} ${mn.unknown.length === 1 ? "is" : "are"}, so ${mn.unknown.length === 1 ? "that name" : "those names"} won't be tagged.\n\nTip: type @ and pick the person from the list.\n\nPost anyway?`)) break;
      await wDo("dc", async () => {
        // pasted pictures: upload each to DevOps and show it where «Picture N» is in the comment
        let html = mn.html || `<div>${esc(text).replace(/\r?\n/g, "<br>")}</div>`;
        const pics = typeof picsSent === "function" ? picsSent("dc") : [];
        for (const p of pics) { const url = await doPicUpload(d.project, p); html = html.split(esc(p.marker)).join(`<br><img src="${esc(url)}" alt="${esc(p.name)}"><br>`).split(p.marker).join(`<br><img src="${esc(url)}" alt="${esc(p.name)}"><br>`); }
        await doComment(id, d.project, text, html); delete W.f.dc; delete W.f.dcMentions; delete W.f.dcPics; delete W.f.dcPicN; await wLoadDo(id); W.hist = null; }, `Posted to DevOps ${id}${mn.tagged.length ? ` and tagged ${mn.tagged.join(", ")}` : ""}.`);
      break;
    }
    case "linkDo": {
      const id = Number(String(wf("linkNr")).replace(/\D/g, ""));
      if (!id) { W.msg.link = { ok: false, text: "Type a DevOps number." }; wRender(); break; }
      if (W.ids.includes(id)) { W.msg.link = { ok: false, text: `DevOps ${id} is already linked.` }; wRender(); break; }
      await wDo("link", async () => {
        const d = await doDetails(id);                                   // check it exists first
        W.dos[id] = d;
        if (wNsId()) await wSetDevopsOnCase([id]);
        try { await wSetCaseNrOnDevops(id); } catch (x) { /* optional */ }
        W.ids.push(id); W.doSel = id; delete W.f.linkNr; await wAfterNs(); setTimeout(() => refresh(), 500);
      }, `DevOps ${id} is linked to case ${ci.key}.`);
      break;
    }
    case "create": W.f.create = true; wRender(); break;
    case "createCancel": W.f.create = false; wRender(); break;
    case "doCreate": {
      const projects = [...new Set(devopsAll().map((i) => i.project).filter(Boolean))].sort();
      if (!String(wf("cTitle", "")).trim()) { W.msg.create = { ok: false, text: "Give it a subject." }; wRender(); break; }
      const aht = projects.find((x) => lc(x) === lc(DOC_AREA.split("\\")[0]));
      const proj = wf("cProj", (HUB.cfg && HUB.cfg.supportProject && projects.includes(HUB.cfg.supportProject) ? HUB.cfg.supportProject : aht || projects[0]) || ""), type = wf("cType", (W.f.cTypes || []).find(isSupportType) || (W.f.cTypes || ["Bug"])[0]);
      await wDo("create", async () => {
        const r = await doCreateItem(proj, type);
        const id = Number(r.id);
        if (wNsId()) await wSetDevopsOnCase([id]);
        hubLog("devops", `${type} ${id} created from case ${ci.key} by ${(S.me && S.me.name) || ""}`);
        W.ids.push(id); W.doSel = id; W.f.create = false; Object.keys(W.f).filter((k) => /^c[A-Z]|^cf:/.test(k)).forEach((k) => delete W.f[k]);
        await wLoadDo(id); await wAfterNs(); setTimeout(() => refresh(), 800);
      }, `Created DevOps item and linked it to case ${ci.key}.`);
      break;
    }
  }
});
/* open the small NetSuite window straight from the click (browsers allow windows only on a click) */
function wConnectNs() {
  if (!nsCanRun()) { banner("warn", "NetSuite updates are switched off or not set up. Open <b>Account</b> (bottom left) and click <b>Go live</b> under NetSuite CRM."); return; }
  if (!(S.nsWin && !S.nsWin.closed)) {
    const win = openNsWindow();
    if (!win) { banner("err", "The browser blocked the NetSuite window. Allow pop-ups for the Hub and try again."); return; }
    if (NSBG.frame) { NSBG.frame.remove(); NSBG.frame = null; }
    S.nsWin = win; S.nsLive = true; NSBG.mode = "window"; updateNsState();
  }
  wRender();
  const seq = W.seq; let tries = 0;
  const wait = setInterval(() => { tries++; if (seq !== W.seq || tries > 40) { clearInterval(wait); return; } if (nsCan("case")) { clearInterval(wait); wLoadNs(); } }, 500);
}
const mimeOf = (name) => ({ pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", csv: "text/csv", txt: "text/plain", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", zip: "application/zip" }[String(name || "").split(".").pop().toLowerCase()] || "application/octet-stream");
$("work").addEventListener("close", () => { W.open = false; });
$("work").addEventListener("click", (e) => { if (e.target === $("work")) $("work").close(); });

/* ---------- sample data: a pretend NetSuite and DevOps that live in this browser tab ---------- */
const DEMO_W = { ns: {}, do: {} };
const demoStates = () => [{ name: "New" }, { name: "Active" }, { name: "Resolved" }, { name: "Closed" }];
function demoCase(id) {
  if (DEMO_W.ns[id]) return DEMO_W.ns[id];
  const k = String(id).replace(/^d/, ""), ci = caseInfo(k) || { key: k, subject: "Sample case", client: "Sample client" };
  const h = (n) => new Date(Date.now() - n * 3600000).toISOString();
  const statuses = [{ id: "1", name: "Not Started" }, { id: "2", name: "In Progress" }, { id: "3", name: "Waiting on client" }, { id: "4", name: "Escalated" }, { id: "5", name: "Closed" }];
  const st = statuses.find((s) => lc(s.name) === lc(ci.status)) || statuses[1];
  const mandatory = [["title", "Subject", ci.subject || "Sample case"], ["company", "Company", ci.client || "Sample client"], ["status", "Status", st.name], ["priority", "Priority", "Medium"], ["custevent_aht_category", "AHT|CATEGORY", ci.category || ""], ["custevent_aht_product", "Product", ci.product || ""], ["origin", "Origin", "E-mail"]]
    .map(([fid, label, value]) => ({ id: fid, label, value: String(value || ""), empty: !String(value || "").trim() }));
  return (DEMO_W.ns[id] = {
    case: { id, number: ci.key, title: ci.subject, status: st.id, statusText: st.name, priority: "2", priorityText: "Medium", company: "55", companyText: ci.client, contact: "77", contactText: "Thandi Nkosi", categoryId: "3", subcategoryId: "31", subcategory: "Exports", subcategoryField: "custevent_sub_category", typeField: "category", typeId: "1", type: "System issue - Customer environment", companyCode: "C1042", practice: "0123456", contactEmail: "thandi@" + String(ci.client || "client").toLowerCase().replace(/[^a-z]/g, "").slice(0, 12) + ".co.za", email: "", phone: "011 555 0101", assigned: "7", assignedText: ci.assigned || "You", origin: "Email", category: "Software issue", description: "Good day,\nThe export is still missing the tax line." + (DEMO_MENTION[ci.key] ? ` Our IT says it's logged under DevOps ${DEMO_MENTION[ci.key]}.` : "") + "\nRegards", created: ci.created || h(24 * 12), modified: ci.modified || h(30), devopsField: "custevent_devops_nr", devops: (ci.devops || []).join(", ") },
    statuses, mandatory, priorities: [{ id: "1", name: "High" }, { id: "2", name: "Medium" }, { id: "3", name: "Low" }],
    messages: [
      { id: "m3", date: h(30), author: "Thandi Nkosi", authorEmail: "thandi@client.co.za", to: "support@aht.co.za", cc: "sam.botha@client.co.za, finance@client.co.za", subject: "RE: " + ci.subject, body: "Hi,\n\nAny news on this? Our month-end is on Friday and we need the export to work.\n\nThanks\nThandi", html: '<p>Hi,</p><p>Any news on this? Our month-end is on <b>Friday</b> and we need the export to work. This is what we see:</p><p><img src="cid:export-error.png@01DB4F2A"></p><p>Thanks<br>Thandi</p>', incoming: true, attachments: [{ id: "f2", name: "export-error.png", size: 182000 }, { id: "f4", name: "settings-screen.jpg", size: 96000 }] },
      { id: "m2", date: h(24 * 8), author: (S.me && S.me.name) || "You", authorEmail: "", to: "thandi@client.co.za", cc: "", subject: "RE: " + ci.subject, body: "Hi Thandi,\n\nThanks for reporting this. We've logged it with our developers and will keep you updated.\n\nKind regards", incoming: false, attachments: [] },
      { id: "m1", date: h(24 * 9), author: "Thandi Nkosi", authorEmail: "thandi@client.co.za", to: "support@aht.co.za", cc: "", subject: ci.subject, body: "Good day,\n\nWhen we run the export the tax line is missing. Please see the attached file.\n\nRegards\nThandi", incoming: true, attachments: [{ id: "f1", name: "export-sample.csv", size: 4200 }] },
    ],
    files: [{ id: "f3", name: "client-setup-notes.pdf", size: 96000, date: h(24 * 10) }],
    contacts: [{ id: "77", name: "Thandi Nkosi", email: "thandi@client.co.za", title: "Finance manager", phone: "011 555 0101" }, { id: "78", name: "Sam Botha", email: "sam.botha@client.co.za", title: "Financial director", phone: "" }, { id: "79", name: "Grace Mokoena", email: "grace@client.co.za", title: "IT", phone: "082 555 0199" }, { id: "80", name: "Reception", email: "", title: "", phone: "011 555 0100" }],
    categories: DEMO_CATS.map(([id, name]) => ({ id, name })), subcategories: DEMO_SUBS["3"],
    types: DEMO_TYPES.map(([id, name]) => ({ id, name })),
    escalation: { to: ci.escalatedTo ? [{ id: (DEMO_ESC.find((x) => lc(x.name) === lc(ci.escalatedTo)) || { id: "699" }).id, name: ci.escalatedTo, email: "" }] : [], options: DEMO_ESC.some((x) => lc(x.name) === lc(ci.escalatedTo || "")) || !ci.escalatedTo ? DEMO_ESC.slice() : [...DEMO_ESC, { id: "699", name: ci.escalatedTo }], message: "" },
    sender: { shared: true, name: "AHT Support" },
    tasks: [{ id: "t1", title: "Call Thandi to confirm the export settings", status: "NOTSTART", statusText: "Not Started", due: h(-24), assigned: "You", priority: "High", notes: "" },
      { id: "t0b", title: "Remote session: reproduced the export problem", status: "COMPLETE", statusText: "Completed", completed: h(30), due: "", assigned: "Lerato M.", priority: "Medium", notes: "Connected to the client's PC with Thandi.\nThe export stops at 512 lines when the date range crosses month-end.\nSaved the log and screenshots on the case; logged DevOps for the fix." },
      { id: "t0a", title: "First call with the client", status: "COMPLETE", statusText: "Completed", completed: h(52), due: "", assigned: "You", priority: "Medium", notes: "Thandi reported the export misses lines. Asked for the date range and a sample file." }],
    time: [{ date: h(24 * 8), who: (S.me && S.me.name) || "You", minutes: 45, memo: "Reproduced the issue" }, { date: h(24 * 9), who: "Lerato M.", minutes: 30, memo: "First response" }],
    errors: [],
  });
}
const DEMO_MENTION = { "10431": "2271" };
const DEMO_TYPES = [["1", "System issue - Customer environment"], ["2", "System issue - AHT"], ["3", "Training"], ["4", "Change request"]];
const DEMO_ESC = [{ id: "601", name: "Dealer Support" }, { id: "602", name: "Corporate Support" }, { id: "603", name: "Development" }, { id: "604", name: "Finance" }, { id: "605", name: "Implementations" }];
const DEMO_CATS = [["1", "Question"], ["2", "Setup"], ["3", "Software issue"], ["4", "Data fix"]];
const DEMO_SUBS = { "1": [{ id: "11", name: "How to" }, { id: "12", name: "Licensing" }], "2": [{ id: "21", name: "New company" }, { id: "22", name: "Users" }], "3": [{ id: "31", name: "Exports" }, { id: "32", name: "Payslips" }, { id: "33", name: "Tax" }], "4": [{ id: "41", name: "Payroll data" }] };
const DEMO_COMPANIES = [{ id: "55", code: "C1042", name: "Hopelands Farming", practice: "0123456", phone: "011 555 0100" }, { id: "56", code: "C2087", name: "Clover Industries", practice: "0456789", phone: "012 555 2200" }, { id: "57", code: "C3101", name: "Cloverleaf Dental", practice: "0789012", phone: "021 555 7700" }];
async function demoNs(action, p) {
  await new Promise((r) => setTimeout(r, 250));
  const c = p.caseId ? demoCase(p.caseId) : null;
  switch (action) {
    case "case": return JSON.parse(JSON.stringify(c));
    case "setStatus": { const s = c.statuses.find((x) => x.id === p.status); c.case.status = s.id; c.case.statusText = s.name; c.case.modified = new Date().toISOString(); return { ok: true }; }
    case "setDevops": c.case.devops = p.value; return { ok: true };
    case "assignCase": { const who = people().find((x) => lc(x.email) === lc(p.email)); if (c && p.securityCheck) c.case.securityCheck = true; S.demoLastAssign = { ...p }; return { ok: true, employeeId: "1", name: who ? who.name : p.email, securityField: p.securityCheck ? "custevent_security_check" : "" }; }
    case "suggestClient": { const mail = lc(p.email), dom = mail.split("@")[1] || ""; return { ok: true, contacts: [], companies: DEMO_COMPANIES.filter((x) => (dom && lc(x.email || "").endsWith("@" + dom)) || (p.text && x.practice && String(p.text).includes(x.practice))).map((x) => ({ ...x, why: x.practice && String(p.text || "").includes(x.practice) ? `practice number ${x.practice} in the email` : `same email domain (@${dom})` })) }; }
    case "newCaseForm": return demoNewCaseForm(p);
    case "phoneLookup": { const k = phoneKey(p.phone); const co = DEMO_COMPANIES.find((x) => phoneKey(x.phone) === k); return { ok: true, contacts: k === phoneKey("011 555 0101") ? [{ id: "c1", name: "Thandi Mokoena", email: "thandi@cloverleaf.co.za", phone: "011 555 0101", companyId: "57", companyName: (DEMO_COMPANIES.find((x) => x.id === "57") || {}).name || "Cloverleaf Dental" }] : [], companies: co ? [{ id: co.id, code: co.code, name: co.name, phone: co.phone, practice: co.practice, why: "the client's phone number" }] : [] }; }
    case "createCase": { const n = String(206000 + Math.floor(Math.random() * 900)); S.demoLastCreate = { ...p.values }; return { ok: true, id: "9" + n, number: n, assigned: p.values.assignedEmail ? (people().find((x) => lc(x.email) === lc(p.values.assignedEmail)) || {}).name || "" : "" }; }
    case "securityCheck": c.case.securityCheck = true; return { ok: true, field: "custevent_security_check" };
    case "assignedBy": return { ok: true, by: (S.demoAssignedBy !== undefined ? S.demoAssignedBy : "Michael du Plessis"), to: "", at: new Date().toISOString() };
    case "addTask": c.tasks.unshift({ id: "t" + Date.now(), title: p.title, status: p.done === false ? "NOTSTART" : "COMPLETE", statusText: p.done === false ? "Not Started" : "Completed", completed: p.done === false ? "" : new Date().toISOString(), due: p.due ? new Date(p.due).toISOString() : "", assigned: "You", priority: p.priority ? p.priority[0] + p.priority.slice(1).toLowerCase() : "", notes: p.notes || "" }); return { ok: true };
    case "completeTask": Object.values(DEMO_W.ns).forEach((x) => x.tasks.forEach((t) => { if (t.id === p.taskId) { t.status = "COMPLETE"; t.statusText = "Completed"; t.completed = new Date().toISOString(); } })); return { ok: true };
    case "logTime": {
      let t = p.taskId ? c.tasks.find((y) => String(y.id) === String(p.taskId)) : null;
      if (p.taskId && !t) throw new Error("That task is not on this case.");
      if (!t) { t = { id: "t" + Date.now(), title: p.taskTitle || p.memo || "Support work", status: p.done === false ? "NOTSTART" : "COMPLETE", statusText: p.done === false ? "Not Started" : "Completed", due: "", assigned: "You", priority: "Medium", notes: p.memo || "", completed: p.done === false ? "" : new Date().toISOString() }; c.tasks.unshift(t); }
      c.time.unshift({ date: new Date(p.date).toISOString(), who: (S.me && S.me.name) || "You", minutes: p.minutes, memo: p.memo || "", taskId: t.id, task: t.title });
      return { ok: true, taskId: t.id, newTask: !p.taskId };
    }
    case "sendEmail": c.messages.unshift({ id: "m" + Date.now(), date: new Date().toISOString(), author: (S.me && S.me.name) || "You", authorEmail: "", to: p.to, cc: p.cc || "", subject: p.subject, body: p.body,
      html: (p.inline || []).length ? (p.inline || []).reduce((h, x) => h.split(esc(x.marker)).join(`<img src="data:image/png;base64,${x.base64}" alt="${esc(x.name)}">`), esc(p.body).replace(/\n/g, "<br>")) : "", incoming: false, attachments: (p.attachments || []).map((a, i) => ({ id: "x" + i, name: a.name, size: Math.round(a.base64.length * 0.75) })) });
      if (p.status) { const s = c.statuses.find((x) => x.id === p.status); if (s) { c.case.status = s.id; c.case.statusText = s.name; } } return { ok: true };
    case "file": { const pic = { f1: "", f2: "export-error.png", f4: "settings-screen.jpg" }[p.fileId]; return pic ? { name: pic, base64: SAMPLE_PNG } : { name: "sample.txt", base64: btoa("Sample file from the Support Hub sample data.") }; }
    case "subcats": return { field: "custevent_sub_category", options: DEMO_SUBS[p.category] || [] };
    case "setCategory": { if (p.category !== undefined) { const k = DEMO_CATS.find(([id]) => id === p.category); c.case.categoryId = p.category; c.case.category = k ? k[1] : ""; c.subcategories = DEMO_SUBS[p.category] || []; }
      if (p.subcategory !== undefined) { const sb = (DEMO_SUBS[c.case.categoryId] || []).find((x) => x.id === p.subcategory); c.case.subcategoryId = p.subcategory; c.case.subcategory = sb ? sb.name : ""; }
      if (p.type !== undefined) { const ty = DEMO_TYPES.find(([id]) => id === p.type); c.case.typeId = p.type; c.case.type = ty ? ty[1] : ""; }
      if (p.priority) { const pr = c.priorities.find((x) => x.id === p.priority); c.case.priority = p.priority; c.case.priorityText = pr ? pr.name : ""; }
      return { ok: true }; }
    case "escalate": { const E = c.escalation; (p.to || []).forEach((id) => { if (!E.to.some((x) => x.id === id)) { const o = E.options.find((x) => x.id === id); E.to.push({ id, name: o ? o.name : id, email: "" }); } });
      if (p.message) E.message = p.message; const s = c.statuses.find((x) => /escalat/i.test(x.name)); c.case.status = s.id; c.case.statusText = s.name; c.case.escalatedTo = E.to.map((x) => x.name).join(", "); return { ok: true, status: s.id, to: E.to }; }
    case "deescalate": { const E = c.escalation, before = E.to.length; E.to = p.all ? [] : E.to.filter((x) => !(p.remove || []).includes(x.id));
      let st = ""; if (p.status || !E.to.length) { const s = p.status ? c.statuses.find((x) => x.id === p.status) : c.statuses.find((x) => /in\s*progress/i.test(x.name)); st = s.id; c.case.status = s.id; c.case.statusText = s.name; }
      c.case.escalatedTo = E.to.map((x) => x.name).join(", "); return { ok: true, removed: before - E.to.length, left: E.to.length, status: st }; }
    case "timeTotals": { const days = Math.max(1, Math.round((new Date(p.to) - new Date(p.from)) / 86400000) + 1);
      return { from: p.from, to: p.to, people: people().filter((x) => x.email && !isDev(x)).map((x, i) => ({ employee: String(100 + i), name: x.name, email: x.email, minutes: ((i * 37 + 95) % 240 + 30) * Math.min(days, 22), entries: 3 * Math.min(days, 22) })) }; }
    case "searchCompany": { const q = lc(p.q); return { results: DEMO_COMPANIES.filter((x) => lc(`${x.name} ${x.code} ${x.practice}`).includes(q)) }; }
    case "setCompany": { const co = DEMO_COMPANIES.find((x) => x.id === p.companyId) || { id: p.companyId, name: c.case.companyText };
      if (co.id !== c.case.company) { c.case.company = co.id; c.case.companyText = co.name; c.case.companyCode = co.code; c.case.practice = co.practice; c.contacts = co.id === "56" ? [{ id: "90", name: "Pieter Venter", email: "pieter@clover.co.za", title: "Payroll", phone: "" }] : []; }
      const ct = c.contacts.find((x) => x.id === p.contactId); c.case.contact = ct ? ct.id : ""; c.case.contactText = ct ? ct.name : ""; c.case.contactEmail = ct ? ct.email : ""; return { ok: true }; }
    case "addContact": { const id = "c" + Date.now(); const name = [p.firstName, p.lastName].filter(Boolean).join(" "); c.contacts.push({ id, name, email: p.email || "", title: p.title || "", phone: p.phone || "" });
      if (p.setOnCase) { c.case.contact = id; c.case.contactText = name; c.case.contactEmail = p.email || ""; } return { ok: true, id }; }
  }
  throw new Error("Unknown action");
}
function demoDo(id) {
  if (DEMO_W.do[id]) return DEMO_W.do[id];
  const it = doById(id) || { id, title: "Sample DevOps item", state: "Active", project: "Sample" };
  const t0 = new Date(); t0.setDate(t0.getDate() - ((t0.getDay() + 6) % 7));
  const s = new Date(t0), f = new Date(t0); f.setDate(f.getDate() + 11);
  const h = (n) => new Date(Date.now() - n * 3600000).toISOString();
  return (DEMO_W.do[id] = { id, project: it.project, url: it.url, rev: 3,
    f: { [DOF.title]: it.title, [DOF.type]: it.type || "Bug", [DOF.state]: it.state, [DOF.reason]: "", [DOF.assigned]: { displayName: it.assignedName || "Dev team" }, [DOF.iteration]: `${it.project}\\Sprint 24`,
      [DOF.priority]: 2, [DOF.created]: h(24 * 7), [DOF.createdBy]: { displayName: "Lerato M." }, [DOF.changed]: it.changed || h(20), [DOF.target]: it.due || new Date(f.getTime() - 86400000).toISOString(),
      [DOF.original]: 8, [DOF.completed]: 5, [DOF.remaining]: 3, [DOF.tags]: "Support Hub; Payroll", [DOF.area]: it.project,
      [DOF.repro]: "<div>1. Open <b>Exports</b><br>2. Run the month-end export<br>3. The tax line is missing</div><img src=\"https://dev.azure.com/x/_apis/wit/attachments/1\" alt=\"screenshot\">" + "<scr" + "ipt>alert(1)</scr" + "ipt>" },
    iter: { path: `${it.project}\\Sprint 24`, start: s.toISOString(), finish: f.toISOString() }, states: demoStates(),
    comments: [{ id: 2, text: "<div>Fix is in testing, should be ready this week. <a href=\"https://dev.azure.com/x\">Build 1.4.2</a></div>", createdDate: h(20), createdBy: { displayName: "Dev team" } },
               { id: 1, text: "<div>Reproduced with the client's export file.</div>", createdDate: h(24 * 5), createdBy: { displayName: "Lerato M." } }],
    attachments: [{ url: "", name: "export-error.png", size: 182000, date: h(24 * 6) }] });
}
function demoDoPatch(id, ops) {
  const d = demoDo(id);
  ops = ops.map((o) => (o.path === "/fields/System.AssignedTo" && o.value ? { ...o, value: { displayName: ((people().find((p) => lc(p.email) === lc(o.value)) || {}).name) || o.value, uniqueName: o.value } } : o));
  ops.forEach((o) => { if (o.path === "/fields/System.State") { d.f[DOF.state] = o.value; const it = doById(id); if (it) it.state = o.value; } else if (o.path.startsWith("/fields/")) d.f[o.path.slice(8)] = o.value; });
  d.rev++; return {};
}

/* closing the case panel (button, Esc): the screen behind it shows what changed */
$("work").addEventListener("close", () => { if (typeof hubRedrawSoon === "function") hubRedrawSoon(); });

/* =====================================================================
   AHT Support Hub – DevOps numbers named in a case's subject or description link the case.
   Descriptions come from the saved search (a Description column), or are read from NetSuite for open cases
   (connector version 8, "caseTexts") after every DevOps refresh and every DevOps change made by the Hub.
   "DevOps 2201", "DO#2201", "ADO-2201", "work item 2201"… are linked automatically when NetSuite is live:
   the number goes into the case's DevOps field, and the case number into the DevOps item.
   15 Dec 2026: every link is made in both systems automatically, whichever of the three places names it:
     1. the case's DevOps field (the DevOps item gets the case number),
     2. the DevOps item's Case Number field (the case gets the DevOps number),
     3. a DevOps number in the case subject or description (both get it). A plain number that matches a DevOps item is
        linked when it's in the subject; in a description it's only suggested (descriptions are full of other numbers).
   Each pair is done once: removing a link by hand isn't undone by the Hub.
   ===================================================================== */
const AL = { running: false };
const alOn = () => !(HUB.cfg && HUB.cfg.autoLinkSubject === false);
const alKey = (k, id) => `${k}|${id}`;
const alDone = () => store.get("sh.autoLinked", {});
const alIgnored = () => store.get("sh.subjIgnore", {});
const alCanWrite = () => S.demo || (typeof nsLiveNow === "function" && nsLiveNow() && nsCan("setDevops"));

/** Link one case and one DevOps item in both systems. */
async function alLink(k, id, from) {
  const d = tabCrm(), row = d && d.rows[k];
  if (!row) throw new Error(`Case ${k} isn't in the Hub's CRM data.`);
  const nsId = row.nsId || (S.demo ? "d" + k : "");
  if (!nsId) throw new Error(`Case ${k} has no NetSuite internal ID in the saved search, so the Hub can't update it.`);
  const next = [...new Set([...(row.devops || []).map(Number), Number(id)])];
  await nsAct("setDevops", { caseId: nsId, value: next.join(", ") });
  row.devops = next;
  const it = doById(id);
  if (it && !it.crm && (crmFieldList().length || S.demo)) {
    try {
      if (S.demo) [...(S.items || []), ...(S.team || []), ...(S.linked || []), ...(S.closed || [])].forEach((x) => { if (x && Number(x.id) === Number(id)) x.crm = String(k); });
      else await setCaseNrOnDevops(id, k);
    } catch (e) { /* the case side is what matters; the Links screen shows the rest */ }
  }
  const pr = ((HUB.links && HUB.links.problems) || []).find((p) => p.kind === "inSubject" && p.caseKey === String(k) && Number(p.devopsId) === Number(id));
  hubLog("link", `Case ${k} linked to DevOps ${id} (${from ? `from ${from}` : `named in the case ${(pr && pr.where) || "subject"}`})`);
}

/* ---------- case descriptions (kept in this browser: case -> { text, mod, at }) ---------- */
const alDescs = () => { if (!AL.descs) AL.descs = store.get("sh.caseDesc", {}); return AL.descs; };
function alDescSet(k, text, mod) {
  const d = alDescs(); d[String(k)] = { text: String(text || "").slice(0, 4000), mod: mod || "", at: new Date().toISOString(), ...(arguments[3] ? { email: String(arguments[3]).slice(0, 200) } : {}) };
  // keep it small: open cases only, at most 3,000
  const rows = (tabCrm() && tabCrm().rows) || {};
  Object.keys(d).forEach((x) => { if (rows[x] && rows[x].closed) delete d[x]; });
  const keys = Object.keys(d); if (keys.length > 3000) keys.sort((x, y) => String(d[x].at).localeCompare(String(d[y].at))).slice(0, keys.length - 3000).forEach((x) => delete d[x]);
  if (!S.demo) store.set("sh.caseDesc", d);
}
/** Read the descriptions of open cases that are new or changed since they were last read (one NetSuite request for up to 200). */
async function alFetchDescs(force) {
  if (S.demo || !tabCrm() || !(typeof nsLiveNow === "function" && nsLiveNow()) || !nsCan("caseTexts")) return 0;
  if (crmCols().description >= 0) return 0;                                         // the saved search has them already
  if (!force && AL.descAt && Date.now() - AL.descAt < 10 * 60000) return 0;
  AL.descAt = Date.now();
  const d = alDescs(), rows = tabCrm().rows;
  const want = Object.entries(rows).filter(([k, r]) => r && !r.closed && r.nsId && (!d[k] || (caseInfo(k) && caseInfo(k).modified && String(d[k].mod) !== String(caseInfo(k).modified.toISOString()))))
    .slice(0, 200);
  if (!want.length) return 0;
  const res = await nsAct("caseTexts", { caseIds: want.map(([, r]) => r.nsId) });
  const byNs = (res && res.texts) || {};
  const mails = (res && res.emails) || {};
  want.forEach(([k, r]) => { const ci = caseInfo(k); alDescSet(k, byNs[String(r.nsId)] || "", ci && ci.modified ? ci.modified.toISOString() : "", mails[String(r.nsId)] || ""); });
  return want.length;
}
/** Can this Hub write the case number into DevOps items? (DevOps connected and a Case Number field known) */
const alCanWriteDo = () => S.demo || (typeof connected === "function" && connected() && crmFieldList().length > 0);
/** What the Hub links by itself: the three ways a case and a DevOps item can name each other. */
function alAutoKinds(p) {
  if (p.kind === "missingOnDevops") return alCanWriteDo();                     // 1. the case lists it: write the case number on the DevOps item
  if (p.kind === "missingOnCase") return alCanWrite();                         // 2. the DevOps item names the case: add it to the case
  if (p.kind === "inSubject") return alCanWrite() && (p.sure || p.where === "subject");   // 3. named in the subject or description
  return false;
}
/** Runs after each refresh: makes every link complete in both systems, once per case and item. */
async function autoLinkSubjects() {
  if (AL.running || !alOn() || !HUB.links || !tabCrm()) return;
  const done = alDone(), me = S.me && (S.me.name || S.me.email);
  const rows = tabCrm().rows;
  const todo = HUB.links.problems.filter((p) => alAutoKinds(p) && !done[alKey(p.caseKey, p.devopsId)] && !alIgnored()[alKey(p.caseKey, p.devopsId)] && rows[p.caseKey] && !rows[p.caseKey].closed
    && (HUB.role === "admin" || (me && ENGINE.samePerson(rows[p.caseKey].assigned, me)))).slice(0, 20);
  if (!todo.length) return;
  AL.running = true;
  const ok = [];
  try {
    for (const p of todo) {
      try {
        if (p.kind === "missingOnDevops") { await setCaseNrOnDevops(p.devopsId, p.caseKey); hubLog("link", `Case number ${p.caseKey} written on DevOps ${p.devopsId} (the case lists it)`); }
        else await alLink(p.caseKey, p.devopsId, p.kind === "missingOnCase" ? "the DevOps item's case number" : "");
        done[alKey(p.caseKey, p.devopsId)] = { at: new Date().toISOString(), by: me || "", how: p.kind === "missingOnDevops" ? "case's DevOps field" : p.kind === "missingOnCase" ? "DevOps case number" : p.where || "subject" }; ok.push(p);
      }
      catch (e) { done[alKey(p.caseKey, p.devopsId)] = { at: new Date().toISOString(), err: String(e.message || e).slice(0, 200) }; }
    }
  } finally { store.set("sh.autoLinked", done); AL.running = false; }
  if (ok.length) {
    hubPrepare();
    // quiet, like the other automations: the link shows on the case, and Settings › Connections & data lists what was linked
    if (typeof render === "function" && S.view !== "links") render();
    if (S.view === "links") renderLinks();
  }
}
let alTimer = null;
/** After every refresh, and after every DevOps change the Hub makes (force): read new descriptions, then link. */
const alSoon = (force) => {
  clearTimeout(alTimer);
  alTimer = setTimeout(async () => {
    try { if (alOn() && (await alFetchDescs(force))) hubPrepare(); } catch (e) { AL.descErr = String(e.message || e); }
    autoLinkSubjects().catch(() => {});
  }, 1500);
};

/* ---------- Settings › Connections & data: the setting and the subject rows ---------- */
function alPanel() {
  const L = HUB.links, done = alDone(), ign = alIgnored();
  const rows = ((L && L.problems) || []).filter((p) => (p.kind === "inSubject" || p.kind === "subjectConflict") && !ign[alKey(p.caseKey, p.devopsId)]);
  const recent = Object.entries(done).filter(([, v]) => !v.err).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, 10);
  const errs = Object.entries(done).filter(([, v]) => v.err);
  const isAdmin = HUB.role === "admin";
  return `<section class="panel" id="alPanel"><h2>Linking cases and DevOps items</h2>
    <div class="help">The Hub makes every link complete in both systems, whichever place names it: <b>1.</b> the case's DevOps field (the DevOps item gets the case number), <b>2.</b> the DevOps item's Case Number field (the case gets the DevOps number), <b>3.</b> a DevOps number in the case subject or description, for example <i>DevOps 2201</i>, <i>DO#2201</i>, <i>ADO-2201</i> or <i>work item 2201</i> (both get it). A plain number that matches a DevOps item is linked when it's in the subject; in a description it's only suggested here, because descriptions are full of other numbers. A link someone removes by hand isn't put back.</div>
    <label class="wcheck" style="margin:6px 0 12px"><input type="checkbox" id="alOn" ${alOn() ? "checked" : ""} ${isAdmin ? "" : "disabled"}> <span>Link them automatically (NetSuite live for the case side, DevOps connected for the DevOps side)${isAdmin ? "" : " <span class=\"muted\">(the administrator decides)</span>"}</span></label>
    ${alOn() && !alCanWrite() ? '<div class="help" style="margin-top:0">Waiting for NetSuite: click <b>Go live</b> under Settings › Connections &amp; data. The Hub links them as soon as it can update cases.</div>' : ""}
    <div class="tablebox"><table style="min-width:820px"><thead><tr><th>Case</th><th>DevOps</th><th>Found in the subject</th><th></th></tr></thead><tbody>
    ${rows.map((p) => { const ci = caseInfo(p.caseKey) || {}; const fail = done[alKey(p.caseKey, p.devopsId)] && done[alKey(p.caseKey, p.devopsId)].err;
      return `<tr><td class="nowrap"><span class="refone">${refNum("crm", p.caseKey)}${ownerSub(caseOwner(p.caseKey))}</span></td><td class="nowrap"><span class="refone">${refNum("do", p.devopsId)}${ownerSub(doOwner(p.devopsId))}</span></td>
        <td><span style="display:block">${esc(ci.subject || "")}</span><span class="muted" style="font-size:12.5px">${esc(p.text)}${fail ? ` Couldn't link automatically: ${esc(fail)}` : ""}</span></td>
        <td class="nowrap">${p.kind === "subjectConflict" ? `<button class="btn2 small" type="button" data-open="${esc(caseUrl(ci) || "")}" ${caseUrl(ci) ? "" : "disabled"}>Open case in NetSuite</button>`
          : `<button class="btn small" type="button" data-al-link="${esc(p.caseKey)}" data-id="${p.devopsId}" ${alCanWrite() ? "" : 'disabled title="NetSuite needs to be live"'}>Link them</button>${p.sure ? "" : ` <button class="btn2 small" type="button" data-al-ignore="${esc(p.caseKey)}" data-id="${p.devopsId}">Not a DevOps number</button>`}`}</td></tr>`; }).join("")
      || '<tr><td colspan="4" class="empty">No case subject names a DevOps item that isn\'t linked yet.</td></tr>'}
    </tbody></table></div>
    ${recent.length ? `<details style="margin-top:10px"><summary style="cursor:pointer">Linked automatically recently (${recent.length})</summary><ul class="wlist">${recent.map(([k, v]) => { const [c, id] = k.split("|"); return `<li>Case ${esc(c)} ↔ DevOps ${esc(id)}${v.how ? ` (from the ${esc(v.how)})` : ""} · ${esc(dfmt(v.at))}${v.by ? ` · in ${esc(v.by)}'s Hub` : ""}</li>`; }).join("")}</ul></details>` : ""}
    ${errs.length ? `<div class="help">${errs.length} couldn't be linked automatically; they're listed above with the reason. <button type="button" class="linkbtn" data-al-retry style="color:var(--accent);font-weight:600">Try again</button></div>` : ""}
  </section>`;
}
function renderAlPanel() {
  const old = $("alPanel"), html = alPanel();
  if (old) old.outerHTML = html; else $("vAdmin").insertAdjacentHTML("beforeend", html);       // Settings › Connections & data
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-al-link], [data-al-ignore], [data-al-retry]"); if (!b) return;
  if (b.dataset.alRetry !== undefined) { const d = alDone(); Object.keys(d).forEach((k) => { if (d[k].err) delete d[k]; }); store.set("sh.autoLinked", d); renderAlPanel(); alSoon(); return; }
  const k = b.dataset.alLink || b.dataset.alIgnore, id = Number(b.dataset.id);
  if (b.dataset.alIgnore) { const g = alIgnored(); g[alKey(k, id)] = 1; store.set("sh.subjIgnore", g); renderAlPanel(); return; }
  b.disabled = true; b.textContent = "Linking…";
  try { await alLink(k, id); const d = alDone(); d[alKey(k, id)] = { at: new Date().toISOString(), by: (S.me && S.me.name) || "" }; store.set("sh.autoLinked", d); hubPrepare(); banner("info", `Case ${esc(k)} is linked to DevOps ${id}.`); renderLinks(); }
  catch (x) { banner("err", `Couldn't link case ${esc(k)}: ${esc(x.message)}`); b.disabled = false; b.textContent = "Link them"; }
});
document.addEventListener("change", async (e) => {
  if (e.target.id !== "alOn") return;
  const on = e.target.checked;
  try { await saveCfg({ ...HUB.cfg, autoLinkSubject: on }, on ? "link cases and DevOps items automatically" : "stop linking cases and DevOps items automatically"); banner("info", on ? "Cases and DevOps items are linked automatically in both systems." : "Links are only suggested now, not made automatically."); if (on) alSoon(); }
  catch (x) { e.target.checked = !on; banner("err", esc(x.message)); }
  renderAlPanel();
});

/* ---------- in the case: "this case mentions DevOps 2201" ---------- */
function wMentioned() {
  const ci = wCase(); if (!ci) return [];
  const n = (W.ns && W.ns.case) || {};
  const known = new Set(devopsAll().map((i) => Number(i.id)));
  const ex = [ci.key, n.number].filter(Boolean);
  const firstIn = ((W.ns && W.ns.messages) || []).slice().sort((a, b) => new Date(a.date) - new Date(b.date)).find((m) => m.incoming !== false);
  const subj = ENGINE.devopsInText([n.title, ci.subject].filter(Boolean).join(" · "), { known, exclude: ex });
  const desc = ENGINE.devopsInText([n.description, firstIn && firstIn.body].filter(Boolean).join("\n"), { exclude: ex });
  const out = new Map();
  subj.sure.forEach((id) => out.set(id, "subject")); desc.sure.forEach((id) => { if (!out.has(id)) out.set(id, "description"); });
  subj.maybe.forEach((id) => { if (!out.has(id)) out.set(id, "subject (a number that matches a DevOps item)"); });
  return [...out].filter(([id]) => !W.ids.includes(id) && !alIgnored()[alKey(ci.key, id)]).map(([id, where]) => ({ id, where }));
}
/** Opening a case: DevOps numbers its subject or description names are linked straight away (not suggested). */
async function wAutoMention() {
  if (!alOn() || !alCanWrite() || W.autoMentionSeq === W.seq) return;
  W.autoMentionSeq = W.seq;
  const ci = wCase(); if (!ci) return;
  const done = alDone(), list = wMentioned().filter((x) => !done[alKey(ci.key, x.id)]).filter((x) => /^(subject|description)/.test(x.where)).slice(0, 5);
  const linked = [];
  for (const x of list) {
    try {
      if (!doById(x.id) && !W.dos[x.id]) { try { W.dos[x.id] = await doDetails(x.id); } catch (e) { continue; } }   // not a DevOps item after all
      await alLink(ci.key, x.id, `the case ${x.where.replace(/ \(.*$/, "")}`);
      if (!W.ids.includes(x.id)) W.ids.push(x.id);
      done[alKey(ci.key, x.id)] = { at: new Date().toISOString(), by: (S.me && S.me.name) || "", how: x.where.replace(/ \(.*$/, "") }; linked.push(x);
    } catch (e) { done[alKey(ci.key, x.id)] = { at: new Date().toISOString(), err: String(e.message || e).slice(0, 200) }; }
  }
  store.set("sh.autoLinked", done);
  if (linked.length) { W.msg.link = { ok: true, text: linked.map((x) => `DevOps ${x.id} linked automatically (named in the case ${x.where.replace(/ \(.*$/, "")}).`).join(" ") }; hubPrepare(); wRender(); }
}
function wMentionHint() {
  const m = wMentioned(); if (!m.length) return "";
  return `<div class="nextbox" id="wMention">${m.map((x) => `<div class="wrow" style="flex-wrap:wrap;margin:2px 0">The case ${esc(x.where)} mentions <b>DevOps ${x.id}</b>${doById(x.id) ? ` (${esc(doById(x.id).title)})` : ""}, but it isn't linked.
    <button class="btn small" type="button" data-w-mlink="${x.id}" ${wBusy("link") ? "disabled" : ""}>${wBusy("link") ? "Linking…" : `Link DevOps ${x.id}`}</button>
    <button class="btn2 small" type="button" data-w-mignore="${x.id}">Not this one</button></div>`).join("")}${wMsg("link")}</div>`;
}
$("work").addEventListener("click", async (e) => {
  const ig = e.target.closest("[data-w-mignore]");
  if (ig) { const g = alIgnored(); g[alKey(W.caseKey, Number(ig.dataset.wMignore))] = 1; store.set("sh.subjIgnore", g); wRender(); return; }
  const b = e.target.closest("[data-w-mlink]"); if (!b) return;
  const id = Number(b.dataset.wMlink), ci = wCase();
  await wDo("link", async () => {
    const d = await doDetails(id);
    W.dos[id] = d;
    if (wNsId()) await wSetDevopsOnCase([id]);
    try { await wSetCaseNrOnDevops(id); } catch (x) { /* optional */ }
    W.ids.push(id); W.doSel = id;
    const row = tabCrm() && tabCrm().rows[ci.key]; if (row) row.devops = [...new Set([...(row.devops || []), id])];
    await wAfterNs(); setTimeout(() => refresh(), 500);
  }, `DevOps ${id} is linked to case ${ci.key}.`);
});

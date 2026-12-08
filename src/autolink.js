/* =====================================================================
   AHT Support Hub – DevOps numbers named in a case's subject (or description) link the case.
   "DevOps 2201", "DO#2201", "ADO-2201", "work item 2201"… are linked automatically when NetSuite is live:
   the number goes into the case's DevOps field, and the case number into the DevOps item.
   A bare number that happens to match a DevOps item is only suggested (Data check › Links, and in the case).
   ===================================================================== */
const AL = { running: false };
const alOn = () => !(HUB.cfg && HUB.cfg.autoLinkSubject === false);
const alKey = (k, id) => `${k}|${id}`;
const alDone = () => store.get("sh.autoLinked", {});
const alIgnored = () => store.get("sh.subjIgnore", {});
const alCanWrite = () => S.demo || (typeof nsLiveNow === "function" && nsLiveNow() && nsCan("setDevops"));

/** Link one case and one DevOps item in both systems. */
async function alLink(k, id) {
  const d = tabCrm(), row = d && d.rows[k];
  if (!row) throw new Error(`Case ${k} isn't in the Hub's CRM data.`);
  const nsId = row.nsId || (S.demo ? "d" + k : "");
  if (!nsId) throw new Error(`Case ${k} has no NetSuite internal ID in the saved search, so the Hub can't update it.`);
  const next = [...new Set([...(row.devops || []).map(Number), Number(id)])];
  await nsAct("setDevops", { caseId: nsId, value: next.join(", ") });
  row.devops = next;
  const field = crmFieldList()[0], it = doById(id);
  if (it && !it.crm && (field || S.demo)) {
    try {
      if (!S.demo) await ado(`_apis/wit/workitems/${Number(id)}?api-version=${API}`, { method: "PATCH", headers: { "Content-Type": "application/json-patch+json" }, body: JSON.stringify([{ op: "add", path: "/fields/" + field, value: String(k) }]) });
      [...(S.items || []), ...(S.team || []), ...(S.linked || []), ...(S.closed || [])].forEach((x) => { if (x && Number(x.id) === Number(id)) x.crm = String(k); });
    } catch (e) { /* the case side is what matters; the Links screen shows the rest */ }
  }
  hubLog("link", `Case ${k} linked to DevOps ${id} (named in the case subject)`);
}

/** Runs after each refresh: links what the subjects name, once per case and item. */
async function autoLinkSubjects() {
  if (AL.running || !alOn() || !HUB.links || !alCanWrite() || !tabCrm()) return;
  const done = alDone(), me = S.me && (S.me.name || S.me.email);
  const rows = tabCrm().rows;
  const todo = HUB.links.problems.filter((p) => p.kind === "inSubject" && p.sure && !done[alKey(p.caseKey, p.devopsId)] && rows[p.caseKey] && !rows[p.caseKey].closed
    && (HUB.role === "admin" || (me && ENGINE.samePerson(rows[p.caseKey].assigned, me)))).slice(0, 20);
  if (!todo.length) return;
  AL.running = true;
  const ok = [];
  try {
    for (const p of todo) {
      try { await alLink(p.caseKey, p.devopsId); done[alKey(p.caseKey, p.devopsId)] = { at: new Date().toISOString(), by: me || "" }; ok.push(p); }
      catch (e) { done[alKey(p.caseKey, p.devopsId)] = { at: new Date().toISOString(), err: String(e.message || e).slice(0, 200) }; }
    }
  } finally { store.set("sh.autoLinked", done); AL.running = false; }
  if (ok.length) {
    hubPrepare();
    // quiet, like the other automations: the link shows on the case, and Data check › Links lists what was linked
    if (typeof render === "function" && S.view !== "links") render();
    if (S.view === "links") renderLinks();
  }
}
let alTimer = null;
const alSoon = () => { clearTimeout(alTimer); alTimer = setTimeout(() => autoLinkSubjects().catch(() => {}), 1500); };

/* ---------- Data check › Links: the setting and the subject rows ---------- */
function alPanel() {
  const L = HUB.links, done = alDone(), ign = alIgnored();
  const rows = ((L && L.problems) || []).filter((p) => (p.kind === "inSubject" || p.kind === "subjectConflict") && !ign[alKey(p.caseKey, p.devopsId)]);
  const recent = Object.entries(done).filter(([, v]) => !v.err).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, 10);
  const errs = Object.entries(done).filter(([, v]) => v.err);
  const isAdmin = HUB.role === "admin";
  return `<section class="panel" id="alPanel"><h2>DevOps numbers in case subjects</h2>
    <div class="help">When a case subject names a DevOps item, for example <i>DevOps 2201</i>, <i>DO#2201</i>, <i>ADO-2201</i> or <i>work item 2201</i>, the Hub links the case and the item in both systems. A plain number that happens to match a DevOps item is only suggested here, because it could be an invoice or another reference.</div>
    <label class="wcheck" style="margin:6px 0 12px"><input type="checkbox" id="alOn" ${alOn() ? "checked" : ""} ${isAdmin ? "" : "disabled"}> <span>Link them automatically while NetSuite is live${isAdmin ? "" : " <span class=\"muted\">(the administrator decides)</span>"}</span></label>
    ${alOn() && !alCanWrite() ? '<div class="help" style="margin-top:0">Waiting for NetSuite: click <b>Go live</b> under CRM Cases. The Hub links them as soon as it can update cases.</div>' : ""}
    <div class="tablebox"><table style="min-width:820px"><thead><tr><th>Case</th><th>DevOps</th><th>Found in the subject</th><th></th></tr></thead><tbody>
    ${rows.map((p) => { const ci = caseInfo(p.caseKey) || {}; const fail = done[alKey(p.caseKey, p.devopsId)] && done[alKey(p.caseKey, p.devopsId)].err;
      return `<tr><td class="nowrap"><span class="refone">${refNum("crm", p.caseKey)}${ownerSub(caseOwner(p.caseKey))}</span></td><td class="nowrap"><span class="refone">${refNum("do", p.devopsId)}${ownerSub(doOwner(p.devopsId))}</span></td>
        <td><span style="display:block">${esc(ci.subject || "")}</span><span class="muted" style="font-size:12.5px">${esc(p.text)}${fail ? ` Couldn't link automatically: ${esc(fail)}` : ""}</span></td>
        <td class="nowrap">${p.kind === "subjectConflict" ? `<button class="btn2 small" type="button" data-open="${esc(caseUrl(ci) || "")}" ${caseUrl(ci) ? "" : "disabled"}>Open case in NetSuite</button>`
          : `<button class="btn small" type="button" data-al-link="${esc(p.caseKey)}" data-id="${p.devopsId}" ${alCanWrite() ? "" : 'disabled title="NetSuite needs to be live"'}>Link them</button>${p.sure ? "" : ` <button class="btn2 small" type="button" data-al-ignore="${esc(p.caseKey)}" data-id="${p.devopsId}">Not a DevOps number</button>`}`}</td></tr>`; }).join("")
      || '<tr><td colspan="4" class="empty">No case subject names a DevOps item that isn\'t linked yet.</td></tr>'}
    </tbody></table></div>
    ${recent.length ? `<details style="margin-top:10px"><summary style="cursor:pointer">Linked from subjects recently (${recent.length})</summary><ul class="wlist">${recent.map(([k, v]) => { const [c, id] = k.split("|"); return `<li>Case ${esc(c)} ↔ DevOps ${esc(id)} · ${esc(dfmt(v.at))}${v.by ? ` · in ${esc(v.by)}'s Hub` : ""}</li>`; }).join("")}</ul></details>` : ""}
    ${errs.length ? `<div class="help">${errs.length} couldn't be linked automatically; they're listed above with the reason. <button type="button" class="linkbtn" data-al-retry style="color:var(--accent);font-weight:600">Try again</button></div>` : ""}
  </section>`;
}
function renderAlPanel() {
  const old = $("alPanel"), html = alPanel();
  if (old) old.outerHTML = html; else $("vLinks").insertAdjacentHTML("beforeend", html);
}
$("vLinks").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-al-link], [data-al-ignore], [data-al-retry]"); if (!b) return;
  if (b.dataset.alRetry !== undefined) { const d = alDone(); Object.keys(d).forEach((k) => { if (d[k].err) delete d[k]; }); store.set("sh.autoLinked", d); renderAlPanel(); alSoon(); return; }
  const k = b.dataset.alLink || b.dataset.alIgnore, id = Number(b.dataset.id);
  if (b.dataset.alIgnore) { const g = alIgnored(); g[alKey(k, id)] = 1; store.set("sh.subjIgnore", g); renderAlPanel(); return; }
  b.disabled = true; b.textContent = "Linking…";
  try { await alLink(k, id); const d = alDone(); d[alKey(k, id)] = { at: new Date().toISOString(), by: (S.me && S.me.name) || "" }; store.set("sh.autoLinked", d); hubPrepare(); banner("info", `Case ${esc(k)} is linked to DevOps ${id}.`); renderLinks(); }
  catch (x) { banner("err", `Couldn't link case ${esc(k)}: ${esc(x.message)}`); b.disabled = false; b.textContent = "Link them"; }
});
$("vLinks").addEventListener("change", async (e) => {
  if (e.target.id !== "alOn") return;
  const on = e.target.checked;
  try { await saveCfg({ ...HUB.cfg, autoLinkSubject: on }, on ? "link DevOps numbers from case subjects" : "stop linking DevOps numbers from case subjects"); banner("info", on ? "Cases whose subject names a DevOps item are linked automatically." : "Subjects are only suggested now, not linked automatically."); if (on) alSoon(); }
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

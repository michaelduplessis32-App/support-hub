/* =====================================================================
   AHT Support Hub – Schedule: callbacks, follow-ups, meetings and deadlines
   each consultant arranges with clients, with reminders.
   Each person has their own schedule: kept in this browser under their own name ("sh.sched:<email>"), and as events in
   their NetSuite calendar (connector version 8), so it's on their other computers and the administrator can see it.
   ===================================================================== */
const schedKey = (email) => (email ? "sh.sched:" + lc(email) : "sh.sched");
/** Load the signed-in person's own schedule (never someone else's who used this browser before). */
function schedLoadFor(email) {
  const k = schedKey(email);
  let items = store.get(k, null);
  if (items === null && email) {                                                    // first time with per-person schedules: take over the old one, if it was theirs
    const owner = store.get("sh.schedOwner", "");
    const legacy = store.get("sh.sched", []);
    items = !owner || lc(owner) === lc(email) ? legacy : [];
    if (!owner || lc(owner) === lc(email)) store.del("sh.sched");
    store.set(k, items);
  }
  S.sched = (items || []).filter((a) => !a.demo);                                  // sample arrangements never survive a reload
  S.schedGone = store.get(k + ":gone", {});
  S.schedOwner = lc(email || "");
  HUB.schedInit = false; HUB.schedFileExists = undefined;
}
schedLoadFor(S.me && S.me.email);
S.scDay = "";           // yyyy-mm-dd picked in the week strip
S.scEdit = null;        // id being edited
S.scType = "Callback";
const TYPE_TITLE = { Callback: "Call back", "Follow-up": "Follow up with", Meeting: "Meeting with", Deadline: "Deadline:", Reminder: "Remember:", Other: "" };
function saveSched() {
  if (!S.demo && S.me && S.me.email && !S.schedOwner) S.schedOwner = lc(S.me.email);                // first time we know who it is: these are theirs
  if (!S.demo && S.me && S.me.email && lc(S.me.email) !== S.schedOwner) schedLoadFor(S.me.email);     // someone else signed in: don't mix schedules
  store.set(schedKey(S.schedOwner), S.sched); store.set(schedKey(S.schedOwner) + ":gone", S.schedGone || {});
  updateSchedCount(); queueSchedSync();
}
const touch = (a) => { if (a) a.updatedAt = new Date().toISOString(); return a; };
/** Merge two lists of arrangements: newest change wins; deleted ones stay deleted. */
function mergeSched(a, b, gone = {}) {
  const m = new Map();
  [...(a || []), ...(b || [])].forEach((x) => {
    if (!x || !x.id || x.demo) return;
    const cur = m.get(x.id);
    const t = (y) => new Date(y.updatedAt || y.doneAt || y.createdAt || 0).getTime();
    if (!cur || t(x) > t(cur)) m.set(x.id, cur ? { ...x, notifiedFor: cur.notifiedFor || x.notifiedFor, snoozeUntil: cur.snoozeUntil || x.snoozeUntil } : x);
  });
  return [...m.values()].filter((x) => !gone[x.id] || new Date(gone[x.id]) < new Date(x.updatedAt || 0));
}

/* ---------- kept in NetSuite: each arrangement is an event in the person's NetSuite calendar (connector version 8) ----------
   Your own schedule works straight away in this browser; once NetSuite is connected with connector version 8 it's saved there too,
   comes back on your other computers, and the administrator can see it. */
HUB.otherSched = {};
S.schedNsGone = store.get("sh.schedNsGone", []);                                  // deleted here, still to cancel in NetSuite
/** What the administrator chose under "Show schedule for": me, everyone, or chosen people. */
S.schedSel = (() => {
  const v = store.get("sh.schedSel", null); if (v && v.mode) return v;
  const old = store.get("sh.schedAs", ""); return old ? { mode: "some", emails: [lc(old)] } : { mode: "me", emails: [] };
})();
const schedNsWhy = () => (S.demo ? "" : typeof nsLiveNow !== "function" || !nsLiveNow() ? "ns" : !nsCan("schedList") ? "connector" : "");
const schedNsOk = () => !S.demo && !schedNsWhy();
const schedRange = () => { const a = new Date(), b = new Date(); a.setDate(a.getDate() - 60); b.setDate(b.getDate() + 180); return { from: ymd(a), to: ymd(b) }; };
/** A NetSuite event as a Hub arrangement. */
function schedFromNs(x) {
  const when = new Date(`${x.date}T${x.time || "09:00"}`);
  return { id: x.id, nsId: x.nsId, type: x.type || "Other", title: x.title || "", when: isNaN(when) ? new Date().toISOString() : when.toISOString(), caseKey: x.caseKey || "", devopsId: Number(x.devopsId) || "",
    client: x.client || "", notes: x.notes || "", done: !!x.done, remind: 15, nsModified: x.modified || "" };
}
/** A Hub arrangement for NetSuite (its local date and time). */
function schedToNs(a) {
  const d = new Date(a.when), ci = a.caseKey && typeof caseInfo === "function" ? caseInfo(a.caseKey) : null;
  return { id: a.id, nsId: a.nsId || "", type: a.type, title: a.title, date: ymd(d), time: hm(d), minutes: a.type === "Meeting" ? 60 : 15, notes: a.notes || "", caseKey: a.caseKey || "", devopsId: a.devopsId || "",
    client: a.client || "", done: !!a.done, caseId: (ci && ci.nsId) || "" };
}
let schedSyncT = null;
function queueSchedSync() { clearTimeout(schedSyncT); schedSyncT = setTimeout(syncMySched, 2500); }
/** Save what changed to NetSuite, cancel what was deleted, and bring in what was changed on other computers or in NetSuite. */
async function syncMySched() {
  if (!schedNsOk() || !S.me || !S.me.email || HUB.schedSyncing) return;
  if (lc(S.me.email) !== S.schedOwner) schedLoadFor(S.me.email);
  HUB.schedSyncing = true;
  const me = lc(S.me.email), justSaved = new Set();
  try {
    for (const a of S.sched.filter((x) => !x.demo && (!x.nsId || !x.nsSynced || new Date(x.updatedAt || 0) > new Date(x.nsSynced)))) {
      const r = await nsAct("schedSave", { email: me, item: schedToNs(a) });
      a.nsId = r.nsId; a.nsSynced = a.updatedAt || new Date().toISOString(); justSaved.add(a.id);
    }
    for (const g of S.schedNsGone.slice()) {
      try { await nsAct("schedCancel", { nsId: g.nsId, id: g.id }); } catch (e) { if (!/isn't this Hub arrangement|not valid/i.test(e.message)) throw e; }
      S.schedNsGone = S.schedNsGone.filter((x) => x.nsId !== g.nsId); store.set("sh.schedNsGone", S.schedNsGone);
    }
    const res = await nsAct("schedList", { emails: [me], ...schedRange() });
    const remote = ((res.people || {})[me] || {}).items || [];
    const byId = new Map(S.sched.map((a) => [a.id, a])), seen = new Set();
    let changed = false;
    remote.forEach((x) => {
      seen.add(x.id);
      const a = byId.get(x.id);
      if (x.cancelled) { if (a) { S.sched = S.sched.filter((y) => y.id !== x.id); changed = true; } return; }
      if ((S.schedGone || {})[x.id]) return;
      if (!a) { const t = new Date().toISOString(); S.sched.push({ ...schedFromNs(x), createdAt: t, updatedAt: t, nsSynced: t }); changed = true; return; }
      // changed in NetSuite (or on another computer) since this computer last saved it, and not changed here since
      const n = schedFromNs(x);
      if (a.updatedAt === a.nsSynced && (a.title !== n.title || a.when !== n.when || a.done !== n.done || a.notes !== n.notes || a.type !== n.type)) {
        Object.assign(a, { title: n.title, when: n.when, done: n.done, notes: n.notes, type: n.type, client: n.client || a.client, nsId: n.nsId });
        if (a.when !== n.when) { a.notifiedFor = null; a.snoozeUntil = null; }
        changed = true;
      }
    });
    // saved in NetSuite before, but not there any more (deleted in NetSuite): gone here too, if it's in the period that was read
    const { from, to } = schedRange();
    S.sched = S.sched.filter((a) => { const k = ymd(new Date(a.when)); const keep = !a.nsId || seen.has(a.id) || justSaved.has(a.id) || k < from || k > to; if (!keep) changed = true; return keep; });
    store.set(schedKey(S.schedOwner), S.sched);
    HUB.schedSyncAt = new Date().toISOString(); HUB.schedSyncErr = "";
    if (changed) { updateSchedCount(); if (S.view === "sched") renderSched(); else if (S.view === "day" && typeof renderDaySched === "function") renderDay(); }
  } catch (e) { HUB.schedSyncErr = e.message; }
  finally { HUB.schedSyncing = false; store.set(schedKey(S.schedOwner), S.sched); }
}
async function initSchedSync() {
  if (S.demo) return;
  if (S.me && S.me.email && lc(S.me.email) !== S.schedOwner) { schedLoadFor(S.me.email); updateSchedCount(); }
  if (S.me && S.me.email) store.set("sh.schedOwner", lc(S.me.email));
  return syncMySched();
}
const pullSched = syncMySched;
setInterval(() => { if (document.visibilityState === "visible") syncMySched(); }, 5 * 60000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") syncMySched(); });

/** Other people's schedules, read from NetSuite. Requests close together go as one. */
let schedQ = null;
function loadOtherSched(email, force) {
  const k = lc(email);
  if (!force && HUB.otherSched[k] && (HUB.otherSched[k].loading || Date.now() - HUB.otherSched[k].at < 120000)) return HUB.otherSched[k].p || Promise.resolve();
  if (!schedQ) {
    schedQ = { emails: new Set(), p: null };
    const q = schedQ;
    q.p = new Promise((done) => setTimeout(async () => {
      schedQ = null;
      const list = [...q.emails];
      if (S.demo) list.forEach((e) => { HUB.otherSched[e] = { items: demoOtherSched(e), at: Date.now(), updatedAt: new Date().toISOString() }; });
      else if (schedNsWhy()) list.forEach((e) => { HUB.otherSched[e] = { items: [], at: Date.now(), err: schedNsWhy() }; });
      else {
        try {
          const res = await nsAct("schedList", { emails: list, ...schedRange() });
          list.forEach((e) => { const x = (res.people || {})[e] || {}; HUB.otherSched[e] = { items: (x.items || []).filter((i) => !i.cancelled).map(schedFromNs), at: Date.now(), updatedAt: new Date().toISOString(), none: x.found === false ? "noemp" : "" }; });
        } catch (er) { list.forEach((e) => { HUB.otherSched[e] = { items: [], at: Date.now(), err: er.message }; }); }
      }
      done();
      setTimeout(() => { if (S.view === "sched") renderSched(); else if (S.view === "day") renderDay(); }, 0);
    }, 40));
  }
  schedQ.emails.add(k);
  HUB.otherSched[k] = { ...(HUB.otherSched[k] || { items: [] }), loading: true, at: Date.now(), p: schedQ.p };
  return schedQ.p;
}
/** Whose schedule is shown: just me (everyone who isn't the administrator), or the people the administrator chose. */
function schedView() {
  const me = meP(), sel = S.schedSel || { mode: "me" };
  if (!isAdmin() || sel.mode === "me") return { person: me, self: true, emails: [] };
  const active = people().filter((p) => p.active !== false && p.email);
  const emails = sel.mode === "all" ? active.map((p) => lc(p.email)) : (sel.emails || []).map(lc).filter((e) => active.some((p) => lc(p.email) === e) || (S.me && e === lc(S.me.email)));
  if (!emails.length) return { person: me, self: true, emails: [] };
  const myEmail = lc((S.me && S.me.email) || "");
  if (emails.length === 1 && emails[0] === myEmail) return { person: me, self: true, emails: [] };
  const one = emails.length === 1 ? active.find((p) => lc(p.email) === emails[0]) : null;
  return { person: one || me, self: false, multi: emails.length > 1, all: sel.mode === "all", emails };
}
/** The arrangements to show: mine, or everyone chosen (mine included when chosen), each marked with whose it is. */
function schedFor(view) {
  if (view.self) return { items: S.sched };
  const myEmail = lc((S.me && S.me.email) || ""), out = { items: [], loading: false, errs: [], people: 0 };
  view.emails.forEach((e) => {
    const p = people().find((x) => lc(x.email) === e) || { name: e, email: e };
    if (e === myEmail) { S.sched.forEach((a) => out.items.push({ ...a, _who: p.name || "Me", _mine: true })); return; }
    const src = HUB.otherSched[e];
    if (!src || (!src.loading && Date.now() - src.at > 120000)) loadOtherSched(e);
    const cur = HUB.otherSched[e] || { loading: true, items: [] };
    if (cur.loading) out.loading = true;
    if (cur.err) out.errs.push(cur.err); if (cur.none === "noemp") out.errs.push("noemp:" + (p.name || e));
    (cur.items || []).forEach((a) => out.items.push({ ...a, _who: p.name || e }));
    if (cur.updatedAt && (!out.updatedAt || cur.updatedAt < out.updatedAt)) out.updatedAt = cur.updatedAt;
  });
  return out;
}
/** "Show schedule for" (Schedule, and My day's Today's schedule): Me, Everyone, Choose people…, or one person. */
function schedPickerHtml(prefix) {
  const sel = S.schedSel || { mode: "me" }, myEmail = lc((S.me && S.me.email) || "");
  const ps = people().filter((p) => p.active !== false && p.email).sort((a, b) => String(a.name).localeCompare(b.name));
  const single = sel.mode === "some" && (sel.emails || []).length === 1 ? lc(sel.emails[0]) : "";
  const val = S[prefix + "Picking"] ? "pick" : sel.mode === "all" ? "all" : sel.mode === "some" && !single ? "pick" : single ? (single === myEmail ? "" : "p:" + single) : "";
  const others = ps.filter((p) => lc(p.email) !== myEmail);
  return { val, options: `<option value="">Me</option><option value="all">Everyone</option><option value="pick">Choose people…</option>${others.length ? `<optgroup label="One person">${others.map((p) => `<option value="p:${esc(lc(p.email))}">${esc(p.name || p.email)}${ENGINE.onLeave(p) ? " (on leave)" : ""}</option>`).join("")}</optgroup>` : ""}`,
    box: sel.mode === "some" && !single || S[prefix + "Picking"] ? `<div class="schedpick" role="group" aria-label="Choose whose schedule to show">${ps.map((p) => { const on = (sel.emails || []).map(lc).includes(lc(p.email)); return `<button type="button" class="aupill" data-sched-pick="${esc(lc(p.email))}" aria-pressed="${on}">${esc(lc(p.email) === myEmail ? "Me" : p.name || p.email)}</button>`; }).join("")}
      <button type="button" class="linkbtn" data-sched-pick-all style="color:var(--accent);font-weight:600">Select all</button><button type="button" class="linkbtn" data-sched-pick-none style="color:var(--accent);font-weight:600">Clear</button></div>` : "" };
}
function setSchedSel(v) {
  S.schedSel = v; store.set("sh.schedSel", v); S.scDay = "";
  schedView().emails.forEach((e) => { if (!S.me || e !== lc(S.me.email)) loadOtherSched(e, true); });
}
function schedPickChange(value, prefix) {
  S[prefix + "Picking"] = value === "pick";
  if (value === "all") setSchedSel({ mode: "all", emails: [] });
  else if (value === "pick") setSchedSel({ mode: "some", emails: (S.schedSel.mode === "some" ? S.schedSel.emails : []) || [] });
  else if (value.startsWith("p:")) setSchedSel({ mode: "some", emails: [value.slice(2)] });
  else setSchedSel({ mode: "me", emails: [] });
}
document.addEventListener("change", (e) => {
  if (e.target.id === "scAs") { schedPickChange(e.target.value, "sc"); busyThen(renderSched); }
  if (e.target.id === "daySchedAs") { schedPickChange(e.target.value, "ds"); renderDay(); }
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-sched-pick], [data-sched-pick-all], [data-sched-pick-none]"); if (!b) return;
  const cur = new Set(((S.schedSel && S.schedSel.mode === "some" && S.schedSel.emails) || []).map(lc));
  if (b.dataset.schedPick) { const k = b.dataset.schedPick; if (cur.has(k)) cur.delete(k); else cur.add(k); }
  if (b.dataset.schedPickAll !== undefined) people().filter((p) => p.active !== false && p.email).forEach((p) => cur.add(lc(p.email)));
  if (b.dataset.schedPickNone !== undefined) cur.clear();
  S.scPicking = S.dsPicking = true;
  setSchedSel({ mode: "some", emails: [...cur] });
  if (S.view === "sched") renderSched(); else renderDay();
});
const pad2 = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const hm = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
function whenText(iso) {
  const d = new Date(iso), t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - t0) / 86400000);
  const day = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff === -1 ? "Yesterday" : d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
  return { day, time: hm(d) };
}
function schedLinks(a) {
  if (!a.caseKey && !a.devopsId) return "";
  return refsHtml({ caseKey: a.caseKey || "", devopsId: a.devopsId ? Number(a.devopsId) : 0 });
}
function schedRow(a, ro) {
  const w = whenText(a.when), over = !a.done && new Date(a.when) < new Date();
  if (ro) return `<div class="srow ${a.done ? "done" : ""}">
    <span class="tm" style="${over ? "color:var(--red)" : ""}">${esc(w.time)}<small>${esc(w.day)}</small></span>
    <div class="main">
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">${a._who ? `<span class="chip schedwho" title="Whose arrangement">${esc(a._who)}</span>` : ""}<span class="stype ${esc(a.type)}">${esc(a.type)}</span><span class="t" style="font-weight:600;font-size:15px">${esc(a.title)}</span>${over ? '<span class="pri red"><span class="dot"></span>Overdue</span>' : ""}</div>
      <span class="m muted" style="font-size:13px">${[a.client ? esc(a.client) : "", schedLinks(a), a.notes ? esc(a.notes.length > 140 ? a.notes.slice(0, 140) + "…" : a.notes) : ""].filter(Boolean).join(" · ")}</span>
    </div></div>`;
  return `<div class="srow ${a.done ? "done" : ""}">
    <span class="tm" style="${over ? "color:var(--red)" : ""}">${esc(w.time)}<small>${esc(w.day)}</small></span>
    <div class="main">
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">${a._who ? `<span class="chip schedwho" title="Whose arrangement">${esc(a._who)}</span>` : ""}<span class="stype ${esc(a.type)}">${esc(a.type)}</span><span class="t" style="font-weight:600;font-size:15px">${esc(a.title)}</span></div>
      <span class="m muted" style="font-size:13px">${[a.client ? esc(a.client) : "", schedLinks(a), a.notes ? esc(a.notes.length > 90 ? a.notes.slice(0, 90) + "…" : a.notes) : ""].filter(Boolean).join(" · ")}</span>
    </div>
    <span class="acts" style="display:flex;gap:6px;flex-wrap:wrap">
      ${a.done ? `<button class="btn2 small" type="button" data-sc-undo="${a.id}">Not done</button>` : `<button class="btn small" type="button" data-sc-done="${a.id}">Done</button>
      <button class="btn2 small" type="button" data-sc-snooze="${a.id}" data-mins="60" title="Move it one hour later">+1 hour</button>
      <button class="btn2 small" type="button" data-sc-snooze="${a.id}" data-mins="tom" title="Move it to tomorrow 09:00">Tomorrow</button>`}
      <button class="btn2 small" type="button" data-sc-edit="${a.id}">Edit</button>
      <button class="btn2 small" type="button" data-sc-ics="${a.id}" title="Download a calendar invite for Outlook">Add to Outlook</button>
    </span></div>`;
}
function renderSched() {
  const view = schedView(), src = schedFor(view), now = Date.now(), all = src.items || [], ro = !view.self;
  // the administrator's "Show schedule for" picker
  if (isAdmin()) { const pk = schedPickerHtml("sc"); $("scAs").innerHTML = pk.options; $("scAs").value = pk.val; $("scPick").innerHTML = pk.box; $("scPick").hidden = !pk.box; }
  else $("scPick").hidden = true;
  const firstName = (p) => String((p && (p.name || p.email)) || "").split(" ")[0];
  $("scNew").hidden = ro && !view.emails.includes(lc((S.me && S.me.email) || "-"));
  $("scHead").textContent = view.self ? "Your arrangements" : view.all ? "Everyone's arrangements" : view.multi ? `Arrangements of ${view.emails.length} people` : `${view.person.name || view.person.email}'s arrangements`;
  $("scViewing").hidden = view.self;
  if (!view.self) {
    const errs = [...new Set(src.errs || [])];
    const why = errs.includes("ns") ? "NetSuite isn't connected in this Hub, so other people's schedules can't be read. Connect NetSuite (top right) and they show here."
      : errs.includes("connector") ? "Other people's schedules are kept in NetSuite once the NetSuite connector is updated to version 8 (see the NetSuite admin changes). Until then each schedule is only on that person's computer."
      : errs.filter((x) => !/^noemp:/.test(x)).map((x) => "Couldn't read: " + x).join(" · ");
    const noemp = errs.filter((x) => /^noemp:/.test(x)).map((x) => x.slice(6));
    $("scViewing").innerHTML = `${view.multi ? `Showing the schedules of <b>${view.all ? "everyone" : esc(view.emails.length + " people")}</b>, with each person's name on their arrangements` : `You're looking at <b>${esc(view.person.name || view.person.email)}</b>'s schedule`} (read-only, from NetSuite)${src.loading ? " · loading…" : src.updatedAt ? ` · read ${esc(ago(new Date(src.updatedAt)))}` : ""}.
      ${why ? `<div style="margin-top:6px">${esc(why)}</div>` : ""}${noemp.length ? `<div style="margin-top:6px">No active NetSuite employee has the email of ${esc(noemp.join(", "))}.</div>` : ""}
      <div style="margin-top:6px;display:flex;gap:8px"><button type="button" class="btn2 small" id="scBack">Back to my schedule</button><button type="button" class="btn2 small" id="scRefreshOther">Refresh</button></div>`;
  }
  $("scStore").innerHTML = !view.self ? "" : S.demo ? "Sample schedule." : schedNsOk()
    ? `Saved in NetSuite as events in your calendar${HUB.schedSyncAt ? ` · ${esc(ago(new Date(HUB.schedSyncAt)))}` : ""}${HUB.schedSyncErr ? ` · <b style="color:var(--red)">couldn't save: ${esc(HUB.schedSyncErr)}</b>` : ""}. Your administrator can see it. Reminders pop up while the Hub is open; use <b>Add to Outlook</b> to get a reminder even when it's closed.`
    : schedNsWhy() === "connector" ? "Kept in this browser for now. Once the NetSuite connector is updated to version 8, it's also saved in NetSuite, so it's on your other computers and your administrator can see it."
    : "Kept in this browser. Connect NetSuite to save it there too, so it's on your other computers and your administrator can see it. Reminders pop up while the Hub is open.";
  // week strip
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  $("scWeek").innerHTML = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(t0.getTime() + i * 86400000), key = ymd(d);
    const items = all.filter((a) => !a.done && ymd(new Date(a.when)) === key);
    const over = i === 0 ? all.filter((a) => !a.done && new Date(a.when).getTime() < t0.getTime()).length : 0;
    return `<button type="button" class="wday ${i === 0 ? "today" : ""}" data-sc-day="${key}" aria-pressed="${S.scDay === key}">
      <span class="d">${i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString([], { weekday: "short", day: "numeric" })}</span>
      <span class="n">${items.length}</span><span class="s">${over ? `<b style="color:var(--red)">${over} overdue</b>` : items[0] ? esc(hm(new Date(items[0].when)) + " " + items[0].title) : "Free"}</span></button>`;
  }).join("");
  // filters
  if ($("scType").options.length <= 1) $("scType").innerHTML += ENGINE.SCHED_TYPES.map((t) => `<option>${t}</option>`).join("");
  const q = lc($("scQ").value), type = $("scType").value;
  let list = all.filter((a) => (!type || a.type === type) && (!q || lc([a.title, a.client, a.caseKey, a.devopsId, a.notes].join(" ")).includes(q)));
  if (S.scDay) list = list.filter((a) => ymd(new Date(a.when)) === S.scDay || (S.scDay === ymd(t0) && !a.done && new Date(a.when) < t0));
  const g = ENGINE.schedGroups(list, now, $("scDone").checked);
  const order = ["Overdue", "Today", "Tomorrow", "This week", "Later", "Done"];
  const html = order.filter((k) => g[k].length).map((k) => `<div class="sgroup ${k === "Overdue" ? "over" : ""}">${k} · ${g[k].length}</div>${g[k].map((a) => schedRow(a, ro && !a._mine)).join("")}`).join("");
  $("scList").innerHTML = html || `<div class="empty" style="padding:28px 0">${src.loading ? "Loading…" : all.length ? "Nothing matches." : ro ? "Nothing scheduled." : "Nothing scheduled yet. Click <b>+ New arrangement</b> when you promise a client a callback or follow-up."}</div>`;
  const today = g.Today.length + g.Overdue.length;
  $("scSub").textContent = `${today ? `${today} for today${g.Overdue.length ? ` (${g.Overdue.length} overdue)` : ""}` : "Nothing left for today"} · ${g.Tomorrow.length} tomorrow · ${g["This week"].length} later this week`;
  $("scAlerts").hidden = ro || !("Notification" in window) || Notification.permission !== "default";
  updateSchedCount();
}
function renderDaySched(view = { self: true, person: meP() }) {
  // the administrator's own "Show schedule for" on My day (the same choice as on the Schedule page)
  const pickOn = isAdmin();
  const asWrap = $("daySchedAs") && $("daySchedAs").closest("label");
  if (asWrap) asWrap.hidden = !pickOn;
  if (pickOn) { const pk = schedPickerHtml("ds"); $("daySchedAs").innerHTML = pk.options; $("daySchedAs").value = pk.val; $("daySchedPick").innerHTML = pk.box; $("daySchedPick").hidden = !pk.box; }
  else if ($("daySchedPick")) $("daySchedPick").hidden = true;
  let sv = pickOn ? schedView() : { self: true };
  // My day for Everyone: everyone's schedule today, unless the picker says otherwise
  if (view.all && sv.self) sv = { self: false, all: true, multi: true, person: meP(), emails: view.people.map((p) => lc(p.email)) };
  let src, title = "Today's schedule";
  if (!sv.self) { src = schedFor(sv); view = { self: false, person: sv.person, all: view.all }; title = sv.all ? "Today's schedule: everyone" : sv.multi ? `Today's schedule: ${sv.emails.length} people` : `Today's schedule: ${(sv.person.name || sv.person.email).split(" ")[0]}`; }
  else if (!view.self) { src = HUB.otherSched[lc(view.person.email)] && !HUB.otherSched[lc(view.person.email)].loading ? HUB.otherSched[lc(view.person.email)] : (loadOtherSched(view.person.email), HUB.otherSched[lc(view.person.email)] || { items: [], loading: true }); }
  else src = { items: S.sched };
  $("daySchedH").textContent = title;
  const now = Date.now(), g = ENGINE.schedGroups(src.items || [], now);
  const items = [...g.Overdue, ...g.Today];
  document.querySelector("#daySchedPanel [data-sched-new]").hidden = !view.self;
  if (!view.self) {
    const errs = [...new Set([...(src.errs || []), src.err].filter(Boolean))];
    const why = errs.includes("ns") ? "Connect NetSuite to see other people's schedules." : errs.includes("connector") ? "Other people's schedules need NetSuite connector version 8." : errs.filter((x) => !/^noemp:/.test(x)).length ? "Couldn't read: " + errs.filter((x) => !/^noemp:/.test(x)).join(" · ") : "";
    $("daySched").innerHTML = (why ? `<span class="muted">${esc(why)}</span>` : "")
      + (src.loading && !items.length ? '<span class="muted">Loading…</span>'
      : items.length ? items.slice(0, 12).map((a) => `<div style="display:flex;gap:10px;align-items:flex-start;font-size:14px"><span style="flex:0 0 46px;font-weight:700;${new Date(a.when) < new Date() ? "color:var(--red)" : ""}">${esc(hm(new Date(a.when)))}</span><span style="flex:1;min-width:0">${a._who ? `<span class="chip schedwho" style="margin-right:6px">${esc(a._who)}</span>` : ""}<span class="stype ${esc(a.type)}" style="margin-right:6px">${esc(a.type)}</span>${esc(a.title)}<span class="muted" style="display:block;font-size:12px">${[a.client, a.caseKey && "Case " + a.caseKey, a.devopsId && "DevOps " + a.devopsId].filter(Boolean).map(esc).join(" · ")}</span></span></div>`).join("")
        + (items.length > 12 ? `<button class="linkbtn" type="button" data-go="sched" style="color:var(--accent);font-weight:600">See all ${items.length}</button>` : "")
      : why ? "" : `<span class="muted">Nothing scheduled for today.${g.Tomorrow.length ? ` ${g.Tomorrow.length} tomorrow.` : ""}</span>`);
    return;
  }
  $("daySched").innerHTML = items.length ? items.slice(0, 6).map((a) => {
    const over = new Date(a.when) < new Date();
    return `<div style="display:flex;gap:10px;align-items:flex-start;font-size:14px">
      <span style="flex:0 0 46px;font-weight:700;${over ? "color:var(--red)" : ""}">${esc(hm(new Date(a.when)))}</span>
      <span style="flex:1;min-width:0"><span class="stype ${esc(a.type)}" style="margin-right:6px">${esc(a.type)}</span>${esc(a.title)}<span class="muted" style="display:block;font-size:12px">${[a.client, a.caseKey && "Case " + a.caseKey, a.devopsId && "DevOps " + a.devopsId].filter(Boolean).map(esc).join(" · ")}</span></span>
      <button class="btn2 small" type="button" data-sc-done="${a.id}" aria-label="Mark ${esc(a.title)} done">Done</button></div>`;
  }).join("") + (items.length > 6 ? `<button class="linkbtn" type="button" data-go="sched" style="color:var(--accent);font-weight:600">See all ${items.length}</button>` : "")
    : `<span class="muted">Nothing scheduled for today.${g.Tomorrow.length ? ` ${g.Tomorrow.length} tomorrow.` : ""}</span>`;
  updateSchedCount();
}
function updateSchedCount() {
  const g = ENGINE.schedGroups(S.sched, Date.now()), n = g.Overdue.length + g.Today.length;
  const el = $("schedCount"); el.hidden = !n; el.textContent = n;
  el.title = `${n} for today${g.Overdue.length ? `, ${g.Overdue.length} overdue` : ""}`;
}

/* ---------- the form ---------- */
function myCaseOptions() {
  const d = tabCrm(); if (!d) return [];
  const me = meP();
  return Object.keys(d.rows).filter((k) => !isCrmClosed(d.rows[k].status)).sort((a, b) => (ENGINE.samePerson(d.rows[b].assigned, me) - ENGINE.samePerson(d.rows[a].assigned, me)) || b.localeCompare(a)).slice(0, 300);
}
function openArr(prefill = {}) {
  const a = prefill.id ? S.sched.find((x) => x.id === prefill.id) : null;
  S.scEdit = a ? a.id : null;
  S.scType = (a && a.type) || prefill.type || "Callback";
  $("arrH").textContent = a ? "Edit arrangement" : "New arrangement";
  $("arrTypes").innerHTML = ENGINE.SCHED_TYPES.map((t) => `<button type="button" data-arr-type="${t}" aria-pressed="${t === S.scType}">${t}</button>`).join("");
  const d = tabCrm();
  $("arrCaseList").innerHTML = myCaseOptions().map((k) => `<option value="${esc(k)}">${esc((d.rows[k].client || "") + " – " + (d.rows[k].subject || ""))}</option>`).join("");
  $("arrDoList").innerHTML = (S.items || []).filter((i) => !isDoClosed(i)).map((i) => `<option value="${i.id}">${esc(i.title)}</option>`).join("");
  const when = a ? new Date(a.when) : (() => { const x = new Date(Date.now() + 3600000); x.setMinutes(x.getMinutes() < 30 ? 30 : 60, 0, 0); return x; })();
  $("arrDate").value = ymd(when); $("arrTime").value = hm(when);
  $("arrCase").value = (a ? a.caseKey : prefill.caseKey) || "";
  $("arrDo").value = (a ? a.devopsId : prefill.devopsId) || "";
  $("arrClient").value = (a ? a.client : prefill.client) || (prefill.caseKey && caseInfo(prefill.caseKey) ? caseInfo(prefill.caseKey).client : "") || "";
  $("arrNotes").value = (a && a.notes) || "";
  $("arrRemind").value = String(a ? a.remind : 15);
  $("arrTitle").value = (a && a.title) || suggestTitle();
  $("arrDelete").hidden = !a;
  $("arrDlg").showModal();
  $("arrTitle").focus(); $("arrTitle").select();
}
function suggestTitle() {
  const who = $("arrClient").value.trim() || ($("arrCase").value ? "the client" : "");
  const base = TYPE_TITLE[S.scType] || "";
  const ref = $("arrCase").value ? ` (case ${$("arrCase").value.trim()})` : $("arrDo").value ? ` (DevOps ${$("arrDo").value.trim()})` : "";
  return `${base}${who ? " " + who : ""}${ref}`.trim();
}
$("arrTypes").addEventListener("click", (e) => {
  const b = e.target.closest("[data-arr-type]"); if (!b) return;
  const wasSuggested = $("arrTitle").value === suggestTitle();
  S.scType = b.dataset.arrType;
  document.querySelectorAll("[data-arr-type]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.arrType === S.scType)));
  if (wasSuggested || !$("arrTitle").value.trim()) $("arrTitle").value = suggestTitle();
});
$("arrCase").addEventListener("change", () => {
  const before = suggestTitle();
  const ci = caseInfo(caseKey($("arrCase").value));
  if (ci && !$("arrClient").value) $("arrClient").value = ci.client || "";
  if (ci && !$("arrDo").value) { const ds = devopsOfCase(ci.key); if (ds.length) $("arrDo").value = ds[0]; }
  if (!$("arrTitle").value.trim() || $("arrTitle").value === before || /^(Call back|Follow up with|Meeting with|Deadline:|Remember:)\s*(the client)?\s*(\(case.*\))?$/.test($("arrTitle").value)) $("arrTitle").value = suggestTitle();
});
$("arrQuick").addEventListener("click", (e) => {
  const b = e.target.closest("[data-quick]"); if (!b) return;
  const d = new Date();
  if (b.dataset.quick === "1h") { d.setTime(Date.now() + 3600000); d.setSeconds(0, 0); }
  else if (b.dataset.quick === "pm") d.setHours(14, 0, 0, 0);
  else if (b.dataset.quick === "tom") { d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); }
  else if (b.dataset.quick === "mon") { d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(9, 0, 0, 0); }
  $("arrDate").value = ymd(d); $("arrTime").value = hm(d);
});
$("arrCancel").addEventListener("click", () => $("arrDlg").close());
$("arrDelete").addEventListener("click", () => {
  if (!S.scEdit || !confirm("Delete this arrangement?")) return;
  S.schedGone = { ...(S.schedGone || {}), [S.scEdit]: new Date().toISOString() };
  const del = S.sched.find((x) => x.id === S.scEdit);
  if (del && del.nsId) { S.schedNsGone = [...S.schedNsGone.filter((x) => x.nsId !== del.nsId), { id: del.id, nsId: del.nsId }]; store.set("sh.schedNsGone", S.schedNsGone); }
  S.sched = S.sched.filter((x) => x.id !== S.scEdit); saveSched(); $("arrDlg").close(); render();
});
$("arrForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("arrTitle").value.trim();
  const when = new Date(`${$("arrDate").value}T${$("arrTime").value || "09:00"}`);
  if (!title) { $("arrTitle").focus(); return; }
  if (isNaN(when)) { $("arrDate").focus(); return; }
  const data = { type: S.scType, title, when: when.toISOString(), caseKey: caseKey($("arrCase").value) || "", devopsId: Number($("arrDo").value) || "", client: $("arrClient").value.trim(), notes: $("arrNotes").value.trim(), remind: Number($("arrRemind").value) };
  if (S.scEdit) { const a = S.sched.find((x) => x.id === S.scEdit); Object.assign(a, data, { snoozeUntil: null, notifiedFor: null }); touch(a); }
  else S.sched.push({ id: "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...data, done: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  saveSched(); $("arrDlg").close();
  banner("info", `Scheduled: <b>${esc(title)}</b> · ${esc(whenText(data.when).day)} ${esc(whenText(data.when).time)}${data.remind >= 0 ? " · you'll get a reminder" : ""}.`);
  render();
});

/* ---------- actions ---------- */
function markDone(id, done = true) { const a = S.sched.find((x) => x.id === id); if (!a) return; a.done = done; a.doneAt = done ? new Date().toISOString() : null; touch(a); saveSched(); }
function snooze(id, mins) {
  const a = S.sched.find((x) => x.id === id); if (!a) return;
  let t;
  if (mins === "tom") { t = new Date(); t.setDate(t.getDate() + 1); t.setHours(9, 0, 0, 0); a.when = t.toISOString(); a.snoozeUntil = null; a.notifiedFor = null; }
  else if (mins === "remind15") { a.snoozeUntil = new Date(Date.now() + 15 * 60000).toISOString(); }     // reminder again in 15 min, time unchanged
  else { t = new Date(Math.max(Date.now(), new Date(a.when).getTime()) + Number(mins) * 60000); a.when = t.toISOString(); a.snoozeUntil = null; a.notifiedFor = null; }
  if (mins !== "remind15") touch(a);
  saveSched();
}
function icsFor(a) {
  const dt = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const escI = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (m) => "\\" + m);
  const desc = [a.client && `Client: ${a.client}`, a.caseKey && `NetSuite case ${a.caseKey}`, a.devopsId && `DevOps ${a.devopsId}`, a.notes, "Created in the AHT Support Hub"].filter(Boolean).join("\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AHT Support Hub//Schedule//EN", "BEGIN:VEVENT",
    `UID:${a.id}@aht-support-hub`, `DTSTAMP:${dt(new Date())}`, `DTSTART:${dt(a.when)}`, `DTEND:${dt(new Date(new Date(a.when).getTime() + (a.type === "Meeting" ? 60 : 15) * 60000))}`,
    `SUMMARY:${escI(a.type + ": " + a.title)}`, `DESCRIPTION:${escI(desc)}`];
  if (Number(a.remind) >= 0) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escI(a.title)}`, `TRIGGER:-PT${Number(a.remind)}M`, "END:VALARM");
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}
document.addEventListener("click", (e) => {
  const n = e.target.closest("[data-sched-new]");
  if (n) { openArr({ caseKey: n.dataset.case || "", devopsId: n.dataset.do || "", client: n.dataset.client || "" }); if ($("insight").open) $("insight").close(); return; }
  const d = e.target.closest("[data-sc-done]"); if (d) { markDone(d.dataset.scDone); dismissToast(d.dataset.scDone); render(); return; }
  const u = e.target.closest("[data-sc-undo]"); if (u) { markDone(u.dataset.scUndo, false); render(); return; }
  const s = e.target.closest("[data-sc-snooze]"); if (s) { snooze(s.dataset.scSnooze, s.dataset.mins); dismissToast(s.dataset.scSnooze); render(); return; }
  const ed = e.target.closest("[data-sc-edit]"); if (ed) { openArr({ id: ed.dataset.scEdit }); return; }
  const ic = e.target.closest("[data-sc-ics]"); if (ic) { const a = S.sched.find((x) => x.id === ic.dataset.scIcs); if (a) download(`${(a.type + " " + (a.client || a.title)).replace(/[^\w -]+/g, "").slice(0, 60)}.ics`, icsFor(a), "text/calendar"); return; }
  const day = e.target.closest("[data-sc-day]"); if (day) { S.scDay = S.scDay === day.dataset.scDay ? "" : day.dataset.scDay; renderSched(); return; }
  const tx = e.target.closest("[data-toast-close]"); if (tx) { dismissToast(tx.dataset.toastClose); }
});
$("scNew").addEventListener("click", () => openArr());
$("scViewing").addEventListener("click", (e) => {
  if (e.target.closest("#scBack")) { S.scPicking = S.dsPicking = false; setSchedSel({ mode: "me", emails: [] }); renderSched(); }
  if (e.target.closest("#scRefreshOther")) { schedView().emails.forEach((x) => loadOtherSched(x, true)); renderSched(); }
});
$("scQ").addEventListener("input", renderSched);
$("scType").addEventListener("change", renderSched);
$("scDone").addEventListener("change", renderSched);
$("scAlerts").addEventListener("click", () => { if ("Notification" in window) Notification.requestPermission().then(() => renderSched()); });

/* ---------- reminders ---------- */
function dismissToast(id) { const t = document.querySelector(`.toast[data-id="${CSS && CSS.escape ? CSS.escape(id) : id}"]`); if (t) t.remove(); }
function showToast(a) {
  if (document.querySelector(`.toast[data-id="${a.id}"]`)) return;
  const w = whenText(a.when), url = a.caseKey && caseInfo(a.caseKey) ? caseUrl(caseInfo(a.caseKey)) : "";
  const el = document.createElement("div");
  el.className = "toast"; el.dataset.id = a.id; el.setAttribute("role", "alert");
  el.innerHTML = `<span class="muted" style="font-size:12.5px">${esc(a.type)} · ${esc(w.day)} ${esc(w.time)}</span><span class="tt">${esc(a.title)}</span>
    ${a.client || a.caseKey || a.devopsId ? `<span class="muted" style="font-size:13px">${[a.client, a.caseKey && "Case " + a.caseKey, a.devopsId && "DevOps " + a.devopsId].filter(Boolean).map(esc).join(" · ")}</span>` : ""}
    ${a.notes ? `<span style="font-size:13px">${esc(a.notes.slice(0, 160))}</span>` : ""}
    <span class="acts"><button class="btn small" type="button" data-sc-done="${a.id}">Done</button><button class="btn2 small" type="button" data-sc-snooze="${a.id}" data-mins="remind15">Remind me in 15 min</button>${url ? `<button class="btn2 small" type="button" data-open="${esc(url)}">Open case</button>` : ""}<button class="btn2 small" type="button" data-toast-close="${a.id}">Close</button></span>`;
  $("toasts").appendChild(el);
}
function checkReminders() {
  const due = ENGINE.dueReminders(S.sched, Date.now());
  if (!due.length) { updateSchedCount(); return; }
  due.forEach((a) => {
    a.notifiedFor = a.snoozeUntil || a.when;
    showToast(a);
    try {
      if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
        const n = new Notification(`${a.type}: ${a.title}`, { body: [whenText(a.when).time, a.client, a.caseKey && "Case " + a.caseKey].filter(Boolean).join(" · "), tag: a.id });
        n.onclick = () => { window.focus(); show("sched"); n.close(); };
      }
    } catch (e) { /* desktop alerts are optional */ }
  });
  saveSched();
  if (S.view === "sched" || S.view === "day") render();
}
setInterval(checkReminders, 30000);
setTimeout(checkReminders, 1500);
updateSchedCount();

/* sample arrangements for other people, in sample mode */
function demoOtherSched(email) {
  const n = email.split("@")[0], plus = (days, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const C = { lerato: ["Acme Retail Holdings Ltd", "10440", 2201], johan: ["Orbit Media Group", "10431", 2205], ayesha: ["Blue Crane Logistics", "10462", 2273], petunia: ["Hopelands", "10501", ""], sipho: ["Toyota SA", "10502", ""] }[n] || ["Sunbird Travel cc", "10455", ""];
  return [
    { id: n + "1", type: "Callback", title: `Call back ${C[0]}`, when: plus(0, 10, 30), caseKey: C[1], devopsId: C[2], client: C[0], notes: "Promised an update before lunch.", remind: 15, done: false },
    { id: n + "2", type: "Follow-up", title: `Check the fix with ${C[0]}`, when: plus(1, 14), caseKey: C[1], devopsId: C[2], client: C[0], notes: "", remind: 60, done: false },
    { id: n + "3", type: "Meeting", title: "Weekly client check-in", when: plus(3, 9), caseKey: "", devopsId: "", client: C[0], notes: "", remind: 60, done: false },
    { id: n + "4", type: "Callback", title: `Missed: call ${C[0]} finance`, when: plus(-1, 15), caseKey: C[1], devopsId: "", client: C[0], notes: "", remind: 15, done: false },
  ];
}
/* sample arrangements in sample mode */

function demoSched() {
  if (S.sched.some((a) => a.demo)) return;
  const at = (h, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
  const plus = (days, h) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d.toISOString(); };
  S.sched.push(
    { id: "d1", demo: true, type: "Callback", title: "Call back Harbour Pharma about the payment rerun", when: new Date(at(9, 30)).toISOString(), caseKey: "10459", devopsId: 2245, client: "Harbour Pharma (Pty) Ltd", notes: "Ask for Thandi in finance, 011 555 0101. Month-end on Friday.", remind: 15, done: false },
    { id: "d2", demo: true, type: "Follow-up", title: "Confirm the tax line fix with Acme Retail", when: new Date(Date.now() + 2 * 3600000).toISOString(), caseKey: "10440", devopsId: 2201, client: "Acme Retail Holdings Ltd", notes: "DevOps is closed; get sign-off, then close the case.", remind: 15, done: false },
    { id: "d3", demo: true, type: "Meeting", title: "Teams session with Sunbird on bank import mapping", when: plus(1, 10), caseKey: "10455", devopsId: "", client: "Sunbird Travel cc", notes: "", remind: 60, done: false },
    { id: "d4", demo: true, type: "Deadline", title: "Payslip fix promised to Lindiwe Textiles", when: plus(3, 16), caseKey: "10492", devopsId: 2260, client: "Lindiwe Textiles", notes: "", remind: 1440, done: false },
  );
  updateSchedCount();
}

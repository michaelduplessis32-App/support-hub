/* =====================================================================
   AHT Support Hub – Team › Teams reminders › Reminders: filter by consultant, and remind that
   consultant in Teams about all their outstanding work or only the cases the administrator ticks.
   Sent from the administrator's Teams account and tracked like every other reminder.
   ===================================================================== */
const RM = { pick: {}, note: "", sending: false, msg: "" };   // pick: { [email]: Set of keys } (missing = everything ticked)
const rmKey = (r) => (r.kind === "case" ? "case:" + r.nr : "do:" + r.id);
function rmRows(p) { return doNextRows({ person: p, self: false }).filter((r) => !(typeof reminderSkipped === "function" && reminderSkipped(r.kind === "case" ? { kind: "case", nr: r.nr } : { kind: "do", caseNr: r.caseNr || (doById(r.id) && doById(r.id).crm ? caseKey(doById(r.id).crm) : "") }))); }
function rmPicked(email, rows) { const s = RM.pick[email]; return s ? rows.filter((r) => s.has(rmKey(r))) : rows; }
function rmLastReminded(email, r) {
  const k = rmKey(r);
  const hits = (S.remlog || []).filter((e) => lc(e.email) === email && (e.key === k || (r.kind === "do" ? e.itemId === r.id : e.crm && String(e.crm) === String(r.nr)))).sort((a, b) => (a.at < b.at ? 1 : -1));
  return hits[0] || null;
}
function renderRemindPanel() {
  const sec = $("fuLH") && $("fuLH").closest("section"); if (!sec) return;
  // the consultant filter, next to the list's heading
  const head = sec.querySelector(".sechead");
  if (!$("fuWho")) head.insertAdjacentHTML("beforeend", `<label class="fuwho">Show reminders for <select class="inp small" id="fuWho"></select></label>`);
  const staff = people().filter((p) => p.active !== false && p.role !== "admin" || (p.active !== false && casesOf(p).length)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  $("fuWho").innerHTML = `<option value="">All consultants</option>` + staff.map((p) => `<option value="${esc(lc(p.email))}" ${lc(p.email) === S.followPerson ? "selected" : ""}>${esc(p.name || p.email)}${ENGINE.onLeave(p) ? " (on leave)" : ""}</option>`).join("");
  let box = $("fuRemind");
  if (!box) { box = document.createElement("div"); box.id = "fuRemind"; $("fuFilter").before(box); }
  const p = S.followPerson ? staff.find((x) => lc(x.email) === S.followPerson) || people().find((x) => lc(x.email) === S.followPerson) : null;
  if (!p) { box.innerHTML = ""; box.hidden = true; return; }
  box.hidden = false;
  const email = lc(p.email), rows = rmRows(p), picked = rmPicked(email, rows), first = String(p.name || "").split(" ")[0] || "them";
  const signed = typeof msSignedIn === "function" && msSignedIn();
  const PRI = { red: "Urgent", orange: "Soon", green: "On track" };
  box.innerHTML = `<div class="rmbox">
    <div class="rmhead"><div><h3 style="margin:0">Remind ${esc(p.name || p.email)}</h3><span class="muted" style="font-size:13px">${rows.length ? `${plural(rows.length, "item")} outstanding. Tick what to remind ${esc(first)} about, or remind about everything.` : `${esc(first)} has no outstanding work.`}</span></div>
      ${rows.length ? `<span class="rmsel"><button type="button" class="linkbtn" data-rm-all="1">Select all</button> · <button type="button" class="linkbtn" data-rm-all="0">Select none</button> · <button type="button" class="linkbtn" data-rm-all="first">Only "Do first"</button></span>` : ""}</div>
    ${rows.length ? `<div class="tablebox"><table class="rmtable"><thead><tr><th><span class="sr">Remind</span></th><th>Item</th><th>Title</th><th>Client</th><th>What's needed</th><th>Last reminded</th></tr></thead><tbody>
      ${rows.map((r) => { const k = rmKey(r), on = picked.includes(r), last = rmLastReminded(email, r); const st = last && typeof STATUS !== "undefined" ? STATUS[last.status] : null;
        return `<tr class="${on ? "" : "muted"}"><td><input type="checkbox" class="cb" data-rm-pick="${esc(k)}" ${on ? "checked" : ""} aria-label="Remind about ${esc(r.title)}"></td>
        <td class="nowrap">${r.kind === "case" ? '<span class="kind case">Case</span>' : '<span class="kind do">DevOps</span>'} ${refsHtml(r.kind === "case" ? { caseKey: r.nr } : { devopsId: r.id })}</td><td style="min-width:200px;font-weight:600">${esc(r.title)}</td><td>${esc(r.client || "—")}</td>
        <td class="why-${r.tone}" style="min-width:200px"><span class="pri ${r.tone}"><span class="dot" aria-hidden="true"></span>${PRI[r.tone]}</span> ${esc(r.why)}</td>
        <td class="nowrap">${last ? `${esc(ago(new Date(last.at)))}${st ? ` <span class="badge ${st.cls}">${esc(st.label)}</span>` : ""}` : '<span class="muted">Never</span>'}</td></tr>`; }).join("")}
    </tbody></table></div>
    <label class="field">Add a note <span class="muted" style="font-weight:400">(optional, goes at the top of the message)</span><textarea class="inp" id="rmNote" rows="2" style="font-family:inherit" placeholder="e.g. Please update these before Friday's client meeting.">${esc(RM.note)}</textarea></label>
    <div class="wrow" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <button type="button" class="btn" data-rm-send="picked" ${RM.sending || !picked.length ? "disabled" : ""}>${RM.sending ? "Sending…" : `Remind about ${picked.length === rows.length ? "all" : "the"} ${plural(picked.length, "selected item")}`}</button>
      ${picked.length !== rows.length ? `<button type="button" class="btn2" data-rm-send="all" ${RM.sending ? "disabled" : ""}>Remind about all ${rows.length} outstanding</button>` : ""}
      ${signed ? `<span class="muted" style="font-size:12.5px">Sent in Teams from your account. ${esc(first)} sees one message with the list.</span>` : `<span class="muted" style="font-size:12.5px">Needs your Microsoft sign-in.</span> <button class="btn2 small" type="button" data-ms-signin="">Sign in to Teams</button>`}
    </div>` : ""}
    ${RM.msg ? `<div class="banner ${/^Not sent/.test(RM.msg) ? "err" : "info"}" role="status" style="margin-top:8px">${RM.msg}</div>` : ""}
  </div>`;
}
/** Send one Teams message with the chosen items, and track each item like any other reminder. */
async function rmSend(p, items) {
  const first = String(p.name || "").split(" ")[0] || "there";
  const line = (r) => { const ref = r.kind === "case" ? `Case ${esc(r.nr)}${r.refs.dos.length ? ` · DevOps ${esc(r.refs.dos.join(", "))}` : ""}` : `DevOps ${esc(r.id)}${r.refs.cases.length ? ` · Case ${esc(r.refs.cases.join(", "))}` : ""}`;
    const u = r.url && safeUrl(r.url); return `<li><b>${u ? `<a href="${esc(u)}">${ref}</a>` : ref}</b> · ${esc(r.title)}${r.client ? ` (${esc(r.client)})` : ""}<br><i>${esc(r.why)}</i></li>`; };
  const note = String(RM.note || "").trim();
  const html = `<p>Hi ${esc(first)},</p>${note ? `<p>${esc(note).replace(/\r?\n/g, "<br>")}</p>` : `<p>Please give these an update when you can:</p>`}<ul>${items.map(line).join("")}</ul><p>Thank you.</p><p><i>Sent from the AHT Support Hub by ${esc((S.me && S.me.name) || "the administrator")}.</i></p>`;
  const entry = { id: "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), demo: !!S.demo, at: new Date().toISOString(), trigger: "manual", to: lc(p.email), name: p.name || p.email, from: (S.me && S.me.name) || "", html,
    items: items.map((r) => ({ key: rmKey(r), kind: r.kind === "case" ? "case" : "do", nr: r.kind === "case" ? r.nr : String(r.id), title: r.title, reason: r.why,
      reasonKind: r.flags.closeCase ? "closeCase" : r.flags.closeDo ? "closeDo" : r.kind === "case" ? "staleCase" : "", url: r.url || "", crm: r.kind === "case" ? r.nr : (r.refs.cases[0] || ""),
      id: r.kind === "do" ? r.id : null, devopsIds: r.refs.dos || [], project: "", product: r.product || "", crmStatus: "" })), held: 0, status: "sending" };
  try {
    const res = await teamsSendTo(p.email, html);
    Object.assign(entry, { status: "sent", chatId: res.chatId, chatUrl: res.chatUrl, messageId: res.messageId, at: res.at || entry.at });
    tmLogItems(entry, p);
    return entry;
  } catch (e) { Object.assign(entry, { status: "failed", error: e.message }); throw e; }
  finally { S.teamsLog.push(entry); saveTeamsLog(); }
}
$("vFollow").addEventListener("change", (e) => {
  if (e.target.id === "fuWho") { S.followPerson = e.target.value; RM.msg = ""; RM.note = ""; renderFollow(); return; }
  const c = e.target.closest("[data-rm-pick]");
  if (c) { const p = people().find((x) => lc(x.email) === S.followPerson); if (!p) return; const rows = rmRows(p); const s = RM.pick[S.followPerson] || new Set(rows.map(rmKey)); if (c.checked) s.add(c.dataset.rmPick); else s.delete(c.dataset.rmPick); RM.pick[S.followPerson] = s; RM.msg = ""; renderRemindPanel(); }
});
$("vFollow").addEventListener("input", (e) => { if (e.target.id === "rmNote") RM.note = e.target.value; });
$("vFollow").addEventListener("click", async (e) => {
  const a = e.target.closest("[data-rm-all]");
  if (a) { const p = people().find((x) => lc(x.email) === S.followPerson); if (!p) return; const rows = rmRows(p);
    RM.pick[S.followPerson] = new Set((a.dataset.rmAll === "1" ? rows : a.dataset.rmAll === "first" ? rows.filter((r) => r.rank <= 3) : []).map(rmKey)); RM.msg = ""; renderRemindPanel(); return; }
  const b = e.target.closest("[data-rm-send]"); if (!b || RM.sending) return;
  const p = people().find((x) => lc(x.email) === S.followPerson); if (!p) return;
  const rows = rmRows(p), items = b.dataset.rmSend === "all" ? rows : rmPicked(S.followPerson, rows);
  if (!items.length) return;
  if (!msSignedIn()) { RM.msg = "Not sent: sign in to Teams first (the button next to Remind)."; renderRemindPanel(); return; }
  if (!S.demo && !confirm(`Send ${p.name} a Teams message about ${plural(items.length, "item")}?`)) return;
  RM.sending = true; renderRemindPanel();
  try { await rmSend(p, items); RM.msg = `<b>Sent.</b> ${esc(p.name)} has a Teams message about ${plural(items.length, "item")}. Each one is tracked in the list below: acted on, or ignored.`; RM.note = ""; delete RM.pick[S.followPerson]; }
  catch (x) { RM.msg = `Not sent: ${esc(x.message)}`; }
  finally { RM.sending = false; renderFollow(); }
});
/* draw the panel every time the Teams reminders screen is drawn */
const _renderFollowBase = renderFollow;
renderFollow = function () { const r = _renderFollowBase.apply(this, arguments); try { renderRemindPanel(); } catch (e) { console.error(e); } return r; };

/* ---------- keep the long lists on this screen short: 5 rows, "Show all", and a Minimise switch ---------- */
const FU_SECTIONS = [["fuActioned", "fuAH"], ["fuPeople", "fuPH"], ["fuList", "fuLH"]];
S.fuMin = store.get("sh.fuMin", { fuActioned: false, fuPeople: false, fuList: false });
S.fuAll = {};
function fuCompact() {
  FU_SECTIONS.forEach(([body, h]) => {
    const tb = $(body), hd = $(h); if (!tb || !hd) return;
    const sec = hd.closest("section"), head = hd.closest(".sechead") || hd.parentElement, min = !!S.fuMin[body];
    let tg = sec.querySelector(`[data-fu-min="${body}"]`);
    if (!tg) { tg = document.createElement("button"); tg.type = "button"; tg.className = "btn2 small"; tg.dataset.fuMin = body; hd.after(tg); }
    tg.textContent = min ? "Show" : "Minimise"; tg.setAttribute("aria-expanded", String(!min));
    sec.classList.toggle("fumin", min);
    const rows = [...tb.children].filter((r) => !r.querySelector(".empty"));
    rows.forEach((r, i) => { r.hidden = !S.fuAll[body] && i >= 5; });
    let more = sec.querySelector(`[data-fu-more="${body}"]`);
    if (rows.length > 5 && !min) {
      if (!more) { more = document.createElement("button"); more.type = "button"; more.className = "btn2 small"; more.dataset.fuMore = body; more.style.alignSelf = "flex-start"; tb.closest(".tablebox").after(more); }
      more.hidden = false; more.textContent = S.fuAll[body] ? "Show fewer" : `Show all ${rows.length}`;
    } else if (more) more.hidden = true;
  });
}
document.addEventListener("click", (e) => {
  const m = e.target.closest("[data-fu-min]"); if (m) { S.fuMin = { ...S.fuMin, [m.dataset.fuMin]: !S.fuMin[m.dataset.fuMin] }; store.set("sh.fuMin", S.fuMin); fuCompact(); return; }
  const a = e.target.closest("[data-fu-more]"); if (a) { S.fuAll[a.dataset.fuMore] = !S.fuAll[a.dataset.fuMore]; fuCompact(); }
});
const _renderFollowRm = renderFollow;
renderFollow = function () { const r = _renderFollowRm.apply(this, arguments); try { fuCompact(); } catch (e) { console.error(e); } return r; };

/* ---------- Reminder follow-up board: how many of the tickets each person was reminded about they attended to ----------
   One line per person; a ticket counts once (the latest reminder about it decides). The count starts again every Monday
   (or when the administrator clicks "Start again now"); last week's result stays next to it. */
function remSince(now = Date.now()) { const wk = ENGINE.weekRange(now).start, r = Number(HUB.cfg && HUB.cfg.remReset) || 0; return Math.max(wk, r > now ? 0 : r); }
function renderRemBoard() {
  const host = $("vFollow"); if (!host) return;
  let box = $("remBoard");
  if (!box) {
    box = document.createElement("section"); box.className = "card sec"; box.id = "remBoard"; box.setAttribute("aria-labelledby", "remBoardH");
    const first = host.querySelector('section[aria-labelledby="fuH"]'); (first || host.firstElementChild).after(box);
    // the detailed statistics fold away under the board
    const det = document.createElement("details"); det.id = "fuMore"; det.className = "card sec fumore";
    det.innerHTML = '<summary style="cursor:pointer;font-weight:600">More detail: response times, Teams messages sent and every reminder</summary>';
    [$("tmLogPanel"), host.querySelector(".kpis"), $("fuAH") && $("fuAH").closest("section"), $("fuPH") && $("fuPH").closest("section")].filter(Boolean).forEach((n) => det.appendChild(n));
    box.after(det);
  }
  const now = Date.now(), since = remSince(now), wk = ENGINE.weekRange(now).start, lastStart = wk - 7 * 86400000;
  const log = typeof myLog === "function" ? myLog() : S.remlog || [];
  const cur = ENGINE.remBoard(log, since, now);
  const last = new Map(ENGINE.remBoard(log.filter((e) => new Date(e.at).getTime() < wk), lastStart, wk - 1).map((x) => [x.email, x]));
  const team = (typeof supportPeople === "function" ? supportPeople() : people()).filter((p) => p.active !== false && p.email);
  const rows = new Map(cur.map((x) => [x.email, x]));
  team.forEach((p) => { if (!rows.has(lc(p.email))) rows.set(lc(p.email), { email: lc(p.email), name: p.name || p.email, reminded: 0, attended: 0, waiting: 0, ignored: 0, pct: null, tickets: [] }); });
  const nameOf = (x) => { const p = people().find((y) => lc(y.email) === x.email); return (p && p.name) || x.name; };
  const list = [...rows.values()].sort((a, b) => (b.reminded > 0) - (a.reminded > 0) || b.ignored - a.ignored || (a.pct ?? 101) - (b.pct ?? 101) || nameOf(a).localeCompare(nameOf(b)));
  const tot = cur.reduce((t, x) => ({ r: t.r + x.reminded, a: t.a + x.attended }), { r: 0, a: 0 });
  const d = (t) => new Date(t).toLocaleString("en-ZA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const open = S.remOpen || "";
  const st = (e) => e.status === "acted" ? '<span class="pill ok">Attended</span>' : e.status === "late" ? '<span class="pill ok">Attended (late)</span>' : e.status === "gone" ? '<span class="pill ok">Closed / left the Hub</span>' : e.status === "ignored" ? '<span class="pill bad">Not attended</span>' : '<span class="pill">Waiting</span>';
  box.innerHTML = `<div class="sechead"><h2 id="remBoardH">Reminded tickets attended to</h2>
      <div class="filters"><span class="muted" style="font-size:13px">Counting since ${esc(d(since))} · starts again every Monday</span>${isUnlocked() ? '<button class="btn2 small" type="button" id="remReset">Start again now</button>' : ""}</div></div>
    <div class="help" style="margin-top:0">${tot.r ? `<b>${tot.a} of ${tot.r}</b> reminded tickets attended to so far.` : "No reminders sent in this period yet."} A ticket counts once, however often it was reminded. <b>Attended</b>: the person updated it after the reminder (or it closed). <b>Not attended</b>: no update within the time allowed. Click a name to see the tickets.</div>
    <div class="tablebox"><table class="remboard"><thead><tr><th>Person</th><th>Reminded</th><th>Attended to</th><th>Waiting</th><th>Not attended</th><th style="min-width:170px">Score</th><th>Last week</th></tr></thead><tbody>
    ${list.map((x) => { const lw = last.get(x.email), on = open === x.email;
      return `<tr class="${on ? "picked" : ""}"><td><button type="button" class="linkbtn" data-remp="${esc(x.email)}" aria-expanded="${on}" style="font-weight:600">${esc(nameOf(x))}</button></td>
        <td>${x.reminded}</td><td><b>${x.attended}</b></td><td>${x.waiting}</td><td>${x.ignored ? `<b style="color:var(--red)">${x.ignored}</b>` : 0}</td>
        <td>${x.pct === null ? '<span class="muted">No reminders</span>' : `<span style="display:flex;gap:8px;align-items:center"><span class="track" style="flex:1"><span class="fill ${x.pct >= 80 ? "" : x.pct >= 50 ? "warn" : "full"}" style="width:${x.pct}%"></span></span><b>${x.pct}%</b></span>`}</td>
        <td class="muted">${lw && lw.reminded ? `${lw.attended} of ${lw.reminded}` : "–"}</td></tr>
        ${on ? `<tr class="remtk"><td colspan="7">${x.tickets.length ? `<ul class="celist">${x.tickets.map((e) => `<li><span><b>${e.itemId ? "DevOps " + esc(e.itemId) : ""}${e.itemId && e.crm ? " · " : ""}${e.crm ? "CRM " + esc(e.crm) : ""}</b> ${esc(e.title || "")} <span class="muted" style="display:block;font-size:12.5px">Reminded ${esc(d(e.at))}${e.actedAt ? " · updated " + esc(d(e.actedAt)) : ""}</span></span>${st(e)}</li>`).join("")}</ul>` : '<span class="muted">No reminders in this period.</span>'}</td></tr>` : ""}`; }).join("")}
    </tbody></table></div>`;
}
document.addEventListener("click", async (e) => {
  const pb = e.target.closest && e.target.closest("[data-remp]");
  if (pb) { S.remOpen = S.remOpen === pb.dataset.remp ? "" : pb.dataset.remp; renderRemBoard(); return; }
  if (e.target.closest && e.target.closest("#remReset")) {
    if (!confirm("Start the reminder count again from now? Earlier reminders stay in the history below.")) return;
    try { await saveCfg({ ...HUB.cfg, remReset: Date.now() }, "Reminder count started again"); renderRemBoard(); } catch (x) { banner("err", esc(x.message)); }
  }
});
const _renderFollowBoard = renderFollow;
renderFollow = function () { const r = _renderFollowBoard.apply(this, arguments); try { renderRemBoard(); } catch (e) { console.error(e); } return r; };

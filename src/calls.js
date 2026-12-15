/* =====================================================================
   AHT Support Hub – phone calls with 3CX, Phase A (15 Dec 2026, Michael).
   - Incoming call: 3CX's Web Client opens the Hub with the caller's number (…/support-hub/?call=%CallerNumber%).
     The Hub finds who is calling (NetSuite contacts and customers by phone number, connector version 11, plus the
     numbers the Hub has seen on cases), suggests the client and contact, shows their CRM cases and DevOps items,
     and offers a new case with the client, contact and number filled in. An open Hub tab takes the call over, so
     there's only ever one Hub.
   - Making calls: every phone number in the Hub has a Call button that dials through the 3CX Web Client.
   Phase B (with the Hub's Azure server and the 3CX API): queues, answering and hanging up from the Hub, call logging.
   ===================================================================== */
const CALL = { open: false, number: "", at: null, cands: [], pick: 0, busy: "", err: "", q: "", res: null, ns: null };
/** The last 9 digits, the same for +27 82…, 082… and 27 82…: how numbers are matched. */
const phoneKey = (x) => { let d = String(x || "").replace(/\D/g, ""); if (/^27\d{9}$/.test(d)) d = "0" + d.slice(2); return d.length >= 7 ? d.slice(-9) : ""; };
const phoneShow = (x) => { let d = String(x || "").replace(/[^\d+]/g, ""); if (/^\+?27\d{9}$/.test(d)) d = "0" + d.replace(/^\+?27/, ""); return /^0\d{9}$/.test(d) ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : String(x || ""); };
const phoneCfg = () => (HUB.cfg && HUB.cfg.phone) || {};
const pbxUrl = () => String(phoneCfg().pbxUrl || store.get("sh.pbxUrl", "") || "").trim().replace(/\/+$/, "").replace(/\/webclient.*$/i, "");

/* ---------- making calls ---------- */
/** Dial a number through the 3CX Web Client (its own tab, reused), or the computer's phone app (tel:) when 3CX isn't set. */
function callNumber(num) {
  const d = String(num || "").replace(/[^\d+]/g, "");
  if (d.replace(/\D/g, "").length < 3) return;
  const pbx = pbxUrl();
  if (pbx) window.open(`${pbx}/webclient/#/call?phone=${encodeURIComponent(d)}`, "aht3cx");
  else location.href = `tel:${d}`;
  hubLog("call", `Called ${phoneShow(d)} from the Hub`);
}
/** A small Call button for a phone number (anywhere in the Hub). */
const callBtn = (num, label) => (String(num || "").replace(/\D/g, "").length >= 3 ? `<button type="button" class="callbtn" data-call="${esc(num)}" title="Call ${esc(phoneShow(num))} with 3CX">📞 ${esc(label || phoneShow(num))}</button>` : "");
document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-call]"); if (b) { e.preventDefault(); callNumber(b.dataset.call); } });

/* ---------- numbers the Hub has seen: case phone, the client's and its contacts' numbers ---------- */
const phoneBook = () => store.get("sh.phoneBook", null) || {};
function callRemember(ns) {
  const n = ns && ns.case; if (!n || !n.company || (typeof isAnonClient === "function" && isAnonClient(n.companyText))) return;
  const B = phoneBook(), now = new Date().toISOString(), co = { companyId: String(n.company), client: n.companyText || "", code: n.companyCode || "" };
  const put = (num, extra) => { const k = phoneKey(num); if (k) B[k] = { ...co, ...extra, at: now }; };
  put(n.companyPhone, {}); put(n.phone, n.contact ? { contactId: String(n.contact), contactName: n.contactText || "" } : {});
  (ns.contacts || []).forEach((c) => put(c.phone, { contactId: String(c.id || ""), contactName: c.name || "" }));
  const keys = Object.keys(B); if (keys.length > 5000) keys.sort((a, b) => String(B[a].at).localeCompare(String(B[b].at))).slice(0, keys.length - 5000).forEach((k) => delete B[k]);
  store.set("sh.phoneBook", B);
}

/* ---------- who is calling ---------- */
async function callLookup(number) {
  const k = phoneKey(number), out = [];
  const add = (c) => { if (!c || !c.companyId) return; const was = out.find((x) => String(x.companyId) === String(c.companyId)); if (was) { if (!was.contactId && c.contactId) Object.assign(was, { contactId: c.contactId, contactName: c.contactName }); return; } out.push(c); };
  CALL.ns = null;
  if (S.demo || (nsLiveNow() && nsCan("phoneLookup"))) {
    try {
      const r = await nsAct("phoneLookup", { phone: number }); CALL.ns = r;
      (r.contacts || []).forEach((c) => add({ companyId: c.companyId, client: c.companyName, code: "", contactId: c.id, contactName: c.name, contactEmail: c.email, why: `${c.name} has this number` }));
      (r.companies || []).forEach((c) => add({ companyId: c.id, client: c.name, code: c.code, practice: c.practice, why: c.why || "the client's number" }));
    } catch (e) { CALL.err = e.message; }
  }
  const m = k && phoneBook()[k];
  if (m) add({ ...m, why: m.contactName ? `${m.contactName}'s number (seen on a case)` : "the client's number (seen on a case)" });
  return out;
}
/** The client's cases in the Hub (open first, newest first) and the DevOps items linked to them. */
function callClientWork(c) {
  const d = tabCrm(); if (!c || !d || !d.rows) return { open: [], closed: [], dos: [] };
  const name = lc(c.client || ""), code = lc(c.code || "");
  const mine = Object.keys(d.rows).map(caseInfo).filter(Boolean).filter((ci) => { const cl = lc(ci.client || ""); return (code && (cl.startsWith(code + " ") || cl === code)) || (name && (cl === name || cl.includes(name) || name.includes(cl.replace(/^[a-z]{1,4}\d{2,}\s+/i, "")))) ; });
  const byNew = (a, b) => ((b.created || 0) - (a.created || 0));
  const open = mine.filter((x) => !x.closed).sort(byNew), closed = mine.filter((x) => x.closed).sort(byNew).slice(0, 8);
  const ids = [...new Set(open.concat(closed).flatMap((x) => devopsOfCase(x.key)))];
  const dos = ids.map(doById).filter(Boolean).sort((a, b) => (isDoClosed(a) - isDoClosed(b)) || (new Date(b.changed) - new Date(a.changed)));
  return { open, closed, dos };
}

/* ---------- the caller screen ---------- */
async function callShow(number, how) {
  CALL.number = String(number || "").trim(); CALL.at = new Date(); CALL.pick = 0; CALL.cands = []; CALL.err = ""; CALL.res = null; CALL.q = ""; CALL.how = how || "incoming";
  let d = $("callDlg");
  if (!d) {
    document.body.insertAdjacentHTML("beforeend", '<dialog id="callDlg" class="ncdlg calldlg" aria-labelledby="callH"><div id="callBody"></div></dialog>');
    d = $("callDlg");
    d.addEventListener("click", callClick); d.addEventListener("input", (e) => { if (e.target.id === "callQ") CALL.q = e.target.value; if (e.target.id === "callNum") CALL.typed = e.target.value; });
    d.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "callQ") { e.preventDefault(); d.querySelector("[data-call-find]").click(); } if (e.key === "Enter" && e.target.id === "callNum") { e.preventDefault(); d.querySelector("[data-call-look]").click(); } });
  }
  if (d.showModal && !d.open) d.showModal(); else d.open = true;
  CALL.open = true;
  if (!CALL.number) { callRender(); return; }
  CALL.busy = "look"; callRender();
  CALL.cands = await callLookup(CALL.number);
  CALL.busy = ""; callRender();
  hubLog("call", `${CALL.how === "incoming" ? "Call from" : "Looked up"} ${phoneShow(CALL.number)}${CALL.cands[0] ? ` (${CALL.cands[0].client})` : " (number not known)"}`);
}
function callRender() {
  const b = $("callBody"); if (!b) return;
  const c = CALL.cands[CALL.pick], w = c ? callClientWork(c) : null;
  const head = `<div class="nchead"><h2 id="callH">${CALL.number ? `📞 ${CALL.how === "incoming" ? "Call from" : "Number"} ${esc(phoneShow(CALL.number))}` : "📞 Who is calling?"}</h2><button class="btn2 small" type="button" data-call-close>Close</button></div>`;
  if (!CALL.number) {
    b.innerHTML = `<div class="ncin">${head}<p class="help">Type the caller's number to see who it is, their cases and DevOps items.</p>
      <div class="wrow"><input class="inp" id="callNum" value="${esc(CALL.typed || "")}" placeholder="e.g. 082 607 0943" autocomplete="off" style="flex:1"><button class="btn" type="button" data-call-look>Look up</button></div></div>`;
    const i = $("callNum"); if (i) i.focus(); return;
  }
  const cases = (list) => list.length ? `<ul class="calllist">${list.map((ci) => `<li><span><b>${esc(ci.key)}</b> ${esc(ci.subject || "")} <span class="muted">· ${esc(ci.status || "")}${ci.assigned ? ` · ${esc(ci.assigned)}` : ""}${devopsOfCase(ci.key).length ? ` · DevOps ${devopsOfCase(ci.key).map(esc).join(", ")}` : ""}${ci.created ? ` · opened ${esc(dfmt(ci.created))}` : ""}</span></span><button class="btn2 small" type="button" data-call-case="${esc(ci.key)}">Open</button></li>`).join("")}</ul>` : '<div class="muted">None.</div>';
  const others = CALL.cands.map((x, i) => (i === CALL.pick ? "" : `<button class="btn2 small" type="button" data-call-pick="${i}">${esc(x.client)}</button>`)).join(" ");
  b.innerHTML = `<div class="ncin">${head}
    ${CALL.busy === "look" ? '<p class="muted">Looking the number up in NetSuite…</p>' : c ? `
      <div class="callwho"><div><div class="callco">${esc(c.client)}</div><div class="muted">${esc([c.code, c.practice ? "Practice " + c.practice : "", c.why].filter(Boolean).join(" · "))}</div>
        ${c.contactName ? `<div>Contact: <b>${esc(c.contactName)}</b>${c.contactEmail ? ` <span class="muted">${esc(c.contactEmail)}</span>` : ""}</div>` : ""}</div>
        <div class="wrow" style="flex-wrap:wrap;justify-content:flex-end"><button class="btn" type="button" data-call-new>+ New case for this client</button>${callBtn(CALL.number, "Call back")}</div></div>
      ${CALL.cands.length > 1 ? `<div class="wrow" style="flex-wrap:wrap;margin:6px 0"><span class="muted">Also has this number:</span> ${others}</div>` : ""}
      <h3 class="callh">Open CRM cases <span class="muted">(${w.open.length})</span></h3>${cases(w.open)}
      <h3 class="callh">DevOps items <span class="muted">(${w.dos.length})</span></h3>${w.dos.length ? `<ul class="calllist">${w.dos.map((i) => `<li><span><b>${esc(i.id)}</b> ${esc(i.title || "")} <span class="muted">· ${esc(i.state || "")}${i.assignedName ? ` · ${esc(i.assignedName)}` : ""}</span></span><button class="btn2 small" type="button" data-call-do="${esc(i.id)}">Open</button></li>`).join("")}</ul>` : '<div class="muted">None.</div>'}
      ${w.closed.length ? `<details style="margin-top:8px"><summary>Closed cases (${w.closed.length})</summary>${cases(w.closed)}</details>` : ""}
      <details style="margin-top:10px"><summary>Not this client?</summary>${callSearchHtml()}</details>`
    : `<p><b>This number isn't known yet.</b> Find the client, or make a case and link the client there.</p>${callSearchHtml()}
       <div class="wrow" style="margin-top:8px"><button class="btn2" type="button" data-call-new>+ New case</button>${callBtn(CALL.number, "Call back")}</div>`}
    ${CALL.err ? `<div class="wmsg err">${esc(CALL.err)}</div>` : ""}
    ${!S.demo && !(nsLiveNow() && nsCan("phoneLookup")) ? `<p class="help">${nsLiveNow() ? "Looking numbers up in NetSuite needs connector <b>version 11</b>. Until then the Hub only knows numbers it has seen on cases you opened." : "Connect NetSuite (Go live) to look numbers up."}</p>` : ""}
  </div>`;
}
function callSearchHtml() {
  return `<div class="wrow" style="margin-top:6px"><input class="inp" id="callQ" value="${esc(CALL.q)}" placeholder="Practice number, client code or name" autocomplete="off" style="flex:1"><button class="btn2 small" type="button" data-call-find ${CALL.busy === "find" ? "disabled" : ""}>${CALL.busy === "find" ? "Searching…" : "Search"}</button></div>
    ${CALL.res ? CALL.res.length ? `<ul class="calllist">${CALL.res.map((r, i) => `<li><span><b>${esc(r.name)}</b> <span class="muted">${esc([r.code, r.practice ? "Practice " + r.practice : "", r.phone].filter(Boolean).join(" · "))}</span></span><button class="btn2 small" type="button" data-call-use="${i}">This client</button></li>`).join("")}</ul>` : '<div class="muted">No client matches.</div>' : ""}`;
}
async function callClick(e) {
  const t = e.target.closest("button"); if (!t) { if (e.target === $("callDlg")) $("callDlg").close(); return; }
  if (t.dataset.callClose !== undefined) { $("callDlg").close(); CALL.open = false; return; }
  if (t.dataset.callLook !== undefined) { const n = String(CALL.typed || "").trim(); if (phoneKey(n)) callShow(n, "lookup"); return; }
  if (t.dataset.callPick !== undefined) { CALL.pick = Number(t.dataset.callPick); callRender(); return; }
  if (t.dataset.callCase !== undefined) { $("callDlg").close(); openWork({ caseKey: t.dataset.callCase, tab: "overview" }); return; }
  if (t.dataset.callDo !== undefined) { $("callDlg").close(); openWork({ devopsId: Number(t.dataset.callDo), tab: "devops" }); return; }
  if (t.dataset.callFind !== undefined) {
    const q = String(CALL.q || "").trim(); if (q.length < 2) return;
    CALL.busy = "find"; callRender();
    try { const r = await nsAct("searchCompany", { q }); CALL.res = ((r && r.results) || []).filter((x) => !(typeof isAnonClient === "function" && isAnonClient(`${x.code} ${x.name}`))); } catch (x) { CALL.err = x.message; }
    CALL.busy = ""; callRender(); return;
  }
  if (t.dataset.callUse !== undefined) {
    const r = CALL.res[Number(t.dataset.callUse)];
    const c = { companyId: r.id, client: r.name, code: r.code, practice: r.practice, why: "chosen by you" };
    CALL.cands = [c, ...CALL.cands.filter((x) => String(x.companyId) !== String(r.id))]; CALL.pick = 0; CALL.res = null;
    // remember it for next time this number calls
    const B = phoneBook(), k = phoneKey(CALL.number); if (k) { B[k] = { companyId: String(r.id), client: r.name, code: r.code || "", at: new Date().toISOString() }; store.set("sh.phoneBook", B); }
    callRender(); return;
  }
  if (t.dataset.callNew !== undefined) {
    const c = CALL.cands[CALL.pick];
    $("callDlg").close();
    ncOpen({ phone: phoneShow(CALL.number), origin: "", ...(c ? { _co: { id: String(c.companyId), name: c.client, code: c.code || "", practice: c.practice || "" }, contact: c.contactId ? String(c.contactId) : undefined } : {}) });
  }
}

/* ---------- the call address 3CX opens: ?call=<number> ----------
   One Hub at a time: an open Hub tab takes the call over and this new tab closes itself. */
const CALL_BC = typeof BroadcastChannel === "function" ? new BroadcastChannel("aht-support-hub-calls") : null;
const callReady = () => !!(S.demo || (tabCrm() && Object.keys(tabCrm().rows || {}).length)) && !(typeof HUB === "undefined");
if (CALL_BC) CALL_BC.onmessage = (ev) => {
  const m = ev.data || {};
  if (m.t === "call" && m.id !== CALL.myId && callReady()) { CALL_BC.postMessage({ t: "callok", id: m.id }); try { window.focus(); } catch (e) { /* the browser decides */ } callShow(m.n, "incoming"); }
  if (m.t === "callok" && m.id === CALL.myId) CALL.taken = true;
};
(function callFromAddress() {
  let n = ""; try { n = new URLSearchParams(location.search).get("call") || (/[#&?]call=([^&]+)/.exec(location.hash) || [])[1] || ""; } catch (e) { n = ""; }
  n = decodeURIComponent(n || "").trim();
  if (!n || !phoneKey(n)) return;
  try { const u = new URL(location.href); u.searchParams.delete("call"); u.hash = u.hash.replace(/[#&?]?call=[^&]*/, ""); history.replaceState(null, "", u.toString()); } catch (e) { /* leave it */ }
  CALL.myId = Math.random().toString(36).slice(2);
  if (CALL_BC) CALL_BC.postMessage({ t: "call", n, id: CALL.myId });
  setTimeout(() => {
    if (CALL.taken) { try { window.close(); } catch (e) { /* not ours to close */ } document.title = "Shown in your Support Hub"; if (typeof banner === "function") banner("info", `The call from ${esc(phoneShow(n))} is shown in your other Support Hub tab. You can close this one.`); return; }
    let tries = 0;
    const wait = () => { if (callReady()) callShow(n, "incoming"); else if (++tries < 120) setTimeout(wait, 1000); };
    wait();
  }, 900);
})();
document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-caller]"); if (!b) return; e.preventDefault(); const st = $("settings"); if (st && st.open && st.contains(b)) st.close(); CALL.typed = ""; callShow("", "lookup"); });

/* ---------- Your account (with DevOps and NetSuite): 3CX ---------- */
function callAddress() { return `${location.origin}${location.pathname.replace(/index\.html$/, "")}?call=%CallerNumber%`; }
function pbxAcctHtml() {
  const admin = HUB.role === "admin", shared = String(phoneCfg().pbxUrl || ""), own = String(store.get("sh.pbxUrl", "") || "");
  return `<h2 id="pbxH" style="margin:6px 0 0;font-size:16px">3CX phone system</h2>
    <div class="help">Calls from clients open the Hub with the caller: who it is, their CRM cases and DevOps items, and a new case already filled in. 📞 Call buttons in the Hub dial through the 3CX Web Client.</div>
    <div class="filters" style="margin-top:6px">
      <input class="inp" id="pbxUrl" value="${esc(shared || own)}" placeholder="https://yourcompany.3cx.co.za (the 3CX Web Client address)" style="flex:1 1 240px;min-width:0" autocomplete="off" ${shared && !admin ? "disabled" : ""}>
      ${!shared || admin ? '<button class="btn" type="button" data-pbx-save>Save</button>' : ""}
    </div>
    ${CALL.acctMsg ? `<div class="wmsg ${CALL.acctMsg.ok ? "ok" : "err"}" role="status" style="margin-top:4px;font-weight:600;color:var(${CALL.acctMsg.ok ? "--green" : "--red"})">${esc(CALL.acctMsg.text)}</div>` : ""}
    <div class="help">${shared ? (admin ? "Saved for everyone in the Hub." : "Set by the administrator for everyone.") : admin ? "Saving sets it for everyone in the Hub." : "Only for you, until the administrator sets it for everyone."}</div>
    <div class="help" style="margin-top:8px"><b>Once, in the 3CX Web Client</b> › Settings › Integration: choose to open a contact or CRM address on calls, paste this address and tick that it opens <b>automatically</b>:</div>
    <div class="filters" style="margin-top:4px;align-items:center"><code id="callAddr" style="flex:1 1 240px;min-width:0;overflow-wrap:anywhere">${esc(callAddress())}</code><button class="btn2" type="button" data-copy-call>Copy</button><button class="btn2" type="button" data-caller>Try it</button></div>
    <div class="help">If 3CX shows a different name for the caller's number (e.g. <code>[Number]</code>), use that instead of <code>%CallerNumber%</code>. Allow pop-ups for the 3CX Web Client, and answer calls in the Web Client in the browser: the Hub opens when you answer. The new 3CX Windows app doesn't open addresses.</div>`;
}
function renderPbxAcct() {
  const dlg = $("settings"), nsH = dlg && dlg.querySelector("#nsH"); if (!dlg || !nsH) return;
  let box = dlg.querySelector("#pbxAcct");
  if (!box) { const nsBox = nsH.parentElement; nsBox.insertAdjacentHTML("afterend", `<div id="pbxAcct" class="${esc(nsBox.className || "")}" style="${esc(nsBox.getAttribute("style") || "")}"></div>`); box = dlg.querySelector("#pbxAcct"); }
  box.innerHTML = pbxAcctHtml();
}
// drawn each time Your account opens
(function () { const dlg = $("settings"); if (!dlg || typeof MutationObserver !== "function") return; new MutationObserver(() => { if (dlg.open) { CALL.acctMsg = null; renderPbxAcct(); } }).observe(dlg, { attributes: true, attributeFilter: ["open"] }); renderPbxAcct(); })();
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("[data-pbx-save], [data-copy-call]"); if (!b) return;
  e.preventDefault();
  if (b.dataset.copyCall !== undefined) { try { await navigator.clipboard.writeText(callAddress()); CALL.acctMsg = { ok: true, text: "Copied. Paste it in the 3CX Web Client › Settings › Integration." }; } catch (x) { CALL.acctMsg = { ok: false, text: "Select the address and copy it (Ctrl+C)." }; } renderPbxAcct(); return; }
  // whatever was pasted (the whole address bar, with #/people, /webclient…): only https://name[:port] is kept
  const raw = String(($("settings").querySelector("#pbxUrl") || {}).value || "").trim();
  let v = "";
  if (raw) { try { const u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw); v = u.protocol === "https:" ? u.origin : ""; } catch (x) { v = ""; } }
  const say = (ok, text) => { CALL.acctMsg = { ok, text }; };
  if (raw && !v) say(false, "That isn't a 3CX address. Copy the address from the browser while 3CX is open; it starts with https://");
  else if (HUB.role === "admin") {
    const was = (HUB.cfg.phone || {}).pbxUrl;
    HUB.cfg.phone = { ...(HUB.cfg.phone || {}), pbxUrl: v };
    if (S.demo) say(true, "Saved (sample data).");
    else { try { await saveCfg(HUB.cfg, "3CX web address"); say(true, v ? `Saved for everyone: ${v}` : "Removed."); } catch (x) { HUB.cfg.phone = { ...(HUB.cfg.phone || {}), pbxUrl: was }; store.set("sh.pbxUrl", v); say(false, `Saved for you only: the Hub's settings couldn't be saved for everyone (${x.message})`); } }
  } else { store.set("sh.pbxUrl", v); say(true, v ? `Saved for you: ${v}` : "Removed."); }
  renderPbxAcct();
});

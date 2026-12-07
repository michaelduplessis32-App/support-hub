/* =====================================================================
   AHT Support Hub – @mentions in the DevOps discussion.
   Type @ and a name: pick the person from the list, and the comment is posted with a real DevOps
   mention (they get DevOps's notification). A name typed without picking is looked up when you post.
   ===================================================================== */
const MENTION = { dir: new Map(), searched: {}, list: [], idx: 0, q: "" };   // dir: id -> { id, name, email }
const mnAdd = (o) => { if (!o || typeof o !== "object") return; const id = o.id || o.originId; const name = o.displayName || o.providerDisplayName || o.name; if (!id || !name || /^\[/.test(name)) return;
  MENTION.dir.set(String(id), { id: String(id), name: String(name).replace(/\s*<[^>]*>\s*$/, ""), email: lc(o.uniqueName || o.email || (o.properties && o.properties.Mail && o.properties.Mail.$value) || "") }); };
/** Everyone the Hub has seen in DevOps with an identity: assignees, creators, commenters. */
function mnCollect() {
  Object.values(W.dos || {}).forEach((d) => { if (!d || !d.f) return; ["System.AssignedTo", "System.CreatedBy", "System.ChangedBy"].forEach((k) => mnAdd(d.f[k])); (d.comments || []).forEach((c) => mnAdd(c.createdBy)); });
  [...(S.items || []), ...(S.team || [])].forEach((i) => { if (i.assignedId) mnAdd({ id: i.assignedId, displayName: i.assignedName, uniqueName: i.assignedEmail }); });
  if (S.demo) people().forEach((p, n) => mnAdd({ id: "demo-" + n, displayName: p.name, uniqueName: p.email }));
}
/** Ask DevOps for people matching what was typed (organisation directory). */
async function mnSearch(q) {
  q = String(q || "").trim(); if (q.length < 2 || S.demo || MENTION.searched[lc(q)]) return;
  MENTION.searched[lc(q)] = true;
  try {
    const r = await fetch(`https://vssps.dev.azure.com/${encodeURIComponent(S.org)}/_apis/identities?searchFilter=General&filterValue=${encodeURIComponent(q)}&queryMembership=None&api-version=7.1`,
      { headers: { Authorization: "Basic " + btoa(":" + S.pat), Accept: "application/json" } });
    if (!r.ok) return;
    const j = await r.json(); (j.value || []).filter((x) => x.isActive !== false).slice(0, 20).forEach(mnAdd);
  } catch (e) { /* the list from loaded items still works */ }
}
function mnMatches(q) {
  const s = lc(q).trim(); if (!s) return [];
  return [...MENTION.dir.values()].filter((p) => lc(p.name).split(/\s+/).some((w) => w.startsWith(s)) || lc(p.name).startsWith(s) || (p.email && p.email.startsWith(s)))
    .sort((a, b) => a.name.localeCompare(b.name)).slice(0, 7);
}
const mnBox = () => document.getElementById("mnList");
function mnClose() { const b = mnBox(); if (b) b.remove(); MENTION.list = []; const t = $("dc"); if (t) t.setAttribute("aria-expanded", "false"); }
function mnShow(ta) {
  const pre = ta.value.slice(0, ta.selectionStart), m = /(^|\s)@([^\s@]{1,40})$/.exec(pre);
  if (!m) return mnClose();
  MENTION.q = m[2]; mnCollect();
  MENTION.list = mnMatches(m[2]); MENTION.idx = 0;
  if (!MENTION.searched[lc(m[2])]) mnSearch(m[2]).then(() => { if (MENTION.q === m[2] && document.activeElement === ta) { MENTION.list = mnMatches(m[2]); mnPaint(ta); } });
  mnPaint(ta);
}
function mnPaint(ta) {
  let b = mnBox();
  if (!MENTION.list.length) { if (b) b.innerHTML = `<div class="mnempty">No one called “${esc(MENTION.q)}” found yet…</div>`; else return; return; }
  if (!b) { b = document.createElement("div"); b.id = "mnList"; b.className = "mnlist"; b.setAttribute("role", "listbox"); b.setAttribute("aria-label", "People to tag"); ta.closest("label").after(b); }
  ta.setAttribute("aria-expanded", "true"); ta.setAttribute("aria-controls", "mnList");
  b.innerHTML = MENTION.list.map((p, i) => `<button type="button" role="option" class="mnopt" aria-selected="${i === MENTION.idx}" data-mn="${esc(p.id)}"><b>${esc(p.name)}</b>${p.email ? `<span class="muted"> ${esc(p.email)}</span>` : ""}</button>`).join("");
}
function mnPick(ta, p) {
  const pos = ta.selectionStart, pre = ta.value.slice(0, pos).replace(/@([^\s@]{1,40})$/, "@" + p.name + " ");
  ta.value = pre + ta.value.slice(pos); ta.setSelectionRange(pre.length, pre.length);
  W.f.dc = ta.value; W.f.dcMentions = { ...(W.f.dcMentions || {}), [p.name]: p };
  mnClose(); ta.focus(); mnHint();
}
function mnHint() {
  const h = document.getElementById("mnHint"); if (!h) return;
  const tagged = Object.keys(W.f.dcMentions || {}).filter((n) => String(W.f.dc || "").includes("@" + n));
  h.innerHTML = tagged.length ? `Will tag in DevOps: <b>${tagged.map(esc).join(", ")}</b>` : "Type @ and a name to tag someone. They get a DevOps notification.";
}
document.addEventListener("input", (e) => { if (e.target.id === "dc") { mnShow(e.target); mnHint(); } });
document.addEventListener("keydown", (e) => {
  if (e.target.id !== "dc" || !MENTION.list.length || !mnBox()) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); MENTION.idx = (MENTION.idx + (e.key === "ArrowDown" ? 1 : MENTION.list.length - 1)) % MENTION.list.length; mnPaint(e.target); }
  else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); mnPick(e.target, MENTION.list[MENTION.idx]); }
  else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); mnClose(); }
}, true);
document.addEventListener("mousedown", (e) => { const o = e.target.closest("[data-mn]"); if (!o) return; e.preventDefault(); const p = MENTION.dir.get(o.dataset.mn); if (p && $("dc")) mnPick($("dc"), p); });
document.addEventListener("click", (e) => { if (!e.target.closest("#mnList") && e.target.id !== "dc") mnClose(); });

/**
 * Turn the typed comment into DevOps HTML with real mentions.
 * Picked names are tagged; any other @word is looked up and tagged if exactly one person matches.
 * Returns { html, tagged:[names], unknown:[words] }.
 */
async function mnBuild(text, picked = {}) {
  mnCollect();
  const map = { ...picked };
  const words = [...new Set((String(text).match(/(^|\s)@([^\s@,.;:!?]{2,40})/g) || []).map((w) => w.trim().slice(1)))]
    .filter((w) => !Object.keys(map).some((n) => n.toLowerCase().startsWith(w.toLowerCase()) && String(text).includes("@" + n)));
  const unknown = [];
  for (const w of words) {
    let hits = mnMatches(w);
    if (hits.length !== 1) { await mnSearch(w); hits = mnMatches(w); }
    const exact = hits.filter((p) => lc(p.name) === lc(w) || lc(p.name).split(/\s+/).includes(lc(w)));
    const one = hits.length === 1 ? hits[0] : exact.length === 1 ? exact[0] : null;
    if (one) map["\u0000" + w] = { ...one, typed: w }; else unknown.push(w);
  }
  let html = esc(text);
  const tagged = [];
  Object.entries(map).sort((a, b) => (b[1].typed || b[0]).length - (a[1].typed || a[0]).length).forEach(([k, p]) => {
    const shown = p.typed || k, needle = "@" + esc(shown);
    if (!html.includes(needle)) return;
    html = html.split(needle).join(`<a href="#" data-vss-mention="version:2.0,${esc(p.id)}">@${esc(p.name)}</a>`);
    tagged.push(p.name);
  });
  return { html: `<div>${html.replace(/\r?\n/g, "<br>")}</div>`, tagged: [...new Set(tagged)], unknown };
}

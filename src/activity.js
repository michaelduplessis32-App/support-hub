/* =====================================================================
   AHT Support Hub – how long each person is active on the Hub.
   Only time is recorded, never what was done: a minute counts when the Hub is the visible tab and the
   person clicked, typed or scrolled in the last 5 minutes. Each computer keeps its own totals and saves
   them to the shared data repository (/activity/<email>.json, one entry per computer, kept 120 days).
   The administrator sees everyone's totals under Team › Performance.
   ===================================================================== */
const ACT = { lastInput: Date.now(), dirty: 0, savedAt: 0, saving: false, files: {}, loadedAt: 0, loading: false, period: "week" };
const ACT_IDLE = 5 * 60000;
const actDev = () => { let d = store.get("sh.actDev", ""); if (!d) { d = Math.random().toString(36).slice(2, 10); store.set("sh.actDev", d); } return d; };
const actDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const actHM = (d = new Date()) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const actPath = (email) => `/activity/${lc(email).replace(/[^a-z0-9@._-]/g, "_")}.json`;
const actLocal = () => store.get("sh.actDays", {});

["mousemove", "mousedown", "keydown", "scroll", "touchstart", "wheel"].forEach((ev) => document.addEventListener(ev, () => { ACT.lastInput = Date.now(); }, { passive: true, capture: true }));
/** One tick a minute: count it if the person is here. */
function actTick(now = Date.now()) {
  if (S.demo || !S.me || !S.me.email || document.visibilityState !== "visible" || now - ACT.lastInput > ACT_IDLE) return false;
  const days = actLocal(), k = actDay(new Date(now)), d = days[k] || { min: 0, first: actHM(new Date(now)), last: "" };
  d.min += 1; d.last = actHM(new Date(now)); days[k] = d;
  const keep = actDay(new Date(now - 120 * 864e5));
  Object.keys(days).forEach((x) => { if (x < keep) delete days[x]; });
  store.set("sh.actDays", days); ACT.dirty++;
  if (ACT.dirty >= 15 || now - ACT.savedAt > 20 * 60000) actSave();
  return true;
}
/** Save this computer's totals to the shared repository (merged with the person's other computers). */
async function actSave() {
  if (ACT.saving || S.demo || !HUB.dataSrc || !S.me || !S.me.email || !ACT.dirty) return;
  ACT.saving = true;
  try {
    const path = actPath(S.me.email);
    let f = null; try { f = await readRepoJson(HUB.dataSrc, path); } catch (e) { f = null; }
    const out = { owner: { email: lc(S.me.email), name: S.me.name || "" }, updatedAt: new Date().toISOString(), devices: { ...((f && f.devices) || {}) } };
    out.devices[actDev()] = { days: actLocal(), at: out.updatedAt };
    await writeRepoJson(HUB.dataSrc, path, out, `AHT Support Hub: time active (${S.me.name || S.me.email})`, !!f);
    ACT.dirty = 0; ACT.savedAt = Date.now();
  } catch (e) { /* try again at the next save */ } finally { ACT.saving = false; }
}
setInterval(() => actTick(), 60000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && ACT.dirty) actSave(); });

/* ---------- the administrator's view ---------- */
/** Add up a person's computers: {date: {min, first, last}} */
function actMerge(file) {
  const out = {};
  Object.values((file && file.devices) || {}).forEach((dv) => Object.entries(dv.days || {}).forEach(([k, d]) => {
    const o = out[k] || { min: 0, first: "", last: "" };
    o.min += Number(d.min) || 0;
    if (d.first && (!o.first || d.first < o.first)) o.first = d.first;
    if (d.last && d.last > o.last) o.last = d.last;
    out[k] = o;
  }));
  return out;
}
/** Totals for a person: today, this week (Mon–today), last 30 days, average per active day, last seen, 14 days. */
function actSummary(days, now = new Date()) {
  const today = actDay(now), mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const wk = actDay(mon), d30 = actDay(new Date(now.getTime() - 29 * 864e5));
  const keys = Object.keys(days).sort();
  const sum = (from) => keys.filter((k) => k >= from && k <= today).reduce((a, k) => a + days[k].min, 0);
  const act30 = keys.filter((k) => k >= d30 && k <= today && days[k].min > 0);
  const last = [...keys].reverse().find((k) => days[k].min > 0);
  const spark = Array.from({ length: 14 }, (_, i) => { const k = actDay(new Date(now.getTime() - (13 - i) * 864e5)); return { k, min: days[k] ? days[k].min : 0 }; });
  return { today: days[today] ? days[today].min : 0, todayFirst: days[today] ? days[today].first : "", week: sum(wk), month: sum(d30), days30: act30.length,
    avg: act30.length ? Math.round(act30.reduce((a, k) => a + days[k].min, 0) / act30.length) : 0, last: last ? `${last}${days[last].last ? " " + days[last].last : ""}` : "", spark };
}
const actFmt = (m) => (!m ? "–" : m < 60 ? `${m}min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`);
async function actLoadAll(force) {
  if (ACT.loading || (!force && Date.now() - ACT.loadedAt < 5 * 60000)) return;
  ACT.loading = true;
  try {
    const ps = people().filter((p) => p.email);
    if (S.demo) ps.forEach((p, i) => { ACT.files[lc(p.email)] = demoActivity(i); });
    else if (HUB.dataSrc) await Promise.all(ps.map(async (p) => { try { ACT.files[lc(p.email)] = await readRepoJson(HUB.dataSrc, actPath(p.email)); } catch (e) { ACT.files[lc(p.email)] = { err: e.message }; } }));
    // this computer's own minutes count straight away, even before they're saved
    if (S.me && S.me.email && !S.demo) { const f = ACT.files[lc(S.me.email)] || { devices: {} }; f.devices = { ...(f.devices || {}), [actDev()]: { days: actLocal() } }; ACT.files[lc(S.me.email)] = f; }
    ACT.loadedAt = Date.now();
  } finally { ACT.loading = false; }
  renderActivity();
}
function demoActivity(i) {
  const days = {}, now = new Date();
  for (let n = 0; n < 40; n++) {
    const d = new Date(now.getTime() - n * 864e5); if (d.getDay() === 0 || d.getDay() === 6) continue;
    if ((n + i) % 9 === 4) continue;                                         // a day off now and then
    const min = n === 0 ? 40 + ((i * 37) % 150) : 120 + ((n * 53 + i * 71) % 300);
    days[actDay(d)] = { min, first: `0${7 + (i % 2)}:${String((i * 13) % 60).padStart(2, "0")}`, last: n === 0 ? actHM(new Date(now.getTime() - i * 23 * 60000)) : `1${5 + (n % 3)}:${String((n * 7) % 60).padStart(2, "0")}` };
  }
  return { devices: { demo: { days } } };
}
function renderActivity() {
  const host = $("vPerf"); if (!host || !isAdmin()) return;
  let box = $("actPanel");
  if (!box) { host.insertAdjacentHTML("beforeend", '<section class="panel" id="actPanel"></section>'); box = $("actPanel"); }
  if (!ACT.loadedAt) { box.innerHTML = '<h2>Time on the Support Hub</h2><div class="muted">Loading…</div>'; actLoadAll(); return; }
  const rows = people().filter((p) => p.email).map((p) => { const f = ACT.files[lc(p.email)]; return { p, f, s: actSummary(actMerge(f)) }; })
    .sort((a, b) => b.s[ACT.period === "today" ? "today" : ACT.period === "week" ? "week" : "month"] - a.s[ACT.period === "today" ? "today" : ACT.period === "week" ? "week" : "month"] || String(a.p.name).localeCompare(b.p.name));
  const max = Math.max(60, ...rows.flatMap((r) => r.s.spark.map((x) => x.min)));
  const bar = (x) => `<span class="actbar ${x.min ? "" : "zero"}" style="height:${Math.max(2, Math.round((x.min / max) * 26))}px" title="${esc(dfmt(x.k))}: ${esc(actFmt(x.min))}"></span>`;
  const lastTxt = (s) => { if (!s.last) return "Never"; const [d, t] = s.last.split(" "); return d === actDay() ? `Today ${t || ""}` : `${dfmt(d)}${t ? " " + t : ""}`; };
  box.innerHTML = `<h2>Time on the Support Hub</h2>
    <div class="help">How long each person had the Hub open and was using it: a minute counts when the Hub is the window they're looking at and they clicked, typed or scrolled in the last 5 minutes. Only the time is recorded, not what they did.</div>
    <div class="seg" role="group" aria-label="Sort by" style="margin:6px 0 10px">${[["today", "Today"], ["week", "This week"], ["month", "Last 30 days"]].map(([k, l]) => `<button type="button" data-act-p="${k}" aria-pressed="${ACT.period === k}">${l}</button>`).join("")}</div>
    <div class="tablebox"><table class="acttable"><thead><tr><th>Person</th><th>Today</th><th>This week</th><th>Last 30 days</th><th>Average a day</th><th>Last active</th><th>Last 14 days</th></tr></thead><tbody>
    ${rows.map(({ p, f, s }) => `<tr><td><b>${esc(p.name || p.email)}</b><span class="muted" style="display:block;font-size:12px">${p.role === "admin" ? "Administrator" : "User"}${p.active === false ? " · inactive" : ""}</span></td>
      <td>${actFmt(s.today)}${s.todayFirst ? `<span class="muted" style="display:block;font-size:12px">from ${esc(s.todayFirst)}</span>` : ""}</td><td>${actFmt(s.week)}</td><td>${actFmt(s.month)}<span class="muted" style="display:block;font-size:12px">${s.days30} day${s.days30 === 1 ? "" : "s"}</span></td><td>${actFmt(s.avg)}</td>
      <td>${f && f.err ? `<span class="muted">Couldn't read</span>` : esc(lastTxt(s))}</td><td><span class="actspark" aria-label="Minutes a day, last 14 days">${s.spark.map(bar).join("")}</span></td></tr>`).join("")}
    </tbody></table></div>
    ${!S.demo && !HUB.dataSrc ? '<div class="help">Times are only shared once the Hub\'s shared data repository is set up (the same one the schedules use).</div>' : ""}
    <div class="wrow"><button type="button" class="btn2 small" data-act-refresh>Refresh</button><span class="muted" style="font-size:12.5px">Each computer saves its time about every 15 minutes, so the latest minutes can take a while to show.</span></div>`;
}
$("vPerf").addEventListener("click", (e) => {
  const p = e.target.closest("[data-act-p]"); if (p) { ACT.period = p.dataset.actP; renderActivity(); return; }
  if (e.target.closest("[data-act-refresh]")) { ACT.loadedAt = 0; renderActivity(); actLoadAll(true); }
});

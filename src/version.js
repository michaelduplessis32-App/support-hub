/* =====================================================================
   AHT Support Hub – build number (bottom left), what changed, and a notice when a newer build is live.
   The number comes from CHANGELOG.md (build.py puts it in the page). Every change gets the next number.
   ===================================================================== */
const BUILD = window.HUB_BUILD || { n: 0, at: "", recent: [] };
/* build times are South African time (SAST, UTC+2) */
const buildWhen = (at) => { const d = new Date(String(at).replace(" ", "T") + ":00+02:00"); return isNaN(d) ? at : d.toLocaleDateString("en-ZA", { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" }) + " SAST"; };
function renderBuild() {
  const b = $("buildBtn"); if (!b) return;
  b.textContent = `Build ${BUILD.n}${BUILD.at ? " · " + buildWhen(BUILD.at) : ""}`;
  b.title = "What changed in this build";
}
function showBuilds() {
  let dlg = $("buildDlg");
  if (!dlg) { document.body.insertAdjacentHTML("beforeend", '<dialog id="buildDlg" class="builddlg" aria-labelledby="buildDlgH"></dialog>'); dlg = $("buildDlg"); dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-build-close]")) dlg.close(); }); }
  dlg.innerHTML = `<div class="builddlgin"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><h2 id="buildDlgH" style="margin:0">What's new</h2><button class="btn2 small" type="button" data-build-close>Close</button></div>
    <p class="muted" style="margin:4px 0 12px">You're on <b>build ${BUILD.n}</b>. Every change to the Hub gets the next number.</p>
    ${(BUILD.recent || []).map((b) => `<section class="buildentry ${b.n === BUILD.n ? "cur" : ""}"><h3>Build ${b.n} <span class="muted" style="font-weight:400;font-size:13px">· ${esc(buildWhen(b.at))}${b.n === BUILD.n ? " · this one" : ""}</span></h3><ul>${b.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>`).join("")}
  </div>`;
  if (dlg.showModal) dlg.showModal(); else dlg.open = true;
}
/** Is a newer build live? Reads the build number from the published page (never from the browser's cache). */
async function checkNewBuild() {
  try {
    const url = location.href.split("#")[0].split("?")[0] + "?build=" + Date.now();
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok || !r.text) return null;
    const m = /<meta name="hub-build" content="(\d+)"/.exec(await r.text());
    const n = m ? Number(m[1]) : 0;
    if (n > BUILD.n) { const b = $("buildNew"); if (b) { b.hidden = false; b.textContent = `Build ${n} is ready · Reload`; } }
    return n;
  } catch (e) { return null; }
}
(function () {
  renderBuild();
  const last = Number(store.get("sh.lastBuild", 0));
  if (last && BUILD.n > last) {
    const notes = (BUILD.recent || []).filter((b) => b.n > last).flatMap((b) => b.notes);
    setTimeout(() => banner("info", `The Hub is updated to <b>build ${BUILD.n}</b>${notes.length ? `: ${esc(notes[0])}${notes.length > 1 ? ` and ${notes.length - 1} more change${notes.length > 2 ? "s" : ""}` : ""}` : ""}. <button type="button" class="linkbtn" data-build-show style="color:var(--accent);font-weight:600">What's new</button>`), 1500);
  }
  if (BUILD.n) store.set("sh.lastBuild", BUILD.n);
  if (!/jsdom/i.test(navigator.userAgent || "") && /^https?:$/.test(location.protocol)) {
    setInterval(checkNewBuild, 5 * 60000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkNewBuild(); });
  }
})();
document.addEventListener("click", (e) => {
  if (e.target.closest("#buildBtn, [data-build-show]")) { showBuilds(); return; }
  if (e.target.closest("#buildNew")) location.reload();
});

/* =====================================================================
   AHT Support Hub – administrator password for Not assigned, Team, CRM Cases, Automation and Settings.
   Everyone sees every section in the menu; these five are locked until the password is typed in. Unlocking also
   shows the administrator parts of My day (Show My day for, Not assigned yet). It stays unlocked in this browser
   until it's closed or after 15 minutes without using the Hub, or until "Lock".
   Only a scrambled check value of the password is kept (PBKDF2-SHA256), never the password itself.
   This is a lock against accidents and curiosity: the Hub is a web page, so someone with the know-how could get past it.
   What people can see and change in DevOps and NetSuite is still decided by their own token and login.
   ===================================================================== */
const LOCKED_GROUPS = new Set(["unas", "team", "cases", "auto", "admin"]);
const LOCK_IDLE = 15 * 60000;
const LOCK_DEFAULT = { salt: "pBqg4odBuc3f2XUmkj4uSw==", hash: "Tr0NyXAV5OT8dEI3FhWFUdjRFhq9SJAFlf6DmqpxIFg=", iter: 210000 };                                   // the first password, until it's changed in Settings
const LOCK = { tries: 0, waitUntil: 0, next: null, clickAt: 0 };
["pointerdown", "mousedown", "keydown", "click"].forEach((ev) => document.addEventListener(ev, () => { LOCK.clickAt = Date.now(); }, { capture: true }));
const lockAsked = () => Date.now() - LOCK.clickAt < 2000;                  // the person chose the section (not the Hub reopening on it)
const lockCheck = () => (HUB.cfg && HUB.cfg.lock && HUB.cfg.lock.hash ? HUB.cfg.lock : LOCK_DEFAULT);
const isLockedGroup = (g) => LOCKED_GROUPS.has(g);
function isUnlocked() {
  if (S.demo) return store.get("sh.demoAs", "admin") !== "staff";
  try { const u = JSON.parse(sessionStorage.getItem("sh.unlock") || "null"); return !!(u && u.until > Date.now() && u.check === lockCheck().hash.slice(0, 12)); } catch (e) { return false; }
}
function lockTouch() { if (!S.demo && isUnlocked()) sessionStorage.setItem("sh.unlock", JSON.stringify({ until: Date.now() + LOCK_IDLE, check: lockCheck().hash.slice(0, 12) })); }
["mousedown", "keydown", "scroll", "touchstart"].forEach((ev) => document.addEventListener(ev, () => { if (!S.demo && isUnlocked()) lockTouch(); }, { passive: true, capture: true }));
const b64ToBytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
async function lockHash(pw, saltB64, iter) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: b64ToBytes(saltB64), iterations: iter }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
async function lockVerify(pw) { const c = lockCheck(); return (await lockHash(pw, c.salt, c.iter)) === c.hash; }
/** After the role or lock changes: the role follows the lock. */
function lockApply() {
  if (HUB.role !== null && HUB.role !== undefined) HUB.role = isUnlocked() ? "admin" : "staff";
  document.querySelectorAll("#sideNav .navbtn").forEach((b) => {
    const locked = isLockedGroup(b.dataset.group) && !isUnlocked();
    let i = b.querySelector(".navlock");
    if (locked && !i) b.insertAdjacentHTML("beforeend", '<span class="navlock" aria-label="locked" title="Locked: needs the administrator password">🔒</span>');
    if (!locked && i) i.remove();
  });
  const lb = $("lockBtn"); if (lb) { lb.hidden = !isUnlocked(); }
}
function lockAsk(next) {
  LOCK.next = next;
  let d = $("lockDlg");
  if (!d) {
    document.body.insertAdjacentHTML("beforeend", `<dialog id="lockDlg" class="lockdlg" aria-labelledby="lockH"><form method="dialog" class="dlg" style="gap:12px">
      <h1 id="lockH" style="margin:0">🔒 Administrator password</h1>
      <div class="help" id="lockWhat" style="margin:0"></div>
      <label class="field">Password<input class="inp" type="password" id="lockPw" autocomplete="current-password"></label>
      <div id="lockMsg" class="banner err" hidden></div>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn2" type="button" id="lockCancel">Cancel</button><button class="btn" type="submit" id="lockGo">Unlock</button></div>
    </form></dialog>`);
    d = $("lockDlg");
    $("lockCancel").addEventListener("click", () => d.close());
    d.querySelector("form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = $("lockMsg"), pw = $("lockPw").value;
      if (Date.now() < LOCK.waitUntil) { msg.hidden = false; msg.textContent = `Too many wrong tries. Wait ${Math.ceil((LOCK.waitUntil - Date.now()) / 1000)} seconds.`; return; }
      $("lockGo").disabled = true;
      let good = false; try { good = await lockVerify(pw); } catch (x) { good = false; }
      $("lockGo").disabled = false;
      if (!good) {
        LOCK.tries++; if (LOCK.tries >= 5) { LOCK.waitUntil = Date.now() + 30000; LOCK.tries = 0; }
        msg.hidden = false; msg.textContent = "That password isn't right."; $("lockPw").select(); return;
      }
      LOCK.tries = 0; $("lockPw").value = ""; msg.hidden = true;
      sessionStorage.setItem("sh.unlock", JSON.stringify({ until: Date.now() + LOCK_IDLE, check: lockCheck().hash.slice(0, 12) }));
      if (S.demo) store.set("sh.demoAs", "admin");
      if (typeof hubLog === "function") hubLog("lock", `Administrator sections unlocked by ${(S.me && (S.me.name || S.me.email)) || "someone"}`);
      d.close(); HUB.role = "admin"; lockApply(); applyRole();
      const to = LOCK.next; LOCK.next = null; show(to || S.view); render();
    });
  }
  $("lockWhat").textContent = `${GROUP_TITLE[VIEW_GROUP[next]] || "This section"} is for the administrator. It stays unlocked in this browser until you close it, click Lock, or leave the Hub unused for 15 minutes.`;
  $("lockMsg").hidden = true; $("lockPw").value = "";
  if (d.showModal) d.showModal(); else d.open = true;
  setTimeout(() => $("lockPw").focus(), 30);
}
function lockNow() {
  sessionStorage.removeItem("sh.unlock");
  if (S.demo) store.set("sh.demoAs", "staff");
  if (HUB.role) HUB.role = "staff";
  lockApply(); applyRole();
  if (isLockedGroup(VIEW_GROUP[S.view])) show("day"); else render();
}
setInterval(() => { if (!S.demo && HUB.role === "admin" && !isUnlocked()) lockNow(); }, 30000);    // locked again after 15 idle minutes
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#lockBtn")) lockNow(); });

/* ---------- Settings: change the password ---------- */
function lockPanel() {
  return `<section class="panel" id="lockPanel"><h2>Administrator password</h2>
    <div class="help">Locks Not assigned, Team, CRM Cases, Automation and Settings for everyone until it's typed in. ${HUB.cfg && HUB.cfg.lock && HUB.cfg.lock.hash ? `Last changed ${HUB.cfg.lock.at ? esc(dfmt(HUB.cfg.lock.at)) : ""}${HUB.cfg.lock.by ? " by " + esc(HUB.cfg.lock.by) : ""}.` : "It's still the first password."} Use at least 10 characters that you don't use anywhere else; a long phrase works well.</div>
    <div style="display:flex;flex-wrap:wrap;gap:10px 12px;align-items:flex-end">
      <label class="field" style="flex:1 1 220px">New password<input class="inp small" type="password" id="lockNew1" autocomplete="new-password"></label>
      <label class="field" style="flex:1 1 220px">Type it again<input class="inp small" type="password" id="lockNew2" autocomplete="new-password"></label>
      <button class="btn" type="button" id="lockChange">Change the password</button>
    </div>
    ${HUB.mode === "shared" || HUB.mode === "cached" ? "" : '<div class="help">Shared settings aren\'t set up, so a new password only applies on this computer. Everyone else keeps the first password.</div>'}
  </section>`;
}
document.addEventListener("click", async (e) => {
  if (!(e.target.closest && e.target.closest("#lockChange"))) return;
  const a = $("lockNew1").value, b = $("lockNew2").value;
  if (a.length < 10) { banner("err", "Use at least 10 characters."); return; }
  if (a !== b) { banner("err", "The two passwords aren't the same."); return; }
  if (!isUnlocked()) { banner("err", "Unlock first."); return; }
  const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))), iter = 210000;
  const lock = { salt, iter, hash: await lockHash(a, salt, iter), at: new Date().toISOString(), by: (S.me && (S.me.name || S.me.email)) || "" };
  try {
    await saveCfg({ ...HUB.cfg, lock }, "administrator password changed");
    sessionStorage.setItem("sh.unlock", JSON.stringify({ until: Date.now() + LOCK_IDLE, check: lock.hash.slice(0, 12) }));
    $("lockNew1").value = ""; $("lockNew2").value = "";
    banner("info", "The administrator password is changed. Everyone uses the new one from their next refresh.");
    if (typeof renderAccess === "function") renderAccess();
  } catch (x) { banner("err", esc(x.message)); }
});

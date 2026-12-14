/* =====================================================================
   Speed: one redraw works each thing out once.
   A redraw of My day, Not assigned, Assign cases, Staff performance or Away today asks for the same facts many times
   (each case's details, everyone's work, the assignment plan). Inside one redraw they can't change, so the first answer
   is kept until that redraw is done; the next redraw starts fresh. Nothing is kept between redraws.
   ===================================================================== */
const RC = { depth: 0, m: null };
function rcKeep(key, fn) {
  if (!RC.m) return fn();
  if (RC.m.has(key)) return RC.m.get(key);
  const v = fn(); RC.m.set(key, v); return v;
}
function rcRender(fn) {
  return function () {
    if (RC.depth++ === 0) RC.m = new Map();
    try { return fn.apply(this, arguments); } finally { if (--RC.depth === 0) RC.m = null; }
  };
}
(() => {
  // the redraws: everything they work out is kept for the rest of that redraw
  ["autoTick", "openWork", "wRender", "render", "renderDay", "renderUnas", "renderAssign", "renderAssignMain", "renderDperf", "renderAway", "renderDayLanes", "renderTeam", "unasCount"].forEach((n) => {
    try { const f = window[n] || eval(n); if (typeof f === "function") eval(`${n} = rcRender(f)`); } catch (e) { /* not in this build */ }
  });
  // the facts
  const keep = (n, keyOf) => { try { const f = eval(n); if (typeof f !== "function") return; eval(`${n} = function () { const k = keyOf.apply(null, arguments); return k === null ? f.apply(this, arguments) : rcKeep("${n}:" + k, () => f.apply(this, arguments)); }`); } catch (e) { /* not in this build */ } };
  keep("caseInfo", (k) => String(k));
  keep("unassignedCases", () => "");
  keep("assignCtx", (s) => (s && s.override ? "o" : "n"));
  keep("assignPlan", (s) => (s && s.override ? "o" : "n"));
  keep("workRowsOf", (p) => (p && p.email ? lc(p.email) : null));
  keep("awayPlan", () => "");
  keep("dayTeamQueue", () => "");
  keep("devopsAll", () => "");
  // a DevOps item by number: one index per redraw (instead of a search through every item for each lookup)
  { const f = doById; doById = function (id) { if (!RC.m) return f(id); const ix = rcKeep("doIndex", () => new Map(devopsAll().map((i) => [i.id, i]))); return ix.get(Number(id)) || null; }; }
})();

/* =====================================================================
   AHT Support Hub – fields that work like an email "To" box:
   type, then Enter, comma, semicolon or Tab adds it; Backspace on an empty box removes the last one; ✕ removes any.
   kind "person": each entry is a person from People & access (type a name or an email); "ranked" numbers them, ◀ moves one up.
   chipField(key, values, opts) returns the HTML; opts.onChange(newValues) is called on every change.
   ===================================================================== */
const CHIP = {};
const chipNorm = (v) => String(v || "").replace(/\s+/g, " ").trim().slice(0, 120);
function chipPeople() { return people().filter((p) => p.email && p.active !== false); }
function chipLabel(o, v) {
  if (o.kind !== "person") return v;
  const p = people().find((x) => lc(x.email) === lc(v)); return p ? p.name || p.email : v;
}
function chipField(key, values, opts = {}) {
  CHIP[key] = { opts, values: [...(values || [])] };
  const vals = CHIP[key].values, listId = "chl-" + key.replace(/[^a-z0-9_-]/gi, "_");
  const sugg = opts.kind === "person" ? chipPeople().filter((p) => !vals.some((v) => lc(v) === lc(p.email))).map((p) => `<option value="${esc(p.name || p.email)}">${esc(p.email)}</option>`)
    : (opts.list || []).filter((x) => !vals.some((v) => lc(v) === lc(x))).slice(0, 400).map((x) => `<option value="${esc(x)}">`);
  return `<div class="wordbox chipbox${opts.wide ? " wide" : ""}" data-chipbox="${esc(key)}" role="group" aria-label="${esc(opts.label || "Values")}">
    ${vals.map((v, i) => `<span class="wordchip${opts.kind === "person" ? " person" : ""}">${opts.ranked ? `<b class="chiprank">${i + 1}.</b> ` : ""}${esc(chipLabel(opts, v))}${opts.ranked && i ? `<button type="button" data-chip-up="${esc(key)}|${i}" aria-label="Move ${esc(chipLabel(opts, v))} up" title="Move up">◀</button>` : ""}<button type="button" data-chip-rm="${esc(key)}|${i}" aria-label="Remove ${esc(chipLabel(opts, v))}">✕</button></span>`).join("")}
    <input class="wordin" data-chip-in="${esc(key)}" ${sugg.length ? `list="${listId}"` : ""} placeholder="${esc(vals.length ? opts.more || "Add another…" : opts.placeholder || "Type and press Enter")}" aria-label="${esc(opts.label || "Add")}">
    ${sugg.length ? `<datalist id="${listId}">${sugg.join("")}</datalist>` : ""}</div>`;
}
function chipSet(key, vals, focus = true) {
  const c = CHIP[key]; if (!c) return;
  c.values = vals;
  if (c.opts.onChange) c.opts.onChange(vals.slice());
  const box = document.querySelector(`[data-chipbox="${CSS && CSS.escape ? CSS.escape(key) : key}"]`);
  if (box) { box.outerHTML = chipField(key, vals, c.opts); if (focus) { const i = document.querySelector(`[data-chip-in="${CSS && CSS.escape ? CSS.escape(key) : key}"]`); if (i) i.focus(); } }
}
/** Add what was typed; a person is found by name or email. Returns false when it isn't valid (the box says why). */
function chipAdd(key, text, inp) {
  const c = CHIP[key]; if (!c) return true;
  const parts = String(text || "").split(/[,;\n]/).map(chipNorm).filter(Boolean); if (!parts.length) return true;
  const next = c.values.slice();
  for (const raw of parts) {
    let v = raw;
    if (c.opts.kind === "person") {
      const p = chipPeople().find((x) => lc(x.email) === lc(raw) || lc(x.name) === lc(raw)) || chipPeople().filter((x) => lc(x.name).includes(lc(raw)))[0];
      if (!p) { if (inp) { inp.setCustomValidity(`"${raw}" isn't on People & access.`); inp.reportValidity(); setTimeout(() => inp.setCustomValidity(""), 2500); } return false; }
      v = lc(p.email);
    } else if (c.opts.validate) { const err = c.opts.validate(raw); if (err) { if (inp) { inp.setCustomValidity(err); inp.reportValidity(); setTimeout(() => inp.setCustomValidity(""), 2500); } return false; } }
    if (!next.some((x) => lc(x) === lc(v))) next.push(v);
  }
  chipSet(key, next);
  return true;
}
document.addEventListener("keydown", (e) => {
  const inp = e.target.closest && e.target.closest("[data-chip-in]"); if (!inp) return;
  const key = inp.dataset.chipIn;
  if ((e.key === "Enter" || e.key === "," || e.key === ";" || (e.key === "Tab" && inp.value.trim())) && inp.value.trim()) { e.preventDefault(); if (chipAdd(key, inp.value, inp)) inp.value = ""; return; }
  if (e.key === "Enter") { e.preventDefault(); return; }
  if (e.key === "Backspace" && !inp.value && CHIP[key] && CHIP[key].values.length) { e.preventDefault(); chipSet(key, CHIP[key].values.slice(0, -1)); }
});
document.addEventListener("paste", (e) => {
  const inp = e.target.closest && e.target.closest("[data-chip-in]"); if (!inp) return;
  const t = (e.clipboardData || window.clipboardData).getData("text");
  if (/[,;\n]/.test(t)) { e.preventDefault(); chipAdd(inp.dataset.chipIn, inp.value + t, inp); }
});
document.addEventListener("change", (e) => {                     // picked from the suggestions
  const inp = e.target.closest && e.target.closest("[data-chip-in]"); if (!inp || !inp.value.trim()) return;
  const c = CHIP[inp.dataset.chipIn]; if (!c || c.opts.kind !== "person") return;
  if (chipPeople().some((p) => lc(p.name) === lc(inp.value.trim()) || lc(p.email) === lc(inp.value.trim()))) { const v = inp.value; inp.value = ""; chipAdd(inp.dataset.chipIn, v, inp); }
});
document.addEventListener("focusout", (e) => {
  const inp = e.target.closest && e.target.closest("[data-chip-in]"); if (!inp || !inp.value.trim()) return;
  const key = inp.dataset.chipIn, v = inp.value;
  setTimeout(() => { const still = document.querySelector(`[data-chip-in="${CSS && CSS.escape ? CSS.escape(key) : key}"]`); if (still && still.value === v && CHIP[key]) { const c = CHIP[key]; if (c.opts.kind !== "person" || chipPeople().some((p) => lc(p.name) === lc(v.trim()) || lc(p.email) === lc(v.trim()))) { still.value = ""; chipAdd(key, v, null); } } }, 0);
});
document.addEventListener("click", (e) => {
  const rm = e.target.closest && e.target.closest("[data-chip-rm]");
  if (rm) { const [key, i] = [rm.dataset.chipRm.slice(0, rm.dataset.chipRm.lastIndexOf("|")), Number(rm.dataset.chipRm.split("|").pop())]; const c = CHIP[key]; if (c) chipSet(key, c.values.filter((_v, k) => k !== i)); return; }
  const up = e.target.closest && e.target.closest("[data-chip-up]");
  if (up) { const [key, i] = [up.dataset.chipUp.slice(0, up.dataset.chipUp.lastIndexOf("|")), Number(up.dataset.chipUp.split("|").pop())]; const c = CHIP[key]; if (c && i > 0) { const v = c.values.slice(); [v[i - 1], v[i]] = [v[i], v[i - 1]]; chipSet(key, v, false); } return; }
  const box = e.target.closest && e.target.closest("[data-chipbox]");
  if (box && !e.target.closest("button")) { const i = box.querySelector("[data-chip-in]"); if (i) i.focus(); }
});

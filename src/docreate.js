/* =====================================================================
   AHT Support Hub – create a DevOps Support request from a CRM case.
   Reads the work item type's fields from DevOps (which are required, their allowed values and the
   description template), fills in what the case already tells us, and drafts the subject and description.
   ===================================================================== */
const DOC = { fields: {}, types: {} };
const DOC_SKIP = new Set(["System.Title", "System.Description", "System.State", "System.Reason", "System.WorkItemType", "System.TeamProject", "System.Id", "System.Rev", "System.CreatedBy", "System.CreatedDate", "System.ChangedBy", "System.ChangedDate", "System.AuthorizedAs", "System.AuthorizedDate", "System.RevisedDate", "System.Watermark", "System.NodeName", "System.BoardColumn", "System.BoardColumnDone", "System.BoardLane", "System.History", "System.Tags", "System.CommentCount", "System.AreaId", "System.IterationId", "System.TeamProject", "System.ExternalLinkCount", "System.HyperLinkCount", "System.AttachedFileCount", "System.RelatedLinkCount", "System.RemoteLinkCount", "System.PersonId", "System.Parent", "Microsoft.VSTS.TCM.ReproSteps"]);
const isSupportType = (t) => /support\s*-?\s*req/i.test(t || "");

/** The type's fields: [{ref, name, required, allowed[], def, type}] */
async function docFields(project, type) {
  const key = project + "|" + type;
  if (DOC.fields[key]) return DOC.fields[key];
  if (S.demo) return (DOC.fields[key] = demoDocFields(type));
  const [tf, all] = await Promise.all([
    ado(`${encodeURIComponent(project)}/_apis/wit/workitemtypes/${encodeURIComponent(type)}/fields?$expand=all&api-version=${API}`).catch(() => ({ value: [] })),
    DOC.types[project] || (DOC.types[project] = ado(`${encodeURIComponent(project)}/_apis/wit/fields?api-version=${API}`).catch(() => ({ value: [] }))),
  ]);
  const kind = {}; ((all && all.value) || []).forEach((f) => { kind[f.referenceName] = { type: f.type, identity: !!f.isIdentity, readOnly: !!f.readOnly }; });
  return (DOC.fields[key] = ((tf && tf.value) || []).map((f) => ({ ref: f.referenceName, name: f.name, required: !!f.alwaysRequired, allowed: (f.allowedValues || []).map(String), def: f.defaultValue === null || f.defaultValue === undefined ? "" : String(f.defaultValue), help: f.helpText || "",
    type: (kind[f.referenceName] || {}).type || (f.referenceName === "System.Description" ? "html" : "string"), identity: (kind[f.referenceName] || {}).identity || /AssignedTo$/.test(f.referenceName), readOnly: (kind[f.referenceName] || {}).readOnly })));
}

/* ---------- what the case tells us ---------- */
const docStripRe = (s) => String(s || "").replace(/^\s*((re|fw|fwd|aw)\s*:\s*)+/gi, "").replace(/\[?\s*case\s*(#|no\.?|nr\.?|number)?\s*\d{3,}\s*\]?\s*[:\-–]?\s*/gi, "").replace(/\s+/g, " ").trim();
function docClean(body) {
  const lines = String(body || "").replace(/\r/g, "").split("\n");
  const out = [];
  for (const l of lines) {
    if (/^\s*(kind\s+)?regards|^\s*thank(s| you)\s*[,.!]?\s*$|^\s*-{2,}\s*$|^\s*(sent from|from:|on .* wrote:)/i.test(l)) break;
    if (/^\s*(hi|hello|dear|good\s*(day|morning|afternoon))\b[^.]{0,40}[,!]?\s*$/i.test(l)) continue;
    out.push(l.trimEnd());
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function docFacts() {
  const ci = wCase() || {}, n = (W.ns && W.ns.case) || {};
  const msgs = ((W.ns && W.ns.messages) || []).slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  const ins = msgs.filter((m) => m.incoming || (m.incoming === null && m.authorEmail && !wInternal(m.authorEmail)));
  const first = ins[0], last = ins[ins.length - 1];
  return { caseNr: ci.key || n.number || "", client: n.companyText || ci.client || "", code: n.practice || n.companyCode || "", contact: n.contactText || "", email: n.contactEmail || n.email || "", phone: n.phone || "",
    product: ci.product || "", category: n.category || ci.category || "", subcategory: n.subcategory || "", priority: n.priorityText || ci.priority || "", title: docStripRe(n.title || ci.subject || ""),
    first, last: last && last !== first ? last : null, files: msgs.flatMap((m) => (m.attachments || []).map((a) => a.name)), url: typeof caseUrl === "function" && wCase() ? caseUrl(wCase()) : "" };
}
/** A short subject that says what's wrong: the case title, or the first sentence of the client's email. */
function docTitle(F) {
  let issue = F.title;
  if (!issue || issue.length < 8 || /^(support|query|help|request|issue|problem|urgent|question)s?$/i.test(issue)) {
    const b = docClean(F.first && F.first.body);
    issue = (b.split(/(?<=[.!?])\s|\n/).find((s) => s.trim().length > 10) || issue || "Support request").trim();
  }
  issue = issue.replace(/[.\s]+$/, "");
  const short = String(F.client || "").replace(/\s*\((pty|pvt)\)\s*(ltd)?\.?|\s+(pty|ltd|inc|cc)\.?$/gi, "").trim();
  const t = short && !lc(issue).includes(lc(short)) ? `${short}: ${issue}` : issue;
  return t.length > 120 ? t.slice(0, 117).replace(/\s+\S*$/, "") + "…" : t;
}
/** A value for a DevOps field from the case, by the field's name (only one of its allowed values, if it has a list). */
function docAuto(f, F) {
  const n = lc(f.name + " " + f.ref);
  const crm = crmFieldList();
  let v = "";
  if (crm.includes(f.ref) || /case\s*(nr|no|num|#|id)|crm/.test(n)) v = F.caseNr;
  else if (/practice/.test(n)) v = F.code;
  else if (/sub\s*-?\s*categ/.test(n)) v = F.subcategory;
  else if (/categ/.test(n)) v = F.category;
  else if (/contact.*mail|e-?mail/.test(n)) v = F.email;
  else if (/phone|tel(ephone)?\b|cell|mobile/.test(n)) v = F.phone;
  else if (/contact|reported\s*by|requester|caller/.test(n)) v = F.contact;
  else if (/client|customer|company|account\s*name/.test(n)) v = F.client;
  else if (/product|module|application/.test(n)) v = F.product;
  else if (/priority/.test(n)) v = /high|urgent|critical/i.test(F.priority) ? "1" : /low/i.test(F.priority) ? "3" : F.priority ? "2" : "";
  else if (/severity/.test(n)) v = /critical|urgent/i.test(F.priority) ? "1" : /high/i.test(F.priority) ? "2" : /low/i.test(F.priority) ? "4" : F.priority ? "3" : "";
  if (!v) return "";
  if (f.allowed.length) {
    const lv = lc(v);
    return f.allowed.find((a) => lc(a) === lv) || f.allowed.find((a) => lc(a).startsWith(lv + " ") || lc(a).startsWith(lv + "-") || lc(a).startsWith(lv + " -")) || f.allowed.find((a) => lv.length > 2 && (lc(a).includes(lv) || lv.includes(lc(a)))) || "";
  }
  return String(v);
}
const docIssue = (F) => docClean(F.first && F.first.body).slice(0, 1500) || "[What the client reported]";
/** Our own layout, written for a developer who has never seen the case. */
function docHubDraft(F) {
  const L = [
    `Client: ${F.client || "[client]"}${F.code ? ` (${F.code})` : ""}`,
    `CRM case: ${F.caseNr}${F.url ? ` – ${F.url}` : ""}`,
    `Contact: ${[F.contact, F.email, F.phone].filter(Boolean).join(" · ") || "[name, email, phone]"}`,
    F.product ? `Product: ${F.product}` : "",
    F.category ? `Category: ${F.category}${F.subcategory ? ` / ${F.subcategory}` : ""}` : "",
    F.priority ? `Priority on the case: ${F.priority}` : "",
    "",
    "Issue reported:",
    docIssue(F),
    ...(F.last ? ["", `Latest from the client (${dfmt(F.last.date)}):`, docClean(F.last.body).slice(0, 800)] : []),
    "",
    "Steps to reproduce:",
    "1. ",
    "",
    "Expected result:",
    "",
    "Actual result:",
    "",
    "Impact on the client:",
    /month[- ]?end|payroll run|deadline|urgent|asap|today|tomorrow/i.test(`${F.first ? F.first.body : ""} ${F.last ? F.last.body : ""}`) ? "The client has a deadline (see the emails above)." : "[Who is affected and how badly]",
    "",
    "What support has already checked:",
    "",
    ...(F.files.length ? ["", "Client's attachments (on the CRM case):", ...[...new Set(F.files)].map((x) => "- " + x)] : []),
  ];
  return L.filter((x, i, a) => x !== "" || (a[i - 1] !== "" && i > 0)).join("\n").trim();
}
/** DevOps's own description template, with the labels we can answer filled in. */
function docTemplateDraft(tpl, F) {
  const text = aiPlain(String(tpl).replace(/<\/(div|li|h\d|tr)>/gi, "$&\n").replace(/<li[^>]*>/gi, "- "));
  if (!text.trim()) return "";
  let usedIssue = false;
  const lines = text.split("\n").map((l) => {
    const m = /^(\s*[^:\n]{2,60}?):\s*(.*)$/.exec(l);
    if (!m || m[2].trim() && !/^\[.*\]$|^_+$|^-+$|^\.{3,}$/.test(m[2].trim())) return l;
    const lab = lc(m[1]);
    const v = /descr|issue|problem|detail|summary|query|request/.test(lab) ? (usedIssue = true, "\n" + docIssue(F))
      : docAuto({ name: m[1], ref: "", allowed: [] }, F) || (/case/.test(lab) ? F.caseNr : "");
    return v ? `${m[1]}:${v.startsWith("\n") ? v : " " + v}` : l;
  });
  let out = lines.join("\n");
  if (!usedIssue) out += `\n\nIssue reported:\n${docIssue(F)}`;
  if (!new RegExp(`\\b${F.caseNr}\\b`).test(out) && F.caseNr) out = `CRM case: ${F.caseNr}\n` + out;
  return out.trim();
}
/** Plain text → simple DevOps HTML (labels in bold). */
const docHtml = (t) => "<div>" + String(t || "").split("\n").map((l) => { const m = /^([^:\n<>]{2,50}):(\s.*|)$/.exec(l); return m && !/^https?$/i.test(m[1]) ? `<b>${esc(m[1])}:</b>${esc(m[2])}` : esc(l); }).join("<br>") + "</div>";

/* ---------- the form ---------- */
function wCreateForm() {
  const ci = wCase();
  const projects = [...new Set(devopsAll().map((i) => i.project).filter(Boolean))].sort();
  const proj = wf("cProj", (HUB.cfg && HUB.cfg.supportProject && projects.includes(HUB.cfg.supportProject) ? HUB.cfg.supportProject : projects[0]) || "");
  if (!W.f.cTypes || W.f.cTypesFor !== proj) { W.f.cTypesFor = proj; W.f.cTypes = null; if (proj) doTypes(proj).then((t) => { W.f.cTypes = t; if (!W.f.cType || !t.includes(W.f.cType)) W.f.cType = t.find(isSupportType) || t[0]; wRender(); }); }
  const types = W.f.cTypes || [];
  const type = wf("cType", types.find(isSupportType) || types[0] || "");
  const key = proj + "|" + type;
  if (proj && type && !DOC.fields[key] && W.f.cFieldsFor !== key) { W.f.cFieldsFor = key; docFields(proj, type).then(() => wRender()).catch(() => wRender()); }
  const fields = DOC.fields[key];
  const F = docFacts();
  const descF = fields && fields.find((f) => f.ref === "System.Description");
  const tpl = descF && descF.def ? descF.def : "";
  const layout = wf("cLayout", tpl ? "template" : "hub");
  if (W.f.cDesc === undefined || W.f.cDescFor !== key + layout) { if (!W.f.cDescEdited) { W.f.cDesc = layout === "template" && tpl ? docTemplateDraft(tpl, F) : docHubDraft(F); W.f.cDescFor = key + layout; } }
  if (W.f.cTitle === undefined) W.f.cTitle = docTitle(F);
  const show = (fields || []).filter((f) => !DOC_SKIP.has(f.ref) && !f.readOnly && (f.required || docAuto(f, F) || /Priority$|Severity$|AssignedTo$/.test(f.ref) || crmFieldList().includes(f.ref)));
  const people = (typeof wDoPeople === "function" ? wDoPeople() : []);
  const fieldHtml = (f) => {
    const k = "cf:" + f.ref, auto = docAuto(f, F), v = wf(k, auto || f.def || (f.ref === "System.AreaPath" || f.ref === "System.IterationPath" ? proj : ""));
    const from = auto && String(v) === String(auto) ? '<span class="dofrom">From the case</span>' : "";
    const label = `<span class="dolab">${esc(f.name)}${f.required ? ' <span class="req" aria-label="required">*</span>' : ""} ${from}</span>`;
    const t = f.allowed.length ? `<select class="inp small" data-wf="${esc(k)}" ${f.required ? "required" : ""}><option value="">Choose…</option>${f.allowed.map((a) => `<option ${String(v) === a ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>`
      : f.type === "html" || f.type === "plainText" ? `<textarea class="inp small" rows="3" data-wf="${esc(k)}" style="font-family:inherit">${esc(aiPlain(v))}</textarea>`
      : `<input class="inp small" data-wf="${esc(k)}" value="${esc(v)}" ${f.type === "integer" || f.type === "double" ? 'type="number"' : f.type === "dateTime" ? 'type="date"' : ""} ${f.identity ? 'list="docPeople" placeholder="Name or email"' : ""}>`;
    return `<label class="field" title="${esc(f.help)}">${label}${t}</label>`;
  };
  const missing = docMissing(fields || [], show, F, proj);
  return `<div class="wform"><h4>New DevOps ${esc(type || "item")}</h4>
    <div class="help" style="margin-top:0">Filled in from case ${esc(ci ? ci.key : "")}. Check it, change anything you like, and create it. It's linked to the case straight away.</div>
    <datalist id="docPeople">${people.map((p) => `<option value="${esc(p.email || p.name)}">${esc(p.name)}</option>`).join("")}</datalist>
    <div class="wrow" style="flex-wrap:wrap">
      <label class="field" style="flex:1 1 180px">Project<select class="inp small" data-wf="cProj">${projects.map((p) => `<option ${p === proj ? "selected" : ""}>${esc(p)}</option>`).join("") || "<option value=\"\">No projects found</option>"}</select></label>
      <label class="field" style="flex:1 1 180px">Type<select class="inp small" data-wf="cType">${(types.length ? types : [type || "Loading…"]).map((t) => `<option ${type === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
    </div>
    ${type && !isSupportType(type) && types.some(isSupportType) ? `<div class="help">Support cases are normally logged as a <b>${esc(types.find(isSupportType))}</b>.</div>` : ""}
    <label class="field"><span class="dolab">Subject <span class="req" aria-label="required">*</span><span class="muted" style="font-weight:400;font-size:12.5px"> · in short, what the client reported</span></span><input class="inp" data-wf="cTitle" value="${esc(wf("cTitle"))}" maxlength="250"></label>
    ${!fields ? '<div class="muted">Reading the fields DevOps needs…</div>' : show.length ? `<div class="pgrid">${show.map(fieldHtml).join("")}</div>` : ""}
    <div class="wrow" style="flex-wrap:wrap;align-items:flex-end">
      <span class="dolab" style="flex:1 1 auto;font-weight:600">Description <span class="muted" style="font-weight:400;font-size:12.5px">· a draft to help you; change anything</span></span>
      ${tpl ? `<label class="field" style="flex:0 1 230px;margin:0">Layout<select class="inp small" data-wf="cLayout"><option value="template" ${layout === "template" ? "selected" : ""}>DevOps template, filled in</option><option value="hub" ${layout === "hub" ? "selected" : ""}>Support Hub layout</option></select></label>` : ""}
      ${typeof aiCfg === "function" && (aiCfg().on || S.demo) ? `<button type="button" class="chip" data-doc-ai ${AI.busy ? "disabled" : ""}>${AI.busy === "doc" ? "Working…" : "Improve with AI"}</button>` : ""}
      <button type="button" class="linkbtn" data-doc-redraft style="color:var(--accent);font-size:12.5px">Start the draft again</button>
    </div>
    <textarea class="inp" data-wf="cDesc" rows="14" style="font-family:inherit" aria-label="Description">${esc(wf("cDesc"))}</textarea>
    ${missing.length ? `<div class="help" style="color:var(--amber, #a15c00)">Still to fill in: ${missing.map(esc).join(", ")}.</div>` : ""}
    <div class="wrow"><button class="btn" type="button" data-w="doCreate" ${wBusy("create") || !proj || !type ? "disabled" : ""}>${wBusy("create") ? "Creating…" : `Create the ${esc(type || "item")} and link it`}</button><button class="btn2" type="button" data-w="createCancel">Cancel</button></div>
    ${wMsg("create")}
  </div>`;
}
function docMissing(fields, show, F, proj) {
  const miss = [];
  if (!String(wf("cTitle", "")).trim()) miss.push("Subject");
  show.filter((f) => f.required).forEach((f) => { const v = wf("cf:" + f.ref, docAuto(f, F) || f.def || (f.ref === "System.AreaPath" || f.ref === "System.IterationPath" ? proj : "")); if (!String(v).trim()) miss.push(f.name); });
  return miss;
}
/** The JSON-patch for the new item. */
function docOps(proj, type) {
  const fields = DOC.fields[proj + "|" + type] || [], F = docFacts();
  const show = fields.filter((f) => !DOC_SKIP.has(f.ref) && !f.readOnly && (f.required || docAuto(f, F) || /Priority$|Severity$|AssignedTo$/.test(f.ref) || crmFieldList().includes(f.ref)));
  const desc = wf("cDesc", "");
  const hasDesc = !fields.length || fields.some((f) => f.ref === "System.Description");
  const hasRepro = fields.some((f) => f.ref === "Microsoft.VSTS.TCM.ReproSteps");
  const ops = [{ op: "add", path: "/fields/System.Title", value: String(wf("cTitle", "")).trim() }];
  if (hasDesc) ops.push({ op: "add", path: "/fields/System.Description", value: docHtml(desc) });
  if (hasRepro && !hasDesc) ops.push({ op: "add", path: "/fields/Microsoft.VSTS.TCM.ReproSteps", value: docHtml(desc) });
  const done = new Set(["System.Title", "System.Description"]);
  show.forEach((f) => {
    const v = wf("cf:" + f.ref, docAuto(f, F) || f.def || (f.ref === "System.AreaPath" || f.ref === "System.IterationPath" ? proj : ""));
    if (String(v).trim() === "") return;
    done.add(f.ref);
    ops.push({ op: "add", path: "/fields/" + f.ref, value: f.type === "integer" ? Number(v) : f.type === "double" ? Number(v) : f.type === "html" ? docHtml(v) : String(v).trim() });
  });
  const field = crmFieldList().find((f) => !fields.length || fields.some((x) => x.ref === f));   // the case number field this type has
  if (field && !done.has(field) && F.caseNr && !crmFieldList().some((f) => done.has(f))) ops.push({ op: "add", path: "/fields/" + field, value: String(F.caseNr) });
  ops.push({ op: "add", path: "/fields/System.Tags", value: "Support Hub" });
  if (F.url) ops.push({ op: "add", path: "/relations/-", value: { rel: "Hyperlink", url: F.url, attributes: { comment: `CRM case ${F.caseNr}` } } });
  return { ops, missing: docMissing(fields, show, F, proj) };
}
async function doCreateItem(project, type) {
  const { ops, missing } = docOps(project, type);
  if (missing.length) throw new Error(`Fill in ${missing.join(", ")} first.`);
  if (S.demo) {
    const id = 2300 + Math.floor(Math.random() * 600), g = (r) => (ops.find((o) => o.path === "/fields/" + r) || {}).value;
    DEMO_W.do[id] = { id, project, url: "", f: { [DOF.title]: g("System.Title"), [DOF.type]: type, [DOF.state]: "New", [DOF.priority]: Number(g("Microsoft.VSTS.Common.Priority")) || 2, [DOF.desc]: g("System.Description"), [DOF.created]: new Date().toISOString() }, comments: [], attachments: [], states: demoStates(), iter: null, ops };
    return { id };
  }
  return ado(`${encodeURIComponent(project)}/_apis/wit/workitems/$${encodeURIComponent(type)}?api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/json-patch+json" }, body: JSON.stringify(ops) });
}
function demoDocFields(type) {
  const base = [{ ref: "System.Title", name: "Title", required: true, allowed: [], def: "", type: "string" }, { ref: "System.AreaPath", name: "Area Path", required: false, allowed: [], def: "", type: "treePath" }, { ref: "System.AssignedTo", name: "Assigned To", required: false, allowed: [], def: "", type: "string", identity: true }];
  if (!isSupportType(type)) return base.concat([{ ref: "System.Description", name: "Description", required: false, allowed: [], def: "", type: "html" }, { ref: "Microsoft.VSTS.Common.Priority", name: "Priority", required: false, allowed: ["1", "2", "3", "4"], def: "2", type: "integer" }, { ref: "Custom.CaseNumber", name: "Case Number", required: false, allowed: [], def: "", type: "string" }]);
  return base.concat([
    { ref: "System.Description", name: "Description", required: false, allowed: [], type: "html", def: "<div><b>Client:</b> </div><div><b>Case Number:</b> </div><div><b>Contact person:</b> </div><div><b>Problem description:</b> </div><div><b>Steps to reproduce:</b> </div><div><b>Expected result:</b> </div>" },
    { ref: "Microsoft.VSTS.Common.Priority", name: "Priority", required: true, allowed: ["1", "2", "3", "4"], def: "2", type: "integer" },
    { ref: "Custom.CaseNumber", name: "Case Number", required: true, allowed: [], def: "", type: "string" },
    { ref: "Custom.ClientName", name: "Client Name", required: true, allowed: [], def: "", type: "string" },
    { ref: "Custom.Product", name: "Product", required: true, allowed: ["Payroll", "Finance Cloud", "Procure", "HR"], def: "", type: "string" },
    { ref: "Custom.Severity", name: "Severity", required: true, allowed: ["1 - Critical", "2 - High", "3 - Medium", "4 - Low"], def: "3 - Medium", type: "string" },
    { ref: "Custom.Environment", name: "Environment", required: true, allowed: ["Production", "Test"], def: "", type: "string" },
  ]);
}
$("work").addEventListener("click", (e) => {
  if (e.target.closest("[data-doc-redraft]")) { delete W.f.cDesc; delete W.f.cDescEdited; delete W.f.cDescFor; delete W.f.cTitle; wRender(); return; }
  if (e.target.closest("[data-doc-ai]")) {
    return aiRun("doc", async () => {
      const t = await aiAsk("Improve this DevOps support request written by a support consultant for the developers. Return the SUBJECT on the first line as 'SUBJECT: ' followed by at most 12 words that say what is wrong (no greeting, no case number), then a line '---', then the description. Keep the same headings and every fact, client name, case number and contact detail; remove greetings, signatures and email noise; keep [placeholders] for anything unknown; do not invent facts. Plain text only.",
        `${aiCaseContext()}\n\nTHE DRAFT:\nSUBJECT: ${wf("cTitle", "")}\n---\n${wf("cDesc", "")}`, { maxTokens: 1200 });
      const m = /^\s*SUBJECT:\s*(.+)\n-{3,}\n([\s\S]+)$/i.exec(t);
      if (m) { W.f.cTitle = m[1].trim().slice(0, 250); W.f.cDesc = m[2].trim(); } else W.f.cDesc = t;
      W.f.cDescEdited = "1";
    });
  }
});
document.addEventListener("input", (e) => { const el = e.target.closest && e.target.closest('#work [data-wf="cDesc"]'); if (el) W.f.cDescEdited = "1"; });
document.addEventListener("change", (e) => { const el = e.target.closest && e.target.closest('#work [data-wf="cType"], #work [data-wf="cLayout"]'); if (el) setTimeout(() => wRender(), 0); });

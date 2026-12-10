/* =====================================================================
   AHT Support Hub – create a DevOps Support request from a CRM case.
   Reads the work item type's fields from DevOps (which are required, their allowed values and the
   description template), fills in what the case already tells us, and drafts the subject and description.
   ===================================================================== */
const DOC = { fields: {}, types: {} };
const DOC_SKIP = new Set(["System.Title", "System.AreaPath", "System.Description", "System.State", "System.Reason", "System.WorkItemType", "System.TeamProject", "System.Id", "System.Rev", "System.CreatedBy", "System.CreatedDate", "System.ChangedBy", "System.ChangedDate", "System.AuthorizedAs", "System.AuthorizedDate", "System.RevisedDate", "System.Watermark", "System.NodeName", "System.BoardColumn", "System.BoardColumnDone", "System.BoardLane", "System.History", "System.Tags", "System.CommentCount", "System.AreaId", "System.IterationId", "System.TeamProject", "System.ExternalLinkCount", "System.HyperLinkCount", "System.AttachedFileCount", "System.RelatedLinkCount", "System.RemoteLinkCount", "System.PersonId", "System.Parent", "Microsoft.VSTS.TCM.ReproSteps"]);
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

/* The groups on the type's DevOps form whose fields the Hub shows (Information, Client Information, Tariff Information, Conversion Information). */
const DOC_GROUPS = /^(information|client\s*information|tariff\s*information|conversion\s*information)$/i;
DOC.layout = DOC.layout || {};
/** [{label, fields:[ref]}] from the form layout of this type, or null when DevOps doesn't say (then: required and filled-in fields). */
async function docLayout(project, type) {
  const key = project + "|" + type;
  if (DOC.layout[key] !== undefined) return DOC.layout[key];
  if (S.demo) return (DOC.layout[key] = demoDocLayout(type));
  try {
    const props = await ado(`_apis/projects/${encodeURIComponent(project)}/properties?api-version=7.1-preview.1`);
    const pid = ((props.value || []).find((x) => x.name === "System.ProcessTemplateType") || {}).value;
    if (!pid) return (DOC.layout[key] = null);
    const wits = await ado(`_apis/work/processes/${encodeURIComponent(pid)}/workitemtypes?api-version=7.1`);
    const wit = (wits.value || []).find((x) => lc(x.name) === lc(type));
    if (!wit) return (DOC.layout[key] = null);
    const lay = await ado(`_apis/work/processes/${encodeURIComponent(pid)}/workItemTypes/${encodeURIComponent(wit.referenceName)}/layout?api-version=7.1`);
    const groups = [];
    (lay.pages || []).forEach((pg) => (pg.sections || []).forEach((sec) => (sec.groups || []).forEach((g) => {
      if (!DOC_GROUPS.test(String(g.label || "").trim()) || g.visible === false) return;
      const refs = (g.controls || []).filter((c) => c.visible !== false && !c.isContribution && c.id && /\./.test(c.id)).map((c) => c.id);
      const have = groups.find((x) => lc(x.label) === lc(g.label));
      if (have) refs.forEach((r) => { if (!have.fields.includes(r)) have.fields.push(r); }); else groups.push({ label: String(g.label).trim(), fields: refs });
    })));
    const order = ["information", "client information", "tariff information", "conversion information"];
    groups.sort((a, b) => order.indexOf(lc(a.label).replace(/\s+/g, " ")) - order.indexOf(lc(b.label).replace(/\s+/g, " ")));
    return (DOC.layout[key] = groups.length ? groups : null);
  } catch (e) { return (DOC.layout[key] = null); }
}
function demoDocLayout(type) {
  if (!isSupportType(type)) return null;
  return [
    { label: "Information", fields: ["Microsoft.VSTS.Common.Priority", "Custom.Severity", "Custom.Environment", "Custom.Product", "Custom.CaseNumber", "System.AssignedTo"] },
    { label: "Client Information", fields: ["Custom.ClientName", "Custom.ClientCode", "Custom.PracticeNumber", "Custom.ClientDisciplineType", "Custom.ContactPerson", "Custom.ContactEmail", "Custom.ContactNumber"] },
    { label: "Tariff Information", fields: ["Custom.TariffCode", "Custom.TariffYear", "Custom.MedicalAid"] },
    { label: "Conversion Information", fields: ["Custom.ConversionRequired", "Custom.PreviousSystem", "Custom.ConversionDate"] },
  ];
}
/** The tags already used in the project, for the Tags dropdown. */
async function docTags(project) {
  DOC.tags = DOC.tags || {};
  if (DOC.tags[project]) return DOC.tags[project];
  if (S.demo) return (DOC.tags[project] = ["Support Hub", "Client Request", "Month-end", "Payroll", "Urgent", "Data Fix", "Tariffs", "Conversion"]);
  try { const r = await ado(`${encodeURIComponent(project)}/_apis/wit/tags?api-version=7.1-preview.1`); return (DOC.tags[project] = (r.value || []).map((t) => t.name).filter(Boolean).sort((a, b) => a.localeCompare(b))); }
  catch (e) { return (DOC.tags[project] = []); }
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
  return { caseNr: ci.key || n.number || "", client: n.companyText || ci.client || "", code: n.practice || n.companyCode || "", practice: n.practice || "", custCode: n.companyCode || "", contact: n.contactText || "", email: n.contactEmail || n.email || "", phone: n.phone || "", created: n.created || ci.created || "",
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
  const t = issue;                                                      // the client's name is not put in the subject
  return t.length > 120 ? t.slice(0, 117).replace(/\s+\S*$/, "") + "…" : t;
}
/** A value for a DevOps field from the case, by the field's name (only one of its allowed values, if it has a list). */
function docAuto(f, F) {
  const n = lc(f.name + " " + f.ref);
  if (docKeepEmpty(f)) return "";
  const crm = crmFieldList();
  let v = "";
  if (crm.includes(f.ref) || /case\s*(nr|no|num|#|id)|crm/.test(n)) v = F.caseNr;
  else if (/practice/.test(n)) v = F.practice;                            // the customer's AHT PRACTICE NO (Classification)
  else if (/(client|customer|account)\s*(code|nr|no|num|number|id)\b|clientcode|customercode|accountnumber/.test(n)) v = F.custCode || F.code;
  else if (/(reported|logged|case)\s*(date|on)|date\s*(reported|logged)/.test(n)) v = F.created ? String(F.created).slice(0, 10) : "";
  else if (/sub\s*-?\s*categ/.test(n)) v = F.subcategory;
  else if (/categ/.test(n)) v = F.category;
  else if (/contact.*mail|e-?mail/.test(n)) v = F.email;
  else if (/phone|tel(ephone)?\b|cell|mobile|contact\s*(number|nr|no)\b|contactnumber/.test(n)) v = F.phone;
  else if (/contact|reported\s*by|requester|caller/.test(n)) v = F.contact;
  else if (/client|customer|company|account\s*name/.test(n)) v = F.client;
  else if (/product|module|application/.test(n)) v = F.product;
  else if (/priority/.test(n)) v = "3";                                   // new support requests start at priority 3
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
  const aht = projects.find((x) => lc(x) === lc(DOC_AREA.split("\\")[0]));
  const proj = wf("cProj", (HUB.cfg && HUB.cfg.supportProject && projects.includes(HUB.cfg.supportProject) ? HUB.cfg.supportProject : aht || projects[0]) || "");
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
  const lay = fields ? DOC.layout[key] : undefined;
  if (proj && type && fields && lay === undefined && W.f.cLayoutFor !== key) { W.f.cLayoutFor = key; docLayout(proj, type).then(() => wRender()); }
  const groups = docGroups(fields || [], lay, F);
  const show = groups.flatMap((g) => g.fields);
  if (proj && !DOC.tags?.[proj] && W.f.cTagsFor !== proj) { W.f.cTagsFor = proj; docTags(proj).then(() => wRender()); }
  if (!W.f.cTagList) W.f.cTagList = [];
  const people = (typeof wDoPeople === "function" ? wDoPeople() : []);
  const fieldHtml = (f) => {
    const k = "cf:" + f.ref, auto = docAuto(f, F), v = wf(k, docDefault(f, F, proj));
    const from = auto && String(v) === String(auto) ? '<span class="dofrom">From the case</span>' : "";
    const label = `<span class="dolab">${esc(f.name)}${f.required ? ' <span class="req" aria-label="required">*</span>' : ""} ${from}</span>`;
    const t = f.type === "boolean" && !f.allowed.length ? `<select class="inp small" data-wf="${esc(k)}"><option value="">Choose…</option>${["Yes", "No"].map((a) => `<option value="${a === "Yes" ? "true" : "false"}" ${String(v) === (a === "Yes" ? "true" : "false") ? "selected" : ""}>${a}</option>`).join("")}</select>`
      : f.allowed.length ? `<select class="inp small" data-wf="${esc(k)}" ${f.required ? "required" : ""}><option value="">Choose…</option>${f.allowed.map((a) => `<option ${String(v) === a ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>`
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
    ${!fields || lay === undefined ? '<div class="muted">Reading the fields from the DevOps form…</div>' : groups.map((g) => `<fieldset class="dogroup"><legend>${esc(g.label)}</legend><div class="pgrid">${g.fields.map(fieldHtml).join("")}</div></fieldset>`).join("")}
    <label class="field"><span class="dolab">Area</span><input class="inp small" data-wf="cf:System.AreaPath" value="${esc(wf("cf:System.AreaPath", docArea(proj)))}" aria-label="Area path"></label>
    <div class="field"><span>Tags</span><div class="tagrow">${W.f.cTagList.map((t, i) => `<span class="chip">${esc(t)} <button type="button" class="linkbtn" data-tag-rm="${i}" aria-label="Remove tag ${esc(t)}">✕</button></span>`).join("")}
      <select class="inp small" data-tag-pick aria-label="Add a tag from the list"><option value="">+ Add a tag…</option>${((DOC.tags && DOC.tags[proj]) || []).filter((t) => !W.f.cTagList.some((x) => lc(x) === lc(t))).map((t) => `<option>${esc(t)}</option>`).join("")}</select>
      <input class="inp small" data-tag-type placeholder="Or type a new tag and press Enter" style="max-width:240px" autocomplete="off"></div></div>
    <div class="wrow" style="flex-wrap:wrap;align-items:flex-end">
      <span class="dolab" style="flex:1 1 auto;font-weight:600">Description <span class="muted" style="font-weight:400;font-size:12.5px">· a draft to help you; change anything</span></span>
      ${tpl ? `<label class="field" style="flex:0 1 230px;margin:0">Layout<select class="inp small" data-wf="cLayout"><option value="template" ${layout === "template" ? "selected" : ""}>DevOps template, filled in</option><option value="hub" ${layout === "hub" ? "selected" : ""}>Support Hub layout</option></select></label>` : ""}
      ${typeof aiCfg === "function" && (aiCfg().on || S.demo) ? `<button type="button" class="chip" data-doc-ai ${AI.busy ? "disabled" : ""}>${AI.busy === "doc" ? "Working…" : "Improve with AI"}</button>` : ""}
      <button type="button" class="linkbtn" data-doc-redraft style="color:var(--accent);font-size:12.5px">Start the draft again</button>
    </div>
    <textarea class="inp" data-wf="cDesc" rows="14" style="font-family:inherit" aria-label="Description">${esc(wf("cDesc"))}</textarea>
    ${typeof picRow === "function" ? picRow("cDesc", "Add a screenshot") : ""}${typeof casePicsRow === "function" ? casePicsRow("cDesc") : ""}
    ${missing.length ? `<div class="help" style="color:var(--amber, #a15c00)">Still to fill in: ${missing.map(esc).join(", ")}.</div>` : ""}
    <div class="wrow"><button class="btn" type="button" data-w="doCreate" ${wBusy("create") || !proj || !type ? "disabled" : ""}>${wBusy("create") ? "Creating…" : `Create the ${esc(type || "item")} and link it`}</button><button class="btn2" type="button" data-w="createCancel">Cancel</button></div>
    ${wMsg("create")}
  </div>`;
}
/** What a field starts with: from the case, else DevOps's default (priority always starts at 3). */
const DOC_AREA = "Altron HealthTech\\Support";
/** New items go to the area Altron HealthTech\Support (when the project is Altron HealthTech; otherwise the project's own Support area). */
const docArea = (proj) => (lc(proj) === lc(DOC_AREA.split("\\")[0]) ? DOC_AREA : proj ? proj + "\\Support" : DOC_AREA);
const docKeepEmpty = (f) => /discipline/i.test(f.name + " " + f.ref);   // Client Discipline Type starts empty
const docDefault = (f, F, proj) => docKeepEmpty(f) ? "" : f.ref === "System.AreaPath" ? docArea(proj) : docAuto(f, F) || f.def || (f.ref === "System.IterationPath" ? proj : "");
/** Which fields to show, in their DevOps form groups; required fields outside those groups are added under "Also required". */
function docGroups(fields, lay, F) {
  const byRef = new Map(fields.map((f) => [f.ref, f]));
  const ok = (f) => f && !DOC_SKIP.has(f.ref) && !f.readOnly;
  if (lay && lay.length) {
    const groups = lay.map((g) => ({ label: g.label, fields: g.fields.map((r) => byRef.get(r)).filter(ok) })).filter((g) => g.fields.length);
    const shown = new Set(groups.flatMap((g) => g.fields.map((f) => f.ref)));
    const extra = fields.filter((f) => ok(f) && !shown.has(f.ref) && (f.required || (crmFieldList().includes(f.ref) && !groups.some((g) => g.fields.some((x) => crmFieldList().includes(x.ref))))));
    if (extra.length) groups.push({ label: "Also required", fields: extra });
    return groups;
  }
  const show = fields.filter((f) => ok(f) && (f.required || docAuto(f, F) || /Priority$|Severity$|AssignedTo$/.test(f.ref) || crmFieldList().includes(f.ref)));
  return show.length ? [{ label: "Details", fields: show }] : [];
}
function docMissing(fields, show, F, proj) {
  const miss = [];
  if (!String(wf("cTitle", "")).trim()) miss.push("Subject");
  show.filter((f) => f.required).forEach((f) => { const v = wf("cf:" + f.ref, docDefault(f, F, proj)); if (!String(v).trim()) miss.push(f.name); });
  return miss;
}
/** The JSON-patch for the new item. */
function docOps(proj, type) {
  const fields = DOC.fields[proj + "|" + type] || [], F = docFacts();
  const show = docGroups(fields, DOC.layout[proj + "|" + type], F).flatMap((g) => g.fields);
  const desc = wf("cDesc", "");
  const hasDesc = !fields.length || fields.some((f) => f.ref === "System.Description");
  const hasRepro = fields.some((f) => f.ref === "Microsoft.VSTS.TCM.ReproSteps");
  const ops = [{ op: "add", path: "/fields/System.Title", value: String(wf("cTitle", "")).trim() }];
  if (hasDesc) ops.push({ op: "add", path: "/fields/System.Description", value: docHtml(desc) });
  if (hasRepro && !hasDesc) ops.push({ op: "add", path: "/fields/Microsoft.VSTS.TCM.ReproSteps", value: docHtml(desc) });
  const done = new Set(["System.Title", "System.Description"]);
  show.forEach((f) => {
    const v = wf("cf:" + f.ref, docDefault(f, F, proj));
    if (String(v).trim() === "") return;
    done.add(f.ref);
    ops.push({ op: "add", path: "/fields/" + f.ref, value: f.type === "integer" || f.type === "double" ? Number(v) : f.type === "boolean" ? /^(true|yes|1)$/i.test(v) : f.type === "dateTime" ? new Date(String(v).length === 10 ? v + "T08:00:00" : v).toISOString() : f.type === "html" ? docHtml(v) : String(v).trim() });
  });
  if (!done.has("System.AreaPath")) { const a = String(wf("cf:System.AreaPath", docArea(proj))).trim(); if (a) { ops.push({ op: "add", path: "/fields/System.AreaPath", value: a }); done.add("System.AreaPath"); } }
  const field = crmFieldList().find((f) => !fields.length || fields.some((x) => x.ref === f));   // the case number field this type has
  if (field && !done.has(field) && F.caseNr && !crmFieldList().some((f) => done.has(f))) ops.push({ op: "add", path: "/fields/" + field, value: String(F.caseNr) });
  const tags = [...new Set((W.f.cTagList || []).map((t) => String(t).trim()).filter(Boolean))];
  if (tags.length) ops.push({ op: "add", path: "/fields/System.Tags", value: tags.join("; ") });
  if (F.url) ops.push({ op: "add", path: "/relations/-", value: { rel: "Hyperlink", url: F.url, attributes: { comment: `CRM case ${F.caseNr}` } } });
  return { ops, missing: docMissing(fields, show, F, proj) };
}
async function doCreateItem(project, type) {
  const { ops, missing } = docOps(project, type);
  if (missing.length) throw new Error(`Fill in ${missing.join(", ")} first.`);
  // screenshots in the description: upload each to DevOps and put it where «Picture N» is
  const pics = typeof picsSent === "function" ? picsSent("cDesc") : [];
  if (pics.length) {
    const dOp = ops.find((o) => o.path === "/fields/System.Description" || o.path === "/fields/Microsoft.VSTS.TCM.ReproSteps");
    for (const p of pics) {
      let url;
      if (S.demo) url = p.url || "https://dev.azure.com/sample/_apis/wit/attachments/" + encodeURIComponent(p.name);
      else {
        const r = await ado(`${encodeURIComponent(project)}/_apis/wit/attachments?fileName=${encodeURIComponent(p.name)}&api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: p.file });
        url = r.url;
      }
      if (dOp) dOp.value = dOp.value.split(esc(p.marker)).join(`<img src="${esc(url)}" alt="${esc(p.name)}">`);
      ops.push({ op: "add", path: "/relations/-", value: { rel: "AttachedFile", url, attributes: { comment: "Screenshot from the Support Hub" } } });
    }
  }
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
    { ref: "Custom.ClientCode", name: "Client Code", required: false, allowed: [], def: "", type: "string" },
    { ref: "Custom.PracticeNumber", name: "Practice Number", required: false, allowed: [], def: "", type: "string" },
    { ref: "Custom.ClientDisciplineType", name: "Client Discipline Type", required: false, allowed: ["General Practitioner", "Specialist", "Dentist", "Client Services"], def: "General Practitioner", type: "string" },
    { ref: "Custom.ContactPerson", name: "Contact Person", required: false, allowed: [], def: "", type: "string" },
    { ref: "Custom.ContactEmail", name: "Contact Email", required: false, allowed: [], def: "", type: "string" },
    { ref: "Custom.ContactNumber", name: "Contact Number", required: false, allowed: [], def: "", type: "string" },
    { ref: "Custom.TariffCode", name: "Tariff Code", required: false, allowed: [], def: "", type: "string" },
    { ref: "Custom.TariffYear", name: "Tariff Year", required: false, allowed: ["2025", "2026", "2027"], def: "", type: "string" },
    { ref: "Custom.MedicalAid", name: "Medical Aid / Scheme", required: false, allowed: [], def: "", type: "string" },
    { ref: "Custom.ConversionRequired", name: "Conversion Required", required: false, allowed: [], def: "", type: "boolean" },
    { ref: "Custom.PreviousSystem", name: "Previous System", required: false, allowed: [], def: "", type: "string" },
    { ref: "Custom.ConversionDate", name: "Conversion Date", required: false, allowed: [], def: "", type: "dateTime" },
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
const docTagAdd = (t) => { t = String(t || "").replace(/;/g, " ").trim().slice(0, 100); if (!t) return; W.f.cTagList = W.f.cTagList || []; if (!W.f.cTagList.some((x) => lc(x) === lc(t))) W.f.cTagList.push(t); wRender(); const i = document.querySelector("#wBody [data-tag-type]"); if (i) i.focus(); };
document.addEventListener("change", (e) => { const s = e.target.closest && e.target.closest("#wBody [data-tag-pick]"); if (s && s.value) docTagAdd(s.value); });
document.addEventListener("keydown", (e) => { const i = e.target.closest && e.target.closest("#wBody [data-tag-type]"); if (i && (e.key === "Enter" || e.key === ",")) { e.preventDefault(); docTagAdd(i.value); } });
document.addEventListener("focusout", (e) => { const i = e.target.closest && e.target.closest("#wBody [data-tag-type]"); if (i && i.value.trim()) docTagAdd(i.value); });
document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("#wBody [data-tag-rm]"); if (b) { W.f.cTagList.splice(Number(b.dataset.tagRm), 1); wRender(); } });
document.addEventListener("change", (e) => { const el = e.target.closest && e.target.closest('#work [data-wf="cType"], #work [data-wf="cLayout"]'); if (el) setTimeout(() => wRender(), 0); });

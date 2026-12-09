/* =====================================================================
   AHT Support Hub – AI assist for support consultants.
   - The administrator connects one AI service (Claude by Anthropic, Azure OpenAI or OpenAI) under
     Settings › Connections & data. Everyone then gets the AI buttons; nothing is sent until someone clicks.
   - In a case: summary, next step, reply to the client, client update on DevOps progress, a note for the
     developers, a time note, and "improve my text" in the email box. In My day: "Plan my day".
   - Every result is a draft the consultant reads and changes before using it. Nothing is sent by the AI.
   ===================================================================== */
const AI = { busy: "", out: null, err: "", undo: null, dayOut: "", dayBusy: false };
const aiCfg = () => (HUB.cfg && HUB.cfg.ai) || { on: false };
const aiReady = () => S.demo || !!(aiCfg().on && aiCfg().key && (aiCfg().provider !== "azure" || (aiCfg().endpoint && aiCfg().deployment)));
const AI_PROVIDERS = { anthropic: "Claude (Anthropic)", azure: "Azure OpenAI", openai: "OpenAI" };
const AI_DEFAULT_MODEL = { anthropic: "claude-sonnet-5-5", openai: "gpt-4.1-mini", azure: "" };

const AI_RULES = "You help support consultants at AHT, a software support team, who look after clients' NetSuite CRM cases and Azure DevOps work items. " +
  "Write in clear, warm, professional South African English. Keep it short and practical. Never invent facts, dates, fixes or promises that aren't in the information given: " +
  "if something is unknown, leave a [placeholder] in square brackets. Don't mention that you are an AI. Plain text only: no markdown, no asterisks, no headings with #.";

/** One request to the AI service. Returns the text. */
async function aiAsk(task, context, { maxTokens = 700 } = {}) {
  if (S.demo) return aiDemo(task, context);
  const c = aiCfg();
  if (!aiReady()) throw new Error("AI isn't set up yet. The administrator connects it under Settings › Connections & data.");
  const prompt = `${task}\n\n<information>\n${context}\n</information>`;
  let r;
  try {
    if (c.provider === "anthropic") {
      r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST",
        headers: { "content-type": "application/json", "x-api-key": c.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
        body: JSON.stringify({ model: c.model || AI_DEFAULT_MODEL.anthropic, max_tokens: maxTokens, system: AI_RULES, messages: [{ role: "user", content: prompt }] }) });
    } else {
      const url = c.provider === "azure" ? `${String(c.endpoint).replace(/\/+$/, "")}/openai/deployments/${encodeURIComponent(c.deployment)}/chat/completions?api-version=2024-10-21` : "https://api.openai.com/v1/chat/completions";
      const headers = c.provider === "azure" ? { "content-type": "application/json", "api-key": c.key } : { "content-type": "application/json", authorization: "Bearer " + c.key };
      r = await fetch(url, { method: "POST", headers, body: JSON.stringify({ ...(c.provider === "openai" ? { model: c.model || AI_DEFAULT_MODEL.openai } : {}), max_tokens: maxTokens, messages: [{ role: "system", content: AI_RULES }, { role: "user", content: prompt }] }) });
    }
  } catch (e) { throw new Error("Couldn't reach the AI service. Check your internet connection, or ask the administrator to check the AI settings."); }
  let j = null; try { j = await r.json(); } catch (e) { j = null; }
  if (!r.ok) {
    const m = (j && (j.error && (j.error.message || j.error))) || r.statusText;
    throw new Error(r.status === 401 || r.status === 403 ? "The AI service didn't accept the key. Ask the administrator to check it under Settings › Connections & data." : r.status === 429 ? "The AI service is busy or the usage limit was reached. Try again in a minute." : `The AI service said: ${String(m).slice(0, 200)}`);
  }
  const text = c.provider === "anthropic" ? ((j && j.content) || []).filter((b) => b.type === "text").map((b) => b.text).join("") : (j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
  if (!text.trim()) throw new Error("The AI service sent back an empty answer. Try again.");
  return text.trim().replace(/\*\*(.+?)\*\*/g, "$1");
}

/* ---------- what the AI gets to see about a case ---------- */
const aiPlain = (h) => { const d = document.createElement("div"); d.innerHTML = String(h || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n"); return (d.textContent || "").replace(/\n{3,}/g, "\n\n").trim(); };
function aiCaseContext() {
  const ci = typeof wCase === "function" ? wCase() : null, n = W.ns && W.ns.case;
  const L = [];
  if (ci) {
    L.push(`CRM case ${ci.key}: ${(n && n.title) || ci.subject || ""}`);
    L.push(`Client: ${(n && n.companyText) || ci.client || "?"}${n && n.contactText ? `, contact ${n.contactText}` : ""}`);
    L.push(`Status: ${(n && n.statusText) || ci.status || "?"} · Assigned to: ${(n && n.assignedText) || ci.assigned || "?"} · Product: ${ci.product || "?"}${n && n.priorityText ? ` · Priority: ${n.priorityText}` : ""}`);
    if (ci.created) L.push(`Opened: ${new Date(ci.created).toDateString()}${ci.modified ? ` · Last update: ${new Date(ci.modified).toDateString()}` : ""}`);
  }
  const msgs = (W.ns && W.ns.messages) || [];
  if (msgs.length) {
    L.push("\nEmails on the case (newest first):");
    msgs.slice(0, 6).forEach((m) => L.push(`--- ${m.incoming ? "FROM CLIENT" : "FROM US"} · ${m.author || ""} · ${m.date ? new Date(m.date).toDateString() : ""} · ${m.subject || ""}\n${aiPlain(m.body).slice(0, 1500)}`));
  }
  const tasks = (W.ns && W.ns.tasks) || [];
  if (tasks.length) { L.push("\nTasks:"); tasks.slice(0, 8).forEach((t) => L.push(`- ${t.title} (${t.statusText || t.status}${t.due ? `, due ${new Date(t.due).toDateString()}` : ""})`)); }
  const time = (W.ns && W.ns.time) || [];
  if (time.length) { L.push("\nTime logged:"); time.slice(0, 6).forEach((t) => L.push(`- ${t.date ? new Date(t.date).toDateString() : ""} ${t.who}: ${t.minutes} min ${t.memo ? "– " + t.memo : ""}`)); }
  (W.ids || []).forEach((id) => {
    const d = W.dos[id], it = doById(id);
    const p = typeof wPlanned === "function" ? wPlanned(id) : null;
    L.push(`\nDevOps ${id}: ${(d && d.f[DOF.title]) || (it && it.title) || ""} · State: ${(d && d.f[DOF.state]) || (it && it.state) || "?"} · Assigned to: ${doOwner(id) || "?"}${p && p.text ? ` · Plan: ${p.text}` : ""}`);
    if (d && d.f[DOF.desc]) L.push(`Description: ${aiPlain(d.f[DOF.desc]).slice(0, 800)}`);
    ((d && d.comments) || []).slice(0, 4).forEach((c) => L.push(`Comment by ${(c.createdBy && c.createdBy.displayName) || c.by || "?"} on ${c.createdDate ? new Date(c.createdDate).toDateString() : ""}: ${aiPlain(c.text).slice(0, 600)}`));
  });
  if (typeof wGreetName === "function") { const g = wGreetName(), last = wLastIn(); L.push(`\nTHE REPLY GOES TO: ${g || "(name unknown: greet with 'Hi there')"}${last ? ` (who sent the last email${last.authorEmail ? ", " + last.authorEmail : ""})` : ""}`); }
  const pts = String((W.f && W.f.aiPoints) || "").trim();
  if (pts) L.push(`\nKEY POINTS THE CONSULTANT WANTS IN THE REPLY (these are true, use them): ${pts}`);
  L.push(`\nThe consultant: ${(S.me && S.me.name) || ""}. Today: ${new Date().toDateString()}.`);
  return L.join("\n");
}
/** Extra rules for every email that goes to a client. */
const AI_CLIENT_RULES = "Rules for this client email: " +
  "(1) Accuracy: use only facts in the information given (the case, the emails, the DevOps state and plan, and the consultant's key points). Never invent causes, fixes, dates, versions or promises. Where a fact is needed but unknown, write a short [placeholder] in square brackets for the consultant to fill in. " +
  "(2) Answer the client's latest email first and directly, then give the status and the next step, including who does what and, only if a date is given in the information, when. " +
  "(3) Tone: professional, courteous, calm and confident; thank the client where it fits; acknowledge any inconvenience or delay sincerely without over-apologising. " +
  "(4) Protect the team: never blame, criticise or expose the support or development team, colleagues or other clients; never say something was missed, forgotten, overlooked, deprioritised or is 'just sitting'; describe delays as work in progress (for example 'our development team is working on the fix'). " +
  "(5) Keep internal details out: no DevOps or work item numbers, sprint names, internal comments, staff workload or system names unless the client already used them; refer to 'our development team'. Mention the case number. " +
  "(6) Don't admit fault or liability and don't offer credits or discounts. " +
  "(7) Short: 3 to 6 short paragraphs at most. Greet the person named under THE REPLY GOES TO by first name, sign off with 'Kind regards' and the consultant's first name and surname only (never an email address or phone number). Body only, no subject line.";
const AI_TASKS = {
  summary: { label: "Summarise the case", task: "Summarise this support case for the consultant in at most 6 short lines: what the client needs, what has been done, where it stands now, and what is still open. Start each line with a dash." },
  next: { label: "What should I do next?", task: "Suggest the next 1 to 3 concrete steps the consultant should take on this case, most important first, each with one short reason. Start each line with a dash. If the client is waiting for an answer, say so first." },
  reply: { label: "Draft a reply to the client", task: "Write the consultant's email reply to the client's latest email on this case. " + AI_CLIENT_RULES, use: "email" },
  update: { label: "Client update on the DevOps progress", task: "Write a short email to the client explaining, in plain language without technical jargon, where the work on their case stands and what happens next, based on the development team's state, plan and comments. " + AI_CLIENT_RULES, use: "email" },
  devnote: { label: "Note for the developers", task: "Write a clear note for the developers to post on the DevOps item: what the client is experiencing, steps to reproduce if known, the impact on the client, and what support needs from development. Short paragraphs or dashes.", use: "devops" },
};

/* ---------- in the case workspace ---------- */
function aiCard() {
  if (!aiCfg().on && !S.demo) return isAdmin() ? `<section class="wcard aicard"><h3>${aiIcon()} AI assist</h3><span class="muted">Switch on AI under Settings › Connections &amp; data to get summaries, reply drafts and next steps here.</span></section>` : "";
  const o = AI.out;
  return `<section class="wcard aicard"><h3>${aiIcon()} AI assist</h3>
    <div class="aibtns">${Object.entries(AI_TASKS).filter(([k]) => k !== "devnote" || W.ids.length).filter(([k]) => k !== "update" || W.ids.length).map(([k, t]) => `<button type="button" class="btn2 small" data-ai="${k}" ${AI.busy ? "disabled" : ""}>${AI.busy === k ? "Thinking…" : esc(t.label)}</button>`).join("")}</div>
    ${AI.err ? `<div class="banner warn" style="margin-top:8px">${esc(AI.err)}</div>` : ""}
    ${o ? `<div class="aiout"><div class="aiouth">${esc(AI_TASKS[o.kind] ? AI_TASKS[o.kind].label : "AI")}<span class="muted"> · a draft: check it before you use it</span></div>
      <textarea class="inp" id="aiText" rows="${Math.min(14, Math.max(4, o.text.split("\n").length + 1))}" style="font-family:inherit" aria-label="AI draft">${esc(o.text)}</textarea>
      <div class="wrow" style="flex-wrap:wrap">${o.kind === "reply" || o.kind === "update" ? `<button type="button" class="btn small" data-ai-use="email">Put it in an email</button>` : ""}${o.kind === "devnote" ? `<button type="button" class="btn small" data-ai-use="devops">Put it in the DevOps discussion</button>` : ""}
        <button type="button" class="btn2 small" data-ai-use="copy">Copy</button><button type="button" class="btn2 small" data-ai="${o.kind}">Try again</button><button type="button" class="btn2 small" data-ai-use="close">Close</button></div></div>` : ""}
    <div class="help" style="margin-top:6px">Uses the case's emails, tasks and DevOps details. Nothing is sent to the client until you send it yourself.</div>
  </section>`;
}
const aiIcon = () => '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" style="vertical-align:-2px"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/></svg>';
/** In the email box: draft, improve, shorter, more formal. */
function aiEmailBar() {
  if (!aiCfg().on && !S.demo) return "";
  const busy = (k) => AI.busy === "mail-" + k;
  const hasDraft = /\S/.test(String((W.f && W.f.eBody) || "").replace(/^Hi [^,\n]*,|Kind regards[\s\S]*$/g, ""));
  const ph = String((W.f && W.f.eBody) || "").match(/\[[^\]\n]{1,80}\]/g) || [];
  return `<div class="aimail">
    <div class="aimailrow"><button type="button" class="btn small" data-ai-mail="reply" ${AI.busy ? "disabled" : ""}>${aiIcon()} ${busy("reply") ? "Writing the message…" : hasDraft ? "Write a new suggested message" : "Write the message for me"}</button>
      <label class="sr" for="aiPoints">Key points for the message (optional)</label><input class="inp small" id="aiPoints" data-wf="aiPoints" value="${esc((W.f && W.f.aiPoints) || "")}" placeholder="Optional: key points, e.g. fix is in testing, we'll confirm by Friday" style="flex:1 1 260px" maxlength="400"></div>
    <div class="aibar"><span class="aibarl">Polish:</span>${[["improve", "Improve my text"], ["shorter", "Make it shorter"], ["formal", "More formal"], ["friendly", "Friendlier"]].map(([k, l]) => `<button type="button" class="chip" data-ai-mail="${k}" ${AI.busy || !hasDraft ? "disabled" : ""}>${busy(k) ? "Working…" : l}</button>`).join("")}
      ${AI.undo !== null ? '<button type="button" class="chip" data-ai-mail="undo">Undo</button>' : ""}</div>
    ${ph.length ? `<div class="aiph" role="status">Fill in before sending: ${[...new Set(ph)].map((x) => `<b>${esc(x)}</b>`).join(", ")}</div>` : ""}
    <div class="help" style="margin:0">Suggested from the case's emails and the development team's progress. Read it and change anything before you send.</div>
  </div>`;
}
function aiMemoBtn() { return !aiCfg().on && !S.demo ? "" : `<button type="button" class="chip" data-ai-memo ${AI.busy ? "disabled" : ""}>${AI.busy === "memo" ? "Working…" : "Write it for me"}</button>`; }
function aiDevBtn() { return !aiCfg().on && !S.demo ? "" : `<button type="button" class="chip" data-ai-dev ${AI.busy ? "disabled" : ""}>${AI.busy === "dev" ? "Working…" : "Draft with AI"}</button>`; }

async function aiRun(key, fn) {
  AI.busy = key; AI.err = ""; wRender();
  try { await fn(); } catch (e) { AI.err = e.message; if (!$("wBody").querySelector(".aicard")) banner("warn", esc(e.message)); }
  finally { AI.busy = ""; wRender(); }
}
$("work").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-ai], [data-ai-use], [data-ai-mail], [data-ai-memo], [data-ai-dev]"); if (!b) return;
  if (b.dataset.ai) { const k = b.dataset.ai; return aiRun(k, async () => { AI.out = { kind: k, text: await aiAsk(AI_TASKS[k].task, aiCaseContext()) }; }); }
  if (b.dataset.aiUse) {
    const t = $("aiText") ? $("aiText").value : (AI.out && AI.out.text) || "";
    if (b.dataset.aiUse === "close") { AI.out = null; return wRender(); }
    if (b.dataset.aiUse === "copy") { try { await navigator.clipboard.writeText(t); banner("info", "Copied."); } catch (x) { banner("warn", "Couldn't copy: select the text and press Ctrl+C."); } return; }
    if (b.dataset.aiUse === "email") { W.f.compose = true; W.f.eBody = t; W.tab = "emails"; AI.out = null; wRender(); const el = $("wBody").querySelector('[data-wf="eBody"]'); if (el) el.focus(); return; }
    if (b.dataset.aiUse === "devops") { W.f.dc = t; W.tab = "devops"; AI.out = null; wRender(); const el = $("wBody").querySelector('[data-wf="dc"]'); if (el) el.focus(); return; }
  }
  if (b.dataset.aiMail) {
    const k = b.dataset.aiMail, cur = W.f.eBody !== undefined ? W.f.eBody : (($("wBody").querySelector('[data-wf="eBody"]') || {}).value || "");
    if (k === "undo") { W.f.eBody = AI.undo; AI.undo = null; return wRender(); }
    const how = { reply: AI_TASKS.reply.task, improve: "Improve this email draft to a client: fix spelling and grammar, make it clear, professional and courteous, keep every fact and [placeholder], and follow these rules. " + AI_CLIENT_RULES + " Return only the improved email.",
      shorter: "Make this email draft shorter and to the point, keeping every fact and [placeholder]. Return only the email.", formal: "Rewrite this email draft in a more formal, polished tone. Keep every fact. Return only the email.",
      friendly: "Rewrite this email draft in a warmer, friendlier tone while staying professional. Keep every fact. Return only the email." }[k];
    return aiRun("mail-" + k, async () => { const text = await aiAsk(how, k === "reply" ? aiCaseContext() : `${aiCaseContext()}\n\nTHE DRAFT TO CHANGE:\n${cur}`); AI.undo = cur; W.f.eBody = text; });
  }
  if (b.dataset.aiMemo !== undefined) return aiRun("memo", async () => { W.f.acNotes = (await aiAsk("Write one short line (at most 15 words) for a time entry describing the work the consultant most likely just did on this case, based on the latest activity. Return only the line.", aiCaseContext(), { maxTokens: 80 })).split("\n")[0].replace(/^[-–\s"]+|["\s]+$/g, "").slice(0, 300); });
  if (b.dataset.aiDev !== undefined) return aiRun("dev", async () => { W.f.dc = await aiAsk(AI_TASKS.devnote.task, aiCaseContext()); });
});

/* ---------- My day: plan my day ---------- */
async function aiPlanDay(items) {
  if (AI.dayBusy) return;
  AI.dayBusy = true; AI.dayOut = ""; renderDay();
  try {
    const ctx = items.slice(0, 40).map((x) => `- ${x.ref}: ${x.title} · ${x.client || ""} · ${x.why}`).join("\n") + `\n\nToday: ${new Date().toDateString()}. The consultant: ${(S.me && S.me.name) || ""}.`;
    AI.dayOut = await aiAsk("Here is the consultant's open work for today. Suggest the order to tackle it in, as a short numbered list of at most 8 items, each with a few words on why. Put clients who are waiting on us and overdue work first. Then one line on what can wait.", ctx, { maxTokens: 500 });
  } catch (e) { AI.dayOut = "⚠ " + e.message; }
  finally { AI.dayBusy = false; renderDay(); }
}

/* ---------- settings (administrator) ---------- */
function renderAiSettings() {
  const host = $("vAdmin"); if (!host || !isAdmin()) return;
  let box = $("aiPanel");
  if (!box) { box = document.createElement("section"); box.className = "panel"; box.id = "aiPanel"; host.prepend(box); }
  const c = { provider: "anthropic", model: "", endpoint: "", deployment: "", key: "", on: false, ...aiCfg() };
  box.innerHTML = `<h2>${aiIcon()} AI assist</h2>
    <p class="help" style="margin-top:0">Gives consultants AI buttons in each case (summary, next step, reply drafts, client updates, notes for developers, time notes) and "Plan my day". Each click sends that case's details, including client emails, to the AI service you choose here, so use a service your company has approved. Every result is a draft the consultant checks before using it.</p>
    <label class="switch"><input type="checkbox" id="aiOn" ${c.on ? "checked" : ""}><span>AI assist ${c.on ? "on" : "off"}</span></label>
    <div class="asgrid" style="margin-top:12px">
      <label class="field">Service<select class="inp" id="aiProvider">${Object.entries(AI_PROVIDERS).map(([k, l]) => `<option value="${k}" ${c.provider === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      ${c.provider === "azure" ? `<label class="field">Azure endpoint<input class="inp" id="aiEndpoint" value="${esc(c.endpoint)}" placeholder="https://your-resource.openai.azure.com"></label><label class="field">Deployment name<input class="inp" id="aiDeployment" value="${esc(c.deployment)}" placeholder="e.g. gpt-4o"></label>`
        : `<label class="field">Model <span class="muted" style="font-weight:400">(optional)</span><input class="inp" id="aiModel" value="${esc(c.model)}" placeholder="${esc(AI_DEFAULT_MODEL[c.provider])}"></label>`}
      <label class="field">API key<input class="inp" id="aiKey" type="password" value="${esc(c.key)}" autocomplete="off" placeholder="Paste the key"></label>
    </div>
    <div class="help">The key is saved with the Hub's shared settings in DevOps, so everyone with access to the Hub can use it. Use a key made only for the Hub, with a monthly spending limit.</div>
    <div class="wrow" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn" id="aiSave">Save</button><button type="button" class="btn2" id="aiTest">Test it</button><span id="aiMsg" class="muted"></span></div>`;
}
document.addEventListener("change", (e) => { if (e.target.id === "aiProvider") { HUB.cfg.ai = { ...aiCfg(), ...aiReadForm(), provider: e.target.value }; renderAiSettings(); } });
function aiReadForm() {
  const v = (id) => ($(id) ? $(id).value.trim() : undefined);
  const o = { on: $("aiOn") ? $("aiOn").checked : false, provider: v("aiProvider") || "anthropic", key: v("aiKey") || "" };
  if ($("aiModel")) o.model = v("aiModel"); if ($("aiEndpoint")) o.endpoint = v("aiEndpoint"); if ($("aiDeployment")) o.deployment = v("aiDeployment");
  return o;
}
document.addEventListener("click", async (e) => {
  if (e.target.id === "aiSave") {
    const ai = { ...aiCfg(), ...aiReadForm() };
    if (ai.on && !ai.key) { $("aiMsg").textContent = "Paste the API key first."; return; }
    try { const w = await saveCfg({ ...HUB.cfg, ai }, "AI assist settings"); $("aiMsg").textContent = w === "shared" ? "Saved for everyone." : "Saved."; renderAiSettings(); $("aiMsg").textContent = "Saved."; }
    catch (x) { $("aiMsg").textContent = x.message; }
  }
  if (e.target.id === "aiTest") {
    const keep = HUB.cfg.ai; HUB.cfg.ai = { ...aiCfg(), ...aiReadForm(), on: true };
    $("aiMsg").textContent = "Testing…";
    try { const t = await aiAsk("Reply with exactly: The AI assist is working.", "Test.", { maxTokens: 20 }); $("aiMsg").textContent = "It works: " + t.slice(0, 80); }
    catch (x) { $("aiMsg").textContent = x.message; }
    finally { HUB.cfg.ai = keep; }
  }
});

/* ---------- sample mode: believable drafts without an AI service ---------- */
async function aiDemo(task, ctx) {
  await new Promise((r) => setTimeout(r, 400));
  const g = (re) => { const m = re.exec(ctx); return m ? m[1].trim() : ""; };
  const caseNr = g(/CRM case (\d+)/), client = g(/Client: ([^,\n]+)/) || "the client", contact = (g(/THE REPLY GOES TO: ([A-Za-z'-]+)/) || g(/contact ([^\n·]+)/) || "there").split(" ")[0], me = g(/The consultant: ([^.]+)\./) || "Support";
  const dev = g(/DevOps (\d+):/), state = g(/State: ([^·\n]+)/), plan = g(/Plan: ([^\n]+)/);
  if (/Reply with exactly/.test(task)) return "The AI assist is working.";
  if (/time entry/.test(task)) return `Followed up with ${client} on case ${caseNr} and updated the case`;
  if (/order to tackle/.test(task)) return ctx.split("\n").filter((l) => l.startsWith("- ")).slice(0, 5).map((l, i) => `${i + 1}. ${l.slice(2).split(" · ")[0]} – ${/overdue|waiting/i.test(l) ? "the client is waiting" : "keeps it moving"}`).join("\n") + "\nThe rest can wait until after lunch.";
  if (/Summarise/.test(task)) return `- ${client} needs case ${caseNr} resolved.\n- ${dev ? `DevOps ${dev} is ${state || "in progress"}${plan ? ` (${plan})` : ""}.` : "No DevOps item is linked yet."}\n- The last email came from the client and is waiting for our answer.\n- Still open: confirm the fix with the client.`;
  if (/next 1 to 3/.test(task)) return `- Reply to ${contact} today: they are waiting for an update.\n- ${dev ? `Ask the developers on DevOps ${dev} for a date.` : "Decide whether this needs a DevOps item."}\n- Log your time on the case.`;
  if (/developers/.test(task)) return `Client: ${client} (CRM case ${caseNr}).\nWhat happens: [describe what the client sees].\nSteps to reproduce: [steps].\nImpact: the client can't complete month-end until this is fixed.\nWhat we need: a fix date we can share with the client.`;
  if (/Improve|shorter|formal|friendlier/i.test(task)) { const d = ctx.split("THE DRAFT TO CHANGE:\n")[1] || ""; return d.replace(/\s+\n/g, "\n").trim() + (/shorter/i.test(task) ? "" : ""); }
  return `Hi ${contact},\n\nThank you for your patience on case ${caseNr}. ${dev ? `Our development team is working on the fix${plan && /\d/.test(plan) ? ` and it is planned for [confirm the date]` : ""}.` : "We're looking into it and will update you shortly."} We'll let you know as soon as it's ready for you to test.\n\n[Anything else to add]\n\nKind regards\n${me}`;
}

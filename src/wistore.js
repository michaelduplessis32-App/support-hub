/* =====================================================================
   AHT Support Hub – shared settings and team data kept in Azure Boards work items (no Repos needed).
   Works for Stakeholders, who can read and edit work items but not repositories.

   One work item per "file", tagged aht-support-hub-storage and titled "AHT Support Hub storage: <path>":
     /hub-config.json          the settings (access list, roles, KPIs…) in the settings area, which only the administrator changes
     /schedules/<email>.json   each person's schedule, /activity/<email>.json their Hub time,
     /automation/*.json        automation exclusions and history, all in the data area.
   The content is kept in the Description as base64 JSON between markers, so DevOps never reformats it.
   The items are put in a "Removed"/"Closed" state so they don't appear on boards.

   Settings are only accepted from someone on the access list: the Hub walks the settings item's history and uses the latest
   version saved by someone who was on the list in the version before it. An edit by anyone else is ignored.
   ===================================================================== */
const WI_TAG = "aht-support-hub-storage";
const WI_TITLE = (path) => `AHT Support Hub storage: ${path}`;
const WI = { index: {}, indexAt: {}, type: {}, ids: {} };
const wiPack = (obj) => {
  const json = JSON.stringify(obj);
  const b64 = btoa(unescape(encodeURIComponent(json)));
  return `<div>This item holds data for the AHT Support Hub. Please don't edit or delete it.</div><div>::AHT::${b64}::END::</div>`;
};
function wiUnpack(html) {
  const m = /::AHT::([A-Za-z0-9+/=\s]+?)::END::/.exec(String(html || ""));
  if (!m) return null;
  try { return JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/\s+/g, ""))))); } catch (e) { return null; }
}
const wiq = (s) => String(s).replace(/'/g, "''");
async function wiQuery(where, project) {
  const r = await ado(`${project ? encodeURIComponent(project) + "/" : ""}_apis/wit/wiql?api-version=${API}&$top=5000`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: `SELECT [System.Id] FROM WorkItems WHERE ${where}` }) });
  return (r.workItems || []).map((w) => w.id);
}
async function wiFields(ids, fields) {
  const out = [];
  for (let i = 0; i < ids.length; i += 200) {
    const r = await ado(`_apis/wit/workitemsbatch?api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: ids.slice(i, i + 200), fields }) });
    out.push(...(r.value || []));
  }
  return out;
}

/** Look for the shared settings item anywhere in the organisation. */
async function wiFindCfg() {
  const ids = await wiQuery(`[System.Tags] CONTAINS '${WI_TAG}' AND [System.Title] = '${wiq(WI_TITLE(CFG_PATH))}'`);
  if (!ids.length) return null;
  const items = (await wiFields(ids, ["System.Id", "System.Title", "System.Tags", "System.TeamProject", "System.AreaPath", "System.CreatedDate"]))
    .filter((w) => w && w.fields && w.fields["System.Title"] === WI_TITLE(CFG_PATH) && /aht-support-hub-storage/i.test(w.fields["System.Tags"] || ""));
  if (!items.length) return null;
  items.sort((a, b) => String(a.fields["System.CreatedDate"]).localeCompare(String(b.fields["System.CreatedDate"])));   // the oldest is the real one
  const it = items[0], project = it.fields["System.TeamProject"];
  return { kind: "wi", project, cfgId: it.id, cfgArea: it.fields["System.AreaPath"], repoName: "Boards work items", exists: true };
}
/** path -> work item id, for one project (refreshed every minute). */
async function wiIndex(project, force) {
  if (!force && WI.index[project] && Date.now() - WI.indexAt[project] < 60000) return WI.index[project];
  const ids = await wiQuery(`[System.TeamProject] = '${wiq(project)}' AND [System.Tags] CONTAINS '${WI_TAG}'`, project);
  const map = {};
  (await wiFields(ids, ["System.Id", "System.Title", "System.CreatedDate"])).sort((a, b) => String(a.fields["System.CreatedDate"]).localeCompare(String(b.fields["System.CreatedDate"])))
    .forEach((w) => { const t = String(w.fields["System.Title"] || ""); if (t.startsWith(WI_TITLE("")) && !map[t.slice(WI_TITLE("").length)]) map[t.slice(WI_TITLE("").length)] = w.id; });
  WI.index[project] = map; WI.indexAt[project] = Date.now();
  return map;
}
async function wiRead(src, path) {
  let id = (await wiIndex(src.project))[path];
  if (!id && Date.now() - (WI.indexAt[src.project] || 0) > 3000) id = (await wiIndex(src.project, true))[path];   // made by someone else since
  if (!id) return null;
  const it = await ado(`_apis/wit/workitems/${id}?fields=System.Description,System.Rev&api-version=${API}`);
  WI.ids[src.project + path] = { id, rev: it.rev };
  return wiUnpack(it.fields && it.fields["System.Description"]);
}
/** A work item type everyone can create: Task, Issue or the first one the project has. */
async function wiType(project) {
  if (WI.type[project]) return WI.type[project];
  let names = [];
  try { names = ((await ado(`${encodeURIComponent(project)}/_apis/wit/workitemtypes?api-version=${API}`)).value || []).filter((t) => !t.isDisabled).map((t) => t.name); } catch (e) { names = []; }
  return (WI.type[project] = ["Task", "Issue", "To Do", "Product Backlog Item", "User Story"].find((n) => names.includes(n)) || names.find((n) => !/^(Test |Shared |Code Review|Feedback|Epic|Feature)/.test(n)) || "Task");
}
/** Put the item out of sight on boards (best effort). */
async function wiHide(project, type, id) {
  try {
    const st = ((await ado(`${encodeURIComponent(project)}/_apis/wit/workitemtypes/${encodeURIComponent(type)}/states?api-version=${API}`)).value || []);
    const to = st.find((s) => s.category === "Removed") || st.find((s) => s.category === "Completed");
    if (to) await ado(`_apis/wit/workitems/${id}?api-version=${API}`, { method: "PATCH", headers: { "Content-Type": "application/json-patch+json" }, body: JSON.stringify([{ op: "add", path: "/fields/System.State", value: to.name }]) });
  } catch (e) { /* stays in its first state */ }
}
async function wiWrite(src, path, obj, area) {
  const map = await wiIndex(src.project);
  const body = wiPack(obj);
  let id = map[path];
  if (!id) { await wiIndex(src.project, true); id = WI.index[src.project][path]; }        // someone may have just made it
  if (id) {
    await ado(`_apis/wit/workitems/${id}?api-version=${API}`, { method: "PATCH", headers: { "Content-Type": "application/json-patch+json" }, body: JSON.stringify([{ op: "add", path: "/fields/System.Description", value: body }]) });
    return id;
  }
  const type = await wiType(src.project);
  const ops = [{ op: "add", path: "/fields/System.Title", value: WI_TITLE(path) }, { op: "add", path: "/fields/System.Description", value: body }, { op: "add", path: "/fields/System.Tags", value: WI_TAG }];
  if (area) ops.push({ op: "add", path: "/fields/System.AreaPath", value: area });
  const r = await ado(`${encodeURIComponent(src.project)}/_apis/wit/workitems/$${encodeURIComponent(type)}?api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/json-patch+json" }, body: JSON.stringify(ops) });
  WI.index[src.project] = { ...(WI.index[src.project] || {}), [path]: r.id };
  await wiHide(src.project, type, r.id);
  return r.id;
}

/* ---------- the settings: only versions saved by an administrator count ---------- */
/* Who may change the settings: anyone active on the access list (the administrator password decides who can reach Settings). */
const wiAdmins = (cfg) => new Set(((cfg && cfg.people) || []).filter((p) => p.active !== false).map((p) => lc(p.email)).concat(cfg && cfg.owner ? [lc(cfg.owner)] : []));
async function wiReadCfg(src) {
  const id = src.cfgId;
  const cacheKey = "sh.wiCfg:" + id;
  let { rev = 0, cfg = null, by = "" } = store.get(cacheKey, {}) || {};
  let skip = rev, rejected = null;
  for (let guard = 0; guard < 50; guard++) {
    const r = await ado(`_apis/wit/workitems/${id}/revisions?$top=200&$skip=${skip}&api-version=${API}`);
    const list = r.value || [];
    for (const v of list) {
      const content = wiUnpack(v.fields && v.fields["System.Description"]);
      const who = v.fields && v.fields["System.ChangedBy"];
      const email = lc((who && (who.uniqueName || who.displayName)) || "");
      if (!content) { rev = v.rev; continue; }                                   // other edits (state, title…) don't change the settings
      const prevContent = cfg ? JSON.stringify(cfg) : "";
      if (!cfg) { if (wiAdmins(content).has(email) || !((content.people || []).length)) { cfg = content; by = email; } else rejected = { by: email, at: v.fields["System.ChangedDate"] }; }
      else if (JSON.stringify(content) === prevContent) { /* same settings */ }
      else if (wiAdmins(cfg).has(email)) { cfg = content; by = email; rejected = null; }
      else rejected = { by: (who && who.displayName) || email, at: v.fields["System.ChangedDate"] };
      rev = v.rev;
    }
    skip += list.length;
    if (list.length < 200) break;
  }
  store.set(cacheKey, { rev, cfg, by });
  HUB.cfgTampered = rejected;
  src.exists = !!cfg;
  return cfg;
}
async function wiWriteCfg(src, cfg) {
  if (!src.cfgId) { src.cfgId = await wiWrite(src, CFG_PATH, cfg, src.cfgArea); src.exists = true; return; }
  await ado(`_apis/wit/workitems/${src.cfgId}?api-version=${API}`, { method: "PATCH", headers: { "Content-Type": "application/json-patch+json" }, body: JSON.stringify([{ op: "add", path: "/fields/System.Description", value: wiPack(cfg) }]) });
  src.exists = true;
}

/* ---------- one-time setup by the administrator ---------- */
async function wiProjects() { return ((await ado(`_apis/projects?api-version=${API}&$top=500`)).value || []).map((p) => p.name).sort((a, b) => a.localeCompare(b)); }
/** Make sure an area exists under the project (creates it if the administrator may). Returns its full path. */
async function wiArea(project, name) {
  const enc = name.split("\\").map(encodeURIComponent).join("/");
  try { await ado(`${encodeURIComponent(project)}/_apis/wit/classificationnodes/Areas/${enc}?api-version=${API}`); return `${project}\\${name}`; }
  catch (e) {
    if (!/not found|does not exist|TF401019|VS402485/i.test(e.message)) throw e;
    try {
      await ado(`${encodeURIComponent(project)}/_apis/wit/classificationnodes/Areas?api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      return `${project}\\${name}`;
    } catch (x) { throw new Error(`The area "${name}" doesn't exist in ${project}, and DevOps didn't let you create it (${x.message}). Create it under Project settings › Boards › Project configuration › Areas, then try again.`); }
  }
}
async function wiSetup(project, cfgAreaName, dataAreaName, cfg) {
  const cfgArea = await wiArea(project, cfgAreaName);
  const dataArea = await wiArea(project, dataAreaName);
  const already = await wiFindCfg();
  if (already) throw new Error(`Shared settings already exist in ${already.project} (work item ${already.cfgId}). Click Check again.`);
  const src = { kind: "wi", project, cfgArea, repoName: "Boards work items" };
  const out = { ...cfg, storage: { kind: "wi", project, cfgArea, dataArea } };
  await wiWriteCfg(src, out);
  return src;
}

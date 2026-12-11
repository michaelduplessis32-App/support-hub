/* =====================================================================
   AHT Support Hub – the server side (Azure Static Web Apps, managed functions).

   Who may use the Hub, and what they may change, is decided here and nowhere else:
   - Azure Static Web Apps signs everyone in with their Altron Microsoft 365 account (2-step verification comes from
     Altron's tenant) and passes the signed-in person to these functions in the x-ms-client-principal header. That header
     can't be faked from outside: the functions are only reachable through the Static Web App.
   - The person must also be on the Hub's own user list (Settings › People & access) and allowed to sign in. The
     administrators are the people marked Administrator there, plus the addresses in the ADMIN_EMAILS app setting
     (so the first administrator can get in before there is a list).
   - The shared settings (team, targets, assignment, client types, automations…) are kept in Azure Table Storage and
     can only be changed by an administrator. Every change is recorded (who, when, what).

   The handlers are plain functions (request in, response out) so they can be tested without Azure.
   ===================================================================== */
"use strict";

const CHUNK = 30000;                     // characters per table property (a property may hold 64 KB)
const MAX_CHUNKS = 30;                   // an entity may hold 1 MB: about 900 000 characters of settings
const lc = (s) => String(s || "").trim().toLowerCase();

/** The signed-in person, from the header Azure Static Web Apps adds (base64 JSON). */
function principalOf(req) {
  const h = req.headers && (typeof req.headers.get === "function" ? req.headers.get("x-ms-client-principal") : req.headers["x-ms-client-principal"]);
  if (!h) return null;
  try {
    const p = JSON.parse(Buffer.from(String(h), "base64").toString("utf8"));
    if (!p || !p.userId) return null;
    const claim = (t) => ((p.claims || []).find((c) => c.typ === t) || {}).val || "";
    const email = lc(claim("preferred_username") || claim("http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress") || claim("email") || claim("upn") || p.userDetails);
    const name = claim("name") || p.userDetails || email;
    return { id: String(p.userId), email, name, provider: p.identityProvider || "", roles: p.userRoles || [] };
  } catch (e) { return null; }
}

/** Settings storage on Azure Table Storage (or an in-memory table for tests). */
let seq = 0;
function makeStore(table) {
  return {
    async getCfg() {
      try {
        const e = await table.getEntity("cfg", "main");
        const n = Number(e.n) || 0; let json = "";
        for (let i = 0; i < n; i++) json += e["d" + i] || "";
        return { cfg: json ? JSON.parse(json) : null, etag: e.etag || "", updatedAt: e.updatedAt || "", updatedBy: e.updatedBy || "" };
      } catch (err) {
        if (err && (err.statusCode === 404 || err.code === "ResourceNotFound")) return { cfg: null, etag: "", updatedAt: "", updatedBy: "" };
        throw err;
      }
    },
    async putCfg(cfg, by, etag) {
      const json = JSON.stringify(cfg);
      const n = Math.ceil(json.length / CHUNK) || 1;
      if (n > MAX_CHUNKS) throw Object.assign(new Error("The settings are too big to save (over 900 000 characters)."), { statusCode: 413 });
      const at = new Date().toISOString();
      const e = { partitionKey: "cfg", rowKey: "main", n, updatedAt: at, updatedBy: by };
      for (let i = 0; i < n; i++) e["d" + i] = json.slice(i * CHUNK, (i + 1) * CHUNK);
      // empty out chunks a bigger earlier version used
      for (let i = n; i < MAX_CHUNKS; i++) e["d" + i] = "";
      if (etag) await table.updateEntity(e, "Replace", { etag });     // someone else saved in between: 412
      else await table.upsertEntity(e, "Replace");
      return { at };
    },
    async audit(entry) {
      const at = new Date();
      seq = (seq + 1) % 1e6;   // saves in the same millisecond still sort newest first
      const rk = String(9e15 - at.getTime()).padStart(16, "0") + "-" + String(999999 - seq).padStart(6, "0") + Math.random().toString(36).slice(2, 6);
      try { await table.createEntity({ partitionKey: "audit", rowKey: rk, at: at.toISOString(), ...entry }); } catch (e) { /* the change itself is saved */ }
    },
    async listAudit(max = 100) {
      const out = [];
      for await (const e of table.listEntities({ queryOptions: { filter: "PartitionKey eq 'audit'" } })) { out.push({ at: e.at, who: e.who, what: e.what, detail: e.detail || "" }); if (out.length >= max) break; }
      return out;
    },
  };
}

/** The person's access: allowed?, administrator?, from the Hub's user list and ADMIN_EMAILS. */
function accessOf(me, cfg, env) {
  if (!me) return { allowed: false, role: null, why: "not signed in" };
  const admins = String((env && env.ADMIN_EMAILS) || "").split(/[,;\s]+/).map(lc).filter(Boolean);
  const domains = String((env && env.ALLOWED_DOMAINS) || "").split(/[,;\s]+/).map((d) => lc(d).replace(/^@/, "")).filter(Boolean);
  if (domains.length && !domains.some((d) => me.email.endsWith("@" + d))) return { allowed: false, role: null, why: "not an allowed account" };
  if (admins.includes(me.email)) return { allowed: true, role: "admin", person: personOf(me, cfg) };
  const p = personOf(me, cfg);
  if (!p) return { allowed: false, role: null, why: "not on the Hub's user list" };
  if (p.active === false) return { allowed: false, role: null, why: "switched off by the administrator" };
  const owner = lc(cfg && cfg.owner);
  return { allowed: true, role: p.role === "admin" || (owner && lc(p.email) === owner) ? "admin" : "staff", person: p };
}
function personOf(me, cfg) {
  const list = (cfg && Array.isArray(cfg.people) ? cfg.people : []);
  return list.find((p) => lc(p.email) === me.email || (p.nsEmail && lc(p.nsEmail) === me.email)) || null;
}

const json = (status, body, headers = {}) => ({ status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers }, jsonBody: body });
const deny = (status, why) => json(status, { ok: false, error: why });

/** GET /api/me – who am I, and may I use the Hub? */
async function handleMe(req, deps) {
  const me = principalOf(req);
  if (!me) return deny(401, "Not signed in.");
  const { cfg } = await deps.store.getCfg();
  const a = accessOf(me, cfg, deps.env);
  if (!a.allowed) return json(403, { hosted: true, ok: false, email: me.email, name: me.name, why: a.why });
  return json(200, { hosted: true, ok: true, email: me.email, name: (a.person && a.person.name) || me.name, role: a.role, team: (a.person && a.person.team) || "", configured: !!cfg });
}

/** GET /api/config – the shared settings (anyone allowed). PUT – save them (administrators only). */
async function handleConfig(req, deps) {
  const me = principalOf(req);
  if (!me) return deny(401, "Not signed in.");
  const cur = await deps.store.getCfg();
  const a = accessOf(me, cur.cfg, deps.env);
  if (!a.allowed) return deny(403, "You don't have access to the Support Hub. Ask the administrator.");
  if (req.method === "GET") return json(200, { ok: true, cfg: cur.cfg, etag: cur.etag, updatedAt: cur.updatedAt, updatedBy: cur.updatedBy }, cur.etag ? { ETag: cur.etag } : {});
  if (req.method !== "PUT") return deny(405, "Use GET or PUT.");
  if (a.role !== "admin") return deny(403, "Only the administrator can change the Hub's settings.");
  let body;
  try { body = typeof req.json === "function" ? await req.json() : req.body; } catch (e) { return deny(400, "The settings couldn't be read."); }
  const cfg = body && body.cfg;
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg) || !Array.isArray(cfg.people)) return deny(400, "These don't look like Support Hub settings.");
  // the administrator can't lock themself out by mistake
  const after = accessOf(me, cfg, deps.env);
  if (!after.allowed || after.role !== "admin") return deny(409, "This would remove your own administrator access. Keep yourself in People & access as an administrator.");
  const who = (after.person && after.person.name) || (a.person && a.person.name) || me.name;
  cfg.updatedAt = new Date().toISOString(); cfg.updatedBy = who;
  try {
    const r = await deps.store.putCfg(cfg, me.email, body.etag || "");
    await deps.store.audit({ who: me.email, what: String(body.what || "Settings saved").slice(0, 200), detail: diffSummary(cur.cfg, cfg) });
    const now = await deps.store.getCfg();
    return json(200, { ok: true, at: r.at, etag: now.etag });
  } catch (e) {
    if (e && (e.statusCode === 412 || e.code === "UpdateConditionNotSatisfied")) return deny(412, "Someone else saved the settings in the meantime. The Hub reloads them; make your change again.");
    if (e && e.statusCode === 413) return deny(413, e.message);
    throw e;
  }
}

/** GET /api/audit – who changed what (administrators only). */
async function handleAudit(req, deps) {
  const me = principalOf(req);
  if (!me) return deny(401, "Not signed in.");
  const { cfg } = await deps.store.getCfg();
  const a = accessOf(me, cfg, deps.env);
  if (!a.allowed || a.role !== "admin") return deny(403, "Only the administrator can see the change log.");
  return json(200, { ok: true, entries: await deps.store.listAudit(200) });
}

/** A short line on what changed: people added or removed, and which sections. */
function diffSummary(a, b) {
  if (!a) return "First save on the server";
  const em = (c) => new Set(((c && c.people) || []).map((p) => lc(p.email)));
  const pa = em(a), pb = em(b);
  const added = [...pb].filter((x) => !pa.has(x)), removed = [...pa].filter((x) => !pb.has(x));
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !["updatedAt", "updatedBy", "people"].includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  const byEm = (c) => new Map(((c && c.people) || []).map((p) => [lc(p.email), JSON.stringify(p)]));
  const ma = byEm(a), mb = byEm(b);
  const edited = [...mb.keys()].filter((x) => ma.has(x) && ma.get(x) !== mb.get(x));
  return [added.length ? `added ${added.join(", ")}` : "", removed.length ? `removed ${removed.join(", ")}` : "", edited.length ? `changed ${edited.join(", ")}` : "", keys.length ? `changed ${keys.slice(0, 8).join(", ")}` : ""].filter(Boolean).join("; ").slice(0, 900) || "no change";
}

/** An in-memory stand-in for Azure Table Storage (tests and local trials). */
function memoryTable() {
  const rows = new Map(); let v = 0;
  const key = (p, r) => p + "|" + r;
  const nf = () => Object.assign(new Error("Not found"), { statusCode: 404, code: "ResourceNotFound" });
  return {
    rows,
    async getEntity(p, r) { const e = rows.get(key(p, r)); if (!e) throw nf(); return { ...e }; },
    async upsertEntity(e) { v++; rows.set(key(e.partitionKey, e.rowKey), { ...e, etag: "W/\"" + v + "\"" }); },
    async updateEntity(e, mode, opts) {
      const cur = rows.get(key(e.partitionKey, e.rowKey));
      if (!cur) throw nf();
      if (opts && opts.etag && opts.etag !== "*" && opts.etag !== cur.etag) throw Object.assign(new Error("Precondition failed"), { statusCode: 412, code: "UpdateConditionNotSatisfied" });
      v++; rows.set(key(e.partitionKey, e.rowKey), { ...e, etag: "W/\"" + v + "\"" });
    },
    async createEntity(e) { v++; rows.set(key(e.partitionKey, e.rowKey), { ...e, etag: "W/\"" + v + "\"" }); },
    async *listEntities(o) { const m = /PartitionKey eq '([^']+)'/.exec((o && o.queryOptions && o.queryOptions.filter) || ""); const list = [...rows.values()].filter((e) => !m || e.partitionKey === m[1]).sort((x, y) => String(x.rowKey).localeCompare(String(y.rowKey))); for (const e of list) yield e; },
  };
}

module.exports = { principalOf, makeStore, accessOf, handleMe, handleConfig, handleAudit, diffSummary, memoryTable };

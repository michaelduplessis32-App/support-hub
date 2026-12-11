/* The Support Hub's API endpoints on Azure Static Web Apps (managed functions, Node.js, programming model v4).
   App settings (Static Web App › Settings › Environment variables):
     STORAGE_CONNECTION  connection string of the storage account (Access keys)        – required
     ADMIN_EMAILS        administrators by email, comma between them (first sign-in)  – required
     ALLOWED_DOMAINS     only these email domains, e.g. altron.com                    – optional
     HUB_TABLE           table name, standard "supporthub"                            – optional */
"use strict";
const { app } = require("@azure/functions");
const { TableClient } = require("@azure/data-tables");
const hub = require("../../lib/hub");

let storeP = null;
function deps() {
  if (!storeP) {
    storeP = (async () => {
      const conn = process.env.STORAGE_CONNECTION;
      if (!conn) throw Object.assign(new Error("STORAGE_CONNECTION isn't set on the Static Web App."), { statusCode: 500 });
      const table = TableClient.fromConnectionString(conn, process.env.HUB_TABLE || "supporthub");
      try { await table.createTable(); } catch (e) { if (e.statusCode !== 409) throw e; }   // 409: it's there already
      return hub.makeStore(table);
    })().catch((e) => { storeP = null; throw e; });
  }
  return storeP.then((store) => ({ store, env: process.env }));
}
const wrap = (fn) => async (req, ctx) => {
  try { return await fn(req, await deps()); }
  catch (e) { ctx.error(e); return { status: e.statusCode || 500, jsonBody: { ok: false, error: e.statusCode ? e.message : "Something went wrong on the server." } }; }
};

app.http("me", { methods: ["GET"], authLevel: "anonymous", route: "me", handler: wrap(hub.handleMe) });
app.http("config", { methods: ["GET", "PUT"], authLevel: "anonymous", route: "config", handler: wrap(hub.handleConfig) });
app.http("audit", { methods: ["GET"], authLevel: "anonymous", route: "audit", handler: wrap(hub.handleAudit) });

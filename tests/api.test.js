// The server side (api/lib/hub.js): sign-in check, user list, administrator-only settings, change log.
// run: node tests/api.test.js   (no Azure needed: an in-memory table stands in for Table Storage)
"use strict";
const hub = require("../api/lib/hub.js");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 500)); } };

const principal = (email, name = email.split("@")[0]) => Buffer.from(JSON.stringify({
  identityProvider: "aad", userId: "u-" + email, userDetails: email, userRoles: ["anonymous", "authenticated"],
  claims: [{ typ: "preferred_username", val: email }, { typ: "name", val: name }],
})).toString("base64");
const req = (method, email, body) => ({ method, headers: email ? { "x-ms-client-principal": principal(email) } : {}, json: async () => body });

(async () => {
  const table = hub.memoryTable(), store = hub.makeStore(table);
  const env = { ADMIN_EMAILS: "Michael.duPlessis@altron.com", ALLOWED_DOMAINS: "altron.com" };
  const deps = { store, env };
  const ADMIN = "michael.duplessis@altron.com", LERATO = "lerato.m@altron.com", PRATIK = "pratik.bhagwan@altron.com";

  // ---------- who am I ----------
  ok("not signed in: refused", (await hub.handleMe(req("GET"), deps)).status === 401);
  let r = await hub.handleMe(req("GET", ADMIN), deps);
  ok("first administrator (ADMIN_EMAILS) gets in before there are settings", r.status === 200 && r.jsonBody.role === "admin" && r.jsonBody.configured === false, r.jsonBody);
  r = await hub.handleMe(req("GET", LERATO), deps);
  ok("someone not on the user list is refused", r.status === 403 && /not on the Hub's user list/.test(r.jsonBody.why), r.jsonBody);
  r = await hub.handleMe(req("GET", "someone@gmail.com"), deps);
  ok("an account outside the allowed domains is refused", r.status === 403 && /not an allowed account/.test(r.jsonBody.why));

  // ---------- settings ----------
  r = await hub.handleConfig(req("GET", ADMIN), deps);
  ok("no settings on the server yet", r.status === 200 && r.jsonBody.cfg === null);
  const cfg = { people: [{ name: "Michael du Plessis", email: ADMIN, role: "admin" }, { name: "Lerato M", email: LERATO, role: "staff", active: true }, { name: "Pratik Bhagwan", email: PRATIK, team: "Development", active: true }], targets: { updateDays: 3 }, rules: [{ id: "teamsRemind", on: true }] };
  r = await hub.handleConfig(req("PUT", ADMIN, { cfg, what: "Moved this computer's settings to the server" }), deps);
  ok("administrator saves the settings", r.status === 200 && r.jsonBody.ok && r.jsonBody.etag, r.jsonBody);
  const etag1 = r.jsonBody.etag;
  r = await hub.handleMe(req("GET", LERATO), deps);
  ok("a user on the list gets in, as a user", r.status === 200 && r.jsonBody.role === "staff" && r.jsonBody.name === "Lerato M");
  r = await hub.handleMe(req("GET", PRATIK), deps);
  ok("the Development team gets in, with their team", r.status === 200 && r.jsonBody.team === "Development");
  r = await hub.handleConfig(req("GET", LERATO), deps);
  ok("users read the shared settings", r.status === 200 && r.jsonBody.cfg.rules[0].id === "teamsRemind" && r.jsonBody.cfg.updatedBy === "Michael du Plessis");
  r = await hub.handleConfig(req("PUT", LERATO, { cfg: { ...cfg, rules: [] }, etag: etag1 }), deps);
  ok("users can't change the settings", r.status === 403 && /Only the administrator/.test(r.jsonBody.error));
  r = await hub.handleConfig(req("PUT", ADMIN, { cfg: { ...cfg, rules: [] }, etag: 'W/"stale"' }), deps);
  ok("saving over someone else's newer save is refused (412)", r.status === 412, r);
  r = await hub.handleConfig(req("PUT", ADMIN, { cfg: { notSettings: true }, etag: etag1 }), deps);
  ok("something that isn't Hub settings is refused", r.status === 400);
  r = await hub.handleConfig(req("PUT", "michael.duplessis@altron.com", { cfg: { ...cfg, people: cfg.people.map((p) => (p.email === LERATO ? { ...p, role: "admin" } : p)).filter((p) => p.email !== ADMIN) }, etag: etag1 }), { store, env: { ...env, ADMIN_EMAILS: "" } });
  ok("an administrator can't remove their own administrator access by mistake", r.status === 409 && /your own administrator access/.test(r.jsonBody.error), r.jsonBody);

  // switching someone off
  r = await hub.handleConfig(req("PUT", ADMIN, { cfg: { ...cfg, people: cfg.people.map((p) => (p.email === LERATO ? { ...p, active: false } : p)) }, etag: etag1, what: "Lerato switched off" }), deps);
  ok("administrator switches a user off", r.status === 200);
  r = await hub.handleMe(req("GET", LERATO), deps);
  ok("…and they can't get in any more", r.status === 403 && /switched off/.test(r.jsonBody.why));
  r = await hub.handleConfig(req("GET", LERATO), deps);
  ok("…nor read the settings", r.status === 403);

  // a second administrator, made in People & access
  const etag2 = (await hub.handleConfig(req("GET", ADMIN), deps)).jsonBody.etag;
  await hub.handleConfig(req("PUT", ADMIN, { cfg: { ...cfg, people: cfg.people.map((p) => (p.email === LERATO ? { ...p, role: "admin", active: true } : p)) }, etag: etag2 }), deps);
  r = await hub.handleMe(req("GET", LERATO), deps);
  ok("someone marked Administrator in People & access is an administrator", r.status === 200 && r.jsonBody.role === "admin");

  // ---------- change log ----------
  r = await hub.handleAudit(req("GET", PRATIK), deps);
  ok("users can't see the change log", r.status === 403);
  r = await hub.handleAudit(req("GET", ADMIN), deps);
  ok("the administrator sees who changed what, newest first", r.status === 200 && r.jsonBody.entries.length === 3 && r.jsonBody.entries[2].what === "Moved this computer's settings to the server" && r.jsonBody.entries[2].detail === "First save on the server" && /lerato/.test(r.jsonBody.entries[1].detail + r.jsonBody.entries[1].what), r.jsonBody.entries);

  // ---------- big settings ----------
  const big = { ...cfg, allocations: Array.from({ length: 4000 }, (_, i) => ({ caseKey: String(100000 + i), to: LERATO, at: new Date().toISOString(), mode: "auto" })) };
  const e3 = (await hub.handleConfig(req("GET", ADMIN), deps)).jsonBody.etag;
  r = await hub.handleConfig(req("PUT", ADMIN, { cfg: big, etag: e3 }), deps);
  const back = (await hub.handleConfig(req("GET", ADMIN), deps)).jsonBody.cfg;
  ok("large settings are split over several table columns and come back whole", r.status === 200 && back.allocations.length === 4000 && JSON.stringify(back.allocations) === JSON.stringify(big.allocations), r.jsonBody);
  const e4 = (await hub.handleConfig(req("GET", ADMIN), deps)).jsonBody.etag;
  await hub.handleConfig(req("PUT", ADMIN, { cfg, etag: e4 }), deps);
  ok("…and a smaller save afterwards leaves nothing of the bigger one behind", JSON.stringify((await hub.handleConfig(req("GET", ADMIN), deps)).jsonBody.cfg.allocations) === undefined);

  // ---------- the sign-in header ----------
  ok("a broken sign-in header counts as not signed in", hub.principalOf({ headers: { "x-ms-client-principal": "not base64 json" } }) === null);
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

// Shared settings and team data in Boards work items (Stakeholders can't use Repos) (run: node tests/wistore.test.js)
const { JSDOM } = require(require("child_process").execSync("npm root -g").toString().trim() + "/jsdom");
const html = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) pass++; else { fail++; console.log("FAIL", n, info === undefined ? "" : JSON.stringify(info).slice(0, 500)); } };
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
// ---------- a pretend Azure DevOps organisation, shared by every browser below ----------
const ORG = { items: {}, next: 9000, areas: new Set(), calls: [], queries: [] };
function devops(who, { stakeholder = false } = {}) {
  return async (url, o = {}) => {
    const j = (d, status = 200) => ({ ok: status < 400, status, headers: { get: () => "application/json" }, json: async () => d });
    const m = o.method || "GET", body = o.body ? JSON.parse(o.body) : null;
    ORG.calls.push({ who: who.email, m, url });
    if (url.includes("connectionData")) return j({ authenticatedUser: { providerDisplayName: who.name, properties: { Account: { $value: who.email } } } });
    if (/_apis\/git\/repositories\?/.test(url)) return stakeholder ? j({ message: "TF401019: no access" }, 401) : j({ value: [] });
    if (/_apis\/projects\?/.test(url)) return j({ value: [{ name: "Altron HealthTech" }, { name: "Other" }] });
    let mm;
    if ((mm = /classificationnodes\/Areas\/(.+)\?/.exec(url))) { const n = decodeURIComponent(mm[1]); return ORG.areas.has(n) ? j({ name: n }) : j({ message: "TF401019: The area does not exist." }, 400); }
    if (/classificationnodes\/Areas\?/.test(url) && m === "POST") { ORG.areas.add(body.name); return j({ name: body.name }); }
    if (/workitemtypes\/[^/]+\/states/.test(url)) return j({ value: [{ name: "To Do", category: "Proposed" }, { name: "Done", category: "Completed" }, { name: "Removed", category: "Removed" }] });
    if (/workitemtypes\?/.test(url)) return j({ value: [{ name: "Epic" }, { name: "Issue" }, { name: "Task" }] });
    if (url.includes("/wiql")) {
      const q = body.query; ORG.queries.push(q);
      if (!/'aht-support-hub-storage'/.test(q) || /NOT \[System\.Tags\]/.test(q)) return j({ workItems: [] });
      const t = /\[System\.Title\] = '([^']+)'/.exec(q);
      return j({ workItems: Object.values(ORG.items).filter((i) => !t || i.fields["System.Title"] === t[1].replace(/''/g, "'")).map((i) => ({ id: i.id })) });
    }
    if (url.includes("workitemsbatch")) return j({ value: body.ids.filter((id) => ORG.items[id]).map((id) => ({ id, fields: ORG.items[id].fields })) });
    if ((mm = /workitems\/(\d+)\/revisions/.exec(url))) { const it = ORG.items[mm[1]]; const sk = Number((/\$skip=(\d+)/.exec(url) || [])[1] || 0); return j({ value: it.revs.slice(sk, sk + 200) }); }
    const change = (it, ops) => { ops.forEach((op) => { it.fields[op.path.replace("/fields/", "")] = op.value; }); it.rev++; it.fields["System.ChangedBy"] = { displayName: who.name, uniqueName: who.email }; it.fields["System.ChangedDate"] = new Date().toISOString(); it.revs.push({ rev: it.rev, fields: JSON.parse(JSON.stringify(it.fields)) }); };
    if ((mm = /workitems\/\$([^?]+)\?/.exec(url)) && m === "POST") {
      const id = ORG.next++, it = { id, rev: 0, revs: [], fields: { "System.WorkItemType": decodeURIComponent(mm[1]), "System.TeamProject": decodeURIComponent(url.split("/")[3]), "System.State": "To Do", "System.CreatedDate": new Date().toISOString() } };
      ORG.items[id] = it; change(it, body); return j({ id });
    }
    if ((mm = /workitems\/(\d+)\?/.exec(url))) {
      const it = ORG.items[mm[1]]; if (!it) return j({ message: "not found" }, 404);
      if (m === "PATCH") { if (stakeholder && /Support Hub settings/.test(it.fields["System.AreaPath"]) && who.deny) return j({ message: "TF237111: You do not have permission to edit work items in this area." }, 403); change(it, body); return j({ id: it.id }); }
      return j({ id: it.id, rev: it.rev, fields: it.fields });
    }
    return j({ value: [] });
  };
}
function start(who, opt) {
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://michaelduplessis32-app.github.io/support-hub/", beforeParse(w) {
    w.localStorage.setItem("sh.org", JSON.stringify("altron-healthtech")); w.localStorage.setItem("sh.pat", JSON.stringify("tok"));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.confirm = () => true; w.fetch = devops(who, opt);
    if (who.unlocked) require("./_unlock.js")(w, html);
  } });
  return { w: dom.window, d: dom.window.document, E: (x) => dom.window.eval(x) };
}
const vis = (t, v) => { const b = t.d.querySelector(`#sideNav [data-view="${v}"]`); return !!b && !b.hidden; };
const MICHAEL = { name: "Michael du Plessis", email: "michael@altron.com", unlocked: true }, LERATO = { name: "Lerato Mokoena", email: "lerato@altron.com", deny: true }, SAM = { name: "Sam Outsider", email: "sam@altron.com" };
(async () => {
  // ---------- 1. Michael sets it up ----------
  let m = start(MICHAEL);
  await wait(1500);
  ok("before setup: settings only on this computer", m.E("HUB.mode") === "local" && m.E("HUB.role") === "admin");
  m.E('show("access")'); await wait(600);
  ok("setup panel offers Boards work items, with the projects", !!m.d.getElementById("wiSetupBtn") && /Altron HealthTech/.test(m.d.getElementById("wiProj").innerHTML));
  m.E('HUB.draft.people.push({ name: "Lerato Mokoena", email: "lerato@altron.com", role: "staff", active: true, max: 8, products: [], clientTypes: [] })');
  m.d.getElementById("wiProj").value = "Altron HealthTech";
  m.d.getElementById("wiSetupBtn").click(); await wait(2500);
  const cfgItem = Object.values(ORG.items).find((i) => i.fields["System.Title"] === "AHT Support Hub storage: /hub-config.json");
  ok("setup: two areas made", ORG.areas.has("Support Hub settings") && ORG.areas.has("Support Hub data"));
  ok("setup: settings work item in the settings area, tagged, out of sight", cfgItem && cfgItem.fields["System.AreaPath"] === "Altron HealthTech\\Support Hub settings" && cfgItem.fields["System.Tags"] === "aht-support-hub-storage" && cfgItem.fields["System.State"] === "Removed" && cfgItem.fields["System.WorkItemType"] === "Task", cfgItem && cfgItem.fields);
  ok("setup: the settings are readable only as data", /::AHT::[A-Za-z0-9+/=]+::END::/.test(cfgItem.fields["System.Description"]) && /Please don't edit/.test(cfgItem.fields["System.Description"]));
  ok("setup: Michael's Hub now uses shared settings", m.E("HUB.mode") === "shared" && m.E("HUB.src.kind") === "wi" && m.E("HUB.role") === "admin" && m.E("HUB.dataSrc && HUB.dataSrc.area") === "Altron HealthTech\\Support Hub data");
  ok("work lists never include the storage items", ORG.queries.filter((q) => /\[System\.AssignedTo\] = @Me/.test(q)).every((q) => /NOT \[System\.Tags\] CONTAINS 'aht-support-hub-storage'/.test(q)) || !ORG.queries.some((q) => /@Me/.test(q)));

  // ---------- 2. Lerato, a Stakeholder (no Repos) ----------
  let l = start(LERATO, { stakeholder: true });
  await wait(2000);
  ok("Stakeholder: finds the shared settings without Repos", l.E("HUB.mode") === "shared" && l.E("HUB.src.kind") === "wi");
  ok("Stakeholder: every section shown, administrator ones locked", l.E("HUB.role") === "staff" && vis(l, "day") && vis(l, "crmall") && vis(l, "access") && !!l.d.querySelector('#sideNav [data-view="access"] .navlock'));
  l.E(`S.sched.push({ id: "s1", type: "Callback", title: "Call Clover", when: new Date(Date.now() + 3600000).toISOString(), done: false, updatedAt: new Date().toISOString() }); saveSched();`);
  await wait(4000);
  const sItem = Object.values(ORG.items).find((i) => i.fields["System.Title"] === "AHT Support Hub storage: /schedules/lerato@altron.com.json");
  ok("Stakeholder: her schedule is saved in the data area", sItem && sItem.fields["System.AreaPath"] === "Altron HealthTech\\Support Hub data", sItem && sItem.fields);
  // Michael sees it
  m.E('loadOtherSched("lerato@altron.com", true)'); await wait(800);
  ok("administrator: sees Lerato's schedule", m.E('JSON.stringify(HUB.otherSched["lerato@altron.com"].items.map((a) => a.title))') === '["Call Clover"]');

  // ---------- 3. tampering ----------
  const forged = Buffer.from(JSON.stringify({ people: [{ email: "sam@altron.com", name: "Sam", role: "admin", active: true }], owner: "sam@altron.com" })).toString("base64");
  await devops(SAM, {})(`https://dev.azure.com/altron-healthtech/_apis/wit/workitems/${cfgItem.id}?api-version=7.1`, { method: "PATCH", body: JSON.stringify([{ op: "add", path: "/fields/System.Description", value: `<div>::AHT::${forged}::END::</div>` }]) });
  l = start(LERATO, { stakeholder: true });
  await wait(2000);
  ok("tampering: an edit by someone not on the list is ignored", l.E("HUB.mode") === "shared" && l.E('HUB.cfg.people.some((p) => p.email === "lerato@altron.com")') && !l.E('HUB.cfg.people.some((p) => p.email === "sam@altron.com")'));
  m = start(MICHAEL); await wait(1800); m.E('show("access")'); await wait(300);
  ok("tampering: the administrator is told", /isn't on the access list \(Sam Outsider\)/.test(m.d.getElementById("cfgPanel").textContent), m.d.getElementById("cfgPanel").textContent.slice(0, 300));
  // a later change saved in the Hub counts again
  m.E('HUB.draft.people.find((p) => p.email === "lerato@altron.com").max = 12'); m.d.getElementById("acSave").click(); await wait(1500);
  l = start(LERATO, { stakeholder: true }); await wait(2000);
  ok("a change saved in the Hub counts", l.E('HUB.cfg.people.find((p) => p.email === "lerato@altron.com").max') === 12);

  // ---------- 4. someone not on the list ----------
  const s = start(SAM); await wait(2000);
  ok("not on the list: no access", s.E("HUB.role") === null && !s.d.getElementById("denied").hidden);
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();

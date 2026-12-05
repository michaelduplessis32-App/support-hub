/**
 * AHT Support Hub – NetSuite connector (Suitelet, read-only).
 *
 * How it works: the dashboard opens this page in a small window. The page runs under the
 * consultant's OWN NetSuite login and role, reads ONE saved search (set on the deployment) and
 * hands the rows back to the dashboard window with postMessage. It only sends the data to the
 * dashboard address(es) listed on the deployment, so no other website can receive it.
 * If the browser does not allow the hand-back, the page offers the same data as a CSV download,
 * which the dashboard's "Import CRM cases" button reads.
 *
 * It never creates, changes or deletes records, and it logs counts only (POPIA).
 *
 * Version 2 adds:
 *   - an "Internal ID" column, so the Hub can open each case directly in NetSuite;
 *   - a case-history reply (format=json&action=caseHistory&case=<internal id>): the case's
 *     emails (date, author, direction, subject, first 200 characters) and changes to status,
 *     assignee and priority, for the Hub's Insights panel. Only for a case the user's role can see.
 *     The live window answers these requests only from the allowed dashboard address.
 *
 * Deployment parameters:
 *   custscript_aht_shc_search_id – saved search ID, e.g. customsearch_aht_case_alert_ss_4_2_2_2_5
 *   custscript_aht_shc_origins   – dashboard address(es), comma separated,
 *                                  e.g. https://michaelduplessis32-app.github.io
 *
 * URL parameters:
 *   origin  – the dashboard's address (sent by the dashboard; must be in the allowed list)
 *   format  – "csv" to download the rows as a CSV file instead
 *   live    – "1" keeps this window open and sends fresh cases every few minutes (Live mode)
 *   every   – minutes between live updates, 2 to 60 (default 5)
 *   embed   – "1" when the Hub runs the connector in a hidden frame (background updates)
 *   action  – "caseHistory" with format=json and case=<internal id>
 *
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 * @NModuleScope SameAccount
 */
define(['N/search', 'N/runtime', 'N/log', 'N/file', 'N/format'], (search, runtime, log, file, format) => {
  const PARAM_SEARCH_ID = 'custscript_aht_shc_search_id';
  const PARAM_ORIGINS = 'custscript_aht_shc_origins';
  const PAGE_SIZE = 1000;
  const MAX_PAGES = 50;             // up to 50,000 cases per run

  /** Escape text for HTML. */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Allowed dashboard origins from the deployment, normalised (no trailing slash, lower case). */
  const allowedOrigins = () => String(runtime.getCurrentScript().getParameter({ name: PARAM_ORIGINS }) || '')
    .split(/[\s,;]+/).map((o) => o.trim().replace(/\/+$/, '').toLowerCase()).filter((o) => /^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(o));

  /** Read every row of the configured saved search. */
  const readSearch = (searchId) => {
    const s = search.load({ id: String(searchId) });
    const columns = s.columns;
    const paged = s.runPaged({ pageSize: PAGE_SIZE });
    const rows = [];
    const pages = Math.min(paged.pageRanges.length, MAX_PAGES);
    for (let i = 0; i < pages; i++) {
      paged.fetch({ index: i }).data.forEach((r) => {
        rows.push(columns.map((c) => {
          const text = r.getText(c);
          const v = text !== null && text !== undefined && text !== '' ? text : r.getValue(c);
          return v === null || v === undefined ? '' : String(v);
        }).concat([String(r.id)]));                                    // Internal ID, last column
      });
    }
    return { columns: columns.map((c) => c.label || c.name).concat(['Internal ID']), rows, total: paged.count, truncated: paged.pageRanges.length > MAX_PAGES };
  };

  /** NetSuite date text (in the user's format) to ISO; '' when it can't be read. */
  const toIso = (v) => {
    if (!v) return '';
    try { const d = format.parse({ value: v, type: format.Type.DATETIME }); if (d instanceof Date && !isNaN(d)) return d.toISOString(); } catch (e) { /* try as a date */ }
    try { const d = format.parse({ value: v, type: format.Type.DATE }); if (d instanceof Date && !isNaN(d)) return d.toISOString(); } catch (e) { /* give up */ }
    return '';
  };
  const strip = (v) => String(v || '').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

  /** Emails and key changes on one case, newest first. Read-only. */
  const caseHistory = (caseId) => {
    const out = { messages: [], changes: [] };
    const filters = [['internalid', 'anyof', caseId]];
    const msgCols = (withIncoming) => [
      search.createColumn({ name: 'messagedate', join: 'messages', sort: search.Sort.DESC }),
      search.createColumn({ name: 'author', join: 'messages' }),
      search.createColumn({ name: 'subject', join: 'messages' }),
      search.createColumn({ name: 'message', join: 'messages' }),
    ].concat(withIncoming ? [search.createColumn({ name: 'isincoming', join: 'messages' })] : []);
    let res = null, incomingKnown = true;
    try { res = search.create({ type: search.Type.SUPPORT_CASE, filters, columns: msgCols(true) }).run().getRange({ start: 0, end: 50 }); }
    catch (e) {
      incomingKnown = false;
      try { res = search.create({ type: search.Type.SUPPORT_CASE, filters, columns: msgCols(false) }).run().getRange({ start: 0, end: 50 }); }
      catch (e2) { out.error = `emails: ${e2.name}`; }
    }
    (res || []).forEach((r) => {
      const date = r.getValue({ name: 'messagedate', join: 'messages' });
      if (!date) return;
      const inc = incomingKnown ? r.getValue({ name: 'isincoming', join: 'messages' }) : null;
      out.messages.push({
        date: toIso(date), author: r.getText({ name: 'author', join: 'messages' }) || '',
        incoming: inc === null ? null : (inc === true || inc === 'T'),
        subject: r.getValue({ name: 'subject', join: 'messages' }) || '',
        excerpt: strip(r.getValue({ name: 'message', join: 'messages' })).slice(0, 200),
      });
    });
    try {
      search.create({ type: search.Type.SUPPORT_CASE, filters, columns: [
        search.createColumn({ name: 'date', join: 'systemNotes', sort: search.Sort.DESC }),
        search.createColumn({ name: 'field', join: 'systemNotes' }),
        search.createColumn({ name: 'oldvalue', join: 'systemNotes' }),
        search.createColumn({ name: 'newvalue', join: 'systemNotes' }),
        search.createColumn({ name: 'name', join: 'systemNotes' }),
      ] }).run().getRange({ start: 0, end: 100 }).forEach((r) => {
        const field = r.getText({ name: 'field', join: 'systemNotes' }) || r.getValue({ name: 'field', join: 'systemNotes' }) || '';
        if (!/status|assigned|priority|stage/i.test(field)) return;
        out.changes.push({ date: toIso(r.getValue({ name: 'date', join: 'systemNotes' })), field,
          from: r.getValue({ name: 'oldvalue', join: 'systemNotes' }) || '', to: r.getValue({ name: 'newvalue', join: 'systemNotes' }) || '',
          by: r.getText({ name: 'name', join: 'systemNotes' }) || '' });
      });
    } catch (e) { out.error = (out.error ? out.error + '; ' : '') + `changes: ${e.name}`; }
    return out;
  };

  const csvCell = (v) => (/[",\r\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

  const page = (title, body) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>
body{font-family:system-ui,Segoe UI,Arial,sans-serif;margin:0;padding:32px;background:#f5f6f8;color:#1c2330}
.box{max-width:520px;margin:auto;background:#fff;border:1px solid #dde1e8;border-radius:12px;padding:24px}
h1{font-size:18px;margin:0 0 12px} p{line-height:1.5} .err{color:#b42318}
a.btn{display:inline-block;background:#1f5eff;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none}
</style></head><body><div class="box">${body}</div></body></html>`;

  /**
   * @param {Object} context
   * @param {ServerRequest} context.request
   * @param {ServerResponse} context.response
   */
  const onRequest = (context) => {
    const { request, response } = context;
    if (request.method !== 'GET') { response.write(page('Not allowed', '<p class="err">Only GET is supported.</p>')); return; }
    const user = runtime.getCurrentUser();
    // Case history for the Insights panel (JSON, read-only)
    if (String(request.parameters.format || '').toLowerCase() === 'json') {
      response.setHeader({ name: 'Content-Type', value: 'application/json; charset=utf-8' });
      const caseId = String(request.parameters.case || '');
      if (String(request.parameters.action || '') !== 'caseHistory' || !/^\d{1,12}$/.test(caseId)) { response.write(JSON.stringify({ error: 'bad request' })); return; }
      try {
        const h = caseHistory(caseId);
        log.audit({ title: 'AHT Support Hub case history', details: `user ${user.id}: case ${caseId}, ${h.messages.length} emails, ${h.changes.length} changes` });
        response.write(JSON.stringify(h));
      } catch (e) {
        log.error({ title: 'AHT Support Hub case history failed', details: `user ${user.id}: ${e.name}` });
        response.write(JSON.stringify({ error: e.name || 'error' }));
      }
      return;
    }
    try {
      const searchId = runtime.getCurrentScript().getParameter({ name: PARAM_SEARCH_ID });
      if (!searchId) {
        response.write(page('Not set up', '<h1>AHT Support Hub</h1><p class="err">The connector has no saved search ID. Ask the NetSuite administrator to set it on the script deployment\'s Parameters tab.</p>'));
        return;
      }
      const data = readSearch(searchId);
      log.audit({ title: 'AHT Support Hub connector', details: `user ${user.id}: ${data.rows.length} rows from ${searchId}${data.truncated ? ' (truncated)' : ''}` });

      // CSV download
      if (String(request.parameters.format || '').toLowerCase() === 'csv') {
        const csv = [data.columns, ...data.rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
        response.writeFile({ file: file.create({ name: 'AHT Support Hub cases.csv', fileType: file.Type.CSV, contents: '﻿' + csv }), isInline: false });
        return;
      }

      // Hand the rows back to the dashboard window – only to an allowed dashboard address
      const origin = String(request.parameters.origin || '').replace(/\/+$/, '').toLowerCase();
      const allowed = allowedOrigins();
      const baseQuery = Object.entries(request.parameters).filter(([k]) => /^(script|deploy|compid)$/i.test(k)).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
      const csvUrl = `${request.url.split('?')[0]}?${baseQuery}&format=csv`;
      const download = `<p>You can also download the cases and use <b>Import CRM cases</b> in the dashboard:</p><p><a class="btn" href="${esc(csvUrl)}">Download cases (CSV)</a></p>`;
      if (!origin || !allowed.includes(origin)) {
        response.write(page('AHT Support Hub', `<h1>AHT Support Hub</h1><p>${data.rows.length} cases are ready.</p>
          <p>This dashboard address isn't on the connector's allowed list${origin ? ` (<b>${esc(origin)}</b>)` : ''}, so the cases can't be sent to it directly.</p>${download}`));
        return;
      }
      const live = String(request.parameters.live || '') === '1';
      const embed = String(request.parameters.embed || '') === '1';
      if (embed) {
        // let only the allowed dashboard address show this page in a hidden frame (NetSuite may still refuse)
        try { response.setHeader({ name: 'Content-Security-Policy', value: `frame-ancestors ${origin}` }); } catch (e) { /* header not allowed: the Hub falls back to a small window */ }
      }
      const everyMin = Math.min(60, Math.max(2, parseInt(String(request.parameters.every || '5'), 10) || 5));
      const payload = { source: 'aht-support-hub', version: 2, live, embed, everyMin, fetchedAt: new Date().toISOString(), user: user.name, searchId: String(searchId),
        columns: data.columns, rows: data.rows, total: data.total, truncated: data.truncated };
      const json = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
      response.write(page('AHT Support Hub', `<h1>AHT Support Hub</h1><p id="msg">Sending ${data.rows.length} cases to the dashboard…</p><div id="dl" hidden>${download}</div>
<script>
(function () {
  var data = ${json};
  var target = ${JSON.stringify(origin)};
  var base = ${JSON.stringify(baseQuery)};
  var msg = document.getElementById('msg');
  // Case-history requests from the dashboard (only from the allowed address)
  window.addEventListener('message', function (ev) {
    if (ev.origin !== target) return;
    var m = ev.data;
    if (!m || m.source !== 'aht-support-hub-dashboard' || m.type !== 'request' || m.action !== 'caseHistory') return;
    var id = String((m.params && m.params.caseId) || '');
    var reply = function (o) { o.source = 'aht-support-hub'; o.type = 'response'; o.reqId = m.reqId; ev.source.postMessage(o, target); };
    if (!/^[0-9]{1,12}$/.test(id)) { reply({ error: 'bad case id' }); return; }
    fetch(location.pathname + '?' + base + '&format=json&action=caseHistory&case=' + id, { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) { reply({ data: d }); })
      .catch(function () { reply({ error: 'NetSuite request failed' }); });
  });
  var host = data.embed ? (window.parent !== window ? window.parent : null) : window.opener;
  if (host && !host.closed) {
    try {
      host.postMessage(data, target);
      if (data.live) {
        var next = new Date(Date.now() + data.everyMin * 60000);
        msg.innerHTML = '<b>Live.</b> ' + data.rows.length + ' cases sent to the dashboard at ' + new Date().toLocaleTimeString() +
          '. Next update at ' + next.toLocaleTimeString() + '.<br><br>Keep this window open (you can minimise it). Close it to stop live updates.';
        document.title = 'AHT Support Hub – Live';
        setTimeout(function () {
          if (host && !host.closed) location.reload();                          // reads the saved search again
          else if (!data.embed) window.close();                                 // dashboard closed: stop
        }, data.everyMin * 60000);
      } else {
        msg.textContent = 'Done. ' + data.rows.length + ' cases were sent to the dashboard. This window will close.';
        setTimeout(function () { window.close(); }, 1500);
      }
      return;
    } catch (e) { /* fall through to the download */ }
  }
  msg.textContent = 'The cases could not be sent to the dashboard window automatically.';
  document.getElementById('dl').hidden = false;
})();
</script>`));
    } catch (e) {
      log.error({ title: 'AHT Support Hub connector failed', details: `user ${user.id}: ${e.name}: ${e.message}` });
      response.write(page('AHT Support Hub', `<h1>AHT Support Hub</h1><p class="err">The saved search couldn't be read with your NetSuite role.</p>
        <p>Ask the NetSuite administrator to check that your role can see the saved search and support cases. (${esc(e.name || 'Error')})</p>`));
    }
  };

  return { onRequest };
});

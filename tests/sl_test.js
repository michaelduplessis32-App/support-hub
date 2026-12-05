// Unit test for the Suitelet with fake N/ modules
const src = require('fs').readFileSync(__dirname + '/../netsuite/aht_support_hub_connector_sl.js', 'utf8');
let results = []; const check = (n, ok, i) => results.push([ok ? 'PASS' : 'FAIL', n, i || '']);
function load(params, searchImpl) {
  let mod; const define = (deps, f) => { mod = f(...deps.map((d) => ({
    'N/search': searchImpl, 'N/log': { audit: () => {}, error: () => {} },
    'N/runtime': { getCurrentScript: () => ({ getParameter: ({ name }) => params[name] }), getCurrentUser: () => ({ id: 7, name: 'Michael du Plessis' }) },
    'N/file': { Type: { CSV: 'CSV' }, create: (o) => o },
    'N/format': { Type: { DATETIME: 'dt', DATE: 'd' }, parse: ({ value }) => new Date(value) },
  }[d]))); };
  new Function('define', src)(define); return mod;
}
const cols = [{ label: 'Number' }, { label: 'Status' }, { label: 'Company' }, { label: 'DevOps Number' }, { label: 'Product' }];
const data = [['10500', 'In Progress', 'NWU', '2001', 'Finance Cloud'], ['10501', 'Closed', 'UJ <script>', '', 'Payroll']];
const fakeSearch = { load: () => ({ columns: cols, runPaged: () => ({ count: 2, pageRanges: [0], fetch: () => ({ data: data.map((r, i) => ({ id: i, getText: (c) => null, getValue: (c) => r[cols.indexOf(c)] })) }) }) }) };
const run = (params, q) => { let out = '', f = null; load(params, fakeSearch).onRequest({ request: { method: 'GET', url: 'https://8589638.app.netsuite.com/app/site/hosting/scriptlet.nl?script=1&deploy=1', parameters: { script: '1', deploy: '1', ...q } }, response: { write: (h) => (out += h), writeFile: (o) => (f = o) } }); return { out, f }; };
const P = { custscript_aht_shc_search_id: 'customsearch_x', custscript_aht_shc_origins: 'https://michaelduplessis32-app.github.io/' };
let r = run(P, { origin: 'https://michaelduplessis32-app.github.io' });
check('Allowed origin: posts data to that origin only', /postMessage\(data, target\)/.test(r.out) && r.out.includes('var target = "https://michaelduplessis32-app.github.io"'));
check('Data embedded safely (no raw <script> from data)', !r.out.includes('UJ <script>') && r.out.includes('UJ \\u003cscript>'));
check('Two rows, columns kept, Internal ID added', r.out.includes('"rows":[["10500","In Progress","NWU","2001","Finance Cloud","0"]') && r.out.includes('"Internal ID"'));
check('Live window answers case-history requests only from the dashboard address', /ev.origin !== target/.test(r.out) && /action=caseHistory/.test(r.out));
r = run(P, { origin: 'https://evil.example.com' });
check('Other origin: no data sent, download offered', !/postMessage/.test(r.out) && /Download cases \(CSV\)/.test(r.out) && !r.out.includes('10500'));
r = run(P, {});
check('No origin (dashboard opened as a file): download offered', /Download cases \(CSV\)/.test(r.out) && /format=csv/.test(r.out));
r = run(P, { format: 'csv' });
check('CSV download', r.f && r.f.file.contents.includes('Number,Status,Company,DevOps Number,Product') && r.f.file.contents.includes('10501,Closed,UJ <script>,,Payroll'));
r = run({}, {});
check('Missing saved search ID explained', /no saved search ID/.test(r.out));
r = (() => { let out = ''; load(P, { load: () => { const e = new Error('no access'); e.name = 'INSUFFICIENT_PERMISSION'; throw e; } }).onRequest({ request: { method: 'GET', url: 'x', parameters: {} }, response: { write: (h) => (out += h) } }); return { out }; })();
check('Permission error explained', /couldn't be read with your NetSuite role/.test(r.out) && /INSUFFICIENT_PERMISSION/.test(r.out));
r = run(P, { origin: 'https://michaelduplessis32-app.github.io', live: '1', every: '1' });
check('Live mode: window stays open and reloads (minimum 2 minutes)', r.out.includes('"live":true') && r.out.includes('"everyMin":2') && /location.reload\(\)/.test(r.out));
// hidden-frame mode
{ let out = '', hdrs = []; load(P, fakeSearch).onRequest({ request: { method: 'GET', url: 'https://8589638.app.netsuite.com/app/site/hosting/scriptlet.nl?script=1&deploy=1', parameters: { script: '1', deploy: '1', origin: 'https://michaelduplessis32-app.github.io', live: '1', every: '2', embed: '1' } }, response: { write: (h) => (out += h), setHeader: (h) => hdrs.push(h) } });
  check('Hidden-frame mode: posts to the Hub page, allows only the Hub to frame it', out.includes('"embed":true') && /window.parent/.test(out) && hdrs.some((h) => h.name === 'Content-Security-Policy' && h.value === 'frame-ancestors https://michaelduplessis32-app.github.io')); }
// case history (JSON)
const histSearch = { ...fakeSearch, Type: { SUPPORT_CASE: 'supportcase' }, Sort: { DESC: 'DESC' }, createColumn: (o) => o,
  create: (o) => ({ run: () => ({ getRange: () => o.columns[0].join === 'messages'
    ? [{ getValue: (c) => ({ messagedate: '2026-12-04T08:00:00Z', subject: 'Any news?', message: '<p>Our month-end is <b>Friday</b></p>', isincoming: true }[c.name]), getText: (c) => (c.name === 'author' ? 'Client A' : '') }]
    : [{ getValue: (c) => ({ date: '2026-12-01T09:00:00Z', oldvalue: 'Not Started', newvalue: 'In Progress' }[c.name]), getText: (c) => ({ field: 'Status', name: 'Lerato M.' }[c.name] || '') },
       { getValue: (c) => ({ date: '2026-12-01T09:00:00Z', oldvalue: 'a', newvalue: 'b' }[c.name]), getText: (c) => ({ field: 'Memo', name: 'X' }[c.name] || '') }] }) }) };
const runH = (q) => { let out = '', hdr = null; load(P, histSearch).onRequest({ request: { method: 'GET', url: 'x', parameters: { script: '1', deploy: '1', ...q } }, response: { write: (h) => (out += h), setHeader: (h) => (hdr = h) } }); return { out, hdr }; };
let h = runH({ format: 'json', action: 'caseHistory', case: '12345' });
let hj = JSON.parse(h.out);
check('Case history: JSON reply', /application\/json/.test(h.hdr.value) && hj.messages.length === 1 && hj.messages[0].incoming === true && hj.messages[0].excerpt === 'Our month-end is Friday');
check('Case history: only status/assignee/priority changes', hj.changes.length === 1 && hj.changes[0].field === 'Status' && hj.changes[0].to === 'In Progress');
h = runH({ format: 'json', action: 'caseHistory', case: '12 OR 1=1' });
check('Case history: rejects a bad case id', JSON.parse(h.out).error === 'bad request');
results.forEach((x) => console.log(x.join('  '))); console.log(results.filter((x) => x[0] === 'PASS').length + '/' + results.length + ' passed');

// Connector version 7: the Hub's Schedule kept as NetSuite events (schedList / schedSave / schedCancel). Fake N/ modules.
const src = require('fs').readFileSync(__dirname + '/../netsuite/aht_support_hub_connector_sl.js', 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) pass++; else { fail++; console.log('FAIL', n, i === undefined ? '' : JSON.stringify(i)); } };

function world() {
  const calls = { saved: [], submit: [], searches: [] };
  const events = {
    '501': { message: 'Promised before lunch\n\n[AHT-Hub:a1|Callback|10440|2201|0|Hopelands]', title: 'Call back Hopelands', startdate: '10/12/2026', starttime: '9:30 am', organizer: '42', status: 'CONFIRMED', lastmodifieddate: '2026-12-09T08:00:00Z' },
    '502': { message: '[AHT-Hub:a2|Meeting|||1|]', title: 'Weekly check-in', startdate: '11/12/2026', starttime: '2:00 pm', organizer: '42', status: 'CONFIRMED' },
    '503': { message: '[AHT-Hub:a3|Callback|||0|]', title: 'Gone', startdate: '11/12/2026', starttime: '10:00', organizer: '43', status: 'CANCELLED' },
    '504': { message: 'Just a NetSuite meeting', title: 'Not from the Hub', startdate: '11/12/2026', starttime: '10:00', organizer: '42', status: 'CONFIRMED' },
  };
  const emps = { 'johan@aht.co.za': { id: 42, name: 'Johan V' }, 'ayesha@aht.co.za': { id: 43, name: 'Ayesha K' } };
  const fakeRec = (type, id) => {
    const vals = id ? { message: events[id].message } : {}, txt = {};
    return { vals, txt, getValue: ({ fieldId }) => vals[fieldId], setValue: ({ fieldId, value }) => { vals[fieldId] = value; }, setText: ({ fieldId, text }) => { txt[fieldId] = text; },
      save: () => { calls.saved.push({ type, id, vals: { ...vals }, txt: { ...txt } }); return id || 777; } };
  };
  const rows = (list) => ({ run: () => ({ getRange: () => list, each: (f) => { for (const r of list) if (!f(r)) break; } }) });
  const search = {
    Type: { SUPPORT_CASE: 'supportcase', EMPLOYEE: 'employee', CALENDAR_EVENT: 'calendarevent', TASK: 'task' }, Sort: { DESC: 'DESC' }, createColumn: (o) => o,
    lookupFields: ({ type, id }) => (type === 'calendarevent' ? { message: events[id] ? events[id].message : '' } : {}),
    create: (o) => {
      calls.searches.push(o);
      if (o.type === 'employee') { const em = o.filters[0][2]; const e = emps[em]; return rows(e ? [{ id: e.id, getValue: (c) => ({ entityid: e.name }[c]) }] : []); }
      if (o.type === 'calendarevent') {
        const ids = o.filters[0][2].map(String), hasMark = JSON.stringify(o.filters).includes('[AHT-Hub:');
        return rows(Object.entries(events).filter(([, e]) => ids.includes(e.organizer) && (!hasMark || e.message.includes('[AHT-Hub:')))
          .map(([id, e]) => ({ id, getValue: (c) => e[c], getText: (c) => e[c] })));
      }
      return rows([]);
    },
  };
  const N = {
    'N/search': search, 'N/log': { audit: () => {}, error: () => {} },
    'N/runtime': { getCurrentScript: () => ({ getParameter: () => '' }), getCurrentUser: () => ({ id: 7, name: 'Michael' }) },
    'N/file': { Type: {} },
    'N/format': { Type: { DATETIME: 'dt', DATE: 'd', TIMEOFDAY: 'tod' },
      parse: ({ value, type }) => { if (type === 'd') { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value); if (m) return new Date(+m[3], +m[2] - 1, +m[1]); } const d = new Date(value); if (isNaN(d)) throw new Error('bad'); return d; },
      format: ({ value, type }) => (type === 'tod' ? `${value.getHours() % 12 || 12}:${String(value.getMinutes()).padStart(2, '0')} ${value.getHours() < 12 ? 'am' : 'pm'}` : `${value.getDate()}/${value.getMonth() + 1}/${value.getFullYear()}`) },
    'N/record': { Type: { SUPPORT_CASE: 'supportcase', CALENDAR_EVENT: 'calendarevent', TASK: 'task' }, load: ({ type, id }) => fakeRec(type, id), create: ({ type }) => fakeRec(type), submitFields: (o) => calls.submit.push(o) },
    'N/email': { send: () => {} },
    'N/cache': { Scope: { PRIVATE: 'P' }, getCache: () => { const s = {}; return { get: ({ key }) => s[key] || null, put: ({ key, value }) => { s[key] = value; } }; } },
    'N/url': { HostType: { APPLICATION: 'APP' }, resolveDomain: () => 'x.app.netsuite.com' },
    'N/encode': { Encoding: {}, convert: ({ string }) => string },
  };
  let mod; new Function('define', src)((deps, f) => { mod = f(...deps.map((d) => N[d])); });
  const post = (action, p) => { let out = ''; mod.onRequest({ request: { method: 'POST', headers: { 'X-AHT-Hub': '1' }, body: JSON.stringify({ action, params: p, reqId: 'r' + Math.random() }), parameters: {} }, response: { write: (h) => (out += h), setHeader: () => {} } }); return JSON.parse(out); };
  return { post, calls };
}

let w = world();
const l = w.post('schedList', { emails: ['johan@aht.co.za', 'AYESHA@aht.co.za', 'nobody@aht.co.za', 'bad'], from: '2026-12-01', to: '2026-12-31' }).data;
ok('list: per person, unknown person said so', l && l.people['johan@aht.co.za'].found && !l.people['nobody@aht.co.za'].found && !l.people.bad, l);
const j = l.people['johan@aht.co.za'].items;
ok('list: only Hub arrangements', j.length === 2 && !j.some((x) => x.title === 'Not from the Hub'), j);
ok('list: details read back from the event', j[0].id === 'a1' && j[0].type === 'Callback' && j[0].caseKey === '10440' && j[0].devopsId === '2201' && j[0].client === 'Hopelands' && j[0].notes === 'Promised before lunch' && j[0].nsId === '501', j[0]);
ok('list: date and time in the Hub\'s format', j[0].date === '2026-12-10' && j[0].time === '09:30' && j[1].time === '14:00' && j[1].done === true, j);
ok('list: cancelled ones come back as cancelled', l.people['ayesha@aht.co.za'].items[0].cancelled === true && l.people['ayesha@aht.co.za'].items[0].id === 'a3');
ok('list: one events search for everyone', w.calls.searches.filter((s) => s.type === 'calendarevent').length === 1);
ok('list: a year at most', /at most about a year/.test(w.post('schedList', { emails: ['johan@aht.co.za'], from: '2026-01-01', to: '2027-12-31' }).error || ''));

w = world();
const s1 = w.post('schedSave', { email: 'johan@aht.co.za', item: { id: 'a9', type: 'Follow-up', title: 'Check the fix [urgent]', date: '2026-12-14', time: '15:45', notes: 'Ask Thandi', caseKey: '10440', devopsId: '2201', client: 'Hope|lands', caseId: '9100', done: false } });
const sv = w.calls.saved[0];
ok('save: new event for the person', s1.data && s1.data.nsId === '777' && sv.vals.organizer === '42' && sv.vals.supportcase === '9100', [s1, sv]);
ok('save: date and times in the user\'s formats', sv.txt.startdate === '14/12/2026' && sv.txt.starttime === '3:45 pm' && sv.txt.endtime === '4:00 pm', sv.txt);
ok('save: Hub details at the end of the message, cleaned', sv.vals.message.endsWith('[AHT-Hub:a9|Follow-up|10440|2201|0|Hope lands]') && sv.vals.message.startsWith('Ask Thandi') && sv.vals.title === 'Check the fix  urgent', sv.vals);
ok('save: public and confirmed', sv.vals.accesslevel === 'PUBLIC' && sv.vals.status === 'CONFIRMED');
const s2 = w.post('schedSave', { email: 'johan@aht.co.za', item: { id: 'a1', nsId: '501', type: 'Callback', title: 'Call back', date: '2026-12-10', time: '10:00', done: true } });
ok('save: update an existing one, done kept', s2.data && w.calls.saved[1].id === '501' && /\|1\|\]$/.test(w.calls.saved[1].vals.message), w.calls.saved[1]);
ok('save: refuses another event', /isn't this Hub arrangement/.test(w.post('schedSave', { email: 'johan@aht.co.za', item: { id: 'a1', nsId: '504', title: 'x', date: '2026-12-10', time: '10:00' } }).error || ''));
ok('save: unknown employee', /No active NetSuite employee/.test(w.post('schedSave', { email: 'x@y.co', item: { id: 'a1', title: 'x', date: '2026-12-10', time: '10:00' } }).error || ''));
ok('save: bad time refused', /valid time/.test(w.post('schedSave', { email: 'johan@aht.co.za', item: { id: 'a1', title: 'x', date: '2026-12-10', time: '9' } }).error || ''));
const c1 = w.post('schedCancel', { nsId: '501', id: 'a1' });
ok('cancel: set to Cancelled, nothing deleted', c1.data && w.calls.submit[0].values.status === 'CANCELLED' && w.calls.submit[0].id === '501', [c1, w.calls.submit]);
ok('cancel: only the Hub\'s own arrangement', /isn't this Hub arrangement/.test(w.post('schedCancel', { nsId: '504', id: 'a1' }).error || '') && /isn't this Hub arrangement/.test(w.post('schedCancel', { nsId: '501', id: 'zz' }).error || ''));
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);

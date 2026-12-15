// Unit tests for the connector's version 3 actions (Case workspace), with fake N/ modules.
const src = require('fs').readFileSync(__dirname + '/../netsuite/aht_support_hub_connector_sl.js', 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) pass++; else { fail++; console.log('FAIL', n, i === undefined ? '' : JSON.stringify(i)); } };

function world(params = {}) {
  const calls = { submit: [], created: [], email: [], cache: {}, audit: [], errors: [] };
  const caseFields = { custevent_sec_chk: false, custevent_subcat_old: '', casenumber: '10440', title: 'Invoice export missing tax line', status: '2', priority: '1', company: '55', contact: '77', email: 'case@client.co.za', phone: '011', assigned: '7', createddate: '2026-12-01T08:00:00Z', lastmodifieddate: '2026-12-05T08:00:00Z', custevent_devops_nr: '2201', custevent_other: 'x', custevent_subcat: '31' };
  const texts = { status: 'In Progress', priority: 'High', company: 'Hopelands', contact: 'Thandi N', assigned: 'Lerato M' };
  const ESC_PEOPLE = [{ id: '501', name: 'Dealer Support', email: 'dealer@aht.co.za' }, { id: '502', name: 'Development', email: 'dev@aht.co.za' }, { id: '503', name: 'Finance', email: 'fin@aht.co.za' }];
  const escLines = (params.esc || ['501']).map((id) => ({ ...ESC_PEOPLE.find((x) => x.id === id) }));
  if (params.aht) { Object.assign(caseFields, { category: '3', custevent_aht_cat: '12', custevent_aht_subcat: '44' }); Object.assign(texts, { category: 'System issue - Customer environment', custevent_aht_cat: 'Clinical - HCR', custevent_aht_subcat: 'Reports' }); }
  const fakeRec = (type) => {
    const vals = {}, txt = {};
    return {
      type, vals, txt,
      getValue: ({ fieldId }) => (type === 'supportcase' ? caseFields[fieldId] : vals[fieldId]),
      getText: ({ fieldId }) => texts[fieldId] || '',
      setValue: ({ fieldId, value }) => { if (params.failField === fieldId) throw Object.assign(new Error('no field'), { name: 'INVALID_FLD' }); vals[fieldId] = value; },
      setText: ({ fieldId, text }) => { txt[fieldId] = text; },
      getFields: () => (type === 'customer' ? ['custentity_region', 'custentity_aht_practice_no'] : Object.keys(caseFields)),
      getField: ({ fieldId }) => (type === 'customer' ? { custentity_region: { label: 'Region' }, custentity_aht_practice_no: { label: 'AHT PRACTICE NO' } }[fieldId] : 0) || ({ custevent_devops_nr: { label: 'DevOps Number' }, custevent_other: { label: 'Other', isMandatory: true }, custevent_sec_chk: { label: 'AHT | Security Checked', type: 'select', getSelectOptions: () => [{ value: '1', text: 'Yes' }, { value: '2', text: 'No' }] }, custevent_subcat_old: { label: 'Sub Category (old)', isMandatory: true, getSelectOptions: () => [] }, custevent_subcat: { label: 'Sub Category', getSelectOptions: () => [{ value: '31', text: 'Exports' }] }, custevent_aht_cat: { label: 'AHT|Category', getSelectOptions: () => [{ value: '11', text: 'Billing' }, { value: '12', text: 'Clinical - HCR' }] }, custevent_aht_subcat: { label: 'AHT|Sub-Category', getSelectOptions: () => [{ value: '44', text: 'Reports' }] }, category: { label: 'Category', getSelectOptions: () => [{ value: '3', text: 'Software issue' }, { value: '4', text: 'Data fix' }] }, status: { label: 'Status', isMandatory: true, getSelectOptions: () => [{ value: '1', text: 'Not Started' }, { value: '2', text: 'In Progress' }, { value: '4', text: 'Escalated' }, { value: '5', text: 'Closed' }] }, priority: { label: 'Priority', getSelectOptions: () => [{ value: '1', text: 'High' }, { value: '4', text: '4 - Low' }] } }[fieldId] || null),
      // the case's Escalate To list
      esc: escLines, cur: null,
      getLineCount: ({ sublistId }) => (sublistId === 'escalateto' && type === 'supportcase' ? escLines.length : 0),
      getSublistValue: ({ fieldId, line }) => (escLines[line] || {})[fieldId === 'escalatee' ? 'id' : fieldId],
      getSublistText: ({ fieldId, line }) => (fieldId === 'escalatee' ? (escLines[line] || {}).name : ''),
      selectNewLine: function () { this.cur = {}; },
      cancelLine: function () { this.cur = null; },
      getCurrentSublistField: () => ({ getSelectOptions: () => ESC_PEOPLE.map((x) => ({ value: x.id, text: x.name })) }),
      setCurrentSublistValue: function ({ value }) { this.cur.id = value; },
      commitLine: function () { const x = ESC_PEOPLE.find((y) => y.id === this.cur.id) || { id: this.cur.id, name: '?' }; escLines.push({ ...x }); this.cur = null; },
      removeLine: ({ line }) => { escLines.splice(line, 1); },
      save: (o) => { if (type === 'supportcase' && vals.status && !calls.keepStatus) calls.caseStatus = vals.status; calls.created.push({ type, vals: { ...vals }, txt: { ...txt }, o }); return 901; },
    };
  };
  const rows = (list) => ({ run: () => ({ getRange: () => list, each: (fn) => { for (const r of list) if (fn(r) === false) break; } }) });
  const msgRow = (id, inc) => ({ getValue: (c) => ({ messagedate: '2026-12-04T08:00:00Z', internalid: id, authoremail: 'thandi@client.co.za', recipientemail: 'lerato@aht.co.za', subject: 'Any news?', message: '<p>Hi,</p><p>Our month-end is <b>Friday</b>.<br>Thanks</p><script>x</script>', isincoming: inc ? 'T' : 'F', cc: '' }[c.name]), getText: (c) => (c.name === 'author' ? 'Thandi N' : '') });
  const search = {
    Type: { SUPPORT_CASE: 'supportcase', MESSAGE: 'message', TASK: 'task', TIME_BILL: 'timebill', CONTACT: 'contact', EMPLOYEE: 'employee', CUSTOMER: 'customer' }, Sort: { DESC: 'DESC' },
    createColumn: (o) => o,
    lookupFields: ({ type, columns }) => (type === 'supportcase' && columns && columns[0] === 'status' ? { status: [{ value: calls.caseStatus || '2', text: { 1: 'Not Started', 2: 'In Progress', 5: 'Closed' }[calls.caseStatus || '2'] }] } : type === 'contact' ? { email: 'thandi@client.co.za' } : type === 'customer' ? { email: 'accounts@client.co.za', custentity_aht_practice_no: '0123456' } : type === 'employee' ? { entityid: 'AHT Support', email: 'support@aht.co.za' } : { company: [{ value: '55', text: 'Hopelands' }] }),
    load: () => { throw new Error('not used'); },
    create: (o) => {
      const join = o.columns[0] && o.columns[0].join;
      if (o.type === 'supportcase' && join === 'systemNotes') { calls.sysNotes = o; const N = (f, by, byId, nv, d) => ({ getText: (c) => ({ field: f, name: by }[c.name]), getValue: (c) => ({ field: f, name: byId, newvalue: nv, date: d }[c.name]) });
        return rows([N('Status', 'Lerato M', '7', 'In Progress', '15/12/2026 9:10 am'), N('Assigned To', 'Michael du Plessis', '3', 'Johan V', '15/12/2026 9:00 am'), N('Assigned To', 'Lerato M', '7', 'Lerato M', '14/12/2026 8:00 am')]); }
      if (o.type === 'supportcase' && join === 'messages') return rows([msgRow('m1', true), msgRow('m1', true), msgRow('m2', false)]);
      if (o.type === 'supportcase' && join === 'file') return rows([{ getValue: (c) => ({ internalid: 'f9', name: 'screenshot.png', documentsize: '120', created: '2026-12-03T08:00:00Z' }[c.name]) }]);
      if (o.type === 'message') return rows([{ getValue: (c) => (typeof c === 'string' ? 'm1' : { internalid: 'f7', name: 'export.csv', documentsize: '3' }[c.name]) }]);
      if (o.type === 'task') { if (JSON.stringify(o.filters).includes('case.internalid')) throw Object.assign(new Error('bad filter'), { name: 'SSS_INVALID_SRCH_FILTER' });
        return rows([{ getValue: (c) => ({ internalid: 't1', title: 'Call client', status: 'NOTSTART', duedate: '2026-12-08', message: '<p>Ask about month-end</p>' }[c.name || c]), getText: (c) => ({ status: 'Not Started', assigned: 'Lerato M', priority: 'Medium' }[c.name || c] || '') }]); }
      if (o.type === 'employee') { if (calls.empNoAccess) throw Object.assign(new Error('You cannot perform this search because you do not have permission to access employee data.'), { name: 'INSUFFICIENT_PERMISSION' }); calls.empSearch = o.filters; return rows(JSON.stringify(o.filters).includes('johan@aht.co.za') ? [{ id: 42, getValue: (c) => ({ entityid: 'Johan V' }[c]) }] : []); }
      if (o.type === 'contact') return rows([{ getValue: (c) => ({ entityid: 'Thandi Nkosi', firstname: 'Thandi', lastname: 'Nkosi', email: 'thandi@client.co.za', title: 'Finance' }[c]) }, { getValue: (c) => ({ entityid: 'Sam B', firstname: 'Sam', lastname: 'Botha', email: 'sam@client.co.za', title: '' }[c]) }]);
      if (o.type === 'customer') { calls.custSearch = o.filters; return rows([{ id: 56, getValue: (c) => ({ entityid: 'C2087', companyname: 'Clover Industries', phone: '012', email: '', custentity_practice: '0456789' }[c]), getText: () => '' }]); }
      if (o.type === 'supportcase' && o.columns.includes('email')) return rows([{ id: 101, getValue: (c) => ({ email: 'pieter@isuzu.co.za' }[c]) }, { id: 102, getValue: () => '' }]);
      if (o.type === 'supportcase' && (o.columns.includes('incomingmessage') || o.columns.includes('message'))) return rows([{ id: 101, getValue: () => 'Hi, printer broken. From pieter@isuzu.co.za' }, { id: 102, getValue: () => 'Login fails' }]);
      if (o.type === 'timebill' && JSON.stringify(o.filters).includes('within')) { calls.timeFilters = o.filters; const R = (emp, name, mail, h) => ({ getValue: (c) => (typeof c === 'object' && c.join === 'employee' ? mail : { employee: emp, hours: h }[c.name || c]), getText: () => name });
        return rows([R('7', 'Lerato M', 'lerato@aht.co.za', '1:30'), R('7', 'Lerato M', 'lerato@aht.co.za', '0:45'), R('8', 'Johan V', 'johan@aht.co.za', '2.5')]); }
      if (o.type === 'timebill') return rows([{ getValue: (c) => ({ date: '2026-12-04', hours: '1:30', memo: 'Investigated' }[c.name || c]), getText: (c) => ((c.name || c) === 'employee' ? 'Lerato M' : '') }]);
      return rows([]);
    },
  };
  const store = {};
  const N = {
    'N/search': search,
    'N/log': { audit: (o) => calls.audit.push(o), error: (o) => calls.errors.push(o) },
    'N/runtime': { getCurrentScript: () => ({ getParameter: ({ name }) => params[name] }), getCurrentUser: () => ({ id: 7, name: 'Lerato M', email: 'lerato@aht.co.za' }) },
    'N/file': { Type: { CSV: 'CSV', PDF: 'PDF', PNGIMAGE: 'PNGIMAGE', MISCBINARY: 'MISCBINARY', PLAINTEXT: 'PLAINTEXT' }, create: (o) => ({ ...o, save: () => { calls.created.push({ ...o }); return 555; } }),
      load: ({ id }) => (id === '666' ? { size: 9e6, name: 'big.zip', fileType: 'ZIP' } : { size: 1200, name: 'screenshot.png', fileType: 'PNGIMAGE', url: '/core/media/media.nl?id=' + id + '&c=1234&h=abc', getContents: () => 'iVBORw0KGgo=' }) },
    'N/format': { Type: { DATETIME: 'dt', DATE: 'd' }, parse: ({ value }) => new Date(value), format: ({ value }) => `${value.getDate()}/${value.getMonth() + 1}/${value.getFullYear()}` },
    'N/record': { Type: { SUPPORT_CASE: 'supportcase', TASK: 'task', TIME_BILL: 'timebill', CONTACT: 'contact', CUSTOMER: 'customer' }, load: ({ type, id }) => { if (id === '999') throw Object.assign(new Error('You do not have permission'), { name: 'INSUFFICIENT_PERMISSION' }); return fakeRec(type); },
      create: ({ type }) => fakeRec(type), submitFields: (o) => { calls.submit.push(o); if (o.type === 'supportcase' && o.values.status && !calls.keepStatus && !calls.keepSubmit) calls.caseStatus = o.values.status; } },
    'N/email': { send: (o) => calls.email.push(o) },
    'N/cache': { Scope: { PRIVATE: 'P' }, getCache: () => ({ get: ({ key }) => store[key] || null, put: ({ key, value }) => { store[key] = value; } }) },
    'N/url': { HostType: { APPLICATION: 'APP' }, resolveDomain: () => '1234.app.netsuite.com' },
    'N/encode': { Encoding: { BASE_64: 'b64', UTF_8: 'u8' }, convert: ({ string, outputEncoding }) => (outputEncoding === 'u8' ? Buffer.from(string, 'base64').toString('utf8') : Buffer.from(string, 'utf8').toString('base64')) },
  };
  let mod; new Function('define', src)((deps, f) => { mod = f(...deps.map((d) => N[d])); });
  const post = (action, p, reqId = 'r' + Math.random(), headers = { 'X-AHT-Hub': '1' }) => {
    let out = ''; mod.onRequest({ request: { method: 'POST', headers, body: JSON.stringify({ action, params: p, reqId }), parameters: {} }, response: { write: (h) => (out += h), setHeader: () => {} } });
    return JSON.parse(out);
  };
  return { post, calls, mod };
}

let w = world();
ok('POST without the Hub header is refused', w.post('setStatus', { caseId: '10', status: '5' }, 'a', {}).error === 'Not allowed.' && !w.calls.submit.length);
ok('unknown action refused', /Unknown action/.test(w.post('deleteCase', { caseId: '1' }).error));
// case
const c = w.post('case', { caseId: '123' }).data;
ok('case: fields', c.case.number === '10440' && c.case.statusText === 'In Progress' && c.case.companyText === 'Hopelands' && c.case.contactEmail === 'thandi@client.co.za');
ok('case: DevOps field found by its label', c.case.devopsField === 'custevent_devops_nr' && c.case.devops === '2201');
ok('case: the fields the case form requires, with their values (an empty one flagged)', Array.isArray(c.mandatory) && c.mandatory.some((x) => x.id === 'status' && x.label === 'Status' && !x.empty) && c.mandatory.some((x) => x.id === 'custevent_other' && x.value === 'x' && !x.empty) && c.mandatory.some((x) => x.id === 'custevent_subcat_old' && x.empty), c.mandatory);
ok('case: status choices', c.statuses.length === 4 && c.statuses[3].name === 'Closed');
ok('case: emails as plain text, no duplicates, no script', c.messages.length === 2 && c.messages[0].body === 'Hi,\nOur month-end is Friday.\nThanks' && c.messages[0].incoming === true && c.messages[1].incoming === false, c.messages);
ok('case: email attachment listed', c.messages[0].attachments.length === 1 && c.messages[0].attachments[0].name === 'export.csv');
ok('case: case files', c.files.length === 1 && c.files[0].name === 'screenshot.png');
ok('case: tasks (falls back to the other filter)', c.tasks.length === 1 && c.tasks[0].title === 'Call client' && c.tasks[0].notes === 'Ask about month-end');
ok('case: time in minutes', c.time.length === 1 && c.time[0].minutes === 90 && c.time[0].who === 'Lerato M');
ok('case: no errors', c.errors.length === 0, c.errors);
ok('case: bad id refused', /not valid/.test(w.post('case', { caseId: '1 OR 1' }).error));
ok('case: NetSuite permission error passed on', /permission/.test(w.post('case', { caseId: '999' }).error));
// status
let r = w.post('setStatus', { caseId: '123', status: '5' }, 'S1');
ok('status changed', r.data.ok && w.calls.submit[0].type === 'supportcase' && w.calls.submit[0].values.status === '5');
w.post('setStatus', { caseId: '123', status: '5' }, 'S1');
ok('same request twice runs once (retry-safe)', w.calls.submit.length === 1);
ok('change logged without content', w.calls.audit.some((a) => /setStatus/.test(a.title) && /case 123/.test(a.details)));
{ const a = w.post('assignedBy', { caseId: '123' }, 'AB1');
  ok('assignedBy: the latest "Assigned To" change in the system notes: who and to whom', a.data && a.data.by === 'Michael du Plessis' && a.data.to === 'Johan V' && a.data.byId === '3' && w.calls.sysNotes.columns[0].sort === 'DESC', a);
  ok('assignedBy: read only (nothing saved)', !w.calls.submit.some((x) => x.id === '123' && x.values.assigned)); }
ok('status: checked in NetSuite after the change (kept)', r.data.how === 'field' && w.calls.caseStatus === '5');
w.calls.caseStatus = '2'; w.calls.keepStatus = true;
r = w.post('setStatus', { caseId: '123', status: '5' }, 'S2');
ok('status: NetSuite puts it back: the full record is tried, then a plain message', /NetSuite kept the case at In Progress/.test(r.error || '') && /workflow/.test(r.error), r);
w.calls.keepStatus = false; w.calls.caseStatus = '2';
w.calls.keepSubmit = true;
r = w.post('setStatus', { caseId: '123', status: '5' }, 'S3');
ok('status: the quick update didn\'t stick: saved through the full case record instead', r.data && r.data.how === 'record' && w.calls.caseStatus === '5', r);
w.calls.keepSubmit = false;
// DevOps number
r = w.post('setDevops', { caseId: '123', value: '2201, 2209' });
ok('DevOps number saved to the detected field', r.data.fieldId === 'custevent_devops_nr' && w.calls.submit.slice(-1)[0].values.custevent_devops_nr === '2201, 2209');
ok('DevOps number must be digits', /digits only/.test(w.post('setDevops', { caseId: '123', value: '<b>' }).error));
w = world({ custscript_aht_shc_do_field: 'custevent_dev' });
w.post('setDevops', { caseId: '123', value: '7' });
ok('DevOps field from the deployment parameter', w.calls.submit[0].values.custevent_dev === '7');
// tasks
w = world();
r = w.post('addTask', { caseId: '123', title: 'Call Thandi', due: '2026-12-09', priority: 'HIGH', notes: 'About month-end' });
const t = w.calls.created[0];
ok('task created on the case, for me', r.data.id === '901' && t.type === 'task' && t.vals.title === 'Call Thandi' && t.vals.assigned === 7 && t.vals.supportcase === '123' && t.vals.company === '55');
ok('task due date', t.vals.duedate instanceof Date && t.vals.duedate.getDate() === 9);
ok('task: Completed unless asked to stay open', t.vals.status === 'COMPLETE');
{ const w2 = world(); w2.post('addTask', { caseId: '123', title: 'Follow up', done: false }, 'T2'); const t2 = w2.calls.created.find((x) => x.type === 'task'); ok('task kept open when asked', t2 && t2.vals.status === 'NOTSTART'); }
ok('task needs a title', /title/.test(w.post('addTask', { caseId: '123', title: ' ' }).error));
ok('task bad date refused', /valid date/.test(w.post('addTask', { caseId: '123', title: 'x', due: '9 Dec' }).error));
w.post('addTask', { caseId: '123', title: 'For the case owner', assigned: '42' });
ok('task can be assigned to the case owner', w.calls.created.slice(-1)[0].vals.assigned === '42');
w.post('completeTask', { taskId: '55' });
{ const tx = world().post('caseTexts', { caseIds: ['101', '102'] }).data;
  ok('caseTexts: descriptions and each case\'s own email address', !!tx && /printer/.test(tx.texts['101']) && tx.emails && tx.emails['101'] === 'pieter@isuzu.co.za' && !tx.emails['102'], tx); }
ok('task completed', w.calls.submit.slice(-1)[0].type === 'task' && w.calls.submit.slice(-1)[0].values.status === 'COMPLETE');
ok('no NetSuite email when a task is made or completed', w.calls.created.slice(-1)[0].vals.sendemail === false && w.calls.submit.slice(-1)[0].values.sendemail === false);
ok('case: practice number from the customer field labelled AHT PRACTICE NO (no setting needed)', c.case.practice === '0123456', c.case.practice);
// time
w = world({ custscript_aht_shc_time_item: '42' });
r = w.post('logTime', { caseId: '123', date: '2026-12-07', minutes: 75, memo: 'Call with client' });
const nt = w.calls.created[0], tb = w.calls.created[1];
ok('time: a new task on the case holds it', nt.type === 'task' && nt.vals.title === 'Call with client' && nt.vals.supportcase === '123' && nt.vals.assigned === 7 && nt.vals.status !== 'COMPLETE' && r.data.newTask === true && r.data.taskId === '901', [nt, r.data]);
ok('time: the task is open while the time goes in (NetSuite refuses time on a completed task), then Completed', w.calls.submit.some((x) => x.type === 'task' && String(x.id) === '901' && x.values.status === 'COMPLETE') && r.data.completed === true, w.calls.submit);
ok('time logged inside the task', r.data.ok && tb.type === 'timebill' && tb.txt.hours === '1:15' && tb.vals.employee === 7 && tb.vals.casetaskevent === '901' && tb.vals.customer === '55' && tb.vals.item === '42' && tb.vals.memo === 'Call with client');
{ const w2 = world(); const r2 = w2.post('logTime', { caseId: '123', minutes: 30, memo: 'Follow-up', taskId: '555' });
  ok('time on an existing task of the case', r2.data && r2.data.taskId === '555' && !r2.data.newTask && w2.calls.created.length === 1 && w2.calls.created[0].vals.casetaskevent === '555', r2);
  const r3 = w2.post('logTime', { caseId: '123', minutes: 30, taskId: '12x' });
  ok('bad task id refused', !!r3.error, r3); }
ok('time must be > 0', /more than 0/.test(w.post('logTime', { caseId: '123', minutes: 0 }).error));
// email
w = world({ custscript_aht_shc_reply_to: 'cases@aht.co.za' });
r = w.post('sendEmail', { caseId: '123', to: 'thandi@client.co.za', cc: ['boss@client.co.za'], subject: 'Case 10440: update', body: 'Hi Thandi,\nThe fix is in testing <soon>.', status: '3',
  attachments: [{ name: 'notes.txt', base64: Buffer.from('hello').toString('base64') }, { name: 'shot.png', base64: 'iVBORw0KGgo=' }] });
const em = w.calls.email[0];
ok('email sent from me, saved on the case', r.data.ok && em.author === 7 && em.relatedRecords.activityId === 123 && em.recipients[0] === 'thandi@client.co.za' && em.cc[0] === 'boss@client.co.za');
ok('email body escaped with line breaks', em.body === 'Hi Thandi,<br>The fix is in testing &lt;soon&gt;.');
ok('client reply goes to the case-capture address', em.replyTo === 'cases@aht.co.za');
ok('attachments: text decoded, binary kept', em.attachments[0].contents === 'hello' && em.attachments[1].fileType === 'PNGIMAGE' && em.attachments[1].contents === 'iVBORw0KGgo=');
ok('status set after sending', w.calls.submit[0].values.status === '3');
ok('bad address refused', /Check these email addresses: nope/.test(w.post('sendEmail', { caseId: '123', to: 'nope', subject: 's', body: 'b' }).error));
ok('empty message refused', /subject and a message/.test(w.post('sendEmail', { caseId: '123', to: 'a@b.co', subject: '', body: '' }).error));
ok('attachments over 5 MB refused', /5 MB/.test(w.post('sendEmail', { caseId: '123', to: 'a@b.co', subject: 's', body: 'b', attachments: [{ name: 'a.pdf', base64: 'A'.repeat(7.2e6) }] }).error));
// file
r = w.post('file', { fileId: '9' });
ok('file download', r.data.name === 'screenshot.png' && r.data.base64 === 'iVBORw0KGgo=');
ok('big file refused', /larger than 5 MB/.test(w.post('file', { fileId: '666' }).error));
// the live page
{
  let out = ''; const m = world({ custscript_aht_shc_search_id: 'customsearch_x', custscript_aht_shc_origins: 'https://hub.example.com' }).mod;
  const N2 = require('fs'); // eslint-disable-line no-unused-vars
  // re-load with a search that returns rows
  let mod2; const srch = { load: () => ({ columns: [{ label: 'Number' }], runPaged: () => ({ count: 1, pageRanges: [0], fetch: () => ({ data: [{ id: 1, getText: () => null, getValue: () => '10440' }] }) }) }) };
  new Function('define', src)((deps, f) => { mod2 = f(...deps.map((d) => ({ 'N/search': srch, 'N/log': { audit() {}, error() {} }, 'N/runtime': { getCurrentScript: () => ({ getParameter: ({ name }) => ({ custscript_aht_shc_search_id: 'customsearch_x', custscript_aht_shc_origins: 'https://hub.example.com' }[name]) }), getCurrentUser: () => ({ id: 7, name: 'L' }) }, 'N/file': {}, 'N/format': {}, 'N/record': {}, 'N/email': {}, 'N/cache': {}, 'N/encode': {} }[d]))); });
  mod2.onRequest({ request: { method: 'GET', url: 'https://1.app.netsuite.com/app/site/hosting/scriptlet.nl?script=1&deploy=1', parameters: { script: '1', deploy: '1', origin: 'https://hub.example.com', live: '1' } }, response: { write: (h) => (out += h), setHeader() {} } });
  ok('live page says version 11 and lists its actions', out.includes('"version":11') && out.includes('"actions":["case","setStatus"') && out.includes('"assignCase"'));
  ok('live page forwards actions as POST with the Hub header', /method: 'POST'/.test(out) && /'X-AHT-Hub': '1'/.test(out) && /actions.indexOf\(m.action\) < 0/.test(out));
  ok('live page never updates during a change', /if \(pending > 0 \|\| busy\) \{ timer = setTimeout\(update, 3000\)/.test(out));
  ok('live page updates quietly as data, not by reloading', /format=json&action=cases/.test(out) && /quiet: true/.test(out) && /m.type === 'refresh'/.test(out));
  { let o2 = ''; mod2.onRequest({ request: { method: 'GET', url: 'https://1.app.netsuite.com/x', parameters: { format: 'json', action: 'cases' } }, response: { write: (h) => (o2 += h), setHeader() {} } });
    const j = JSON.parse(o2); ok('cases as JSON for quiet updates', Array.isArray(j.rows) && j.rows.length === 1 && j.columns[0] === 'Number' && !!j.fetchedAt, j); }
  ok('live page hands the focus back to the Hub', /host.focus\(\)/.test(out));
  { const js = out.slice(out.indexOf('<script>') + 8, out.lastIndexOf('</script>')); let okSyntax = true; try { new Function(js); } catch (e) { okSyntax = e.message; } ok('live page script is valid', okSyntax === true, okSyntax); }
  ok('live page only answers the dashboard address', /if \(ev.origin !== target\) return;/.test(out));
}
{ // Security check ticked when a case is assigned to a support consultant
  const a = w.post('assignCase', { caseId: '126', email: 'johan@aht.co.za', securityCheck: true }, 'SC1');
  const sub = w.calls.submit.find((x) => x.id === '126');
  ok('assignCase: AHT | SECURITY CHECKED set to Yes in the same save (found by its label, the Yes choice of the list)', a.data && a.data.securityField === 'custevent_sec_chk' && sub && sub.values.custevent_sec_chk === '1' && sub.values.assigned === '42', { a, sub });
  const b = w.post('assignCase', { caseId: '127', email: 'johan@aht.co.za' }, 'SC2');
  ok('assignCase: not asked: the Security check is left alone', !('custevent_sec_chk' in w.calls.submit.find((x) => x.id === '127').values));
  const c2 = w.post('securityCheck', { caseId: '128' }, 'SC3');
  ok('securityCheck: ticks it on its own (a case assigned in NetSuite)', c2.data && c2.data.field === 'custevent_sec_chk' && w.calls.submit.find((x) => x.id === '128').values.custevent_sec_chk === '1'); }
{ // who is calling
  const r = w.post('phoneLookup', { phone: '+27 21 555 7700' }, 'PL1');
  ok('phoneLookup: contacts and clients for a number (read only)', r.data && Array.isArray(r.data.contacts) && Array.isArray(r.data.companies), r);
  ok('phoneLookup: not a number: a plain message', /phone number/.test(w.post('phoneLookup', { phone: '12' }, 'PL2').error || '')); }
{ // a new case from the Hub
  const f = w.post('newCaseForm', {}, 'NC1');
  ok('newCaseForm: the fields of a new case with their choices and which are required', f.data && Array.isArray(f.data.fields) && f.data.fields.some((x) => x.id === 'status' && Array.isArray(x.options) && x.required) && f.data.fields.some((x) => x.id === 'custevent_other' && x.required), f);
  const bad1 = w.post('createCase', { values: { company: '55' } }, 'NC2');
  ok('createCase: no subject: refused with a plain message', /subject/.test(bad1.error || ''), bad1);
  const c = w.post('createCase', { values: { title: 'Claims rejected', company: '55', status: '2', assignedEmail: 'lerato@aht.co.za', securityCheck: true } }, 'NC3');
  ok('createCase: saved, assigned to yourself without an employee search', c.data && c.data.ok && c.data.id, c); }
{ // who the client probably is
  const r = w.post('suggestClient', { caseId: '123', email: 'pieter@clover.co.za', text: 'Practice 0456789 cannot log in' }, 'SG1');
  ok('suggestClient: clients from the sender\'s email and a practice number, never the anonymous account', r.data && Array.isArray(r.data.companies) && r.data.companies.length >= 1 && r.data.companies.every((x) => x.id && x.why && !/anonymous/i.test(x.name)), r); }
{ // Grab: a consultant whose role can't search employees takes a case themselves
  w.calls.empNoAccess = true; w.calls.empSearch = null;
  const g = w.post('assignCase', { caseId: '124', email: 'Lerato@aht.co.za' }, 'G1');
  ok('Grab: taking a case yourself needs no employee search (roles without employee access)', g.data && g.data.employeeId === '7' && w.calls.empSearch === null && w.calls.submit.some((x) => x.id === '124' && x.values.assigned === '7'), g);
  const o2 = w.post('assignCase', { caseId: '125', email: 'johan@aht.co.za' }, 'G2');
  ok('assigning someone else without employee access: a plain message', /can only take cases for you/.test(o2.error || '') && /Lists › Employees/.test(o2.error), o2);
  w.calls.empNoAccess = false; }
{ // assignCase
  const w = world();
  const r = w.post('assignCase', { caseId: '123', email: 'Johan@aht.co.za' }, 'A1');
  ok('assignCase: finds the employee by email', r.data && r.data.employeeId === '42' && r.data.name === 'Johan V' && JSON.stringify(w.calls.empSearch).includes('isinactive'), r);
  ok('assignCase: sets Assigned To', w.calls.submit.some((x) => x.type === 'supportcase' && x.id === '123' && x.values.assigned === '42'));
  w.post('assignCase', { caseId: '123', email: 'johan@aht.co.za' }, 'A1');
  ok('assignCase: same request twice changes once', w.calls.submit.length === 1);
  const n = w.post('assignCase', { caseId: '123', email: 'nobody@aht.co.za' });
  ok('assignCase: unknown email explained', /No active NetSuite employee/.test(n.error || '') && w.calls.submit.length === 1, n);
  const b = w.post('assignCase', { caseId: '123', email: 'not an email' });
  ok('assignCase: bad email refused', /email/.test(b.error || ''), b);
  const bad = w.post('assignCase', { caseId: '12x', email: 'johan@aht.co.za' });
  ok('assignCase: bad case id refused', !!bad.error && w.calls.submit.length === 1, bad);
}
{ // email address book and the shared sender
  const w1 = world({ custscript_aht_shc_from_emp: '77' });
  const c1 = w1.post('case', { caseId: '123' });
  ok('case: the client\'s contacts and customer email for the address book', c1.data && c1.data.contacts.length === 2 && c1.data.contacts[0].name === 'Thandi Nkosi' && c1.data.contacts[1].email === 'sam@client.co.za' && c1.data.case.companyEmail === 'accounts@client.co.za', c1.data && { contacts: c1.data.contacts, ce: c1.data.case.companyEmail, err: c1.data.errors });
  ok('case: says emails go from the shared sender', c1.data && c1.data.sender.shared === true && c1.data.sender.name === 'AHT Support');
  w1.post('sendEmail', { caseId: '123', to: 'thandi@client.co.za', subject: 'Re: export', body: 'Hi Thandi' });
  ok('email: sent from the shared sender, not the consultant', w1.calls.email[0] && w1.calls.email[0].author === 77, w1.calls.email[0]);
  const w2 = world();
  w2.post('sendEmail', { caseId: '123', to: 'thandi@client.co.za', subject: 'Re: export', body: 'Hi Thandi' });
  ok('email: without the setting, from the consultant as before', w2.calls.email[0] && w2.calls.email[0].author === 7);
  ok('case: no shared sender set', w2.post('case', { caseId: '123' }).data.sender.shared === false);
}
{ // v7: category, company, contacts
  const w = world({ custscript_aht_shc_subcat: 'custevent_subcat', custscript_aht_shc_practice: 'custentity_practice' });
  const c = w.post('case', { caseId: '123' });
  { const w0 = world({}); const c0 = w0.post('case', { caseId: '123' }, 'SC0');
  ok('sub category field found by its exact label, not the older look-alike', c0.data && c0.data.case.subcategoryField === 'custevent_subcat', c0.data && c0.data.case.subcategoryField); }
ok('case: categories and sub categories read', c.data && c.data.categories.length === 2 && c.data.subcategories[0].name === 'Exports' && c.data.case.subcategoryField === 'custevent_subcat', c.data && { cats: c.data.categories, sub: c.data.subcategories, err: c.data.errors });
  const sc = w.post('setCategory', { caseId: '123', category: '4', subcategory: '' }, 'C1');
  const saved = w.calls.created.find((x) => x.type === 'supportcase');
  ok('setCategory: saves category and sub category', sc.data && sc.data.ok && saved && saved.vals.category === '4' && saved.vals.custevent_subcat === '', { sc, saved });
  { // v10: the AHT fields (AHT|CATEGORY, AHT|SUB-CATEGORY) win over NetSuite's standard Category
    const wa = world({ aht: true }), ca = wa.post('case', { caseId: '123' }, 'A1');
    ok('v10: category is AHT|CATEGORY (Clinical - HCR), not the standard Category', ca.data && ca.data.case.category === 'Clinical - HCR' && ca.data.case.categoryId === '12' && ca.data.case.categoryField === 'custevent_aht_cat', ca.data && ca.data.case);
    ok('v10: category list is the AHT list', ca.data && ca.data.categories.map((x) => x.name).join() === 'Billing,Clinical - HCR', ca.data && ca.data.categories);
    ok('v10: sub category is AHT|SUB-CATEGORY (Reports)', ca.data && ca.data.case.subcategoryField === 'custevent_aht_subcat' && ca.data.case.subcategory === 'Reports', ca.data && ca.data.case);
    wa.post('setCategory', { caseId: '123', category: '11', subcategory: '44' }, 'A2');
    const sv = wa.calls.created.find((x) => x.type === 'supportcase');
    ok('v10: Save category writes the AHT fields, not the standard one', sv && sv.vals.custevent_aht_cat === '11' && sv.vals.custevent_aht_subcat === '44' && sv.vals.category === undefined, sv && sv.vals);
    ok('v10: Type is the standard Category field, with its list', ca.data && ca.data.case.type === 'System issue - Customer environment' && ca.data.case.typeId === '3' && ca.data.case.typeField === 'category' && ca.data.types.length === 2, ca.data && ca.data.case);
    const wt = world({ aht: true }); wt.post('setCategory', { caseId: '123', category: '12', type: '4', priority: '4' }, 'T1');
    const svt = wt.calls.created.find((x) => x.type === 'supportcase');
    ok('v10: Type and Priority saved with the category', svt && svt.vals.category === '4' && svt.vals.priority === '4' && svt.vals.custevent_aht_cat === '12', svt && svt.vals);
    const wn = world({}); wn.post('setCategory', { caseId: '123', category: '3', type: '4' }, 'T2');
    const svn = wn.calls.created.find((x) => x.type === 'supportcase');
    ok('v10: without AHT fields, Type never overwrites the category', svn && svn.vals.category === '3', svn && svn.vals);
    ok('v10: escalation list and who it can go to', ca.data && ca.data.escalation.to.map((x) => x.name).join() === 'Dealer Support' && ca.data.escalation.options.length === 3, ca.data && ca.data.escalation);
    const we = world({ aht: true });
    const e1 = we.post('escalate', { caseId: '123', to: ['502', '501'], message: 'Needs a developer' }, 'E1');
    const sve = we.calls.created.find((x) => x.type === 'supportcase');
    ok('escalate: adds Development (not Dealer Support twice), status Escalated, with the message', e1.data && e1.data.ok && e1.data.to.map((x) => x.name).join() === 'Dealer Support,Development' && sve.vals.status === '4' && sve.vals.escalationmessage === 'Needs a developer', { e1, vals: sve && sve.vals });
    ok('escalate: refuses nobody', /Choose who/.test(we.post('escalate', { caseId: '123', to: [] }, 'E2').error || ''));
    const wd = world({ aht: true, esc: ['501', '502'] });
    const d1 = wd.post('deescalate', { caseId: '123', remove: ['501'] }, 'D1');
    ok('de-escalate: takes the case off Dealer Support only; still escalated, status unchanged', d1.data && d1.data.removed === 1 && d1.data.left === 1 && !d1.data.status, d1);
    const d2 = wd.post('deescalate', { caseId: '123', all: true }, 'D2');
    const svd = wd.calls.created.filter((x) => x.type === 'supportcase').pop();
    ok('de-escalate: everyone off, status back to In Progress', d2.data && d2.data.left === 0 && svd.vals.status === '2', { d2, vals: svd && svd.vals });
    const d3 = world({ aht: true, esc: ['501'] }).post('deescalate', { caseId: '123', all: true, status: '1' }, 'D3');
    ok('de-escalate: the Hub can choose the status', d3.data && d3.data.status === '1', d3);
    const tt = world({}).post('timeTotals', { from: '2026-12-07', to: '2026-12-11' }, 'TT1');
    const lm = tt.data && tt.data.people.find((x) => x.email === 'lerato@aht.co.za'), jv = tt.data && tt.data.people.find((x) => x.email === 'johan@aht.co.za');
    ok('timeTotals: hours per person in the period (h:mm and decimal), with their email', lm && lm.minutes === 135 && lm.entries === 2 && jv && jv.minutes === 150, tt);
    ok('timeTotals: refuses bad dates', /yyyy-mm-dd/.test(world({}).post('timeTotals', { from: '7 Dec', to: '2026-12-11' }, 'TT2').error || ''));
    const wb = world({ aht: true, custscript_aht_shc_cat: 'category' });
    ok('v10: the deployment setting can still choose the category field', wb.post('case', { caseId: '123' }, 'B1').data.case.categoryField === 'category');
  }
  const bad = w.post('setCategory', { caseId: '123', category: 'x; drop' });
  ok('setCategory: refuses a bad value', /not valid/.test(bad.error || ''), bad);
  const f = w.post('searchCompany', { q: '0456789' });
  ok('searchCompany: searches name, ID, account and practice number', f.data && f.data.results[0].name === 'Clover Industries' && f.data.results[0].practice === '0456789' && JSON.stringify(w.calls.custSearch).includes('custentity_practice') && JSON.stringify(w.calls.custSearch).includes('companyname'), f);
  ok('searchCompany: needs 2 characters', /at least 2/.test(w.post('searchCompany', { q: 'x' }).error || ''));
  w.post('setCompany', { caseId: '123', companyId: '56' }, 'S1');
  ok('setCompany: new company, contact cleared', w.calls.submit.some((x) => x.id === '123' && x.values.company === '56' && x.values.contact === ''));
  w.post('setCompany', { caseId: '123', companyId: '56', contactId: '90' }, 'S2');
  ok('setCompany: can set the contact', w.calls.submit.some((x) => x.values.contact === '90'));
  const ac = w.post('addContact', { caseId: '123', firstName: 'Nomsa', lastName: 'Dlamini', email: 'Nomsa@Client.co.za', phone: '082', setOnCase: true }, 'N1');
  const con = w.calls.created.find((x) => x.type === 'contact');
  ok('addContact: created on the case\'s company and set on the case', ac.data && ac.data.ok && con && con.vals.firstname === 'Nomsa' && con.vals.email === 'nomsa@client.co.za' && con.vals.company && w.calls.submit.some((x) => x.values.contact === '901'), { ac, con });
  ok('addContact: checks the email', /doesn't look right/.test(w.post('addContact', { caseId: '123', firstName: 'X', email: 'nope' }).error || ''));
  ok('v7: new writes need the Hub header', w.post('addContact', { caseId: '123', firstName: 'Y' }, 'H1', {}).error);
}
{ // pictures in the email body
  const w0 = world();
  w0.post('sendEmail', { caseId: '123', to: 'a@b.co', subject: 's', body: 'See this:\n«Picture 1»\nThanks', inline: [{ marker: '«Picture 1»', name: 'shot.png', base64: 'iVBORw0KGgo=' }] }, 'P0');
  const m0 = w0.calls.email[0];
  ok('picture without a folder: attached, mentioned in the text', m0 && /\(picture attached: shot\.png\)/.test(m0.body) && m0.attachments.some((f) => f.name === 'shot.png') && !/«Picture/.test(m0.body), m0 && m0.body);
  const w1 = world({ custscript_aht_shc_img_folder: '77' });
  w1.post('sendEmail', { caseId: '123', to: 'a@b.co', subject: 's', body: 'See this:\n«Picture 1»', inline: [{ marker: '«Picture 1»', name: 'shot.png', base64: 'iVBORw0KGgo=' }] }, 'P1');
  const m1 = w1.calls.email[0], saved = w1.calls.created.find((x) => x.isOnline);
  ok('picture with a folder: saved online and shown in the body', m1 && /<img src="https:\/\/1234\.app\.netsuite\.com\/core\/media\/media\.nl\?id=/.test(m1.body) && !m1.attachments, m1 && m1.body);
  ok('only pictures allowed in the body', /PNG, JPG or GIF/.test(w1.post('sendEmail', { caseId: '123', to: 'a@b.co', subject: 's', body: 'x', inline: [{ marker: 'x', name: 'a.exe', base64: 'AA' }] }).error || ''));
  const c = w1.post('case', { caseId: '123' });
  ok('emails come with their HTML for pictures', c.data && c.data.messages.some((m) => typeof m.html === 'string'));
}
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);

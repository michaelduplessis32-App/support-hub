/**
 * AHT Support Hub – NetSuite connector (Suitelet). Version 11.
 *   v7: time is logged inside a task (activity) on the case, not on the case itself.
 *       Consultants can change the case's category and sub category, see all the client's contacts and add one,
 *       and move the case to another company found by practice number or name.
 *       The client's contacts are read for the email address book. Emails can be sent from a shared support
 *       sender (custscript_aht_shc_from_emp), so clients never see a consultant's own email address.
 *   v8 (everything added after the version 7 file of 8 December):
 *       Tasks are always created on the case (the company is set first, so it no longer clears the case),
 *       and are Completed unless asked to stay open.
 *       The case description is read too, so the Hub can spot DevOps numbers named in it, also for all open
 *       cases at once (caseTexts, read only), so they're linked automatically.
 *       Emails come with their formatting (HTML), so screenshots in the email body can be shown in the Hub,
 *       and pictures can be put in the body of emails sent from the Hub (custscript_aht_shc_img_folder).
 *       Email addresses on the case's emails are read more reliably (sender, To and Cc), so the Hub can suggest them.
 *       The Hub's Schedule is kept as NetSuite events (calendar) of each consultant, so the administrator can see
 *       everyone's schedule: schedList / schedSave / schedCancel. A deleted arrangement is set to Cancelled, never deleted.
 *   v9 (added after the version 8 file uploaded on 10 December):
 *       Tasks made or completed from the Hub never make NetSuite send an email (Notify assignee by email is off).
 *       The practice number is read from the customer's "AHT PRACTICE NO" field (Classification), also with no setting.
 *       caseTexts also gives each case's email address, so the Hub knows the client's type when the customer isn't linked.
 *       The sub category field is found by its exact label first ("Sub Category"), not an older look-alike field.
 *   v10:
 *       Category and sub category are the case's AHT fields ("AHT|CATEGORY" and "AHT|SUB-CATEGORY") when the case has them,
 *       not NetSuite's standard Category field. Shown, listed and saved from the Hub on those fields.
 *       Type (NetSuite's standard Category field, labelled "Type" on the AHT case form) and Priority can be changed
 *       from the Hub with the category (setCategory).
 *       Escalation: the case's "Escalate To" list is shown, with who it can be escalated to. escalate adds people or
 *       departments and sets the status to Escalated (with the escalation message); deescalate takes them off again
 *       and, once nobody is left, sets the status back (In Progress unless the Hub says otherwise).
 *       A case's tasks come with their whole message (up to 8000 characters), for the Hub's "Work done on this case".
 *       timeTotals: hours logged per person in a period (time entries on cases, tasks and events), for the Hub's
 *       Staff performance. Shows what the signed-in role may see of other people's time entries.
 *   v11 (added after the version 10 file live in NetSuite on 15 December):
 *       setStatus checks that NetSuite kept the new status; if a workflow or script put it back, the whole case is
 *       saved (NetSuite's own checks and reason), and a status that still doesn't stick is reported plainly.
 *       assignCase: a consultant taking a case themselves (Grab) needs no employee search, so roles without access
 *       to employee data can grab cases; assigning someone else from such a role gives a plain message.
 *       assignCase sets the case's "AHT | SECURITY CHECKED" to Yes in the same save when the Hub asks (a support
 *       consultant); securityCheck sets it on its own (cases assigned in NetSuite). A Yes/No list, a tick box or a
 *       text field; found by its label, or custscript_aht_shc_sec.
 *       assignedBy (read only): who last changed Assigned To (system notes), so nobody gets a Teams message for a case
 *       they took themselves.
 *       suggestClient (read only): who the client probably is for a case on the anonymous account: the contact with
 *       the sender's email, customers with that email or domain, and practice numbers in the email.
 *       The case comes with the fields its form requires (mandatory, filled in or not) and its Profile.
 *       Email attachments come with their file type, and are read email by email when the combined search isn't
 *       allowed, so pictures in clients' emails arrive; case files come with their file type too.
 *       New cases from the Hub: newCaseForm (read only) gives the fields of a new case on the user's form, their
 *       choices and which are required (and the company's contacts, and the sub categories of a category);
 *       createCase saves it with NetSuite's own required-field checks, assigned (Security checked Yes) or not.
 *       phoneLookup (read only): who is calling, from the contacts' and customers' phone numbers (3CX caller screen).
 *
 * How it works: the dashboard opens this page in a small window. The page runs under the
 * consultant's OWN NetSuite login and role, reads ONE saved search (set on the deployment) and
 * hands the rows back to the dashboard window with postMessage. It only sends the data to the
 * dashboard address(es) listed on the deployment, so no other website can receive it.
 * If the browser does not allow the hand-back, the page offers the same data as a CSV download,
 * which the dashboard's "Import CRM cases" button reads.
 *
 * Version 3 lets consultants work on cases from the Hub (the Case workspace), always under their
 * OWN NetSuite login and role, so NetSuite's permissions apply and every change is recorded under
 * their name: read the whole case (emails with attachments, files, tasks, time), change the status,
 * fill in the DevOps number, add and complete tasks, log time, email the client (saved on the case)
 * and download attachments. Nothing is ever deleted.
 * Writes only arrive from the allowed dashboard address through the live window, as a POST to this
 * Suitelet with the X-AHT-Hub header (a page on another site cannot add that header), and each
 * write runs once only, even if the Hub retries (request IDs are remembered for 15 minutes).
 * The log records who did what to which case, never the content (POPIA).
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
 *   Optional (version 3):
 *   custscript_aht_shc_do_field  – case field for the DevOps number, e.g. custevent_devops_number
 *                                  (NetSuite allows 30 characters; the older name custscript_aht_shc_devops_field was too long)
 *                                  (empty: the field whose label contains "DevOps" is used)
 *   custscript_aht_shc_reply_to  – case-capture email address, so the client's reply lands on the case
 *   custscript_aht_shc_time_item – service item for time entries, if your account requires one
 *   custscript_aht_shc_from_emp  – internal ID of a shared support employee (e.g. "AHT Support") whose
 *                                  name and address clients see on emails sent from the Hub
 *   custscript_aht_shc_cat       – case field for the category (empty: the field labelled "AHT|CATEGORY", else the standard Category)
 *   custscript_aht_shc_subcat    – case field for the sub category (empty: "AHT|SUB-CATEGORY", else the field labelled "Sub Category")
 *   custscript_aht_shc_practice  – customer field for the practice number (empty: the customer field labelled
 *                                  "AHT PRACTICE NO" is found by itself)
 *   custscript_aht_shc_img_folder – File Cabinet folder (internal ID) for pictures put in the body of emails sent from the Hub.
 *                                  They are saved there as "available without login" so the client's email program can show them.
 *                                  Empty: the pictures are attached to the email instead.
 *   custscript_aht_shc_sec       – (version 11) case field "AHT | SECURITY CHECKED" (empty: found by its label)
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
define(['N/search', 'N/runtime', 'N/log', 'N/file', 'N/format', 'N/record', 'N/email', 'N/cache', 'N/encode', 'N/url'], (search, runtime, log, file, format, record, email, cache, encode, url) => {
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

  /* ===================== version 3: working on a case ===================== */
  const VERSION = 11;
  const ACTIONS = ['case', 'setStatus', 'setDevops', 'addTask', 'completeTask', 'logTime', 'sendEmail', 'file', 'assignCase', 'assignedBy', 'subcats', 'setCategory', 'escalate', 'deescalate', 'timeTotals', 'searchCompany', 'setCompany', 'addContact', 'schedList', 'schedSave', 'schedCancel', 'caseTexts', 'suggestClient', 'securityCheck', 'newCaseForm', 'createCase', 'phoneLookup'];
  const WRITES = ['setStatus', 'setDevops', 'addTask', 'completeTask', 'logTime', 'sendEmail', 'assignCase', 'setCategory', 'setCompany', 'addContact', 'schedSave', 'schedCancel', 'securityCheck', 'createCase'];
  const MAX_FILE = 5 * 1024 * 1024;                 // 5 MB per download / per email
  const param = (n) => { try { return runtime.getCurrentScript().getParameter({ name: n }) || ''; } catch (e) { return ''; } };
  const id12 = (v) => { const s = String(v == null ? '' : v); if (!/^\d{1,12}$/.test(s)) throw Object.assign(new Error('That record number is not valid.'), { name: 'AHT_BAD_ID' }); return s; };
  const textOf = (v) => String(v || '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr|h\d)>/gi, '\n')
    .replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const htmlOf = (t) => esc(t).replace(/\r?\n/g, '<br>');
  const ymd = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); if (!m) throw Object.assign(new Error('Pick a valid date.'), { name: 'AHT_BAD_DATE' }); return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); };
  const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
  const tryRun = (fns) => { let last = null; for (const f of fns) { try { return f(); } catch (e) { last = e; } } throw last; };
  const first = (r, c) => { const t = r.getText(c); return t !== null && t !== undefined && t !== '' ? t : (r.getValue(c) || ''); };

  /** The case field that holds the DevOps number. */
  const devopsFieldOf = (rec) => {
    const p = param('custscript_aht_shc_do_field') || param('custscript_aht_shc_devops_field');
    if (p) return String(p);
    try {
      const ids = (rec.getFields() || []).filter((f) => /^custevent/i.test(f));
      for (const f of ids) { const fl = rec.getField({ fieldId: f }); if (fl && /dev\s*ops/i.test(fl.label || '')) return f; }
    } catch (e) { /* not found */ }
    return '';
  };
  // custom case fields with their labels (AHT|CATEGORY, AHT|SUB-CATEGORY, …)
  const caseLabels = (rec) => {
    try {
      const ids = (rec.getFields() || []).filter((f) => /^custevent/i.test(f));
      const lab = (f) => { try { const fl = rec.getField({ fieldId: f }); return String((fl && fl.label) || '').trim(); } catch (e) { return ''; } };
      return ids.map((f) => ({ f, l: lab(f) })).filter((x) => x.l && !/old|legacy|previous|inactive/i.test(x.l));
    } catch (e) { return []; }
  };
  /** The case's "Security check" tick box (custscript_aht_shc_sec, else found by its label). */
  const securityFieldOf = (rec) => {
    const p = param('custscript_aht_shc_sec');
    if (p) return String(p);
    const hit = caseLabels(rec).find((x) => /secur\w*\s*-?\s*check/i.test(x.l));
    return hit ? hit.f : '';
  };
  /** The value that means "Yes" in that field: ticked for a tick box, the "Yes" choice for a list (AHT | SECURITY CHECKED), else the text "Yes". */
  const securityYes = (rec, f) => {
    let fl = null; try { fl = rec.getField({ fieldId: f }); } catch (e) { fl = null; }
    const type = String((fl && fl.type) || '').toLowerCase();
    if (type === 'checkbox') return true;
    const opts = optionsOf(rec, f);
    if (opts.length || /select/.test(type)) {
      const yes = opts.find((o) => /^\s*yes\s*$/i.test(o.name)) || opts.find((o) => /^\s*(y|true|checked|done)\b/i.test(o.name));
      if (!yes) throw Object.assign(new Error('The Security checked field has no "Yes" choice.'), { name: 'AHT_NO_FIELD' });
      return yes.id;
    }
    return /text|free/.test(type) ? 'Yes' : true;
  };
  const AHT = '^aht\\s*[|:\\-/]?\\s*';
  /** The case's category field: the AHT one ("AHT|CATEGORY") when the case has it, else NetSuite's standard Category. */
  const catFieldOf = (rec) => {
    const p = param('custscript_aht_shc_cat');
    if (p) return String(p);
    const L = caseLabels(rec).filter((x) => !/sub\s*-?\s*categor/i.test(x.l));
    const hit = L.find((x) => new RegExp(AHT + '(case\\s*)?categor(y|ies)$', 'i').test(x.l)) || L.find((x) => /^aht\b/i.test(x.l) && /categor/i.test(x.l));
    return hit ? hit.f : 'category';
  };
  const subcatFieldOf = (rec) => {
    const p = param('custscript_aht_shc_subcat');
    if (p) return String(p);
    // "AHT|SUB-CATEGORY" first, then the field labelled exactly "Sub Category"; another "…sub category…" field only if there's neither
    const withLab = caseLabels(rec).filter((x) => /sub\s*-?\s*categor/i.test(x.l));
    const aht = withLab.find((x) => new RegExp(AHT + '(case\\s*)?sub\\s*-?\\s*categor(y|ies)$', 'i').test(x.l)) || withLab.find((x) => /^aht\b/i.test(x.l));
    const exact = withLab.find((x) => /^(case\s*)?sub\s*-?\s*categor(y|ies)$/i.test(x.l));
    return (aht || exact || withLab[0] || { f: '' }).f;
  };
  const bad = (msg) => Object.assign(new Error(msg), { name: 'AHT_BAD_VALUE' });
  const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  /** The client's contacts (all active ones), for the case's Contacts panel and the email address book. */
  const contactsOf = (company) => {
    const list = [];
    tryRun([
      () => search.create({ type: search.Type.CONTACT, filters: [['company', 'anyof', company], 'AND', ['isinactive', 'is', 'F']], columns: ['internalid', 'entityid', 'firstname', 'lastname', 'email', 'title', 'phone', 'mobilephone'] }).run().getRange({ start: 0, end: 200 }),
      () => search.create({ type: search.Type.CONTACT, filters: [['company', 'anyof', company], 'AND', ['isinactive', 'is', 'F']], columns: ['internalid', 'entityid', 'firstname', 'lastname', 'email', 'title', 'phone'] }).run().getRange({ start: 0, end: 200 }),
    ]).forEach((r) => {
      const g = (n) => { try { return r.getValue(n) || ''; } catch (e) { return ''; } };
      const name = [g('firstname'), g('lastname')].filter(Boolean).join(' ') || g('entityid');
      list.push({ id: String(r.id || g('internalid') || ''), name: String(name), email: String(g('email')), title: String(g('title')), phone: String(g('phone') || g('mobilephone')) });
    });
    return list;
  };
  /**
   * A task (activity) on the case: it shows on the case's Activities subtab (and, through the case, on the customer).
   * The company is set before the case, because setting the company afterwards clears the case in NetSuite.
   * Completed unless done is false. Returns the task's internal ID.
   */
  /* ---------- the Hub's Schedule as NetSuite events ---------- */
  // the Hub's own details ride along at the end of the event's message: [AHT-Hub:id|type|case|devops|done|client]
  const SCHED_MARK = /\n*\[AHT-Hub:([A-Za-z0-9_-]{1,40})\|([^|\]]{0,20})\|([^|\]]{0,20})\|([^|\]]{0,12})\|([01])\|([^\]]{0,120})\]\s*$/;
  const SCHED_TYPES = ['Callback', 'Follow-up', 'Meeting', 'Deadline', 'Reminder', 'Other'];
  const employeeByEmail = (em) => {
    let emp = null;
    search.create({ type: search.Type.EMPLOYEE, filters: [['email', 'is', em], 'AND', ['isinactive', 'is', 'F']], columns: ['internalid', 'entityid', 'email'] })
      .run().getRange({ start: 0, end: 2 }).forEach((r) => { if (!emp) emp = { id: String(r.id), name: r.getValue('entityid') || '', email: em }; });
    return emp;
  };
  const hhmm = (v) => {                                   // "9:30 am", "14:05" or a Date → "09:30"
    if (v instanceof Date) return `${String(v.getHours()).padStart(2, '0')}:${String(v.getMinutes()).padStart(2, '0')}`;
    const m = /(\d{1,2})[:h.](\d{2})\s*([ap])?\.?\s*m?/i.exec(String(v || '')); if (!m) return '';
    let h = Number(m[1]) % 24; if (m[3]) { if (/p/i.test(m[3]) && h < 12) h += 12; if (/a/i.test(m[3]) && h === 12) h = 0; }
    return `${String(h).padStart(2, '0')}:${m[2]}`;
  };
  const ymdOf = (v) => { if (!v) return ''; let d = v; if (!(d instanceof Date)) { try { d = format.parse({ value: String(v), type: format.Type.DATE }); } catch (e) { return ''; } } return isNaN(d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const markClean = (v, n) => clean(v, n).replace(/[\[\]|]/g, ' ').trim().slice(0, n);
  /** Set a date / time of day field from the Hub's local values ("2026-12-10", "09:30"), in the user's own formats. */
  const setWhen = (rec, fieldId, date, time) => {
    const [y, mo, d] = date.split('-').map(Number), [h, mi] = (time || '00:00').split(':').map(Number);
    const local = new Date(y, mo - 1, d, h, mi, 0, 0);
    const type = time === undefined ? format.Type.DATE : format.Type.TIMEOFDAY;
    tryRun([() => rec.setText({ fieldId, text: format.format({ value: local, type }) }), () => rec.setValue({ fieldId, value: local })]);
  };

  /** The customer field for the practice number: the deployment setting, or else the customer field labelled
   *  "AHT PRACTICE NO" (Classification section), found once on a customer record. */
  let practiceFieldCache;
  const practiceField = (customerId) => {
    const pf = param('custscript_aht_shc_practice');
    if (pf) return String(pf);
    if (practiceFieldCache !== undefined) return practiceFieldCache;
    practiceFieldCache = '';
    try {
      let cid = customerId;
      if (!cid) { const one = search.create({ type: search.Type.CUSTOMER, filters: [['isinactive', 'is', 'F']], columns: ['internalid'] }).run().getRange({ start: 0, end: 1 })[0]; cid = one && one.id; }
      if (!cid) return '';
      const rec = record.load({ type: record.Type.CUSTOMER, id: cid });
      const ids = rec.getFields().filter((f) => /^custentity/i.test(f));
      const label = (f) => { try { const x = rec.getField({ fieldId: f }); return String((x && x.label) || ''); } catch (e) { return ''; } };
      practiceFieldCache = ids.find((f) => /^\s*aht\s*practice\s*(no|nr|number)\.?\s*$/i.test(label(f))) || ids.find((f) => /practice\s*(no|nr|number)/i.test(label(f))) || '';
    } catch (e) { practiceFieldCache = ''; }
    return practiceFieldCache;
  };
  /** Change a task without NetSuite emailing anyone about it (falls back if the form has no "Notify assignee by email"). */
  const taskSubmit = (id, values) => {
    try { record.submitFields({ type: record.Type.TASK, id, values: Object.assign({}, values, { sendemail: false }), options: { ignoreMandatoryFields: true } }); }
    catch (e) { record.submitFields({ type: record.Type.TASK, id, values, options: { ignoreMandatoryFields: true } }); }
  };
  const caseTask = (caseId, o) => {
    const user = runtime.getCurrentUser();
    const start = o.date ? ymd(o.date) : new Date(), due = o.due ? ymd(o.due) : null;      // bad dates are refused before anything is saved
    let company = o.company || '';
    if (!company) { try { const c = search.lookupFields({ type: search.Type.SUPPORT_CASE, id: caseId, columns: ['company'] }); const co = c.company && c.company[0]; if (co) company = co.value; } catch (e) { /* optional */ } }
    const t = record.create({ type: record.Type.TASK, isDynamic: true });
    // only the CASE is set: NetSuite fills in the company from the case itself. Setting the company as well
    // (or after the case) makes NetSuite treat it as a task of the customer and clears the case.
    try { t.setValue({ fieldId: 'supportcase', value: caseId }); } catch (e) { /* set again below */ }
    if (company) { try { const now = t.getValue({ fieldId: 'company' }); if (!now) t.setValue({ fieldId: 'company', value: company }); } catch (e) { /* optional */ } }
    try { if (String(t.getValue({ fieldId: 'supportcase' }) || '') !== String(caseId)) t.setValue({ fieldId: 'supportcase', value: caseId }); } catch (e) { /* set again below */ }
    t.setValue({ fieldId: 'title', value: String(o.title || 'Support work').slice(0, 200) });
    try { t.setValue({ fieldId: 'assigned', value: o.assigned && /^\d{1,12}$/.test(String(o.assigned)) ? String(o.assigned) : user.id }); } catch (e) { /* default */ }
    try { t.setValue({ fieldId: 'startdate', value: start }); } catch (e) { /* optional */ }
    if (due) { try { t.setValue({ fieldId: 'duedate', value: due }); } catch (e) { /* optional */ } }
    if (o.priority && /^(HIGH|MEDIUM|LOW)$/.test(o.priority)) { try { t.setValue({ fieldId: 'priority', value: o.priority }); } catch (e) { /* optional */ } }
    if (o.notes) { try { t.setValue({ fieldId: 'message', value: String(o.notes).slice(0, 4000) }); } catch (e) { /* optional */ } }
    try { t.setValue({ fieldId: 'status', value: o.done ? 'COMPLETE' : 'NOTSTART' }); } catch (e) { /* default status */ }
    // no email from NetSuite about this task: the consultant made it from the Hub, nobody needs to be told
    try { t.setValue({ fieldId: 'sendemail', value: false }); } catch (e) { /* field not on this form */ }
    const tid = String(t.save({ ignoreMandatoryFields: true }));
    // make sure it really sits on the case
    let onCase = false;
    try { const r = search.lookupFields({ type: search.Type.TASK, id: tid, columns: ['supportcase'] }); const sc = r.supportcase && r.supportcase[0]; onCase = !!sc && String(sc.value) === String(caseId); } catch (e) { onCase = false; }
    if (!onCase) taskSubmit(tid, { supportcase: caseId });
    return tid;
  };
  const optionsOf = (rec, fieldId) => { try { const f = rec.getField({ fieldId }); return (f && f.getSelectOptions ? f.getSelectOptions() : []).map((o) => ({ id: String(o.value), name: o.text })).filter((o) => o.id); } catch (e) { return []; } };

  const loadCase = (caseId) => record.load({ type: record.Type.SUPPORT_CASE, id: id12(caseId), isDynamic: true });
  // the case's "Escalate To" list (sublist escalateto, one line per person or department it's escalated to)
  const ESC = 'escalateto';
  const escLines = (rec) => {
    const out = [];
    try {
      const n = rec.getLineCount({ sublistId: ESC }) || 0;
      for (let i = 0; i < n; i++) {
        const g = (f, txt) => { try { return String((txt ? rec.getSublistText({ sublistId: ESC, fieldId: f, line: i }) : rec.getSublistValue({ sublistId: ESC, fieldId: f, line: i })) || ''); } catch (e) { return ''; } };
        const id = g('escalatee'); if (id) out.push({ id, name: g('escalatee', true) || id, email: g('email') });
      }
    } catch (e) { /* no escalation list on this form */ }
    return out;
  };
  const escOptions = (rec) => {
    try {
      rec.selectNewLine({ sublistId: ESC });
      const f = rec.getCurrentSublistField({ sublistId: ESC, fieldId: 'escalatee' });
      const list = (f && f.getSelectOptions ? f.getSelectOptions() : []).map((o) => ({ id: String(o.value), name: o.text })).filter((o) => o.id);
      try { rec.cancelLine({ sublistId: ESC }); } catch (e) { /* nothing to cancel */ }
      return list;
    } catch (e) { return []; }
  };
  const statusNamed = (rec, re) => { const o = optionsOf(rec, 'status').find((x) => re.test(x.name)); return o ? o.id : ''; };

  /** Everything the Case workspace shows about one case. */
  const caseFull = (caseId) => {
    const id = id12(caseId), out = { errors: [] };
    const rec = loadCase(id);
    const v = (f) => { try { return rec.getValue({ fieldId: f }); } catch (e) { return ''; } };
    const t = (f) => { try { return rec.getText({ fieldId: f }) || ''; } catch (e) { return ''; } };
    const dvf = devopsFieldOf(rec);
    out.case = { id, number: String(v('casenumber') || ''), title: String(v('title') || ''), status: String(v('status') || ''), statusText: t('status'),
      priority: String(v('priority') || ''), priorityText: t('priority'), company: String(v('company') || ''), companyText: t('company'),
      contact: String(v('contact') || ''), contactText: t('contact'), email: String(v('email') || ''), phone: String(v('phone') || ''),
      assigned: String(v('assigned') || ''), assignedText: t('assigned'), origin: t('origin'), category: t(catFieldOf(rec)), categoryId: String(v(catFieldOf(rec)) || ''), categoryField: catFieldOf(rec),
      created: v('createddate') ? new Date(v('createddate')).toISOString() : '', modified: v('lastmodifieddate') ? new Date(v('lastmodifieddate')).toISOString() : '',
      profile: String(v('profile') || ''), profileText: t('profile'),
      devopsField: dvf, devops: dvf ? String(v(dvf) || '') : '', description: textOf(v('incomingmessage')).slice(0, 4000) };
    if (out.case.contact) { try { const c = search.lookupFields({ type: search.Type.CONTACT, id: out.case.contact, columns: ['email'] }); out.case.contactEmail = c.email || ''; } catch (e) { out.case.contactEmail = ''; } }
    // the fields the case form requires (shown in the Hub, missing ones flagged)
    out.mandatory = [];
    try {
      (rec.getFields() || []).forEach((fid) => {
        if (out.mandatory.length >= 40) return;
        let f = null; try { f = rec.getField({ fieldId: fid }); } catch (e) { return; }
        if (!f || !f.isMandatory || f.isDisplay === false || !f.label) return;
        const raw = v(fid), shown = t(fid) || (raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw === null || raw === undefined ? '' : raw));
        out.mandatory.push({ id: fid, label: String(f.label), value: shown.slice(0, 200), empty: !String(raw === null || raw === undefined ? '' : raw).trim() });
      });
    } catch (e) { out.errors.push('Required fields: ' + (e.message || String(e))); }
    out.statuses = optionsOf(rec, 'status');
    out.priorities = optionsOf(rec, 'priority');
    out.categories = optionsOf(rec, catFieldOf(rec));
    // Type: NetSuite's standard Category field (the AHT category is its own field), and the escalation list
    if (catFieldOf(rec) !== 'category') { out.case.typeField = 'category'; out.case.typeId = String(v('category') || ''); out.case.type = t('category'); out.types = optionsOf(rec, 'category'); } else out.types = [];
    out.escalation = { to: escLines(rec), options: escOptions(rec), message: String(v('escalationmessage') || '') };
    const scf = subcatFieldOf(rec);
    out.case.subcategoryField = scf; out.case.subcategoryId = scf ? String(v(scf) || '') : ''; out.case.subcategory = scf ? t(scf) : '';
    out.subcategories = scf ? optionsOf(rec, scf) : [];
    // the client's contacts (for the email address book) and the customer's own email address
    out.contacts = [];
    if (out.case.company) {
      try { out.contacts = contactsOf(out.case.company); } catch (e) { out.errors.push('contacts: ' + e.name); }
      try { const cu = search.lookupFields({ type: search.Type.CUSTOMER, id: out.case.company, columns: ['entityid', 'phone'] }); out.case.companyCode = String(cu.entityid || ''); out.case.companyPhone = String(cu.phone || ''); } catch (e) { /* optional */ }
      const pf = practiceField(out.case.company);
      if (pf) { try { const cu = search.lookupFields({ type: search.Type.CUSTOMER, id: out.case.company, columns: [String(pf)] }); const pv = cu[String(pf)]; out.case.practice = String(Array.isArray(pv) ? (pv[0] && pv[0].text) || '' : pv || ''); } catch (e) { /* optional */ } }
      try { const cu = search.lookupFields({ type: search.Type.CUSTOMER, id: out.case.company, columns: ['email'] }); out.case.companyEmail = cu.email || ''; } catch (e) { out.case.companyEmail = ''; }
    }
    // who clients see as the sender of Hub emails
    out.sender = { shared: false, name: '' };
    const fromEmp = param('custscript_aht_shc_from_emp');
    if (fromEmp && /^\d{1,12}$/.test(String(fromEmp))) {
      try { const em = search.lookupFields({ type: search.Type.EMPLOYEE, id: String(fromEmp), columns: ['entityid', 'email'] }); out.sender = { shared: true, name: String(em.entityid || ''), hasEmail: !!em.email }; } catch (e) { out.sender = { shared: true, name: '' }; }
    }
    // emails: full text, newest first
    out.messages = [];
    const filters = [['internalid', 'anyof', id]];
    const mcol = (name) => search.createColumn({ name, join: 'messages' });
    let rows = [];
    // one column NetSuite doesn't offer makes the whole search fail, so the columns are dropped one group at a time
    const base = [search.createColumn({ name: 'messagedate', join: 'messages', sort: search.Sort.DESC }), mcol('internalid'), mcol('author'), mcol('subject'), mcol('message'), mcol('isincoming')];
    const msgSearch = (extra) => () => search.create({ type: search.Type.SUPPORT_CASE, filters, columns: base.concat(extra.map(mcol)) }).run().getRange({ start: 0, end: 100 });
    try {
      rows = tryRun([msgSearch(['authoremail', 'recipientemail', 'cc', 'hasattachment']), msgSearch(['authoremail', 'recipientemail', 'cc']), msgSearch(['authoremail', 'recipientemail']), msgSearch(['authoremail']), msgSearch([])]);
    } catch (e) { out.errors.push('emails: ' + e.name); }
    const seen = {};
    rows.forEach((r) => {
      const mid = String(r.getValue({ name: 'internalid', join: 'messages' }) || '');
      if (!mid || seen[mid]) return; seen[mid] = 1;
      const g = (n) => { try { return r.getValue({ name: n, join: 'messages' }); } catch (e) { return ''; } };
      const inc = g('isincoming');
      out.messages.push({ id: mid, date: toIso(g('messagedate')), author: r.getText({ name: 'author', join: 'messages' }) || '', authorEmail: g('authoremail') || '',
        to: g('recipientemail') || '', cc: g('cc') || '', subject: g('subject') || '', body: textOf(g('message')).slice(0, 20000),
        html: out.messages.length < 40 && /<[a-z][\s\S]*>/i.test(String(g('message') || '')) ? String(g('message') || '').slice(0, 60000) : '',
        incoming: inc === '' || inc === null || inc === undefined ? null : (inc === true || inc === 'T'), attachments: [] });
    });
    // addresses NetSuite left out: read them from the emails themselves, and the sender's own email from their record
    const missing = out.messages.filter((m) => !m.authorEmail || (!m.to && !m.cc));
    if (missing.length) {
      const byId = {}; missing.forEach((m) => { byId[m.id] = m; });
      const mrow = (cols) => () => search.create({ type: search.Type.MESSAGE, filters: [['internalid', 'anyof', missing.map((m) => m.id)]], columns: ['internalid'].concat(cols) }).run().getRange({ start: 0, end: 200 });
      try {
        tryRun([
          mrow(['authoremail', 'recipientemail', 'cc', search.createColumn({ name: 'email', join: 'author' })]),
          mrow(['authoremail', 'recipientemail', 'cc']),
          mrow([search.createColumn({ name: 'email', join: 'author' })]),
        ]).forEach((r) => {
          const m = byId[String(r.getValue('internalid'))]; if (!m) return;
          const g = (n, j) => { try { return String((j ? r.getValue({ name: n, join: j }) : r.getValue(n)) || ''); } catch (e) { return ''; } };
          if (!m.authorEmail) m.authorEmail = g('authoremail') || g('email', 'author');
          if (!m.to) m.to = g('recipientemail');
          if (!m.cc) m.cc = g('cc');
        });
      } catch (e) { out.errors.push('email addresses: ' + e.name); }
    }
    // attachments on those emails (with the file type, so pictures without an extension are known too); if the joined
    // search isn't allowed, each email is read on its own (its Attachments list)
    if (out.messages.length) {
      const byId = {}; out.messages.forEach((m) => { byId[m.id] = m; });
      const col = (n2) => search.createColumn({ name: n2, join: 'attachments' });
      const add = (m, fid, name, size, type) => { if (!fid || !m || m.attachments.some((a) => a.id === String(fid))) return; m.attachments.push({ id: String(fid), name: name || 'file', size: Number(size || 0) * 1024, type: String(type || '') }); };
      let got = false;
      try {
        const rows = tryRun([
          () => search.create({ type: search.Type.MESSAGE, filters: [['internalid', 'anyof', out.messages.map((m) => m.id)]], columns: ['internalid', col('internalid'), col('name'), col('documentsize'), col('filetype')] }).run().getRange({ start: 0, end: 500 }),
          () => search.create({ type: search.Type.MESSAGE, filters: [['internalid', 'anyof', out.messages.map((m) => m.id)]], columns: ['internalid', col('internalid'), col('name'), col('documentsize')] }).run().getRange({ start: 0, end: 500 }),
        ]);
        rows.forEach((r) => { let t = ''; try { t = r.getValue(col('filetype')) || ''; } catch (e) { /* no type */ }
          add(byId[String(r.getValue('internalid'))], r.getValue(col('internalid')), r.getValue(col('name')), r.getValue(col('documentsize')), t); });
        got = true;
      } catch (e) { out.errors.push('email attachments: ' + e.name); }
      if (!got) {
        out.messages.slice(0, 30).forEach((m) => { try {
          const mr = record.load({ type: 'message', id: m.id });
          const n3 = mr.getLineCount({ sublistId: 'mediaitem' }) || 0;
          for (let i = 0; i < n3; i++) {
            const fid = mr.getSublistValue({ sublistId: 'mediaitem', fieldId: 'mediaitem', line: i });
            let name = ''; try { name = mr.getSublistText({ sublistId: 'mediaitem', fieldId: 'mediaitem', line: i }); } catch (e) { /* no name */ }
            add(m, fid, name, 0, '');
          }
        } catch (e) { /* leave this one */ } });
      }
    }
    // files attached to the case
    out.files = [];
    try {
      const fcols = (more) => [search.createColumn({ name: 'internalid', join: 'file' }), search.createColumn({ name: 'name', join: 'file' }), search.createColumn({ name: 'documentsize', join: 'file' }), search.createColumn({ name: 'created', join: 'file' })].concat(more ? [search.createColumn({ name: 'filetype', join: 'file' })] : []);
      tryRun([() => search.create({ type: search.Type.SUPPORT_CASE, filters, columns: fcols(true) }).run().getRange({ start: 0, end: 200 }), () => search.create({ type: search.Type.SUPPORT_CASE, filters, columns: fcols(false) }).run().getRange({ start: 0, end: 200 })])
        .forEach((r) => {
          const fid = r.getValue({ name: 'internalid', join: 'file' });
          if (fid) out.files.push({ id: String(fid), name: r.getValue({ name: 'name', join: 'file' }) || 'file', size: Number(r.getValue({ name: 'documentsize', join: 'file' }) || 0) * 1024, date: toIso(r.getValue({ name: 'created', join: 'file' })), type: (() => { try { return String(r.getValue({ name: 'filetype', join: 'file' }) || ''); } catch (e) { return ''; } })() });
        });
    } catch (e) { out.errors.push('files: ' + e.name); }
    // tasks on the case
    out.tasks = [];
    try {
      const tcols = ['internalid', 'title', 'status', 'duedate', 'assigned', 'priority', 'message', 'completeddate'].map((n) => search.createColumn({ name: n }));
      tryRun([
        () => search.create({ type: search.Type.TASK, filters: [['case.internalid', 'anyof', id]], columns: tcols }).run().getRange({ start: 0, end: 200 }),
        () => search.create({ type: search.Type.TASK, filters: [['supportcase', 'anyof', id]], columns: tcols }).run().getRange({ start: 0, end: 200 }),
      ]).forEach((r) => out.tasks.push({ id: String(r.getValue('internalid')), title: r.getValue('title') || '', status: r.getValue('status') || '', statusText: r.getText('status') || '',
        due: toIso(r.getValue('duedate')), assigned: r.getText('assigned') || '', priority: r.getText('priority') || '', notes: textOf(r.getValue('message')).slice(0, 8000), completed: toIso(r.getValue('completeddate')) }));
    } catch (e) { out.errors.push('tasks: ' + e.name); }
    // time logged in the case's tasks (and any older entries made on the case itself)
    out.time = [];
    try {
      const taskTitle = {}; out.tasks.forEach((t) => { taskTitle[t.id] = t.title; });
      const on = [id].concat(out.tasks.map((t) => t.id)).slice(0, 200);
      search.create({ type: search.Type.TIME_BILL, filters: [['casetaskevent', 'anyof', on]], columns: [search.createColumn({ name: 'date', sort: search.Sort.DESC }), 'employee', 'hours', 'memo', 'casetaskevent'] })
        .run().getRange({ start: 0, end: 300 }).forEach((r) => {
          const h = String(r.getValue('hours') || '');
          const m = /^(\d+):(\d{2})$/.exec(h);
          const at = String(r.getValue('casetaskevent') || '');
          out.time.push({ date: toIso(r.getValue('date')), who: r.getText('employee') || '', minutes: m ? Number(m[1]) * 60 + Number(m[2]) : Math.round(Number(h || 0) * 60), memo: r.getValue('memo') || '',
            taskId: at && at !== id ? at : '', task: at && at !== id ? (taskTitle[at] || r.getText('casetaskevent') || '') : '' });
        });
    } catch (e) { out.errors.push('time: ' + e.name); }
    return out;
  };

  const act = {
    case: (p) => caseFull(p.caseId),
    /* change the case status, and check NetSuite kept it: a quick field update first; if a workflow or script on the
       case put it back (or the quick update isn't allowed), the full record is saved, which runs NetSuite's own checks
       and reports why it can't be changed */
    setStatus: (p) => {
      const id = id12(p.caseId), status = id12(p.status);
      const now = () => { const v = search.lookupFields({ type: search.Type.SUPPORT_CASE, id, columns: ['status'] }).status; const x = Array.isArray(v) ? v[0] : v; return { id: String((x && x.value !== undefined ? x.value : x) || ''), name: String((x && x.text) || '') }; };
      let first = '';
      try { record.submitFields({ type: record.Type.SUPPORT_CASE, id, values: { status }, options: { ignoreMandatoryFields: true } }); }
      catch (e) { first = e.message || String(e); }
      if (now().id === status) return { ok: true, status, how: 'field' };
      try {
        const rec = loadCase(id);
        rec.setValue({ fieldId: 'status', value: status });
        rec.save({ ignoreMandatoryFields: true });
      } catch (e) { throw Object.assign(new Error('NetSuite would not change the status: ' + (e.message || String(e))), { name: 'AHT_STATUS' }); }
      const after = now();
      if (after.id === status) return { ok: true, status, how: 'record' };
      throw Object.assign(new Error('NetSuite kept the case at ' + (after.name || 'its old status') + '. A workflow or script on the case may be changing it back' + (first ? ' (' + first + ')' : '') + '. Ask the NetSuite administrator to check the case workflows.'), { name: 'AHT_STATUS' });
    },
    setDevops: (p) => {
      const id = id12(p.caseId), value = String(p.value || '').trim();
      if (value && !/^[\d ,;]{1,200}$/.test(value)) throw Object.assign(new Error('A DevOps number has digits only (separate several with commas).'), { name: 'AHT_BAD_VALUE' });
      const fieldId = devopsFieldOf(loadCase(id));
      if (!fieldId) throw Object.assign(new Error('No DevOps number field was found on the case. Set the DevOps number field (custscript_aht_shc_do_field) on the connector deployment.'), { name: 'AHT_NO_FIELD' });
      record.submitFields({ type: record.Type.SUPPORT_CASE, id, values: { [fieldId]: value }, options: { ignoreMandatoryFields: true } });
      return { ok: true, fieldId };
    },
    addTask: (p) => {
      const id = id12(p.caseId), title = String(p.title || '').trim().slice(0, 200);
      if (!title) throw Object.assign(new Error('Give the task a short title.'), { name: 'AHT_NO_TITLE' });
      return { ok: true, id: caseTask(id, { title, notes: p.notes, due: p.due, priority: p.priority, assigned: p.assigned, date: p.date, done: p.done !== false }) };
    },
    /* Auto-assign: give the case to the active employee with this email. */
    assignCase: (p) => {
      const id = id12(p.caseId), email = String(p.email || '').trim().toLowerCase();
      if (!/^[^\s@]{1,80}@[^\s@]{1,120}$/.test(email)) throw Object.assign(new Error('Give the consultant\'s email address.'), { name: 'AHT_BAD_VALUE' });
      let emp = null;
      // a consultant taking a case themselves (Grab): they are the signed-in user, so no employee search is needed
      // (many roles can't search employees: "You do not have permission to access employee data")
      const me = runtime.getCurrentUser();
      if (me && String(me.email || '').trim().toLowerCase() === email) emp = { id: String(me.id), name: me.name || '' };
      if (!emp) {
        try {
          search.create({ type: search.Type.EMPLOYEE, filters: [['email', 'is', email], 'AND', ['isinactive', 'is', 'F']], columns: ['internalid', 'entityid'] })
            .run().getRange({ start: 0, end: 2 }).forEach((r) => { if (!emp) emp = { id: String(r.id), name: r.getValue('entityid') || '' }; });
        } catch (e) {
          if (/permission/i.test(e.message || '')) throw Object.assign(new Error('Your NetSuite role can\'t look up other employees, so it can only take cases for you. Ask the NetSuite administrator to give the role Lists › Employees (View) to assign cases to others.'), { name: 'AHT_NO_EMPLOYEE_ACCESS' });
          throw e;
        }
      }
      if (!emp) throw Object.assign(new Error(`No active NetSuite employee has the email ${email}.`), { name: 'AHT_NO_EMPLOYEE' });
      // assigned to a support consultant: the Security check is ticked in the same save
      const values = { assigned: emp.id };
      let secField = '';
      if (p.securityCheck) { try { const rec = loadCase(id); secField = securityFieldOf(rec); if (secField) values[secField] = securityYes(rec, secField); } catch (e) { secField = ''; } }
      record.submitFields({ type: record.Type.SUPPORT_CASE, id, values, options: { ignoreMandatoryFields: true } });
      return { ok: true, employeeId: emp.id, name: emp.name, securityField: secField };
    },
    /* who put the case on its current owner's name, and when: the latest "Assigned To" change in the case's system
       notes (read only). The Hub uses it so it doesn't send a Teams message to someone who took a case themselves. */
    assignedBy: (p) => {
      const id = id12(p.caseId), out = { ok: true, by: '', byId: '', to: '', at: '' };
      try {
        const col = (name, x) => search.createColumn(Object.assign({ name, join: 'systemNotes' }, x || {}));
        const cDate = col('date', { sort: search.Sort.DESC }), cField = col('field'), cBy = col('name'), cNew = col('newvalue');
        search.create({ type: search.Type.SUPPORT_CASE, filters: [['internalid', 'anyof', id]], columns: [cDate, cField, cBy, cNew] })
          .run().getRange({ start: 0, end: 200 }).some((r) => {
            const f = String(r.getText(cField) || r.getValue(cField) || '');
            if (!/assign/i.test(f) || /date|escalat/i.test(f)) return false;
            out.by = String(r.getText(cBy) || ''); out.byId = String(r.getValue(cBy) || ''); out.to = String(r.getValue(cNew) || ''); out.at = String(r.getValue(cDate) || '');
            return true;
          });
      } catch (e) { out.note = 'System notes could not be read: ' + (e.message || String(e)); }
      return out;
    },
    /* sub categories that belong with a category (read only; nothing is saved) */
    subcats: (p) => {
      const rec = loadCase(p.caseId), scf = subcatFieldOf(rec);
      if (!scf) return { field: '', options: [] };
      if (p.category) rec.setValue({ fieldId: catFieldOf(rec), value: id12(p.category) });
      return { field: scf, options: optionsOf(rec, scf) };
    },
    setCategory: (p) => {
      const rec = loadCase(p.caseId);
      if (p.category !== undefined) rec.setValue({ fieldId: catFieldOf(rec), value: p.category ? id12(p.category) : '' });
      if (p.type !== undefined && catFieldOf(rec) !== 'category') rec.setValue({ fieldId: 'category', value: p.type ? id12(p.type) : '' });
      if (p.priority) rec.setValue({ fieldId: 'priority', value: id12(p.priority) });
      const scf = subcatFieldOf(rec);
      if (p.subcategory !== undefined) {
        if (!scf) throw Object.assign(new Error('No sub category field was found on the case. Set it on the connector deployment (custscript_aht_shc_subcat).'), { name: 'AHT_NO_FIELD' });
        rec.setValue({ fieldId: scf, value: p.subcategory ? id12(p.subcategory) : '' });
      }
      rec.save({ ignoreMandatoryFields: true });
      return { ok: true };
    },
    /* escalate the case to one or more people or departments (the case's Escalate To list) */
    escalate: (p) => {
      const rec = loadCase(p.caseId);
      const to = [].concat(p.to || []).slice(0, 10).map((x) => id12(x)).filter(Boolean);
      if (!to.length) throw bad('Choose who to escalate the case to.');
      const have = new Set(escLines(rec).map((x) => x.id));
      to.filter((id) => !have.has(id)).forEach((id) => {
        rec.selectNewLine({ sublistId: ESC });
        rec.setCurrentSublistValue({ sublistId: ESC, fieldId: 'escalatee', value: id });
        rec.commitLine({ sublistId: ESC });
      });
      const msg = clean(p.message, 3900);
      if (msg) { try { rec.setValue({ fieldId: 'escalationmessage', value: msg }); } catch (e) { /* no message field on this form */ } }
      const st = p.status ? id12(p.status) : statusNamed(rec, /escalat/i);
      if (st) rec.setValue({ fieldId: 'status', value: st });
      rec.save({ ignoreMandatoryFields: true });
      return { ok: true, status: st, to: escLines(loadCase(p.caseId)) };
    },
    /* take the case off one, several or all of the people or departments it's escalated to */
    deescalate: (p) => {
      const rec = loadCase(p.caseId);
      const rm = p.all ? null : new Set([].concat(p.remove || []).map((x) => id12(x)).filter(Boolean));
      if (rm && !rm.size) throw bad('Choose who to take the case off.');
      let removed = 0;
      for (let i = (rec.getLineCount({ sublistId: ESC }) || 0) - 1; i >= 0; i--) {
        const id = String(rec.getSublistValue({ sublistId: ESC, fieldId: 'escalatee', line: i }) || '');
        if (!rm || rm.has(id)) { rec.removeLine({ sublistId: ESC, line: i, ignoreRecalc: true }); removed++; }
      }
      const left = rec.getLineCount({ sublistId: ESC }) || 0;
      const st = p.status ? id12(p.status) : left ? '' : statusNamed(rec, /in\s*progress/i);
      if (st) rec.setValue({ fieldId: 'status', value: st });
      rec.save({ ignoreMandatoryFields: true });
      return { ok: true, removed, left, status: st };
    },
    /* hours logged per person in a period (yyyy-mm-dd to yyyy-mm-dd), on cases, tasks and events */
    timeTotals: (p) => {
      const ymd = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); if (!m) throw bad('Give the dates as yyyy-mm-dd.'); return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12); };
      const from = ymd(p.from), to = ymd(p.to);
      if (to < from || to - from > 370 * 86400000) throw bad('Choose a period of up to a year.');
      const F = (x) => format.format({ value: x, type: format.Type.DATE });
      const filters = [['date', 'within', F(from), F(to)], 'AND', ['casetaskevent', 'noneof', '@NONE@']];
      const by = {};
      let n = 0;
      const each = (withMail) => search.create({ type: search.Type.TIME_BILL, filters, columns: withMail ? ['employee', 'hours', search.createColumn({ name: 'email', join: 'employee' })] : ['employee', 'hours'] })
        .run().each((r) => {
          const emp = String(r.getValue('employee') || ''), h = String(r.getValue('hours') || ''), m = /^(\d+):(\d{2})$/.exec(h);
          const min = m ? Number(m[1]) * 60 + Number(m[2]) : Math.round(Number(h || 0) * 60);
          const k = emp || r.getText('employee') || '?';
          if (!by[k]) by[k] = { employee: emp, name: r.getText('employee') || '', email: withMail ? String(r.getValue({ name: 'email', join: 'employee' }) || '') : '', minutes: 0, entries: 0 };
          by[k].minutes += min; by[k].entries++;
          return ++n < 4000;
        });
      tryRun([() => each(true), () => { Object.keys(by).forEach((k) => delete by[k]); n = 0; return each(false); }]);
      return { from: p.from, to: p.to, people: Object.keys(by).map((k) => by[k]), more: n >= 4000 };
    },
    /* find a company by practice number, customer ID or name */
    searchCompany: (p) => {
      const q = clean(p.q, 60);
      if (q.length < 2) throw bad('Type at least 2 letters or digits.');
      const pf = practiceField();
      const or = [['entityid', 'contains', q], 'OR', ['companyname', 'contains', q], 'OR', ['accountnumber', 'contains', q]];
      if (pf) or.push('OR', [String(pf), 'contains', q]);
      const cols = ['internalid', 'entityid', 'companyname', 'phone', 'email'].concat(pf ? [String(pf)] : []);
      const rows = tryRun([
        () => search.create({ type: search.Type.CUSTOMER, filters: [['isinactive', 'is', 'F'], 'AND', or], columns: cols }).run().getRange({ start: 0, end: 25 }),
        () => search.create({ type: search.Type.CUSTOMER, filters: [['isinactive', 'is', 'F'], 'AND', [['entityid', 'contains', q], 'OR', ['companyname', 'contains', q]]], columns: ['internalid', 'entityid', 'companyname'] }).run().getRange({ start: 0, end: 25 }),
      ]);
      return { results: rows.map((r) => { const g = (n) => { try { return r.getText(n) || r.getValue(n) || ''; } catch (e) { return ''; } };
        return { id: String(r.id), code: String(g('entityid')), name: String(g('companyname') || g('entityid')), phone: String(g('phone')), email: String(g('email')), practice: pf ? String(g(String(pf))) : '' }; }) };
    },
    /* who is calling (read only): contacts and customers whose phone number ends in the same 9 digits (the number as
       3CX gives it: +27…, 0…, with or without spaces), with the contact's company */
    phoneLookup: (p) => {
      const digits = String(p.phone || '').replace(/\D/g, '');
      if (digits.length < 7) throw bad('That isn\'t a phone number.');
      const tail = digits.slice(-9);
      const F = (col) => [`formulatext: REGEXP_REPLACE({${col}}, '[^0-9]', '')`, 'contains', tail];
      const g = (r, n) => { try { return String(r.getText(n) || r.getValue(n) || ''); } catch (e) { return ''; } };
      const contacts = [], companies = [], seen = {};
      const run = (type, cols, phoneCols) => {
        const filters = [['isinactive', 'is', 'F'], 'AND', phoneCols.reduce((a, c, i) => (i ? a.concat(['OR', F(c)]) : [F(c)]), [])];
        try { return search.create({ type, filters, columns: cols }).run().getRange({ start: 0, end: 20 }); }
        catch (e) {   // no formula filters on this account: the number as typed
          const plain = [['isinactive', 'is', 'F'], 'AND', phoneCols.reduce((a, c, i) => (i ? a.concat(['OR', [c, 'contains', tail.slice(-7)]]) : [[c, 'contains', tail.slice(-7)]]), [])];
          try { return search.create({ type, filters: plain, columns: cols }).run().getRange({ start: 0, end: 20 }); } catch (e2) { return []; }
        }
      };
      run(search.Type.CONTACT, ['internalid', 'entityid', 'firstname', 'lastname', 'email', 'phone', 'mobilephone', 'company'], ['phone', 'mobilephone', 'officephone']).forEach((r) => {
        let co = ''; try { co = String(r.getValue('company') || ''); } catch (e) { co = ''; }
        contacts.push({ id: String(r.id), name: [g(r, 'firstname'), g(r, 'lastname')].filter(Boolean).join(' ') || g(r, 'entityid'), email: g(r, 'email'), phone: g(r, 'phone') || g(r, 'mobilephone'), companyId: co, companyName: co ? g(r, 'company') : '' });
      });
      const pf = practiceField();
      run(search.Type.CUSTOMER, ['internalid', 'entityid', 'companyname', 'phone', 'email'].concat(pf ? [String(pf)] : []), ['phone', 'altphone', 'mobilephone']).forEach((r) => {
        if (seen[r.id]) return; seen[r.id] = 1;
        companies.push({ id: String(r.id), code: g(r, 'entityid'), name: g(r, 'companyname') || g(r, 'entityid'), phone: g(r, 'phone'), practice: pf ? g(r, String(pf)) : '', why: 'the client\'s phone number' });
      });
      contacts.forEach((c) => { if (c.companyId && !seen[c.companyId]) { seen[c.companyId] = 1; companies.push({ id: c.companyId, code: '', name: c.companyName, phone: '', practice: '', why: `${c.name}'s number` }); } });
      return { ok: true, contacts, companies: companies.filter((c) => !/anonymous\s*acc/i.test(c.name)) };
    },
    /* ---------- a new case from the Hub ----------
       newCaseForm (read only, nothing is saved): the fields of a new case on the user's case form, with their choices,
       which ones the form requires, and, for a chosen company and category, the company's contacts and the sub
       categories that go with it. createCase saves it, with NetSuite's own required-field checks. */
    newCaseForm: (p) => {
      const rec = record.create({ type: record.Type.SUPPORT_CASE, isDynamic: true });
      const company = p.company ? id12(p.company) : '';
      if (company) { try { rec.setValue({ fieldId: 'company', value: company }); } catch (e) { /* the form decides */ } }
      const cat = catFieldOf(rec), scf = subcatFieldOf(rec), sec = securityFieldOf(rec), dvf = devopsFieldOf(rec);
      if (p.category) { try { rec.setValue({ fieldId: cat, value: id12(p.category) }); } catch (e) { /* not a choice */ } }
      const HANDLED = { title: 'Subject', company: 'Company', contact: 'Contact', email: 'Email', phone: 'Phone', status: 'Status', priority: 'Priority', origin: 'Origin', profile: 'Profile', incomingmessage: 'Description', assigned: 'Assigned to' };
      const SKIP = /^(casenumber|createddate|lastmodifieddate|startdate|enddate|lastreopeneddate|timeelapsed|timeopen|timetoassign|timetoclose|externalid|customform|entityid|id|stage|escalationmessage|internalonly|outgoingmessage|emailform|helpdesk|isinactive|subsidiary)$/i;
      const fields = [];
      const fieldOf = (fid, labelHint) => {
        let f = null; try { f = rec.getField({ fieldId: fid }); } catch (e) { return null; }
        if (!f || f.isDisplay === false) return null;
        const type = String(f.type || '').toLowerCase();
        const x = { id: fid, label: String(labelHint || f.label || fid), type, required: !!f.isMandatory, value: '' };
        try { const v0 = rec.getValue({ fieldId: fid }); x.value = v0 === null || v0 === undefined ? '' : (v0 instanceof Date ? v0.toISOString().slice(0, 10) : String(v0)); } catch (e) { /* none */ }
        if (!/^(company|assigned|contact)$/.test(fid) && !/^(text|textarea|email|phone|date|datetime|checkbox|integer|float|currency|percent|url|longtext|richtext)$/.test(type)) { const opts = optionsOf(rec, fid); if (opts.length) x.options = opts.slice(0, 400); }
        return x;
      };
      Object.keys(HANDLED).forEach((fid) => { const x = fieldOf(fid, HANDLED[fid]); if (x) { x.std = true; fields.push(x); } });
      [[cat, 'category'], [scf, 'subcategory'], [catFieldOf(rec) !== 'category' ? 'category' : '', 'type'], [sec, 'security'], [dvf, 'devops']].forEach(([fid, role]) => {
        if (!fid || fields.some((x) => x.id === fid)) return;
        const x = fieldOf(fid); if (x) { x.role = role; fields.push(x); }
      });
      // anything else the case form requires
      try {
        (rec.getFields() || []).forEach((fid) => {
          if (fields.length >= 60 || fields.some((x) => x.id === fid) || SKIP.test(fid)) return;
          let f = null; try { f = rec.getField({ fieldId: fid }); } catch (e) { return; }
          if (!f || !f.isMandatory || f.isDisplay === false || !f.label) return;
          const x = fieldOf(fid); if (x) fields.push(x);
        });
      } catch (e) { /* the standard ones are enough */ }
      const out = { fields, catField: cat, subcatField: scf, secField: sec, devopsField: dvf };
      if (company) { try { out.contacts = contactsOf(company); } catch (e) { out.contacts = []; } }
      return out;
    },
    createCase: (p) => {
      const v = p.values || {};
      const title = clean(v.title, 250);
      if (!title) throw bad('Give the case a subject.');
      const company = v.company ? id12(v.company) : '';
      if (!company) throw bad('Choose the client (company).');
      const rec = record.create({ type: record.Type.SUPPORT_CASE, isDynamic: true });
      rec.setValue({ fieldId: 'company', value: company });            // first: the contact and other fields depend on it
      if (v.contact) { try { rec.setValue({ fieldId: 'contact', value: id12(v.contact) }); } catch (e) { throw bad('That contact doesn\'t belong to the client.'); } }
      rec.setValue({ fieldId: 'title', value: title });
      const cat = catFieldOf(rec);
      // the category before the sub category (its choices depend on it)
      const order = Object.keys(v).filter((k) => !/^(company|contact|title|assignedEmail|securityCheck)$/.test(k)).sort((a, b) => (a === cat ? -1 : b === cat ? 1 : 0));
      order.forEach((fid) => {
        if (!/^[a-z0-9_]{1,60}$/i.test(fid)) return;
        let f = null; try { f = rec.getField({ fieldId: fid }); } catch (e) { return; }
        if (!f) return;
        const type = String(f.type || '').toLowerCase(), raw = v[fid];
        if (raw === '' || raw === null || raw === undefined) return;
        let val = raw;
        if (type === 'checkbox') val = raw === true || raw === 'T' || raw === 'true';
        else if (/select/.test(type)) val = id12(raw);
        else if (type === 'date') val = ymd(raw);
        else if (fid === 'incomingmessage') val = String(raw).slice(0, 100000);
        else val = clean(raw, /textarea|longtext|richtext/.test(type) ? 4000 : 300);
        try { rec.setValue({ fieldId: fid, value: val }); }
        catch (e) { throw bad(`${f.label || fid}: ${e.message || 'NetSuite didn\'t accept that value.'}`); }
      });
      // assigned to: yourself without an employee search (roles that can't see employees), someone else by email
      let emp = null;
      const em = String(v.assignedEmail || '').trim().toLowerCase();
      if (em) {
        const me = runtime.getCurrentUser();
        if (String(me.email || '').toLowerCase() === em) emp = { id: String(me.id), name: me.name || '' };
        else { try { emp = employeeByEmail(em); } catch (e) { throw bad('Your NetSuite role can\'t look up other employees, so you can only assign the new case to yourself (or leave it unassigned).'); } }
        if (!emp) throw bad(`No active NetSuite employee has the email ${em}.`);
        rec.setValue({ fieldId: 'assigned', value: emp.id });
        if (v.securityCheck) { const sf = securityFieldOf(rec); if (sf) { try { rec.setValue({ fieldId: sf, value: securityYes(rec, sf) }); } catch (e) { /* the case is still made */ } } }
      }
      let id;
      try { id = String(rec.save({ ignoreMandatoryFields: false })); }
      catch (e) { throw Object.assign(new Error('NetSuite didn\'t save the case: ' + (e.message || e.name)), { name: 'AHT_NOT_SAVED' }); }
      let number = '';
      try { number = String(search.lookupFields({ type: search.Type.SUPPORT_CASE, id, columns: ['casenumber'] }).casenumber || ''); } catch (e) { /* the id is enough */ }
      return { ok: true, id, number, assigned: emp ? emp.name : '' };
    },
    /* tick the case's Security check (a case put on a support consultant's name outside the Hub) */
    securityCheck: (p) => {
      const id = id12(p.caseId), rec = loadCase(id), f = securityFieldOf(rec);
      if (!f) throw Object.assign(new Error('No Security checked field was found on the case. Set it on the connector deployment (custscript_aht_shc_sec).'), { name: 'AHT_NO_FIELD' });
      record.submitFields({ type: record.Type.SUPPORT_CASE, id, values: { [f]: securityYes(rec, f) }, options: { ignoreMandatoryFields: true } });
      return { ok: true, field: f };
    },
    /* who the client probably is (read only): the contact with the sender's email address, customers with that email
       (or, for a company domain, an address at it), and practice numbers named in the email or description */
    suggestClient: (p) => {
      const mail = clean(p.email, 254).toLowerCase(), text = clean(p.text, 4000);
      const dom = (mail.split('@')[1] || '').trim();
      const PUBLIC = /^(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|aol|mweb|telkomsa|webmail|vodamail|iafrica|absamail|lantic|polka|xsinet|global|protonmail|zoho|gmx|mail)\./i;
      const companies = [], contacts = [], seen = new Set();
      const addCo = (id, name, code, practice, why) => { id = String(id || ''); if (!id || seen.has(id) || /anonymous\s*acc/i.test(name || '')) return; seen.add(id); companies.push({ id, name: String(name || code || ''), code: String(code || ''), practice: String(practice || ''), why }); };
      const pf = practiceField();
      const g = (r, n, join) => { try { return (join ? r.getText({ name: n, join }) || r.getValue({ name: n, join }) : r.getText(n) || r.getValue(n)) || ''; } catch (e) { return ''; } };
      if (mail) {
        try {
          search.create({ type: search.Type.CONTACT, filters: [['email', 'is', mail], 'AND', ['isinactive', 'is', 'F']], columns: ['internalid', 'entityid', 'email', 'company'] })
            .run().getRange({ start: 0, end: 10 }).forEach((r) => {
              let coId = ''; try { coId = r.getValue('company'); } catch (e) { /* none */ }
              const coName = g(r, 'company');
              contacts.push({ id: String(r.id), name: String(g(r, 'entityid')), email: String(g(r, 'email')), companyId: String(coId || ''), companyName: String(coName || '') });
              if (coId) addCo(coId, coName, '', '', 'the sender is a contact there');
            });
        } catch (e) { /* no contact access */ }
        try {
          const f = dom && !PUBLIC.test(dom) ? [['email', 'is', mail], 'OR', ['email', 'contains', '@' + dom]] : [['email', 'is', mail]];
          search.create({ type: search.Type.CUSTOMER, filters: [['isinactive', 'is', 'F'], 'AND', f], columns: ['internalid', 'entityid', 'companyname', 'email'].concat(pf ? [String(pf)] : []) })
            .run().getRange({ start: 0, end: 10 }).forEach((r) => addCo(r.id, g(r, 'companyname') || g(r, 'entityid'), g(r, 'entityid'), pf ? g(r, String(pf)) : '', String(g(r, 'email')).toLowerCase() === mail ? 'the client\'s email address' : 'same email domain (@' + dom + ')'));
        } catch (e) { /* no customer access */ }
      }
      if (pf && text) {
        const nums = [...new Set((text.match(/\b\d{6,7}\b/g) || []))].slice(0, 5);
        nums.forEach((n) => { try {
          search.create({ type: search.Type.CUSTOMER, filters: [['isinactive', 'is', 'F'], 'AND', [String(pf), 'contains', n]], columns: ['internalid', 'entityid', 'companyname', String(pf)] })
            .run().getRange({ start: 0, end: 5 }).forEach((r) => addCo(r.id, g(r, 'companyname') || g(r, 'entityid'), g(r, 'entityid'), g(r, String(pf)), 'practice number ' + n + ' in the email'));
        } catch (e) { /* skip */ } });
      }
      return { ok: true, companies: companies.slice(0, 10), contacts };
    },
    setCompany: (p) => {
      const id = id12(p.caseId), company = id12(p.companyId);
      const values = { company };
      values.contact = p.contactId ? id12(p.contactId) : '';     // the old contact belongs to the old company
      record.submitFields({ type: record.Type.SUPPORT_CASE, id, values, options: { ignoreMandatoryFields: true } });
      return { ok: true };
    },
    addContact: (p) => {
      const id = id12(p.caseId);
      const first = clean(p.firstName, 32), last = clean(p.lastName, 32), mail = clean(p.email, 254).toLowerCase();
      if (!first && !last) throw bad('Give the contact a name.');
      if (mail && !/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(mail)) throw bad('That email address doesn\'t look right.');
      const cs = search.lookupFields({ type: search.Type.SUPPORT_CASE, id, columns: ['company'] });
      const co = (cs.company && cs.company[0] && cs.company[0].value) || '';
      if (!co) throw bad('The case has no company yet. Link the company first.');
      const c = record.create({ type: record.Type.CONTACT, isDynamic: true });
      c.setValue({ fieldId: 'company', value: co });
      if (first) c.setValue({ fieldId: 'firstname', value: first });
      if (last) c.setValue({ fieldId: 'lastname', value: last });
      try { c.setValue({ fieldId: 'entityid', value: [first, last].filter(Boolean).join(' ') }); } catch (e) { /* auto-numbered */ }
      if (mail) c.setValue({ fieldId: 'email', value: mail });
      if (p.phone) c.setValue({ fieldId: 'phone', value: clean(p.phone, 30) });
      if (p.title) c.setValue({ fieldId: 'title', value: clean(p.title, 60) });
      const cid = String(c.save({ ignoreMandatoryFields: true }));
      if (p.setOnCase) record.submitFields({ type: record.Type.SUPPORT_CASE, id, values: { contact: cid }, options: { ignoreMandatoryFields: true } });
      return { ok: true, id: cid };
    },
    /* Schedules of one or more people (max 60), from–to (yyyy-mm-dd). Only arrangements made in the Hub. */
    schedList: (p) => {
      const emails = [...new Set((Array.isArray(p.emails) ? p.emails : []).map((e) => String(e || '').trim().toLowerCase()).filter((e) => EMAIL.test(e)))].slice(0, 60);
      if (!emails.length) throw Object.assign(new Error('Give at least one email address.'), { name: 'AHT_BAD_VALUE' });
      const from = ymd(p.from), to = ymd(p.to);
      if (to - from > 400 * 864e5 || to < from) throw Object.assign(new Error('Pick a period of at most about a year.'), { name: 'AHT_BAD_DATE' });
      const emps = {}, people = {};
      emails.forEach((em) => { const e = employeeByEmail(em); people[em] = { email: em, name: e ? e.name : '', found: !!e, items: [] }; if (e) emps[e.id] = em; });
      const ids = Object.keys(emps);
      if (ids.length) {
        const s2 = search.create({ type: search.Type.CALENDAR_EVENT,
          filters: [['organizer', 'anyof', ids], 'AND', ['startdate', 'within', format.format({ value: from, type: format.Type.DATE }), format.format({ value: to, type: format.Type.DATE })], 'AND', ['message', 'contains', '[AHT-Hub:']],
          columns: ['title', 'startdate', 'starttime', 'organizer', 'message', 'status', 'lastmodifieddate'] });
        s2.run().each((r) => {
          const em = emps[String(r.getValue('organizer'))]; if (!em) return true;
          const msg = String(r.getValue('message') || ''), m = SCHED_MARK.exec(msg); if (!m) return true;
          const st = String(r.getValue('status') || '').toUpperCase();
          if (st === 'CANCELLED') { people[em].items.push({ id: m[1], nsId: String(r.id), cancelled: true }); return true; }
          people[em].items.push({ id: m[1], nsId: String(r.id), type: SCHED_TYPES.includes(m[2]) ? m[2] : 'Other', title: r.getValue('title') || '', date: ymdOf(r.getValue('startdate')), time: hhmm(r.getText('starttime') || r.getValue('starttime')),
            caseKey: m[3], devopsId: m[4], done: m[5] === '1', client: m[6], notes: msg.replace(SCHED_MARK, '').trim().slice(0, 2000), modified: toIso(r.getValue('lastmodifieddate')) });
          return true;
        });
      }
      return { people };
    },
    /* Create or update one arrangement as an event of the person (organizer). */
    schedSave: (p) => {
      const it = p.item || {}, em = String(p.email || '').trim().toLowerCase();
      if (!EMAIL.test(em)) throw Object.assign(new Error('Give the person\'s email address.'), { name: 'AHT_BAD_VALUE' });
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(String(it.id || ''))) throw Object.assign(new Error('The arrangement has no valid ID.'), { name: 'AHT_BAD_VALUE' });
      if (!/^\d{2}:\d{2}$/.test(String(it.time || ''))) throw Object.assign(new Error('Pick a valid time.'), { name: 'AHT_BAD_DATE' });
      ymd(it.date);                                                       // refuses a bad date
      const emp = employeeByEmail(em);
      if (!emp) throw Object.assign(new Error(`No active NetSuite employee has the email ${em}.`), { name: 'AHT_NO_EMPLOYEE' });
      const rec = it.nsId ? record.load({ type: record.Type.CALENDAR_EVENT, id: id12(it.nsId), isDynamic: true }) : record.create({ type: record.Type.CALENDAR_EVENT, isDynamic: true });
      if (it.nsId) { const old = String(rec.getValue({ fieldId: 'message' }) || ''); const m = SCHED_MARK.exec(old); if (!m || m[1] !== it.id) throw Object.assign(new Error('That NetSuite event isn\'t this Hub arrangement.'), { name: 'AHT_BAD_ID' }); }
      rec.setValue({ fieldId: 'title', value: markClean(it.title, 200) || 'Arrangement' });
      try { rec.setValue({ fieldId: 'organizer', value: emp.id }); } catch (e) { /* the user's own event */ }
      try { rec.setValue({ fieldId: 'timedevent', value: true }); } catch (e) { /* older accounts */ }
      setWhen(rec, 'startdate', it.date);
      const [h, mi] = it.time.split(':').map(Number), mins = Math.max(5, Math.min(480, Number(it.minutes) || 15)), end = h * 60 + mi + mins;
      setWhen(rec, 'starttime', it.date, it.time);
      setWhen(rec, 'endtime', it.date, `${String(Math.min(23, Math.floor(end / 60))).padStart(2, '0')}:${String(end >= 24 * 60 ? 59 : end % 60).padStart(2, '0')}`);
      try { rec.setValue({ fieldId: 'status', value: 'CONFIRMED' }); } catch (e) { /* default */ }
      try { rec.setValue({ fieldId: 'accesslevel', value: 'PUBLIC' }); } catch (e) { /* default */ }
      if (it.caseId && /^\d{1,12}$/.test(String(it.caseId))) { try { rec.setValue({ fieldId: 'supportcase', value: String(it.caseId) }); } catch (e) { /* optional */ } }
      const type = SCHED_TYPES.includes(it.type) ? it.type : 'Other';
      rec.setValue({ fieldId: 'message', value: `${String(it.notes || '').slice(0, 3000)}\n\n[AHT-Hub:${it.id}|${type}|${markClean(it.caseKey, 20)}|${markClean(it.devopsId, 12)}|${it.done ? 1 : 0}|${markClean(it.client, 120)}]` });
      const id = String(rec.save({ ignoreMandatoryFields: true }));
      return { ok: true, nsId: id, employee: emp.name };
    },
    /* A deleted arrangement: the event is set to Cancelled (nothing is deleted in NetSuite). */
    schedCancel: (p) => {
      const id = id12(p.nsId);
      const r = search.lookupFields({ type: search.Type.CALENDAR_EVENT, id, columns: ['message'] });
      const m = SCHED_MARK.exec(String(r.message || ''));
      if (!m || m[1] !== String(p.id || '')) throw Object.assign(new Error('That NetSuite event isn\'t this Hub arrangement.'), { name: 'AHT_BAD_ID' });
      record.submitFields({ type: record.Type.CALENDAR_EVENT, id, values: { status: 'CANCELLED' }, options: { ignoreMandatoryFields: true } });
      return { ok: true };
    },
    /* The descriptions of up to 200 cases (read only), so the Hub can link DevOps numbers named in them. */
    caseTexts: (p) => {
      const ids = [...new Set((Array.isArray(p.caseIds) ? p.caseIds : []).map((x) => String(x)).filter((x) => /^\d{1,12}$/.test(x)))].slice(0, 200);
      const texts = {}, emails = {};
      if (!ids.length) return { texts, emails };
      // the email address on each case (where the client wrote from), also when NetSuite didn't link the customer
      try { search.create({ type: search.Type.SUPPORT_CASE, filters: [['internalid', 'anyof', ids]], columns: ['internalid', 'email'] }).run().each((r) => { const e = String(r.getValue('email') || '').trim(); if (e) emails[String(r.id)] = e.slice(0, 200); return true; }); }
      catch (e) { /* no email column on this account: the descriptions still help */ }
      // the description is "incomingmessage" on the case; some accounts only offer it as "message" in searches
      const bySearch = (col) => { search.create({ type: search.Type.SUPPORT_CASE, filters: [['internalid', 'anyof', ids]], columns: ['internalid', col] })
        .run().each((r) => { texts[String(r.id)] = textOf(r.getValue(col)).slice(0, 4000); return true; }); return true; };
      try { tryRun([() => bySearch('incomingmessage'), () => bySearch('message')]); }
      catch (e) {
        // last resort: one case at a time (at most 40 per request)
        ids.slice(0, 40).forEach((id) => { try { const f = search.lookupFields({ type: search.Type.SUPPORT_CASE, id, columns: ['incomingmessage'] }); texts[id] = textOf(f.incomingmessage).slice(0, 4000); } catch (e2) { /* skip */ } });
      }
      return { texts, emails };
    },
    completeTask: (p) => {
      taskSubmit(id12(p.taskId), { status: 'COMPLETE' });
      return { ok: true };
    },
    /* Time goes inside a task (activity) on the case: the task chosen in the Hub, or a new task made for it. */
    logTime: (p) => {
      const id = id12(p.caseId), minutes = Math.round(Number(p.minutes));
      if (!(minutes > 0 && minutes <= 24 * 60)) throw Object.assign(new Error('Enter the time spent, more than 0 and at most 24 hours.'), { name: 'AHT_BAD_TIME' });
      const user = runtime.getCurrentUser();
      let taskId = p.taskId ? id12(p.taskId) : '', newTask = false;
      let company = '';
      try { const c = search.lookupFields({ type: search.Type.SUPPORT_CASE, id, columns: ['company'] }); const co = c.company && c.company[0]; if (co) company = co.value; } catch (e) { /* optional */ }
      if (taskId) {
        // the task must belong to this case
        let ok = false;
        try { const t = search.lookupFields({ type: search.Type.TASK, id: taskId, columns: ['supportcase'] }); const sc = t.supportcase && t.supportcase[0]; ok = !sc || String(sc.value) === id; } catch (e) { ok = false; }
        if (!ok) throw Object.assign(new Error('That task is not on this case.'), { name: 'AHT_BAD_TASK' });
      } else {
        const memo = String(p.memo || '').trim();
        // NetSuite only accepts time on an open task: make it open, and complete it once the time is in
        taskId = caseTask(id, { title: String(p.taskTitle || memo || 'Support work').trim().slice(0, 200), notes: p.notes || memo, due: p.due, priority: p.priority, date: p.date, done: false, company });
        newTask = true;
      }
      // an existing task that is already completed: open it for the time entry, then complete it again
      let reclose = false;
      if (!newTask) { try { const st = search.lookupFields({ type: search.Type.TASK, id: taskId, columns: ['status'] }).status; const v = Array.isArray(st) ? (st[0] && st[0].value) : st; if (String(v).toUpperCase() === 'COMPLETE') { record.submitFields({ type: record.Type.TASK, id: taskId, values: { status: 'PROGRESS' }, options: { ignoreMandatoryFields: true } }); reclose = true; } } catch (e) { /* leave it */ } }
      const tb = record.create({ type: record.Type.TIME_BILL, isDynamic: true });
      tb.setValue({ fieldId: 'employee', value: user.id });
      try { if (company) tb.setValue({ fieldId: 'customer', value: company }); } catch (e) { /* optional */ }
      tb.setValue({ fieldId: 'trandate', value: p.date ? ymd(p.date) : new Date() });
      const hhmm = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
      try { tb.setText({ fieldId: 'hours', text: hhmm }); } catch (e) { tb.setValue({ fieldId: 'hours', value: Math.round(minutes / 60 * 100) / 100 }); }
      tb.setValue({ fieldId: 'casetaskevent', value: taskId });     // the time sits inside the task
      const item = param('custscript_aht_shc_time_item'); if (item) tb.setValue({ fieldId: 'item', value: item });
      if (p.memo) tb.setValue({ fieldId: 'memo', value: String(p.memo).slice(0, 999) });
      const tbId = String(tb.save({ ignoreMandatoryFields: false }));
      if ((newTask && p.done !== false) || reclose) { try { taskSubmit(taskId, { status: 'COMPLETE' }); } catch (e) { /* the time is saved; the task stays open */ } }
      return { ok: true, id: tbId, taskId, newTask, completed: (newTask && p.done !== false) || reclose };
    },
    sendEmail: (p) => {
      const id = id12(p.caseId);
      const list = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,;\s]+/)).map((x) => String(x).trim()).filter(Boolean);
      const to = list(p.to), cc = list(p.cc);
      if (!to.length) throw Object.assign(new Error('Add at least one email address in To.'), { name: 'AHT_NO_TO' });
      const bad = to.concat(cc).filter((x) => !EMAIL.test(x));
      if (bad.length) throw Object.assign(new Error('Check these email addresses: ' + bad.join(', ')), { name: 'AHT_BAD_EMAIL' });
      if (to.length + cc.length > 20) throw Object.assign(new Error('At most 20 recipients.'), { name: 'AHT_TOO_MANY' });
      const subject = String(p.subject || '').trim().slice(0, 300), body = String(p.body || '').trim();
      if (!subject || !body) throw Object.assign(new Error('Add a subject and a message.'), { name: 'AHT_EMPTY' });
      const TYPES = { pdf: 'PDF', png: 'PNGIMAGE', jpg: 'JPGIMAGE', jpeg: 'JPGIMAGE', gif: 'GIFIMAGE', xlsx: 'EXCEL', xls: 'EXCEL', docx: 'WORD', doc: 'WORD', csv: 'CSV', txt: 'PLAINTEXT', zip: 'ZIP', xml: 'XMLDOC', json: 'JSON', msg: 'MESSAGERFC', eml: 'MESSAGERFC' };
      let total = 0;
      const files = (p.attachments || []).slice(0, 10).map((a) => {
        const ext = String(a.name || '').split('.').pop().toLowerCase();
        const ft = file.Type[TYPES[ext] || 'MISCBINARY'] || file.Type.MISCBINARY;
        total += String(a.base64 || '').length * 0.75;
        const textType = ['csv', 'txt', 'xml', 'json'].indexOf(ext) >= 0;
        return file.create({ name: String(a.name || 'file').replace(/[\\/:*?"<>|]/g, '_').slice(0, 150), fileType: ft,
          contents: textType ? encode.convert({ string: String(a.base64 || ''), inputEncoding: encode.Encoding.BASE_64, outputEncoding: encode.Encoding.UTF_8 }) : String(a.base64 || '') });
      });
      if (total > MAX_FILE) throw Object.assign(new Error('Attachments can be at most 5 MB in total.'), { name: 'AHT_TOO_BIG' });
      const user = runtime.getCurrentUser();
      // send from the shared support sender when one is set, so the client never sees the consultant's own address
      const fromEmp = param('custscript_aht_shc_from_emp');
      const author = fromEmp && /^\d{1,12}$/.test(String(fromEmp)) ? Number(fromEmp) : user.id;
      // pictures in the message: «Picture 1» in the text becomes the picture
      let html = htmlOf(body);
      const pics = (p.inline || []).slice(0, 10);
      const folder = param('custscript_aht_shc_img_folder');
      let domain = '';
      if (pics.length && folder && /^\d{1,12}$/.test(String(folder))) { try { domain = url.resolveDomain({ hostType: url.HostType.APPLICATION }); } catch (e) { domain = ''; } }
      pics.forEach((pic, i) => {
        const ext = String(pic.name || '').split('.').pop().toLowerCase();
        if (['png', 'jpg', 'jpeg', 'gif'].indexOf(ext) < 0) throw Object.assign(new Error('Pictures in the message can be PNG, JPG or GIF.'), { name: 'AHT_BAD_PICTURE' });
        total += String(pic.base64 || '').length * 0.75;
        const marker = esc(String(pic.marker || ''));
        const name = String(pic.name || 'picture.png').replace(/[\\/:*?"<>|]/g, '_').slice(0, 120);
        const ft = file.Type[TYPES[ext]];
        let tag = '';
        if (domain) {
          try {
            const f = file.create({ name: 'hub-' + id + '-' + Date.now() + '-' + i + '-' + name, fileType: ft, contents: String(pic.base64 || ''), folder: Number(folder), isOnline: true });
            const fid = f.save();
            const u = file.load({ id: fid }).url;
            tag = '<img src="https://' + domain + u + '" alt="' + esc(name) + '" style="max-width:100%;height:auto">';
          } catch (e) { tag = ''; }
        }
        if (!tag) { files.push(file.create({ name, fileType: ft, contents: String(pic.base64 || '') })); tag = '<i>(picture attached: ' + esc(name) + ')</i>'; }
        html = marker ? html.split(marker).join(tag) : html + '<br>' + tag;
      });
      if (total > MAX_FILE) throw Object.assign(new Error('Attachments and pictures can be at most 5 MB in total.'), { name: 'AHT_TOO_BIG' });
      const opts = { author, recipients: to, subject, body: html, relatedRecords: { activityId: Number(id) } };
      if (cc.length) opts.cc = cc;
      if (files.length) opts.attachments = files;
      const replyTo = param('custscript_aht_shc_reply_to'); if (replyTo && EMAIL.test(replyTo)) opts.replyTo = replyTo;
      email.send(opts);
      if (p.status) record.submitFields({ type: record.Type.SUPPORT_CASE, id, values: { status: id12(p.status) }, options: { ignoreMandatoryFields: true } });
      return { ok: true };
    },
    file: (p) => {
      const f = file.load({ id: id12(p.fileId) });
      if (f.size > MAX_FILE) throw Object.assign(new Error('This file is larger than 5 MB. Open it in NetSuite instead.'), { name: 'AHT_TOO_BIG' });
      const TEXT = ['PLAINTEXT', 'CSV', 'HTMLDOC', 'XMLDOC', 'JSON', 'JAVASCRIPT', 'STYLESHEET'];
      const raw = f.getContents();
      const isText = TEXT.indexOf(String(f.fileType)) >= 0;
      return { name: f.name, fileType: String(f.fileType), size: f.size, base64: isText ? encode.convert({ string: raw, inputEncoding: encode.Encoding.UTF_8, outputEncoding: encode.Encoding.BASE_64 }) : raw };
    },
  };

  /** POST from the live window: { action, params, reqId } with header X-AHT-Hub: 1. */
  const onAction = (request, response) => {
    response.setHeader({ name: 'Content-Type', value: 'application/json; charset=utf-8' });
    const user = runtime.getCurrentUser();
    const hdr = {}; Object.keys(request.headers || {}).forEach((k) => { hdr[k.toLowerCase()] = request.headers[k]; });
    if (String(hdr['x-aht-hub'] || '') !== '1') { response.write(JSON.stringify({ error: 'Not allowed.' })); return; }
    let m; try { m = JSON.parse(request.body || '{}'); } catch (e) { response.write(JSON.stringify({ error: 'Bad request.' })); return; }
    const action = String(m.action || ''), reqId = String(m.reqId || '').slice(0, 80);
    if (ACTIONS.indexOf(action) < 0) { response.write(JSON.stringify({ error: 'Unknown action.' })); return; }
    const isWrite = WRITES.indexOf(action) >= 0;
    let store = null;
    if (isWrite && reqId) {
      try { store = cache.getCache({ name: 'aht_hub_writes', scope: cache.Scope.PRIVATE }); const done = store.get({ key: `${user.id}:${reqId}` }); if (done) { response.write(done); return; } } catch (e) { store = null; }
    }
    let out;
    try { out = JSON.stringify({ data: act[action](m.params || {}) }); }
    catch (e) {
      const friendly = /^AHT_/.test(e.name || '') ? e.message : (e.message || e.name || 'NetSuite refused the change.');
      log.error({ title: 'AHT Support Hub ' + action + ' failed', details: `user ${user.id}: ${e.name}` });
      response.write(JSON.stringify({ error: friendly, code: e.name || '' }));
      return;
    }
    if (isWrite) {
      log.audit({ title: 'AHT Support Hub ' + action, details: `user ${user.id}: case ${String((m.params || {}).caseId || (m.params || {}).taskId || '')}` });
      if (store) { try { store.put({ key: `${user.id}:${reqId}`, value: out, ttl: 900 }); } catch (e) { /* best effort */ } }
    }
    response.write(out);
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
    if (request.method === 'POST') { onAction(request, response); return; }
    if (request.method !== 'GET') { response.write(page('Not allowed', '<p class="err">Not supported.</p>')); return; }
    const user = runtime.getCurrentUser();
    // Case history for the Insights panel (JSON, read-only)
    if (String(request.parameters.format || '').toLowerCase() === 'json') {
      response.setHeader({ name: 'Content-Type', value: 'application/json; charset=utf-8' });
      const caseId = String(request.parameters.case || '');
      if (String(request.parameters.action || '') === 'cases') {
        // the live window's quiet update: the saved search again, as data (no page reload)
        try {
          const sid = runtime.getCurrentScript().getParameter({ name: PARAM_SEARCH_ID });
          if (!sid) { response.write(JSON.stringify({ error: 'no saved search' })); return; }
          const d = readSearch(sid);
          log.audit({ title: 'AHT Support Hub connector', details: `user ${user.id}: ${d.rows.length} rows from ${sid} (background)` });
          response.write(JSON.stringify({ columns: d.columns, rows: d.rows, total: d.total, truncated: d.truncated, fetchedAt: new Date().toISOString(), user: user.name, searchId: String(sid) }));
        } catch (e) {
          log.error({ title: 'AHT Support Hub connector failed', details: `user ${user.id}: ${e.name}` });
          response.write(JSON.stringify({ error: e.name || 'error' }));
        }
        return;
      }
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
      const payload = { source: 'aht-support-hub', version: VERSION, actions: ACTIONS, live, embed, everyMin, fetchedAt: new Date().toISOString(), user: user.name, searchId: String(searchId),
        columns: data.columns, rows: data.rows, total: data.total, truncated: data.truncated };
      const json = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
      response.write(page('AHT Support Hub', `<h1>AHT Support Hub</h1><p id="msg">Sending ${data.rows.length} cases to the dashboard…</p><div id="dl" hidden>${download}</div>
<script>
(function () {
  var data = ${json};
  var target = ${JSON.stringify(origin)};
  var base = ${JSON.stringify(baseQuery)};
  var actions = ${JSON.stringify(ACTIONS)};
  var msg = document.getElementById('msg');
  var pending = 0, update = null;
  // Requests from the dashboard (only from the allowed address): case history, and the Case workspace actions
  window.addEventListener('message', function (ev) {
    if (ev.origin !== target) return;
    var m = ev.data;
    if (m && m.source === 'aht-support-hub-dashboard' && m.type === 'refresh') { if (update) update(); return; }
    if (!m || m.source !== 'aht-support-hub-dashboard' || m.type !== 'request') return;
    var reply = function (o) { o.source = 'aht-support-hub'; o.type = 'response'; o.reqId = m.reqId; try { ev.source.postMessage(o, target); } catch (e) {} };
    if (m.action === 'caseHistory') {
      var id = String((m.params && m.params.caseId) || '');
      if (!/^[0-9]{1,12}$/.test(id)) { reply({ error: 'bad case id' }); return; }
      fetch(location.pathname + '?' + base + '&format=json&action=caseHistory&case=' + id, { credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (d) { reply({ data: d }); })
        .catch(function () { reply({ error: 'NetSuite request failed' }); });
      return;
    }
    if (actions.indexOf(m.action) < 0) { reply({ error: 'This connector can\u2019t do that yet.' }); return; }
    pending++;
    fetch(location.pathname + '?' + base, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-AHT-Hub': '1' },
      body: JSON.stringify({ action: m.action, params: m.params || {}, reqId: String(m.reqId || '') }) })
      .then(function (r) { return r.json(); })
      .then(function (d) { reply(d.error ? { error: d.error, code: d.code } : { data: d.data }); })
      .catch(function () { reply({ error: 'NetSuite didn\u2019t answer. You may have been signed out of NetSuite.' }); })
      .then(function () { pending--; });
  });
  var host = data.embed ? (window.parent !== window ? window.parent : null) : window.opener;
  if (host && !host.closed) {
    try {
      host.postMessage(data, target);
      if (data.live) {
        var shown = function (n) {
          var next = new Date(Date.now() + data.everyMin * 60000);
          msg.innerHTML = '<b>Connected.</b> ' + n + ' cases sent to the Hub at ' + new Date().toLocaleTimeString() + '. Next update ' + next.toLocaleTimeString() +
            '.<br><br>This window works in the background: minimise it or leave it behind the Hub. Closing it stops NetSuite updates.';
        };
        shown(data.rows.length);
        document.title = 'AHT Support Hub – NetSuite connected';
        // quiet updates: fetch the cases as data and pass them on; the page itself never reloads, so it never jumps to the front
        var timer = null, busy = false;
        update = function () {
          clearTimeout(timer);
          if (!host || host.closed) { if (!data.embed) window.close(); return; }
          if (pending > 0 || busy) { timer = setTimeout(update, 3000); return; }       // never interrupt a change in progress
          busy = true;
          fetch(location.pathname + '?' + base + '&format=json&action=cases', { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (!d || d.error || !Array.isArray(d.rows)) throw new Error('no data');
              host.postMessage({ source: 'aht-support-hub', version: data.version, actions: data.actions, live: true, embed: data.embed, everyMin: data.everyMin, quiet: true,
                fetchedAt: d.fetchedAt, user: d.user, searchId: d.searchId, columns: d.columns, rows: d.rows, total: d.total, truncated: d.truncated }, target);
              shown(d.rows.length);
              busy = false; timer = setTimeout(update, data.everyMin * 60000);
            })
            .catch(function () {
              // most likely signed out of NetSuite: tell the Hub, then show NetSuite's sign-in page in this window
              try { host.postMessage({ source: 'aht-support-hub', type: 'status', state: 'signedOut' }, target); } catch (e) {}
              location.reload();
            });
        };
        timer = setTimeout(update, data.everyMin * 60000);
        // hand the focus straight back to the Hub (browsers may or may not allow it)
        if (!data.embed) { try { window.blur(); host.focus(); } catch (e) {} }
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

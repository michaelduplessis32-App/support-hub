/**
 * AHT Support Hub – read-only RESTlet (Phase 1).
 *
 * Returns the rows of ONE saved search: the one set in the script deployment's
 * "Saved search ID" parameter. Callers cannot choose another search, and the
 * script never creates, edits or deletes records.
 *
 * GET parameters (all optional):
 *   page      – page number, starting at 0 (default 0)
 *   pageSize  – rows per page, 5 to 1000 (default 500)
 *
 * Response: { ok, searchId, columns: [labels], page, pageCount, total, rows: [{ id, values: [...] }] }
 *
 * Logging: only counts and errors – never case content (POPIA).
 *
 * @NApiVersion 2.1
 * @NScriptType Restlet
 * @NModuleScope SameAccount
 */
define(['N/search', 'N/runtime', 'N/log'], (search, runtime, log) => {
  const PARAM_SEARCH_ID = 'custscript_aht_sh_search_id';
  const MIN_PAGE = 5;      // NetSuite paged search limits
  const MAX_PAGE = 1000;
  const DEFAULT_PAGE = 500;

  /** @param {string|number|undefined} value @param {number} fallback @returns {number} */
  const toInt = (value, fallback) => {
    const n = parseInt(String(value ?? ''), 10);
    return Number.isFinite(n) ? n : fallback;
  };

  /** Error reply in one consistent shape. */
  const fail = (code, message) => ({ ok: false, error: { code, message } });

  /**
   * GET: one page of the configured saved search.
   * @param {Object} params - URL query parameters
   * @returns {Object}
   */
  const get = (params) => {
    try {
      const searchId = runtime.getCurrentScript().getParameter({ name: PARAM_SEARCH_ID });
      if (!searchId) {
        return fail('NOT_CONFIGURED', 'The deployment has no Saved search ID. Set it on the script deployment\'s Parameters tab.');
      }

      const pageSize = Math.min(MAX_PAGE, Math.max(MIN_PAGE, toInt(params && params.pageSize, DEFAULT_PAGE)));
      const pageIndex = Math.max(0, toInt(params && params.page, 0));

      const savedSearch = search.load({ id: String(searchId) });
      const columns = savedSearch.columns;
      const paged = savedSearch.runPaged({ pageSize });
      const pageCount = paged.pageRanges.length;

      const reply = {
        ok: true,
        searchId: String(searchId),
        columns: columns.map((c) => c.label || c.name),
        page: pageIndex,
        pageCount,
        total: paged.count,
        rows: [],
      };
      if (pageIndex >= pageCount) return reply;           // past the end: empty page, not an error

      const page = paged.fetch({ index: pageIndex });
      reply.rows = page.data.map((result) => ({
        id: result.id,
        // show the readable text for lists (e.g. status name, employee name), otherwise the value
        values: columns.map((c) => {
          const text = result.getText(c);
          return text !== null && text !== undefined && text !== '' ? text : result.getValue(c);
        }),
      }));

      log.audit({ title: 'AHT Support Hub read', details: `search ${searchId}: page ${pageIndex + 1} of ${pageCount}, ${reply.rows.length} rows` });
      return reply;
    } catch (e) {
      log.error({ title: 'AHT Support Hub read failed', details: `${e.name}: ${e.message}` });
      return fail(e.name || 'UNEXPECTED_ERROR', 'The saved search could not be read. Check the Saved search ID and that the role can see it.');
    }
  };

  return { get };
});

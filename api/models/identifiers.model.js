// Data access for the `identifiers` table, called by api/routes/identifiers.js.

const db = require('../config');
const { MAX_PAGE_LIMIT, pickWritable, runUpdate, pagedOrBoundedList } = require('./model-helpers');
const { normalizeTechnicalName } = require('./manuscripts.model');

// Named columns, not SELECT * (SQL-9). A new column in
// database/schema.sql reaches a response only after it is added here.
const ALL_COLUMNS = 'id, isbn, isbn_book_title, isbn_book_author, iaa_number, iaa_location, pleiades_number, pleiades_name, event_name, event_date, event_location, source_title, source_location, source_author, source_date, individual, individual_location, manuscript_number, manuscript_title, manuscript_location, manuscript_date_display, manuscript_date_start_year, manuscript_date_end_year, manuscript_description, manuscript_ga_number, title, external_url, published_draft, mega_jordan_number, eamena_number, viaf_number, chinese_historical_number, trismegistos_number, orcid_id, wikidata_id, trismegistos_person_number, lgpn_id, pir_reference, doi, edh_id, edcs_id, phi_number, edr_id, edb_number, cil_reference, ig_reference, seg_reference, ae_reference, ldab_number, hgv_number, ddbdp_id, rpc_number, ric_reference, diktyon_id';

// A whitelist, so a stray field in the request body never reaches the SQL (SQL-3).
const WRITABLE_COLUMNS = [
    'isbn',
    'isbn_book_title',
    'isbn_book_author',
    'iaa_number',
    'iaa_location',
    'pleiades_number',
    'pleiades_name',
    'event_name',
    'event_date',
    'event_location',
    'source_title',
    'source_location',
    'source_author',
    'source_date',
    'individual',
    'individual_location',
    'manuscript_number',
    'manuscript_title',
    'manuscript_location',
    'manuscript_date_display',
    'manuscript_date_start_year',
    'manuscript_date_end_year',
    'manuscript_description',
    'title',
    'external_url',
    'published_draft',
    'mega_jordan_number',
    'eamena_number',
    'viaf_number',
    'chinese_historical_number',
    'trismegistos_number',
    'orcid_id',
    'wikidata_id',
    'trismegistos_person_number',
    'lgpn_id',
    'pir_reference',
    'doi',
    'edh_id',
    'edcs_id',
    'phi_number',
    'edr_id',
    'edb_number',
    'cil_reference',
    'ig_reference',
    'seg_reference',
    'ae_reference',
    'ldab_number',
    'hgv_number',
    'ddbdp_id',
    'rpc_number',
    'ric_reference',
    'diktyon_id',
];

/**
 * Get all published identifiers. Returns all identifiers marked as published.
 *
 * When `page` and `limit` are provided, returns a paginated response:
 *   { items: [...], total: N, page: N, limit: N, totalPages: N }
 * When they are absent, returns a flat array of the newest MAX_PAGE_LIMIT rows (API-8).
 */
function getAllPublished(filters = {}) {
    const { page, limit } = filters;
    const itemsSql = 'SELECT ' + ALL_COLUMNS + ' FROM identifiers WHERE published_draft = 1 ORDER BY id DESC';
    const countSql = 'SELECT COUNT(*) AS total FROM identifiers WHERE published_draft = 1';
    return pagedOrBoundedList(db, itemsSql, countSql, [], { page, limit });
}

function getAllAdmin() {
    return db.prepare('SELECT ' + ALL_COLUMNS + ' FROM identifiers ORDER BY id DESC').all();
}

const READABLE_COLUMNS = new Set(ALL_COLUMNS.split(', '));

/**
 * One page of the rows that hold a value in any of `columns`, newest first,
 * drafts included. The admin page sends the columns of the chosen type.
 *
 * @param {object} query
 * @param {string[]} query.columns - Each one passes isColumn().
 * @param {0|1} [query.publishedDraft] - Omit for both states.
 * @param {number} [query.page] - From 1.
 * @param {number} [query.limit] - Capped at MAX_PAGE_LIMIT.
 * @returns {{items: object[], total: number, page: number, limit: number, totalPages: number}}
 */
function getAdminPage({ columns, publishedDraft, page = 1, limit = MAX_PAGE_LIMIT }) {
    // Column names go into the SQL, so each one must be a literal of this file (SQL-4).
    if (!columns.every(isColumn)) throw new Error(`Unknown identifier column in: ${columns}`);
    const anyFilled = columns.map((column) => `COALESCE(${column}, '') <> ''`).join(' OR ');
    const state = publishedDraft === undefined ? '' : ' AND published_draft = ?';
    const where = `FROM identifiers WHERE (${anyFilled})${state}`;
    const params = publishedDraft === undefined ? [] : [publishedDraft];
    const size = Math.min(limit, MAX_PAGE_LIMIT);
    // Not cachedStatement(): the caller picks the columns, so the cache would have no bound.
    const { total } = db.prepare(`SELECT COUNT(*) AS total ${where}`).get(...params);
    const items = db
        .prepare(`SELECT ${ALL_COLUMNS} ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
        .all(...params, size, (page - 1) * size);
    return { items, total, page, limit: size, totalPages: Math.max(1, Math.ceil(total / size)) };
}

function isColumn(name) {
    return READABLE_COLUMNS.has(name);
}

function getById(id) {
    return db.prepare('SELECT ' + ALL_COLUMNS + ' FROM identifiers WHERE id = ?').get(id);
}

/**
 * The first field in `data` whose value the schema cannot store, or undefined.
 * published_draft takes 0, 1 or null, because its CHECK in database/schema.sql
 * fails the save on any other value. The write routes call this first.
 *
 * @param {object} data
 * @returns {string|undefined}
 */
function findWrongTypeField(data) {
    return [undefined, null, 0, 1].includes(data.published_draft) ? undefined : 'published_draft';
}

/**
 * True when `data` holds a column that create() can write. The POST route calls
 * this first, because an INSERT with no columns is a SQL syntax error.
 *
 * @param {object} data
 * @returns {boolean}
 */
function hasWritableField(data) {
    return Object.keys(pickWritable(data, WRITABLE_COLUMNS)).length > 0;
}

function create(data) {
    const row = pickWritable(data, WRITABLE_COLUMNS);
    // The duplicate-check key follows the technical name on every write, so
    // it can never diverge from the name it normalises. It is not writable
    // itself and never reaches a response.
    if (row.manuscript_number !== undefined) {
        row.manuscript_number_key = normalizeTechnicalName(row.manuscript_number);
    }

    const columns = Object.keys(row);
    const placeholders = columns.map((column) => `@${column}`);

    const result = db
        .prepare(`INSERT INTO identifiers (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`)
        .run(row);

    return getById(result.lastInsertRowid);
}

// Only the writable fields present in `data` change. The route reads an
// undefined return as "no row has this id".
function update(id, data) {
    if (!getById(id)) return undefined;

    const row = pickWritable(data, WRITABLE_COLUMNS);
    if (row.manuscript_number !== undefined) {
        row.manuscript_number_key = normalizeTechnicalName(row.manuscript_number);
    }

    runUpdate(db, "identifiers", row, id);
    return getById(id);
}

function remove(id) {
    const result = db.prepare('DELETE FROM identifiers WHERE id = ?').run(id);
    return result.changes > 0;
}

module.exports = { getAllPublished, getAllAdmin, getAdminPage, isColumn, getById, findWrongTypeField, hasWritableField, create, update, remove };

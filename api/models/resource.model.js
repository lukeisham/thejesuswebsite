// Resource data access — all SQL for the `resources` table lives here.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.
//
// Called by routes/resources.js. models/evidence.model.js calls the two
// evidence list functions, and routes/evidence.js checks keys against
// VALID_LIST_KEYS.

const db = require('../config');
const mlaSourceModel = require('./mla-source.model');
const { getPublishedByRecord } = require('./record-number.model');
const { identifierNumbers } = require('../lib/record-identifiers');
const { numberSql } = require('./relations/linked-number');
const { MAX_PAGE_LIMIT, pickWritable, runUpdate, cachedStatement } = require('./model-helpers');
const ERRORS = require('../lib/error-codes');
const { versePosition } = require('../lib/verse-order');
const { PEOPLE_GROUPS } = require('../lib/people-groups');
const { RECORD_TYPES } = require('../lib/record-types');

// The five live map keys, in display order. frontend/assets/js/utils/place-table.js
// holds the same list; guide-map-labels.test.js checks them
// against MAP_VIEWBOXES in api/lib/map-geo.js.
const PLACE_MAP_KEYS = ['roman-empire', 'levant', 'judea', 'galilee', 'jerusalem'];

// Named columns, not SELECT * (SQL-9). A new column in
// database/schema.sql reaches a response only after it is added here.
const ALL_COLUMNS = 'id, list_key, resource_title, resource_url, resource_description, biblical_name, map_keys, sort_order, published_draft, in_holding_pen, item_type, evidence_id';

// Valid resource list keys as defined in schema.
const VALID_LIST_KEYS = [
    'sermons-and-sayings',
    'parables',
    'objects',
    'people',
    'sites',
    'ot-verses',
    'ot-predictions',
    'internal-witnesses',
    'external-witnesses',
    'places',
    'world-events',
    'miracles',
    'events',
    'apologetics',
    'manuscripts',
    'sources',
    'spiritual-entities',
];

// Columns the admin is allowed to write for resource creation/updates.
// evidence_id is absent: only setEvidenceLists links a row to a record.
// biblical_name and map_keys are absent: the Places list takes them from the
// place record, and map_labels holds them for the names on a map.
const WRITABLE_COLUMNS = [
    'list_key',
    'resource_title',
    'resource_url',
    'resource_description',
    'sort_order',
    'published_draft',
    'in_holding_pen',
    'item_type',
];

const VALID_ITEM_TYPES = ['item', 'subheading'];

// A linked row takes these from its evidence record (resources_evidence_sync in
// database/schema.sql), so an edit here would last only until the next change.
const EVIDENCE_OWNED_COLUMNS = ['resource_title', 'resource_url', 'published_draft', 'item_type'];

// The verses stay on the evidence record, so a linked row reads them at request
// time. frontend/assets/js/resources.js prints the primary verse after the
// title, and the secondary verse after it on the OT predictions page.
const PRIMARY_VERSE =
    '(SELECT primary_verse FROM evidence WHERE evidence.id = resources.evidence_id) AS primary_verse';
const SECONDARY_VERSE =
    '(SELECT secondary_verse FROM evidence WHERE evidence.id = resources.evidence_id) AS secondary_verse';

// frontend/assets/js/sermons-search.js tells sermons, aphorisms and
// discourses apart by this.
// A row with no record has none.
const GOSPEL_CATEGORY =
    '(SELECT gospel_category FROM evidence WHERE evidence.id = resources.evidence_id) AS gospel_category';

const PEOPLE_GROUP =
    '(SELECT people_group FROM evidence WHERE evidence.id = resources.evidence_id) AS people_group';

// Lists built from other records. A manual row in one would be a second copy of
// those records that drifts from them, so new and newly published manual rows
// are refused. Manual rows already stored stay readable to the admin, and the
// keys stay valid so they parse.
const DERIVED_LIST_KEYS = ['manuscripts', 'places', 'sites', 'sources', 'internal-witnesses', 'external-witnesses', 'apologetics', 'world-events'];

// The Places list: published place records, with the maps of their pins. The
// WHERE clause matches idx_evidence_places_published in database/schema.sql, so
// a changed filter must change that partial index too. identifiers.pleiades_number
// is free text, so the number is its trailing digit run.
const PLACE_RECORDS_SQL = `
    SELECT
        e.id AS evidence_id,
        e.title AS resource_title,
        e.primary_verse,
        '/evidence/' || e.slug AS record_url,
        (SELECT MIN(substr(trim(i.pleiades_number),
                           length(rtrim(trim(i.pleiades_number), '0123456789')) + 1))
           FROM evidence_identifiers ei
           JOIN identifiers i ON i.id = ei.identifier_id
          WHERE ei.evidence_id = e.id AND i.published_draft = 1
            AND trim(i.pleiades_number) GLOB '*[0-9]') AS pleiades_number,
        (SELECT pp.map_keys FROM place_pins pp WHERE pp.evidence_id = e.id) AS map_keys
    FROM evidence e
    WHERE e.gospel_category = 'places'
      AND e.published_draft = 1
    ORDER BY e.title COLLATE NOCASE, e.id
`;

// The Sites list: published archaeological sites, each linking to its own page.
// GET /resources?list_key=sites returns these rows; frontend/resources/sites.html
// draws the same records from GET /sites instead.
const SITE_RECORDS_SQL = `
    SELECT
        s.title AS resource_title,
        '/evidence/sites/' || s.slug AS resource_url,
        s.modern_name AS resource_description,
        COALESCE(p.thumb_path, s.image) AS thumbnail,
        'sites' AS list_key,
        'item' AS item_type
    FROM archaeological_sites s
    LEFT JOIN pictures p ON p.image_path = s.image
    WHERE s.published_draft = 1
    ORDER BY s.title COLLATE NOCASE, s.id
`;

// The witness lists: published witnesses of one type, oldest first, undated
// last. frontend/assets/js/list-search.js searches them by author and date_from.
// frontend/assets/js/resources.js draws numbers and thumbnail, and the
// thumbnail must link to the witness page, which shows the picture's credit.
const WITNESS_LIST_TYPES = { 'internal-witnesses': 'internal', 'external-witnesses': 'external' };
const WITNESS_RECORDS_SQL = `
    SELECT
        w.id,
        w.title AS resource_title,
        w.author,
        w.date_from,
        '/resources/witnesses/' || w.slug AS resource_url,
        NULLIF(concat_ws(' · ', NULLIF(w.author, ''), NULLIF(w.date_label, '')), '') AS resource_description,
        COALESCE(p.thumb_path, w.image) AS thumbnail,
        ? AS list_key,
        'item' AS item_type
    FROM witnesses w
    LEFT JOIN pictures p ON p.image_path = w.image
    WHERE w.witness_type = ? AND w.published_draft = 1
    ORDER BY w.date_from IS NULL, w.date_from, w.title COLLATE NOCASE, w.id
`;

// The Apologetics and World Events lists: published records of one table, oldest
// first, undated last. frontend/assets/js/list-search.js searches by the byline,
// numbers and date_from, and resources.js draws numbers and thumbnail, which must link
// to the record page, where the picture's credit is.
const RECORD_LIST_SQL = Object.fromEntries(RECORD_TYPES.map(({ type, table, byline }) => [type, `
    SELECT
        r.id,
        r.title AS resource_title,
        r.${byline},${type === 'apologetics' ? `\n        ${numberSql('apologetic', 'isbn', 'r.id')},` : ''}
        r.date_from,
        '/resources/${type}/' || r.slug AS resource_url,
        NULLIF(concat_ws(' · ', NULLIF(r.${byline}, ''), NULLIF(r.date_label, '')), '') AS resource_description,
        COALESCE(p.thumb_path, r.image) AS thumbnail,
        '${type}' AS list_key,
        'item' AS item_type
    FROM ${table} r
    LEFT JOIN pictures p ON p.image_path = r.image
    WHERE r.published_draft = 1
    ORDER BY r.date_from IS NULL, r.date_from, r.title COLLATE NOCASE, r.id
`]));

// Adds each record's identifier text to its list row, and drops the database id
// that only finds it.
function withNumbers(rows, link) {
    const byRecord = getPublishedByRecord(link);
    return rows.map(({ id, isbn, ...row }) => ({ ...row, numbers: identifierNumbers(byRecord.get(id) ?? [], isbn) }));
}

/**
 * Get all resources for a specific list. Lists of stored rows are in Bible
 * order of each record's primary verse (inBibleOrder). The Places and Sites
 * lists are published records, sorted by name, the witness lists are published
 * witnesses, apologetic records and world events, sorted by date, and the
 * Sources list is the cited sources.
 * Parked items are excluded — list_key alone is not proof of membership.
 *
 * When `page` and `limit` are provided, returns a paginated response:
 *   { items: [...], total: N, page: N, limit: N, totalPages: N }
 * When they are absent, returns the first MAX_PAGE_LIMIT rows as a flat array (API-8).
 */
function getByListKey(listKey, filters = {}) {
    if (!VALID_LIST_KEYS.includes(listKey)) return [];

    if (listKey === 'places') return getPlaces(filters);
    if (listKey === 'sources') return paginateRecordRows(citedSourceRows(), filters);
    if (listKey === 'sites') return paginateRecordRows(cachedStatement(db, SITE_RECORDS_SQL).all(), filters);

    if (Object.hasOwn(RECORD_LIST_SQL, listKey)) {
        const { link } = RECORD_TYPES.find((record) => record.type === listKey);
        return paginateRecordRows(withNumbers(cachedStatement(db, RECORD_LIST_SQL[listKey]).all(), link), filters);
    }

    if (Object.hasOwn(WITNESS_LIST_TYPES, listKey)) {
        const rows = cachedStatement(db, WITNESS_RECORDS_SQL).all(listKey, WITNESS_LIST_TYPES[listKey]);
        return paginateRecordRows(withNumbers(rows, 'witness'), filters);
    }

    const sql =
        `SELECT ${ALL_COLUMNS}, ${PRIMARY_VERSE}, ${SECONDARY_VERSE}, ${GOSPEL_CATEGORY}, ${PEOPLE_GROUP} FROM resources WHERE list_key = ? AND published_draft = 1 AND in_holding_pen = 0 ORDER BY sort_order, id`;

    // The whole list is read, because SQL cannot sort by Bible order: a page
    // can be cut only after the sort.
    const rows = cachedStatement(db, sql).all(listKey);
    if (listKey === 'people') return paginateRecordRows(byPeopleGroup(rows), filters);
    // The Objects page draws its own book headings (rowsByBook in
    // frontend/assets/js/resources.js), so a stored heading must not split the sort.
    const shown = listKey === 'objects' ? rows.filter((row) => row.item_type === 'item') : rows;
    return paginateRecordRows(inBibleOrder(shown), filters);
}

// The People headings come from each record, not from the stored subheading
// rows, which are left out. A person with no group comes first, under no
// heading: after the last heading they would read as part of its group.
function byPeopleGroup(rows) {
    const people = inBibleOrder(rows.filter((row) => row.item_type === 'item'));
    const keys = new Set(PEOPLE_GROUPS.map((group) => group.key));
    return [
        ...people.filter((row) => !keys.has(row.people_group)),
        ...PEOPLE_GROUPS.flatMap(({ key, title }) => {
            const members = people.filter((row) => row.people_group === key);
            return members.length
                ? [{ list_key: 'people', item_type: 'subheading', resource_title: title }, ...members]
                : [];
        }),
    ];
}

// A row sorts only among the rows of its own subheading, because its stored
// position is what puts it under that subheading. Rows with no verse keep the
// stored order, after the rows that have one (the sort is stable).
function inBibleOrder(rows) {
    const sections = [[]];
    for (const row of rows) {
        if (row.item_type === 'subheading') sections.push([row], []);
        else sections.at(-1).push(row);
    }
    // Two rows with no verse give NaN here, which `||` turns into "equal".
    return sections.flatMap((section) =>
        section.toSorted((a, b) => versePosition(a.primary_verse) - versePosition(b.primary_verse) || 0));
}

// The Sources list: an MLA works-cited list, so it is in order of author, or of
// title where there is no author, and a leading article does not count.
// frontend/assets/js/resources.js formats the mla_ fields of each row, and
// list-search.js searches resource_title and author.
function citedSourceRows() {
    const sortKey = (row) => (row.author || row.resource_title).replace(/^(a|an|the) /i, '');
    return mlaSourceModel
        .getCited()
        .map((source) => ({
            ...source,
            list_key: 'sources',
            item_type: 'item',
            resource_title: source.mla_journal_article_title || source.mla_book_title || source.mla_website_title || '',
            author: source.mla_journal_article_author || source.mla_book_author || source.mla_website_author || '',
        }))
        .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
}

function getPlaces(filters = {}) {
    const rows = cachedStatement(db, PLACE_RECORDS_SQL).all().map((row) => ({
        ...row,
        list_key: 'places',
        map_keys: orderMapKeys(row.map_keys),
    }));
    return paginateRecordRows(rows, filters);
}

// The page lists maps in one order (PLACE_MAP_KEYS), not the order a pin stores.
function orderMapKeys(value) {
    const keys = new Set(value?.split(',') ?? []);
    return PLACE_MAP_KEYS.filter((key) => keys.has(key)).join(',');
}

function paginateRecordRows(rows, { page, limit } = {}) {
    if (page === undefined && limit === undefined) return rows.slice(0, MAX_PAGE_LIMIT);

    let pageNum = 1;
    if (page !== undefined) {
        pageNum = Number(page);
        if (!Number.isInteger(pageNum) || pageNum < 1) {
            const err = new Error(ERRORS.INVALID_NUMERIC_PARAM.message);
            err.code = ERRORS.INVALID_NUMERIC_PARAM.code;
            err.field = 'page';
            throw err;
        }
    }

    const limitNum = Math.min(Math.max(Number(limit) || 20, 1), MAX_PAGE_LIMIT);
    const offset = (pageNum - 1) * limitNum;
    return {
        items: rows.slice(offset, offset + limitNum),
        total: rows.length,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(rows.length / limitNum),
    };
}

/**
 * Get all resources for a list, including unpublished (for admin).
 * Parked items are excluded — they surface via getHoldingPen() instead.
 */
function getByListKeyAdmin(listKey) {
    if (!VALID_LIST_KEYS.includes(listKey)) return [];

    return db
        .prepare('SELECT ' + ALL_COLUMNS + ' FROM resources WHERE list_key = ? AND in_holding_pen = 0 ORDER BY sort_order, id')
        .all(listKey);
}

/**
 * Get every parked resource, across all lists, ordered by title.
 * Each row keeps its originating list_key so a pen chip can show where it
 * came from.
 */
function getHoldingPen() {
    return db.prepare('SELECT ' + ALL_COLUMNS + ' FROM resources WHERE in_holding_pen = 1 ORDER BY resource_title').all();
}

/**
 * Get a single resource by id, regardless of publish state.
 */
function getById(id) {
    return db.prepare('SELECT ' + ALL_COLUMNS + ' FROM resources WHERE id = ?').get(id);
}

/**
 * Get all resources grouped by list key, filtered to published only.
 * Parked items are excluded — list_key alone is not proof of membership,
 * so a parked-but-published item must not inflate its origin list's count.
 */
function getAllPublishedByListKey() {
    // A derived list's old manual rows are not its contents, so they are not
    // counted in this public summary.
    const sql = `
        SELECT
            list_key,
            COUNT(*) AS count,
            GROUP_CONCAT(id) AS resource_ids
        FROM resources
        WHERE published_draft = 1 AND in_holding_pen = 0 AND item_type = 'item'
          AND list_key NOT IN ('manuscripts', 'places', 'sites', 'sources', 'internal-witnesses', 'external-witnesses',
                               'apologetics', 'world-events')
        GROUP BY list_key
        ORDER BY list_key
    `;
    return cachedStatement(db, sql).all();
}

function refuseDerivedListRow(listKey) {
    const err = new Error(`The ${listKey} list is derived from other records`);
    err.code = ERRORS.INVALID_LIST_KEY.code;
    throw err;
}

/**
 * Create a new resource. Returns the created resource.
 */
function create(data) {
    const row = pickWritable(data, WRITABLE_COLUMNS);

    if (!VALID_LIST_KEYS.includes(row.list_key)) {
        const err = new Error(`Invalid list_key: ${row.list_key}`);
        err.code = ERRORS.INVALID_LIST_KEY.code;
        throw err;
    }
    if (DERIVED_LIST_KEYS.includes(row.list_key)) refuseDerivedListRow(row.list_key);

    if (row.item_type !== undefined && !VALID_ITEM_TYPES.includes(row.item_type)) {
        const err = new Error(`Invalid item_type: ${row.item_type}`);
        err.code = ERRORS.INVALID_RESOURCE_ITEM_TYPE.code;
        throw err;
    }

    const columns = Object.keys(row);
    const placeholders = columns.map((column) => `@${column}`);

    const result = db
        .prepare(`INSERT INTO resources (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`)
        .run(row);

    return getById(result.lastInsertRowid);
}

/**
 * Update an existing resource. Only writable fields present in `data` are changed.
 * Returns the updated resource, or undefined if not found.
 */
function update(id, data) {
    const existing = getById(id);
    if (!existing) return undefined;

    const row = pickWritable(data, WRITABLE_COLUMNS);

    if (row.list_key !== undefined && !VALID_LIST_KEYS.includes(row.list_key)) {
        const err = new Error(`Invalid list_key: ${row.list_key}`);
        err.code = ERRORS.INVALID_LIST_KEY.code;
        throw err;
    }

    if (row.item_type !== undefined && !VALID_ITEM_TYPES.includes(row.item_type)) {
        const err = new Error(`Invalid item_type: ${row.item_type}`);
        err.code = ERRORS.INVALID_RESOURCE_ITEM_TYPE.code;
        throw err;
    }

    const targetListKey = row.list_key ?? existing.list_key;
    if (
        DERIVED_LIST_KEYS.includes(targetListKey) &&
        (existing.list_key !== targetListKey ||
            (row.published_draft === 1 && existing.published_draft !== 1))
    ) {
        refuseDerivedListRow(targetListKey);
    }

    if (existing.evidence_id !== null) {
        for (const column of EVIDENCE_OWNED_COLUMNS) delete row[column];

        const target = row.list_key ?? existing.list_key;
        if (target !== existing.list_key && getListKeysForEvidence(existing.evidence_id).includes(target)) {
            const err = new Error(`Evidence ${existing.evidence_id} is already in ${target}`);
            err.code = ERRORS.DUPLICATE_LIST_MEMBER.code;
            throw err;
        }
    }

    runUpdate(db, 'resources', row, id);
    return getById(id);
}

/**
 * List keys that hold a row for one evidence record, parked rows included.
 *
 * @param {number} evidenceId
 * @returns {string[]}
 */
function getListKeysForEvidence(evidenceId) {
    return db
        .prepare('SELECT list_key FROM resources WHERE evidence_id = ? ORDER BY list_key')
        .all(evidenceId)
        .map((row) => row.list_key);
}

/**
 * Make the record's linked rows match `listKeys`. A new list gets a row at its
 * end, a dropped list loses its row, and a kept row stays as the admin arranged
 * it. The caller owns the transaction and passes only valid keys.
 *
 * @param {{id: number, title: string, slug: string, published_draft: number}} evidence
 * @param {string[]} listKeys
 * @returns {void}
 */
function setEvidenceLists(evidence, listKeys) {
    const current = getListKeysForEvidence(evidence.id);
    const wanted = new Set(listKeys.filter((key) => !DERIVED_LIST_KEYS.includes(key)));

    const drop = db.prepare('DELETE FROM resources WHERE evidence_id = ? AND list_key = ?');
    for (const listKey of current) {
        // The Sites, Sources and record lists are made from other records, so a row
        // linked to one is not shown. It is never dropped here, which would
        // delete stored data.
        if (listKey !== 'sites' && listKey !== 'sources' && !Object.hasOwn(WITNESS_LIST_TYPES, listKey)
            && !Object.hasOwn(RECORD_LIST_SQL, listKey) && !wanted.has(listKey))
            drop.run(evidence.id, listKey);
    }

    const add = db.prepare(`
        INSERT INTO resources (list_key, resource_title, resource_url, published_draft, evidence_id, sort_order)
        SELECT @list_key, @title, @url, @published, @evidence_id, COALESCE(MAX(sort_order), -1) + 1
        FROM resources WHERE list_key = @list_key
    `);
    for (const listKey of wanted) {
        if (current.includes(listKey)) continue;
        add.run({
            list_key: listKey,
            title: evidence.title,
            url: `/evidence/${evidence.slug}`,
            published: evidence.published_draft,
            evidence_id: evidence.id,
        });
    }
}

/**
 * Delete a resource by id. Returns true if removed.
 */
function remove(id) {
    const result = db.prepare('DELETE FROM resources WHERE id = ?').run(id);
    return result.changes > 0;
}

/**
 * Reorder resources within a list (drag-to-reorder).
 * Accepts an array of {id, sort_order} objects.
 */
function reorderList(items) {
    const stmt = db.prepare('UPDATE resources SET sort_order = @sort_order WHERE id = @id');
    const transaction = db.transaction(() => {
        for (const item of items) {
            stmt.run(item);
        }
    });
    transaction();
    return items.length;
}

module.exports = {
    VALID_LIST_KEYS,
    PLACE_MAP_KEYS,
    getListKeysForEvidence,
    setEvidenceLists,
    getByListKey,
    getByListKeyAdmin,
    getHoldingPen,
    getById,
    getAllPublishedByListKey,
    create,
    update,
    remove,
    reorderList,
};

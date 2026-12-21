// Resource data access — all SQL for the `resources` table lives here.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.
//
// Called by routes/resources.js. models/evidence.model.js calls the two
// evidence list functions, and routes/evidence.js checks keys against
// VALID_LIST_KEYS.

const db = require('../config');
const { MAX_PAGE_LIMIT, pickWritable, runUpdate, paginate, cachedStatement } = require('./model-helpers');
const ERRORS = require('../lib/error-codes');

// The five live map keys, in display order. The admin Places editor and
// frontend/assets/js/places.js hold the same list; guide-resource-records.test.js
// checks all three against MAP_VIEWBOXES in api/lib/map-geo.js.
const PLACE_MAP_KEYS = ['roman-empire', 'levant', 'judea', 'galilee', 'jerusalem'];
const PLACE_MAP_KEY_SET = new Set(PLACE_MAP_KEYS);

// Named columns, not SELECT * (SQL-9). A new column in
// database/schema.sql reaches a response only after it is added here.
const ALL_COLUMNS = 'id, list_key, resource_title, resource_url, resource_description, biblical_name, pleiades_number, map_keys, sort_order, published_draft, in_holding_pen, item_type, evidence_id';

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
];

// Columns the admin is allowed to write for resource creation/updates.
// evidence_id is absent: only setEvidenceLists links a row to a record.
const WRITABLE_COLUMNS = [
    'list_key',
    'resource_title',
    'resource_url',
    'resource_description',
    'biblical_name',
    'pleiades_number',
    'map_keys',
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

// The published evidence rows that the Places list adds to the manual rows.
// The WHERE clause matches idx_evidence_places_published in database/schema.sql,
// and identifiers.pleiades_number is free text, so the number is its trailing
// digit run. A changed filter must change that partial index too.
const PUBLISHED_PLACE_EVIDENCE_SQL = `
    SELECT
        e.id AS evidence_id,
        e.title AS resource_title,
        substr(
            trim(i.pleiades_number),
            length(rtrim(trim(i.pleiades_number), '0123456789')) + 1
        ) AS pleiades_number,
        GROUP_CONCAT(DISTINCT m.map_key) AS map_keys,
        '/evidence/' || e.slug AS record_url
    FROM evidence e
    JOIN evidence_identifiers ei ON ei.evidence_id = e.id
    JOIN identifiers i ON i.id = ei.identifier_id
    LEFT JOIN map_pins mp ON mp.evidence_id = e.id
    LEFT JOIN maps m ON m.id = mp.map_id
    WHERE e.gospel_category = 'places'
      AND e.published_draft = 1
      AND i.published_draft = 1
      AND i.pleiades_number IS NOT NULL
      AND trim(i.pleiades_number) GLOB '*[0-9]'
    GROUP BY e.id, e.title, e.slug, pleiades_number
    ORDER BY e.title COLLATE NOCASE, e.id, pleiades_number
`;

/**
 * Get all resources for a specific list. Most lists are ordered by sort_order;
 * the Places list also adds published place evidence and sorts by name.
 * Parked items are excluded — list_key alone is not proof of membership.
 *
 * When `page` and `limit` are provided, returns a paginated response:
 *   { items: [...], total: N, page: N, limit: N, totalPages: N }
 * When they are absent, returns a flat array.
 */
function getByListKey(listKey, filters = {}) {
    if (!VALID_LIST_KEYS.includes(listKey)) return [];

    if (listKey === 'places') return getPlaces(filters);

    const { page, limit } = filters;
    const itemsSql =
        `SELECT ${ALL_COLUMNS}, ${PRIMARY_VERSE}, ${SECONDARY_VERSE} FROM resources WHERE list_key = ? AND published_draft = 1 AND in_holding_pen = 0 ORDER BY sort_order, id`;
    const countSql =
        'SELECT COUNT(*) AS total FROM resources WHERE list_key = ? AND published_draft = 1 AND in_holding_pen = 0';

    return paginate(db, itemsSql, countSql, [listKey], { page, limit });
}

// One row per name: an evidence row merges into the manual row with its number
// or evidence_id, and map keys from both are joined in PLACE_MAP_KEYS order.
function getPlaces(filters = {}) {
    const manualRows = cachedStatement(db, `
        SELECT ${ALL_COLUMNS}, ${PRIMARY_VERSE}, ${SECONDARY_VERSE}
        FROM resources
        WHERE list_key = 'places' AND published_draft = 1 AND in_holding_pen = 0
        ORDER BY resource_title COLLATE NOCASE, id
    `).all();
    const evidenceRows = cachedStatement(db, PUBLISHED_PLACE_EVIDENCE_SQL).all();
    const byEvidenceId = new Map();
    const byPleiadesNumber = new Map();
    const rows = manualRows.map((row) => ({ ...row }));

    for (const row of rows) {
        if (row.evidence_id !== null) byEvidenceId.set(row.evidence_id, row);
        if (row.pleiades_number) {
            if (!byPleiadesNumber.has(row.pleiades_number)) {
                byPleiadesNumber.set(row.pleiades_number, row);
            }
        }
    }

    for (const evidenceRow of evidenceRows) {
        const row = byEvidenceId.get(evidenceRow.evidence_id)
            ?? byPleiadesNumber.get(evidenceRow.pleiades_number);

        if (row) {
            row.pleiades_number = evidenceRow.pleiades_number;
            row.evidence_id ??= evidenceRow.evidence_id;
            row.map_keys = mergePlaceMapKeys(row.map_keys, evidenceRow.map_keys);
            row.record_url ??= evidenceRow.record_url;
            continue;
        }

        rows.push({
            id: null,
            list_key: 'places',
            resource_title: evidenceRow.resource_title,
            resource_url: null,
            resource_description: null,
            biblical_name: null,
            pleiades_number: evidenceRow.pleiades_number,
            map_keys: mergePlaceMapKeys(evidenceRow.map_keys),
            sort_order: null,
            published_draft: 1,
            in_holding_pen: 0,
            item_type: 'item',
            evidence_id: evidenceRow.evidence_id,
            primary_verse: null,
            secondary_verse: null,
            record_url: evidenceRow.record_url,
        });
    }

    rows.sort((a, b) => a.resource_title.localeCompare(b.resource_title)
        || (a.id ?? Number.MAX_SAFE_INTEGER) - (b.id ?? Number.MAX_SAFE_INTEGER));
    return paginatePlaceRows(rows, filters);
}

function mergePlaceMapKeys(...values) {
    const keys = new Set(values.flatMap((value) =>
        typeof value === 'string' ? value.split(',').filter((key) => PLACE_MAP_KEY_SET.has(key)) : [],
    ));
    return PLACE_MAP_KEYS.filter((key) => keys.has(key)).join(',');
}

function paginatePlaceRows(rows, { page, limit } = {}) {
    if (page === undefined && limit === undefined) return rows;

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
    // The manuscripts list is derived from the registry now, so a legacy
    // manual row never surfaces in this public summary either.
    const sql = `
        SELECT
            list_key,
            COUNT(*) AS count,
            GROUP_CONCAT(id) AS resource_ids
        FROM resources
        WHERE published_draft = 1 AND in_holding_pen = 0 AND item_type = 'item'
          AND list_key <> 'manuscripts'
        GROUP BY list_key
        ORDER BY list_key
    `;
    return cachedStatement(db, sql).all();
}

// The manual manuscripts list is retired: the derived list reads the
// manuscript registry, so a new or newly published manual row would be a
// second, drifting copy. Existing rows stay readable for audit. The key
// itself stays valid, so legacy rows keep parsing.
function refuseManualManuscriptsRow() {
    const err = new Error('The manuscripts list is derived from the manuscript registry');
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
    if (row.list_key === 'manuscripts') refuseManualManuscriptsRow();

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
    if (targetListKey === 'manuscripts' && existing.list_key !== 'manuscripts') {
        refuseManualManuscriptsRow();
    }
    if (
        targetListKey === 'manuscripts' &&
        row.published_draft === 1 &&
        existing.published_draft !== 1
    ) {
        refuseManualManuscriptsRow();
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
    const wanted = new Set(listKeys.filter((key) => key !== 'manuscripts'));

    const drop = db.prepare('DELETE FROM resources WHERE evidence_id = ? AND list_key = ?');
    for (const listKey of current) {
        if (!wanted.has(listKey)) drop.run(evidence.id, listKey);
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

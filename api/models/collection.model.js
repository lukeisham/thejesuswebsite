// Collection data access — all SQL for the `collections` table and its
// collection_* link tables lives here.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.
// routes/collections.js and routes/publish.js call it. The description is a
// rich-text document: description_plain holds its words, maintained here on
// save and never trusted from the client. publish.js needs `update`
// to accept published_draft, or publishing a collection has no effect.

const db = require('../config');
const { applyRichTextFields } = require('../lib/rich-text-document');
const { pickWritable, generateUniqueSlug, runUpdate, pagedOrBoundedList, cachedStatement } = require('./model-helpers');

// Named columns, not SELECT * (SQL-9). A new column in
// database/schema.sql reaches a response only after it is added here.
const ALL_COLUMNS = 'id, slug, title, description, description_plain, published_draft, created_at, updated_at, kind';
const LINK_COLUMNS = 'id, collection_id, evidence_id, sort_order, created_at';

// Columns the admin is allowed to write for collection creation/updates.
const WRITABLE_COLUMNS = [
    'slug',
    'title',
    'description',
    'kind',
    'published_draft',
];

// The record kinds a collection holds beside evidence, by their route segment.
// routes/collections.js makes four routes from each. Every name is a literal (SQL-4).
const LINK_KINDS = {
    witnesses: {
        key: 'witnesses', table: 'witnesses', junction: 'collection_witnesses', idColumn: 'witness_id',
        columns: 'r.id, r.title, r.slug, r.author, r.date_label, r.published_draft',
    },
    apologetics: {
        key: 'apologetics', table: 'apologetics', junction: 'collection_apologetics', idColumn: 'apologetic_id',
        columns: 'r.id, r.title, r.slug, r.author, r.date_label, r.published_draft',
    },
    'world-events': {
        key: 'world_events', table: 'world_events', junction: 'collection_world_events', idColumn: 'world_event_id',
        columns: 'r.id, r.title, r.slug, r.location, r.date_label, r.published_draft',
    },
};

// Each kind's records in saved order, under its response key. `publishedOnly`
// must stay true for the public read (API-5).
function linkedRecords(collectionId, publishedOnly) {
    return Object.fromEntries(Object.values(LINK_KINDS).map(({ key, table, junction, idColumn, columns }) => [
        key,
        cachedStatement(db, `
            SELECT ${columns}, l.sort_order
            FROM ${junction} l
            JOIN ${table} r ON l.${idColumn} = r.id
            WHERE l.collection_id = ?${publishedOnly ? ' AND r.published_draft = 1' : ''}
            ORDER BY l.sort_order, l.created_at, l.id
        `).all(collectionId),
    ]));
}

/**
 * Get all published collections with their evidence counts.
 *
 * When `page` and `limit` are provided, returns a paginated response:
 *   { items: [...], total: N, page: N, limit: N, totalPages: N }
 * When they are absent, returns a flat array of the newest MAX_PAGE_LIMIT rows (API-8),
 * so a caller must handle both shapes.
 * The count query is a separate statement because counting post-JOIN rows would
 * inflate the total: collection_evidence fans out per collection.
 */
function getAllPublished(filters = {}) {
    const { page, limit } = filters;
    const itemsSql = `
        SELECT
            c.id,
            c.slug,
            c.title,
            c.description,
            c.description_plain,
            c.kind,
            c.description_plain,
            c.published_draft,
            c.created_at,
            c.updated_at,
            COUNT(e.id) AS evidence_count
        FROM collections c
        LEFT JOIN collection_evidence ce ON c.id = ce.collection_id
        LEFT JOIN evidence e ON ce.evidence_id = e.id AND e.published_draft = 1
        WHERE c.published_draft = 1
        GROUP BY c.id
        ORDER BY c.created_at DESC, c.id DESC
    `;
    const countSql = `SELECT COUNT(*) AS total FROM collections WHERE published_draft = 1`;
    return pagedOrBoundedList(db, itemsSql, countSql, [], { page, limit });
}

/**
 * Every collection, drafts included, with the count of all linked evidence. Called by
 * GET /collections/admin, the list of the admin Collections page, so it must reach
 * signed-in routes only (API-5).
 */
function getAllAdmin() {
    return cachedStatement(db, `
        SELECT
            c.id,
            c.slug,
            c.title,
            c.description,
            c.description_plain,
            c.kind,
            c.description_plain,
            c.published_draft,
            c.created_at,
            c.updated_at,
            COUNT(ce.id) AS evidence_count
        FROM collections c
        LEFT JOIN collection_evidence ce ON c.id = ce.collection_id
        GROUP BY c.id
        ORDER BY c.created_at DESC
    `).all();
}

/**
 * Single published collection by slug, with its published evidence and records, or undefined if not found.
 * Serves an unauthenticated route, so both published_draft filters must stay (API-5).
 */
function getBySlug(slug) {
    const collection = cachedStatement(db, 'SELECT ' + ALL_COLUMNS + ' FROM collections WHERE slug = ? AND published_draft = 1')
        .get(slug);

    if (!collection) return undefined;

    const evidence = cachedStatement(db, 
            `
        SELECT
            e.id,
            e.title,
            e.slug,
            e.description,
            e.gospel_category,
            e.timeline_era,
            e.timeline_period,
            e.map_location,
            ce.sort_order
        FROM collection_evidence ce
        JOIN evidence e ON ce.evidence_id = e.id
        WHERE ce.collection_id = ? AND e.published_draft = 1
        ORDER BY ce.sort_order, ce.created_at
    `
        )
        .all(collection.id);

    return { ...collection, evidence, ...linkedRecords(collection.id, true) };
}

/**
 * Single collection by id with all its evidence and records, drafts included. `create` and `update`
 * return it, so it must reach signed-in routes only (API-5).
 */
function getById(id) {
    const collection = db.prepare('SELECT ' + ALL_COLUMNS + ' FROM collections WHERE id = ?').get(id);

    if (!collection) return undefined;

    const evidence = db
        .prepare(
            `
        SELECT
            e.id,
            e.title,
            e.slug,
            e.description,
            e.gospel_category,
            e.timeline_era,
            e.timeline_period,
            e.map_location,
            ce.sort_order
        FROM collection_evidence ce
        JOIN evidence e ON ce.evidence_id = e.id
        WHERE ce.collection_id = ?
        ORDER BY ce.sort_order, ce.created_at
    `
        )
        .all(id);

    return { ...collection, evidence, ...linkedRecords(id, false) };
}

/**
 * Create a new collection. Returns the created collection (without evidence).
 */
function create(data) {
    const row = pickWritable(data, WRITABLE_COLUMNS);
    applyRichTextFields(row, data, ['description']);
    row.slug = generateUniqueSlug(db, 'collections', row.slug);

    const columns = Object.keys(row);
    const placeholders = columns.map((column) => `@${column}`);

    const result = db
        .prepare(`INSERT INTO collections (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`)
        .run(row);

    return getById(result.lastInsertRowid);
}

/**
 * Update an existing collection. Only writable fields present in `data` are changed.
 * If the slug changes it is re-de-duplicated. Returns the updated collection with evidence,
 * or undefined if no collection has that id.
 */
function update(id, data) {
    if (!getById(id)) return undefined;

    const row = pickWritable(data, WRITABLE_COLUMNS);
    applyRichTextFields(row, data, ['description']);
    if (row.slug !== undefined) {
        row.slug = generateUniqueSlug(db, 'collections', row.slug, id);
    }

    runUpdate(db, 'collections', row, id);
    return getById(id);
}

/**
 * Delete a collection by id. Cascading deletes its evidence links. Returns true if removed.
 */
function remove(id) {
    const result = db.prepare('DELETE FROM collections WHERE id = ?').run(id);
    return result.changes > 0;
}

/**
 * Add evidence to a collection. Returns the created link.
 */
function addEvidence(collectionId, evidenceId, sortOrder = 0) {
    const result = db
        .prepare('INSERT INTO collection_evidence (collection_id, evidence_id, sort_order) VALUES (?, ?, ?)')
        .run(collectionId, evidenceId, sortOrder);

    return db.prepare('SELECT ' + LINK_COLUMNS + ' FROM collection_evidence WHERE id = ?').get(result.lastInsertRowid);
}

/**
 * Remove evidence from a collection. Returns true if removed.
 */
function removeEvidence(collectionId, evidenceId) {
    const result = db
        .prepare('DELETE FROM collection_evidence WHERE collection_id = ? AND evidence_id = ?')
        .run(collectionId, evidenceId);

    return result.changes > 0;
}

/**
 * Reorder evidence within a collection (drag-to-reorder).
 * Accepts an array of {evidence_id, sort_order} objects: the statement binds those names.
 */
function reorderEvidence(collectionId, items) {
    const stmt = db.prepare(
        'UPDATE collection_evidence SET sort_order = @sort_order WHERE collection_id = ? AND evidence_id = @evidence_id'
    );

    const transaction = db.transaction(() => {
        for (const item of items) {
            stmt.run(collectionId, item);
        }
    });

    transaction();
    return items.length;
}

/**
 * @param {string} kind - A key of LINK_KINDS.
 * @param {number} collectionId
 * @param {number} recordId
 * @param {number} [sortOrder]
 * @returns {object} The created link.
 */
function addRecord(kind, collectionId, recordId, sortOrder = 0) {
    const { junction, idColumn } = LINK_KINDS[kind];
    const result = db
        .prepare(`INSERT INTO ${junction} (collection_id, ${idColumn}, sort_order) VALUES (?, ?, ?)`)
        .run(collectionId, recordId, sortOrder);

    return db
        .prepare(`SELECT id, collection_id, ${idColumn}, sort_order, created_at FROM ${junction} WHERE id = ?`)
        .get(result.lastInsertRowid);
}

/**
 * @param {string} kind - A key of LINK_KINDS.
 * @param {number} collectionId
 * @param {number} recordId
 * @returns {boolean} True when a link was removed.
 */
function removeRecord(kind, collectionId, recordId) {
    const { junction, idColumn } = LINK_KINDS[kind];
    return db
        .prepare(`DELETE FROM ${junction} WHERE collection_id = ? AND ${idColumn} = ?`)
        .run(collectionId, recordId).changes > 0;
}

/**
 * @param {string} kind - A key of LINK_KINDS.
 * @param {number} collectionId
 * @param {object[]} items - {[idColumn]: number, sort_order: number}; the statement binds those names.
 * @returns {number} How many items were sent.
 */
function reorderRecords(kind, collectionId, items) {
    const { junction, idColumn } = LINK_KINDS[kind];
    const stmt = db.prepare(
        `UPDATE ${junction} SET sort_order = @sort_order WHERE collection_id = ? AND ${idColumn} = @${idColumn}`
    );
    db.transaction(() => {
        for (const item of items) stmt.run(collectionId, item);
    })();
    return items.length;
}

module.exports = {
    LINK_KINDS,
    addRecord,
    removeRecord,
    reorderRecords,
    getAllPublished,
    getAllAdmin,
    getBySlug,
    getById,
    create,
    update,
    remove,
    addEvidence,
    removeEvidence,
    reorderEvidence,
};

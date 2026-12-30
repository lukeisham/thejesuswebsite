// All SQL for `collections` and `collection_items`, the ordered contents of each
// collection. routes/collections.js, routes/publish.js and
// services/collection-deck-writer.js call it. An item is a text block, a link to
// a record, a live resource list or a picture slide; a save replaces the whole
// list. The description is a rich-text document: description_plain holds its
// words, maintained here on save and never trusted from the client. publish.js
// needs `update` to accept published_draft, or publishing has no effect.

const db = require('../config');
const { applyRichTextFields, parseDocument, plainText } = require('../lib/rich-text-document');
const { pickWritable, generateUniqueSlug, runUpdate, pagedOrBoundedList, cachedStatement } = require('./model-helpers');

// Named columns, not SELECT * (SQL-9). A new column in database/schema.sql
// reaches a response only after it is added here.
const ALL_COLUMNS = 'id, slug, title, summary, description, description_plain, published_draft, created_at, updated_at, kind';

const WRITABLE_COLUMNS = ['slug', 'title', 'summary', 'description', 'kind', 'published_draft'];

// The record types an item can link to, keyed by table. The keys are also the
// CHECK on collection_items.record_type and the list in
// admin/assets/js/admin-collection-editor.js. Every SQL name is a literal (SQL-4).
const RECORD_TYPES = {
    evidence: {
        url: '/evidence/',
        columns: 'id, title, slug, published_draft, NULL AS author, NULL AS location, NULL AS date_label, description',
    },
    witnesses: {
        url: '/resources/witnesses/',
        columns: 'id, title, slug, published_draft, author, NULL AS location, date_label, NULL AS description_plain',
    },
    apologetics: {
        url: '/resources/apologetics/',
        columns: 'id, title, slug, published_draft, author, NULL AS location, date_label, NULL AS description_plain',
    },
    world_events: {
        url: '/resources/world-events/',
        columns: 'id, title, slug, published_draft, NULL AS author, location, date_label, NULL AS description_plain',
    },
    blog_posts: {
        url: '/news-and-blog/blog/',
        columns: 'id, blog_title AS title, slug, published_draft, NULL AS author, NULL AS location, NULL AS date_label, NULL AS description_plain',
    },
};

const SLIDE_FIELDS = ['image', 'alt', 'width', 'height', 'title', 'artist', 'medium', 'label', 'verses', 'credit'];

/**
 * A linked record's excerpt is a teaser, so its footnote text is left out.
 * The evidence row carries its description document, not a shadow, so the
 * excerpt is derived here.
 */
function withTeaser(record) {
    if (!('description' in record)) return record;
    const { description, ...rest } = record;
    const description_plain = description ? plainText(description, 'description', { footnotes: false }) : null;
    return { ...rest, description_plain };
}

/** The records that the rows link to, as "type:id" → row, one query per type (SQL-9). */
function linkedRecords(rows) {
    const found = new Map();
    for (const [type, { columns }] of Object.entries(RECORD_TYPES)) {
        const ids = rows.filter((row) => row.record_type === type).map((row) => row.record_id);
        if (ids.length === 0) continue;
        const records = cachedStatement(db, `SELECT ${columns} FROM ${type} WHERE id IN (SELECT value FROM json_each(?))`)
            .all(JSON.stringify(ids));
        for (const record of records) found.set(`${type}:${record.id}`, withTeaser(record));
    }
    return found;
}

// `publishedOnly` must stay true for the public read (API-5): an unpublished
// record drops its item, and a slide keeps its picture without the link.
function itemsOf(collectionId, publishedOnly) {
    const rows = cachedStatement(db, `
        SELECT kind, record_type, record_id, list_key, data
        FROM collection_items WHERE collection_id = ? ORDER BY sort_order, id
    `).all(collectionId);
    const records = linkedRecords(rows);

    return rows.flatMap((row) => {
        const data = row.data ? JSON.parse(row.data) : {};
        const found = records.get(`${row.record_type}:${row.record_id}`);
        const record = found && (!publishedOnly || found.published_draft === 1) ? found : null;
        const link = record && {
            record_type: row.record_type,
            record_id: row.record_id,
            record: { ...record, url: RECORD_TYPES[row.record_type].url + record.slug },
        };
        if (row.kind === 'text') return [{ kind: 'text', body: data.body }];
        if (row.kind === 'list') return [{ kind: 'list', list_key: row.list_key }];
        if (row.kind === 'record') return link ? [{ kind: 'record', ...link }] : [];
        return [{ kind: 'slide', ...data, ...link }];
    });
}

function itemRow(item) {
    const row = { kind: item.kind, record_type: null, record_id: null, list_key: null, data: null };
    if (item.kind === 'text') row.data = JSON.stringify({ body: parseDocument(item.body, 'items') });
    if (item.kind === 'list') row.list_key = item.list_key;
    if ((item.kind === 'record' || item.kind === 'slide') && item.record_type) {
        row.record_type = item.record_type;
        row.record_id = item.record_id;
    }
    if (item.kind === 'slide') {
        row.data = JSON.stringify(Object.fromEntries(SLIDE_FIELDS.map((field) => [field, item[field] ?? ''])));
    }
    return row;
}

function replaceItems(collectionId, items) {
    db.prepare('DELETE FROM collection_items WHERE collection_id = ?').run(collectionId);
    const insert = db.prepare(`
        INSERT INTO collection_items (collection_id, sort_order, kind, record_type, record_id, list_key, data)
        VALUES (@collection_id, @sort_order, @kind, @record_type, @record_id, @list_key, @data)
    `);
    items.forEach((item, index) => insert.run({ ...itemRow(item), collection_id: collectionId, sort_order: index }));
}

/**
 * Published collections. With `page` and `limit`, a paginated object
 * { items, total, page, limit, totalPages }; without them, a flat array of the
 * newest MAX_PAGE_LIMIT rows (API-8). A caller must handle both shapes.
 */
function getAllPublished(filters = {}) {
    const { page, limit } = filters;
    const itemsSql = `
        SELECT ${ALL_COLUMNS} FROM collections
        WHERE published_draft = 1
        ORDER BY created_at DESC, id DESC
    `;
    const countSql = 'SELECT COUNT(*) AS total FROM collections WHERE published_draft = 1';
    return pagedOrBoundedList(db, itemsSql, countSql, [], { page, limit });
}

/**
 * Every collection, drafts included, with its number of items. For the admin
 * list, so it must reach signed-in routes only (API-5).
 */
function getAllAdmin() {
    return cachedStatement(db, `
        SELECT ${ALL_COLUMNS},
               (SELECT COUNT(*) FROM collection_items i WHERE i.collection_id = collections.id) AS item_count
        FROM collections
        ORDER BY created_at DESC, id DESC
    `).all();
}

/** One published collection with its published items, or undefined. Unauthenticated (API-5). */
function getBySlug(slug) {
    const collection = cachedStatement(db, `SELECT ${ALL_COLUMNS} FROM collections WHERE slug = ? AND published_draft = 1`)
        .get(slug);
    return collection && { ...collection, items: itemsOf(collection.id, true) };
}

/** One collection with all its items, drafts included, so signed-in routes only (API-5). */
function getById(id) {
    const collection = cachedStatement(db, `SELECT ${ALL_COLUMNS} FROM collections WHERE id = ?`).get(id);
    return collection && { ...collection, items: itemsOf(collection.id, false) };
}

/** Create a collection and its items. The route has validated both (API-4). */
const create = db.transaction((data) => {
    const row = pickWritable(data, WRITABLE_COLUMNS);
    applyRichTextFields(row, data, ['description']);
    row.slug = generateUniqueSlug(db, 'collections', row.slug);

    const columns = Object.keys(row);
    const placeholders = columns.map((column) => `@${column}`);
    const { lastInsertRowid } = db
        .prepare(`INSERT INTO collections (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`)
        .run(row);

    if (data.items) replaceItems(lastInsertRowid, data.items);
    return getById(lastInsertRowid);
});

/**
 * Change the fields present in `data`; `items`, when present, replaces the list.
 * Returns undefined when no collection has the id.
 */
const update = db.transaction((id, data) => {
    if (!getById(id)) return undefined;

    const row = pickWritable(data, WRITABLE_COLUMNS);
    applyRichTextFields(row, data, ['description']);
    if (row.slug !== undefined) row.slug = generateUniqueSlug(db, 'collections', row.slug, id);

    if (Object.keys(row).length) runUpdate(db, 'collections', row, id);
    if (data.items) replaceItems(id, data.items);
    return getById(id);
});

/** Delete a collection; the cascade removes its items. True when a row went. */
function remove(id) {
    return db.prepare('DELETE FROM collections WHERE id = ?').run(id).changes > 0;
}

module.exports = {
    RECORD_TYPES,
    SLIDE_FIELDS,
    getAllPublished,
    getAllAdmin,
    getBySlug,
    getById,
    create,
    update,
    remove,
};

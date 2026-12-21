// News article data access — all SQL for the `news_articles` table lives here.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.

const db = require('../config');
const { pickWritable, generateUniqueSlug, runUpdate, pagedOrBoundedList, cachedStatement } = require('./model-helpers');

// Columns the admin is allowed to write. Listed explicitly so a stray field in
// the request body can never reach the database (JS-2: predictable, no surprises).
const WRITABLE_COLUMNS = [
    'slug',
    'news_article_title',
    'news_article_url',
    'news_article_date',
    'news_article_author',
    'news_article_publisher',
    'news_article_thumbnail',
    'news_article_thumbnail_alt',
    'landing_page_display',
    'published_draft',
    'metadata_keywords',
];

// SQL-9: named columns instead of SELECT * — the full WRITABLE_COLUMNS set
// plus id.
// The thumbnail column holds the registered picture's main path. Reads
// join the registry on it for the thumbnail derivative and the effective
// alt: the per-use column where present (an empty string is explicitly
// blank and wins), otherwise the registry alt.
const PICTURE_JOIN =
    'LEFT JOIN pictures p ON p.image_path = news_articles.news_article_thumbnail';
const ALL_COLUMNS =
    ['id', ...WRITABLE_COLUMNS].map((column) => `news_articles.${column}`).join(', ') +
    ', p.thumb_path AS news_article_thumbnail_thumb_path' +
    ', COALESCE(news_articles.news_article_thumbnail_alt, p.alt) AS news_article_thumbnail_effective_alt';

/**
 * Every news article, drafts included, newest first, for the admin page
 * admin/news/index.html. Its edit modal fills each field from these rows and
 * saves them all, so a column left out here is cleared on the next save.
 *
 * @returns {object[]}
 */
function getAllAdmin() {
    return cachedStatement(db, `SELECT ${ALL_COLUMNS} FROM news_articles ${PICTURE_JOIN} ORDER BY news_articles.news_article_date DESC, news_articles.id DESC`)
        .all();
}

/**
 * Published news articles for the public site, newest first.
 *
 * When `page` and `limit` are provided, returns a paginated response:
 *   { items: [...], total: N, page: N, limit: N, totalPages: N }
 * When they are absent, returns a flat array of the newest MAX_PAGE_LIMIT rows (API-8).
 *
 * @param {{page?: number, limit?: number}} [filters]
 * @returns {object[]|{items: object[], total: number, page: number, limit: number, totalPages: number}}
 */
function getAllPublished(filters = {}) {
    const { page, limit } = filters;
    const itemsSql = `SELECT ${ALL_COLUMNS} FROM news_articles ${PICTURE_JOIN} WHERE news_articles.published_draft = 1 ORDER BY news_articles.news_article_date DESC, news_articles.id DESC`;
    const countSql = `SELECT COUNT(*) AS total FROM news_articles WHERE published_draft = 1`;
    return pagedOrBoundedList(db, itemsSql, countSql, [], { page, limit });
}

/**
 * Published news articles marked for landing page display, newest first.
 * Used for featured/promoted articles on the home page.
 * No LIMIT on purpose: an admin ticks landing_page_display by hand, so the list stays small.
 *
 * @returns {object[]}
 */
function getLandingPageArticles() {
    return cachedStatement(db, 
            `SELECT ${ALL_COLUMNS} FROM news_articles ${PICTURE_JOIN} WHERE news_articles.published_draft = 1 AND news_articles.landing_page_display = 1 ORDER BY news_articles.news_article_date DESC, news_articles.id DESC`
        )
        .all();
}

/**
 * Single published news article by slug, or undefined if not found.
 *
 * @param {string} slug
 * @returns {object|undefined}
 */
function getBySlug(slug) {
    return cachedStatement(db, `SELECT ${ALL_COLUMNS} FROM news_articles ${PICTURE_JOIN} WHERE news_articles.slug = ? AND news_articles.published_draft = 1`)
        .get(slug);
}

/**
 * Single news article by id regardless of publish state — for admin.
 *
 * @param {number} id
 * @returns {object|undefined}
 */
function getById(id) {
    return db.prepare(`SELECT ${ALL_COLUMNS} FROM news_articles ${PICTURE_JOIN} WHERE news_articles.id = ?`).get(id);
}

/**
 * Insert a new news article. `data.slug` is treated as a desired base slug and
 * de-duplicated automatically. Returns the created row.
 *
 * @param {object} data
 * @returns {object}
 */
function create(data) {
    const row = pickWritable(data, WRITABLE_COLUMNS);
    row.slug = generateUniqueSlug(db, 'news_articles', row.slug);

    const columns = Object.keys(row);
    const placeholders = columns.map((column) => `@${column}`);

    const result = db
        .prepare(`INSERT INTO news_articles (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`)
        .run(row);

    return getById(result.lastInsertRowid);
}

/**
 * Update an existing news article. Only writable fields present in `data` are changed.
 * If the slug changes it is re-de-duplicated. Returns the updated row,
 * or undefined if no row has that id.
 *
 * @param {number} id
 * @param {object} data
 * @returns {object|undefined}
 */
function update(id, data) {
    if (!getById(id)) return undefined;

    const row = pickWritable(data, WRITABLE_COLUMNS);
    if (row.slug !== undefined) {
        row.slug = generateUniqueSlug(db, 'news_articles', row.slug, id);
    }

    if (!runUpdate(db, 'news_articles', row, id)) return getById(id);
    return getById(id);
}

/**
 * Delete a news article by id. Returns true if a row was removed.
 *
 * @param {number} id
 * @returns {boolean}
 */
function remove(id) {
    const result = db.prepare('DELETE FROM news_articles WHERE id = ?').run(id);
    return result.changes > 0;
}

module.exports = {
    getAllAdmin,
    getAllPublished,
    getLandingPageArticles,
    getBySlug,
    getById,
    create,
    update,
    remove,
};

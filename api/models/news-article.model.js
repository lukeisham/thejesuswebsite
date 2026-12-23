// News article data access — all SQL for the `news_articles` table lives here.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.
// routes/news-articles.js serves these reads and writes, and routes/publish.js
// publishes through this module, so a renamed export breaks both.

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
    // No page reads this column and no editor sets it.
    'landing_page_display',
    'published_draft',
    'metadata_keywords',
    'news_article_archive_url',
];

// The number of articles on the News and Blog front page. It must equal the
// news `limit` in frontend/assets/js/news-and-blog.js, or an article is archived
// while still on that page, or never archived after it leaves.
const FRONT_PAGE_NEWS = 5;

// Bounds one archiving run (API-8). A later run takes the rest.
const ARCHIVE_BATCH = 50;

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
 * Published articles that have left the front page, have a web address and have
 * no archive copy, newest first. The order matches getAllPublished, so "left the
 * front page" means what a visitor sees. Read by lib/news-archiving.js.
 *
 * @returns {{id: number, news_article_url: string}[]}
 */
function getAwaitingArchive() {
    return cachedStatement(db, `SELECT id, news_article_url FROM (
            SELECT id, news_article_url, news_article_archive_url FROM news_articles
            WHERE published_draft = 1
            ORDER BY news_article_date DESC, id DESC
            LIMIT -1 OFFSET ?
        )
        WHERE news_article_archive_url IS NULL
          AND (news_article_url LIKE 'http://%' OR news_article_url LIKE 'https://%')
        LIMIT ?`)
        .all(FRONT_PAGE_NEWS, ARCHIVE_BATCH);
}

/**
 * Store a found or created archive address. The write is skipped when the
 * article's address changed or an archive address arrived while the Internet
 * Archive was answering, so a slow reply never overwrites an admin's save.
 *
 * @param {number} id
 * @param {string} articleUrl The address that was archived.
 * @param {string} archiveUrl
 * @returns {boolean} True when the row was written.
 */
function setArchiveUrl(id, articleUrl, archiveUrl) {
    const result = cachedStatement(db, `UPDATE news_articles SET news_article_archive_url = ?
        WHERE id = ? AND news_article_url = ? AND news_article_archive_url IS NULL`)
        .run(archiveUrl, id, articleUrl);
    return result.changes > 0;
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
    const existing = getById(id);
    if (!existing) return undefined;

    const row = pickWritable(data, WRITABLE_COLUMNS);
    // An archive copy belongs to one address. The admin form resends the old
    // copy with a new address, so an unchanged value is cleared too.
    const addressChanged = row.news_article_url !== undefined && row.news_article_url !== existing.news_article_url;
    const copyUnchanged = row.news_article_archive_url === undefined
        || row.news_article_archive_url === existing.news_article_archive_url;
    if (addressChanged && copyUnchanged) row.news_article_archive_url = null;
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
    getBySlug,
    getById,
    create,
    update,
    remove,
    getAwaitingArchive,
    setArchiveUrl,
    FRONT_PAGE_NEWS,
};

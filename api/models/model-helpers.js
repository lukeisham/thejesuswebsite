// Shared model helpers used by the files in models/: whitelisted writes, unique
// slugs, bounded public lists and the per-database statement cache. Each function
// is small and single-purpose so that no model repeats the logic (SR-4).

const ERRORS = require("../lib/error-codes");

// API-8: the largest page a public list returns. paginate() clamps `limit` to it,
// and a bare list call (no page or limit) returns this many newest rows. Shared so
// the two caps cannot drift apart.
const MAX_PAGE_LIMIT = 100;

// SQL-4: generateUniqueSlug interpolates `table` directly into raw SQL, so it
// must come from this hardcoded whitelist — every table that has a `slug`
// column and calls this shared helper.
const SLUG_UNIQUE_TABLES = new Set([
  "evidence",
  "responses",
  "context_essays",
  "historiography",
  "blog_posts",
  "news_articles",
  "wikipedia_articles",
  "collections",
  "archaeological_sites",
  "witnesses",
  "apologetics",
  "world_events",
  "challenges",
  "timeline_data",
]);

// One statement cache per database object. Keying on the db means a test (or
// any caller) that hands a model a different database never gets a statement
// compiled against the old one: tests replace `../config` through
// Module._cache with their own in-memory db, and a statement from another db
// would read the wrong data.
const statementCaches = new WeakMap();

/**
 * Prepare `sql` once per database and return the same compiled statement on
 * every later call (SQL-1). better-sqlite3 compiles on every `db.prepare()`,
 * so the public list and detail reads call this instead.
 *
 * Compiles on first use, never at require time: route and guard tests load a
 * model against a partial in-memory schema, where an eager prepare() throws.
 * `sql` must come from a bounded set of fixed strings (SQL-2, SQL-4): every
 * distinct string stays in the cache for the life of the database.
 *
 * @param {object} db  - better-sqlite3 database instance.
 * @param {string} sql - Fixed SQL text with `?` placeholders for values.
 * @returns {object} The better-sqlite3 Statement.
 */
function cachedStatement(db, sql) {
  let cache = statementCaches.get(db);
  if (!cache) {
    cache = new Map();
    statementCaches.set(db, cache);
  }
  let statement = cache.get(sql);
  if (!statement) {
    statement = db.prepare(sql);
    cache.set(sql, statement);
  }
  return statement;
}

/**
 * Keep only whitelisted columns from an arbitrary input object.
 * Used by create() and update() in every model — the whitelist is the only
 * thing standing between the request body and the database, so stray body
 * fields never reach a SQL statement (JS-2).
 *
 * @param {object} data      - Raw input object (e.g. request body).
 * @param {string[]} columns  - Whitelist of permitted column names.
 * @returns {object} A new object containing only whitelisted keys whose
 *                   values are not `undefined`.
 */
function pickWritable(data, columns) {
  const row = {};
  for (const column of columns) {
    if (data[column] !== undefined) row[column] = data[column];
  }
  return row;
}

/**
 * Refuse an empty slug and one with `/`, `\` or `..`, which could escape the
 * folder of a generated page. Other characters pass: some slugs carry uppercase
 * letters. The stricter pattern is a request check, checkSlug in
 * lib/journal-field-validation.js. The thrown Error carries a registry `code`,
 * so a route can catch it and use sendValidationError.
 *
 * @param {string} slug
 * @throws {Error} with `.code === ERRORS.INVALID_SLUG.code` on invalid input
 */
function validateSlug(slug) {
  if (typeof slug !== "string" || slug.length === 0) {
    const err = new Error(ERRORS.INVALID_SLUG.message);
    err.code = ERRORS.INVALID_SLUG.code;
    throw err;
  }
  // Rejected, never rewritten: a silently changed slug would change the URL (JS-2).
  if (slug.includes("/") || slug.includes("\\") || slug.includes("..")) {
    const err = new Error(ERRORS.INVALID_SLUG.message);
    err.code = ERRORS.INVALID_SLUG.code;
    throw err;
  }
}

/**
 * Build a slug guaranteed unique against a given table. Models call it on create
 * and update. If `baseSlug` is taken, it appends a number: `slug-2`, `slug-3`.
 * `excludeId` lets an update keep its own slug without colliding with itself.
 *
 * @param {object} db        - better-sqlite3 database instance.
 * @param {string} table     - Table name.
 * @param {string} baseSlug   - Desired base slug.
 * @param {number|null} [excludeId=null] - Row id to exclude from the
 *                                         uniqueness check.
 * @returns {string} A unique slug.
 */
function generateUniqueSlug(db, table, baseSlug, excludeId = null) {
  if (!SLUG_UNIQUE_TABLES.has(table)) {
    throw new Error(`Unknown table in generateUniqueSlug: ${table}`);
  }

  // Validate before touching the database (JS-2: reject bad input early).
  validateSlug(baseSlug);

  const slugExists = db.prepare(
    `SELECT 1 FROM ${table} WHERE slug = ? AND id IS NOT ?`,
  );

  let candidate = baseSlug;
  let suffix = 2;
  while (slugExists.get(candidate, excludeId)) {
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

/**
 * Build and execute an `UPDATE ... SET a = @a, b = @b WHERE id = @id` for
 * whichever columns are present in `row`. Runs nothing and returns `false` if
 * `row` is empty (no columns to change) — the caller is expected to fall back
 * to returning the existing row in that case.
 *
 * @param {object} db      - better-sqlite3 database instance.
 * @param {string} table   - Table name.
 * @param {object} row     - Key/value pairs to set. Must include at least
 *                           one column; `id` is automatically appended.
 * @param {number} id      - Primary-key value for the WHERE clause.
 * @returns {boolean} `true` if the UPDATE was executed, `false` if `row`
 *                    was empty (no statement run).
 */
function runUpdate(db, table, row, id) {
  const columns = Object.keys(row);
  if (columns.length === 0) return false;

  const assignments = columns.map((column) => `${column} = @${column}`);
  db.prepare(
    `UPDATE ${table} SET ${assignments.join(", ")} WHERE id = @id`,
  ).run({ ...row, id });
  return true;
}

/**
 * Shared paged read for public `getAllPublished`-style model functions, so that
 * the paged lists clamp `limit` the same way (API-8, SR-4).
 *
 * No `page`/`limit` in `options` → runs `itemsSql` unmodified and returns a flat
 * array with no cap. A public list calls pagedOrBoundedList(), which adds the
 * cap on that bare call. `page`/`limit` given →
 * validates `page`, clamps `limit` to 1..MAX_PAGE_LIMIT, and returns
 * `{ items, total, page, limit, totalPages }`. Statements come from
 * cachedStatement(), so `itemsSql` and `countSql` must be fixed strings.
 *
 * @param {object} db        - better-sqlite3 database instance.
 * @param {string} itemsSql  - SELECT statement (no LIMIT/OFFSET) for the page of rows.
 * @param {string} countSql  - SELECT COUNT(*) AS total statement matching itemsSql's WHERE clause.
 * @param {Array} params     - Positional params shared by itemsSql and countSql.
 * @param {object} [options]
 * @param {*} [options.page]  - 1-based page number. Omit (with limit) for a flat array.
 * @param {*} [options.limit] - Page size, clamped to 1..MAX_PAGE_LIMIT. Defaults to 20 when page is given.
 * @throws {Error} with `.code === ERRORS.INVALID_NUMERIC_PARAM.code` and
 *                 `.field === "page"` when `page` is not a positive integer.
 */
function paginate(db, itemsSql, countSql, params, options = {}) {
  const { page, limit } = options;

  if (page === undefined && limit === undefined) {
    return cachedStatement(db, itemsSql).all(...params);
  }

  let pageNum = 1;
  if (page !== undefined) {
    pageNum = Number(page);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      const err = new Error(ERRORS.INVALID_NUMERIC_PARAM.message);
      err.code = ERRORS.INVALID_NUMERIC_PARAM.code;
      err.field = "page";
      throw err;
    }
  }

  const limitNum = Math.min(Math.max(Number(limit) || 20, 1), MAX_PAGE_LIMIT);

  const { total } = cachedStatement(db, countSql).get(...params);
  const offset = (pageNum - 1) * limitNum;
  const items = cachedStatement(db, `${itemsSql} LIMIT ? OFFSET ?`).all(
    ...params,
    limitNum,
    offset,
  );

  return {
    items,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum),
  };
}

/**
 * Public list read for the models whose list routes take ?page= and ?limit=.
 * With neither one, returns the first MAX_PAGE_LIMIT rows of `itemsSql` as a flat
 * array, so a bare GET cannot dump a whole table (API-8). With either one, defers
 * to paginate() and returns the envelope. The ORDER BY in `itemsSql` decides which
 * rows the bare call keeps, so every caller keeps its own.
 *
 * @param {object} db        - better-sqlite3 database instance.
 * @param {string} itemsSql  - SELECT statement (no LIMIT/OFFSET), ending in its ORDER BY.
 * @param {string} countSql  - SELECT COUNT(*) AS total statement matching itemsSql's WHERE clause.
 * @param {Array} params     - Positional params shared by itemsSql and countSql.
 * @param {object} [options]
 * @param {*} [options.page]  - 1-based page number. See paginate().
 * @param {*} [options.limit] - Page size. See paginate().
 * @returns {object[]|{items: object[], total: number, page: number, limit: number, totalPages: number}}
 */
function pagedOrBoundedList(db, itemsSql, countSql, params, options = {}) {
  const { page, limit } = options;
  if (page === undefined && limit === undefined) {
    return cachedStatement(db, `${itemsSql} LIMIT ?`).all(...params, MAX_PAGE_LIMIT);
  }
  return paginate(db, itemsSql, countSql, params, options);
}

module.exports = {
  MAX_PAGE_LIMIT,
  pickWritable,
  generateUniqueSlug,
  runUpdate,
  validateSlug,
  paginate,
  pagedOrBoundedList,
  cachedStatement,
};

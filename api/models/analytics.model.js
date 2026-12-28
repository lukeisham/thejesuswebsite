// Analytics data access — all SQL for the `analytics` and `web_vitals` tables
// lives here. Records page views and speed measurements, and answers the
// aggregate questions of routes/analytics.js and routes/performance.js.
// lib/analytics-retention.js calls the pruning.
// No HTTP concerns in this file: no req, no res, no status codes.
// Bots are recorded (is_bot = 1) but only getBotStats counts them; every other
// statistic is human traffic, so the dashboard's visitor numbers exclude crawlers.

const db = require("../config");
const { pickWritable } = require("./model-helpers");

// Named columns, not SELECT * (SQL-9). A new column in
// database/schema.sql reaches a response only after it is added here.
const ALL_COLUMNS = "id, page, referrer, user_agent, session_id, visited_at, device_type, browser, os, country, is_bot, search_terms";

// Only these fields are ever written; `visited_at` defaults in the schema.
// A new recorded field needs a database/schema.sql column and a migration, an
// entry here and in ALL_COLUMNS, and a derivation in api/routes/analytics.js.
// Add it to recordPageView() in frontend/assets/js/api.js only if the server
// cannot know it.
const WRITABLE_COLUMNS = [
  "page",
  "referrer",
  "user_agent",
  "session_id",
  "device_type",
  "browser",
  "os",
  "country",
  "is_bot",
  "search_terms",
];

// Constant SQL, never user input. A row with is_bot NULL counts as human. Used
// by every analytics statistic except getBotStats' bot and unknown counts and
// getRecent; a statistic that omits it silently counts crawlers.
const HUMAN = "(is_bot = 0 OR is_bot IS NULL)";

// visited_at is stored as "YYYY-MM-DD HH:MM:SS" and callers send ISO 8601, which
// compares wrongly as text. datetime() converts the parameter only, so
// idx_analytics_visited_at can still serve the filter. Every `since` query uses
// this constant.
const SINCE = "visited_at >= datetime(?)";

/**
 * The ISO start of the dashboard window: 00:00:00 UTC, `days - 1` days ago, so
 * `days` whole UTC days are included. The route computes it once and passes it
 * to every query, so the cards, tables and trend share one window start.
 * @param {number} days
 * @returns {string} ISO 8601 timestamp
 */
function windowStart(days) {
  const now = new Date();
  const startOfToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(startOfToday - (days - 1) * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Record a single page view. `page` is required; the rest are best-effort.
 * @param {Object} data - Keys of WRITABLE_COLUMNS; others are dropped.
 * @returns {number} id of the new row
 */
function record(data) {
  const row = pickWritable(data, WRITABLE_COLUMNS);

  const columns = Object.keys(row);
  const placeholders = columns.map((column) => `@${column}`);

  const result = db
    .prepare(
      `INSERT INTO analytics (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
    )
    .run(row);

  return result.lastInsertRowid;
}

/**
 * Most-viewed pages by humans over the whole history, highest first.
 * @param {number} [limit]
 * @returns {{page: string, views: number}[]}
 */
function getTopPages(limit = 20) {
  return db
    .prepare(
      `SELECT page, COUNT(*) AS views FROM analytics WHERE ${HUMAN} GROUP BY page ORDER BY views DESC LIMIT ?`,
    )
    .all(limit);
}

/**
 * Human views and unique sessions, optionally since an ISO date string.
 * @param {string|null} [since]
 * @returns {{total_views: number, unique_sessions: number}}
 */
function getSummary(since = null) {
  const where = since ? `WHERE ${HUMAN} AND ${SINCE}` : `WHERE ${HUMAN}`;
  const params = since ? [since] : [];
  return db
    .prepare(
      `SELECT COUNT(*) AS total_views, COUNT(DISTINCT session_id) AS unique_sessions FROM analytics ${where}`,
    )
    .get(...params);
}

/**
 * Top human referrers, ignoring direct (null/empty) traffic.
 * @param {number} [limit]
 * @param {boolean} [external] - Also leaves out thejesuswebsite.org, so only
 *   outside traffic sources show.
 * @param {string|null} [since] - ISO 8601.
 * @returns {{referrer: string, count: number}[]}
 */
function getTopReferrers(limit = 20, external = false, since = null) {
  let sql =
    `SELECT referrer, COUNT(*) AS count FROM analytics WHERE ${HUMAN} AND referrer IS NOT NULL AND referrer <> ''`;
  const params = [];

  if (external) {
    sql += " AND LOWER(referrer) NOT LIKE '%thejesuswebsite.org%'";
  }

  if (since) {
    sql += ` AND ${SINCE}`;
    params.push(since);
  }

  sql += " GROUP BY referrer ORDER BY count DESC LIMIT ?";
  params.push(limit);

  return db.prepare(sql).all(...params);
}

/**
 * Top pages within the last `days`, each with views, unique sessions,
 * and a daily trend array (oldest first, zero-filled for missing days).
 * @param {number} days
 * @param {number} limit
 * @param {string} since ISO start of the window, from windowStart(days)
 * @returns {{ page: string, views: number, unique: number, trend: number[] }[]}
 */
function getTopPagesWithTrend(days, limit = 5, since = windowStart(days)) {
  // `days` goes into the SQL text below, so it is checked against a fixed list
  // here and the route's own check is not relied on (SQL-4).
  if (![7, 30, 90].includes(days)) {
    throw new Error("Invalid days parameter");
  }

  const topPages = db
    .prepare(
      `
        SELECT page, COUNT(*) AS views, COUNT(DISTINCT session_id) AS unique_sessions
        FROM analytics
        WHERE ${HUMAN} AND ${SINCE}
        GROUP BY page
        ORDER BY views DESC
        LIMIT ?
    `,
    )
    .all(since, limit);

  const trendStmt = db.prepare(`
        WITH RECURSIVE dates(d) AS (
            SELECT date('now', '-${days - 1} days')
            UNION ALL
            SELECT date(d, '+1 day') FROM dates WHERE d < date('now')
        )
        SELECT COUNT(analytics.id) AS cnt
        FROM dates
        LEFT JOIN analytics ON date(analytics.visited_at) = dates.d AND analytics.page = ?
          AND ${HUMAN}
        GROUP BY dates.d
        ORDER BY dates.d
    `);

  return topPages.map((page) => ({
    page: page.page,
    views: page.views,
    unique: page.unique_sessions,
    trend: trendStmt.all(page.page).map((r) => r.cnt),
  }));
}

/**
 * Most recent visits, bots included (is_bot is on each row), newest first.
 * @param {number} [limit]
 * @returns {Object[]} rows with the ALL_COLUMNS keys
 */
function getRecent(limit = 50) {
  return db
    .prepare("SELECT " + ALL_COLUMNS + " FROM analytics ORDER BY visited_at DESC LIMIT ?")
    .all(limit);
}

/**
 * Top countries by human page views, optionally since an ISO date.
 * @param {string|null} since
 * @param {number} [limit]
 * @returns {{country: string|null, count: number}[]}
 */
function getTopCountries(since, limit = 10) {
  const where = since ? `WHERE ${HUMAN} AND ${SINCE}` : `WHERE ${HUMAN}`;
  const params = since ? [since] : [];
  params.push(limit);
  return db
    .prepare(
      `SELECT country, COUNT(*) AS count
       FROM analytics
       ${where}
       GROUP BY country
       ORDER BY count DESC
       LIMIT ?`,
    )
    .all(...params);
}

/**
 * Human device-type, browser, and OS breakdowns, optionally since an ISO date.
 * @param {string|null} since
 * @returns {{device_types: Object[], browsers: Object[], os: Object[]}}
 */
function getDeviceBreakdown(since) {
  const where = since ? `WHERE ${HUMAN} AND ${SINCE}` : `WHERE ${HUMAN}`;
  const params = since ? [since] : [];

  const deviceTypes = db
    .prepare(
      `SELECT device_type AS type, COUNT(*) AS count
       FROM analytics
       ${where}
       GROUP BY device_type
       ORDER BY count DESC
       LIMIT 10`,
    )
    .all(...params);

  const browsers = db
    .prepare(
      `SELECT browser AS name, COUNT(*) AS count
       FROM analytics
       ${where}
       GROUP BY browser
       ORDER BY count DESC
       LIMIT 10`,
    )
    .all(...params);

  const os = db
    .prepare(
      `SELECT os AS name, COUNT(*) AS count
       FROM analytics
       ${where}
       GROUP BY os
       ORDER BY count DESC
       LIMIT 10`,
    )
    .all(...params);

  return { device_types: deviceTypes, browsers, os };
}

/**
 * Top human search terms from search-engine referrers, optionally since an ISO date.
 * @param {string|null} since
 * @param {number} [limit]
 * @returns {{term: string, count: number}[]}
 */
function getSearchTerms(since, limit = 20) {
  const where = since
    ? `WHERE ${HUMAN} AND ${SINCE} AND search_terms IS NOT NULL AND search_terms <> ''`
    : `WHERE ${HUMAN} AND search_terms IS NOT NULL AND search_terms <> ''`;
  const params = since ? [since] : [];
  params.push(limit);
  return db
    .prepare(
      `SELECT search_terms AS term, COUNT(*) AS count
       FROM analytics
       ${where}
       GROUP BY search_terms
       ORDER BY count DESC
       LIMIT ?`,
    )
    .all(...params);
}

/**
 * Bot vs human stats, optionally since an ISO date. bot_breakdown groups the
 * bot rows by user_agent.
 * @param {string|null} since
 * @returns {{human: number, bot: number, unknown: number, bot_breakdown: Object[]}}
 */
function getBotStats(since) {
  const whereClause = since ? `WHERE ${SINCE}` : "";
  const params = since ? [since] : [];

  function buildWhere(existing, extra) {
    const parts = [existing];
    if (whereClause) parts.push(whereClause.replace("WHERE", "AND"));
    if (extra) parts.push(extra);
    return parts.join(" ");
  }

  const human = db
    .prepare(
      `SELECT COUNT(*) AS count FROM analytics ${buildWhere(`WHERE user_agent IS NOT NULL AND ${HUMAN}`)}`,
    )
    .get(...params);

  const bot = db
    .prepare(
      `SELECT COUNT(*) AS count FROM analytics ${buildWhere("WHERE is_bot = 1")}`,
    )
    .get(...params);

  const unknown = db
    .prepare(
      `SELECT COUNT(*) AS count FROM analytics ${buildWhere("WHERE user_agent IS NULL")}`,
    )
    .get(...params);

  const botBreakdown = db
    .prepare(
      `SELECT user_agent AS name, COUNT(*) AS count
       FROM analytics
       ${buildWhere("WHERE is_bot = 1")}
       GROUP BY user_agent
       ORDER BY count DESC
       LIMIT 10`,
    )
    .all(...params);

  return {
    human: human.count,
    bot: bot.count,
    unknown: unknown.count,
    bot_breakdown: botBreakdown,
  };
}

// Column names go into SQL text, so they come only from this list (SQL-4).
// routes/performance.js reads the results by these names.
const VITALS = ["lcp_ms", "cls", "inp_ms"];
const VITALS_SINCE = "recorded_at >= datetime(?)";

/**
 * Store the speed values of one page load. A value the browser could not measure
 * is null. routes/analytics.js validates the row first.
 * @param {{page: string, lcp_ms: number|null, cls: number|null, inp_ms: number|null}} row
 * @returns {void}
 */
function recordWebVitals(row) {
  db.prepare("INSERT INTO web_vitals (page, lcp_ms, cls, inp_ms) VALUES (@page, @lcp_ms, @cls, @inp_ms)").run(row);
}

// The 75th percentile is the smallest value that at least 75% of the samples do
// not exceed. One query covers every group, so no page costs a query (SQL-9).
function percentiles(column, groupColumn, where, params) {
  const partition = groupColumn ? `PARTITION BY ${groupColumn}` : "";
  const key = groupColumn ?? "NULL";
  return db
    .prepare(
      `SELECT page_key, MIN(value) AS p75, MAX(samples) AS samples
       FROM (
         SELECT ${key} AS page_key, ${column} AS value,
                cume_dist() OVER (${partition} ORDER BY ${column}) AS rank,
                COUNT(*) OVER (${partition}) AS samples
         FROM web_vitals
         WHERE ${column} IS NOT NULL AND ${where}
       )
       WHERE rank >= 0.75
       GROUP BY page_key`,
    )
    .all(...params);
}

/**
 * The 75th percentile of each speed value since a date, over all pages and for
 * the pages with the most page loads.
 * @param {string} since - ISO 8601 window start, from windowStart(days).
 * @param {number} [limit] - Most pages to return.
 * @returns {{overall: Object, pages: Object[]}} `overall[column]` and `pages[i][column]` are `{p75, samples}`; p75 is null with no sample.
 */
function getWebVitals(since, limit = 20) {
  const pages = db
    .prepare(`SELECT page, COUNT(*) AS loads FROM web_vitals WHERE ${VITALS_SINCE} GROUP BY page ORDER BY loads DESC, page LIMIT ?`)
    .all(since, limit);
  const overall = {};
  const none = { p75: null, samples: 0 };
  const pick = (row) => (row ? { p75: row.p75, samples: row.samples } : none);
  for (const column of VITALS) {
    overall[column] = pick(percentiles(column, null, VITALS_SINCE, [since])[0]);
    const byPage = new Map(percentiles(column, "page", VITALS_SINCE, [since]).map((row) => [row.page_key, row]));
    for (const page of pages) page[column] = pick(byPage.get(page.page));
  }
  return { overall, pages };
}

/**
 * Delete page views and speed measurements older than `days` days. Called by
 * lib/analytics-retention.js; each delete uses the index on its date column.
 * @param {number} days
 * @returns {number} rows deleted
 */
function pruneOlderThan(days) {
  const age = `-${Number(days)} days`;
  const views = db.prepare("DELETE FROM analytics WHERE visited_at < datetime('now', ?)").run(age);
  const vitals = db.prepare("DELETE FROM web_vitals WHERE recorded_at < datetime('now', ?)").run(age);
  return views.changes + vitals.changes;
}

module.exports = {
  record,
  windowStart,
  pruneOlderThan,
  recordWebVitals,
  getWebVitals,
  getTopPages,
  getSummary,
  getTopReferrers,
  getTopPagesWithTrend,
  getRecent,
  getTopCountries,
  getDeviceBreakdown,
  getSearchTerms,
  getBotStats,
};

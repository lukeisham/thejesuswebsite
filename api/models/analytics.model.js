// Analytics data access — all SQL for the `analytics` table lives here.
// Records one row per page view and answers the dashboard's aggregate questions.
// No HTTP concerns in this file: no req, no res, no status codes.
// Bots are recorded (is_bot = 1) but only getBotStats counts them; every other
// statistic is human traffic, so the dashboard's visitor numbers exclude crawlers.

const db = require("../config");
const { pickWritable } = require("./model-helpers");

// Named columns, not SELECT * (api-routes.md Invariants row 3). A new column in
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
// by every stat except getBotStats' bot queries and getRecent; a statistic that
// omits it silently counts crawlers.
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

/** Record a single page view. `page` is required; the rest are best-effort. */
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

/** Most-viewed pages by humans over the whole history, highest first. */
function getTopPages(limit = 20) {
  return db
    .prepare(
      `SELECT page, COUNT(*) AS views FROM analytics WHERE ${HUMAN} GROUP BY page ORDER BY views DESC LIMIT ?`,
    )
    .all(limit);
}

/** Human views and unique sessions, optionally since an ISO date string. */
function getSummary(since = null) {
  const where = since ? `WHERE ${HUMAN} AND ${SINCE}` : `WHERE ${HUMAN}`;
  const params = since ? [since] : [];
  return db
    .prepare(
      `SELECT COUNT(*) AS total_views, COUNT(DISTINCT session_id) AS unique_sessions FROM analytics ${where}`,
    )
    .get(...params);
}

/** Top human referrers, ignoring direct (null/empty) traffic.
 *  When `external` is truthy, also excludes same-site referrers
 *  (thejesuswebsite.org) so only outside traffic sources are shown.
 *  When `since` is set, only rows visited at or after it are counted. */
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
  // JS-2 / SQL-safety: `days` cannot be bound as a parameter inside SQLite's
  // datetime modifier syntax, so it is validated against a strict allow-list
  // here rather than trusting route-level validation.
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

/** Most recent visits, bots included (is_bot is on each row), newest first. */
function getRecent(limit = 50) {
  return db
    .prepare("SELECT " + ALL_COLUMNS + " FROM analytics ORDER BY visited_at DESC LIMIT ?")
    .all(limit);
}

/** Top countries by human page views, optionally since an ISO date. */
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

/** Human device-type, browser, and OS breakdowns, optionally since an ISO date. */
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

/** Top human search terms from search-engine referrers, optionally since an ISO date. */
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

/** Bot vs human stats, optionally since an ISO date.
 *  bot_breakdown groups by user_agent for rows flagged as bot. */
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

/**
 * Delete rows visited more than `days` days ago.
 * Called daily by lib/analytics-retention.js; uses idx_analytics_visited_at.
 * @param {number} days
 * @returns {number} rows deleted
 */
function pruneOlderThan(days) {
  return db
    .prepare("DELETE FROM analytics WHERE visited_at < datetime('now', ?)")
    .run(`-${Number(days)} days`).changes;
}

module.exports = {
  record,
  windowStart,
  pruneOlderThan,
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

// Finds where a record lives now, for routes/redirects.js: by an old page
// address, or by the record number of an evidence or timeline-data PURL. The triggers of
// slug_redirects in database/schema.sql write the old-address rows.

const db = require("../config");
const { CONTENT_PAGES } = require("../config/content-pages");
const { cachedStatement } = require("./model-helpers");

const PAGE_ADDRESS = /^(\/(?:[^/]+\/)+)([^/]+?)(?:\.html)?$/;

/**
 * The current address of the published record that once had this address. The
 * slug is looked up live, so a record renamed twice redirects in one step.
 *
 * @param {string} path - Decoded path of the request, such as "/evidence/old".
 * @returns {string | null} Null when no published record has moved from it.
 */
function findNewAddress(path) {
  const [, prefix, oldSlug] = PAGE_ADDRESS.exec(path) ?? [];
  // Both challenge types share a table; extraWhere keeps each under its own prefix.
  const config = Object.values(CONTENT_PAGES).find((page) => page.urlPattern === prefix);
  if (!config) return null;

  // Names come from CONTENT_PAGES, never from the request (SQL-4). The newest
  // row wins when two records have left the same slug.
  const row = cachedStatement(
    db,
    `SELECT record.${config.slugColumn} AS slug FROM slug_redirects
     JOIN ${config.table} AS record ON record.id = slug_redirects.record_id
     WHERE slug_redirects.record_table = ? AND slug_redirects.old_slug = ?
       AND record.published_draft = 1 ${config.extraWhere || ""}
     ORDER BY slug_redirects.id DESC LIMIT 1`,
  ).get(config.table, oldSlug);

  // A record back on its old slug would redirect to itself for ever.
  if (!row || row.slug === oldSlug) return null;
  return `${prefix}${encodeURIComponent(row.slug)}`;
}

/**
 * The current address of the published evidence record with this number.
 *
 * @param {number} id - `evidence.id`.
 * @returns {string | null} Null for a draft or a missing record.
 */
function findEvidenceAddress(id) {
  const row = cachedStatement(db, "SELECT slug FROM evidence WHERE id = ? AND published_draft = 1").get(id);
  return row ? `${CONTENT_PAGES.evidence.urlPattern}${encodeURIComponent(row.slug)}` : null;
}

/**
 * The current address of the published timeline-data record with this number.
 *
 * @param {number} id - `timeline_data.id`.
 * @returns {string | null} Null for a draft or a missing record.
 */
function findTimelineDataAddress(id) {
  const row = cachedStatement(db, "SELECT slug FROM timeline_data WHERE id = ? AND published_draft = 1").get(id);
  return row ? `${CONTENT_PAGES["timeline-data"].urlPattern}${encodeURIComponent(row.slug)}` : null;
}

module.exports = { findNewAddress, findEvidenceAddress, findTimelineDataAddress };

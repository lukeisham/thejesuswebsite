// The `identifiers` rows behind the "Unique identifier" field of a witness,
// apologetic record, world event or timeline-data record. document-record.model.js writes through it,
// and models/resource.model.js reads it for the derived lists. The shared table
// has one column for each kind of number, listed in lib/record-identifiers.js.

const db = require("../config");
const { IDENTIFIER_KINDS } = require("../lib/record-identifiers");

// Each record table's link table is `<link>_identifiers` (SQL-4).
const RECORD_LINKS = ["witness", "apologetic", "world_event", "timeline_data"];

/**
 * The id of a published row that holds this number and no other kind, made if
 * there is none, so two records with one number share a row. Called inside the
 * record save transaction.
 *
 * @param {string} column - A column of IDENTIFIER_KINDS.
 * @param {string} value
 * @returns {number}
 */
function findOrCreateNumber(column, value) {
  // The column goes into the SQL, so it must be one of the literals (SQL-4).
  if (!IDENTIFIER_KINDS.some((kind) => kind.column === column)) throw new Error(`Unknown identifier kind: ${column}`);
  const others = IDENTIFIER_KINDS.filter((kind) => kind.column !== column)
    .map((kind) => `COALESCE(${kind.column}, '') = ''`)
    .join(" AND ");
  const found = db
    .prepare(`SELECT id FROM identifiers WHERE ${column} = ? AND published_draft = 1 AND ${others} ORDER BY id LIMIT 1`)
    .get(value);
  if (found) return found.id;
  return Number(db.prepare(`INSERT INTO identifiers (${column}, published_draft) VALUES (?, 1)`).run(value).lastInsertRowid);
}

/**
 * The published identifier rows of every record of one type, in one query (SQL-9).
 *
 * @param {string} link - "witness", "apologetic" or "world_event".
 * @returns {Map<number, object[]>} Rows by record id.
 */
function getPublishedByRecord(link) {
  if (!RECORD_LINKS.includes(link)) throw new Error(`Unknown record link: ${link}`);
  const columns = IDENTIFIER_KINDS.map((kind) => `i.${kind.column}`).join(", ");
  const rows = db
    .prepare(`SELECT j.${link}_id AS record_id, ${columns}, i.external_url
              FROM ${link}_identifiers j JOIN identifiers i ON i.id = j.identifier_id
              WHERE i.published_draft = 1
              ORDER BY j.citation_order, j.id`)
    .all();
  return rows.reduce((byRecord, row) => byRecord.set(row.record_id, [...(byRecord.get(row.record_id) ?? []), row]), new Map());
}

module.exports = { findOrCreateNumber, getPublishedByRecord };

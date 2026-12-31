// A number that a record shows as its own field (a DOI, an ISBN, a Pleiades
// number) but that is stored in the shared `identifiers` table, reached through
// the record's `<link>_identifiers` table. The essay, response, historiography,
// site, map label and apologetic models read and write it here, so their
// responses keep the field names the pages use.

const db = require("../../config");

// Every name that goes into SQL is one of these literals (SQL-4).
const LINKS = ["response", "context_essay", "historiography", "site", "apologetic", "map_label"];
const COLUMNS = ["doi", "isbn", "pleiades_number"];

// The columns that hold a number. A row with no other one of these belongs to
// its number alone. Must list every kind in lib/record-identifiers.js;
// tests/linked-number.test.js compares them.
const NUMBER_COLUMNS = [
  "doi", "isbn", "iaa_number", "pleiades_number", "mega_jordan_number", "eamena_number", "viaf_number",
  "chinese_historical_number", "trismegistos_number", "orcid_id", "wikidata_id",
  "trismegistos_person_number", "lgpn_id", "pir_reference",
  "edh_id", "edcs_id", "phi_number", "edr_id", "edb_number", "cil_reference", "ig_reference", "seg_reference", "ae_reference", "ldab_number", "hgv_number", "ddbdp_id", "rpc_number", "ric_reference", "diktyon_id",
];

function assertNames(link, column) {
  if (!LINKS.includes(link) || !COLUMNS.includes(column)) throw new Error(`Unknown linked number: ${link}.${column}`);
}

const onlyNumber = (column) =>
  NUMBER_COLUMNS.filter((other) => other !== column).map((other) => `COALESCE(${other}, '') = ''`).join(" AND ");

/**
 * A SELECT expression for the number of the record whose id is `owner`.
 *
 * @param {string} link
 * @param {string} column
 * @param {string} owner - The SQL name of the record's id, such as "r.id"; a literal.
 * @returns {string} "(SELECT …) AS <column>"
 */
function numberSql(link, column, owner) {
  assertNames(link, column);
  return `(SELECT i.${column} FROM ${link}_identifiers j JOIN identifiers i ON i.id = j.identifier_id
    WHERE j.${link}_id = ${owner} AND COALESCE(i.${column}, '') <> ''
    ORDER BY j.citation_order, j.id LIMIT 1) AS ${column}`;
}

/**
 * @param {string} link
 * @param {number} id
 * @param {string} column
 * @returns {string|null}
 */
function readNumber(link, id, column) {
  return db.prepare(`SELECT ${numberSql(link, column, "?")}`).pluck().get(id) ?? null;
}

/**
 * Make `value` the record's number. A link to a row that holds only the old
 * number is removed; a row with other numbers keeps its link and loses this
 * one. Call it after the record's identifier links are rewritten, which would
 * otherwise drop the link made here.
 *
 * @param {string} link
 * @param {number} id
 * @param {string} column
 * @param {string|null|undefined} value - Blank clears the number.
 * @returns {void}
 */
const saveNumber = db.transaction((link, id, column, value) => {
  assertNames(link, column);
  const next = String(value ?? "").trim() || null;
  if (next === readNumber(link, id, column)) return;
  const table = `${link}_identifiers`;
  const linked = db
    .prepare(`SELECT i.id, (${onlyNumber(column)}) AS alone FROM ${table} j JOIN identifiers i ON i.id = j.identifier_id
              WHERE j.${link}_id = ? AND COALESCE(i.${column}, '') <> ''`)
    .all(id);
  for (const row of linked) {
    if (row.alone) db.prepare(`DELETE FROM ${table} WHERE ${link}_id = ? AND identifier_id = ?`).run(id, row.id);
    else db.prepare(`UPDATE identifiers SET ${column} = NULL WHERE id = ?`).run(row.id);
  }
  if (next === null) return;
  const found = db
    .prepare(`SELECT id FROM identifiers WHERE ${column} = ? AND published_draft = 1 AND ${onlyNumber(column)} ORDER BY id LIMIT 1`)
    .pluck()
    .get(next);
  const identifierId =
    found ?? db.prepare(`INSERT INTO identifiers (${column}, published_draft) VALUES (?, 1)`).run(next).lastInsertRowid;
  // First in order, so that this number is the one numberSql() reads.
  db.prepare(`INSERT OR IGNORE INTO ${table} (${link}_id, identifier_id, citation_order) VALUES (?, ?, -1)`).run(id, identifierId);
});

module.exports = { NUMBER_COLUMNS, numberSql, readNumber, saveNumber };

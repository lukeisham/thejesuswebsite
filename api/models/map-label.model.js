// SQL for the `map_labels` table: the names the map art writes. Called by
// routes/map-labels.js. The labels are fixed by the art, so there is no create
// or delete here, and update() writes only the columns in WRITABLE_COLUMNS.

const db = require("../config");
const { pickWritable, runUpdate, cachedStatement } = require("./model-helpers");
const { numberSql, saveNumber } = require("./relations/linked-number");

// Named columns, not SELECT * (SQL-9). admin/assets/js/admin-map-labels.js and
// frontend/assets/js/map-labels.js read these names.
const COLUMNS =
  "id, popular_name, bible_name, first_century_name, modern_name, lat, lng, position_certainty, map_keys, " +
  numberSql("map_label", "pleiades_number", "map_labels.id");

// Position and maps follow the art, which only a migration may change.
const WRITABLE_COLUMNS = [
  "popular_name", "bible_name", "first_century_name", "modern_name", "pleiades_number",
];

// The set is fixed at a few hundred rows, so one read returns it all; the
// limit only bounds the response if a later migration grows it (API-8).
const LIST_SQL = `SELECT ${COLUMNS} FROM map_labels ORDER BY popular_name, id LIMIT 1000`;

/** @returns {object[]} Every label, ordered by popular name. */
function list() {
  return cachedStatement(db, LIST_SQL).all();
}

/**
 * @param {number} id
 * @returns {object|undefined}
 */
function getById(id) {
  return cachedStatement(db, `SELECT ${COLUMNS} FROM map_labels WHERE id = ?`).get(id);
}

/**
 * Change the names or the Pleiades number of one label. Other keys in `data`
 * are ignored. A name already in use throws SQLITE_CONSTRAINT_UNIQUE.
 *
 * @param {number} id
 * @param {object} data
 * @returns {object|undefined} The label, or undefined when there is none.
 */
function update(id, data) {
  if (!getById(id)) return undefined;
  const { pleiades_number: number, ...row } = pickWritable(data, WRITABLE_COLUMNS);
  // One transaction, so a refused name leaves the number as it was.
  db.transaction(() => {
    runUpdate(db, "map_labels", row, id);
    if (number !== undefined) saveNumber("map_label", id, "pleiades_number", number);
  })();
  return getById(id);
}

module.exports = { WRITABLE_COLUMNS, list, getById, update };

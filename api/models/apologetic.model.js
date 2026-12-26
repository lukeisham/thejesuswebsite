// Apologetic record data access, over models/document-record.model.js.
// routes/apologetics.js and routes/publish.js call it.

const db = require("../config");
const { createRecordModel } = require("./document-record.model");
const { numberSql, readNumber } = require("./relations/linked-number");
const { isbnKey } = require("../lib/isbn");
const { RECORD_TYPES } = require("../lib/record-types");

const { type, table, link, codePrefix } = RECORD_TYPES.find((record) => record.type === "apologetics");

// code is absent: create() sets it once. The ISBN is held in `identifiers`.
const WRITABLE_COLUMNS = [
  "slug", "title", "description", "author", "date_from", "date_to",
  "date_label", "original_language", "reference", "source_url", "image", "image_alt", "published_draft",
];

// One record to a book, whether it is typed as ISBN-10 or ISBN-13. The shared
// table may hold one ISBN many times, so no index can say this. The error takes
// the shape of a unique index failure, which routes/record-router.js and
// routes/apologetics.js report on the isbn field.
function checkOneRecordToABook(id) {
  const own = readNumber("apologetic", id, "isbn");
  if (!own) return;
  const others = db
    .prepare(`SELECT ${numberSql("apologetic", "isbn", "r.id")} FROM apologetics r WHERE r.id <> ?`)
    .pluck()
    .all(id);
  if (others.some((other) => other && isbnKey(other) === isbnKey(own))) {
    throw Object.assign(new Error("UNIQUE constraint failed: isbn_key"), { code: "SQLITE_CONSTRAINT_UNIQUE" });
  }
}

module.exports = createRecordModel({
  table,
  link,
  codeColumn: "code",
  fixedColumns: ["code"],
  writableColumns: WRITABLE_COLUMNS,
  listColumns: ["author", "isbn"],
  counterSql: "UPDATE record_counters SET last_number = last_number + 1 WHERE record_type = ? RETURNING last_number",
  counter: () => ({ key: type, prefix: codePrefix }),
  linkedNumbers: ["isbn"],
  check: checkOneRecordToABook,
});

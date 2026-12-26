// Apologetic record data access, over models/document-record.model.js.
// routes/apologetics.js and routes/publish.js call it.

const { createRecordModel } = require("./document-record.model");
const { isbnKey } = require("../lib/isbn");
const { RECORD_TYPES } = require("../lib/record-types");

const { type, table, link, codePrefix } = RECORD_TYPES.find((record) => record.type === "apologetics");

// code is absent: create() sets it once. isbn_key is filled by derive().
const WRITABLE_COLUMNS = [
  "slug", "title", "description", "author", "isbn", "isbn_key", "date_from", "date_to",
  "date_label", "original_language", "reference", "source_url", "image", "image_alt", "published_draft",
];

// A blank ISBN is stored as NULL, so records with none never collide on the
// unique index. isbn_key is never taken from the body.
function derive(row, { identifier }) {
  delete row.isbn_key;
  // The identifier field is where an admin types an ISBN. The column follows it,
  // because its unique key keeps one record to a book.
  if (identifier !== undefined) row.isbn = identifier?.kind === "isbn" ? identifier.value : null;
  if (row.isbn === undefined) return;
  row.isbn = row.isbn?.trim() || null;
  row.isbn_key = row.isbn && isbnKey(row.isbn);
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
  derive,
});

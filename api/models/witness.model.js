// Witness data access: the witness tables over models/document-record.model.js.
// routes/witnesses.js and routes/publish.js call it; publish.js needs `update`
// to accept published_draft, or publishing has no effect.

const { createRecordModel } = require("./document-record.model");
const { summaries } = require("./witness-text.model");

// witness_type and witness_code are absent: create() sets them once.
const WRITABLE_COLUMNS = [
  "slug", "title", "description", "author", "date_from", "date_to", "date_label",
  "original_language", "reference", "source_url", "original_url", "original_holder", "original_kind",
  "image", "image_alt", "published_draft",
];

// The prefix of each type's code. The types are the CHECK in database/schema.sql,
// and admin/assets/js/admin-record-form.js offers the same two.
const CODE_PREFIXES = { internal: "IW", external: "EW" };

// The CHECK in database/schema.sql; admin-record-kinds.js offers the same two.
const ORIGINAL_KINDS = ["earliest-copy", "original"];

const records = createRecordModel({
  table: "witnesses",
  link: "witness",
  codeColumn: "witness_code",
  fixedColumns: ["witness_type", "witness_code"],
  writableColumns: WRITABLE_COLUMNS,
  listColumns: ["author"],
  counterSql: "UPDATE witness_counters SET last_number = last_number + 1 WHERE witness_type = ? RETURNING last_number",
  counter: ({ witness_type: type }) => ({ key: type, prefix: CODE_PREFIXES[type] }),
});

// The record page draws its text buttons from `texts`, without loading a body.
function getBySlug(slug) {
  const record = records.getBySlug(slug);
  return record && { ...record, texts: summaries(record.id) };
}

module.exports = { CODE_PREFIXES, ORIGINAL_KINDS, ...records, getBySlug };

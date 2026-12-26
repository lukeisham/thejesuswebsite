// Witness data access: the witness tables over models/document-record.model.js.
// routes/witnesses.js and routes/publish.js call it; publish.js needs `update`
// to accept published_draft, or publishing has no effect.

const { createRecordModel } = require("./document-record.model");

// witness_type and witness_code are absent: create() sets them once.
const WRITABLE_COLUMNS = [
  "slug", "title", "description", "author", "date_from", "date_to", "date_label",
  "original_language", "reference", "source_url", "image", "image_alt", "published_draft",
];

// The prefix of each type's code. The types are the CHECK in database/schema.sql,
// and admin/assets/js/admin-record-form.js offers the same two.
const CODE_PREFIXES = { internal: "IW", external: "EW" };

module.exports = {
  CODE_PREFIXES,
  ...createRecordModel({
    table: "witnesses",
    link: "witness",
    codeColumn: "witness_code",
    fixedColumns: ["witness_type", "witness_code"],
    writableColumns: WRITABLE_COLUMNS,
    listColumns: ["author"],
    counterSql: "UPDATE witness_counters SET last_number = last_number + 1 WHERE witness_type = ? RETURNING last_number",
    counter: ({ witness_type: type }) => ({ key: type, prefix: CODE_PREFIXES[type] }),
  }),
};

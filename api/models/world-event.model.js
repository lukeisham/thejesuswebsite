// World event data access, over models/document-record.model.js.
// routes/world-events.js and routes/publish.js call it.

const { createRecordModel } = require("./document-record.model");
const { RECORD_TYPES } = require("../lib/record-types");

const { type, table, link, codePrefix } = RECORD_TYPES.find((record) => record.type === "world-events");

// code is absent: create() sets it once.
const WRITABLE_COLUMNS = [
  "slug", "title", "description", "location", "date_from", "date_to", "date_label",
  "reference", "source_url", "image", "image_alt", "published_draft",
  "map_lat", "map_lng", "map_radius_km", "encyclopedia_url", "category",
];

module.exports = createRecordModel({
  table,
  link,
  codeColumn: "code",
  fixedColumns: ["code"],
  writableColumns: WRITABLE_COLUMNS,
  listColumns: ["location"],
  counterSql: "UPDATE record_counters SET last_number = last_number + 1 WHERE record_type = ? RETURNING last_number",
  counter: () => ({ key: type, prefix: codePrefix }),
});

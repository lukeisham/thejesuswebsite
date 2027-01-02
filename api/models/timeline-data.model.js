// Timeline-data access over models/document-record.model.js: a document,
// artefact or witness that bears on the dating of Jesus. routes/timeline-data.js
// and routes/publish.js call it; publish.js needs `update` to accept
// published_draft, or publishing has no effect.

const db = require("../config");
const { createRecordModel } = require("./document-record.model");
const witnessModel = require("./witness.model");

// The columns a witness also has, which promotion copies.
const WITNESS_COLUMNS = [
  "slug", "title", "description", "author", "date_from", "date_to", "date_label",
  "original_language", "reference", "source_url", "original_url", "original_holder", "original_kind",
];

// td_code is absent: create() sets it once. witness_id is absent: only
// promote() sets it. weight stays at its default, so nothing writes it.
const WRITABLE_COLUMNS = [...WITNESS_COLUMNS, "year_from", "year_to", "fact_key", "note", "published_draft"];

const records = createRecordModel({
  table: "timeline_data",
  link: "timeline_data",
  codeColumn: "td_code",
  fixedColumns: ["td_code"],
  writableColumns: WRITABLE_COLUMNS,
  readColumns: ["witness_id", "weight"],
  listColumns: ["author", "year_from", "year_to"],
  // admin/assets/js/admin-record-form.js offers these as the existing facts.
  adminListColumns: ["fact_key"],
  hasPicture: false,
  counterSql: "UPDATE timeline_data_counters SET last_number = last_number + 1 WHERE record_type = ? RETURNING last_number",
  counter: () => ({ key: "timeline-data", prefix: "TD" }),
});

/**
 * Save a validated batch: a change with an `id` edits that record, and one
 * without makes a draft. All save, or none.
 *
 * @param {Array<object>} changes
 * @param {{dryRun?: boolean}} [options] - A dry run returns the records as they
 *   would be and keeps nothing, not even a TD number.
 * @returns {{records: object[], created: number[]}}
 */
function saveBatch(changes, { dryRun = false } = {}) {
  const rollback = new Error("preview");
  const saved = { records: [], created: [] };
  const run = db.transaction(() => {
    for (const [index, { id, ...body }] of changes.entries()) {
      try {
        const record = id === undefined
          ? records.create({ ...body, published_draft: 0 })
          : records.update(id, body);
        saved.records.push(record);
        if (id === undefined) saved.created.push(record.id);
      } catch (error) {
        error.changeIndex = index;
        throw error;
      }
    }
    if (dryRun) throw rollback;
  });
  try {
    run();
  } catch (error) {
    if (error !== rollback) throw error;
  }
  return saved;
}

/**
 * Make a draft witness from a record. The record keeps its TD number and stores
 * the witness id. The picture is added on the witness, which holds it.
 *
 * @param {number} id
 * @param {"internal"|"external"} witnessType
 * @returns {{witness: object}|{promoted: true}|undefined} `promoted` when it
 *   already has a witness, and undefined for an unknown id.
 */
const promote = db.transaction((id, witnessType) => {
  const record = records.getAdminById(id);
  if (!record) return undefined;
  if (record.witness_id !== null) return { promoted: true };
  const copy = Object.fromEntries(WITNESS_COLUMNS.map((column) => [column, record[column]]));
  const witness = witnessModel.create({
    ...copy,
    witness_type: witnessType,
    published_draft: 0,
    mla_source_ids: record.mla_sources.map((source) => source.id),
    identifier_ids: record.identifiers.map((identifier) => identifier.id),
  });
  db.prepare("UPDATE timeline_data SET witness_id = ? WHERE id = ?").run(witness.id, id);
  return { witness };
});

module.exports = { ...records, saveBatch, promote };

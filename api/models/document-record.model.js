// The data access shared by witnesses, apologetics, world events and timeline
// data: every write to a record, its code counter and its source and identifier
// links. witness.model.js, apologetic.model.js, world-event.model.js and
// timeline-data.model.js each call createRecordModel with their own tables. The public reads must keep their
// published_draft filters (API-5). The derived lists are read by
// models/resource.model.js.

const db = require("../config");
const { applyRichTextFields } = require("../lib/rich-text-document");
const { findOrCreateNumber } = require("./record-number.model");
const { firstIdentifier, identifierNumbers } = require("../lib/record-identifiers");
const { getLinkedMlaSources, getLinkedIdentifiers, replaceLinks } = require("./relations/junctions");
const { numberSql, readNumber, saveNumber } = require("./relations/linked-number");
const {
  pickWritable,
  generateUniqueSlug,
  runUpdate,
  pagedOrBoundedList,
  cachedStatement,
} = require("./model-helpers");

/**
 * @typedef {Object} RecordModelConfig
 * @property {string} table - Record table; a literal, as every name here is (SQL-4).
 * @property {string} link - Junction prefix: <link>_mla_sources, <link>_identifiers, <link>_id.
 * @property {string} codeColumn
 * @property {string[]} fixedColumns - Set by create() only; the route refuses them on update.
 * @property {string[]} writableColumns
 * @property {string[]} listColumns - Extra columns of the public list.
 * @property {string} counterSql - Raises the counter of one key and returns last_number.
 * @property {(data: object) => {key: string, prefix: string}} counter
 * @property {string[]} [linkedNumbers] - Fields held in `identifiers` (relations/linked-number.js).
 * @property {(id: number) => void} [check] - Throws to undo a save.
 * @property {boolean} [hasPicture] - False when the table has no image columns.
 * @property {string[]} [readColumns] - Read, but set only by the type's own model.
 * @property {string[]} [adminListColumns] - Extra columns of getAllAdmin.
 */

/**
 * @param {RecordModelConfig} config
 * @returns {object} getAllPublished, getAllAdmin, getById, getAdminById, getBySlug, create, update, remove.
 */
function createRecordModel(config) {
  const { table, link, codeColumn, fixedColumns, writableColumns, listColumns, counterSql, counter, linkedNumbers = [], check, hasPicture = true, readColumns = [], adminListColumns = [] } = config;

  // Named columns, not SELECT * (SQL-9). A new column in database/schema.sql
  // reaches a response only after a model names it.
  const allColumns =
    ["id", ...fixedColumns, ...writableColumns, ...readColumns, "description_plain", "created_at", "updated_at"]
      .map((column) => `r.${column}`)
      .join(", ") +
    (hasPicture ? ", p.thumb_path AS image_thumb_path, COALESCE(r.image_alt, p.alt) AS image_effective_alt, p.credit AS image_credit" : "") +
    linkedNumbers.map((column) => `, ${numberSql(link, column, "r.id")}`).join("");
  const from = hasPicture ? `FROM ${table} r LEFT JOIN pictures p ON p.image_path = r.image` : `FROM ${table} r`;
  const adminColumns = ["id", ...fixedColumns, "slug", "title", "published_draft", ...adminListColumns].join(", ");

  /**
   * Published records, oldest first, undated last. Flat and capped with no page
   * or limit, else paged (API-8).
   */
  function getAllPublished(filters = {}) {
    const { page, limit } = filters;
    // The code is a hidden number: only the signed-in reads return it.
    const publicColumns = fixedColumns.filter((column) => column !== codeColumn);
    const columns = ["id", ...publicColumns, "slug", "title", ...listColumns, "date_from", "date_to", "date_label", ...(hasPicture ? ["image"] : [])]
      .map((column) => (linkedNumbers.includes(column) ? numberSql(link, column, "r.id") : `r.${column}`))
      .join(", ");
    return pagedOrBoundedList(
      db,
      `SELECT ${columns}${hasPicture ? ", p.thumb_path AS image_thumb_path" : ""} ${from}
       WHERE r.published_draft = 1
       ORDER BY r.date_from IS NULL, r.date_from, r.title COLLATE NOCASE, r.id`,
      `SELECT COUNT(*) AS total FROM ${table} WHERE published_draft = 1`,
      [],
      { page, limit },
    );
  }

  // Every record, drafts included, so signed-in routes only.
  function getAllAdmin() {
    return cachedStatement(db, `SELECT ${adminColumns} FROM ${table} ORDER BY ${codeColumn}`).all();
  }

  function getById(id) {
    return cachedStatement(db, `SELECT ${allColumns} ${from} WHERE r.id = ?`).get(id);
  }

  function withLinks(record) {
    return {
      ...record,
      mla_sources: getLinkedMlaSources(`${link}_mla_sources`, `${link}_id`, "citation_order", record.id),
      identifiers: getLinkedIdentifiers(`${link}_identifiers`, `${link}_id`, "citation_order", record.id),
    };
  }

  // `identifier` is what the admin form's kind list and box show.
  function getAdminById(id) {
    const record = getById(id);
    if (!record) return record;
    const linked = withLinks(record);
    return { ...linked, identifier: firstIdentifier(linked.identifiers, linked.isbn) };
  }

  // A published record with its sources and its published identifiers only.
  function getBySlug(slug) {
    const record = cachedStatement(db, `SELECT ${allColumns} ${from} WHERE r.slug = ? AND r.published_draft = 1`).get(slug);
    if (!record) return undefined;
    const { [codeColumn]: _hidden, ...linked } = withLinks(record);
    const identifiers = linked.identifiers.filter((identifier) => identifier.published_draft === 1);
    return { ...linked, identifiers, numbers: identifierNumbers(identifiers, linked.isbn) };
  }

  // Each link set is rewritten only when its key is sent: omitted keeps it, [] or
  // null clears it.
  function saveLinks(id, sent) {
    let data = sent;
    const stored = linkedNumbers.map((column) => [column, readNumber(link, id, column)]);
    // The admin's one field replaces every identifier link of the record.
    if (data.identifier !== undefined) {
      const value = data.identifier?.value.trim();
      data = { ...data, identifier_ids: value ? [findOrCreateNumber(data.identifier.kind, value)] : [] };
    }
    const sets = [
      ["mla_source_ids", `${link}_mla_sources`, "mla_source_id"],
      ["identifier_ids", `${link}_identifiers`, "identifier_id"],
    ];
    for (const [key, junction, target] of sets) {
      if (data[key] === undefined) continue;
      replaceLinks(junction, `${link}_id`, target, "citation_order", id, [...new Set(data[key] ?? [])]);
    }
    // After the links: rewriting them drops the row that holds a number.
    for (const [column, before] of stored) {
      // The one identifier field, when sent, is the whole of what the admin typed.
      const typed = sent.identifier === undefined ? before : sent.identifier?.kind === column ? sent.identifier.value : null;
      saveNumber(link, id, column, sent[column] !== undefined ? sent[column] : typed);
    }
    check?.(id);
  }

  function writableRow(data) {
    const row = pickWritable(data, writableColumns);
    applyRichTextFields(row, data, ["description"]);
    return row;
  }

  // Counter and insert share create()'s transaction, so a failed save uses no code.
  function nextCode(data) {
    const { key, prefix } = counter(data);
    const { last_number: number } = db.prepare(counterSql).get(key);
    return `${prefix}-${String(number).padStart(3, "0")}`;
  }

  // Takes a validated body; a taken slug gets a number suffix.
  const create = db.transaction((data) => {
    const row = writableRow(data);
    row.slug = generateUniqueSlug(db, table, row.slug);
    for (const column of fixedColumns) if (column !== codeColumn) row[column] = data[column];
    row[codeColumn] = nextCode(data);
    const columns = Object.keys(row);
    const { lastInsertRowid } = db
      .prepare(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map((c) => `@${c}`).join(", ")})`)
      .run(row);
    const id = Number(lastInsertRowid);
    saveLinks(id, data);
    return getAdminById(id);
  });

  // Changes only the writable fields present in `data`; undefined for an unknown id.
  const update = db.transaction((id, data) => {
    if (!getById(id)) return undefined;
    const row = writableRow(data);
    if (row.slug !== undefined) row.slug = generateUniqueSlug(db, table, row.slug, id);
    runUpdate(db, table, row, id);
    saveLinks(id, data);
    return getAdminById(id);
  });

  function remove(id) {
    return db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id).changes > 0;
  }

  return { getAllPublished, getAllAdmin, getById, getAdminById, getBySlug, create, update, remove };
}

module.exports = { createRecordModel };

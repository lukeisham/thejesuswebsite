// Witness data access — every write to `witnesses`, its code counter and its
// source and identifier links. routes/witnesses.js and routes/publish.js call
// it; publish.js needs `update` to accept published_draft, or publishing has no
// effect. The public reads must keep their published_draft filters (API-5).
// The derived witness lists are read by models/resource.model.js.

const db = require("../config");
const { applyRichTextFields } = require("../lib/rich-text-document");
const { getLinkedMlaSources, getLinkedIdentifiers, replaceLinks } = require("./relations/junctions");
const {
  pickWritable,
  generateUniqueSlug,
  runUpdate,
  pagedOrBoundedList,
  cachedStatement,
} = require("./model-helpers");

// witness_type and witness_code are absent: create() sets them once.
const WRITABLE_COLUMNS = [
  "slug", "title", "description", "author", "date_from", "date_to", "date_label",
  "original_language", "reference", "source_url", "image", "image_alt", "published_draft",
];

// The prefix of each type's code. The types are the CHECK in database/schema.sql,
// and admin/assets/js/admin-witness-form.js offers the same two.
const CODE_PREFIXES = { internal: "IW", external: "EW" };

// Named columns, not SELECT * (SQL-9). A new column in database/schema.sql
// reaches a response only after it is added here.
const ALL_COLUMNS =
  ["id", "witness_type", "witness_code", ...WRITABLE_COLUMNS, "description_plain", "created_at", "updated_at"]
    .map((column) => `w.${column}`)
    .join(", ") +
  ", p.thumb_path AS image_thumb_path, COALESCE(w.image_alt, p.alt) AS image_effective_alt, p.credit AS image_credit";
const FROM = "FROM witnesses w LEFT JOIN pictures p ON p.image_path = w.image";

/**
 * Published witnesses, oldest first, undated last. Flat and capped with no page
 * or limit, else paged (API-8).
 *
 * @param {{page?: number|string, limit?: number|string}} [filters]
 * @returns {object[]|{items: object[], total: number, page: number, limit: number, totalPages: number}}
 */
function getAllPublished(filters = {}) {
  const { page, limit } = filters;
  return pagedOrBoundedList(
    db,
    `SELECT w.id, w.witness_type, w.witness_code, w.slug, w.title, w.author, w.date_from, w.date_to,
       w.date_label, w.image, p.thumb_path AS image_thumb_path ${FROM}
     WHERE w.published_draft = 1
     ORDER BY w.date_from IS NULL, w.date_from, w.title COLLATE NOCASE, w.id`,
    "SELECT COUNT(*) AS total FROM witnesses WHERE published_draft = 1",
    [],
    { page, limit },
  );
}

/** @returns {object[]} Every witness, drafts included, for signed-in routes only. */
function getAllAdmin() {
  return cachedStatement(
    db,
    `SELECT id, witness_type, witness_code, slug, title, published_draft
     FROM witnesses ORDER BY witness_type, witness_code`,
  ).all();
}

/**
 * @param {number} id
 * @returns {object|undefined} The stored row, without its links.
 */
function getById(id) {
  return cachedStatement(db, `SELECT ${ALL_COLUMNS} ${FROM} WHERE w.id = ?`).get(id);
}

function withLinks(witness) {
  return {
    ...witness,
    mla_sources: getLinkedMlaSources("witness_mla_sources", "witness_id", "citation_order", witness.id),
    identifiers: getLinkedIdentifiers("witness_identifiers", "witness_id", "citation_order", witness.id),
  };
}

/**
 * @param {number} id
 * @returns {object|undefined} A witness in any state with all its links.
 */
function getAdminById(id) {
  const witness = getById(id);
  return witness && withLinks(witness);
}

/**
 * A published witness with its sources and its published identifiers only.
 *
 * @param {string} slug
 * @returns {object|undefined}
 */
function getBySlug(slug) {
  const witness = cachedStatement(db, `SELECT ${ALL_COLUMNS} ${FROM} WHERE w.slug = ? AND w.published_draft = 1`).get(slug);
  if (!witness) return undefined;
  const linked = withLinks(witness);
  return { ...linked, identifiers: linked.identifiers.filter((identifier) => identifier.published_draft === 1) };
}

// Each link set is rewritten only when its key is sent: omitted keeps it, [] or
// null clears it.
function saveLinks(id, data) {
  const sets = [
    ["mla_source_ids", "witness_mla_sources", "mla_source_id"],
    ["identifier_ids", "witness_identifiers", "identifier_id"],
  ];
  for (const [key, table, target] of sets) {
    if (data[key] === undefined) continue;
    replaceLinks(table, "witness_id", target, "citation_order", id, [...new Set(data[key] ?? [])]);
  }
}

// Counter and insert share create()'s transaction, so a failed save uses no code.
function nextCode(type) {
  const { last_number: number } = db
    .prepare("UPDATE witness_counters SET last_number = last_number + 1 WHERE witness_type = ? RETURNING last_number")
    .get(type);
  return `${CODE_PREFIXES[type]}-${String(number).padStart(3, "0")}`;
}

/**
 * @param {object} data - Validated body with witness_type; a taken slug gets a number suffix.
 * @returns {object} The stored witness with its links.
 */
const create = db.transaction((data) => {
  const row = pickWritable(data, WRITABLE_COLUMNS);
  applyRichTextFields(row, data, ["description"]);
  row.slug = generateUniqueSlug(db, "witnesses", row.slug);
  row.witness_type = data.witness_type;
  row.witness_code = nextCode(data.witness_type);
  const columns = Object.keys(row);
  const { lastInsertRowid } = db
    .prepare(`INSERT INTO witnesses (${columns.join(", ")}) VALUES (${columns.map((c) => `@${c}`).join(", ")})`)
    .run(row);
  const id = Number(lastInsertRowid);
  saveLinks(id, data);
  return getAdminById(id);
});

/**
 * Change only the writable fields present in `data`.
 *
 * @param {number} id
 * @param {object} data
 * @returns {object|undefined} Undefined when no row has that id.
 */
const update = db.transaction((id, data) => {
  if (!getById(id)) return undefined;
  const row = pickWritable(data, WRITABLE_COLUMNS);
  applyRichTextFields(row, data, ["description"]);
  if (row.slug !== undefined) row.slug = generateUniqueSlug(db, "witnesses", row.slug, id);
  runUpdate(db, "witnesses", row, id);
  saveLinks(id, data);
  return getAdminById(id);
});

/**
 * @param {number} id
 * @returns {boolean} True when a row was removed.
 */
function remove(id) {
  return db.prepare("DELETE FROM witnesses WHERE id = ?").run(id).changes > 0;
}

module.exports = {
  CODE_PREFIXES,
  getAllPublished, getAllAdmin, getById, getAdminById, getBySlug,
  create, update, remove,
};

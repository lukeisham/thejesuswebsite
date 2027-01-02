// Data access for manuscripts, which are `identifiers` rows carrying a
// common or technical name. Called by api/routes/manuscripts.js; the
// identifiers route and the manuscript scripts reuse the normalisation and
// the body/junction lists below so every caller counts the same way.

const db = require("../config");
const { registerFuzzyMatch } = require("../lib/fuzzy");
const { paginate } = require("./model-helpers");
const ERRORS = require("../lib/error-codes");

// The one definition of a manuscript. Every query below uses it, so the
// public list, the admin list and the audit can never disagree.
const MANUSCRIPT_PREDICATE =
  "(manuscript_number IS NOT NULL OR manuscript_title IS NOT NULL)";

// The body columns that can cite an identifier as [id:N], each with the
// junction table that links that content type to its identifiers. Table and
// column names are constants here, never caller input (SQL-4).
const BODY_SOURCES = [
  { table: "evidence", column: "description", junction: "evidence_identifiers", sourceColumn: "evidence_id" },
  { table: "context_essays", column: "essay_content", junction: "context_essay_identifiers", sourceColumn: "context_essay_id" },
  { table: "blog_posts", column: "blog_content", junction: "blog_post_identifiers", sourceColumn: "blog_post_id" },
  { table: "historiography", column: "essay_content", junction: "historiography_identifiers", sourceColumn: "historiography_id" },
  { table: "challenges", column: "challenge_body", junction: "challenge_identifiers", sourceColumn: "challenge_id" },
  { table: "responses", column: "response_content", junction: "response_identifiers", sourceColumn: "response_id" },
  { table: "witnesses", column: "description", junction: "witness_identifiers", sourceColumn: "witness_id" },
  { table: "apologetics", column: "description", junction: "apologetic_identifiers", sourceColumn: "apologetic_id" },
  { table: "world_events", column: "description", junction: "world_event_identifiers", sourceColumn: "world_event_id" },
  { table: "timeline_data", column: "description", junction: "timeline_data_identifiers", sourceColumn: "timeline_data_id" },
];

const JUNCTION_TABLES = BODY_SOURCES.map((source) => source.junction);

// Body columns that share the junction of a BODY_SOURCES entry. Kept apart from
// it: listing a junction twice would inflate LINKED_COUNT and
// PUBLISHED_CITATION_COUNT.
const SHARED_JUNCTION_SOURCES = [
  { table: "challenges", column: "challenge_summary", junction: "challenge_identifiers", sourceColumn: "challenge_id" },
];

// Citations of identifiers.id across every body column that can hold one, in
// both forms a body holds: an identifier node in the rich-text document (the
// shape in api/lib/rich-text-document.js) and an [id:N] text token. Each
// occurrence counts, which a junction row cannot: Never mentioned means never
// cited, not unlinked. api/scripts/check-manuscripts.js counts with this same
// SQL. json_valid() keeps one body that is not a document from failing the query.
const MENTION_COUNT = `(${[...BODY_SOURCES, ...SHARED_JUNCTION_SOURCES].map(({ table, column }) => {
  const token = "'[id:' || identifiers.id || ']'";
  return `(SELECT COALESCE(SUM((LENGTH(${column}) - LENGTH(REPLACE(${column}, ${token}, ''))) / LENGTH(${token})), 0) FROM ${table} WHERE ${column} IS NOT NULL)
    + (SELECT COUNT(*) FROM ${table} t, json_tree(CASE WHEN json_valid(t.${column}) THEN t.${column} ELSE '{}' END) node
      WHERE instr(t.${column}, '"identifierId"') > 0
        AND node.key = 'identifierId' AND node.atom = identifiers.id)`;
}).join(" + ")})`;

const LINKED_COUNT = `(${JUNCTION_TABLES.map(
  (table) => `(SELECT COUNT(*) FROM ${table} WHERE identifier_id = identifiers.id)`,
).join(" + ")})`;

// Named columns, not SELECT * (SQL-9), aliased to the public field names.
const PUBLIC_COLUMNS = `id, manuscript_title AS common_name,
  manuscript_number AS technical_name,
  manuscript_date_display AS date_display,
  manuscript_date_start_year AS date_start_year,
  manuscript_date_end_year AS date_end_year,
  manuscript_location AS location,
  manuscript_description AS description,
  manuscript_type AS type,
  manuscript_csntm_id AS csntm_id,
  manuscript_dss_id AS dss_id,
  manuscript_ga_number AS ga_number`;

const ADMIN_COLUMNS = `${PUBLIC_COLUMNS}, published_draft,
  ${LINKED_COUNT} AS linked_count, ${MENTION_COUNT} AS mention_count`;

// Undated last, then earliest year, latest year, common-or-technical name,
// id. The partial index in database/schema.sql carries the date part; the
// name tie-break is a small-table sort.
const CHRONOLOGICAL_ORDER = `ORDER BY (manuscript_date_start_year IS NULL) ASC,
  manuscript_date_start_year ASC, manuscript_date_end_year ASC,
  COALESCE(manuscript_title, manuscript_number) ASC, id ASC`;

// A name counts only where no letter or digit touches either end, the rule
// linkManuscriptNames in frontend/assets/js/utils/rich-text.js links by, so
// "4Q11" is not found in "4Q110".
const namePatterns = new Map();
function namePattern(name) {
  if (!namePatterns.has(name)) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    namePatterns.set(name, new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u"));
  }
  return namePatterns.get(name);
}

db.function("names_manuscript", { deterministic: true }, (body, common, technical) =>
  [common, technical].some((name) => name?.trim() && namePattern(name.trim()).test(body ?? "")) ? 1 : 0,
);

// The public "times cited" figure: published records that attach the
// manuscript or name it in their text, each counted once. Attachment reads the
// junctions, not MENTION_COUNT: a citation can be saved with no junction row
// (api/lib/rich-text-document.js does not refuse it), so a citation alone does
// not attach a record. instr() spares the regular expression on bodies without the name.
const PUBLISHED_CITATION_COUNT = `(${BODY_SOURCES.map(
  ({ table, column, junction, sourceColumn }) =>
    `(SELECT COUNT(*) FROM ${table} t WHERE t.published_draft = 1 AND (
      EXISTS (SELECT 1 FROM ${junction} j
        WHERE j.${sourceColumn} = t.id AND j.identifier_id = identifiers.id)
      OR ((instr(t.${column}_plain, trim(identifiers.manuscript_title)) > 0
          OR instr(t.${column}_plain, trim(identifiers.manuscript_number)) > 0)
        AND names_manuscript(t.${column}_plain, identifiers.manuscript_title, identifiers.manuscript_number))))`,
).join(" + ")})`;

const ADMIN_FILTERS = {
  all: "1 = 1",
  published: "published_draft = 1",
  draft: "published_draft = 0",
  "missing-date": "manuscript_date_start_year IS NULL",
  "missing-location": "(manuscript_location IS NULL OR trim(manuscript_location) = '')",
  // A library ID or GA number renders as a webpage link on the public page
  // (LIBRARY_LINKS in frontend/assets/js/manuscripts.js), so it counts.
  "no-webpage": `manuscript_csntm_id IS NULL AND manuscript_dss_id IS NULL
    AND manuscript_ga_number IS NULL
    AND NOT EXISTS (SELECT 1 FROM identifier_links WHERE identifier_id = identifiers.id)`,
  "never-mentioned": `${MENTION_COUNT} = 0`,
};

const DEFAULT_LIMIT = 30;

// The CHECK on identifiers.manuscript_type in database/schema.sql holds the
// same values; the route refuses any other before it reaches the database.
const MANUSCRIPT_TYPES = ["codex", "dead-sea-scroll", "papyrus", "commentary", "scroll"];

/**
 * The duplicate-check key for a technical name: trimmed, inner whitespace
 * collapsed, case-folded, Greek final sigma folded to sigma. Null when the
 * name is absent or blank, so a common-name-only manuscript has no key.
 *
 * @param {*} value
 * @returns {string|null}
 */
function normalizeTechnicalName(value) {
  if (typeof value !== "string") return null;
  const folded = value
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/ς/g, "σ");
  return folded === "" ? null : folded;
}

/** True when an identifiers row is a manuscript by the shared predicate. */
function isManuscript(row) {
  return Boolean(row) && (row.manuscript_number != null || row.manuscript_title != null);
}

function codedError(errorDef, extra = {}) {
  const err = new Error(errorDef.message);
  err.code = errorDef.code;
  Object.assign(err, extra);
  return err;
}

// Attach each item's ordered webpage links. One query for the whole page:
// the page is bounded (API-8), so the placeholder list is bounded too.
function attachLinks(items) {
  if (items.length === 0) return items;
  const placeholders = items.map(() => "?").join(", ");
  const links = db
    .prepare(
      `SELECT identifier_id, label, url FROM identifier_links
       WHERE identifier_id IN (${placeholders})
       ORDER BY identifier_id, sort_order, id`,
    )
    .all(...items.map((item) => item.id));
  const byId = new Map(items.map((item) => [item.id, []]));
  for (const link of links) {
    byId.get(link.identifier_id).push({ label: link.label, url: link.url });
  }
  for (const item of items) item.links = byId.get(item.id);
  return items;
}

function pagedManuscripts(columns, where, params, { page, limit }) {
  const result = paginate(
    db,
    `SELECT ${columns} FROM identifiers WHERE ${where} ${CHRONOLOGICAL_ORDER}`,
    `SELECT COUNT(*) AS total FROM identifiers WHERE ${where}`,
    params,
    { page: page ?? 1, limit: limit ?? DEFAULT_LIMIT },
  );
  attachLinks(result.items);
  return result;
}

function escapeLike(text) {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Published manuscripts only, oldest first, each with its ordered links.
 * Always the paginated envelope, so a bare call is bounded too (API-8).
 * The filters come validated from routes/manuscripts.js. A date filter keeps
 * each manuscript whose date range overlaps the years, so it drops undated ones.
 */
function getPublishedManuscripts({ page, limit, type, fromYear, toYear, location, minCitations } = {}) {
  const conditions = ["published_draft = 1", MANUSCRIPT_PREDICATE];
  const params = [];
  const add = (condition, value) => {
    if (value === undefined) return;
    conditions.push(condition);
    params.push(value);
  };
  add("manuscript_type = ?", type);
  add("COALESCE(manuscript_date_end_year, manuscript_date_start_year) >= ?", fromYear);
  add("manuscript_date_start_year <= ?", toYear);
  add("manuscript_location LIKE ? ESCAPE '\\'", location && `%${escapeLike(location)}%`);
  add(`${PUBLISHED_CITATION_COUNT} >= ?`, minCitations);
  return pagedManuscripts(PUBLIC_COLUMNS, conditions.join(" AND "), params, { page, limit });
}

/**
 * Every manuscript for the admin, drafts included, chronological like the
 * public list, with mention and linked counts. `filter` is one of
 * ADMIN_FILTERS; `search` matches name, GA number, location or description, and with
 * `mode` "fuzzy" also forgives typos.
 */
function getAdminManuscripts({ page, limit, filter = "all", search, mode } = {}) {
  const conditions = [MANUSCRIPT_PREDICATE, ADMIN_FILTERS[filter] ?? ADMIN_FILTERS.all];
  const params = [];
  if (typeof search === "string" && search.trim() !== "" && mode === "fuzzy") {
    registerFuzzyMatch(db);
    conditions.push(
      `fuzzy_match(concat_ws(' ', manuscript_title, manuscript_number,
        manuscript_location, manuscript_description, manuscript_ga_number), ?) = 1`,
    );
    params.push(search);
  } else if (typeof search === "string" && search.trim() !== "") {
    const pattern = `%${escapeLike(search.trim())}%`;
    conditions.push(
      `(manuscript_title LIKE ? ESCAPE '\\' OR manuscript_number LIKE ? ESCAPE '\\'
        OR manuscript_location LIKE ? ESCAPE '\\' OR manuscript_description LIKE ? ESCAPE '\\'
        OR manuscript_ga_number LIKE ? ESCAPE '\\')`,
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }
  return pagedManuscripts(ADMIN_COLUMNS, conditions.join(" AND "), params, { page, limit });
}

/** One manuscript in admin shape, or undefined when the id is not one. */
function getManuscriptById(id) {
  const row = db
    .prepare(`SELECT ${ADMIN_COLUMNS} FROM identifiers WHERE id = ? AND ${MANUSCRIPT_PREDICATE}`)
    .get(id);
  if (!row) return undefined;
  attachLinks([row]);
  return row;
}

/** Mention and linked counts for one identifier, manuscript or not. */
function getCounts(id) {
  return db
    .prepare(
      `SELECT ${MENTION_COUNT} AS mention_count, ${LINKED_COUNT} AS linked_count
       FROM identifiers WHERE id = ?`,
    )
    .get(id);
}

/**
 * The manuscript already carrying this technical name, if any. Compares
 * normalised names in code, not only the stored key, so a row with no
 * stored key still counts; the unique index is the backstop.
 */
function findDuplicateTechnicalName(technicalName, excludeId = null) {
  const key = normalizeTechnicalName(technicalName);
  if (key === null) return undefined;
  const rows = db
    .prepare(
      `SELECT id, manuscript_number FROM identifiers
       WHERE manuscript_number IS NOT NULL AND id IS NOT ?`,
    )
    .all(excludeId);
  return rows.find((row) => normalizeTechnicalName(row.manuscript_number) === key);
}

function manuscriptRow(data) {
  return {
    manuscript_title: data.common_name ?? null,
    manuscript_number: data.technical_name ?? null,
    manuscript_location: data.location ?? null,
    manuscript_date_display: data.date_display ?? null,
    manuscript_date_start_year: data.date_start_year ?? null,
    manuscript_date_end_year: data.date_end_year ?? null,
    manuscript_description: data.description ?? null,
    manuscript_type: data.type ?? null,
    manuscript_csntm_id: data.csntm_id ?? null,
    manuscript_dss_id: data.dss_id ?? null,
    manuscript_ga_number: data.ga_number ?? null,
    manuscript_number_key: normalizeTechnicalName(data.technical_name),
  };
}

// Replace the whole ordered link set. The caller owns the transaction, so
// a failed save leaves the old links in place and sort_order contiguous.
function replaceLinks(identifierId, links) {
  db.prepare("DELETE FROM identifier_links WHERE identifier_id = ?").run(identifierId);
  const insert = db.prepare(
    "INSERT INTO identifier_links (identifier_id, label, url, sort_order) VALUES (?, ?, ?, ?)",
  );
  links.forEach((link, index) => insert.run(identifierId, link.label, link.url, index));
}

function refuseDuplicate(data, excludeId) {
  const taken =
    data.ga_number &&
    db.prepare("SELECT 1 FROM identifiers WHERE manuscript_ga_number = ? AND id IS NOT ?").get(data.ga_number, excludeId);
  if (taken) throw codedError(ERRORS.DUPLICATE_GA_NUMBER, { field: "ga_number" });
  if (findDuplicateTechnicalName(data.technical_name, excludeId)) {
    throw codedError(ERRORS.DUPLICATE_MANUSCRIPT, { field: "technical_name" });
  }
}

/**
 * Create a manuscript as a draft, with its links, in one transaction.
 * Publish state changes only through the publish route.
 */
function createManuscript(data) {
  refuseDuplicate(data, null);
  const row = manuscriptRow(data);
  const columns = Object.keys(row);
  const id = db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO identifiers (${columns.join(", ")}, published_draft)
         VALUES (${columns.map((column) => `@${column}`).join(", ")}, 0)`,
      )
      .run(row);
    replaceLinks(result.lastInsertRowid, data.links ?? []);
    return result.lastInsertRowid;
  })();
  return getManuscriptById(id);
}

/**
 * Replace a manuscript's fields and links in one transaction. Returns
 * undefined when the id is not a manuscript, so an update can never turn
 * another identifier into one.
 */
function updateManuscript(id, data) {
  if (!getManuscriptById(id)) return undefined;
  refuseDuplicate(data, id);
  const row = manuscriptRow(data);
  const assignments = Object.keys(row).map((column) => `${column} = @${column}`);
  db.transaction(() => {
    db.prepare(`UPDATE identifiers SET ${assignments.join(", ")} WHERE id = @id`).run({ ...row, id });
    replaceLinks(id, data.links ?? []);
  })();
  return getManuscriptById(id);
}

/**
 * Delete a manuscript nobody cites or links. Refuses with the counts while
 * either is above zero, so junction cascade can never break a mention.
 * Returns false when the id is not a manuscript.
 */
function removeManuscript(id) {
  if (!getManuscriptById(id)) return false;
  const counts = getCounts(id);
  if (counts.mention_count > 0 || counts.linked_count > 0) {
    throw codedError(ERRORS.MANUSCRIPT_IN_USE, counts);
  }
  db.prepare("DELETE FROM identifiers WHERE id = ?").run(id);
  return true;
}

module.exports = {
  MANUSCRIPT_PREDICATE,
  BODY_SOURCES,
  SHARED_JUNCTION_SOURCES,
  JUNCTION_TABLES,
  MENTION_COUNT,
  ADMIN_FILTERS,
  MANUSCRIPT_TYPES,
  normalizeTechnicalName,
  isManuscript,
  getPublishedManuscripts,
  getAdminManuscripts,
  getManuscriptById,
  getCounts,
  findDuplicateTechnicalName,
  createManuscript,
  updateManuscript,
  removeManuscript,
};

// Evidence data access — all SQL for the `evidence` table lives here.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.
//
// Called by routes/evidence.js, publish.js, arbor.js and maps.js, and by
// services/page-generator.js.
// models/timeline.model.js selects ALL_COLUMNS, so a column added here also
// reaches the timeline response.
//
// models/resource.model.js owns the rows that put a record in resource lists.
// The composite writes and the admin read call it.

const db = require("../config");
const { getChildren, replaceChildren } = require("./relations/child-rows");
const {
  getLinked,
  getLinkedMlaSources,
  getLinkedIdentifiers,
  replaceLinks,
} = require("./relations/junctions");
const {
  pickWritable,
  generateUniqueSlug,
  runUpdate,
  pagedOrBoundedList,
  cachedStatement,
} = require("./model-helpers");
const resourceModel = require("./resource.model");
const { listAiUses } = require("./picture.model");
const { applyRichTextFields } = require("../lib/rich-text-document");
const { existingAvifPath } = require("../lib/image-display-copy");
const { evidencePurl } = require("../lib/evidence-purl");

// Named columns, not SELECT * (SQL-9). A new column in
// database/schema.sql reaches a response only after it is added here.
const ALL_COLUMNS = "id, title, slug, description, description_plain, primary_verse, secondary_verse, image, image_alt, image_caption, image_width, image_height, image_display_path, thumbnail_path, gospel_category, trinity_person, is_god, timeline_era, timeline_period, map_location, timeline_offset_x, timeline_offset_y, metadata_keywords, ai_uses, ai_parts, published_draft, version_update, created_at, updated_at, people_group, event_group";

// The image column holds the registered picture's main path. Reads join
// the registry on it for the canonical credit (there is no per-use credit
// column) and the effective alt and caption: the per-use snapshot where
// present (an empty string is explicitly blank and wins), otherwise the
// registry value. Public reads put the effective alt and caption in
// image_alt and image_caption, the fields the public page renders; admin
// reads keep the snapshots there, so an admin save never turns an
// inherited value into a snapshot, and carry the effective values beside
// them. ALL_COLUMNS stays the plain table columns for the timeline model,
// which selects it without the join.
const PICTURE_JOIN = "LEFT JOIN pictures p ON p.image_path = evidence.image";
const PICTURE_COLUMNS =
  "p.credit AS image_credit, " +
  "COALESCE(evidence.image_alt, p.alt) AS image_effective_alt, " +
  "COALESCE(evidence.image_caption, p.caption) AS image_effective_caption";
function qualifiedColumns(effective) {
  return ALL_COLUMNS.split(", ")
    .map((column) => {
      if (effective && column === "image_alt") {
        return "COALESCE(evidence.image_alt, p.alt) AS image_alt";
      }
      if (effective && column === "image_caption") {
        return "COALESCE(evidence.image_caption, p.caption) AS image_caption";
      }
      return `evidence.${column}`;
    })
    .join(", ");
}
const PUBLIC_COLUMNS = `${qualifiedColumns(true)}, ${PICTURE_COLUMNS}`;
const ADMIN_COLUMNS = `${qualifiedColumns(false)}, ${PICTURE_COLUMNS}`;

/**
 * Validate numeric offset fields for timeline positioning.
 * Mutates the row object: clamps valid numbers, sets invalid/out-of-range to null.
 */
function validateOffsets(row) {
  // timeline_offset_x: distance from the period centre in units of the base
  // period, clamped -10..10 (OFFSET_LIMIT_X in the frontend timeline-offsets.js)
  if (row.timeline_offset_x !== undefined) {
    if (row.timeline_offset_x === null) {
      // null is valid: the node has no manual offset.
    } else if (
      typeof row.timeline_offset_x === "number" &&
      Number.isFinite(row.timeline_offset_x)
    ) {
      row.timeline_offset_x = Math.max(
        -10,
        Math.min(10, row.timeline_offset_x),
      );
    } else {
      row.timeline_offset_x = null;
    }
  }

  // timeline_offset_y: fraction of canvas height, clamped -0.7..0.7
  if (row.timeline_offset_y !== undefined) {
    if (row.timeline_offset_y === null) {
      // null is valid: the node has no manual offset.
    } else if (
      typeof row.timeline_offset_y === "number" &&
      Number.isFinite(row.timeline_offset_y)
    ) {
      row.timeline_offset_y = Math.max(
        -0.7,
        Math.min(0.7, row.timeline_offset_y),
      );
    } else {
      row.timeline_offset_y = null;
    }
  }
}

/**
 * Turn a bad stored picture size into null, so that
 * frontend/assets/js/evidence-detail.js and services/page-generator.js fall
 * back to a picture with no stored size. Mutates the row: width and height must
 * be positive integers, and the display path must be an upload URL.
 */
function validateImageSize(row) {
  for (const key of ["image_width", "image_height"]) {
    if (row[key] !== undefined && row[key] !== null && !(Number.isInteger(row[key]) && row[key] > 0)) {
      row[key] = null;
    }
  }
  const display = row.image_display_path;
  if (display !== undefined && display !== null && !(typeof display === "string" && display.startsWith("/uploads/"))) {
    row.image_display_path = null;
  }
}

// A person of the Trinity is always God, so a write that would leave one named
// with is_god off turns it back on. The evidence table CHECK refuses that pair.
function applyGodRule(row, existing) {
  const person = row.trinity_person === undefined ? existing?.trinity_person : row.trinity_person;
  if (person) row.is_god = 1;
}

// Only an events record has a subcategory, so that a reader of event_group need
// not also test the category.
function applyEventRule(row, existing) {
  const category = row.gospel_category === undefined ? existing?.gospel_category : row.gospel_category;
  const touched = row.gospel_category !== undefined || row.event_group !== undefined;
  if (touched && category !== "events") row.event_group = null;
}

// Columns the admin is allowed to write. Listed explicitly so a stray field in
// the request body can never reach the database (JS-2: predictable, no surprises).
const WRITABLE_COLUMNS = [
  "title",
  "slug",
  "description",
  "primary_verse",
  "secondary_verse",
  "image",
  "image_alt",
  "image_caption",
  "image_width",
  "image_height",
  "image_display_path",
  "thumbnail_path",
  "gospel_category",
  "trinity_person",
  "is_god",
  "people_group",
  "event_group",
  "timeline_era",
  "timeline_period",
  "map_location",
  "timeline_offset_x",
  "timeline_offset_y",
  "metadata_keywords",
  "ai_uses",
  "ai_parts",
  "published_draft",
  "version_update",
];

const VALID_FILTERS = [
  "gospel_category",
  "timeline_era",
  "timeline_period",
  "map_location",
];

/**
 * Published evidence for the public site, newest first.
 * Accepts an optional filter object; only whitelisted keys are applied.
 *
 * When `page` and `limit` are provided, returns a paginated response:
 *   { items: [...], total: N, page: N, limit: N, totalPages: N }
 * When they are absent, returns a flat array of the newest rows, capped by
 * pagedOrBoundedList (API-8). Each row carries a whole description.
 */
function getAllPublished(filters = {}) {
  const { page, limit, ...filterKeys } = filters;
  const conditions = ["evidence.published_draft = 1"];
  const params = [];

  for (const key of VALID_FILTERS) {
    if (filterKeys[key]) {
      conditions.push(`evidence.${key} = ?`);
      params.push(filterKeys[key]);
    }
  }

  const whereClause = conditions.join(" AND ");

  // The id settles rows that share a created_at, or a row can show on two
  // pages. scripts/embed-initial-data.js repeats this order for the first paint.
  const itemsSql = `
        SELECT ${PUBLIC_COLUMNS}
        FROM evidence ${PICTURE_JOIN}
        WHERE ${whereClause}
        ORDER BY evidence.created_at DESC, evidence.id DESC
    `;
  const countSql = `SELECT COUNT(*) AS total FROM evidence WHERE ${whereClause}`;

  return pagedOrBoundedList(db, itemsSql, countSql, params, { page, limit });
}

/**
 * The categories that hold at least one published record. The public list page
 * hides the chips of the others.
 */
function listPublishedCategories() {
  return cachedStatement(db, "SELECT DISTINCT gospel_category FROM evidence WHERE published_draft = 1 AND gospel_category IS NOT NULL")
    .all()
    .map((row) => row.gospel_category);
}

// A bound far above the size of the site map, which needs every published record
// in one answer (API-8).
const SITE_MAP_LIMIT = 5000;

/**
 * The fields of every published record that lib/site-map-eras.js groups.
 *
 * @returns {Array<Object>}
 */
function listPublishedForSiteMap() {
  const rows = cachedStatement(db, "SELECT title, slug, gospel_category, timeline_era, timeline_period FROM evidence WHERE published_draft = 1 LIMIT ?")
    .all(SITE_MAP_LIMIT);
  if (rows.length === SITE_MAP_LIMIT) console.warn(`evidence site map: records beyond ${SITE_MAP_LIMIT} are left out`);
  return rows;
}

/**
 * Public read by slug. Returns undefined for a draft as well as for a missing
 * row (API-5).
 */
function getBySlug(slug) {
  const row = cachedStatement(db, "SELECT " + PUBLIC_COLUMNS + " FROM evidence " + PICTURE_JOIN + " WHERE evidence.slug = ? AND evidence.published_draft = 1")
    .get(slug);
  if (!row) return row;
  // The page script and the generated preload must name the same file.
  return {
    ...row,
    image_avif_path: existingAvifPath(row.image),
    image_display_avif_path: existingAvifPath(row.image_display_path),
  };
}

/** Single item by id regardless of publish state — for the admin panel. */
function getById(id) {
  return cachedStatement(db, "SELECT " + ADMIN_COLUMNS + " FROM evidence " + PICTURE_JOIN + " WHERE evidence.id = ?").get(id);
}

/**
 * Published row plus its sources, identifiers and internal links, so that the
 * public detail page needs one request. `purl` is on this read only: a draft
 * has no page for the address to reach.
 */
function getDetailBySlug(slug) {
  const evidence = getBySlug(slug);
  if (!evidence) return undefined;
  return { ...assembleDetail(evidence), purl: evidencePurl(evidence.id) };
}

/**
 * The same detail for any publish state, so that the admin edit form can load a
 * draft.
 *
 * Why separate: the public slug-based read must never leak drafts. The admin
 * id-based read intentionally skips the publish filter so drafts are editable.
 */
function getAdminById(id) {
  const evidence = getById(id);
  if (!evidence) return undefined;
  // Admin only: the public detail does not say which lists hold the record.
  return {
    ...assembleDetail(evidence),
    resource_list_keys: resourceModel.getListKeysForEvidence(evidence.id),
  };
}

/**
 * Public and admin reads both build the detail here, so their shapes cannot
 * drift apart.
 */
function assembleDetail(evidence) {
  return {
    ...evidence,
    picture_ai_uses: listAiUses(evidence.description, [evidence.image]),
    mla_sources: getLinkedMlaSources(
      "evidence_mla_sources",
      "evidence_id",
      "citation_order",
      evidence.id,
    ),
    identifiers: getLinkedIdentifiers(
      "evidence_identifiers",
      "evidence_id",
      "citation_order",
      evidence.id,
    ),
    links_evidence: getLinked(
      "evidence_links_evidence",
      "source_evidence_id",
      "sort_order",
      evidence.id,
    ),
    links_context: getLinked(
      "evidence_links_context",
      "source_evidence_id",
      "sort_order",
      evidence.id,
    ),
  };
}

/**
 * Insert a new evidence row. `data.slug` is treated as a desired base slug and
 * de-duplicated automatically. Returns the created row.
 */
function create(data) {
  const row = pickWritable(data, WRITABLE_COLUMNS);
  applyRichTextFields(row, data, ["description"]);
  // If slug is missing after pickWritable, generate one from the title
  // (JS-2: defensive fallback so a malformed request body never produces
  // a slug like "undefined").
  if (!row.slug && data.title) {
    row.slug = data.title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
  }
  row.slug = generateUniqueSlug(db, "evidence", row.slug);
  validateOffsets(row);
  validateImageSize(row);
  applyGodRule(row);
  applyEventRule(row);

  const columns = Object.keys(row);
  const placeholders = columns.map((column) => `@${column}`);

  const result = db
    .prepare(
      `INSERT INTO evidence (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
    )
    .run(row);

  return getById(result.lastInsertRowid);
}

// Each of these gospel_category values is also a resource list key, and its
// records are always in that list. A prediction is never in 'ot-verses', which
// holds the verses that are not predictions.
const CATEGORY_LISTS = ["ot-predictions", "events"];

// `current` is the record's lists before this save. Leaving the category drops
// the list it gave, although the editor still sends that box as ticked.
function listKeysFor(evidence, previousCategory, requested, current) {
  const keys = new Set(requested ?? current);
  const category = evidence.gospel_category;
  if (category !== previousCategory && CATEGORY_LISTS.includes(previousCategory)) keys.delete(previousCategory);
  if (CATEGORY_LISTS.includes(category)) keys.add(category);
  if (category === "ot-predictions") keys.delete("ot-verses");
  return [...keys];
}

/**
 * Composite create — inserts the base evidence row and all related child/junction
 * rows inside a single transaction so a partial failure never leaves orphaned
 * related data (SR-3, JS-2: atomicity).
 *
 * Accepts the same base fields as create() plus optional arrays:
 *   mla_source_ids: [id, ...]
 *   identifier_ids: [id, ...]
 *   link_evidence_ids: [id, ...]
 *   link_context_ids: [id, ...]
 *   resource_list_keys: [key, ...]
 */
function createComposite(data) {
  const writeRelated = db.transaction((data) => {
    // Extract related arrays before pickWritable strips them.
    const mlaSourceIds = data.mla_source_ids;
    const identifierIds = data.identifier_ids;
    const linkEvidenceIds = data.link_evidence_ids;
    const linkContextIds = data.link_context_ids;

    const evidence = create(data);
    const evidenceId = evidence.id;

    replaceLinks(
      "evidence_mla_sources",
      "evidence_id",
      "mla_source_id",
      "citation_order",
      evidenceId,
      mlaSourceIds,
    );
    replaceLinks(
      "evidence_identifiers",
      "evidence_id",
      "identifier_id",
      "citation_order",
      evidenceId,
      identifierIds,
    );
    replaceLinks(
      "evidence_links_evidence",
      "source_evidence_id",
      "target_evidence_id",
      "sort_order",
      evidenceId,
      linkEvidenceIds,
    );
    replaceLinks(
      "evidence_links_context",
      "source_evidence_id",
      "target_context_essay_id",
      "sort_order",
      evidenceId,
      linkContextIds,
    );
    resourceModel.setEvidenceLists(
      evidence,
      listKeysFor(evidence, null, data.resource_list_keys, []),
    );

    return getAdminById(evidenceId);
  });

  return writeRelated(data);
}

/**
 * True when the caller read an older version than the stored one, so its save
 * would overwrite a later one. routes/evidence.js calls this just before
 * updateComposite, with no await between them, so no save can come in between.
 * A body without `version_update` is never stale: the timeline editor saves
 * only its own fields.
 *
 * @param {object} existing - The stored row.
 * @param {object} data - The request body.
 * @returns {boolean}
 */
function isStaleSave(existing, data) {
  return data.version_update !== undefined && data.version_update !== (existing.version_update ?? 1);
}

/**
 * Update an existing evidence row. Only writable fields present in `data` are
 * changed. If the slug changes it is re-de-duplicated. Returns the updated row,
 * or undefined if no row has that id.
 */
function update(id, data) {
  const existing = getById(id);
  if (!existing) return undefined;

  const row = pickWritable(data, WRITABLE_COLUMNS);
  applyRichTextFields(row, data, ["description"], existing);
  if (row.slug !== undefined) {
    row.slug = generateUniqueSlug(db, "evidence", row.slug, id);
  }

  validateOffsets(row);
  validateImageSize(row);
  applyGodRule(row, existing);
  applyEventRule(row, existing);

  // The server alone counts versions, or a caller could reset the check of
  // isStaleSave.
  row.version_update = (existing.version_update ?? 1) + 1;

  runUpdate(db, "evidence", row, id);
  return getById(id);
}

/**
 * Composite update — updates the base row and atomically replaces the related
 * junction sets inside a single transaction. Accepts the same optional arrays
 * as createComposite.
 *
 * A junction set, or the set of resource lists, is rewritten only when its
 * array key is in `data`. The
 * timeline editor saves through `PUT /evidence/:id` with only the timeline
 * fields (`UpdateRecord.saveEvent` in admin/assets/js/update-record.js), and
 * `replaceLinks` deletes before it checks for rows. Without the guard, every
 * timeline save would erase the record's sources, identifiers and links. An
 * empty array still clears a set on purpose.
 *
 * Why transaction: ensures we never end up with half-updated relations if
 * one of the replacements fails.
 */
function updateComposite(id, data) {
  const existing = getById(id);
  if (!existing) return undefined;

  const writeRelated = db.transaction((data) => {
    // Extract related arrays before pickWritable strips them.
    const mlaSourceIds = data.mla_source_ids;
    const identifierIds = data.identifier_ids;
    const linkEvidenceIds = data.link_evidence_ids;
    const linkContextIds = data.link_context_ids;

    const evidence = update(id, data);
    if (!evidence) return undefined;

    if (mlaSourceIds !== undefined) {
      replaceLinks(
        "evidence_mla_sources",
        "evidence_id",
        "mla_source_id",
        "citation_order",
        id,
        mlaSourceIds,
      );
    }
    if (identifierIds !== undefined) {
      replaceLinks(
        "evidence_identifiers",
        "evidence_id",
        "identifier_id",
        "citation_order",
        id,
        identifierIds,
      );
    }
    if (linkEvidenceIds !== undefined) {
      replaceLinks(
        "evidence_links_evidence",
        "source_evidence_id",
        "target_evidence_id",
        "sort_order",
        id,
        linkEvidenceIds,
      );
    }
    if (linkContextIds !== undefined) {
      replaceLinks(
        "evidence_links_context",
        "source_evidence_id",
        "target_context_essay_id",
        "sort_order",
        id,
        linkContextIds,
      );
    }
    if (data.resource_list_keys !== undefined || data.gospel_category !== undefined) {
      const current = resourceModel.getListKeysForEvidence(id);
      resourceModel.setEvidenceLists(
        evidence,
        listKeysFor(evidence, existing.gospel_category, data.resource_list_keys, current),
      );
    }

    return getAdminById(id);
  });

  return writeRelated(data);
}

// The linked sets a batch change can add to or remove from, each read from the
// admin detail in the form that updateComposite takes back.
const LINKED_SETS = {
  resource_list_keys: (record) => record.resource_list_keys,
  mla_source_ids: (record) => record.mla_sources.map((source) => source.id),
  identifier_ids: (record) => record.identifiers.map((identifier) => identifier.id),
  link_evidence_ids: (record) => record.links_evidence.map((link) => link.target_evidence_id),
  link_context_ids: (record) => record.links_context.map((link) => link.target_context_essay_id),
};

// published_draft is left out, because only routes/publish.js changes the state.
const BATCH_FIELDS = [...WRITABLE_COLUMNS, ...Object.keys(LINKED_SETS), "people_group", "event_group"]
  .filter((field) => field !== "published_draft");

// The server writes these itself, so a preview does not list them.
const SERVER_COLUMNS = ["updated_at", "version_update", "description_plain"];

/**
 * The body that PUT /evidence/:id would take for one batch change.
 *
 * @param {object} record - The record from getAdminById.
 * @param {{set?: object, add?: object, remove?: object}} change
 * @returns {object}
 */
function mergeChange(record, { set = {}, add = {}, remove = {} }) {
  const body = { ...set };
  for (const key of new Set([...Object.keys(add), ...Object.keys(remove)])) {
    const items = new Set([...(set[key] ?? LINKED_SETS[key](record)), ...(add[key] ?? [])]);
    for (const item of remove[key] ?? []) items.delete(item);
    body[key] = [...items];
  }
  return body;
}

function changedFields(before, after) {
  const changes = {};
  const compare = (field, from, to) => {
    if (JSON.stringify(from) !== JSON.stringify(to)) changes[field] = { from, to };
  };
  for (const column of ALL_COLUMNS.split(", ")) {
    if (!SERVER_COLUMNS.includes(column)) compare(column, before[column], after[column]);
  }
  for (const [key, read] of Object.entries(LINKED_SETS)) compare(key, read(before), read(after));
  return changes;
}

/**
 * Save many records in one transaction, so that a failure saves none. A preview
 * makes the same writes and rolls them back, so it shows exactly what a save
 * would do. routes/evidence.js checks every body first.
 *
 * @param {Array<{id: number, body: object}>} updates
 * @param {{dryRun?: boolean}} [options]
 * @returns {Array<{id: number, title: string, changes: Object<string, {from: *, to: *}>}>}
 * @throws {Error} With `recordId` set to the record that could not be saved.
 */
function updateBatch(updates, { dryRun = false } = {}) {
  const rollback = new Error("preview");
  const records = [];
  try {
    db.transaction(() => {
      for (const { id, body } of updates) {
        try {
          const before = getAdminById(id);
          const after = updateComposite(id, body);
          records.push({ id, title: after.title, changes: changedFields(before, after) });
        } catch (error) {
          error.recordId = id;
          throw error;
        }
      }
      if (dryRun) throw rollback;
    })();
  } catch (error) {
    if (error !== rollback) throw error;
  }
  return records;
}

/**
 * All evidence rows regardless of publish state, sorted by title — for the
 * admin list page. (JS-2: separate from the public getAllPublished so drafts
 * never leak accidentally.)
 */
function getAllAdmin() {
  // place_pins belongs to the Maps module, which uses this one, so its table is
  // read here and its model is not imported.
  const gaps =
    "EXISTS (SELECT 1 FROM place_pins WHERE place_pins.evidence_id = evidence.id) AS has_pin, " +
    "(SELECT COUNT(*) FROM evidence_mla_sources WHERE evidence_mla_sources.evidence_id = evidence.id) AS source_count";
  return db.prepare("SELECT " + ADMIN_COLUMNS + ", " + gaps + " FROM evidence " + PICTURE_JOIN + " ORDER BY evidence.title ASC").all();
}

/** Delete by id. Returns true if a row was removed. */
function remove(id) {
  const result = db.prepare("DELETE FROM evidence WHERE id = ?").run(id);
  return result.changes > 0;
}

module.exports = {
  ALL_COLUMNS,
  getAllPublished,
  listPublishedCategories,
  listPublishedForSiteMap,
  getBySlug,
  getById,
  getDetailBySlug,
  getAdminById,
  create,
  createComposite,
  update,
  updateComposite,
  isStaleSave,
  remove,
  getAllAdmin,
  BATCH_FIELDS,
  LINKED_SETS,
  mergeChange,
  updateBatch,
};

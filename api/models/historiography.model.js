// Historiography data access — all SQL for the `historiography` table lives here.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.

const db = require("../config");
const { numberSql, readNumber, saveNumber } = require("./relations/linked-number");
const { applyRichTextFields } = require("../lib/rich-text-document");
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

// Named columns, not SELECT * (SQL-9). A new column in
// database/schema.sql reaches a response only after it is added here.
// The thumbnail column holds the registered picture's main path. Reads
// join the registry on it for the thumbnail derivative and the effective
// alt: the per-use column where present (an empty string is explicitly
// blank and wins), otherwise the registry alt.
const PICTURE_JOIN =
  "LEFT JOIN pictures p ON p.image_path = historiography.historiography_thumbnail";
const THUMBNAIL_COLUMNS =
  "p.thumb_path AS historiography_thumbnail_thumb_path, " +
  "COALESCE(historiography.historiography_thumbnail_alt, p.alt) AS historiography_thumbnail_effective_alt";
const ALL_COLUMNS =
  "id, slug, essay_title, essay_content, essay_content_plain, essay_author, essay_date, essay_publisher, essay_headings, published_draft, metadata_keywords, two_column, author_bio, abstract, historiography_period, period_sort_order, historiography_thumbnail, historiography_thumbnail_alt, created_at, updated_at"
    .split(", ")
    .map((column) => `historiography.${column}`)
    .join(", ") + `, ${THUMBNAIL_COLUMNS}` +
  ", " + numberSql("historiography", "doi", "historiography.id");

// Columns the admin is allowed to write. Listed explicitly so a stray field in
// the request body can never reach the database (JS-2: predictable, no surprises).
const WRITABLE_COLUMNS = [
  "slug",
  "essay_title",
  "essay_content",
  "essay_author",
  "essay_date",
  "essay_publisher",
  "essay_headings",
  "published_draft",
  "metadata_keywords",
  "two_column",
  "author_bio",
  "abstract",
  "historiography_period",
  "period_sort_order",
  "historiography_thumbnail",
  "historiography_thumbnail_alt",
];

// Public list rows carry only what frontend/assets/js/historiography-list.js
// renders, plus the period fields the list is grouped and ordered by. The body
// and the other columns are on the detail read (SR-3, API-8).
const LIST_COLUMNS =
  [
    "historiography.id",
    "historiography.slug",
    "historiography.essay_title",
    "historiography.essay_author",
    "historiography.historiography_period",
    "historiography.period_sort_order",
    "historiography.historiography_thumbnail",
    "historiography.historiography_thumbnail_alt",
    "historiography.created_at",
    "historiography.updated_at",
  ].join(", ") + `, ${THUMBNAIL_COLUMNS}`;

/**
 * Map DB-native column names to the names the frontend JS expects. Admin
 * reads (getAdminById) skip this so admin forms keep using the raw DB names.
 */
function normalizeForPublic(item) {
  const {
    essay_title,
    essay_author,
    essay_content,
    metadata_keywords,
    mla_sources,
    ...rest
  } = item;
  return {
    ...rest,
    title: essay_title,
    author: essay_author,
    body: essay_content,
    // List rows carry no body; detail rows carry the body document
    // and its plain shadow.
    ...("essay_content" in item
      ? { body_plain: item.essay_content_plain ?? null }
      : {}),
    keywords: metadata_keywords
      ? metadata_keywords
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean)
      : [],
    mla_sources,
    ...(mla_sources !== undefined ? { bibliography: mla_sources } : {}),
  };
}

/**
 * Published historiography essays for the public site, grouped by period
 * (period_sort_order ascending), newest first within a period. Rows hold
 * LIST_COLUMNS only, without the body; the full essay is on getDetailBySlug().
 *
 * When `page` and `limit` are provided, returns a paginated response:
 *   { items: [...], total: N, page: N, limit: N, totalPages: N }
 * When they are absent, returns the first MAX_PAGE_LIMIT rows as a flat array (API-8).
 */
function getAllPublished(filters = {}) {
  const { page, limit } = filters;
  const itemsSql = `SELECT ${LIST_COLUMNS} FROM historiography ${PICTURE_JOIN} WHERE historiography.published_draft = 1 ORDER BY historiography.period_sort_order ASC, historiography.created_at DESC`;
  const countSql =
    "SELECT COUNT(*) AS total FROM historiography WHERE published_draft = 1";
  const result = pagedOrBoundedList(db, itemsSql, countSql, [], { page, limit });

  if (Array.isArray(result)) return result.map(normalizeForPublic);
  return { ...result, items: result.items.map(normalizeForPublic) };
}

/**
 * Single published historiography essay by its public slug, or undefined if not found.
 */
function getBySlug(slug) {
  return cachedStatement(
    db,
    "SELECT " + ALL_COLUMNS + " FROM historiography " + PICTURE_JOIN + " WHERE historiography.slug = ? AND historiography.published_draft = 1",
  ).get(slug);
}

/**
 * Single historiography essay by id regardless of publish state — for admin.
 */
function getById(id) {
  return db.prepare("SELECT " + ALL_COLUMNS + " FROM historiography " + PICTURE_JOIN + " WHERE historiography.id = ?").get(id);
}

/**
 * Every historiography essay — published and draft alike — raw DB column
 * names, for the admin list view. Requires auth at the route level; never
 * exposed on the public list endpoint.
 */
function getAllAdmin() {
  return db
    .prepare(
      "SELECT " + ALL_COLUMNS + " FROM historiography " + PICTURE_JOIN + " ORDER BY historiography.period_sort_order ASC, historiography.created_at DESC",
    )
    .all();
}

/**
 * Full detail for public consumption — the base historiography row plus all related
 * breakouts, footnotes, sources, identifiers, and internal links.
 * Filters to published_draft = 1 at the base level.
 */
function getDetailBySlug(slug) {
  const item = getBySlug(slug);
  if (!item) return undefined;
  return normalizeForPublic(assembleDetail(item));
}

/**
 * Full admin detail — the base row regardless of publish state plus all relations.
 */
function getAdminById(id) {
  const item = getById(id);
  if (!item) return undefined;
  return assembleDetail(item);
}

/**
 * Assemble a detail object from a base historiography row by attaching all related
 * child and junction data.
 */
function assembleDetail(item) {
  return {
    ...item,
    footnotes: getChildren("historiography_footnotes", "historiography_id", item.id),
    breakouts: getChildren(
      "historiography_breakouts",
      "historiography_id",
      item.id,
    ),
    mla_sources: getLinkedMlaSources(
      "historiography_mla_sources",
      "historiography_id",
      "citation_order",
      item.id,
    ),
    identifiers: getLinkedIdentifiers(
      "historiography_identifiers",
      "historiography_id",
      "citation_order",
      item.id,
    ),
    links_evidence: getLinked(
      "historiography_links_evidence",
      "source_historiography_id",
      "sort_order",
      item.id,
    ),
    links_context: getLinked(
      "historiography_links_context",
      "source_historiography_id",
      "sort_order",
      item.id,
    ),
  };
}

/**
 * Insert a new historiography essay. `data.slug` is treated as a desired base slug and
 * de-duplicated automatically. Returns the created row.
 */
function create(data) {
  const row = pickWritable(data, WRITABLE_COLUMNS);
  applyRichTextFields(row, data, ["essay_content"]);
  row.slug = generateUniqueSlug(db, "historiography", row.slug);

  const columns = Object.keys(row);
  const placeholders = columns.map((column) => `@${column}`);

  const result = db
    .prepare(
      `INSERT INTO historiography (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
    )
    .run(row);

  saveNumber("historiography", Number(result.lastInsertRowid), "doi", data.doi);
  return getById(result.lastInsertRowid);
}

/**
 * Composite create — inserts the base historiography row and all related child/junction
 * rows inside a single transaction.
 */
function createComposite(data) {
  const writeRelated = db.transaction((data) => {
    const breakouts = data.breakouts;
    const mlaSourceIds = data.mla_source_ids;
    const identifierIds = data.identifier_ids;
    const linkEvidenceIds = data.link_evidence_ids;
    const linkContextIds = data.link_context_ids;

    const item = create(data);
    const itemId = item.id;

    replaceChildren(
      "historiography_breakouts",
      "historiography_id",
      itemId,
      breakouts,
      ["title", "content"],
    );

    // Footnotes are replaced only when the key is present (the admin editors
    // always send it), so a save from another client
    // cannot wipe them. See setup/ARCHITECTURE/essay-records.md, row 5.
    if (data.footnotes !== undefined) {
      replaceChildren("historiography_footnotes", "historiography_id", itemId, data.footnotes, [
        "content",
      ]);
    }
    replaceLinks(
      "historiography_mla_sources",
      "historiography_id",
      "mla_source_id",
      "citation_order",
      itemId,
      mlaSourceIds,
    );
    replaceLinks(
      "historiography_identifiers",
      "historiography_id",
      "identifier_id",
      "citation_order",
      itemId,
      identifierIds,
    );
    replaceLinks(
      "historiography_links_evidence",
      "source_historiography_id",
      "target_evidence_id",
      "sort_order",
      itemId,
      linkEvidenceIds,
    );
    replaceLinks(
      "historiography_links_context",
      "source_historiography_id",
      "target_context_essay_id",
      "sort_order",
      itemId,
      linkContextIds,
    );

    saveNumber("historiography", itemId, "doi", data.doi);

    return getAdminById(itemId);
  });

  return writeRelated(data);
}

/**
 * Update an existing historiography essay. Only writable fields present in `data` are
 * changed. If the slug changes it is re-de-duplicated. Returns the updated row,
 * or undefined if no row has that id.
 */
function update(id, data) {
  const existing = getById(id);
  if (!existing) return undefined;

  const row = pickWritable(data, WRITABLE_COLUMNS);
  applyRichTextFields(row, data, ["essay_content"], existing);
  if (row.slug !== undefined) {
    row.slug = generateUniqueSlug(db, "historiography", row.slug, id);
  }

  runUpdate(db, "historiography", row, id);
  if (data.doi !== undefined) saveNumber("historiography", id, "doi", data.doi);
  return getById(id);
}

/**
 * Composite update — updates the base row and atomically replaces all related
 * child/junction sets inside a single transaction.
 */
function updateComposite(id, data) {
  const existing = getById(id);
  if (!existing) return undefined;

  const storedDoi = readNumber("historiography", id, "doi");

  const writeRelated = db.transaction((data) => {
    const breakouts = data.breakouts;
    const mlaSourceIds = data.mla_source_ids;
    const identifierIds = data.identifier_ids;
    const linkEvidenceIds = data.link_evidence_ids;
    const linkContextIds = data.link_context_ids;

    const item = update(id, data);
    if (!item) return undefined;

    // Each child and link set is rewritten only when its key is present:
    // omitted keeps the rows, [] clears them. replaceChildren/replaceLinks
    // delete before they insert, so rewriting on omission would wipe the set.
    // See setup/ARCHITECTURE/essay-records.md, row 5.
    if (breakouts !== undefined) {
      replaceChildren(
        "historiography_breakouts",
        "historiography_id",
        id,
        breakouts,
        ["title", "content"],
      );
    }

    if (data.footnotes !== undefined) {
      replaceChildren("historiography_footnotes", "historiography_id", id, data.footnotes, [
        "content",
      ]);
    }
    if (mlaSourceIds !== undefined) {
      replaceLinks(
        "historiography_mla_sources",
        "historiography_id",
        "mla_source_id",
        "citation_order",
        id,
        mlaSourceIds,
      );
    }
    if (identifierIds !== undefined) {
      replaceLinks(
        "historiography_identifiers",
        "historiography_id",
        "identifier_id",
        "citation_order",
        id,
        identifierIds,
      );
    }
    if (linkEvidenceIds !== undefined) {
      replaceLinks(
        "historiography_links_evidence",
        "source_historiography_id",
        "target_evidence_id",
        "sort_order",
        id,
        linkEvidenceIds,
      );
    }
    if (linkContextIds !== undefined) {
      replaceLinks(
        "historiography_links_context",
        "source_historiography_id",
        "target_context_essay_id",
        "sort_order",
        id,
        linkContextIds,
      );
    }

    saveNumber("historiography", id, "doi", data.doi !== undefined ? data.doi : storedDoi);

    return getAdminById(id);
  });

  return writeRelated(data);
}

/**
 * Delete a historiography essay by id. Returns true if a row was removed.
 */
function remove(id) {
  const result = db.prepare("DELETE FROM historiography WHERE id = ?").run(id);
  return result.changes > 0;
}

module.exports = {
  getAllPublished,
  getAllAdmin,
  getBySlug,
  getById,
  getDetailBySlug,
  getAdminById,
  create,
  createComposite,
  update,
  updateComposite,
  remove,
};

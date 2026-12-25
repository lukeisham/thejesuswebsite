// Data access for the `challenges` table, which holds two kinds of record:
// academic and popular. academic-challenges.model.js and
// popular-challenges.model.js each export one model built here, so the two
// kinds cannot drift apart. Every statement filters on the kind, so a model
// never reads or changes a record of the other one.

const db = require("../config");
const {
  applyRichTextFields,
  validateDocument,
  findBrokenAtomics,
} = require("../lib/rich-text-document");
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
const ALL_COLUMNS = "id, slug, academic_popular, challenge_title, challenge_summary, challenge_summary_plain, challenge_body, challenge_body_plain, challenge_picture, challenge_picture_alt, challenge_picture_caption, challenge_rank_number, challenge_rank_pluses, challenge_rank_minuses, published_draft, metadata_keywords";

// The picture column holds the registered picture's main path. Detail and
// admin reads join the registry on it for the stored dimensions and the
// canonical credit, and for the effective alt and caption: the per-use
// snapshot where present (an empty string is explicitly blank and wins),
// otherwise the registry value. The snapshot columns themselves stay in
// the row, so an admin save never turns an inherited value into a snapshot.
// A picture with no registry row reads null dimensions and credit, and the
// public page takes its standard box.
const PICTURE_JOIN =
  "LEFT JOIN pictures p ON p.image_path = challenges.challenge_picture";
const PICTURE_COLUMNS =
  "p.width AS challenge_picture_width, " +
  "p.height AS challenge_picture_height, " +
  "p.credit AS challenge_picture_credit, " +
  "COALESCE(challenges.challenge_picture_alt, p.alt) AS challenge_picture_effective_alt, " +
  "COALESCE(challenges.challenge_picture_caption, p.caption) AS challenge_picture_effective_caption";
const DETAIL_COLUMNS =
  ALL_COLUMNS.split(", ")
    .map((column) => `challenges.${column}`)
    .join(", ") + `, ${PICTURE_COLUMNS}`;

// Columns the admin is allowed to write. Listed explicitly so a stray field in
// the request body can never reach the database (JS-2: predictable, no surprises).
const WRITABLE_COLUMNS = [
  "slug",
  "challenge_title",
  "challenge_summary",
  "challenge_body",
  "challenge_picture",
  "challenge_picture_alt",
  "challenge_picture_caption",
  "challenge_rank_number",
  "challenge_rank_pluses",
  "challenge_rank_minuses",
  "published_draft",
  "metadata_keywords",
];

const TOKEN = /\[id:(\d+)\]/g;

// The identifiers a body cites, as identifier nodes or [id:N] tokens. With
// nothing linked, findBrokenAtomics returns every node. A stored body that is
// not a document can still hold tokens.
function citedIdentifierIds(body) {
  if (!body) return [];
  const nodes = validateDocument(body).ok
    ? findBrokenAtomics(body, { identifierIds: new Set() }).filter((node) => node.type === "identifier")
    : [];
  return [...nodes.map((node) => node.id), ...[...body.matchAll(TOKEN)].map((match) => Number(match[1]))];
}

// No challenge editor sends identifier_ids, so the text is the source of the
// links: the public page's badges and the manuscript "times cited" figure read
// challenge_identifiers. A citation of a missing identifier is left unlinked for
// api/scripts/check-manuscripts.js to report. Call inside a transaction.
function linkCitedIdentifiers(challenge) {
  const exists = cachedStatement(db, "SELECT 1 FROM identifiers WHERE id = ?");
  const cited = [challenge.challenge_summary, challenge.challenge_body].flatMap(citedIdentifierIds);
  replaceLinks(
    "challenge_identifiers",
    "challenge_id",
    "identifier_id",
    "citation_order",
    challenge.id,
    [...new Set(cited)].filter((id) => exists.get(id)).map((id) => ({ identifier_id: id })),
  );
}

/**
 * Map a raw DB row to the public response shape.
 * challenge_title → title, challenge_summary → summary,
 * challenge_body → body, mla_sources → bibliography.
 * Kept separate so the admin path (getAdminById) still returns raw keys
 * the admin editors expect.
 */
function normalizeForPublic(row) {
  if (!row) return row;
  return {
    id: row.id,
    slug: row.slug,
    title: row.challenge_title,
    summary: row.challenge_summary,
    summary_plain: row.challenge_summary_plain ?? null,
    body: row.challenge_body,
    body_plain: row.challenge_body_plain ?? null,
    challenge_picture: row.challenge_picture,
    // The public page renders the effective alt and caption; the admin
    // read keeps the snapshots above them unchanged.
    challenge_picture_alt:
      row.challenge_picture_effective_alt ?? row.challenge_picture_alt,
    challenge_picture_caption:
      row.challenge_picture_effective_caption ??
      row.challenge_picture_caption,
    challenge_picture_width: row.challenge_picture_width ?? null,
    challenge_picture_height: row.challenge_picture_height ?? null,
    challenge_picture_credit: row.challenge_picture_credit ?? null,
    challenge_rank_number: row.challenge_rank_number,
    upvotes: row.upvotes !== undefined ? row.upvotes : row.challenge_rank_pluses,
    downvotes: row.downvotes !== undefined ? row.downvotes : row.challenge_rank_minuses,
    published_draft: row.published_draft,
    metadata_keywords: row.metadata_keywords,
    academic_popular: row.academic_popular,
    response_count: row.response_count,
    mla_sources: row.mla_sources,
    bibliography: row.mla_sources,
    identifiers: row.identifiers,
  };
}

/**
 * Build the model of one kind of challenge.
 *
 * @param {"academic"|"popular"} kind - The academic_popular value of its records.
 * @returns {object} The read and write functions listed at the end.
 */
function createChallengeModel(kind) {
  /**
   * Published challenges, ranked by challenge_rank_number.
   * Transforms field names for frontend consumption and enriches each
   * challenge with its published response count via a LEFT JOIN.
   *
   * When `page` and `limit` are provided, returns a paginated response:
   *   { items: [...], total: N, page: N, limit: N, totalPages: N }
   * When they are absent, returns the first MAX_PAGE_LIMIT rows as a flat array
   * (API-8). The id tie-break keeps pages stable when two challenges hold one rank,
   * because frontend/assets/js/api.js joins the pages. The count query is a separate, simpler statement — a LEFT JOIN count would
   * still be correct here (one row per challenge_id in the subquery), but a
   * plain COUNT(*) is clearer and avoids relying on that not changing.
   */
  function getAllPublished(filters = {}) {
    const { page, limit } = filters;
    const itemsSql = `SELECT
          c.id,
          c.slug,
          c.challenge_title AS title,
          c.challenge_summary AS summary,
          c.challenge_summary_plain AS summary_plain,
          c.challenge_picture,
          c.challenge_rank_number,
          c.challenge_rank_pluses AS upvotes,
          c.challenge_rank_minuses AS downvotes,
          c.published_draft,
          c.metadata_keywords,
          c.academic_popular,
          COALESCE(rc.response_count, 0) AS response_count
        FROM challenges c
        LEFT JOIN (
          SELECT challenge_id, COUNT(*) AS response_count
          FROM responses
          WHERE published_draft = 1
          GROUP BY challenge_id
        ) rc ON c.id = rc.challenge_id
        WHERE c.academic_popular = ? AND c.published_draft = 1
        ORDER BY c.challenge_rank_number ASC, c.id ASC`;
    const countSql = `SELECT COUNT(*) AS total FROM challenges WHERE academic_popular = ? AND published_draft = 1`;

    return pagedOrBoundedList(db, itemsSql, countSql, [kind], { page, limit });
  }

  /**
   * All challenges for the admin list — both draft and published,
   * ranked by challenge_rank_number. Unlike getAllPublished() this applies no
   * published_draft filter and returns raw column names (challenge_title,
   * published_draft, …) so the admin table can render them directly. Citations
   * are intentionally omitted here — the list view does not use them, and the
   * per-record admin editor loads them separately via getAdminById().
   */
  function getAllAdmin() {
    return db
      .prepare(
        "SELECT " + DETAIL_COLUMNS + " FROM challenges " + PICTURE_JOIN + " WHERE challenges.academic_popular = ? ORDER BY challenges.challenge_rank_number ASC",
      )
      .all(kind);
  }

  /**
   * Single published challenge by slug, or undefined if not found.
   */
  function getBySlug(slug) {
    return cachedStatement(
      db,
      "SELECT " + DETAIL_COLUMNS + " FROM challenges " + PICTURE_JOIN + " WHERE challenges.slug = ? AND challenges.academic_popular = ? AND challenges.published_draft = 1",
    ).get(slug, kind);
  }

  /**
   * Single challenge by id regardless of publish state — for admin.
   */
  function getById(id) {
    return db
      .prepare("SELECT " + DETAIL_COLUMNS + " FROM challenges " + PICTURE_JOIN + " WHERE challenges.id = ? AND challenges.academic_popular = ?")
      .get(id, kind);
  }

  /**
   * Insert a new challenge. `data.slug` is de-duplicated automatically.
   * Returns the created row.
   */
  function create(data) {
    const row = pickWritable(data, WRITABLE_COLUMNS);
    applyRichTextFields(row, data, ["challenge_body", "challenge_summary"]);
    row.slug = generateUniqueSlug(db, "challenges", row.slug);
    row.academic_popular = kind;

    const columns = Object.keys(row);
    const placeholders = columns.map((column) => `@${column}`);

    const result = db
      .prepare(
        `INSERT INTO challenges (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
      )
      .run(row);

    return getById(result.lastInsertRowid);
  }

  /**
   * Insert a new challenge with MLA source links in a transaction.
   * Accepts an optional mla_source_ids array; links are persisted atomically
   * with the challenge insert so a mid-write failure leaves nothing behind.
   * The identifiers its text cites are linked in the same transaction.
   */
  function createComposite(data) {
    const { mla_source_ids, ...challengeData } = data;
    const txn = db.transaction(() => {
      const created = create(challengeData);
      linkCitedIdentifiers(created);
      if (mla_source_ids && mla_source_ids.length > 0) {
        replaceLinks(
          "challenge_mla_sources",
          "challenge_id",
          "mla_source_id",
          "citation_order",
          created.id,
          mla_source_ids.map((id) => ({ mla_source_id: id })),
        );
      }
      return getAdminById(created.id);
    });
    return txn();
  }

  /**
   * Update an existing challenge. Only writable fields present in `data` are changed.
   * If the slug changes it is re-de-duplicated. Returns the updated row,
   * or undefined if no row has that id.
   */
  function update(id, data) {
    const existing = getById(id);
    if (!existing) return undefined;

    const row = pickWritable(data, WRITABLE_COLUMNS);
    applyRichTextFields(row, data, ["challenge_body", "challenge_summary"], existing);
    if (row.slug !== undefined) {
      row.slug = generateUniqueSlug(db, "challenges", row.slug, id);
    }

    runUpdate(db, "challenges", row, id);

    return getById(id);
  }

  /**
   * Update a challenge with MLA source links in a transaction.
   * Accepts an optional mla_source_ids array; if absent, existing links are
   * left alone. If present (including an empty array), links are replaced.
   * A save that sends either text field relinks the identifiers it cites.
   */
  function updateComposite(id, data) {
    const { mla_source_ids, ...challengeData } = data;
    const txn = db.transaction(() => {
      const updated = update(id, challengeData);
      if (!updated) return undefined;
      if (challengeData.challenge_summary !== undefined || challengeData.challenge_body !== undefined) {
        linkCitedIdentifiers(updated);
      }
      if (mla_source_ids !== undefined) {
        replaceLinks(
          "challenge_mla_sources",
          "challenge_id",
          "mla_source_id",
          "citation_order",
          id,
          mla_source_ids.map((id) => ({ mla_source_id: id })),
        );
      }
      return getAdminById(id);
    });
    return txn();
  }

  /**
   * Delete a challenge by id. Returns true if a row was removed.
   */
  function remove(id) {
    const result = db
      .prepare("DELETE FROM challenges WHERE id = ? AND academic_popular = ?")
      .run(id, kind);
    return result.changes > 0;
  }

  /**
   * Count of published challenges.
   */
  function getPublishedCount() {
    const row = db
      .prepare(
        "SELECT COUNT(*) as count FROM challenges WHERE academic_popular = ? AND published_draft = 1",
      )
      .get(kind);
    return row.count;
  }

  /**
   * Published challenge by slug with its mla_sources and identifiers attached.
   * Returns a normalized public shape (title/summary/body/bibliography).
   */
  function getDetailBySlug(slug) {
    const challenge = getBySlug(slug);
    if (!challenge) return undefined;
    const mla_sources = getLinkedMlaSources(
      "challenge_mla_sources",
      "challenge_id",
      "citation_order",
      challenge.id,
    );
    const identifiers = getLinkedIdentifiers(
      "challenge_identifiers",
      "challenge_id",
      "citation_order",
      challenge.id,
    );
    return normalizeForPublic({
      ...challenge,
      mla_sources,
      identifiers,
    });
  }

  /**
   * Admin read by id — includes mla_sources and identifiers regardless of publish state.
   * Keeps raw column names (challenge_title, challenge_body, etc.) for the admin editors.
   * mla_sources resolves through the junction to full mla_sources rows (id = the
   * actual source id) so the admin editor's AdminMlaSources panel can reload
   * previously-linked sources by id — the same shape getDetailBySlug() returns.
   */
  function getAdminById(id) {
    const challenge = getById(id);
    if (!challenge) return undefined;
    return {
      ...challenge,
      mla_sources: getLinkedMlaSources(
        "challenge_mla_sources",
        "challenge_id",
        "citation_order",
        challenge.id,
      ),
      identifiers: getLinked(
        "challenge_identifiers",
        "challenge_id",
        "citation_order",
        challenge.id,
      ),
    };
  }

  return {
    getAllPublished,
    getAllAdmin,
    getBySlug,
    getById,
    getDetailBySlug,
    getAdminById,
    getPublishedCount,
    create,
    createComposite,
    update,
    updateComposite,
    remove,
  };
}

module.exports = { createChallengeModel };

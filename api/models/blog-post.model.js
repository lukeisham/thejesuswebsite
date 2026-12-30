// Blog post data access — all SQL for the `blog_posts` table lives here.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.
// Called by routes/blog-posts.js and routes/publish.js (the MODELS map). The
// FTS triggers, static page generation and sitemap that follow a save are in
// setup/ARCHITECTURE/publishing.md, row 7.

const db = require("../config");
const { DEFAULT_AI_USES } = require("../lib/ai-uses");
const {
  pickWritable,
  generateUniqueSlug,
  runUpdate,
  pagedOrBoundedList,
  cachedStatement,
} = require("./model-helpers");
const { getChildren, replaceChildren } = require("./relations/child-rows");
const { applyRichTextFields, plainText } = require("../lib/rich-text-document");
const { listAiUses } = require("./picture.model");
const {
  getLinked,
  getLinkedMlaSources,
  getLinkedIdentifiers,
  replaceLinks,
} = require("./relations/junctions");

// Columns the admin is allowed to write. Listed explicitly so a stray field in
// the request body can never reach the database (JS-2: predictable, no surprises).
const WRITABLE_COLUMNS = [
  "slug",
  "blog_title",
  "blog_date",
  "blog_content",
  "blog_thumbnail",
  "blog_thumbnail_alt",
  "published_draft",
  "metadata_keywords",
  "ai_uses",
  "ai_parts",
];

// SQL-9: named columns instead of SELECT *. Lists every column of the table
// (schema.sql) so response shapes stay identical for the admin and public
// readers; hero_image, hero_image_alt and landing_page_display are not
// writable but existing rows still carry them.
// The thumbnail column holds the registered picture's main path. Reads
// join the registry on it for the thumbnail derivative and the effective
// alt: the per-use column where present (an empty string is explicitly
// blank and wins), otherwise the registry alt. The per-use column itself
// stays in the row, so an admin save never turns an inherited alt into a
// snapshot.
const PICTURE_JOIN =
  "LEFT JOIN pictures p ON p.image_path = blog_posts.blog_thumbnail";
const THUMBNAIL_COLUMNS =
  "p.thumb_path AS blog_thumbnail_thumb_path, " +
  "COALESCE(blog_posts.blog_thumbnail_alt, p.alt) AS blog_thumbnail_effective_alt";
const ALL_COLUMNS =
  [
    "id",
    ...WRITABLE_COLUMNS,
    "blog_content_plain",
    "hero_image",
    "hero_image_alt",
    "landing_page_display",
    "created_at",
    "updated_at",
  ]
    .map((column) => `blog_posts.${column}`)
    .join(", ") + `, ${THUMBNAIL_COLUMNS}`;

// Public list rows carry only what the list cards render. The excerpt is
// derived from the whole body document, never from the stored shadow, which
// holds footnote text inline, and never from a truncated raw body: that is
// invalid JSON and leaks syntax into the card. The full body is only on the
// detail read (SR-3, API-8).
const LIST_EXCERPT_SOURCE_CHARS = 1500;
const LIST_COLUMNS = [
  ...[
    "id",
    "slug",
    "blog_title",
    "blog_date",
  ].map((column) => `blog_posts.${column}`),
  "blog_posts.blog_content",
  ...[
    "blog_thumbnail",
    "blog_thumbnail_alt",
    "hero_image",
    "created_at",
    "updated_at",
  ].map((column) => `blog_posts.${column}`),
  "p.thumb_path AS blog_thumbnail_thumb_path",
  "COALESCE(blog_posts.blog_thumbnail_alt, p.alt) AS blog_thumbnail_effective_alt",
].join(", ");

/**
 * Every blog post — published and draft alike — raw DB column names, for the
 * admin list view. Requires auth at the route level; never exposed on the
 * public list endpoint.
 *
 * Mirrors historiography.model.js:getAllAdmin().
 *
 * @returns {object[]}
 */
function getAllAdmin() {
  return cachedStatement(
    db,
    `SELECT ${ALL_COLUMNS} FROM blog_posts ${PICTURE_JOIN} ORDER BY blog_posts.created_at DESC`,
  ).all();
}

/**
 * Published blog posts for the public site, newest first. Rows hold LIST_COLUMNS
 * only, with a prefix of the plain shadow for the excerpt; the full post
 * is on getDetailBySlug().
 *
 * When `page` and `limit` are provided, returns a paginated response:
 *   { items: [...], total: N, page: N, limit: N, totalPages: N }
 * When they are absent, returns a flat array of the newest MAX_PAGE_LIMIT rows
 * (API-8). The bare call is the one a reader gets with no query, so it must stay bounded.
 *
 * @param {{page?: number, limit?: number}} [filters] Optional page and limit.
 * @returns {object[]|{items: object[], total: number, page: number, limit: number, totalPages: number}}
 */
function getAllPublished(filters = {}) {
  const { page, limit } = filters;
  const itemsSql = `SELECT ${LIST_COLUMNS} FROM blog_posts ${PICTURE_JOIN} WHERE blog_posts.published_draft = 1 ORDER BY blog_posts.created_at DESC`;
  const countSql =
    "SELECT COUNT(*) AS total FROM blog_posts WHERE published_draft = 1";
  return withListExcerpts(pagedOrBoundedList(db, itemsSql, countSql, [], { page, limit }));
}

/**
 * Give each list row its excerpt in place of the body document, for the
 * bare array and the paginated envelope alike.
 *
 * @param {object[]|{items: object[]}} result - The shared helper's answer.
 * @returns {object[]|{items: object[]}}
 */
function withListExcerpts(result) {
  if (Array.isArray(result)) return result.map(withListExcerpt);
  return { ...result, items: result.items.map(withListExcerpt) };
}

/**
 * Swap a list row's body document for its excerpt source: the teaser text
 * without footnote text, cut to LIST_EXCERPT_SOURCE_CHARS.
 *
 * @param {object} row - A list row with the raw `blog_content` document.
 * @returns {object}
 */
function withListExcerpt(row) {
  const { blog_content: body, ...rest } = row;
  const excerptSource = body
    ? plainText(body, "blog_content", { footnotes: false }).slice(0, LIST_EXCERPT_SOURCE_CHARS)
    : null;
  return { ...rest, blog_content_plain: excerptSource };
}

/**
 * Single published blog post by slug, or undefined if not found.
 *
 * @param {string} slug
 * @returns {object|undefined}
 */
function getBySlug(slug) {
  return cachedStatement(
    db,
    `SELECT ${ALL_COLUMNS} FROM blog_posts ${PICTURE_JOIN} WHERE blog_posts.slug = ? AND blog_posts.published_draft = 1`,
  ).get(slug);
}

/**
 * Single blog post by id regardless of publish state — for admin.
 *
 * @param {number} id
 * @returns {object|undefined}
 */
function getById(id) {
  return cachedStatement(
    db,
    `SELECT ${ALL_COLUMNS} FROM blog_posts ${PICTURE_JOIN} WHERE blog_posts.id = ?`,
  ).get(id);
}

/**
 * Insert a new blog post. `data.slug` is treated as a desired base slug and
 * de-duplicated automatically. Returns the created row.
 *
 * @param {object} data
 * @returns {object|undefined}
 */
function create(data) {
  const row = pickWritable(data, WRITABLE_COLUMNS);
  applyRichTextFields(row, data, ["blog_content"]);
  row.slug = generateUniqueSlug(db, "blog_posts", row.slug);
  // An explicit null stays: the editor sends it for "no declaration".
  if (row.ai_uses === undefined) row.ai_uses = DEFAULT_AI_USES;

  const columns = Object.keys(row);
  const placeholders = columns.map((column) => `@${column}`);

  const result = db
    .prepare(
      `INSERT INTO blog_posts (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
    )
    .run(row);

  return getById(result.lastInsertRowid);
}

/**
 * Update an existing blog post. Only writable fields present in `data` are changed.
 * If the slug changes it is re-de-duplicated. Returns the updated row,
 * or undefined if no row has that id.
 *
 * @param {number} id
 * @param {object} data
 * @returns {object|undefined}
 */
function update(id, data) {
  const existing = getById(id);
  if (!existing) return undefined;

  const row = pickWritable(data, WRITABLE_COLUMNS);
  applyRichTextFields(row, data, ["blog_content"], existing);
  if (row.slug !== undefined) {
    row.slug = generateUniqueSlug(db, "blog_posts", row.slug, id);
  }

  runUpdate(db, "blog_posts", row, id);
  return getById(id);
}

/**
 * Delete a blog post by id. Returns true if a row was removed.
 *
 * @param {number} id
 * @returns {boolean}
 */
function remove(id) {
  const result = cachedStatement(
    db,
    "DELETE FROM blog_posts WHERE id = ?",
  ).run(id);
  return result.changes > 0;
}

/**
 * Full detail for public consumption — the base blog post row plus all related
 * breakouts, sources, identifiers, and internal links.
 * Filters to published_draft = 1 at the base level.
 *
 * @param {string} slug
 * @returns {object|undefined}
 */
function getDetailBySlug(slug) {
  const post = getBySlug(slug);
  if (!post) return undefined;
  return assembleDetail(post);
}

/**
 * Full admin detail — the base row regardless of publish state plus all relations.
 * This lets the admin edit form load drafts with their existing breakouts,
 * sources, identifiers, and links exactly as they were last saved.
 *
 * @param {number} id
 * @returns {object|undefined}
 */
function getAdminById(id) {
  const post = getById(id);
  if (!post) return undefined;
  return assembleDetail(post);
}

/**
 * Assemble a detail object from a base blog post row by attaching all related
 * child and junction data. This is the shared assembly logic — both public and
 * admin reads route through here so the shape is always consistent.
 */
function assembleDetail(post) {
  return {
    ...post,
    picture_ai_uses: listAiUses(post.blog_content),
    breakouts: getChildren("blog_breakouts", "blog_post_id", post.id),
    mla_sources: getLinkedMlaSources(
      "blog_post_mla_sources",
      "blog_post_id",
      "citation_order",
      post.id,
    ),
    identifiers: getLinkedIdentifiers(
      "blog_post_identifiers",
      "blog_post_id",
      "citation_order",
      post.id,
    ),
    links_evidence: getLinked(
      "blog_post_links_evidence",
      "source_blog_post_id",
      "sort_order",
      post.id,
    ),
    links_context: getLinked(
      "blog_post_links_context",
      "source_blog_post_id",
      "sort_order",
      post.id,
    ),
  };
}

/**
 * Composite create — inserts the base blog post row and all related child/junction
 * rows inside a single transaction so a partial failure never leaves orphaned
 * related data (JS-2: atomicity).
 *
 * Accepts the same base fields as create() plus optional arrays:
 *   breakouts: [{ title, content }]
 *   mla_source_ids: [id, ...]
 *   identifier_ids: [id, ...]
 *   link_evidence_ids: [id, ...]
 *   link_context_ids: [id, ...]
 *
 * @param {object} data
 * @returns {object|undefined}
 */
function createComposite(data) {
  const writeRelated = db.transaction((data) => {
    // Extract related arrays before pickWritable strips them.
    const breakouts = data.breakouts;
    const mlaSourceIds = data.mla_source_ids;
    const identifierIds = data.identifier_ids;
    const linkEvidenceIds = data.link_evidence_ids;
    const linkContextIds = data.link_context_ids;

    const post = create(data);
    const postId = post.id;

    replaceChildren("blog_breakouts", "blog_post_id", postId, breakouts, [
      "title",
      "content",
    ]);
    replaceLinks(
      "blog_post_mla_sources",
      "blog_post_id",
      "mla_source_id",
      "citation_order",
      postId,
      mlaSourceIds,
    );
    replaceLinks(
      "blog_post_identifiers",
      "blog_post_id",
      "identifier_id",
      "citation_order",
      postId,
      identifierIds,
    );
    replaceLinks(
      "blog_post_links_evidence",
      "source_blog_post_id",
      "target_evidence_id",
      "sort_order",
      postId,
      linkEvidenceIds,
    );
    replaceLinks(
      "blog_post_links_context",
      "source_blog_post_id",
      "target_context_essay_id",
      "sort_order",
      postId,
      linkContextIds,
    );

    return getAdminById(postId);
  });

  return writeRelated(data);
}

/**
 * Composite update — updates the base row and atomically replaces all related
 * child/junction sets inside a single transaction. Accepts the same optional
 * arrays as createComposite.
 *
 * @param {number} id
 * @param {object} data
 * @returns {object|undefined}
 */
function updateComposite(id, data) {
  const existing = getById(id);
  if (!existing) return undefined;

  const writeRelated = db.transaction((data) => {
    // Extract related arrays before pickWritable strips them.
    const breakouts = data.breakouts;
    const mlaSourceIds = data.mla_source_ids;
    const identifierIds = data.identifier_ids;
    const linkEvidenceIds = data.link_evidence_ids;
    const linkContextIds = data.link_context_ids;

    const post = update(id, data);
    if (!post) return undefined;

    // Each child and link set is rewritten only when its key is present:
    // omitted keeps the rows, [] clears them. replaceChildren/replaceLinks
    // delete before they insert, so rewriting on omission would wipe the set.
    // See setup/ARCHITECTURE/essay-records.md, row 5.
    if (breakouts !== undefined) {
      replaceChildren("blog_breakouts", "blog_post_id", id, breakouts, [
        "title",
        "content",
      ]);
    }
    if (mlaSourceIds !== undefined) {
      replaceLinks(
        "blog_post_mla_sources",
        "blog_post_id",
        "mla_source_id",
        "citation_order",
        id,
        mlaSourceIds,
      );
    }
    if (identifierIds !== undefined) {
      replaceLinks(
        "blog_post_identifiers",
        "blog_post_id",
        "identifier_id",
        "citation_order",
        id,
        identifierIds,
      );
    }
    if (linkEvidenceIds !== undefined) {
      replaceLinks(
        "blog_post_links_evidence",
        "source_blog_post_id",
        "target_evidence_id",
        "sort_order",
        id,
        linkEvidenceIds,
      );
    }
    if (linkContextIds !== undefined) {
      replaceLinks(
        "blog_post_links_context",
        "source_blog_post_id",
        "target_context_essay_id",
        "sort_order",
        id,
        linkContextIds,
      );
    }

    return getAdminById(id);
  });

  return writeRelated(data);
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

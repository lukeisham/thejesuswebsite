// Picture registry data access — all SQL for the `pictures` table lives
// here, together with the usage scan that reads every record column and
// body field a picture can be referenced from. Routes, the upload service
// and the picture scripts call these functions; none of them writes SQL
// for the registry (API-1). The scan never reads retained originals or
// plain-text shadows: those are backups and derived text, not usages, and
// counting them would keep a deleted picture alive forever.

const db = require("../config");
const { pickWritable, paginate, cachedStatement } = require("./model-helpers");

// Columns a caller may write. `id` and the timestamps are the database's,
// so a stray field in a request body can never reach them (SQL-3, SQL-4).
const WRITABLE_COLUMNS = [
  "image_path",
  "thumb_path",
  "display_path",
  "width",
  "height",
  "alt",
  "caption",
  "credit",
  "is_decorative",
  "tags",
  "content_hash",
];

const PICTURE_COLUMNS =
  "id, image_path, thumb_path, display_path, width, height, alt, caption, credit, is_decorative, tags, content_hash, created_at, updated_at";

// Dedicated picture columns, one entry per column the scan reads. `alt` and
// `caption` name the per-use columns beside the picture column, where the
// record has them, so registration can backfill the canonical values.
// Table and column names are constants here, never input (SQL-4).
const DEDICATED_SOURCES = [
  { type: "evidence", table: "evidence", title: "title", slug: "slug", fields: [
    { field: "image", alt: "image_alt", caption: "image_caption" },
    { field: "thumbnail_path" },
    { field: "image_display_path" },
  ] },
  { type: "challenges", table: "challenges", title: "challenge_title", slug: "slug", fields: [
    { field: "challenge_picture", alt: "challenge_picture_alt", caption: "challenge_picture_caption" },
  ] },
  { type: "blog-posts", table: "blog_posts", title: "blog_title", slug: "slug", fields: [
    { field: "blog_thumbnail", alt: "blog_thumbnail_alt" },
    { field: "hero_image", alt: "hero_image_alt" },
  ] },
  { type: "news-articles", table: "news_articles", title: "news_article_title", slug: "slug", fields: [
    { field: "news_article_thumbnail", alt: "news_article_thumbnail_alt" },
  ] },
  { type: "essays", table: "context_essays", title: "essay_title", slug: "slug", fields: [
    { field: "essay_thumbnail", alt: "essay_thumbnail_alt" },
  ] },
  { type: "responses", table: "responses", title: "response_title", slug: "slug", fields: [
    { field: "response_thumbnail", alt: "response_thumbnail_alt" },
  ] },
  { type: "historiography", table: "historiography", title: "essay_title", slug: "slug", fields: [
    { field: "historiography_thumbnail", alt: "historiography_thumbnail_alt" },
  ] },
  { type: "site-settings", table: "site_settings", title: "title", slug: null, fields: [
    { field: "og_image" },
  ] },
  { type: "maps", table: "maps", title: "map_name", slug: "map_key", fields: [
    { field: "image_path" },
  ] },
];

// Body fields that can hold a figure, with the format marker beside each.
// A figure is a `[figure]` shortcode in a markdown body and a JSON figure
// node in a document body; the scan reads both shapes during dual-read.
const BODY_SOURCES = [
  { type: "evidence", table: "evidence", title: "title", slug: "slug",
    fields: [{ field: "description", format: "description_format" }] },
  { type: "challenges", table: "challenges", title: "challenge_title", slug: "slug",
    fields: [
      { field: "challenge_body", format: "challenge_body_format" },
      { field: "challenge_summary", format: "challenge_summary_format" },
    ] },
  { type: "responses", table: "responses", title: "response_title", slug: "slug",
    fields: [{ field: "response_content", format: "response_content_format" }] },
  { type: "essays", table: "context_essays", title: "essay_title", slug: "slug",
    fields: [{ field: "essay_content", format: "essay_content_format" }] },
  { type: "blog-posts", table: "blog_posts", title: "blog_title", slug: "slug",
    fields: [{ field: "blog_content", format: "blog_content_format" }] },
  { type: "historiography", table: "historiography", title: "essay_title", slug: "slug",
    fields: [{ field: "essay_content", format: "essay_content_format" }] },
];

const SORTS = {
  newest: "created_at DESC, id DESC",
  oldest: "created_at ASC, id ASC",
  name: "image_path ASC, id ASC",
};

const FILTERS = [
  "all",
  "used",
  "unused",
  "missing-alt",
  "missing-caption",
  "missing-credit",
];

/** Normalised tags: trimmed, lowercased, de-duplicated, comma-separated. */
function normalizeTags(tags) {
  if (tags === null || tags === undefined) return null;
  const list = Array.isArray(tags) ? tags : String(tags).split(",");
  const seen = new Set();
  for (const tag of list) {
    const clean = String(tag).trim().toLowerCase();
    if (clean) seen.add(clean);
  }
  return seen.size ? [...seen].join(",") : null;
}

function writableRow(data) {
  const row = pickWritable(data || {}, WRITABLE_COLUMNS);
  if ("tags" in row) row.tags = normalizeTags(row.tags);
  if ("is_decorative" in row) row.is_decorative = row.is_decorative ? 1 : 0;
  return row;
}

function escapeLike(text) {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * One page of the registry for the Pictures grid.
 *
 * `filter` is one of `all`, `used`, `unused`, `missing-alt`,
 * `missing-caption` or `missing-credit`; `contentType` narrows to pictures
 * used by that record type; `search` matches path, alt, caption, credit
 * and tags; `tag` matches one whole tag; `sort` is `newest`, `oldest` or
 * `name`. Unknown filter or sort values fall back to `all` and `newest`,
 * because the route validates them before the model (API-4).
 *
 * @param {{page?: number, limit?: number, search?: string, filter?: string,
 *   sort?: string, tag?: string, contentType?: string, database?: object}} [options]
 *   `database` is a test and script seam; routes use the configured one.
 * @returns {{items: object[], total: number, page: number, limit: number, totalPages: number}}
 */
function listPictures(options = {}) {
  const database = options.database || db;
  const conditions = [];
  const params = [];

  const search = typeof options.search === "string" ? options.search.trim() : "";
  if (search) {
    const like = `%${escapeLike(search)}%`;
    conditions.push(
      "(image_path LIKE ? ESCAPE '\\' OR alt LIKE ? ESCAPE '\\' OR caption LIKE ? ESCAPE '\\'" +
        " OR credit LIKE ? ESCAPE '\\' OR tags LIKE ? ESCAPE '\\')",
    );
    params.push(like, like, like, like, like);
  }

  const tag = typeof options.tag === "string" ? options.tag.trim().toLowerCase() : "";
  if (tag) {
    conditions.push("(',' || COALESCE(tags, '') || ',') LIKE ? ESCAPE '\\'");
    params.push(`%,${escapeLike(tag)},%`);
  }

  const filter = FILTERS.includes(options.filter) ? options.filter : "all";
  if (filter === "missing-alt") {
    conditions.push("is_decorative = 0 AND (alt IS NULL OR trim(alt) = '')");
  } else if (filter === "missing-caption") {
    conditions.push("(caption IS NULL OR trim(caption) = '')");
  } else if (filter === "missing-credit") {
    conditions.push("(credit IS NULL OR trim(credit) = '')");
  }

  // The usage filter and the record-type narrowing combine: unused
  // means used by nothing at all, and a content type then narrows that
  // set further rather than redefining it.
  if (filter === "used" || filter === "unused") {
    // One JSON parameter keeps the SQL text fixed however many ids match,
    // so the statement cache stays bounded (SQL-1).
    conditions.push(
      filter === "unused"
        ? "id NOT IN (SELECT value FROM json_each(?))"
        : "id IN (SELECT value FROM json_each(?))",
    );
    params.push(JSON.stringify(usedPictureIds(null, database)));
  }
  if (options.contentType) {
    conditions.push("id IN (SELECT value FROM json_each(?))");
    params.push(JSON.stringify(usedPictureIds(options.contentType, database)));
  }

  const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
  const order = SORTS[options.sort] || SORTS.newest;
  return paginate(
    database,
    `SELECT ${PICTURE_COLUMNS} FROM pictures${where} ORDER BY ${order}`,
    `SELECT COUNT(*) AS total FROM pictures${where}`,
    params,
    { page: options.page ?? 1, limit: options.limit ?? 60 },
  );
}

/**
 * @param {number} id
 * @returns {object|undefined} The registry row, or undefined.
 */
function getPicture(id, database = db) {
  return cachedStatement(
    database,
    `SELECT ${PICTURE_COLUMNS} FROM pictures WHERE id = ? LIMIT 1`,
  ).get(id);
}

/**
 * The earliest registry row holding `path` as its main, thumbnail or
 * display copy, so a reference to a derivative still finds its picture.
 *
 * @param {string} path - A stored picture path.
 * @returns {object|undefined}
 */
function findPictureByPath(path, database = db) {
  return cachedStatement(
    database,
    `SELECT ${PICTURE_COLUMNS} FROM pictures
     WHERE image_path = ? OR thumb_path = ? OR display_path = ?
     ORDER BY id ASC LIMIT 1`,
  ).get(path, path, path);
}

/**
 * The earliest registry row for a content hash: the row a repeat upload
 * deduplicates to. Duplicates stay registered, so this never assumes one.
 *
 * @param {string} contentHash
 * @returns {object|undefined}
 */
function findPictureByHash(contentHash, database = db) {
  return cachedStatement(
    database,
    `SELECT ${PICTURE_COLUMNS} FROM pictures WHERE content_hash = ? ORDER BY id ASC LIMIT 1`,
  ).get(contentHash);
}

/**
 * Insert one registry row and return it.
 *
 * @param {object} data - Writable picture columns; `image_path` is required.
 * @returns {object} The created row.
 */
function createPicture(data, database = db) {
  const row = writableRow(data);
  const columns = Object.keys(row);
  const placeholders = columns.map((column) => `@${column}`);
  const result = database
    .prepare(
      `INSERT INTO pictures (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
    )
    .run(row);
  return getPicture(result.lastInsertRowid, database);
}

/**
 * Update writable columns of one registry row.
 *
 * @param {number} id
 * @param {object} data - Writable picture columns to change.
 * @returns {object|undefined} The updated row, or undefined if there is none.
 */
function updatePicture(id, data, database = db) {
  const row = writableRow(data);
  const columns = Object.keys(row);
  if (!columns.length) return getPicture(id, database);
  const assignments = columns.map((column) => `${column} = @${column}`);
  const result = database
    .prepare(
      `UPDATE pictures SET ${assignments.join(", ")}, updated_at = datetime('now') WHERE id = @id`,
    )
    .run({ ...row, id });
  return result.changes ? getPicture(id, database) : undefined;
}

/**
 * Delete one registry row. The caller checks usages first and removes the
 * files after; this function touches no file.
 *
 * @param {number} id
 * @returns {boolean} True when a row was deleted.
 */
function deletePicture(id, database = db) {
  const result = database.prepare("DELETE FROM pictures WHERE id = ?").run(id);
  return result.changes > 0;
}

// ── Usage scan ────────────────────────────────────────────────────────────────

const FIGURE_SHORTCODE = /\[figure\s+([^\]]*)\]/g;
const FIGURE_ATTRIBUTE = /(\w+)="([^"]*)"/g;

/** Figure references in one markdown body, plus any malformed shortcode. */
function shortcodeFigures(text) {
  const figures = [];
  let malformed = false;
  for (const match of text.matchAll(FIGURE_SHORTCODE)) {
    const attrs = {};
    for (const attr of match[1].matchAll(FIGURE_ATTRIBUTE)) {
      attrs[attr[1]] = attr[2];
    }
    if (!attrs.src) {
      malformed = true;
      continue;
    }
    figures.push({
      path: attrs.src,
      picture_id: null,
      alt: attrs.alt ?? null,
      caption: attrs.caption ?? null,
      credit: attrs.credit ?? null,
    });
  }
  // A `[figure` the pattern cannot close is a reference the scan cannot
  // read, so it blocks a delete rather than passing as no usage.
  const opens = (text.match(/\[figure\b/g) || []).length;
  if (opens > figures.length + (malformed ? 1 : 0)) malformed = true;
  return { figures, malformed };
}

/** Figure nodes anywhere inside one parsed rich-text document. */
function documentFigures(node, figures = []) {
  if (Array.isArray(node)) {
    for (const item of node) documentFigures(item, figures);
  } else if (node && typeof node === "object") {
    if (node.type === "figure" && typeof node.src === "string") {
      figures.push({
        path: node.src,
        picture_id: Number.isInteger(node.pictureId) ? node.pictureId : null,
        alt: node.alt ?? null,
        caption: node.caption ?? null,
        credit: node.credit ?? null,
      });
    }
    for (const value of Object.values(node)) documentFigures(value, figures);
  }
  return figures;
}

/**
 * Figure references in one body, read in the format the row declares and
 * in the other shape too, so dual-read rows are never under-counted.
 * `unreadable` is true when the declared format cannot be read at all.
 */
function bodyFigures(text, format) {
  if (typeof text !== "string" || !text) return { figures: [], unreadable: false };
  const { figures, malformed } = shortcodeFigures(text);
  let unreadable = malformed;
  if (format === "document") {
    try {
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.blocks)) unreadable = true;
      else figures.push(...documentFigures(parsed.blocks));
    } catch {
      unreadable = true;
    }
  } else if (format !== "markdown") {
    unreadable = true;
  }
  return { figures, unreadable };
}

function recordType(source, row) {
  if (source.table === "challenges" && row.academic_popular) {
    return `${row.academic_popular}-challenges`;
  }
  return source.type;
}

/** Every picture reference in every record, in one query per source table. */
function scanUsages(database = db) {
  const usages = [];

  for (const source of DEDICATED_SOURCES) {
    const columns = ["id", `${source.title} AS title`];
    if (source.slug) columns.push(`${source.slug} AS slug`);
    if (source.table === "challenges") columns.push("academic_popular");
    for (const { field, alt, caption } of source.fields) {
      columns.push(field);
      if (alt) columns.push(alt);
      if (caption) columns.push(caption);
    }
    const rows = database
      .prepare(`SELECT ${[...new Set(columns)].join(", ")} FROM ${source.table}`)
      .all();
    for (const row of rows) {
      for (const { field, alt, caption } of source.fields) {
        const path = row[field];
        if (typeof path !== "string" || !path.trim()) continue;
        usages.push({
          record_type: recordType(source, row),
          record_id: row.id,
          title: row.title ?? null,
          slug: row.slug ?? null,
          field,
          path,
          picture_id: null,
          alt: alt ? row[alt] ?? null : null,
          caption: caption ? row[caption] ?? null : null,
          credit: null,
        });
      }
    }
  }

  for (const source of BODY_SOURCES) {
    const columns = ["id", `${source.title} AS title`, `${source.slug} AS slug`];
    if (source.table === "challenges") columns.push("academic_popular");
    for (const { field, format } of source.fields) columns.push(field, format);
    const rows = database
      .prepare(`SELECT ${[...new Set(columns)].join(", ")} FROM ${source.table}`)
      .all();
    for (const row of rows) {
      for (const { field, format } of source.fields) {
        const { figures, unreadable } = bodyFigures(row[field], row[format]);
        for (const figure of figures) {
          usages.push({
            record_type: recordType(source, row),
            record_id: row.id,
            title: row.title ?? null,
            slug: row.slug ?? null,
            field,
            ...figure,
          });
        }
        if (unreadable) {
          usages.push({
            record_type: recordType(source, row),
            record_id: row.id,
            title: row.title ?? null,
            slug: row.slug ?? null,
            field,
            path: null,
            picture_id: null,
            alt: null,
            caption: null,
            credit: null,
            unreadable: true,
          });
        }
      }
    }
  }

  return usages;
}

/** Registry ids the scan shows as used, optionally by one record type. */
function usedPictureIds(contentType, database = db) {
  const pictures = database
    .prepare("SELECT id, image_path, thumb_path, display_path FROM pictures")
    .all();
  const byPath = new Map();
  for (const picture of pictures) {
    for (const path of [picture.image_path, picture.thumb_path, picture.display_path]) {
      if (path && !byPath.has(path)) byPath.set(path, picture.id);
    }
  }
  const used = new Set();
  for (const usage of scanUsages(database)) {
    if (contentType && usage.record_type !== contentType) continue;
    if (usage.picture_id) used.add(usage.picture_id);
    const id = usage.path ? byPath.get(usage.path) : undefined;
    if (id) used.add(id);
  }
  return [...used];
}

/**
 * Where a picture is used.
 *
 * With no argument, every usage in every record: the linter's whole-site
 * view. With a registry row, an id or a path, only that picture's usages,
 * matching its main and derivative paths and any figure node carrying its
 * id. A body the scan cannot read comes back as a usage with
 * `unreadable: true` and no path, because it might hold the picture: a
 * delete or orphan cleanup that sees one must stop, not proceed.
 *
 * @param {object|number|string} [picture] - Registry row, id or stored path.
 * @returns {Array<{record_type: string, record_id: number, title: string|null,
 *   slug: string|null, field: string, path: string|null,
 *   picture_id: number|null, alt: string|null, caption: string|null,
 *   credit: string|null, unreadable?: boolean}>}
 */
function listPictureUsages(picture, database = db) {
  const usages = scanUsages(database);
  if (picture === undefined || picture === null) return usages;

  const row =
    typeof picture === "object"
      ? picture
      : typeof picture === "number"
        ? getPicture(picture, database)
        : findPictureByPath(picture, database);
  const paths = new Set(
    row
      ? [row.image_path, row.thumb_path, row.display_path].filter(Boolean)
      : [picture],
  );
  const id = row ? row.id : null;
  return usages.filter(
    (usage) =>
      usage.unreadable ||
      (usage.path && paths.has(usage.path)) ||
      (id !== null && usage.picture_id === id),
  );
}

module.exports = {
  listPictures,
  getPicture,
  findPictureByPath,
  findPictureByHash,
  createPicture,
  updatePicture,
  deletePicture,
  listPictureUsages,
};

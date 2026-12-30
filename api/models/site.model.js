// Archaeological site data access — all SQL for `archaeological_sites` lives here.
// routes/sites.js and routes/publish.js call it. publish.js needs `update` to
// accept published_draft, or publishing a site has no effect. The public reads
// must keep their published_draft filters (API-5).

const db = require("../config");
const { getLinkedIdentifiers, replaceLinks } = require("./relations/junctions");
const { numberSql, saveNumber, readNumber } = require("./relations/linked-number");
const {
  pickWritable,
  generateUniqueSlug,
  runUpdate,
  pagedOrBoundedList,
  cachedStatement,
} = require("./model-helpers");

// The description is plain text, so no plain-text shadow column is needed.
const WRITABLE_COLUMNS = [
  "slug", "title", "description", "modern_name", "latitude", "longitude",
  "excavation_dates", "excavators", "main_finds",
  "image", "image_alt", "evidence_id", "published_draft",
  "location", "country", "periods", "find_types", "website_url",
];

// The values a site can hold. admin/assets/js/admin-sites.js offers them and
// frontend/assets/js/sites.js filters by them, so the three lists must match.
const COUNTRIES = ["Israel", "Jordan", "Lebanon", "Egypt"];
const PERIODS = ["bronze-age", "iron-age", "persian", "hellenistic", "early-roman", "late-roman", "byzantine"];
const FIND_TYPES = ["manuscripts", "inscriptions", "artefacts", "buildings"];

// Named columns, not SELECT * (SQL-9). A new column in database/schema.sql
// reaches a response only after it is added here.
const ALL_COLUMNS = ["id", ...WRITABLE_COLUMNS, "created_at", "updated_at"]
  .map((column) => `s.${column}`)
  .join(", ") +
  `, ${numberSql("site", "pleiades_number", "s.id")}` +
  ", p.thumb_path AS image_thumb_path, COALESCE(s.image_alt, p.alt) AS image_effective_alt, p.credit AS image_credit";
const FROM = "FROM archaeological_sites s LEFT JOIN pictures p ON p.image_path = s.image";

// One query for every listed site (SQL-9); unpublished identifiers stay hidden.
function withNumbers(sites) {
  if (!sites.length) return sites;
  const rows = db.prepare(
    `SELECT si.site_id, i.iaa_number, i.mega_jordan_number, i.eamena_number, i.external_url
     FROM site_identifiers si JOIN identifiers i ON i.id = si.identifier_id
     WHERE i.published_draft = 1 AND si.site_id IN (${sites.map(() => "?").join(", ")})
     ORDER BY si.site_id, si.citation_order`,
  ).all(...sites.map((site) => site.id));
  // A plain loop: package.json allows Node versions that lack Map.groupBy.
  const bySite = new Map(sites.map((site) => [site.id, []]));
  for (const { site_id, ...identifier } of rows) bySite.get(site_id).push(identifier);
  return sites.map((site) => ({
    ...site,
    identifiers: bySite.get(site.id),
  }));
}

/**
 * Published sites by title. Flat and capped with no page or limit, else paged (API-8).
 *
 * @param {{page?: number|string, limit?: number|string}} [filters]
 * @returns {object[]|{items: object[], total: number, page: number, limit: number, totalPages: number}}
 */
function getAllPublished(filters = {}) {
  const { page, limit } = filters;
  const list = pagedOrBoundedList(
    db,
    `SELECT s.id, s.slug, s.title, s.modern_name, s.image, p.thumb_path AS image_thumb_path,
       s.location, s.country, s.periods, s.find_types, ${numberSql("site", "pleiades_number", "s.id")}, s.website_url ${FROM}
     WHERE s.published_draft = 1 ORDER BY s.title COLLATE NOCASE, s.id`,
    "SELECT COUNT(*) AS total FROM archaeological_sites WHERE published_draft = 1",
    [],
    { page, limit },
  );
  return Array.isArray(list) ? withNumbers(list) : { ...list, items: withNumbers(list.items) };
}

/**
 * The published sites that have coordinates, for the public maps (map.model.js).
 *
 * @returns {Array<{id: number, slug: string, title: string, location: ?string, modern_name: ?string, latitude: number, longitude: number}>}
 */
function getPlacedSites() {
  return cachedStatement(db, `
    SELECT id, slug, title, location, modern_name, latitude, longitude
    FROM archaeological_sites
    WHERE published_draft = 1 AND latitude IS NOT NULL AND longitude IS NOT NULL
    ORDER BY title COLLATE NOCASE, id
    LIMIT 1000
  `).all();
}

/** @returns {object[]} Every site, drafts included, for signed-in routes only. */
function getAllAdmin() {
  return cachedStatement(db, `SELECT ${ALL_COLUMNS} ${FROM} ORDER BY s.title COLLATE NOCASE, s.id`).all();
}

/**
 * @param {number} id
 * @returns {object|undefined} The stored row, without its links.
 */
function getById(id) {
  return cachedStatement(db, `SELECT ${ALL_COLUMNS} ${FROM} WHERE s.id = ?`).get(id);
}

function identifiersFor(id) {
  return getLinkedIdentifiers("site_identifiers", "site_id", "citation_order", id);
}

/**
 * @param {number} id
 * @returns {object|undefined} A site in any state with all its identifier links.
 */
function getAdminById(id) {
  const site = getById(id);
  return site && { ...site, identifiers: identifiersFor(id) };
}

/**
 * A published site with its published identifiers and place record only.
 *
 * @param {string} slug
 * @returns {object|undefined}
 */
function getBySlug(slug) {
  const site = cachedStatement(db, `SELECT ${ALL_COLUMNS} ${FROM} WHERE s.slug = ? AND s.published_draft = 1`).get(slug);
  if (!site) return undefined;
  const place = cachedStatement(db, "SELECT slug, title FROM evidence WHERE id = ? AND published_draft = 1").get(site.evidence_id);
  return {
    ...site,
    place: place ?? null,
    identifiers: identifiersFor(site.id).filter((identifier) => identifier.published_draft === 1),
  };
}

/**
 * @param {number} id - An evidence id.
 * @returns {boolean} True when it names a place record.
 */
function isPlaceRecord(id) {
  return Boolean(cachedStatement(db, "SELECT 1 FROM evidence WHERE id = ? AND gospel_category = 'places'").get(id));
}

/**
 * @param {number[]} ids
 * @returns {boolean} True when every id names an identifier.
 */
function identifiersExist(ids) {
  const find = cachedStatement(db, "SELECT 1 FROM identifiers WHERE id = ?");
  return ids.every((id) => find.get(id));
}

// Identifier links are rewritten only when identifier_ids is sent: omitted
// keeps them, [] clears them.
function saveLinks(id, data) {
  const stored = readNumber("site", id, "pleiades_number");
  if (data.identifier_ids !== undefined) {
    replaceLinks("site_identifiers", "site_id", "identifier_id", "citation_order", id, [...new Set(data.identifier_ids)]);
  }
  // After the links: rewriting them drops the row that holds the number.
  saveNumber("site", id, "pleiades_number", data.pleiades_number !== undefined ? data.pleiades_number : stored);
}

/**
 * @param {object} data - Validated body; a taken slug gets a number suffix.
 * @returns {object} The stored site with its identifiers.
 */
const create = db.transaction((data) => {
  const row = pickWritable(data, WRITABLE_COLUMNS);
  row.slug = generateUniqueSlug(db, "archaeological_sites", row.slug);
  const columns = Object.keys(row);
  const { lastInsertRowid } = db
    .prepare(`INSERT INTO archaeological_sites (${columns.join(", ")}) VALUES (${columns.map((c) => `@${c}`).join(", ")})`)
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
  if (row.slug !== undefined) row.slug = generateUniqueSlug(db, "archaeological_sites", row.slug, id);
  runUpdate(db, "archaeological_sites", row, id);
  saveLinks(id, data);
  return getAdminById(id);
});

/**
 * @param {number} id
 * @returns {boolean} True when a row was removed.
 */
function remove(id) {
  return db.prepare("DELETE FROM archaeological_sites WHERE id = ?").run(id).changes > 0;
}

module.exports = {
  COUNTRIES, PERIODS, FIND_TYPES,
  getAllPublished, getPlacedSites, getAllAdmin, getById, getAdminById, getBySlug,
  isPlaceRecord, identifiersExist, create, update, remove,
};

// Reads the published IDs on the site and what they belong to, for
// routes/id-index.js: a page of all of them, or the ones equal to one value. An ID is a number on an `identifiers` row. A record's own
// code is hidden from every public read, so it is never one.

const db = require("../config");
const { IDENTIFIER_KINDS } = require("../lib/record-identifiers");
const { CONTENT_PAGES } = require("../config/content-pages");

const PAGE_SIZE = 1000;

// Kinds that no `identifiers` record field offers, so IDENTIFIER_KINDS lacks them.
const OTHER_KINDS = [
  { column: "manuscript_number", label: "Manuscript" },
  { column: "manuscript_ga_number", label: "Gregory-Aland" },
];
const ALL_KINDS = [...IDENTIFIER_KINDS, ...OTHER_KINDS];

// Every value put into the SQL below is a literal of this file, of
// IDENTIFIER_KINDS or of CONTENT_PAGES, never request input (SQL-4).
const pagePath = (type) => `'${CONTENT_PAGES[type].urlPattern}'`;

// One entry for each record type that links to `identifiers` rows. `path` is an
// SQL expression, because both challenge types share one table.
const LINKED_RECORDS = [
  { junction: "evidence_identifiers", key: "evidence_id", table: "evidence", type: "'Evidence'", path: pagePath("evidence") },
  { junction: "context_essay_identifiers", key: "context_essay_id", table: "context_essays", title: "essay_title", type: "'Essay'", path: pagePath("essays") },
  { junction: "response_identifiers", key: "response_id", table: "responses", title: "response_title", type: "'Response'", path: pagePath("responses") },
  { junction: "historiography_identifiers", key: "historiography_id", table: "historiography", title: "essay_title", type: "'Historiography'", path: pagePath("historiography") },
  { junction: "blog_post_identifiers", key: "blog_post_id", table: "blog_posts", title: "blog_title", type: "'Blog post'", path: pagePath("blog-posts") },
  {
    junction: "challenge_identifiers", key: "challenge_id", table: "challenges", title: "challenge_title", type: "'Challenge'",
    path: `CASE r.academic_popular WHEN 'popular' THEN ${pagePath("popular-challenges")} ELSE ${pagePath("academic-challenges")} END`,
  },
  { junction: "witness_identifiers", key: "witness_id", table: "witnesses", type: "'Witness'", path: pagePath("witnesses") },
  { junction: "apologetic_identifiers", key: "apologetic_id", table: "apologetics", type: "'Apologetics'", path: pagePath("apologetics") },
  { junction: "world_event_identifiers", key: "world_event_id", table: "world_events", type: "'World event'", path: pagePath("world-events") },
  { junction: "timeline_data_identifiers", key: "timeline_data_id", table: "timeline_data", type: "'Timeline data'", path: pagePath("timeline-data") },
  { junction: "site_identifiers", key: "site_id", table: "archaeological_sites", type: "'Site'", path: pagePath("sites") },
];

// Columns of an `identifiers` row that say what its number stands for.
const NAME_COLUMNS = [
  "title", "manuscript_title", "isbn_book_title", "source_title", "individual", "pleiades_name", "event_name",
];
const rowName = `COALESCE(${NAME_COLUMNS.map((column) => `NULLIF(i.${column}, '')`).join(", ")})`;

const identifierValues = ALL_KINDS.map(
  ({ column }) =>
    `SELECT '${column}' AS kind, TRIM(i.${column}) AS value, i.id AS identifier_id, ${rowName} AS name, i.external_url
     FROM identifiers i WHERE i.published_draft = 1 AND TRIM(COALESCE(i.${column}, '')) <> ''`,
).join(" UNION ALL ");

// Every branch gives: kind, value, name, external_url, link_type, link_title, link_path.
const BRANCHES = [
  // The number alone, so that one linked to nothing is still listed.
  `SELECT kind, value, name, external_url, NULL, NULL, NULL FROM numbers`,
  ...LINKED_RECORDS.map(
    ({ junction, key, table, title = "title", type, path }) =>
      `SELECT n.kind, n.value, n.name, n.external_url, ${type}, r.${title}, ${path} || r.slug
       FROM numbers n JOIN ${junction} j ON j.identifier_id = n.identifier_id
       JOIN ${table} r ON r.id = j.${key} WHERE r.published_draft = 1`,
  ),
  `SELECT kind, value, name, external_url, 'Manuscript entry', name,
          '/resources/manuscripts.html#manuscript-' || identifier_id
   FROM numbers WHERE kind IN ('manuscript_number', 'manuscript_ga_number')`,
  // Map labels have no publish state and no page of their own.
  `SELECT n.kind, n.value, n.name, n.external_url, 'Map label', l.popular_name, '/resources/map-labels.html'
   FROM numbers n JOIN map_label_identifiers j ON j.identifier_id = n.identifier_id
   JOIN map_labels l ON l.id = j.map_label_id`,
];

const ENTRIES = `WITH numbers AS (${identifierValues}),
  entries (kind, value, name, external_url, link_type, link_title, link_path) AS (${BRANCHES.join(" UNION ALL ")})`;

let statements;
function prepare() {
  statements ??= {
    count: db.prepare(`${ENTRIES} SELECT COUNT(*) AS total FROM (SELECT DISTINCT kind, value FROM entries)`),
    page: db.prepare(`${ENTRIES},
      chosen AS (SELECT DISTINCT kind, value FROM entries ORDER BY kind, value LIMIT ? OFFSET ?)
      SELECT e.kind, e.value, e.name, e.external_url, e.link_type, e.link_title, e.link_path FROM entries e JOIN chosen c ON c.kind = e.kind AND c.value = e.value
      ORDER BY e.kind, e.value, e.link_type, e.link_title`),
    // Bounded (API-8): one number is cited by far fewer records than this.
    lookup: db.prepare(`${ENTRIES} SELECT kind, value, name, external_url, link_type, link_title, link_path FROM entries
      WHERE value = ? COLLATE NOCASE ORDER BY kind, value, link_type, link_title LIMIT 500`),
  };
  return statements;
}

/**
 * One page of the published IDs, one item for each kind and value.
 *
 * @param {number} [page] - From 1.
 * @returns {{items: Array<{kind: string, label: string, value: string, names: string[], externalUrl: string|null,
 *   links: Array<{type: string, title: string|null, path: string}>}>, total: number, page: number, totalPages: number}}
 */
function getIdIndex(page = 1) {
  const { count, page: select } = prepare();
  const { total } = count.get();
  const items = toItems(select.all(PAGE_SIZE, (page - 1) * PAGE_SIZE));
  return { items, total, page, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/**
 * The published IDs equal to `value`, ignoring case. One number can be in two
 * registers, so there can be more than one item.
 *
 * @param {string} value - A whole ID.
 * @returns {ReturnType<typeof getIdIndex>["items"]}
 */
function lookupId(value) {
  return toItems(prepare().lookup.all(value));
}

// One item for each kind and value of the joined rows.
function toItems(rows) {
  const items = new Map();
  for (const row of rows) {
    const key = `${row.kind}\n${row.value}`;
    const item = items.get(key) ?? {
      kind: row.kind,
      label: ALL_KINDS.find((kind) => kind.column === row.kind).label,
      value: row.value,
      names: [],
      externalUrl: null,
      links: [],
    };
    items.set(key, item);
    if (row.name && !item.names.includes(row.name)) item.names.push(row.name);
    item.externalUrl ??= row.external_url;
    const linked = item.links.some((link) => link.path === row.link_path && link.title === row.link_title);
    if (row.link_path && !linked) item.links.push({ type: row.link_type, title: row.link_title, path: row.link_path });
  }
  // Map labels, sites and witnesses often keep their name on the record only,
  // so an unnamed number takes the titles of what links to it.
  for (const item of items.values()) {
    if (!item.names.length) item.names = [...new Set(item.links.map((link) => link.title).filter(Boolean))];
  }
  return [...items.values()];
}

module.exports = { getIdIndex, lookupId, ALL_KINDS };

// SQL for the `record_saves` table. services/record-saves.js writes it and
// routes/record-saves.js lists it.

const db = require("../config");

// One entry for each type that the middleware records: where its rows live and
// what to call one in the list. The list joins on these, so a deleted record
// drops out without a delete hook. These are constants, never input (SQL-4).
const challenge = { from: "challenges t", title: "t.challenge_title" };
const SOURCES = {
  evidence: { from: "evidence t", title: "t.title" },
  essays: { from: "context_essays t", title: "t.essay_title" },
  responses: { from: "responses t", title: "t.response_title" },
  historiography: { from: "historiography t", title: "t.essay_title" },
  "blog-posts": { from: "blog_posts t", title: "t.blog_title" },
  "news-articles": { from: "news_articles t", title: "t.news_article_title" },
  wikipedia: { from: "wikipedia_articles t", title: "t.wikipedia_article_title" },
  "popular-challenges": challenge,
  "academic-challenges": challenge,
  collections: { from: "collections t", title: "t.title" },
  sites: { from: "archaeological_sites t", title: "t.title" },
  witnesses: { from: "witnesses t", title: "t.title" },
  apologetics: { from: "apologetics t", title: "t.title" },
  "world-events": { from: "world_events t", title: "t.title" },
  "timeline-data": { from: "timeline_data t", title: "t.title" },
  identifiers: {
    from: "identifiers t",
    title: "COALESCE(t.title, t.source_title, t.isbn_book_title, t.event_name, t.individual, t.manuscript_title)",
  },
  sources: {
    from: "mla_sources t",
    title: "COALESCE(t.mla_book_title, t.mla_journal_article_title, t.mla_website_title)",
  },
  resources: { from: "resources t", title: "t.resource_title" },
  manuscripts: {
    from: "identifiers t",
    title: "COALESCE(t.manuscript_title, t.manuscript_number)",
  },
  maps: { from: "maps t", title: "t.map_name" },
  "map-labels": { from: "map_labels t", title: "t.popular_name" },
  "map-pins": {
    from: "place_pins t JOIN evidence a ON a.id = t.evidence_id",
    title: "a.title",
    key: "t.evidence_id",
  },
  "arbor-edges": {
    from: "arbor_edges t JOIN evidence a ON a.id = t.source_id JOIN evidence b ON b.id = t.target_id",
    title: "a.title || ' → ' || b.title",
  },
  // A node is addressed by its evidence id, not by its own id.
  "arbor-nodes": {
    from: "arbor_nodes t JOIN evidence a ON a.id = t.evidence_id",
    title: "a.title",
    key: "t.evidence_id",
  },
  "site-settings": { from: "site_settings t", title: "'Site settings'" },
  // footnote_notes can give a deleted id to a new note (no AUTOINCREMENT), so
  // the new note must not keep the creator stored for the old one.
  "footnote-notes": { from: "footnote_notes t", title: "substr(t.text, 1, 80)", reusesIds: true },
  pictures: { from: "pictures t", title: "COALESCE(t.alt, t.caption, t.image_path)" },
};

const LIST_SQL = `${Object.entries(SOURCES)
  .map(
    ([type, { from, title, key = "t.id" }]) =>
      `SELECT r.record_type, r.record_id, ${title} AS title, r.created_by, r.updated_by, r.updated_at
       FROM ${from} JOIN record_saves r ON r.record_type = '${type}' AND r.record_id = ${key}`,
  )
  .join(" UNION ALL ")} ORDER BY updated_at DESC, record_type, record_id DESC LIMIT ?`;

/**
 * Store who saved a record. The creator is kept from the first save that had
 * one, except when a type that reuses ids creates a record.
 *
 * @param {{ type: string, id: number, handle: string, isNew: boolean }} save
 * @returns {void}
 */
function record({ type, id, handle, isNew }) {
  const creator = isNew && SOURCES[type]?.reusesIds ? "created_by = excluded.created_by, " : "";
  db.prepare(
    `INSERT INTO record_saves (record_type, record_id, created_by, updated_by)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (record_type, record_id)
     DO UPDATE SET ${creator}updated_by = excluded.updated_by, updated_at = datetime('now')`,
  ).run(type, id, isNew ? handle : null, handle);
}

/**
 * @param {number} limit
 * @returns {Array<{ record_type: string, record_id: number, title: string|null, created_by: string|null, updated_by: string, updated_at: string }>}
 *   Saved records that still exist, newest save first.
 */
function listRecent(limit) {
  return db.prepare(LIST_SQL).all(limit);
}

module.exports = { record, listRecent };

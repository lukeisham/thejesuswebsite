// All-content data access — surfaces every row across every content entity
// (published and draft) for the admin dashboard content viewer. Read-only:
// editing and publishing happen through each entity's own model.
// No HTTP concerns in this file: no req, no res, no status codes.

const db = require('../config');
const { fuzzyMatch } = require('../lib/fuzzy');

// Every content entity the viewer should list. `type` matches the URL slug used
// by the matching route and by /publish.
//
// Wikipedia articles and news articles are left out on purpose. The challenges
// table gives two types, split on academic_popular, because /publish takes the
// two names. Resources have no slug, so their rows carry `list_key`. A resource
// made from an evidence record is left out: the resources_evidence_sync trigger
// keeps its title and state equal to the record's, so it only repeats it.
const CONTENT_ENTITIES = [
    { type: 'evidence',            table: 'evidence',       title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'essays',              table: 'context_essays', title: 'essay_title',         hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'responses',           table: 'responses',      title: 'response_title',      hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'historiography',      table: 'historiography', title: 'essay_title',         hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'blog-posts',          table: 'blog_posts',     title: 'blog_title',          hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'collections',         table: 'collections',    title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'sites',               table: 'archaeological_sites', title: 'title',         hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'witnesses',           table: 'witnesses',      title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'apologetics',         table: 'apologetics',    title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'world-events',        table: 'world_events',   title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'resources',           table: 'resources',      title: 'resource_title',      hasSlug: false, hasUpdated: false, hasListKey: true,  filter: 'evidence_id IS NULL' },
    { type: 'popular-challenges',  table: 'challenges',     title: 'challenge_title',     hasSlug: true,  hasUpdated: false, hasListKey: false, filter: "academic_popular = 'popular'" },
    { type: 'academic-challenges', table: 'challenges',     title: 'challenge_title',     hasSlug: true,  hasUpdated: false, hasListKey: false, filter: "academic_popular = 'academic'" },
];

/** All rows for one entity, normalised to a common shape for the dashboard viewer. */
function getContentFor(entity) {
    const slug = entity.hasSlug ? 'slug' : 'NULL AS slug';
    const updated = entity.hasUpdated ? 'updated_at' : 'NULL AS updated_at';
    const listKey = entity.hasListKey ? 'list_key' : 'NULL AS list_key';

    const where = entity.filter ? `WHERE ${entity.filter}` : '';
    const sql = `
        SELECT id, ${slug}, ${entity.title} AS title, '${entity.type}' AS type,
               published_draft, ${updated}, ${listKey}
        FROM ${entity.table}
        ${where}
    `;
    return db.prepare(sql).all();
}

/**
 * Every content record across every entity, most-recently-updated first.
 * Includes both published and draft rows (no published_draft filter).
 * `search` narrows by title: as typed, ignoring case, or with `mode` "fuzzy"
 * also forgiving typos.
 */
function getAllContent({ search, mode } = {}) {
    const wanted = typeof search === 'string' ? search.trim().toLowerCase() : '';
    const matches = (title) =>
        mode === 'fuzzy' ? fuzzyMatch(title, wanted) : String(title ?? '').toLowerCase().includes(wanted);
    return CONTENT_ENTITIES
        .flatMap(getContentFor)
        .filter((row) => !wanted || matches(row.title))
        .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
}

module.exports = { getAllContent, CONTENT_ENTITIES };

// All-content data access — surfaces every row across every content entity
// (published and draft) for the admin dashboard content viewer. Read-only:
// editing and publishing happen through each entity's own model.
// No HTTP concerns in this file: no req, no res, no status codes.

const db = require('../config');
const { fuzzyMatch } = require('../lib/fuzzy');
const { IDENTIFIER_KINDS } = require('../lib/record-identifiers');

// The `identifiers` columns a search term can name. The manuscript ones are
// added because IDENTIFIER_KINDS holds only what a record form offers. All are
// literals, so they are safe as SQL columns (SQL-4).
const ID_COLUMNS = [
    ...IDENTIFIER_KINDS.map(({ column }) => column),
    'manuscript_number', 'manuscript_ga_number', 'manuscript_csntm_id', 'manuscript_dss_id',
];

// Every content entity the viewer should list. `type` matches the URL slug used
// by the matching route and by /publish.
//
// Wikipedia articles and news articles are left out on purpose. The challenges
// table gives two types, split on academic_popular, because /publish takes the
// two names. Resources have no slug, so their rows carry `list_key`. A resource
// made from an evidence record is left out: the resources_evidence_sync trigger
// keeps its title and state equal to the record's, so it only repeats it.
//
// `link` names the `<link>_identifiers` table of a type that cites identifiers,
// and `code` the column of a record's own unique code.
const CONTENT_ENTITIES = [
    { type: 'evidence',            table: 'evidence',       title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false, link: 'evidence' },
    { type: 'essays',              table: 'context_essays', title: 'essay_title',         hasSlug: true,  hasUpdated: true,  hasListKey: false, link: 'context_essay' },
    { type: 'responses',           table: 'responses',      title: 'response_title',      hasSlug: true,  hasUpdated: true,  hasListKey: false, link: 'response' },
    { type: 'historiography',      table: 'historiography', title: 'essay_title',         hasSlug: true,  hasUpdated: true,  hasListKey: false, link: 'historiography' },
    { type: 'blog-posts',          table: 'blog_posts',     title: 'blog_title',          hasSlug: true,  hasUpdated: true,  hasListKey: false, link: 'blog_post' },
    { type: 'collections',         table: 'collections',    title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false },
    { type: 'sites',               table: 'archaeological_sites', title: 'title',         hasSlug: true,  hasUpdated: true,  hasListKey: false, link: 'site' },
    { type: 'witnesses',           table: 'witnesses',      title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false, link: 'witness', code: 'witness_code' },
    { type: 'apologetics',         table: 'apologetics',    title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false, link: 'apologetic', code: 'code' },
    { type: 'world-events',        table: 'world_events',   title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false, link: 'world_event', code: 'code' },
    { type: 'timeline-data',       table: 'timeline_data',  title: 'title',               hasSlug: true,  hasUpdated: true,  hasListKey: false, link: 'timeline_data', code: 'td_code' },
    { type: 'resources',           table: 'resources',      title: 'resource_title',      hasSlug: false, hasUpdated: false, hasListKey: true,  filter: 'evidence_id IS NULL' },
    { type: 'popular-challenges',  table: 'challenges',     title: 'challenge_title',     hasSlug: true,  hasUpdated: false, hasListKey: false, filter: "academic_popular = 'popular'", link: 'challenge' },
    { type: 'academic-challenges', table: 'challenges',     title: 'challenge_title',     hasSlug: true,  hasUpdated: false, hasListKey: false, filter: "academic_popular = 'academic'", link: 'challenge' },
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

const idStatements = new Map();

// The ids of one type's records that carry `wanted` (lower case) as their own
// code or as a number on a linked identifier. Drafts count: this is the admin.
function idsMatching(entity, wanted) {
    const queries = [];
    if (entity.code) queries.push(`SELECT id FROM ${entity.table} WHERE lower(${entity.code}) = @wanted`);
    if (entity.link) {
        const values = ID_COLUMNS.map((column) => `lower(trim(i.${column}))`).join(', ');
        queries.push(`SELECT j.${entity.link}_id AS id FROM ${entity.link}_identifiers j
                      JOIN identifiers i ON i.id = j.identifier_id WHERE @wanted IN (${values})`);
    }
    if (!queries.length) return new Set();
    if (!idStatements.has(entity.type)) idStatements.set(entity.type, db.prepare(queries.join(' UNION ')));
    return new Set(idStatements.get(entity.type).all({ wanted }).map((row) => row.id));
}

/**
 * Every content record across every entity, most-recently-updated first.
 * Includes both published and draft rows (no published_draft filter).
 * `search` narrows by title (as typed, ignoring case, or with `mode` "fuzzy"
 * also forgiving typos) or by a whole unique ID, which is never fuzzy.
 */
function getAllContent({ search, mode } = {}) {
    const wanted = typeof search === 'string' ? search.trim().toLowerCase() : '';
    const matches = (title) =>
        mode === 'fuzzy' ? fuzzyMatch(title, wanted) : String(title ?? '').toLowerCase().includes(wanted);
    return CONTENT_ENTITIES
        .flatMap((entity) => {
            const rows = getContentFor(entity);
            if (!wanted) return rows;
            const byId = idsMatching(entity, wanted);
            return rows.filter((row) => byId.has(row.id) || matches(row.title));
        })
        .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
}

module.exports = { getAllContent, CONTENT_ENTITIES };

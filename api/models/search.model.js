// Search data access — full-text queries over the FTS5 virtual tables.
// schema.sql defines one FTS index per searchable entity; this file turns a raw
// user query into ranked, published results joined back to their source rows.
// No HTTP concerns in this file: no req, no res, no status codes.

const db = require("../config");
const { words, typoDistance } = require("../lib/fuzzy");

// Which entities are searchable and how to join an FTS hit back to a public row.
// `fts` is the virtual table; `table` the content table it mirrors. Body
// text is indexed through its plain-text shadow (`plainColumn`, where the
// type has one), so a snippet can never carry document JSON;
// schema.sql defines the indexes that way. `thumbnailColumn` is
// the column holding the registered picture's main path; the result
// thumbnail is the registry thumbnail derivative where one exists,
// otherwise the stored path itself (a GIF has no derivative, and an
// unregistered picture has no registry row). Evidence keeps its own
// thumbnail derivative column, named by `thumbnailFallbackColumn`, between
// the registry derivative and the main path. Historiography has no FTS
// index and no search result type, so it has no entry here.
const SEARCHABLE = {
  evidence: {
    fts: "evidence_fts",
    table: "evidence",
    titleColumn: "title",
    plainColumn: "description_plain",
    thumbnailColumn: "image",
    thumbnailFallbackColumn: "thumbnail_path",
  },
  responses: {
    fts: "responses_fts",
    table: "responses",
    titleColumn: "response_title",
    plainColumn: "response_content_plain",
    thumbnailColumn: "response_thumbnail",
  },
  essays: {
    fts: "context_essays_fts",
    table: "context_essays",
    titleColumn: "essay_title",
    plainColumn: "essay_content_plain",
    thumbnailColumn: "essay_thumbnail",
  },
  sites: {
    fts: "archaeological_sites_fts",
    table: "archaeological_sites",
    titleColumn: "title",
    thumbnailColumn: "image",
  },
  witnesses: {
    fts: "witnesses_fts",
    table: "witnesses",
    titleColumn: "title",
    plainColumn: "description_plain",
    thumbnailColumn: "image",
  },
  apologetics: {
    fts: "apologetics_fts",
    table: "apologetics",
    titleColumn: "title",
    plainColumn: "description_plain",
    thumbnailColumn: "image",
  },
  "world-events": {
    fts: "world_events_fts",
    table: "world_events",
    titleColumn: "title",
    plainColumn: "description_plain",
    thumbnailColumn: "image",
  },
  blog: {
    fts: "blog_posts_fts",
    table: "blog_posts",
    titleColumn: "blog_title",
    plainColumn: "blog_content_plain",
    thumbnailColumn: "blog_thumbnail",
  },
  news: {
    fts: "news_articles_fts",
    table: "news_articles",
    titleColumn: "news_article_title",
    thumbnailColumn: "news_article_thumbnail",
  },
  "bible-verses": {
    fts: "resources_fts",
    table: "resources",
    titleColumn: "resource_title",
    slugColumn: "list_key",
    extraWhere: "source.list_key IN ('ot-verses', 'ot-predictions') AND source.in_holding_pen = 0 AND source.item_type = 'item'",
  },
};

// Columns that only evidence has, so a search with one of them returns evidence.
// Each is a column name in SQL (SQL-4). frontend/assets/js/search.js sends them.
const EVIDENCE_FILTERS = ["gospel_category", "map_location", "timeline_era"];

/**
 * Build a safe FTS5 MATCH expression from raw user input.
 *
 * FTS5 treats bare punctuation and words like AND/OR/NOT/* as query operators,
 * so unsanitised input can throw a syntax error (JS-2: never let user input
 * break the query). All output tokens are wrapped in double quotes to neutralise
 * that risk.
 *
 * Parsing rules:
 * - "double-quoted phrases" become exact FTS5 phrase tokens (adjacency and
 *   order enforced) — e.g. `"jesus christ"`.
 * - Unquoted whitespace-separated words become quoted prefix tokens so
 *   partial words match — e.g. `"resur"*`.
 * - Interior double quotes are stripped from all token content.
 * - An unbalanced trailing quote is treated as if closed at end of input.
 * - Returns `{ match, tokens, ftsTokens }`; `match` is `""` when the query
 *   reduces to nothing.
 */
function toMatchExpression(rawQuery) {
  const input = String(rawQuery).trim();
  if (!input) return { match: "", tokens: [], ftsTokens: [] };

  // Unbalanced trailing quote — treat as if closed at end of input.
  const quoteCount = (input.match(/(?<!\\)"/g) || []).length;
  const adjusted = quoteCount % 2 !== 0 ? input + '"' : input;

  const tokens = [];
  // Extract quoted phrases first, then bare words — order matters so a phrase is not split into words.
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(adjusted)) !== null) {
    if (m[1] !== undefined) {
      // Quoted phrase — strip interior quotes, keep as exact phrase.
      const phrase = m[1].replace(/"/g, "").trim();
      if (phrase) tokens.push({ type: "phrase", text: phrase });
    } else if (m[2] !== undefined) {
      // Bare word — strip interior quotes, keep as prefix match.
      const word = m[2].replace(/"/g, "").trim();
      if (word) tokens.push({ type: "word", text: word });
    }
  }

  if (tokens.length === 0) return { match: "", tokens, ftsTokens: [] };

  const ftsTokens = tokens.map(
    (t) =>
      t.type === "phrase"
        ? `"${t.text}"` // exact phrase: adjacency + order enforced
        : `"${t.text}"*`, // prefix match: partial words match
  );

  return { match: ftsTokens.join(" "), tokens, ftsTokens };
}

// Caps on one fuzzy query, so a long public query cannot multiply the work.
const MAX_FUZZY_WORDS = 8;
const MAX_NEAR_TERMS = 30;

// The words one index holds. The vocabulary table lives in the temp schema, so
// it needs no migration. Its terms only widen the query and are never returned,
// so words from drafts do not leak: the published filter still applies.
function indexTerms(fts) {
  db.prepare(
    `CREATE VIRTUAL TABLE IF NOT EXISTS temp.${fts}_vocab USING fts5vocab(main, ${fts}, row)`,
  ).run();
  return db.prepare(`SELECT term FROM temp.${fts}_vocab`).pluck().all();
}

// One OR group for each typed word: the word as a prefix, then the index terms
// that are a typo away, closest first. Quoted phrases stay exact.
function fuzzyGroups(tokens, terms) {
  let fuzzed = 0;
  return tokens.map((token) => {
    if (token.type === "phrase") return `"${token.text}"`;
    const alternatives = [`"${token.text}"*`];
    const [word, ...rest] = words(token.text);
    if (word && rest.length === 0 && fuzzed < MAX_FUZZY_WORDS) {
      fuzzed += 1;
      const near = [];
      for (const term of terms) {
        const distance = typoDistance(word, term);
        if (distance !== null && !term.startsWith(word)) near.push({ term, distance });
      }
      near.sort((a, b) => a.distance - b.distance);
      alternatives.push(...near.slice(0, MAX_NEAR_TERMS).map(({ term }) => `"${term}"`));
    }
    return `(${alternatives.join(" OR ")})`;
  });
}

/**
 * Search one entity type. Returns published rows with a highlighted snippet.
 * With `fuzzy`, rows that match as typed stay first and near misses follow.
 */
function searchOne(type, rawQuery, limit = 25, fuzzy = false, filters = {}) {
  if (!Object.hasOwn(SEARCHABLE, type)) return [];
  const config = SEARCHABLE[type];

  const { match, tokens, ftsTokens } = toMatchExpression(rawQuery);
  if (!match) return [];

  const slugColumn = config.slugColumn || "slug";
  const extraWhere = config.extraWhere ? `AND ${config.extraWhere}` : "";
  const filterKeys = type === "evidence" ? EVIDENCE_FILTERS.filter((key) => filters[key]) : [];
  const filterWhere = filterKeys.map((key) => `AND source.${key} = ?`).join(" ");
  const filterValues = filterKeys.map((key) => filters[key]);
  const thumbnailSelect = config.thumbnailColumn
    ? `COALESCE(p.thumb_path, ${
        config.thumbnailFallbackColumn
          ? `source.${config.thumbnailFallbackColumn}, `
          : ""
      }source.${config.thumbnailColumn}) AS thumbnail`
    : "NULL AS thumbnail";
  const pictureJoin = config.thumbnailColumn
    ? `LEFT JOIN pictures p ON p.image_path = source.${config.thumbnailColumn}`
    : "";

  const sql = `
        SELECT source.id, source.${slugColumn} AS slug, source.${config.titleColumn} AS title, '${type}' AS result_type,
               snippet(${config.fts}, -1, '<mark>', '</mark>', '…', 12) AS snippet,
               ${thumbnailSelect}
        FROM ${config.fts}
        JOIN ${config.table} AS source ON source.id = ${config.fts}.rowid
        ${pictureJoin}
        WHERE ${config.fts} MATCH ?
          AND source.published_draft = 1
          ${extraWhere}
          ${filterWhere}
        ORDER BY rank
        LIMIT ?
    `;

  const stmt = db.prepare(sql);
  const run = (expression) => stmt.all(expression, ...filterValues, limit);
  let results = run(match);
  let alternatives = ftsTokens;

  if (fuzzy) {
    alternatives = fuzzyGroups(tokens, indexTerms(config.fts));
    const found = new Set(results.map((row) => row.id));
    const near = run(alternatives.join(" AND ")).filter((row) => !found.has(row.id));
    results = results.concat(near).slice(0, limit);
  }

  // OR fallback: when strict (AND) returns nothing and the query has 2+ tokens,
  // re-run with OR so near-miss queries surface partial matches instead of
  // "no results". Quoted phrase tokens stay intact — exact phrases stay exact.
  if (results.length === 0 && alternatives.length >= 2) {
    results = run(alternatives.join(" OR "));
  }

  return results;
}

/**
 * Search every entity type and merge the results. When `type` is supplied and
 * valid, only that entity is searched. An evidence filter leaves evidence only.
 */
function search(rawQuery, type = null, limit = 25, fuzzy = false, filters = {}) {
  if (EVIDENCE_FILTERS.some((key) => filters[key])) {
    if (type && type !== "evidence") return [];
    return searchOne("evidence", rawQuery, limit, fuzzy, filters);
  }
  if (type) return searchOne(type, rawQuery, limit, fuzzy);
  return Object.keys(SEARCHABLE).flatMap((entity) =>
    searchOne(entity, rawQuery, limit, fuzzy),
  );
}

module.exports = { search, searchOne, SEARCHABLE, EVIDENCE_FILTERS };

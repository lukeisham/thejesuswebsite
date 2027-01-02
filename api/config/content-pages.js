// content-pages.js — single source of truth for publishable content types.
//
// Every entry maps a URL-friendly type key to its template, output directory,
// public URL pattern, and DB columns. services/page-generator.js,
// services/page-sync.js and scripts/regenerate-pages.js read it.
// scripts/generate-sitemap.js keeps its own list, so a URL changed here must
// change there too. Each entry also names its rich-text body fields — body
// column and `<field>_plain` shadow — in `bodyFields`, so page generation
// and any sitemap-adjacent reader take the same map; the sitemap itself
// stays slug and date only.
// Meta descriptions read the plain shadow (`descriptionColumn`), never a
// body that may hold a JSON document.
//
// Adding a new content type, in this order: a migration and database/schema.sql;
// a model; a route mounted in api/server.js (behind publicReadLimit or
// requireAuth) and added to the MODELS map in routes/publish.js; an entry here;
// the admin pages; the public index page, [slug].html template and page script;
// an MCP tool only if AI agents query it; model and route tests. No SQL in a
// route, and no fetch in a page script. The key
// is also the API path that the generated page head preloads
// (setup/ARCHITECTURE/publishing.md).

const path = require("path");

const FRONTEND_DIR = path.resolve(__dirname, "..", "..", "frontend");

/**
 * @typedef {Object} ContentPageConfig
 * @property {string} type          - URL-friendly type key (matches publish route)
 * @property {string} templatePath  - Absolute path to [slug].html template
 * @property {string} outputDir     - Absolute path to directory for generated files
 * @property {string} urlPattern    - Public URL prefix (e.g. "/evidence/")
 * @property {string} table         - Database table name
 * @property {string} slugColumn    - Column for the slug
 * @property {string} titleColumn   - Column for the page title
 * @property {string|null} descriptionColumn - Plain-text column for the meta description (null if none)
 * @property {Array<{field: string, plainColumn: string}>} bodyFields - Rich-text body fields; empty when the type has no body
 * @property {string|null} imageColumn - Column for OG image (null if none). The value may be a relative path such as `/uploads/...`; the generator makes it absolute.
 * @property {string} sectionLabel  - Human-readable section name for <title> suffix
 * @property {string} jsonLdType    - Schema.org type for JSON-LD
 * @property {string|null} dateColumn - Column for datePublished (null if none)
 * @property {string[]} reservedSlugs - Names a record cannot take, because the folder
 *   already holds that page. A tracked page added to an output folder belongs here
 * @property {string} [extraWhere] - SQL appended to the row query; a literal, never user input (SQL-4)
 * @property {string} [preloadImageColumn] - Column of the page's primary picture, preloaded in the head. The
 *   row also needs image_width and image_display_path, and the page script must draw the same srcset
 * @property {BreadcrumbTrail|null} breadcrumbTrail - The crumbs between Home and the record that the page
 *   shows, or a function of the row that returns them; null when the page shows no trail. The generator
 *   writes them as the page's BreadcrumbList, so they must match the template or page script
 *   (setup/ARCHITECTURE/publishing.md row 16)
 */

/**
 * @typedef {Array<{name: string, path: string}> | ((row: Object) => Array<{name: string, path: string}>)} BreadcrumbTrail
 */

const RESERVED_SLUGS = ["index", "[slug]"];

// The list page that holds each kind of witness, as LISTS in
// frontend/assets/js/record-detail.js draws it in the trail.
const WITNESS_LISTS = {
  internal: { name: "Internal Witnesses", path: "/resources/internal-witnesses.html" },
  external: { name: "External Witnesses", path: "/resources/external-witnesses.html" },
};

/** @type {Record<string, ContentPageConfig>} */
const CONTENT_PAGES = {
  evidence: {
    type: "evidence",
    reservedSlugs: [...RESERVED_SLUGS, "arbor", "list", "search", "site-map", "sites"],
    templatePath: path.join(FRONTEND_DIR, "evidence", "[slug].html"),
    outputDir: path.join(FRONTEND_DIR, "evidence"),
    urlPattern: "/evidence/",
    table: "evidence",
    slugColumn: "slug",
    titleColumn: "title",
    descriptionColumn: "description_plain",
    imageColumn: "image",
    preloadImageColumn: "image",
    sectionLabel: "Evidence",
    jsonLdType: "CreativeWork",
    breadcrumbTrail: [{ name: "Evidence", path: "/evidence/" }],
    dateColumn: "created_at",
    bodyFields: [{ field: "description", plainColumn: "description_plain" }],
  },
  sites: {
    type: "sites",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(FRONTEND_DIR, "evidence", "sites", "[slug].html"),
    outputDir: path.join(FRONTEND_DIR, "evidence", "sites"),
    urlPattern: "/evidence/sites/",
    table: "archaeological_sites",
    slugColumn: "slug",
    titleColumn: "title",
    descriptionColumn: "description",
    imageColumn: "image",
    sectionLabel: "Archaeological Sites",
    jsonLdType: "Place",
    breadcrumbTrail: [
      { name: "Resources", path: "/resources/" },
      { name: "Sites", path: "/resources/sites.html" },
    ],
    dateColumn: null,
    bodyFields: [],
  },
  witnesses: {
    type: "witnesses",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(FRONTEND_DIR, "resources", "witnesses", "[slug].html"),
    outputDir: path.join(FRONTEND_DIR, "resources", "witnesses"),
    urlPattern: "/resources/witnesses/",
    table: "witnesses",
    slugColumn: "slug",
    titleColumn: "title",
    descriptionColumn: "description_plain",
    imageColumn: "image",
    sectionLabel: "Witnesses",
    jsonLdType: "CreativeWork",
    breadcrumbTrail: (row) => [
      { name: "Resources", path: "/resources/" },
      WITNESS_LISTS[row.witness_type],
    ],
    dateColumn: null,
    bodyFields: [{ field: "description", plainColumn: "description_plain" }],
  },
  "timeline-data": {
    type: "timeline-data",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(FRONTEND_DIR, "resources", "timeline-data", "[slug].html"),
    outputDir: path.join(FRONTEND_DIR, "resources", "timeline-data"),
    urlPattern: "/resources/timeline-data/",
    table: "timeline_data",
    slugColumn: "slug",
    titleColumn: "title",
    descriptionColumn: "description_plain",
    imageColumn: null,
    sectionLabel: "Timeline Data",
    jsonLdType: "CreativeWork",
    // There is no list page of timeline data, so the trail stops at Resources.
    breadcrumbTrail: [{ name: "Resources", path: "/resources/" }],
    dateColumn: null,
    bodyFields: [{ field: "description", plainColumn: "description_plain" }],
  },
  apologetics: {
    type: "apologetics",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(FRONTEND_DIR, "resources", "apologetics", "[slug].html"),
    outputDir: path.join(FRONTEND_DIR, "resources", "apologetics"),
    urlPattern: "/resources/apologetics/",
    table: "apologetics",
    slugColumn: "slug",
    titleColumn: "title",
    descriptionColumn: "description_plain",
    imageColumn: "image",
    sectionLabel: "Apologetics",
    jsonLdType: "CreativeWork",
    breadcrumbTrail: [
      { name: "Resources", path: "/resources/" },
      { name: "Apologetics", path: "/resources/apologetics.html" },
    ],
    dateColumn: null,
    bodyFields: [{ field: "description", plainColumn: "description_plain" }],
  },
  "world-events": {
    type: "world-events",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(FRONTEND_DIR, "resources", "world-events", "[slug].html"),
    outputDir: path.join(FRONTEND_DIR, "resources", "world-events"),
    urlPattern: "/resources/world-events/",
    table: "world_events",
    slugColumn: "slug",
    titleColumn: "title",
    descriptionColumn: "description_plain",
    imageColumn: "image",
    sectionLabel: "World Events",
    jsonLdType: "CreativeWork",
    breadcrumbTrail: [
      { name: "Resources", path: "/resources/" },
      { name: "World Events", path: "/resources/world-events.html" },
    ],
    dateColumn: null,
    bodyFields: [{ field: "description", plainColumn: "description_plain" }],
  },
  essays: {
    type: "essays",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(FRONTEND_DIR, "contextual-essays", "[slug].html"),
    outputDir: path.join(FRONTEND_DIR, "contextual-essays"),
    urlPattern: "/contextual-essays/",
    table: "context_essays",
    slugColumn: "slug",
    titleColumn: "essay_title",
    descriptionColumn: null,
    imageColumn: "essay_thumbnail",
    sectionLabel: "Contextual Essays",
    jsonLdType: "ScholarlyArticle",
    breadcrumbTrail: [{ name: "Contextual Essays", path: "/contextual-essays/" }],
    dateColumn: "created_at",
    bodyFields: [{ field: "essay_content", plainColumn: "essay_content_plain" }],
  },
  responses: {
    type: "responses",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(FRONTEND_DIR, "debate", "responses", "[slug].html"),
    outputDir: path.join(FRONTEND_DIR, "debate", "responses"),
    urlPattern: "/debate/responses/",
    table: "responses",
    slugColumn: "slug",
    titleColumn: "response_title",
    descriptionColumn: null,
    imageColumn: "response_thumbnail",
    sectionLabel: "Response",
    jsonLdType: "ScholarlyArticle",
    breadcrumbTrail: [
      { name: "Debate", path: "/debate/" },
      { name: "Responses", path: "/debate/responses/" },
    ],
    dateColumn: "created_at",
    bodyFields: [{ field: "response_content", plainColumn: "response_content_plain" }],
  },
  historiography: {
    type: "historiography",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(
      FRONTEND_DIR,
      "debate",
      "historiography",
      "[slug].html",
    ),
    outputDir: path.join(FRONTEND_DIR, "debate", "historiography"),
    urlPattern: "/debate/historiography/",
    table: "historiography",
    slugColumn: "slug",
    titleColumn: "essay_title",
    descriptionColumn: null,
    imageColumn: "historiography_thumbnail",
    sectionLabel: "Historiography",
    jsonLdType: "ScholarlyArticle",
    breadcrumbTrail: [{ name: "Historiography", path: "/debate/historiography/" }],
    dateColumn: "created_at",
    bodyFields: [{ field: "essay_content", plainColumn: "essay_content_plain" }],
  },
  "blog-posts": {
    type: "blog-posts",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(
      FRONTEND_DIR,
      "news-and-blog",
      "blog",
      "[slug].html",
    ),
    outputDir: path.join(FRONTEND_DIR, "news-and-blog", "blog"),
    urlPattern: "/news-and-blog/blog/",
    table: "blog_posts",
    slugColumn: "slug",
    titleColumn: "blog_title",
    descriptionColumn: null,
    imageColumn: "blog_thumbnail",
    sectionLabel: "Blog",
    jsonLdType: "BlogPosting",
    breadcrumbTrail: [{ name: "News & Blog", path: "/news-and-blog/" }],
    dateColumn: "created_at",
    bodyFields: [{ field: "blog_content", plainColumn: "blog_content_plain" }],
  },
  "news-articles": {
    type: "news-articles",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(
      FRONTEND_DIR,
      "news-and-blog",
      "news",
      "[slug].html",
    ),
    outputDir: path.join(FRONTEND_DIR, "news-and-blog", "news"),
    urlPattern: "/news-and-blog/news/",
    table: "news_articles",
    slugColumn: "slug",
    titleColumn: "news_article_title",
    descriptionColumn: null,
    imageColumn: "news_article_thumbnail",
    sectionLabel: "News",
    jsonLdType: "NewsArticle",
    breadcrumbTrail: null,
    dateColumn: null,
    bodyFields: [],
  },
  collections: {
    type: "collections",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(FRONTEND_DIR, "collections", "[slug].html"),
    outputDir: path.join(FRONTEND_DIR, "collections"),
    urlPattern: "/collections/",
    table: "collections",
    slugColumn: "slug",
    titleColumn: "title",
    // The description can hold a [video] line, which a meta tag would show as text.
    descriptionColumn: null,
    imageColumn: null,
    sectionLabel: "Collections",
    jsonLdType: "CollectionPage",
    breadcrumbTrail: [{ name: "Collections", path: "/collections/" }],
    dateColumn: "created_at",
    bodyFields: [{ field: "description", plainColumn: "description_plain" }],
  },
  "popular-challenges": {
    type: "popular-challenges",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(
      FRONTEND_DIR,
      "debate",
      "popular-challenges",
      "[slug].html",
    ),
    outputDir: path.join(FRONTEND_DIR, "debate", "popular-challenges"),
    urlPattern: "/debate/popular-challenges/",
    table: "challenges",
    slugColumn: "slug",
    titleColumn: "challenge_title",
    descriptionColumn: "challenge_summary_plain",
    imageColumn: "challenge_picture",
    sectionLabel: "Popular Challenge",
    jsonLdType: "Article",
    breadcrumbTrail: [
      { name: "Debate", path: "/debate/" },
      { name: "Popular Challenges", path: "/debate/popular-challenges.html" },
    ],
    dateColumn: null,
    // Both challenge types share one table.
    extraWhere: "AND academic_popular = 'popular'",
    bodyFields: [{ field: "challenge_body", plainColumn: "challenge_body_plain" }, { field: "challenge_summary", plainColumn: "challenge_summary_plain" }],
  },
  "academic-challenges": {
    type: "academic-challenges",
    reservedSlugs: RESERVED_SLUGS,
    templatePath: path.join(
      FRONTEND_DIR,
      "debate",
      "academic-challenges",
      "[slug].html",
    ),
    outputDir: path.join(FRONTEND_DIR, "debate", "academic-challenges"),
    urlPattern: "/debate/academic-challenges/",
    table: "challenges",
    slugColumn: "slug",
    titleColumn: "challenge_title",
    descriptionColumn: "challenge_summary_plain",
    imageColumn: "challenge_picture",
    sectionLabel: "Academic Challenge",
    jsonLdType: "Article",
    breadcrumbTrail: [
      { name: "Debate", path: "/debate/" },
      { name: "Academic Challenges", path: "/debate/academic-challenges.html" },
    ],
    dateColumn: null,
    extraWhere: "AND academic_popular = 'academic'",
    bodyFields: [{ field: "challenge_body", plainColumn: "challenge_body_plain" }, { field: "challenge_summary", plainColumn: "challenge_summary_plain" }],
  },
};

module.exports = { CONTENT_PAGES };

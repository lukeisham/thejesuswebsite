// content-pages.js — single source of truth for publishable content types.
//
// Every entry maps a URL-friendly type key to its template, output directory,
// public URL pattern, and DB columns. services/page-generator.js,
// services/page-sync.js and scripts/regenerate-pages.js read it.
// scripts/generate-sitemap.js keeps its own list, so a URL changed here must
// change there too.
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
 * @property {string|null} descriptionColumn - Column for meta description (null if none)
 * @property {string|null} imageColumn - Column for OG image (null if none). The value may be a relative path such as `/uploads/...`; the generator makes it absolute.
 * @property {string} sectionLabel  - Human-readable section name for <title> suffix
 * @property {string} jsonLdType    - Schema.org type for JSON-LD
 * @property {string|null} dateColumn - Column for datePublished (null if none)
 * @property {string[]} reservedSlugs - Names a record cannot take, because the folder
 *   already holds that page. A tracked page added to an output folder belongs here
 * @property {string} [extraWhere] - SQL appended to the row query; a literal, never user input (SQL-4)
 * @property {string} [preloadImageColumn] - Column of the page's primary picture, preloaded in the head. The
 *   row also needs image_width and image_display_path, and the page script must draw the same srcset
 */

const RESERVED_SLUGS = ["index", "[slug]"];

/** @type {Record<string, ContentPageConfig>} */
const CONTENT_PAGES = {
  evidence: {
    type: "evidence",
    reservedSlugs: [...RESERVED_SLUGS, "arbor", "search"],
    templatePath: path.join(FRONTEND_DIR, "evidence", "[slug].html"),
    outputDir: path.join(FRONTEND_DIR, "evidence"),
    urlPattern: "/evidence/",
    table: "evidence",
    slugColumn: "slug",
    titleColumn: "title",
    descriptionColumn: "description",
    imageColumn: "image",
    preloadImageColumn: "image",
    sectionLabel: "Evidence",
    jsonLdType: "CreativeWork",
    dateColumn: "created_at",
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
    imageColumn: null,
    sectionLabel: "Contextual Essays",
    jsonLdType: "ScholarlyArticle",
    dateColumn: "created_at",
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
    imageColumn: null,
    sectionLabel: "Response",
    jsonLdType: "ScholarlyArticle",
    dateColumn: "created_at",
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
    imageColumn: null,
    sectionLabel: "Historiography",
    jsonLdType: "ScholarlyArticle",
    dateColumn: "created_at",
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
    dateColumn: "created_at",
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
    imageColumn: null,
    sectionLabel: "News",
    jsonLdType: "NewsArticle",
    dateColumn: null,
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
    dateColumn: "created_at",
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
    descriptionColumn: "challenge_summary",
    imageColumn: null,
    sectionLabel: "Popular Challenge",
    jsonLdType: "Article",
    dateColumn: null,
    // Both challenge types share one table.
    extraWhere: "AND academic_popular = 'popular'",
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
    descriptionColumn: "challenge_summary",
    imageColumn: null,
    sectionLabel: "Academic Challenge",
    jsonLdType: "Article",
    dateColumn: null,
    extraWhere: "AND academic_popular = 'academic'",
  },
};

module.exports = { CONTENT_PAGES };

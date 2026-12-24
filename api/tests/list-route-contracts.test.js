// List-route response-shape contract tests — uses node:test + node:assert.
//
// The page scripts read each list as a bare array and use the field names below.
// If a route returns an envelope, or a raw database column name, its page
// crashes or shows blank cards, and no other test sees it.
//
// For every public GET list route mounted in api/server.js this suite asserts:
// (1) it returns HTTP 200 with a bare array body, and (2) when
// the array is non-empty, items carry the fields their real frontend
// consumer reads, so a DB-column-name vs frontend-field-name drift like
// challenge_title/title fails loudly here instead of at runtime in the
// browser (JS-2).
//
// Follows the app-mounting + in-memory-DB conventions from
// analytics-route.test.js (Module-cache override of ../config) and
// tests/helpers/db.js (createTestDb: full schema + folded-in migrations).

const { test, describe, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

// A rich-text body fixture: one paragraph holding the given text.
const doc = (text) => ({
  version: 1,
  blocks: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const express = require("express");
const http = require("http");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

// ── In-memory test database, installed in place of ../config ───────────────

const testDb = createTestDb();

const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

// ── Route table ─────────────────────────────────────────────────────────────
//
// Every public GET list route mounted in api/server.js. `search`, `timeline`,
// `arbor`, and `sources` are deliberately excluded: they aren't flat published
// content lists (search returns ranked results grouped by type, timeline
// groups by era, arbor returns a node/edge tree, sources is admin-only via
// requireAuth) so a bare-array contract doesn't apply to them.
const ROUTES = [
  { mount: "/evidence", file: "../routes/evidence" },
  { mount: "/essays", file: "../routes/essays" },
  { mount: "/popular-challenges", file: "../routes/popular-challenges" },
  { mount: "/academic-challenges", file: "../routes/academic-challenges" },
  { mount: "/historiography", file: "../routes/historiography" },
  { mount: "/responses", file: "../routes/responses" },
  { mount: "/blog-posts", file: "../routes/blog-posts" },
  { mount: "/news-articles", file: "../routes/news-articles" },
  { mount: "/collections", file: "../routes/collections" },
  { mount: "/resources", file: "../routes/resources" },
  { mount: "/identifiers", file: "../routes/identifiers" },
  { mount: "/wikipedia", file: "../routes/wikipedia" },
];

// Every route whose model now accepts optional page/limit pagination
// (API-8). Maps mount
// to the exact request path exercising that opt-in — /resources only accepts
// page/limit on its ?list_key= branch, so
// its entry supplies a list_key alongside page/limit.
const PAGINATION_TEST_PATHS = {
  "/evidence": "/evidence?page=1&limit=1",
  "/essays": "/essays?page=1&limit=1",
  "/popular-challenges": "/popular-challenges?page=1&limit=1",
  "/academic-challenges": "/academic-challenges?page=1&limit=1",
  "/historiography": "/historiography?page=1&limit=1",
  "/responses": "/responses?page=1&limit=1",
  "/blog-posts": "/blog-posts?page=1&limit=1",
  "/news-articles": "/news-articles?page=1&limit=1",
  "/collections": "/collections?page=1&limit=1",
  "/resources": "/resources?list_key=parables&page=1&limit=1",
  "/identifiers": "/identifiers?page=1&limit=1",
  "/wikipedia": "/wikipedia?page=1&limit=1",
};

// ── Per-route field manifests ───────────────────────────────────────────────
//
// The fields each route's real frontend consumer reads off list items. Built
// by reading the consumer source directly (not by re-deriving from the DB
// schema), so a DB-column-name vs frontend-field-name mismatch is caught here
// exactly like it would break the page.
const FIELD_MANIFESTS = {
  // frontend/assets/js/evidence-list.js: item.slug, item.title,
  // item.primary_verse, item.thumbnail_path
  "/evidence": ["slug", "title"],

  // frontend/assets/js/essays-list.js renderCards(): item.title, item.slug,
  // item.author / item.published_at / item.created_at (byline, optional)
  "/essays": ["slug", "title"],

  // frontend/assets/js/debate.js reads these names, which differ from the
  // database column names.
  "/popular-challenges": ["slug", "title", "summary", "response_count"],
  "/academic-challenges": ["slug", "title", "summary", "response_count"],

  // frontend/assets/js/historiography-list.js renderCards(): item.slug,
  // item.title, item.historiography_period, item.author /
  // item.published_at / item.created_at
  "/historiography": ["slug", "title", "historiography_period"],

  // frontend/assets/js/challenge-detail.js calls GET /responses?challenge_id=N
  // for its response cards. Assert bare-array shape only;
  // field names below reflect the DB columns so a future consumer has a
  // documented baseline to react to.
  "/responses": ["slug", "response_title"],

  // frontend/assets/js/news-and-blog.js renderBlogRows(): post.blog_title,
  // post.blog_content, post.slug
  "/blog-posts": ["slug", "blog_title"],

  // frontend/assets/js/news-and-blog.js renderNewsRows(): article.
  // news_article_title, article.news_article_thumbnail,
  // article.news_article_url
  "/news-articles": ["news_article_title", "news_article_url"],

  // frontend/assets/js/collections-index.js collectionCard(): collection.slug,
  // collection.title
  "/collections": ["slug", "title"],

  // frontend/assets/js/resources.js renderResources(): item.resource_url,
  // item.resource_title, item.resource_description. Only applies when
  // ?list_key= is supplied — without it the route returns grouped summary
  // rows ({list_key, count, resource_ids}), which is a different, legitimate
  // shape, so the manifest check for /resources is skipped unless the test
  // requests a specific list_key (see "resources: with list_key" below).
  "/resources": [],

  "/identifiers": ["isbn"],

  // frontend/assets/js/wikipedia.js: item.wikipedia_article_title,
  // item.wikipedia_article_url
  "/wikipedia": ["slug", "wikipedia_article_title"],
};

// ── App + HTTP helpers (mirrors analytics-route.test.js) ───────────────────

function createApp() {
  const app = express();
  app.use(express.json());

  for (const { mount, file } of ROUTES) {
    const routePath = require.resolve(file);
    delete require.cache[routePath];
    const router = require(file);
    app.use(mount, router);
  }

  return app;
}

function get(app, urlPath) {
  return new Promise(async (resolve, reject) => {
    let server;
    try {
      const created = await createTestServer(app);
      server = created.server;
      const port = created.port;

      const req = http.request(
        { hostname: "127.0.0.1", port, path: urlPath, method: "GET" },
        (res) => {
          let data = "";
          res.on("data", (chunk) => (data += chunk));
          res.on("end", () => {
            closeTestServer(server).then(() => {
              try {
                resolve({ status: res.statusCode, body: JSON.parse(data) });
              } catch {
                resolve({ status: res.statusCode, body: data });
              }
            });
          });
        },
      );

      req.on("error", (err) => {
        closeTestServer(server).then(() => reject(err));
      });

      req.end();
    } catch (err) {
      if (server) closeTestServer(server);
      reject(err);
    }
  });
}

// ── Minimal seed data per content type ──────────────────────────────────────
//
// Local DB is empty in dev, so without seeding almost every array here would
// be empty and the field-manifest assertions would never actually run. Seed
// one published row per content type directly via the model's create()
// (each model applies its own WRITABLE_COLUMNS + slug generation, matching
// how evidence.test.js seeds through evidenceModel).

function seedAll() {
  const evidenceModel = require("../models/evidence.model");
  const essayModel = require("../models/essay.model");
  const popularChallengeModel = require("../models/popular-challenges.model");
  const academicChallengeModel = require("../models/academic-challenges.model");
  const historiographyModel = require("../models/historiography.model");
  const responseModel = require("../models/response.model");
  const blogPostModel = require("../models/blog-post.model");
  const newsArticleModel = require("../models/news-article.model");
  const collectionModel = require("../models/collection.model");
  const resourceModel = require("../models/resource.model");
  const identifiersModel = require("../models/identifiers.model");
  const wikipediaModel = require("../models/wikipedia.model");

  evidenceModel.create({
    title: "Test Evidence",
    slug: "test-evidence",
    published_draft: 1,
  });

  essayModel.create({
    essay_title: "Test Essay",
    slug: "test-essay",
    published_draft: 1,
  });

  const popularChallenge = popularChallengeModel.create({
    slug: "test-popular-challenge",
    challenge_title: "Test Popular Challenge",
    challenge_summary: doc("Summary"),
    published_draft: 1,
  });

  const academicChallenge = academicChallengeModel.create({
    slug: "test-academic-challenge",
    challenge_title: "Test Academic Challenge",
    challenge_summary: doc("Summary"),
    published_draft: 1,
  });

  historiographyModel.create({
    essay_title: "Test Historiography",
    slug: "test-historiography",
    published_draft: 1,
  });

  responseModel.create({
    slug: "test-response",
    challenge_id: popularChallenge.id,
    response_title: "Test Response",
    published_draft: 1,
  });

  blogPostModel.create({
    slug: "test-blog-post",
    blog_title: "Test Blog Post",
    published_draft: 1,
  });

  newsArticleModel.create({
    slug: "test-news-article",
    news_article_title: "Test News Article",
    news_article_url: "https://example.com/test",
    published_draft: 1,
  });

  collectionModel.create({
    slug: "test-collection",
    title: "Test Collection",
    published_draft: 1,
  });

  resourceModel.create({
    list_key: "parables",
    resource_title: "Test Resource",
    resource_url: "https://example.com/book",
    published_draft: 1,
  });

  identifiersModel.create({
    isbn: "978-3-16-148410-0",
    isbn_book_title: "Test Book",
    published_draft: 1,
  });

  wikipediaModel.create({
    slug: "test-wikipedia-article",
    wikipedia_article_title: "Test Wikipedia Article",
    wikipedia_article_url: "https://en.wikipedia.org/wiki/Test",
    wikipedia_article_rank_number: 1,
    published_draft: 1,
  });

  return { academicChallenge };
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe("public GET list route contracts", () => {
  before(() => {
    seedAll();
  });

  for (const { mount } of ROUTES) {
    test(`${mount}: returns HTTP 200 with a bare array body`, async () => {
      const app = createApp();
      const result = await get(app, mount);

      assert.equal(result.status, 200);
      assert.ok(
        Array.isArray(result.body),
        `${mount} should return a bare array, got: ${JSON.stringify(result.body)}`,
      );
    });

    const manifest = FIELD_MANIFESTS[mount] || [];
    if (manifest.length > 0) {
      test(`${mount}: items carry the fields their frontend consumer reads`, async () => {
        const app = createApp();
        const result = await get(app, mount);

        assert.equal(result.status, 200);
        assert.ok(result.body.length > 0, `expected seeded data at ${mount}`);

        for (const item of result.body) {
          for (const field of manifest) {
            assert.ok(
              Object.hasOwn(item, field),
              `${mount} item missing field "${field}" expected by its frontend consumer: ${JSON.stringify(item)}`,
            );
          }
        }
      });
    }
  }

  // /resources has a different shape depending on whether ?list_key= is
  // supplied (see FIELD_MANIFESTS note above): with no list_key it returns
  // grouped summary rows; frontend/assets/js/resources.js always calls it
  // with a list_key, so that's the contract worth pinning down.
  test("/resources?list_key=parables: bare array with resource fields resources.js reads", async () => {
    const app = createApp();
    const result = await get(app, "/resources?list_key=parables");

    assert.equal(result.status, 200);
    assert.ok(Array.isArray(result.body));
    assert.ok(result.body.length > 0, "expected seeded resource row");
    for (const item of result.body) {
      assert.ok(Object.hasOwn(item, "resource_title"));
      assert.ok(Object.hasOwn(item, "resource_url"));
    }
  });

  test("/resources (no list_key): returns grouped summary rows, not content items (documented, different shape)", async () => {
    const app = createApp();
    const result = await get(app, "/resources");

    assert.equal(result.status, 200);
    assert.ok(Array.isArray(result.body));
    if (result.body.length > 0) {
      assert.ok(Object.hasOwn(result.body[0], "list_key"));
      assert.ok(Object.hasOwn(result.body[0], "count"));
    }
  });

  // ── Pagination opt-in (API-8) ──────────────────────────────────────────────
  //
  // Every route in PAGINATION_TEST_PATHS keeps its bare-array default (already
  // asserted above) but, when a caller opts in with ?page=&limit=, switches to
  // the bounded { items, total, page, limit, totalPages } envelope.
  for (const [mount, path] of Object.entries(PAGINATION_TEST_PATHS)) {
    test(`${mount}: ?page=1&limit=1 returns a bounded envelope`, async () => {
      const app = createApp();
      const result = await get(app, path);

      assert.equal(result.status, 200);
      assert.ok(
        !Array.isArray(result.body),
        `${mount} should return an envelope, not a bare array, when page/limit are given`,
      );
      assert.ok(Array.isArray(result.body.items));
      assert.ok(result.body.items.length <= 1);
      assert.equal(typeof result.body.total, "number");
      assert.equal(result.body.page, 1);
      assert.equal(result.body.limit, 1);
      assert.equal(typeof result.body.totalPages, "number");
    });
  }

  test("a list with over 100 rows is capped without a page, and complete across its pages", async () => {
    const resourceModel = require("../models/resource.model");
    const wikipediaModel = require("../models/wikipedia.model");
    testDb.transaction(() => {
      for (let n = 1; n <= 120; n += 1) {
        resourceModel.create({ list_key: "miracles", resource_title: `Invented ${n}`, published_draft: 1 });
        wikipediaModel.create({ slug: `invented-${n}`, wikipedia_article_title: `Invented ${n}`, wikipedia_article_url: `https://example.com/${n}`, wikipedia_article_rank_number: 5, published_draft: 1 });
      }
    })();
    const app = createApp();
    for (const [path, total] of [["/resources?list_key=miracles", 120], ["/wikipedia?", 121]]) {
      const bare = await get(app, path);
      assert.equal(bare.body.length, 100, path);
      const pages = await Promise.all([1, 2].map((page) => get(app, `${path}&page=${page}&limit=100`)));
      assert.equal(new Set(pages.flatMap((page) => page.body.items.map((item) => item.id))).size, total, path);
    }
  });

  test("/evidence?page=0: invalid page returns 400 with E-INPUT-005", async () => {
    const app = createApp();
    const result = await get(app, "/evidence?page=0");

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-005");
  });
});

// GET /manuscripts always returns the bounded paginated envelope (never a
// bare array), in chronological order rather than insertion order.
describe("public GET /manuscripts list contract", () => {
  function manuscriptsApp() {
    const app = express();
    app.use(express.json());
    const routePath = require.resolve("../routes/manuscripts");
    delete require.cache[routePath];
    app.use("/manuscripts", require("../routes/manuscripts"));
    return app;
  }

  before(() => {
    const manuscriptsModel = require("../models/manuscripts.model");
    for (const [technical, start] of [["LATE", 300], ["EARLY", -100], ["UNDATED", null]]) {
      const made = manuscriptsModel.createManuscript({
        technical_name: technical,
        date_display: start === null ? null : `c. ${Math.abs(start)} ${start < 0 ? "BC" : "AD"}`,
        date_start_year: start,
        links: [{ label: "Webpage", url: `https://example.com/${technical.toLowerCase()}` }],
      });
      testDb.prepare("UPDATE identifiers SET published_draft = 1 WHERE id = ?").run(made.id);
    }
  });

  test("/manuscripts: bounded envelope, chronological, with entry fields", async () => {
    const result = await get(manuscriptsApp(), "/manuscripts");
    assert.equal(result.status, 200);
    assert.ok(!Array.isArray(result.body));
    assert.deepStrictEqual(
      result.body.items.map((item) => item.technical_name),
      ["EARLY", "LATE", "UNDATED"],
    );
    assert.equal(result.body.total, 3);
    for (const field of [
      "id", "common_name", "technical_name", "date_display", "date_start_year",
      "date_end_year", "location", "description", "links",
    ]) {
      assert.ok(Object.hasOwn(result.body.items[0], field), `missing ${field}`);
    }
  });

  test("/manuscripts?page=1&limit=1: one item, total kept", async () => {
    const result = await get(manuscriptsApp(), "/manuscripts?page=1&limit=1");
    assert.equal(result.status, 200);
    assert.equal(result.body.items.length, 1);
    assert.equal(result.body.items[0].technical_name, "EARLY");
    assert.equal(result.body.total, 3);
    assert.equal(result.body.totalPages, 3);
  });
});

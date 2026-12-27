// Tests services/page-sync.js behind the real essay and publish routes. Pages
// and the sitemap are written to a temporary directory, and no request reaches
// Cloudflare (TEST-4).

const { test, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const { createTestDb } = require("./helpers/db");

const testDb = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };

// Set before the generator and the middleware are required.
const { CONTENT_PAGES } = require("../config/content-pages");
const pagesDir = fs.mkdtempSync(path.join(os.tmpdir(), "page-sync-test-"));
for (const type of ["essays", "responses", "popular-challenges", "sites", "evidence"]) {
  CONTENT_PAGES[type] = { ...CONTENT_PAGES[type], outputDir: pagesDir };
}

const sitemap = require("../scripts/generate-sitemap");
const edgePurge = require("../services/edge-purge");
const auth = require("../middleware/auth");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const writeSitemap = sitemap.writeSitemap;
const sitemapFile = path.join(pagesDir, "sitemap.xml");
const realEnv = process.env.NODE_ENV;
let purged;
let server;
let baseUrl;

before(async () => {
  sitemap.writeSitemap = () => writeSitemap(sitemapFile);
  edgePurge.purgePages = async (urls) => {
    purged.push(...urls);
    return { ok: true };
  };
  const app = express();
  app.use(express.json());
  app.use(require("../services/page-sync"));
  app.use("/essays", require("../routes/essays"));
  app.use("/evidence", require("../routes/evidence"));
  app.use("/popular-challenges", require("../routes/popular-challenges"));
  app.use("/responses", require("../routes/responses"));
  app.use("/publish", require("../routes/publish"));
  app.use("/identifiers", require("../routes/identifiers"));
  const started = await createTestServer(app);
  server = started.server;
  baseUrl = `http://127.0.0.1:${started.port}`;
});

after(async () => {
  await closeTestServer(server);
  process.env.NODE_ENV = realEnv;
  fs.rmSync(pagesDir, { recursive: true, force: true });
});

beforeEach(() => {
  purged = [];
  testDb.exec("DELETE FROM context_essays; DELETE FROM archaeological_sites; DELETE FROM evidence; DELETE FROM identifiers;");
  fs.rmSync(sitemapFile, { force: true });
  process.env.NODE_ENV = "test";
});

async function call(method, route, body) {
  const res = await fetch(baseUrl + route, {
    method,
    headers: { "content-type": "application/json", cookie: `${auth.SESSION_COOKIE}=${auth.createSession("admin")}` },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, header: res.headers.get("x-public-page"), body: text ? JSON.parse(text) : null };
}

const page = (slug) => path.join(pagesDir, `${slug}.html`);
const create = async (slug, published_draft) =>
  (await call("POST", "/essays", { slug, essay_title: "Title", published_draft })).body.id;
const address = "https://thejesuswebsite.org/contextual-essays/";

test("a published create writes a page and purges both addresses; a draft writes none", async () => {
  await create("live", 1);
  await create("draft", 0);
  assert.ok(fs.existsSync(page("live")));
  assert.ok(!fs.existsSync(page("draft")));
  assert.deepEqual(purged, [`${address}live`, `${address}live.html`]);
});

test("a save rewrites the page, and a slug change removes the old file", async () => {
  const id = await create("old", 1);
  await call("PUT", `/essays/${id}`, { essay_title: "Renamed" });
  assert.match(fs.readFileSync(page("old"), "utf8"), /Renamed/);

  await call("PUT", `/essays/${id}`, { slug: "new" });
  assert.ok(!fs.existsSync(page("old")));
  assert.ok(fs.existsSync(page("new")));
  assert.ok(purged.includes(`${address}old`));
});

test("unpublish and delete remove the page", async () => {
  const first = await create("one", 1);
  const second = await create("two", 1);
  await call("DELETE", `/publish/essays/${first}`);
  await call("DELETE", `/essays/${second}`);
  assert.ok(!fs.existsSync(page("one")));
  assert.ok(!fs.existsSync(page("two")));
});

test("deleting a challenge removes and purges the pages of its responses", async () => {
  const challenge = await call("POST", "/popular-challenges", {
    slug: "question", challenge_title: "Question", published_draft: 1,
  });
  await call("POST", "/responses", {
    slug: "answer", response_title: "Answer", challenge_id: challenge.body.id, published_draft: 1,
  });
  assert.ok(fs.existsSync(page("answer")));
  purged = [];

  await call("DELETE", `/popular-challenges/${challenge.body.id}`);
  assert.ok(!fs.existsSync(page("answer")));
  assert.ok(purged.includes("https://thejesuswebsite.org/debate/responses/answer"));
});

test("a failed page step keeps the write and sets the header", async (t) => {
  t.mock.method(console, "error", () => {});
  const result = await call("POST", "/essays", { slug: "index", essay_title: "I", published_draft: 1 });
  assert.equal(result.status, 201);
  assert.equal(result.header, "failed");
});

test("the sitemap is rebuilt in production only", async () => {
  const id = await create("mapped", 0);
  await call("POST", `/publish/essays/${id}`);
  assert.ok(!fs.existsSync(sitemapFile));

  process.env.NODE_ENV = "production";
  purged = [];
  await call("PUT", `/essays/${id}`, { slug: "moved" });
  assert.match(fs.readFileSync(sitemapFile, "utf8"), /contextual-essays\/moved/);
  assert.ok(purged.includes("https://thejesuswebsite.org/sitemap.xml"));
  await call("DELETE", `/publish/essays/${id}`);
  assert.doesNotMatch(fs.readFileSync(sitemapFile, "utf8"), /contextual-essays\/moved/);
  await call("POST", `/publish/essays/${id}`);
  await call("DELETE", `/essays/${id}`);
  assert.doesNotMatch(fs.readFileSync(sitemapFile, "utf8"), /contextual-essays\/moved/);
});

const SITE_ADDRESS = "https://thejesuswebsite.org/evidence/sites/";
const EVIDENCE_ADDRESS = "https://thejesuswebsite.org/evidence/";

async function callAnonymous(method, route) {
  const res = await fetch(baseUrl + route, { method });
  return res.status;
}

// The no-script notice is the only part of a page that lists its identifiers.
const noscriptOf = (html) => html.match(/<noscript>[\s\S]*?<\/noscript>/)?.[0] ?? "";

// Invented rows, inserted directly so that the test does not depend on the
// site or evidence routes.
function seedLinkedIdentifier({ identifierPublished = 1, sitePublished = 1, evidencePublished = 0 } = {}) {
  const identifierId = testDb
    .prepare("INSERT INTO identifiers (iaa_number, published_draft) VALUES (?, ?)")
    .run("IAA-818", identifierPublished).lastInsertRowid;
  const siteId = testDb
    .prepare("INSERT INTO archaeological_sites (slug, title, published_draft) VALUES (?, ?, ?)")
    .run("linked-site", "Linked site", sitePublished).lastInsertRowid;
  testDb.prepare("INSERT INTO site_identifiers (site_id, identifier_id) VALUES (?, ?)").run(siteId, identifierId);
  const evidenceId = testDb
    .prepare("INSERT INTO evidence (title, slug, published_draft) VALUES (?, ?, ?)")
    .run("Linked evidence", "linked-evidence", evidencePublished).lastInsertRowid;
  testDb
    .prepare("INSERT INTO evidence_identifiers (evidence_id, identifier_id) VALUES (?, ?)")
    .run(evidenceId, identifierId);
  return { identifierId, siteId, evidenceId };
}

test("unpublishing a linked identifier rebuilds its site page and purges it", async () => {
  const { identifierId } = seedLinkedIdentifier();
  await call("DELETE", `/publish/identifiers/${identifierId}`);
  assert.ok(fs.existsSync(page("linked-site")));
  assert.ok(purged.includes(`${SITE_ADDRESS}linked-site`));
});

test("publishing a linked identifier rebuilds its site page", async () => {
  const { identifierId } = seedLinkedIdentifier({ identifierPublished: 0 });
  await call("POST", `/publish/identifiers/${identifierId}`);
  assert.ok(purged.includes(`${SITE_ADDRESS}linked-site`));
});

test("unpublishing an identifier leaves the evidence page alone", async () => {
  const { identifierId } = seedLinkedIdentifier({ evidencePublished: 1 });
  await call("DELETE", `/publish/identifiers/${identifierId}`);
  assert.ok(!purged.some((url) => url.startsWith(`${EVIDENCE_ADDRESS}linked-evidence`)));
});

test("deleting a linked identifier drops it from the site notice", async () => {
  const { identifierId } = seedLinkedIdentifier();
  await call("POST", `/publish/identifiers/${identifierId}`);
  assert.match(noscriptOf(fs.readFileSync(page("linked-site"), "utf8")), /identifiers/);

  purged = [];
  const result = await call("DELETE", `/identifiers/${identifierId}`);
  assert.equal(result.status, 204);
  assert.doesNotMatch(noscriptOf(fs.readFileSync(page("linked-site"), "utf8")), /identifiers/);
  assert.ok(purged.includes(`${SITE_ADDRESS}linked-site`));
});

test("deleting a linked identifier drops it from the evidence notice", async () => {
  const { identifierId, evidenceId } = seedLinkedIdentifier();
  await call("POST", `/publish/identifiers/${identifierId}`);
  await call("POST", `/publish/evidence/${evidenceId}`);
  assert.match(noscriptOf(fs.readFileSync(page("linked-evidence"), "utf8")), /identifiers/);

  purged = [];
  await call("DELETE", `/identifiers/${identifierId}`);
  assert.doesNotMatch(noscriptOf(fs.readFileSync(page("linked-evidence"), "utf8")), /identifiers/);
  assert.ok(purged.includes(`${EVIDENCE_ADDRESS}linked-evidence`));
});

test("a failed or unauthenticated identifier write rebuilds no page", async (t) => {
  t.mock.method(console, "error", () => {});
  const { identifierId } = seedLinkedIdentifier({ identifierPublished: 0 });
  assert.equal(await callAnonymous("DELETE", `/identifiers/${identifierId}`), 401);
  assert.equal(await callAnonymous("POST", `/publish/identifiers/${identifierId}`), 401);
  assert.deepEqual(purged, []);

  // A manuscript without its technical name fails the publish route's check.
  testDb.prepare("UPDATE identifiers SET manuscript_title = 'Unnamed' WHERE id = ?").run(identifierId);
  const result = await call("POST", `/publish/identifiers/${identifierId}`);
  assert.equal(result.status, 400);
  assert.deepEqual(purged, []);
});

test("start-up writes the page of a published record that has none, and no other", async (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
  await create("kept", 1);
  await create("lost", 1);
  await create("draft", 0);
  fs.rmSync(page("lost"));
  fs.writeFileSync(page("kept"), "left alone");
  purged = [];

  require("../services/page-sync").writeMissingPages();

  assert.ok(fs.existsSync(page("lost")));
  assert.ok(!fs.existsSync(page("draft")));
  assert.equal(fs.readFileSync(page("kept"), "utf8"), "left alone");
  assert.ok(purged.includes(`${address}lost`));
});

test("a batch rewrites the page of each published record, and a preview rewrites none", async () => {
  const slugs = ["batch-a", "batch-b"];
  const ids = [];
  for (const slug of slugs) {
    const { body } = await call("POST", "/evidence", { slug, title: slug });
    await call("POST", `/publish/evidence/${body.id}`);
    ids.push(body.id);
  }
  const changes = ids.map((id) => ({ id, set: { title: `Renamed ${id}` } }));
  purged = [];
  await call("POST", "/evidence/batch", { dry_run: true, changes });
  assert.deepEqual(purged, []);

  await call("POST", "/evidence/batch", { changes });
  for (const [i, slug] of slugs.entries()) {
    assert.match(fs.readFileSync(page(slug), "utf8"), new RegExp(`Renamed ${ids[i]}`));
  }
});

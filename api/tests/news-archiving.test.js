// Archiving pass (lib/news-archiving.js) with hand-built lookups. No network.

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

const testDb = createTestDb();
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };

const model = require("../models/news-article.model");
const { archiveFallenNews } = require("../lib/news-archiving");

const COPY = "https://web.archive.org/web/20200101000000/https://example.org/x";

/** Publishes seven articles; number 1 is the oldest, so 1 and 2 are off the front page. */
function publishSeven() {
  testDb.exec("DELETE FROM news_articles");
  for (let n = 1; n <= 7; n += 1) {
    model.create({
      slug: `a${n}`,
      news_article_url: `https://example.org/${n}`,
      news_article_date: `2026-01-0${n}`,
      published_draft: 1,
    });
  }
}

const archiveOf = (slug) => model.getBySlug(slug).news_article_archive_url;

describe("archiveFallenNews", () => {
  beforeEach(publishSeven);

  test("links an existing copy, creates a missing one, and leaves the front page alone", async () => {
    const saved = [];
    const totals = await archiveFallenNews({
      find: async (url) => (url.endsWith("/2") ? COPY : null),
      save: async (url) => (saved.push(url), `${COPY}-new`),
    });
    assert.deepEqual(totals, { found: 1, created: 1, failed: 0 });
    assert.deepEqual(saved, ["https://example.org/1"]);
    assert.equal(archiveOf("a2"), COPY);
    assert.equal(archiveOf("a1"), `${COPY}-new`);
    assert.equal(archiveOf("a3"), null);
  });

  test("a failed lookup creates no copy", async (t) => {
    t.mock.method(console, "error", () => {});
    const totals = await archiveFallenNews({
      find: async () => { throw new Error("down"); },
      save: async () => assert.fail("save must not run"),
    });
    assert.deepEqual(totals, { found: 0, created: 0, failed: 2 });
  });

  test("a 429 reply stops the pass", async (t) => {
    t.mock.method(console, "error", () => {});
    const totals = await archiveFallenNews({
      find: async () => null,
      save: async () => { throw Object.assign(new Error("slow down"), { status: 429 }); },
    });
    assert.equal(totals.failed, 1);
  });

  test("a new article address clears the old copy, and a late reply for the old address is dropped", () => {
    const { id } = model.getBySlug("a1");
    assert.ok(model.setArchiveUrl(id, "https://example.org/1", COPY));
    model.update(id, { news_article_url: "https://example.org/moved", news_article_archive_url: COPY });
    assert.equal(archiveOf("a1"), null);
    assert.equal(model.setArchiveUrl(id, "https://example.org/1", COPY), false);
  });
});

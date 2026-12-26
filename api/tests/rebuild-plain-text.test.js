// Tests for scripts/rebuild-plain-text.js — invented fixture database only.
// A dry run writes nothing; --apply rewrites the stale shadow and its search
// index, keeps updated_at, and leaves an invalid body alone.

process.env.DB_PATH = ":memory:";

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");
const { rebuildPlainText, parseArgs } = require("../scripts/rebuild-plain-text");

const OLD_DATE = "2001-02-03 04:05:06";
const BODY = JSON.stringify({
  version: 1,
  blocks: [{ type: "figure", src: "/a.webp", caption: "Maker, *Lighthouse*" }],
});

let db;

function insertBlog(slug, body, plain) {
  return db
    .prepare(
      "INSERT INTO blog_posts (slug, blog_content, blog_content_plain, updated_at) VALUES (?, ?, ?, ?)",
    )
    .run(slug, body, plain, OLD_DATE).lastInsertRowid;
}

const stored = (id) =>
  db.prepare("SELECT blog_content_plain AS plain, updated_at FROM blog_posts WHERE id = ?").get(id);

beforeEach(() => {
  db = createTestDb();
});

describe("rebuild-plain-text", () => {
  test("a dry run names the stale shadow and writes nothing", () => {
    const id = insertBlog("a", BODY, "Maker, *Lighthouse*");
    const { stale } = rebuildPlainText(db);
    assert.deepStrictEqual(stale.map((row) => row.item_id), [id]);
    assert.equal(stored(id).plain, "Maker, *Lighthouse*");
  });

  test("apply rewrites the shadow and the search index and keeps updated_at", () => {
    const id = insertBlog("a", BODY, "Maker, *Lighthouse* oldword");
    rebuildPlainText(db, { apply: true });
    assert.deepStrictEqual(stored(id), { plain: "Maker, Lighthouse", updated_at: OLD_DATE });
    const matches = (word) =>
      db.prepare("SELECT rowid FROM blog_posts_fts WHERE blog_posts_fts MATCH ?").all(word).length;
    assert.equal(matches("oldword"), 0);
    assert.equal(matches("lighthouse"), 1);
    assert.deepStrictEqual(rebuildPlainText(db).stale, []);
  });

  test("an invalid body keeps its shadow and is reported", () => {
    const id = insertBlog("b", "not a document", "kept");
    const { stale, invalid } = rebuildPlainText(db, { apply: true });
    assert.deepStrictEqual(stale, []);
    assert.deepStrictEqual(invalid.map((row) => row.item_id), [id]);
    assert.equal(stored(id).plain, "kept");
  });

  test("an unknown argument is a usage error", () => {
    assert.equal(parseArgs(["--aply"]), null);
  });
});

// Collection model tests — uses node:test + node:assert with an in-memory SQLite
// database. Tests create/read, slug deduplication, the item list and the
// published-only filter of the public read.

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

// In-memory database with full schema + migrations applied.
const testDb = createTestDb();

// Mock the config module so collection.model requires our test DB.
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

const collectionModel = require("../models/collection.model");

const doc = (text) => ({ version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text }] }] });

function seedEvidence(slug, published = 1) {
  return testDb.prepare("INSERT INTO evidence (title, slug, published_draft) VALUES (?, ?, ?)")
    .run(slug, slug, published).lastInsertRowid;
}

const record = (id) => ({ kind: "record", record_type: "evidence", record_id: Number(id) });
const slide = (title, extra = {}) => ({ kind: "slide", image: "/assets/images/a.jpg", alt: "a", width: 2, height: 3, title, ...extra });

beforeEach(() => {
  testDb.exec("DELETE FROM collections; DELETE FROM evidence");
});

describe("model: collection.model", () => {
  test("keeps the items in the order sent and replaces them on the next save", () => {
    const made = collectionModel.create({
      slug: "c", title: "C",
      items: [{ kind: "text", body: doc("first") }, { kind: "list", list_key: "ot-predictions" }, record(seedEvidence("one"))],
    });
    assert.deepEqual(made.items.map((item) => item.kind), ["text", "list", "record"]);
    assert.equal(made.items[2].record.url, "/evidence/one");

    const changed = collectionModel.update(made.id, { items: [slide("Second"), slide("First")] });
    assert.deepEqual(changed.items.map((item) => item.title), ["Second", "First"]);
    assert.equal(collectionModel.update(made.id, { title: "New" }).items.length, 2);
  });

  test("the public read drops a draft record and keeps its slide without the link", () => {
    const draft = Number(seedEvidence("draft", 0));
    collectionModel.create({
      slug: "d", title: "D", published_draft: 1,
      items: [record(draft), slide("Picture", { record_type: "evidence", record_id: draft })],
    });
    const [only, ...rest] = collectionModel.getBySlug("d").items;
    assert.equal(rest.length, 0);
    assert.equal(only.kind, "slide");
    assert.equal(only.record, undefined);
    assert.equal(collectionModel.getById(collectionModel.getAllAdmin()[0].id).items.length, 2);
  });

  test("lists published collections only, and a delete removes the items", () => {
    const made = collectionModel.create({ slug: "e", title: "E", items: [slide("x")] });
    assert.equal(collectionModel.getAllPublished().length, 0);
    assert.equal(collectionModel.getAllAdmin()[0].item_count, 1);
    assert.equal(collectionModel.create({ slug: "e", title: "E again" }).slug, "e-2");
    assert.equal(collectionModel.remove(made.id), true);
    assert.equal(testDb.prepare("SELECT COUNT(*) FROM collection_items").pluck().get(), 0);
    assert.equal(collectionModel.update(made.id, { title: "gone" }), undefined);
  });
});

describe("collection record excerpt leaves footnote text out", () => {
  test("an evidence record in a collection carries its body text without the note", () => {
    testDb.prepare(
      `INSERT INTO evidence (title, slug, description, description_plain, published_draft, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      "Noted evidence",
      "noted-evidence",
      JSON.stringify({
        version: 1,
        blocks: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "The record says so." },
              { type: "footnote", text: "Invented note text." },
            ],
          },
        ],
      }),
      "The record says so. [Invented note text.]",
      1,
      "2026-01-01T00:00:00Z",
    );
    const evidenceId = testDb.prepare("SELECT id FROM evidence WHERE slug = ?").get("noted-evidence").id;
    const made = collectionModel.create({
      title: "With a note",
      slug: "with-a-note",
      published_draft: 1,
      items: [record(evidenceId)],
    });
    const item = collectionModel.getBySlug("with-a-note").items[0];
    assert.equal(made.items.length, 1);
    assert.equal(item.record.description_plain, "The record says so.");
  });
});

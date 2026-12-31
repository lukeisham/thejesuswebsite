// Diagram model tests.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

const testDb = createTestDb();
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };

function addRecord(slug, published) {
  const { lastInsertRowid } = testDb
    .prepare("INSERT INTO evidence (title, slug, published_draft) VALUES (?, ?, ?)")
    .run(`Invented ${slug}`, slug, published);
  testDb
    .prepare("INSERT INTO diagram_records SELECT id, ?, ? FROM diagrams WHERE slug = 'dating-diagram'")
    .run(slug, lastInsertRowid);
}
addRecord("shown", 1);
addRecord("draft", 0);

const diagramModel = require("../models/diagram.model");

test("getBySlug returns the class and the published records only", () => {
  assert.deepEqual(diagramModel.getBySlug("dating-diagram"), {
    slug: "dating-diagram",
    title: "Dating the Life of Jesus",
    diagram_class: "data",
    records: [{ element_key: "shown", title: "Invented shown", url: "/evidence/shown" }],
  });
});

test("getBySlug returns null for an unknown slug", () => {
  assert.equal(diagramModel.getBySlug("no-such-diagram"), null);
});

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
    .prepare("INSERT INTO diagram_records SELECT id, ?, ? FROM diagrams WHERE slug = 'life-diagram'")
    .run(slug, lastInsertRowid);
}
addRecord("shown", 1);
addRecord("draft", 0);

const diagramModel = require("../models/diagram.model");

test("getBySlug returns the class and the published records only", () => {
  assert.deepEqual(diagramModel.getBySlug("life-diagram"), {
    slug: "life-diagram",
    title: "Dating the Life of Jesus",
    diagram_class: "data",
    parts: [],
    texts: [],
    records: [{ element_key: "shown", title: "Invented shown", url: "/evidence/shown" }],
  });
});

test("getBySlug returns null for an unknown slug", () => {
  assert.equal(diagramModel.getBySlug("no-such-diagram"), null);
});

const PIN = { shape: "pin", x: 1, y: 2, width: null, height: null, label_title: "Invented", label_text: null, highlight: null };

test("savePart stores a part and its link, and deletePart removes both of a drawn pin", () => {
  const { id } = testDb.prepare("SELECT id FROM evidence WHERE slug = 'draft'").get();
  assert.equal(diagramModel.savePart("life-diagram", "part-a", { ...PIN, evidence_id: id }), true);
  const admin = diagramModel.getAdmin("life-diagram");
  assert.deepEqual(admin.parts, [{ element_key: "part-a", ...PIN, step_number: null }]);
  assert.equal(admin.records.find((r) => r.element_key === "part-a").published, 0);
  assert.ok(!diagramModel.getBySlug("life-diagram").records.some((r) => r.element_key === "part-a"));
  assert.equal(diagramModel.deletePart("life-diagram", "part-a"), true);
  assert.ok(!diagramModel.getAdmin("life-diagram").records.some((r) => r.element_key === "part-a"));
});

test("deletePart keeps the record link of a part of the page's drawing", () => {
  const { id } = testDb.prepare("SELECT id FROM evidence WHERE slug = 'shown'").get();
  diagramModel.savePart("life-diagram", "shown", { ...PIN, shape: "drawn", x: null, y: null, evidence_id: id });
  diagramModel.deletePart("life-diagram", "shown");
  assert.ok(diagramModel.getAdmin("life-diagram").records.some((r) => r.element_key === "shown"));
});

test("saveSequence orders the parts, and saving or resetting a part keeps its step", () => {
  const steps = () => diagramModel.getBySlug("life-diagram").parts
    .filter((part) => part.step_number !== null)
    .sort((a, b) => a.step_number - b.step_number)
    .map((part) => part.element_key);
  assert.equal(diagramModel.saveSequence("life-diagram", ["fixed-2", "birth"]), true);
  assert.deepEqual(steps(), ["fixed-2", "birth"]);
  diagramModel.savePart("life-diagram", "birth", { ...PIN, shape: "drawn", x: null, y: null, evidence_id: null });
  diagramModel.deletePart("life-diagram", "birth");
  assert.deepEqual(steps(), ["fixed-2", "birth"]);
  diagramModel.saveSequence("life-diagram", []);
  assert.deepEqual(diagramModel.getBySlug("life-diagram").parts, []);
  assert.equal(diagramModel.saveSequence("no-such-diagram", []), false);
});

test("saveText shows in both reads, and an empty body removes the row", () => {
  assert.equal(diagramModel.saveText("life-diagram", "title", "Invented"), true);
  diagramModel.saveText("life-diagram", "title", "Invented again");
  const saved = [{ text_key: "title", body: "Invented again" }];
  assert.deepEqual(diagramModel.getBySlug("life-diagram").texts, saved);
  assert.deepEqual(diagramModel.getAdmin("life-diagram").texts, saved);
  diagramModel.saveText("life-diagram", "title", "");
  assert.deepEqual(diagramModel.getBySlug("life-diagram").texts, []);
  assert.equal(diagramModel.saveText("no-such-diagram", "title", "Invented"), false);
});

test("getBySlug links a part to a published witness, and a record link on the part wins", () => {
  const witness = testDb.prepare("INSERT INTO witnesses (witness_type, witness_code, title, slug, published_draft) VALUES ('external', ?, ?, ?, ?)");
  const link = testDb.prepare("INSERT INTO diagram_witnesses SELECT id, ?, ? FROM diagrams WHERE slug = 'birth-diagram'");
  link.run("source", witness.run("EW-1", "Invented source", "invented-source", 1).lastInsertRowid);
  link.run("hidden", witness.run("EW-2", "Invented draft", "invented-draft", 0).lastInsertRowid);
  assert.deepEqual(diagramModel.getBySlug("birth-diagram").records, [
    { element_key: "source", title: "Invented source", url: "/resources/witnesses/invented-source" },
  ]);
  const { id } = testDb.prepare("SELECT id FROM evidence WHERE slug = 'shown'").get();
  testDb.prepare("INSERT INTO diagram_records SELECT id, 'source', ? FROM diagrams WHERE slug = 'birth-diagram'").run(id);
  assert.deepEqual(diagramModel.getBySlug("birth-diagram").records.map((r) => r.url), ["/evidence/shown"]);
});

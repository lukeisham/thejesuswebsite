const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");

const db = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: db };

const witnessModel = require("../models/witness.model");
const texts = require("../models/witness-text.model");

const body = (marks) =>
  JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "Invented words", marks }] }] });
const note = { source_note: "An invented book", format_note: "I added breaks." };

describe("witness-text.model", () => {
  const witness = witnessModel.create({ witness_type: "external", title: "Alpha", slug: "alpha" });

  test("a saved text is replaced, summarised and hidden while the witness is a draft", () => {
    texts.save(witness.id, "passage", { ...note, body: body() });
    const saved = texts.save(witness.id, "passage", { ...note, body: body([{ type: "highlight" }]) });
    assert.equal(saved.source_note, "An invented book");
    assert.equal(texts.listAdmin(witness.id).length, 1);
    assert.deepEqual(texts.summaries(witness.id), [{ kind: "passage", highlighted: true }]);
    assert.equal(texts.getPublished("alpha", "passage"), undefined);

    witnessModel.update(witness.id, { published_draft: 1 });
    assert.equal(texts.getPublished("alpha", "passage").format_note, "I added breaks.");
    assert.deepEqual(witnessModel.getBySlug("alpha").texts, [{ kind: "passage", highlighted: true }]);
  });

  test("deleting the witness deletes its texts", () => {
    witnessModel.remove(witness.id);
    assert.deepEqual(texts.listAdmin(witness.id), []);
    assert.equal(texts.remove(witness.id, "passage"), false);
  });
});

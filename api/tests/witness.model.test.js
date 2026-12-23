const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");

const db = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: db };

const witnessModel = require("../models/witness.model");

const add = (title, extra = {}) =>
  witnessModel.create({ witness_type: "internal", title, slug: title.toLowerCase(), ...extra });

const body = (text) => JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text }] }] });

describe("witness.model", () => {
  test("codes count up by type and a deleted number is not used again", () => {
    const first = add("Alpha");
    const second = add("Beta");
    assert.deepEqual([first.witness_code, second.witness_code], ["IW-001", "IW-002"]);
    assert.equal(add("Gamma", { witness_type: "external" }).witness_code, "EW-001");
    witnessModel.remove(second.id);
    assert.equal(add("Delta").witness_code, "IW-003");
  });

  test("the plain text is derived and drafts stay out of the public reads", () => {
    const draft = add("Draft", { description: body("Invented words") });
    assert.equal(draft.description_plain, "Invented words");
    assert.equal(witnessModel.getBySlug("draft"), undefined);
    witnessModel.update(draft.id, { published_draft: 1 });
    assert.equal(witnessModel.getBySlug("draft").title, "Draft");
    assert.deepEqual(witnessModel.getAllPublished().map((w) => w.title), ["Draft"]);
  });

  test("links are kept when omitted, cleared when empty, and draft identifiers stay private", () => {
    const source = Number(db.prepare("INSERT INTO mla_sources (mla_book_title) VALUES ('Invented')").run().lastInsertRowid);
    const hidden = Number(db.prepare("INSERT INTO identifiers (title, published_draft) VALUES ('Hidden', 0)").run().lastInsertRowid);
    const made = add("Linked", { mla_source_ids: [source], identifier_ids: [hidden], published_draft: 1 });
    witnessModel.update(made.id, { author: "Nobody" });
    assert.equal(witnessModel.getAdminById(made.id).mla_sources.length, 1);
    assert.equal(witnessModel.getBySlug("linked").identifiers.length, 0);
    witnessModel.update(made.id, { mla_source_ids: [] });
    assert.equal(witnessModel.getAdminById(made.id).mla_sources.length, 0);
  });
});

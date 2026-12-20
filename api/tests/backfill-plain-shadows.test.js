// Tests for scripts/backfill-plain-shadows.js — invented fixtures only.
// A markdown body's shadow loses its markdown syntax, a document body keeps
// its shadow, a second run changes nothing, and the search index finds the
// cleaned words (so no markdown syntax reaches a snippet).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");
const { backfillPlainShadows } = require("../scripts/backfill-plain-shadows");

const DOCUMENT = JSON.stringify({
  version: 1,
  blocks: [{ type: "paragraph", content: [{ type: "text", text: "Document words here." }] }],
});

function seedEssays(db) {
  db.prepare(
    `INSERT INTO context_essays (id, slug, essay_title, essay_content, essay_content_format, essay_content_plain, published_draft)
     VALUES (1, 'markdown-essay', 'Markdown Essay', '**Bold** claim with a note[fn:1].', 'markdown', '**Bold** claim with a note[fn:1].', 1)`,
  ).run();
  db.prepare("INSERT INTO essay_footnotes (context_essay_id, sort_order, content) VALUES (1, 1, 'The fixture note.')").run();
  db.prepare(
    `INSERT INTO context_essays (id, slug, essay_title, essay_content, essay_content_format, essay_content_plain, published_draft)
     VALUES (2, 'document-essay', 'Document Essay', ?, 'document', 'Document words here.', 1)`,
  ).run(DOCUMENT);
}

describe("backfill-plain-shadows: markdown and document bodies", () => {
  test("a markdown shadow loses its syntax and keeps its footnote text", () => {
    const db = createTestDb();
    seedEssays(db);
    backfillPlainShadows(db);
    const shadow = db.prepare("SELECT essay_content_plain FROM context_essays WHERE id = 1").get().essay_content_plain;
    assert.ok(!shadow.includes("**"), "bold markers were left in the shadow");
    assert.ok(!shadow.includes("[fn:1]"), "footnote marker was left in the shadow");
    assert.ok(shadow.includes("Bold claim"));
    assert.ok(shadow.includes("The fixture note."));
  });

  test("a document shadow is not rewritten", () => {
    const db = createTestDb();
    seedEssays(db);
    backfillPlainShadows(db);
    const shadow = db.prepare("SELECT essay_content_plain FROM context_essays WHERE id = 2").get().essay_content_plain;
    assert.equal(shadow, "Document words here.");
  });

  test("a second run updates nothing", () => {
    const db = createTestDb();
    seedEssays(db);
    const first = backfillPlainShadows(db);
    const second = backfillPlainShadows(db);
    assert.equal(first.updated, 1);
    assert.equal(second.updated, 0);
  });

  test("search finds the cleaned words, not the markup", () => {
    const db = createTestDb();
    seedEssays(db);
    backfillPlainShadows(db);
    const hits = db
      .prepare("SELECT rowid FROM context_essays_fts WHERE context_essays_fts MATCH ?")
      .all('"claim"');
    assert.deepEqual(hits.map((row) => row.rowid), [1]);
    const markupHits = db
      .prepare("SELECT rowid FROM context_essays_fts WHERE context_essays_fts MATCH ?")
      .all('"fn"');
    assert.deepEqual(markupHits, []);
  });
});

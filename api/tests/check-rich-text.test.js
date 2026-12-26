// Tests for scripts/check-rich-text.js — invented fixture database only.
// Per-field counts, document validity, broken citation and identifier
// nodes, plain-shadow drift, and neither mode writes.

process.env.DB_PATH = ":memory:";

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");
const {
  auditRichText,
  checkReport,
  parseArgs,
  run,
} = require("../scripts/check-rich-text");

let db;

function insert(table, columns, values) {
  const marks = columns.map(() => "?").join(", ");
  return db
    .prepare(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${marks})`)
    .run(...values).lastInsertRowid;
}

const document = (...content) =>
  JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content }] });
const text = (value) => ({ type: "text", text: value });

function insertBlog(slug, body, plain) {
  return insert("blog_posts", ["slug", "blog_content", "blog_content_plain"], [slug, body, plain]);
}

function snapshot() {
  const tables = [
    "context_essays", "responses", "historiography", "blog_posts",
    "challenges", "evidence", "mla_sources", "identifiers",
  ];
  return JSON.stringify(
    Object.fromEntries(
      tables.map((table) => [table, db.prepare(`SELECT * FROM ${table} ORDER BY id`).all()]),
    ),
  );
}

beforeEach(() => {
  db = createTestDb();
});

describe("check-rich-text audit", () => {
  test("per-field rows, non-empty and characters across every body field", () => {
    const essayBody = document(text("Essay words."));
    insert("context_essays", ["slug", "essay_content", "essay_content_plain"],
      ["e1", essayBody, "Essay words."]);
    insert("context_essays", ["slug", "essay_content"], ["e2", null]);
    const challengeBody = document(text("Body."));
    const challengeSummary = document(text("Summary."));
    insert("challenges",
      ["slug", "challenge_body", "challenge_body_plain", "challenge_summary", "challenge_summary_plain"],
      ["c1", challengeBody, "Body.", challengeSummary, "Summary."]);
    const description = document(text("Desc."));
    insert("evidence", ["title", "slug", "description", "description_plain"],
      ["E", "ev1", description, "Desc."]);

    const report = auditRichText(db);
    assert.equal(report.fields.length, 10);
    const essay = report.fields.find((f) => f.type === "essay");
    assert.deepStrictEqual(
      { rows: essay.rows, nonEmpty: essay.nonEmpty, characters: essay.characters },
      { rows: 2, nonEmpty: 1, characters: essayBody.length },
    );
    const challengeFields = report.fields.filter((f) => f.type === "challenge");
    assert.deepStrictEqual(
      challengeFields.map((f) => [f.field, f.rows, f.nonEmpty]),
      [["challenge_body", 1, 1], ["challenge_summary", 1, 1]],
    );
    assert.equal(report.documents.checked, 4);
    assert.deepStrictEqual(checkReport(report).failures, []);
  });

  test("audit and check leave every row unchanged on a second run", () => {
    insertBlog("b1", "not a document", "");
    const before = snapshot();
    const lines = [];
    assert.equal(run(["--audit"], db, (line) => lines.push(line)), 0);
    assert.equal(run(["--check"], db, (line) => lines.push(line)), 1);
    assert.equal(run(["--audit"], db, () => {}), 0);
    assert.equal(snapshot(), before);
    assert.match(lines.join("\n"), /blog blog_posts\.blog_content: 1 row/);
    assert.match(lines.join("\n"), /Documents: 1 checked, 1 invalid/);
  });

  test("a usage error returns 2 and --db parses", () => {
    assert.equal(run([], db, () => {}), 2);
    assert.equal(run(["--audit", "--check"], db, () => {}), 2);
    assert.deepStrictEqual(parseArgs(["--check", "--db", "/tmp/x.db"]), {
      mode: "--check",
      dbPath: "/tmp/x.db",
    });
    assert.equal(parseArgs(["--db"]), null);
  });
});

describe("check-rich-text linter", () => {
  test("a clean fixture passes", () => {
    insertBlog("b1", document(text("Plain text.")), "Plain text.");
    const { failures, warnings } = checkReport(auditRichText(db));
    assert.deepStrictEqual(failures, []);
    assert.deepStrictEqual(warnings, []);
    assert.equal(run(["--check"], db, () => {}), 0);
  });

  test("a null or blank body with a blank shadow passes", () => {
    insertBlog("b1", null, null);
    insertBlog("b2", "", "");
    const report = auditRichText(db);
    assert.equal(report.documents.checked, 0);
    assert.deepStrictEqual(checkReport(report).failures, []);
    assert.equal(run(["--check"], db, () => {}), 0);
  });

  test("a blank body with words in its shadow fails", () => {
    const stale = insertBlog("b1", null, "Words search would find.");
    const report = auditRichText(db);
    assert.deepStrictEqual(report.documents.staleShadows.map((s) => s.item_id), [stale]);
    assert.equal(run(["--check"], db, () => {}), 1);
    assert.equal(run(["--audit"], db, () => {}), 0);
  });

  test("each invalid body class fails the check", () => {
    const cases = {
      notJson: "Plain words, not a document.",
      markdown: "## Head\n\nPlain **text**.",
      wrongVersion: JSON.stringify({ version: 2, blocks: [] }),
      noBlocks: JSON.stringify({ version: 1 }),
      unknownBlock: JSON.stringify({ version: 1, blocks: [{ type: "nope", content: [] }] }),
    };
    for (const [name, body] of Object.entries(cases)) {
      db = createTestDb();
      insertBlog("b1", body, "");
      const report = auditRichText(db);
      assert.equal(report.documents.invalid.length, 1, name);
      assert.ok(checkReport(report).failures.length >= 1, name);
      assert.equal(run(["--check"], db, () => {}), 1, name);
      assert.equal(run(["--audit"], db, () => {}), 0, name);
    }
  });
});

describe("check-rich-text documents", () => {
  test("a linked citation and identifier with a matching shadow pass", () => {
    const mlaId = insert("mla_sources", ["mla_book_title"], ["Book"]);
    const identifierId = insert("identifiers", ["title"], ["Thing"]);
    const blogId = insertBlog(
      "b1",
      document(
        text("Cited."),
        { type: "mla", sourceId: mlaId },
        { type: "identifier", identifierId },
      ),
      "Cited.",
    );
    insert("blog_post_mla_sources", ["blog_post_id", "mla_source_id"], [blogId, mlaId]);
    insert("blog_post_identifiers", ["blog_post_id", "identifier_id"], [blogId, identifierId]);
    const report = auditRichText(db);
    assert.equal(report.documents.checked, 1);
    assert.deepStrictEqual(report.documents.broken, []);
    assert.deepStrictEqual(checkReport(report).failures, []);
  });

  test("unlinked and missing nodes, stale shadows and bad documents fail", () => {
    const mlaId = insert("mla_sources", ["mla_book_title"], ["Book"]);
    const unlinked = insertBlog(
      "b1",
      document(text("A."), { type: "mla", sourceId: mlaId }, { type: "identifier", identifierId: 999999 }),
      "A.",
    );
    const stale = insertBlog("b2", document(text("New words.")), "Old words.");
    const invalid = insertBlog("b3", "not json", "");
    const report = auditRichText(db);
    assert.deepStrictEqual(
      report.documents.broken.map((b) => [b.item_id, b.type, b.id]),
      [[unlinked, "mla", mlaId], [unlinked, "identifier", 999999]],
    );
    assert.deepStrictEqual(report.documents.staleShadows.map((s) => s.item_id), [stale]);
    assert.deepStrictEqual(report.documents.invalid.map((i) => i.item_id), [invalid]);
    assert.equal(run(["--check"], db, () => {}), 1);
    assert.equal(run(["--audit"], db, () => {}), 0);
  });
});

// Tests for scripts/check-rich-text.js — invented fixture database only.
// Every construct is counted once, every unconvertible class fails
// --check, the #### line terminates, and neither mode writes.

process.env.DB_PATH = ":memory:";

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");
const {
  countBody,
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

function snapshot() {
  const tables = [
    "context_essays", "responses", "historiography", "blog_posts",
    "challenges", "evidence", "mla_sources", "identifiers",
    "essay_footnotes", "essay_breakouts",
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

describe("check-rich-text counting", () => {
  test("every construct is counted", () => {
    const body = [
      "# One",
      "## Two",
      "### Three",
      "",
      "A **bold** and *italic* and `highlight` word\\\\next line.",
      "",
      "- first",
      "- second",
      "",
      "1. one",
      "2. two",
      "",
      "> quoted",
      "> more",
      "",
      "| A {colspan:2} | {continue} | B |",
      "|{w:2}:---|:---:|---:|",
      "| x {rowspan:2} | y | z |",
      "| {continue} | y2 | z2 |",
      "",
      '[figure src="/a.webp" caption="Cap" align="right" size="100x50"]',
      "",
      '[figure src="/b.webp" caption="Cap" alt="Alt" credit="Credit"]',
      "",
      "[pullquote]Memorable.[/pullquote]",
      "",
      '[video id="abc_DEF-123" title="A talk"]',
      "",
      "Cited[mla:7] and noted[id:12] and footnoted[fn:1].",
    ].join("\n");
    const counts = countBody(body);
    assert.deepStrictEqual(counts, {
      headings1: 1,
      headings2: 1,
      headings3: 1,
      hashLines: 0,
      unorderedLists: 1,
      unorderedListItems: 2,
      orderedLists: 1,
      orderedListItems: 2,
      blockquotes: 1,
      blockquoteLines: 2,
      tables: 1,
      tableBodyRows: 2,
      tableAlignLeft: 1,
      tableAlignCenter: 1,
      tableAlignRight: 1,
      tableWidths: 1,
      tableColspans: 1,
      tableRowspans: 1,
      tableContinueCells: 2,
      bold: 1,
      italic: 1,
      highlight: 1,
      forcedBreaks: 1,
      figures: 2,
      figuresExtended: 1,
      figuresJson: 0,
      pictureIds: 0,
      pullquotes: 1,
      videos: 1,
      mlaMarkers: 1,
      idMarkers: 1,
      fnMarkers: 1,
      markersInHeadings: 0,
      markersInLists: 0,
      markersInTables: 0,
      markersInBlockquotes: 0,
      rawHtml: 0,
      strayShortcodes: 0,
    });
  });

  test("a JSON figure node is counted with its pictureId", () => {
    const counts = countBody(
      '{"version":1,"blocks":[{"type":"figure","pictureId":42,"src":"/a.webp"}]}',
    );
    assert.equal(counts.figuresJson, 1);
    assert.equal(counts.pictureIds, 1);
    assert.equal(counts.figures, 0);
  });

  test("the #### line is counted and the count terminates", () => {
    const counts = countBody("#### Too deep\n\n#x not a heading\n\nPlain.");
    assert.equal(counts.hashLines, 2);
    assert.equal(counts.headings1, 0);
  });

  test("markers inside headings, lists, tables and blockquotes are counted", () => {
    const body = [
      "## Heading[mla:1]",
      "",
      "- item[id:2]",
      "",
      "| A | B |",
      "|---|---|",
      "| cell[fn:1] | x |",
      "",
      "> quote[mla:3]",
    ].join("\n");
    const counts = countBody(body);
    assert.equal(counts.markersInHeadings, 1);
    assert.equal(counts.markersInLists, 1);
    assert.equal(counts.markersInTables, 1);
    assert.equal(counts.markersInBlockquotes, 1);
  });

  test("raw HTML and stray shortcodes are counted", () => {
    const counts = countBody(
      'A <b>tag</b> and [video id="short" title="x"] and [mla:x] and [figure] ' +
        "and [pullquote]unclosed",
    );
    assert.equal(counts.rawHtml, 2);
    assert.equal(counts.strayShortcodes, 4);
    assert.equal(counts.videos, 0);
    assert.equal(counts.pullquotes, 0);
  });
});

describe("check-rich-text audit", () => {
  test("per-field rows, characters, breakouts, headings and footnotes", () => {
    const essayId = insert(
      "context_essays",
      ["slug", "essay_content", "essay_headings"],
      ["e1", "Body[fn:1].", "Intro"],
    );
    insert("context_essays", ["slug", "essay_content"], ["e2", null]);
    insert("essay_footnotes", ["context_essay_id", "sort_order", "content"], [essayId, 0, "Note."]);
    insert(
      "essay_breakouts",
      ["context_essay_id", "sort_order", "title", "content"],
      [essayId, 0, "Aside", "Breakout text."],
    );
    insert("challenges", ["slug", "challenge_body", "challenge_summary"], ["c1", "Body.", "Summary."]);
    insert("evidence", ["title", "slug", "description"], ["E", "ev1", "Desc."]);

    const report = auditRichText(db);
    const essay = report.fields.find((f) => f.type === "essay");
    assert.equal(essay.rows, 2);
    assert.equal(essay.nonEmpty, 1);
    assert.equal(essay.characters, "Body[fn:1].".length);
    assert.equal(report.fields.length, 7);
    assert.deepStrictEqual(report.markerIssues.unknownFn, []);
    assert.deepStrictEqual(report.breakouts.find((b) => b.type === "essay"), {
      type: "essay",
      table: "essay_breakouts",
      rows: 1,
      parents: 1,
      nonEmpty: 1,
      characters: "Breakout text.".length,
    });
    assert.equal(
      report.headingsColumns.find((h) => h.type === "essay").nonEmpty,
      1,
    );
    assert.equal(report.footnotes.find((f) => f.type === "essay").rows, 1);
  });

  test("unknown and unlinked marker ids are named per item", () => {
    const mlaId = insert("mla_sources", ["mla_book_title"], ["Book"]);
    const identifierId = insert("identifiers", ["title"], ["Thing"]);
    const blogId = insert(
      "blog_posts",
      ["slug", "blog_content"],
      ["b1", `Linked[mla:${mlaId}] unlinked[id:${identifierId}] ` +
        "missing[mla:999999] missing[id:888888] foot[fn:1]."],
    );
    insert("blog_post_mla_sources", ["blog_post_id", "mla_source_id"], [blogId, mlaId]);

    const report = auditRichText(db);
    assert.deepStrictEqual(report.markerIssues.unknownMla, [
      { source: "blog", field: "blog_content", item_id: blogId, marker: "mla:999999", occurrences: 1 },
    ]);
    assert.deepStrictEqual(report.markerIssues.unlinkedId, [
      {
        source: "blog",
        field: "blog_content",
        item_id: blogId,
        marker: `id:${identifierId}`,
        occurrences: 1,
      },
    ]);
    assert.deepStrictEqual(report.markerIssues.unknownId, [
      { source: "blog", field: "blog_content", item_id: blogId, marker: "id:888888", occurrences: 1 },
    ]);
    assert.deepStrictEqual(report.markerIssues.unknownFn, [
      { source: "blog", field: "blog_content", item_id: blogId, marker: "fn:1", occurrences: 1 },
    ]);
    assert.deepStrictEqual(report.markerIssues.unlinkedMla, []);
  });

  test("audit and check leave every row unchanged on a second run", () => {
    insert("blog_posts", ["slug", "blog_content"], ["b1", "#### Deep\n\nText."]);
    const before = snapshot();
    const lines = [];
    assert.equal(run(["--audit"], db, (line) => lines.push(line)), 0);
    assert.equal(run(["--check"], db, (line) => lines.push(line)), 1);
    assert.equal(run(["--audit"], db, () => {}), 0);
    assert.equal(snapshot(), before);
    assert.match(lines.join("\n"), /blog blog_posts\.blog_content: 1 row/);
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
    insert("blog_posts", ["slug", "blog_content"], ["b1", "## Head\n\nPlain **text**."]);
    const { failures, warnings } = checkReport(auditRichText(db));
    assert.deepStrictEqual(failures, []);
    assert.deepStrictEqual(warnings, []);
    assert.equal(run(["--check"], db, () => {}), 0);
  });

  test("each unconvertible class fails the check", () => {
    const cases = {
      hashLine: "#### Too deep",
      rawHtml: "A <i>tag</i>.",
      strayShortcode: '[video id="short" title="x"]',
      markerInHeading: "## Head[mla:1]",
      markerInList: "- item[mla:1]",
      markerInTable: "| A | B |\n|---|---|\n| cell[mla:1] | x |",
      unknownMla: "Cited[mla:999999].",
      unknownFn: "Noted[fn:2].",
    };
    for (const [name, body] of Object.entries(cases)) {
      db = createTestDb();
      insert("blog_posts", ["slug", "blog_content"], ["b1", body]);
      const { failures } = checkReport(auditRichText(db));
      assert.ok(failures.length >= 1, name);
      assert.equal(run(["--check"], db, () => {}), 1, name);
      assert.equal(run(["--audit"], db, () => {}), 0, name);
    }
  });

  test("a pull quote or video outside a blog post fails", () => {
    insert("evidence", ["title", "slug", "description"], [
      "E", "ev1", "[pullquote]Words.[/pullquote]",
    ]);
    const { failures } = checkReport(auditRichText(db));
    assert.equal(failures.length, 1);
    assert.match(failures[0], /pull quote/);
  });

  test("breakout and headings warnings do not fail the check", () => {
    const essayId = insert(
      "context_essays",
      ["slug", "essay_content", "essay_headings"],
      ["e1", "Plain.", "Intro"],
    );
    insert(
      "essay_breakouts",
      ["context_essay_id", "sort_order", "title", "content"],
      [essayId, 0, "Aside", "Text."],
    );
    const { failures, warnings } = checkReport(auditRichText(db));
    assert.deepStrictEqual(failures, []);
    assert.equal(warnings.length, 2);
    assert.equal(run(["--check"], db, () => {}), 0);
  });
});

describe("check-rich-text documents", () => {
  const document = (...content) =>
    JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content }] });
  const text = (value) => ({ type: "text", text: value });

  function insertDocument(slug, body, plain) {
    return insert(
      "blog_posts",
      ["slug", "blog_content", "blog_content_format", "blog_content_plain"],
      [slug, body, "document", plain],
    );
  }

  test("a linked citation with a matching shadow passes", () => {
    const mlaId = insert("mla_sources", ["mla_book_title"], ["Book"]);
    const blogId = insertDocument("b1", document(text("Cited."), { type: "mla", sourceId: mlaId }), "Cited.");
    insert("blog_post_mla_sources", ["blog_post_id", "mla_source_id"], [blogId, mlaId]);
    const report = auditRichText(db);
    assert.equal(report.documents.checked, 1);
    assert.deepStrictEqual(checkReport(report).failures, []);
  });

  test("unlinked and missing nodes, stale shadows and bad documents fail", () => {
    const mlaId = insert("mla_sources", ["mla_book_title"], ["Book"]);
    const unlinked = insertDocument(
      "b1",
      document(text("A."), { type: "mla", sourceId: mlaId }, { type: "identifier", identifierId: 999999 }),
      "A.",
    );
    const stale = insertDocument("b2", document(text("New words.")), "Old words.");
    const invalid = insertDocument("b3", "not json", "");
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

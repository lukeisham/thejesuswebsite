// Tests for scripts/convert-markdown-to-rich-text.js — invented fixtures
// per construct and per unconvertible case, plain-text equality against
// the markdown shadow, dry-run writing nothing, apply refusing without
// its approval flag, a second apply changing nothing, and migration 061
// plus conversion over a fixture database copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");
const {
  convertMarkdown,
  convertDatabase,
  parseArgs,
  run,
  hashBody,
} = require("../scripts/convert-markdown-to-rich-text");
const { plainTextFromMarkdown } = require("../lib/rich-text-document");
const { createTestDb } = require("./helpers/db");

const LINKED = {
  footnotes: [{ content: "A note." }],
  mlaLinked: new Set([7]),
  mlaKnown: new Set([7, 8]),
  idLinked: new Set([12]),
  idKnown: new Set([12, 13]),
};

describe("convertMarkdown: constructs", () => {
  const fixtures = [
    "# One\n\n## Two\n\n### Three",
    "Para **bold *italic*** and *italic **bold** end* and `highlight`\\\\next line.",
    "- first\n- second\n\n3. three\n4. four",
    "> quoted **bold**\n> more",
    "| A {colspan:2} | {continue} | B |\n|{w:2}:---|:---:|---:|\n| x {rowspan:2} | y | z |\n| {continue} | y2 | z2 |",
    '[figure src="/a.webp" caption="Cap" align="right" size="100x50"]',
    '[figure src="/b.webp" caption="Cap" alt="Alt" credit="Credit"]',
    "Cited[mla:7] and noted[id:12] and footnoted[fn:1].",
    "Before.\n\n[figure src=\"/a.webp\" caption=\"Cap\"]\n\nAfter.",
  ];
  for (const fixture of fixtures) {
    test(`converts and plain text matches: ${fixture.slice(0, 40)}`, () => {
      const result = convertMarkdown(fixture, LINKED);
      assert.deepStrictEqual(result.problems, []);
      assert.equal(
        result.plain,
        plainTextFromMarkdown(fixture, { footnotes: LINKED.footnotes }),
      );
    });
  }

  test("heading mapping is # and ## to level 1, ### to level 2", () => {
    const { document } = convertMarkdown("# A\n\n## B\n\n### C", LINKED);
    assert.deepStrictEqual(document.blocks.map((b) => b.level), [1, 1, 2]);
  });

  test("table alignment, widths and spans are preserved", () => {
    const { document } = convertMarkdown(fixtures[4], LINKED);
    const [header, first, second] = document.blocks[0].rows;
    assert.deepStrictEqual(
      header.cells.map((c) => [c.header, c.align, c.colspan, c.colwidth]),
      [
        [true, "left", 2, [50, 25]],
        [true, "right", 1, [25]],
      ],
    );
    assert.equal(first.cells[0].rowspan, 2);
    assert.equal(second.cells.length, 2);
  });

  test("a legacy figure stamps alt from its caption; extended alt and credit win", () => {
    const legacy = convertMarkdown(fixtures[5], LINKED).document.blocks[0];
    assert.equal(legacy.alt, "Cap");
    assert.equal(legacy.credit, null);
    assert.equal(legacy.pictureId, null);
    const extended = convertMarkdown(fixtures[6], LINKED).document.blocks[0];
    assert.equal(extended.alt, "Alt");
    assert.equal(extended.credit, "Credit");
  });

  test("pictureId backfills by path when a registry map is given", () => {
    const { document } = convertMarkdown(fixtures[5], {
      ...LINKED,
      pictureIdBySrc: new Map([["/a.webp", 9]]),
    });
    assert.equal(document.blocks[0].pictureId, 9);
  });

  test("blog pull quote and video convert; plain text matches", () => {
    const fixture =
      '[pullquote]Memorable **bold**.[/pullquote]\n\n[video id="abc_DEF-123" title="A talk"]';
    const result = convertMarkdown(fixture, { ...LINKED, pullQuotes: true, videos: true });
    assert.deepStrictEqual(result.problems, []);
    assert.deepStrictEqual(result.document.blocks.map((b) => b.type), ["pullQuote", "video"]);
    assert.equal(result.plain, plainTextFromMarkdown(fixture));
  });

  test("markers become atomic nodes and the footnote text moves in", () => {
    const { document } = convertMarkdown(fixtures[7], LINKED);
    assert.deepStrictEqual(document.blocks[0].content, [
      { type: "text", text: "Cited" },
      { type: "mla", sourceId: 7 },
      { type: "text", text: " and noted" },
      { type: "identifier", identifierId: 12 },
      { type: "text", text: " and footnoted" },
      { type: "footnote", text: "A note." },
      { type: "text", text: "." },
    ]);
  });

  test("an empty or null body converts to the empty document", () => {
    for (const body of [null, "", "  \n "]) {
      const result = convertMarkdown(body, LINKED);
      assert.deepStrictEqual(result.document, {
        version: 1,
        blocks: [{ type: "paragraph", content: [] }],
      });
      assert.equal(result.plain, "");
    }
  });

  test("a plain-with-markers body reads no markdown and keeps line breaks", () => {
    const result = convertMarkdown("Line **one**\nline two\n\nAfter[id:12].", {
      ...LINKED,
      markdown: false,
    });
    assert.deepStrictEqual(result.problems, []);
    assert.equal(result.plain, "Line **one**\nline two\n\nAfter.");
    assert.equal(result.document.blocks[0].content[1].type, "hardBreak");
  });
});

describe("convertMarkdown: unconvertible constructs are listed, never guessed", () => {
  const cases = [
    ["#### Too deep", {}, "hash-line"],
    ["#x Not a heading", {}, "hash-line"],
    ["Text <b>html</b> here", {}, "raw-html"],
    ["# Head [mla:7]", {}, "marker-in-heading"],
    ["- item [id:12]", {}, "marker-in-list"],
    ["| A [mla:7] |\n|---|\n| x |", {}, "marker-in-table"],
    ["Unknown[mla:99]", {}, "unknown-mla"],
    ["Unlinked[mla:8]", {}, "unlinked-mla"],
    ["Unknown[id:99]", {}, "unknown-id"],
    ["Unlinked[id:13]", {}, "unlinked-id"],
    ["Past the list[fn:2]", {}, "unknown-footnote"],
    ["[mla:abc]", {}, "stray-shortcode"],
    ['[figure caption="No src"]', {}, "stray-shortcode"],
    ['[figure src="https://example.org/x.jpg" caption="Cap"]', {}, "invalid-document"],
    ["[pullquote]Memorable.[/pullquote]", {}, "pullquote-outside-blog"],
    ['[video id="abc_DEF-123" title="A talk"]', {}, "video-outside-blog"],
    ['[video id="short" title="A talk"]', { videos: true }, "stray-shortcode"],
    ["| A | B |\n|---|\n| x | y |", {}, "table-shape"],
  ];
  for (const [fixture, options, construct] of cases) {
    test(`${construct}: ${fixture.slice(0, 40)}`, () => {
      const result = convertMarkdown(fixture, { ...LINKED, ...options });
      assert.equal(result.document, null);
      assert.ok(
        result.problems.some((problem) => problem.construct === construct),
        JSON.stringify(result.problems),
      );
    });
  }
});

// A pre-061 database: only the tables and columns migration 061 and the
// converter touch, with the old body-indexed FTS in place.
function preMigrationDb() {
  const db = new Database(":memory:");
  db.exec(`
    CREATE TABLE context_essays (id INTEGER PRIMARY KEY, essay_title TEXT, essay_content TEXT, metadata_keywords TEXT);
    CREATE TABLE responses (id INTEGER PRIMARY KEY, response_title TEXT, response_content TEXT, metadata_keywords TEXT);
    CREATE TABLE historiography (id INTEGER PRIMARY KEY, essay_content TEXT);
    CREATE TABLE blog_posts (id INTEGER PRIMARY KEY, blog_title TEXT, blog_content TEXT, metadata_keywords TEXT);
    CREATE TABLE challenges (id INTEGER PRIMARY KEY, challenge_body TEXT, challenge_summary TEXT);
    CREATE TABLE evidence (id INTEGER PRIMARY KEY, title TEXT, description TEXT, primary_verse TEXT, metadata_keywords TEXT);
    CREATE TABLE collections (id INTEGER PRIMARY KEY, description TEXT);
    CREATE TABLE mla_sources (id INTEGER PRIMARY KEY);
    CREATE TABLE identifiers (id INTEGER PRIMARY KEY);
    CREATE VIRTUAL TABLE evidence_fts USING fts5(title, description, primary_verse, metadata_keywords, content='evidence', content_rowid='id');
    CREATE VIRTUAL TABLE responses_fts USING fts5(response_title, response_content, metadata_keywords, content='responses', content_rowid='id');
    CREATE VIRTUAL TABLE context_essays_fts USING fts5(essay_title, essay_content, metadata_keywords, content='context_essays', content_rowid='id');
    CREATE VIRTUAL TABLE blog_posts_fts USING fts5(blog_title, blog_content, metadata_keywords, content='blog_posts', content_rowid='id');
  `);
  for (const table of [
    "context_essay_mla_sources", "response_mla_sources", "historiography_mla_sources",
    "blog_post_mla_sources", "challenge_mla_sources", "evidence_mla_sources",
  ]) {
    const column = table.replace("_mla_sources", "_id").replace("context_essay", "context_essay");
    db.exec(`CREATE TABLE ${table} (${column} INTEGER, mla_source_id INTEGER)`);
  }
  for (const table of [
    "context_essay_identifiers", "response_identifiers", "historiography_identifiers",
    "blog_post_identifiers", "challenge_identifiers", "evidence_identifiers",
  ]) {
    const column = table.replace("_identifiers", "_id");
    db.exec(`CREATE TABLE ${table} (${column} INTEGER, identifier_id INTEGER)`);
  }
  for (const [table, column] of [
    ["essay_footnotes", "context_essay_id"],
    ["response_footnotes", "response_id"],
    ["historiography_footnotes", "historiography_id"],
  ]) {
    db.exec(
      `CREATE TABLE ${table} (id INTEGER PRIMARY KEY, ${column} INTEGER, sort_order INTEGER, content TEXT)`,
    );
  }
  return db;
}

function applyMigration(db) {
  const sql = fs.readFileSync(
    path.resolve(__dirname, "..", "..", "database", "migrations", "061_rich_text_body_format.sql"),
    "utf8",
  );
  db.exec(sql);
}

describe("migration 061 and conversion on a fixture database copy", () => {
  test("migration adds markers, shadows, originals and plain-indexed FTS", () => {
    const db = preMigrationDb();
    db.prepare("INSERT INTO context_essays (id, essay_title, essay_content) VALUES (1, 'T', 'Resurrection words')").run();
    db.prepare("INSERT INTO collections (id, description) VALUES (1, 'Plain description')").run();
    applyMigration(db);

    const essay = db.prepare("SELECT * FROM context_essays WHERE id = 1").get();
    assert.equal(essay.essay_content_format, "markdown");
    assert.equal(essay.essay_content_plain, "Resurrection words");
    const collection = db.prepare("SELECT * FROM collections WHERE id = 1").get();
    assert.equal(collection.description_format, "markdown");
    assert.equal(collection.description_plain, "Plain description");
    assert.ok(
      db.prepare("SELECT name FROM sqlite_master WHERE name = 'rich_text_originals'").get(),
    );
    const hits = db
      .prepare("SELECT rowid FROM context_essays_fts WHERE context_essays_fts MATCH '\"resurrection\"*'")
      .all();
    assert.deepStrictEqual(hits.map((h) => h.rowid), [1]);
    db.close();
  });

  test("dry-run writes nothing, apply needs approval, second apply is a no-op", () => {
    const db = preMigrationDb();
    db.prepare("INSERT INTO mla_sources (id) VALUES (7)").run();
    db.prepare(
      "INSERT INTO context_essays (id, essay_title, essay_content) VALUES (1, 'T', ?)",
    ).run("## Head\n\nCited[mla:7] words[fn:1].");
    db.prepare("INSERT INTO context_essay_mla_sources VALUES (1, 7)").run();
    db.prepare(
      "INSERT INTO essay_footnotes (context_essay_id, sort_order, content) VALUES (1, 0, 'A note.')",
    ).run();
    db.prepare(
      "INSERT INTO blog_posts (id, blog_title, blog_content) VALUES (1, 'B', '#### unconvertible')",
    ).run();
    db.prepare(
      "INSERT INTO evidence (id, title, description) VALUES (1, 'E', 'Plain description.')",
    ).run();
    applyMigration(db);

    const before = JSON.stringify(
      db.prepare("SELECT * FROM context_essays").all(),
    );
    const dry = convertDatabase(db);
    assert.equal(dry.totals.converted, 2);
    assert.equal(dry.totals.unconvertible, 1);
    assert.equal(JSON.stringify(db.prepare("SELECT * FROM context_essays").all()), before);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM rich_text_originals").get().n, 0);
    assert.ok(
      dry.problems.some(
        (p) => p.type === "blog" && p.recordId === 1 && p.construct === "hash-line",
      ),
    );

    assert.throws(() => convertDatabase(db, { apply: true }), /approval flag/);
    assert.equal(run(["--apply"], db, () => {}), 2);

    const applied = convertDatabase(db, { apply: true, approved: true });
    assert.equal(applied.totals.converted, 2);
    const essay = db.prepare("SELECT * FROM context_essays WHERE id = 1").get();
    assert.equal(essay.essay_content_format, "document");
    assert.equal(JSON.parse(essay.essay_content).version, 1);
    assert.equal(essay.essay_content_plain, "Head\n\nCited words [A note.].");
    const blog = db.prepare("SELECT * FROM blog_posts WHERE id = 1").get();
    assert.equal(blog.blog_content_format, "markdown");
    assert.equal(blog.blog_content, "#### unconvertible");

    const originals = db.prepare("SELECT * FROM rich_text_originals ORDER BY table_name").all();
    assert.equal(originals.length, 2);
    for (const original of originals) {
      assert.equal(original.original_hash, hashBody(original.original_body));
    }

    const second = convertDatabase(db, { apply: true, approved: true });
    assert.equal(second.totals.converted, 0);
    assert.equal(second.totals.skippedDocument, 2);
    assert.equal(second.totals.unconvertible, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM rich_text_originals").get().n, 2);
    db.close();
  });

  test("conversion over a fresh schema database reports per-field counts", () => {
    const db = createTestDb();
    db.prepare(
      "INSERT INTO challenges (slug, academic_popular, challenge_title, challenge_body, challenge_summary, published_draft) VALUES ('c', 'academic', 'C', '**Body**', 'Summary', 1)",
    ).run();
    const report = convertDatabase(db, { apply: true, approved: true });
    const body = report.fields.find((f) => f.field === "challenge_body");
    const summary = report.fields.find((f) => f.field === "challenge_summary");
    assert.deepStrictEqual([body.converted, summary.converted], [1, 1]);
    const row = db.prepare("SELECT * FROM challenges").get();
    assert.equal(row.challenge_body_format, "document");
    assert.equal(row.challenge_summary_format, "document");
    assert.equal(row.challenge_body_plain, "Body");
    assert.equal(row.challenge_summary_plain, "Summary");
    db.close();
  });

  test("parseArgs defaults to dry-run", () => {
    assert.deepStrictEqual(parseArgs([]), { apply: false, approved: false, dbPath: null });
    assert.deepStrictEqual(parseArgs(["--apply", "--approved", "--db", "x.db"]), {
      apply: true, approved: true, dbPath: "x.db",
    });
    assert.equal(parseArgs(["--bogus"]), null);
  });
});

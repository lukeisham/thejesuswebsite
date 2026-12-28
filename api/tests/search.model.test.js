// Search model tests — uses node:test + node:assert with an in-memory SQLite
// database. Tests that searchOne returns the correct title field (not the
// full content body) and excludes unpublished rows.

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

// In-memory database with full schema + migrations applied.
const db = createTestDb();

// Mock the config module so search.model requires our test DB.
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: db,
};

const searchModel = require("../models/search.model");

// A body fixture is document JSON with its plain shadow beside it.
const docJson = (text) =>
  JSON.stringify({
    version: 1,
    blocks: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });

function seedEvidence(overrides = {}) {
  return db
    .prepare(
      `
    INSERT INTO evidence (title, slug, description, description_plain, metadata_keywords, published_draft)
    VALUES (?, ?, ?, ?, ?, ?)
  `,
    )
    .run(
      overrides.title || "Test Evidence",
      overrides.slug || "test-evidence",
      docJson(overrides.description || "Test description."),
      overrides.description || "Test description.",
      overrides.metadata_keywords || "test",
      overrides.published_draft ?? 1,
    ).lastInsertRowid;
}

function seedEssay(overrides = {}) {
  return db
    .prepare(
      `
    INSERT INTO context_essays (slug, essay_title, essay_content, essay_content_plain, metadata_keywords, essay_thumbnail, published_draft)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `,
    )
    .run(
      overrides.slug || "test-essay",
      overrides.essay_title || "Test Essay Title",
      docJson(overrides.essay_content || "Full essay body content here."),
      overrides.essay_content || "Full essay body content here.",
      overrides.metadata_keywords || "test",
      overrides.essay_thumbnail ?? null,
      overrides.published_draft ?? 1,
    ).lastInsertRowid;
}

function seedResponse(overrides = {}) {
  const challengeId =
    overrides.challenge_id ||
    db
      .prepare(
        "INSERT INTO challenges (slug, academic_popular, challenge_title, published_draft) VALUES ('ch', 'popular', 'Test Challenge', 1)",
      )
      .run().lastInsertRowid;

  return db
    .prepare(
      `
    INSERT INTO responses (slug, challenge_id, response_title, response_content, response_content_plain, response_thumbnail, published_draft)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `,
    )
    .run(
      overrides.slug || "test-response",
      challengeId,
      overrides.response_title || "Test Response Title",
      docJson(overrides.response_content || "Full response body content here."),
      overrides.response_content || "Full response body content here.",
      overrides.response_thumbnail ?? null,
      overrides.published_draft ?? 1,
    ).lastInsertRowid;
}

function seedBlog(overrides = {}) {
  return db
    .prepare(
      `
    INSERT INTO blog_posts (slug, blog_title, blog_content, blog_content_plain, blog_thumbnail, published_draft)
    VALUES (?, ?, ?, ?, ?, ?)
  `,
    )
    .run(
      overrides.slug || "test-blog",
      overrides.blog_title || "Test Blog Title",
      docJson(overrides.blog_content || "Full blog body content here."),
      overrides.blog_content || "Full blog body content here.",
      overrides.blog_thumbnail ?? null,
      overrides.published_draft ?? 1,
    ).lastInsertRowid;
}

function seedNews(overrides = {}) {
  return db
    .prepare(
      `
    INSERT INTO news_articles (slug, news_article_title, news_article_thumbnail, published_draft)
    VALUES (?, ?, ?, ?)
  `,
    )
    .run(
      overrides.slug || "test-news",
      overrides.news_article_title || "Test News Title",
      overrides.news_article_thumbnail ?? null,
      overrides.published_draft ?? 1,
    ).lastInsertRowid;
}

function clearAll() {
  db.exec("DELETE FROM evidence");
  db.exec("DELETE FROM context_essays");
  db.exec("DELETE FROM responses");
  db.exec("DELETE FROM blog_posts");
  db.exec("DELETE FROM challenges");
  db.exec("DELETE FROM news_articles");
  db.exec("DELETE FROM resources");
  db.exec("DELETE FROM pictures");
}

function seedPicture(overrides = {}) {
  return db
    .prepare(
      "INSERT INTO pictures (image_path, thumb_path, alt, credit) VALUES (?, ?, ?, ?)",
    )
    .run(
      overrides.image_path,
      overrides.thumb_path ?? null,
      overrides.alt ?? null,
      overrides.credit ?? null,
    ).lastInsertRowid;
}

function seedResource(overrides = {}) {
  return db
    .prepare(
      `
    INSERT INTO resources (list_key, resource_title, resource_url, resource_description, sort_order, published_draft, in_holding_pen, item_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `,
    )
    .run(
      overrides.list_key || "ot-verses",
      overrides.resource_title || "Test Resource",
      overrides.resource_url || null,
      overrides.resource_description || "Test description.",
      overrides.sort_order ?? 0,
      overrides.published_draft ?? 1,
      overrides.in_holding_pen ?? 0,
      overrides.item_type || "item",
    ).lastInsertRowid;
}

// ── searchOne() title field ───────────────────────────────────────────────────

describe("searchOne returns title, not body", () => {
  beforeEach(clearAll);

  test("evidence: has title, no content", () => {
    seedEvidence({
      title: "Resurrection Evidence",
      content: "LONG_BODY_TEXT_SHOULD_NOT_APPEAR",
    });
    const results = searchModel.searchOne("evidence", "Resurrection");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Resurrection Evidence");
    assert.equal(results[0].result_type, "evidence");
    assert.ok(!("content" in results[0]), "body content must not be present");
  });

  test("essays: has title, no essay_content", () => {
    seedEssay({
      essay_title: "Minimal Facts Argument",
      essay_content: "LONG_ESSAY_BODY",
    });
    const results = searchModel.searchOne("essays", "Minimal Facts");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Minimal Facts Argument");
    assert.ok(
      !("essay_content" in results[0]),
      "essay_content must not be present",
    );
  });

  test("responses: has title, no response_content", () => {
    seedResponse({
      response_title: "A Scholarly Reply",
      response_content: "LONG_RESPONSE_BODY",
    });
    const results = searchModel.searchOne("responses", "Scholarly");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "A Scholarly Reply");
    assert.ok(
      !("response_content" in results[0]),
      "response_content must not be present",
    );
  });

  test("blog: has title, no blog_content", () => {
    seedBlog({
      blog_title: "Blogging About History",
      blog_content: "LONG_BLOG_BODY",
    });
    const results = searchModel.searchOne("blog", "Blogging");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Blogging About History");
    assert.ok(
      !("blog_content" in results[0]),
      "blog_content must not be present",
    );
  });
});

// ── thumbnail column ──────────────────────────────────────────────────────────

describe("searchOne includes a thumbnail column", () => {
  beforeEach(clearAll);

  test("evidence: thumbnail comes from thumbnail_path", () => {
    seedEvidence({ title: "Thumbnail Evidence" });
    db.prepare("UPDATE evidence SET thumbnail_path = ? WHERE slug = ?").run(
      "/uploads/2026/07/abc_thumb.jpg",
      "test-evidence",
    );
    const results = searchModel.searchOne("evidence", "Thumbnail");
    assert.equal(results[0].thumbnail, "/uploads/2026/07/abc_thumb.jpg");
  });

  test("evidence: the registry derivative wins over thumbnail_path and the main path", () => {
    seedEvidence({ title: "Thumbnail Evidence" });
    db.prepare(
      "UPDATE evidence SET image = ?, thumbnail_path = ? WHERE slug = ?",
    ).run("/uploads/evidence.jpg", "/uploads/evidence-old-thumb.jpg", "test-evidence");
    seedPicture({
      image_path: "/uploads/evidence.jpg",
      thumb_path: "/uploads/evidence-thumb.jpg",
    });
    const results = searchModel.searchOne("evidence", "Thumbnail");
    assert.equal(results[0].thumbnail, "/uploads/evidence-thumb.jpg");
  });

  test("evidence: a GIF with no derivative falls back to the stored picture", () => {
    seedEvidence({ title: "Thumbnail Evidence" });
    db.prepare("UPDATE evidence SET image = ? WHERE slug = ?").run(
      "/uploads/evidence.gif",
      "test-evidence",
    );
    seedPicture({ image_path: "/uploads/evidence.gif", thumb_path: null });
    const results = searchModel.searchOne("evidence", "Thumbnail");
    assert.equal(results[0].thumbnail, "/uploads/evidence.gif");
  });

  test("blog: the registry derivative wins over the stored picture", () => {
    seedBlog({
      blog_title: "Thumbnail Blog",
      blog_thumbnail: "/uploads/2026/07/blog.jpg",
    });
    seedPicture({
      image_path: "/uploads/2026/07/blog.jpg",
      thumb_path: "/uploads/2026/07/blog-thumb.jpg",
    });
    const results = searchModel.searchOne("blog", "Thumbnail");
    assert.equal(results[0].thumbnail, "/uploads/2026/07/blog-thumb.jpg");
  });

  test("blog: an unregistered picture falls back to the stored path", () => {
    seedBlog({
      blog_title: "Thumbnail Blog",
      blog_thumbnail: "/uploads/2026/07/blog_thumb.jpg",
    });
    const results = searchModel.searchOne("blog", "Thumbnail");
    assert.equal(results[0].thumbnail, "/uploads/2026/07/blog_thumb.jpg");
  });

  test("news: a GIF with no derivative falls back to the stored picture", () => {
    seedNews({
      news_article_title: "Thumbnail News",
      news_article_thumbnail: "/uploads/2026/07/news.gif",
    });
    seedPicture({ image_path: "/uploads/2026/07/news.gif", thumb_path: null });
    const results = searchModel.searchOne("news", "Thumbnail");
    assert.equal(results[0].thumbnail, "/uploads/2026/07/news.gif");
  });

  test("essays: thumbnail is the registry derivative of essay_thumbnail", () => {
    seedEssay({
      essay_title: "Thumbnail Essay",
      essay_thumbnail: "/uploads/essay.jpg",
    });
    seedPicture({
      image_path: "/uploads/essay.jpg",
      thumb_path: "/uploads/essay-thumb.jpg",
    });
    const results = searchModel.searchOne("essays", "Thumbnail");
    assert.equal(results[0].thumbnail, "/uploads/essay-thumb.jpg");
  });

  test("essays: no thumbnail set surfaces as null, not a missing key", () => {
    seedEssay({ essay_title: "Thumbnail Essay" });
    const results = searchModel.searchOne("essays", "Thumbnail");
    assert.ok("thumbnail" in results[0]);
    assert.equal(results[0].thumbnail, null);
  });

  test("responses: thumbnail is the registry derivative of response_thumbnail", () => {
    seedResponse({
      response_title: "Thumbnail Response",
      response_thumbnail: "/uploads/response.jpg",
    });
    seedPicture({
      image_path: "/uploads/response.jpg",
      thumb_path: "/uploads/response-thumb.jpg",
    });
    const results = searchModel.searchOne("responses", "Thumbnail");
    assert.equal(results[0].thumbnail, "/uploads/response-thumb.jpg");
  });

  test("responses: a GIF with no derivative falls back to the stored picture", () => {
    seedResponse({
      response_title: "Thumbnail Response",
      response_thumbnail: "/uploads/response.gif",
    });
    seedPicture({ image_path: "/uploads/response.gif", thumb_path: null });
    const results = searchModel.searchOne("responses", "Thumbnail");
    assert.equal(results[0].thumbnail, "/uploads/response.gif");
  });

  test("evidence: null thumbnail_path surfaces as null, not a missing key", () => {
    seedEvidence({ title: "No Thumb Evidence" });
    const results = searchModel.searchOne("evidence", "No Thumb");
    assert.ok("thumbnail" in results[0]);
    assert.equal(results[0].thumbnail, null);
  });
});

// ── Excludes unpublished rows ─────────────────────────────────────────────────

describe("searchOne excludes unpublished rows", () => {
  beforeEach(clearAll);

  test("does not return draft evidence", () => {
    seedEvidence({ title: "Published Evidence", published_draft: 1 });
    seedEvidence({
      slug: "draft-ev",
      title: "Draft Evidence",
      published_draft: 0,
    });
    const results = searchModel.searchOne("evidence", "Evidence");
    const titles = results.map((r) => r.title);
    assert.ok(titles.includes("Published Evidence"));
    assert.ok(!titles.includes("Draft Evidence"));
  });

  test("does not return draft essays", () => {
    seedEssay({
      slug: "pub-essay",
      essay_title: "Published Essay",
      published_draft: 1,
    });
    seedEssay({
      slug: "draft-essay",
      essay_title: "Draft Essay",
      published_draft: 0,
    });
    const results = searchModel.searchOne("essays", "Essay");
    const titles = results.map((r) => r.title);
    assert.ok(titles.includes("Published Essay"));
    assert.ok(!titles.includes("Draft Essay"));
  });

  test("does not return a parked (holding-pen) ot-verses resource", () => {
    seedResource({
      resource_title: "Filed Verse",
      list_key: "ot-verses",
      published_draft: 1,
      in_holding_pen: 0,
    });
    seedResource({
      resource_title: "Parked Verse",
      list_key: "ot-verses",
      published_draft: 1,
      in_holding_pen: 1,
    });
    const results = searchModel.searchOne("bible-verses", "Verse");
    const titles = results.map((r) => r.title);
    assert.ok(titles.includes("Filed Verse"));
    assert.ok(!titles.includes("Parked Verse"));
  });

  test("does not return a subheading row as an ot-verses search result", () => {
    seedResource({
      resource_title: "Real Verse",
      list_key: "ot-verses",
      published_draft: 1,
      item_type: "item",
    });
    seedResource({
      resource_title: "Verse Section Heading",
      list_key: "ot-verses",
      published_draft: 1,
      item_type: "subheading",
    });
    const results = searchModel.searchOne("bible-verses", "Verse");
    const titles = results.map((r) => r.title);
    assert.ok(titles.includes("Real Verse"));
    assert.ok(!titles.includes("Verse Section Heading"));
  });
});

// ── Prototype-key guard ───────────────────────────────────────────────────────

describe("searchOne rejects prototype-inherited keys", () => {
  test("returns [] for 'constructor' instead of crashing", () => {
    const results = searchModel.searchOne("constructor", "anything");
    assert.deepEqual(results, []);
  });

  test("returns [] for 'toString' instead of crashing", () => {
    const results = searchModel.searchOne("toString", "anything");
    assert.deepEqual(results, []);
  });

  test("search with constructor type returns [] instead of crashing", () => {
    const results = searchModel.search("anything", "constructor");
    assert.deepEqual(results, []);
  });
});

// ── Quoted phrase vs unquoted matching ────────────────────────────────────────

describe("quoted phrases match adjacency and order", () => {
  beforeEach(clearAll);

  test("quoted phrase matches only rows with words adjacent and in order", () => {
    seedEvidence({
      slug: "pilate-ev",
      title: "Pontius Pilate",
      description: "Pontius Pilate was the governor.",
    });
    seedEvidence({
      slug: "other-ev",
      title: "Pilate and Pontius",
      description: "Pontius appears later after Pilate in this text.",
    });

    const phraseResults = searchModel.searchOne("evidence", '"Pontius Pilate"');
    // Only the first row has the words adjacent and in order.
    assert.equal(phraseResults.length, 1);
    assert.equal(phraseResults[0].title, "Pontius Pilate");
  });

  test("unquoted words match rows with the words anywhere", () => {
    seedEvidence({
      slug: "pilate-ev",
      title: "Pontius Pilate",
      description: "Pontius Pilate was the governor.",
    });
    seedEvidence({
      slug: "other-ev",
      title: "Pilate and Pontius",
      description: "Pontius appears later after Pilate in this text.",
    });

    const unquotedResults = searchModel.searchOne("evidence", "Pontius Pilate");
    // Both rows contain both words (unquoted = AND of prefix tokens).
    assert.equal(unquotedResults.length, 2);
  });
});

// ── Prefix matching ───────────────────────────────────────────────────────────

describe("bare partial word prefix-matches", () => {
  beforeEach(clearAll);

  test("resur prefix-matches Resurrection", () => {
    seedEvidence({
      slug: "resurrection-ev",
      title: "Resurrection Evidence",
      description: "Evidence for the Resurrection of Jesus.",
    });

    const results = searchModel.searchOne("evidence", "resur");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Resurrection Evidence");
  });

  test("partial word matches across essays", () => {
    seedEssay({
      slug: "minimal-facts",
      essay_title: "Minimal Facts Argument",
      essay_content: "The minimal facts approach to the resurrection.",
    });

    const results = searchModel.searchOne("essays", "mini");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Minimal Facts Argument");
  });
});

// ── OR fallback for near-miss queries ─────────────────────────────────────────

describe("OR fallback returns partial matches", () => {
  beforeEach(clearAll);

  test("multi-word query where one word matches nothing still returns hits for the other", () => {
    seedEvidence({
      slug: "resurrection-ev",
      title: "Resurrection Evidence",
      description: "Historical evidence for the resurrection.",
    });

    // "Resurrection" matches; "xyzzy" matches nothing.
    // The strict AND pass returns 0, then OR fallback finds the resurrection row.
    const results = searchModel.searchOne("evidence", "Resurrection xyzzy");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Resurrection Evidence");
  });

  test("OR fallback preserves exact phrase tokens", () => {
    seedEvidence({
      slug: "pilate-ev",
      title: "Pontius Pilate",
      description: "Pontius Pilate was the governor.",
    });
    seedEvidence({
      slug: "other-ev",
      title: "Some Other Evidence",
      description: "This has neither Pontius nor Pilate.",
    });

    // The phrase '"Pontius Pilate"' + nonsense word triggers OR fallback.
    const results = searchModel.searchOne("evidence", '"Pontius Pilate" xyzzy');
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Pontius Pilate");
  });
});

// ── Hostile input safety ──────────────────────────────────────────────────────

describe("hostile input returns [] or results without throwing", () => {
  test('" OR injection returns []', () => {
    const results = searchModel.searchOne("evidence", '" OR ');
    assert.deepEqual(results, []);
  });

  test("* wildcard returns []", () => {
    const results = searchModel.searchOne("evidence", "*");
    assert.deepEqual(results, []);
  });

  test("NOT ( parentheses returns []", () => {
    const results = searchModel.searchOne("evidence", "NOT (");
    assert.deepEqual(results, []);
  });

  test("unbalanced quotes returns []", () => {
    const results = searchModel.searchOne("evidence", '"unbalanced');
    assert.deepEqual(results, []);
  });

  test("empty string returns []", () => {
    const results = searchModel.searchOne("evidence", "");
    assert.deepEqual(results, []);
  });

  test("whitespace-only returns []", () => {
    const results = searchModel.searchOne("evidence", "   ");
    assert.deepEqual(results, []);
  });

  test("double-quote only returns []", () => {
    const results = searchModel.searchOne("evidence", '"');
    assert.deepEqual(results, []);
  });
});

// ── FTS update propagation ────────────────────────────────────────────────────

describe("FTS update triggers propagate title changes to index", () => {
  beforeEach(clearAll);

  test("resource title update propagates to FTS index", () => {
    const id = seedResource({
      resource_title: "Original Resource Title",
      list_key: "ot-verses",
    });

    // Verify the original title is searchable.
    let results = searchModel.searchOne("bible-verses", "Original");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Original Resource Title");

    // Update the title.
    db.prepare("UPDATE resources SET resource_title = ? WHERE id = ?").run(
      "Updated Resource Title",
      id,
    );

    // Old title should no longer be searchable.
    results = searchModel.searchOne("bible-verses", "Original");
    assert.equal(results.length, 0, "old title should no longer be indexed");

    // New title should be searchable.
    results = searchModel.searchOne("bible-verses", "Updated");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Updated Resource Title");
  });

  test("news article title update propagates to FTS index", () => {
    const id = seedNews({
      news_article_title: "Original News Title",
      slug: "original-news",
    });

    // Verify the original title is searchable.
    let results = searchModel.searchOne("news", "Original");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Original News Title");

    // Update the title.
    db.prepare(
      "UPDATE news_articles SET news_article_title = ? WHERE id = ?",
    ).run("Updated News Title", id);

    // Old title should no longer be searchable.
    results = searchModel.searchOne("news", "Original");
    assert.equal(results.length, 0, "old title should no longer be indexed");

    // New title should be searchable.
    results = searchModel.searchOne("news", "Updated");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Updated News Title");
  });

  test("news article metadata_keywords update propagates to FTS index", () => {
    const id = seedNews({
      news_article_title: "Keyword Test News",
      slug: "keyword-news",
    });

    // Seed with empty keywords, verify title is still searchable.
    let results = searchModel.searchOne("news", "Keyword");
    assert.ok(results.length > 0);

    // Update keywords with a unique value.
    db.prepare(
      "UPDATE news_articles SET metadata_keywords = ? WHERE id = ?",
    ).run("unique_kw_xyz_123", id);

    // The unique keyword should now be searchable.
    results = searchModel.searchOne("news", "unique_kw_xyz");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Keyword Test News");
  });
});

// ── Fresh-schema search smoke test ────────────────────────────────────────────

describe("search returns results for news and bible-verses on fresh schema", () => {
  beforeEach(clearAll);

  test("news search returns results on fresh db", () => {
    seedNews({
      news_article_title: "Breaking News Story",
      slug: "breaking-news",
    });
    const results = searchModel.searchOne("news", "Breaking");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Breaking News Story");
    assert.equal(results[0].result_type, "news");
  });

  test("bible-verses search returns results on fresh db", () => {
    seedResource({
      resource_title: "Psalm Twenty Three",
      list_key: "ot-verses",
    });
    const results = searchModel.searchOne("bible-verses", "Psalm");
    assert.ok(results.length > 0);
    assert.equal(results[0].title, "Psalm Twenty Three");
    assert.equal(results[0].result_type, "bible-verses");
  });
});

// ── Document bodies search through the plain shadow ─────────────────────────

describe("search snippets come from the plain shadow", () => {
  beforeEach(clearAll);

  test("a document essay is found by its words and its snippet holds no JSON", () => {
    const document = JSON.stringify({
      version: 1,
      blocks: [{
        type: "paragraph",
        content: [{ type: "text", text: "The resurrection appearances are early." }],
      }],
    });
    db.prepare(
      `INSERT INTO context_essays
         (slug, essay_title, essay_content, essay_content_plain, published_draft)
       VALUES (?, ?, ?, ?, 1)`,
    ).run("doc-essay", "Document Essay", document, "The resurrection appearances are early.");

    const results = searchModel.searchOne("essays", "resurrection");
    assert.equal(results.length, 1);
    assert.match(results[0].snippet, /<mark>resurrection<\/mark>/i);
    assert.ok(!results[0].snippet.includes("{"), results[0].snippet);
    assert.ok(!results[0].snippet.includes("blocks"), results[0].snippet);
    // The JSON structure itself is not indexed.
    assert.equal(searchModel.searchOne("essays", "blocks").length, 0);
    assert.equal(searchModel.searchOne("essays", "paragraph").length, 0);
  });

  test("updating the shadow moves the index with it", () => {
    const id = db.prepare(
      `INSERT INTO blog_posts
         (slug, blog_title, blog_content, blog_content_plain, published_draft)
       VALUES (?, ?, ?, ?, 1)`,
    ).run("doc-blog", "Document Blog", '{"version":1,"blocks":[]}', "Alpha words here.")
      .lastInsertRowid;
    assert.equal(searchModel.searchOne("blog", "Alpha").length, 1);
    db.prepare("UPDATE blog_posts SET blog_content_plain = ? WHERE id = ?")
      .run("Beta words here.", id);
    assert.equal(searchModel.searchOne("blog", "Alpha").length, 0);
    assert.equal(searchModel.searchOne("blog", "Beta").length, 1);
  });
});

describe("search: fuzzy mode", () => {
  beforeEach(() => db.prepare("DELETE FROM evidence").run());

  test("finds a misspelt word that exact mode misses", () => {
    seedEvidence({ title: "Pilate inscription", slug: "pilate" });
    assert.equal(searchModel.searchOne("evidence", "inscrption", 25).length, 0);
    const [hit] = searchModel.searchOne("evidence", "inscrption", 25, true);
    assert.equal(hit.slug, "pilate");
    assert.match(hit.snippet, /<mark>inscription<\/mark>/i);
  });

  test("lists typed matches before near misses, and no drafts", () => {
    seedEvidence({ title: "Gallio", slug: "near", description: "Gallic wars." });
    seedEvidence({ title: "Gallia", slug: "typed", description: "Gallia." });
    seedEvidence({ title: "Gallia draft", slug: "draft", published_draft: 0 });
    const slugs = searchModel.searchOne("evidence", "gallia", 25, true).map((r) => r.slug);
    assert.deepEqual(slugs, ["typed", "near"]);
  });
});

describe("witness search", () => {
  test("finds a published witness by its current title and never a draft", () => {
    db.exec(`INSERT INTO witnesses (witness_type, witness_code, slug, title, description_plain, published_draft) VALUES
      ('external', 'EW-001', 'zebulon', 'Zebulon letter', 'words', 1),
      ('external', 'EW-002', 'hidden', 'Zebulon draft', 'words', 0)`);
    assert.deepEqual(searchModel.searchOne("witnesses", "zebulon").map((r) => r.slug), ["zebulon"]);
    db.exec("UPDATE witnesses SET title = 'Naphtali letter' WHERE slug = 'zebulon'");
    assert.equal(searchModel.searchOne("witnesses", "naphtali").length, 1);
    assert.equal(searchModel.searchOne("witnesses", "zebulon").length, 0);
  });
});

describe("sites and evidence filters", () => {
  test("a published site is found, and a draft is not", () => {
    const add = db.prepare(
      "INSERT INTO archaeological_sites (slug, title, published_draft) VALUES (?, ?, ?)",
    );
    add.run("capernaum-dig", "Capernaum excavation", 1);
    add.run("capernaum-draft", "Capernaum draft", 0);
    assert.deepEqual(searchModel.search("capernaum", "sites").map((r) => r.slug), ["capernaum-dig"]);
  });

  test("a filter keeps only the evidence that has its value", () => {
    const id = seedEvidence({ title: "Bethsaida one", slug: "bethsaida-one" });
    seedEvidence({ title: "Bethsaida two", slug: "bethsaida-two" });
    db.prepare("UPDATE evidence SET map_location = 'Galilee' WHERE id = ?").run(id);
    const found = searchModel.search("bethsaida", null, 25, false, { map_location: "Galilee" });
    assert.deepEqual(found.map((r) => r.slug), ["bethsaida-one"]);
    assert.deepEqual(searchModel.search("bethsaida", "essays", 25, false, { map_location: "Galilee" }), []);
  });
});

describe("search: world events", () => {
  beforeEach(() => db.exec("DELETE FROM world_events"));

  const titles = (word) => searchModel.search(word, "world-events").map((hit) => hit.title);
  const add = (slug, title, published) =>
    db.prepare("INSERT INTO world_events (code, slug, title, published_draft) VALUES (?, ?, ?, ?)")
      .run(slug, slug, title, published).lastInsertRowid;

  test("finds a published event, not a draft, and follows an edited title", () => {
    const id = add("shown", "Vesuvius erupts", 1);
    add("draft", "Vesuvius draft", 0);
    assert.deepEqual(titles("Vesuvius"), ["Vesuvius erupts"]);
    db.prepare("UPDATE world_events SET title = ? WHERE id = ?").run("Pompeii buried", id);
    assert.deepEqual(titles("Pompeii"), ["Pompeii buried"]);
    assert.deepEqual(titles("Vesuvius"), []);
  });
});

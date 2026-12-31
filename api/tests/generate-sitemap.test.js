// Sitemap generator tests — uses node:test + node:assert with an in-memory
// SQLite database. Tests that the generator produces well-formed XML, includes
// published detail slugs, excludes unpublished rows, lists section index URLs,
// and dates each page by its content (setup/ARCHITECTURE/publishing.md, row 15).

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const fs = require("fs");
const os = require("os");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

// In-memory database with full schema applied.
const db = createTestDb();

// Mock the config module so the generator uses our test DB.
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: db,
};

const { execFileSync } = require("child_process");
const { buildSitemap, renderXml, writeSitemap, sectionFile, SECTION_PAGES } = require("../scripts/generate-sitemap");

const REPO_DIR = path.resolve(__dirname, "..", "..");

// ── Helpers ─────────────────────────────────────────────────────────────────

function seedEvidence(overrides = {}) {
  return db
    .prepare(
      `INSERT INTO evidence (title, slug, published_draft)
       VALUES (?, ?, ?)`,
    )
    .run(
      overrides.title || "Test Evidence",
      overrides.slug || "test-evidence",
      overrides.published_draft ?? 1,
    );
}

function seedEssay(overrides = {}) {
  return db
    .prepare(
      `INSERT INTO context_essays (slug, essay_title, published_draft)
       VALUES (?, ?, ?)`,
    )
    .run(
      overrides.slug || "test-essay",
      overrides.essay_title || "Test Essay",
      overrides.published_draft ?? 1,
    );
}

function seedBlog(overrides = {}) {
  return db
    .prepare(
      `INSERT INTO blog_posts (slug, blog_title, published_draft)
       VALUES (?, ?, ?)`,
    )
    .run(
      overrides.slug || "test-blog",
      overrides.blog_title || "Test Blog",
      overrides.published_draft ?? 1,
    );
}

function clearAll() {
  const tables = [
    "evidence",
    "context_essays",
    "responses",
    "blog_posts",
    "historiography",
    "challenges",
    "news_articles",
    "archaeological_sites",
  ];
  for (const t of tables) {
    db.exec(`DELETE FROM ${t}`);
  }
}

// ── Well-formed XML ──────────────────────────────────────────────────────────

describe("sitemap XML output", () => {
  test("produces well-formed XML with XML declaration and urlset root", () => {
    const urls = [
      {
        loc: "https://thejesuswebsite.org/",
        lastmod: "2026-01-01",
        changefreq: "weekly",
        priority: "1.0",
      },
    ];
    const xml = renderXml(urls);

    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(
      xml.includes(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ),
    );
    assert.ok(xml.includes("</urlset>"));
    assert.ok(xml.includes("<loc>https://thejesuswebsite.org/</loc>"));
  });

  test("escapes XML special characters in URLs", () => {
    const urls = [
      {
        loc: "https://example.com/page?a=1&b=2",
        lastmod: "2026-01-01",
      },
    ];
    const xml = renderXml(urls);

    assert.ok(xml.includes("&amp;"));
    assert.ok(!xml.includes("&b=2")); // raw & should be escaped
  });
});

// ── Section / index pages ────────────────────────────────────────────────────

describe("sitemap includes section index pages", () => {
  test("includes the home page at priority 1.0", () => {
    const urls = buildSitemap();
    const home = urls.find((u) => u.loc === "https://thejesuswebsite.org/");
    assert.ok(home);
    assert.equal(home.priority, "1.0");
  });

  test("includes evidence index", () => {
    const urls = buildSitemap();
    const evidence = urls.find(
      (u) => u.loc === "https://thejesuswebsite.org/evidence/",
    );
    assert.ok(evidence);
  });

  test("includes all 15 resource category pages", () => {
    const urls = buildSitemap();
    const keys = [
      "sermons-and-sayings",
      "parables",
      "objects",
      "people",
      "sites",
      "ot-verses",
      "ot-predictions",
      "internal-witnesses",
      "external-witnesses",
      "places",
      "world-events",
      "miracles",
      "events",
      "apologetics",
      "manuscripts",
      "sources",
    ];
    for (const key of keys) {
      assert.ok(
        urls.some(
          (u) => u.loc === `https://thejesuswebsite.org/resources/${key}.html`,
        ),
        `missing sitemap entry for /resources/${key}.html`,
      );
    }
  });

  test("lists the collections contents page once and no hand-written page", () => {
    const locs = buildSitemap().map((u) => u.loc);
    assert.equal(locs.filter((l) => l === "https://thejesuswebsite.org/collections/").length, 1);
    assert.ok(!locs.some((l) => /\/collections\/[a-z-]+\.html$/.test(l)));
  });

  test("includes all 10 individual map and zoom pages", () => {
    const urls = buildSitemap();
    const mapPages = [
      "/evidence/maps/roman-empire.html",
      "/evidence/maps/levant.html",
      "/evidence/maps/judea.html",
      "/evidence/maps/galilee.html",
      "/evidence/maps/jerusalem.html",
      "/evidence/maps/roman-empire/zoom-roman-empire.html",
      "/evidence/maps/levant/zoom-levant.html",
      "/evidence/maps/judea/zoom-judea.html",
      "/evidence/maps/galilee/zoom-galilee.html",
      "/evidence/maps/jerusalem/zoom-jerusalem.html",
    ];
    for (const page of mapPages) {
      assert.ok(
        urls.some((u) => u.loc === `https://thejesuswebsite.org${page}`),
        `missing sitemap entry for ${page}`,
      );
    }
  });

  test("includes all debate section pages", () => {
    const urls = buildSitemap();
    const debatePages = [
      "https://thejesuswebsite.org/debate/historiography/",
      "https://thejesuswebsite.org/debate/popular-challenges.html",
      "https://thejesuswebsite.org/debate/academic-challenges.html",
    ];
    for (const page of debatePages) {
      assert.ok(
        urls.some((u) => u.loc === page),
        `missing sitemap entry for ${page}`,
      );
    }
  });

  test("uses the apex domain, not www", () => {
    const urls = buildSitemap();
    assert.ok(urls.every((u) => !u.loc.includes("www.")));
  });
});

// ── Published detail slugs ───────────────────────────────────────────────────

describe("sitemap includes published detail pages", () => {
  beforeEach(clearAll);

  test("includes published evidence slugs", () => {
    seedEvidence({ slug: "pilate-stone", published_draft: 1 });
    seedEvidence({ slug: "josephus-testimony", published_draft: 1 });

    const urls = buildSitemap();
    const detailUrls = urls.filter((u) => /\/evidence\/[^./]+$/.test(u.loc));

    assert.equal(detailUrls.length, 2);
    assert.ok(detailUrls.some((u) => u.loc.endsWith("/pilate-stone")));
    assert.ok(detailUrls.some((u) => u.loc.endsWith("/josephus-testimony")));
  });

  test("includes published essay slugs", () => {
    seedEssay({ slug: "minimal-facts", published_draft: 1 });

    const urls = buildSitemap();
    const essayUrls = urls.filter((u) =>
      u.loc.startsWith("https://thejesuswebsite.org/contextual-essays/"),
    );

    // Should have at least one detail URL (plus the section index).
    const detailUrls = essayUrls.filter(
      (u) => !u.loc.endsWith("/contextual-essays/"),
    );
    assert.ok(detailUrls.length >= 1);
    assert.ok(detailUrls.some((u) => u.loc.endsWith("/minimal-facts")));
  });

  test("includes published blog slugs", () => {
    seedBlog({ slug: "easter-apologetics", published_draft: 1 });

    const urls = buildSitemap();
    const blogUrls = urls.filter((u) =>
      u.loc.startsWith("https://thejesuswebsite.org/news-and-blog/blog/"),
    );

    const detailUrls = blogUrls.filter(
      (u) => !u.loc.endsWith("/news-and-blog/blog/"),
    );
    assert.ok(detailUrls.some((u) => u.loc.endsWith("/easter-apologetics")));
  });
});

// ── Excludes unpublished rows ────────────────────────────────────────────────

describe("sitemap excludes unpublished rows", () => {
  beforeEach(clearAll);

  test("does not include draft evidence", () => {
    seedEvidence({ slug: "published-item", published_draft: 1 });
    seedEvidence({ slug: "draft-item", published_draft: 0 });

    const urls = buildSitemap();
    const detailUrls = urls.filter((u) => /\/evidence\/[^./]+$/.test(u.loc));

    assert.equal(detailUrls.length, 1);
    assert.ok(detailUrls.some((u) => u.loc.endsWith("/published-item")));
    assert.ok(!detailUrls.some((u) => u.loc.endsWith("/draft-item")));
  });

  test("does not include draft essays", () => {
    seedEssay({ slug: "published-essay", published_draft: 1 });
    seedEssay({ slug: "draft-essay", published_draft: 0 });

    const urls = buildSitemap();
    const detailUrls = urls.filter(
      (u) =>
        u.loc.startsWith("https://thejesuswebsite.org/contextual-essays/") &&
        !u.loc.endsWith("/contextual-essays/"),
    );

    assert.equal(detailUrls.length, 1);
    assert.ok(detailUrls.some((u) => u.loc.endsWith("/published-essay")));
  });
});

// ── URL counts are reasonable ────────────────────────────────────────────────

describe("sitemap URL counts", () => {
  beforeEach(clearAll);

  test("section pages are always present even with no content", () => {
    const urls = buildSitemap();
    // Should have at least the 41 section pages (28 original + 10 map pages + 3 new debate pages).
    assert.ok(urls.length >= 41);
  });

  test("each published row generates one detail URL", () => {
    seedEvidence({ slug: "item-1", published_draft: 1 });
    seedEvidence({ slug: "item-2", published_draft: 1 });

    const urls1 = buildSitemap();
    const evidenceBefore = urls1.filter((u) =>
      /\/evidence\/[^./]+$/.test(u.loc),
    );
    assert.equal(evidenceBefore.length, 2);

    clearAll();
    seedEvidence({ slug: "only-one", published_draft: 1 });

    const urls2 = buildSitemap();
    const evidenceAfter = urls2.filter((u) =>
      /\/evidence\/[^./]+$/.test(u.loc),
    );
    assert.equal(evidenceAfter.length, 1);
  });
});

test("writeSitemap writes published rows only, to the given path", (t) => {
  clearAll();
  seedEvidence({ slug: "listed", published_draft: 1 });
  seedEvidence({ slug: "hidden", published_draft: 0 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sitemap-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "sitemap.xml");

  assert.equal(writeSitemap(file).ok, true);
  const xml = fs.readFileSync(file, "utf8");
  assert.match(xml, /\/evidence\/listed</);
  assert.doesNotMatch(xml, /\/evidence\/hidden</);
});

describe("sitemap witness pages", () => {
  test("lists a published witness and not a draft", () => {
    db.exec(`INSERT INTO witnesses (witness_type, witness_code, slug, title, published_draft) VALUES
      ('internal', 'IW-001', 'invented-letter', 'Invented letter', 1),
      ('internal', 'IW-002', 'invented-draft', 'Invented draft', 0)`);
    const locs = buildSitemap().map((u) => u.loc);
    assert.ok(locs.some((loc) => loc.endsWith("/resources/witnesses/invented-letter")));
    assert.ok(!locs.some((loc) => loc.endsWith("/invented-draft")));
  });
});

// ── Dates ────────────────────────────────────────────────────────────────────

describe("sitemap lastmod dates", () => {
  beforeEach(clearAll);

  const entry = (loc) => buildSitemap().find((u) => u.loc === `https://thejesuswebsite.org${loc}`);

  test("every section page is served by a file in frontend/", () => {
    const missing = SECTION_PAGES.map((page) => sectionFile(page.loc)).filter((file) => !fs.existsSync(path.join(REPO_DIR, file)));
    assert.deepEqual(missing, []);
  });

  test("a page that lists no records takes its file's last commit date", () => {
    const committed = execFileSync("git", ["log", "-1", "--format=%cI", "--", "frontend/about.html"], { cwd: REPO_DIR, encoding: "utf8" }).trim();
    assert.equal(entry("/about.html").lastmod, new Date(committed).toISOString().slice(0, 10));
  });

  test("a list page takes the date of its newest published record when that is later", () => {
    seedEvidence({ slug: "edited-later" });
    db.prepare("UPDATE evidence SET updated_at = '2099-03-04 10:00:00' WHERE slug = 'edited-later'").run();
    seedEvidence({ slug: "draft-even-later", published_draft: 0 });
    db.prepare("UPDATE evidence SET updated_at = '2099-05-06 10:00:00' WHERE slug = 'draft-even-later'").run();

    assert.equal(entry("/evidence/").lastmod, "2099-03-04");
    assert.equal(entry("/evidence/list.html").lastmod, "2099-03-04");
    assert.equal(entry("/evidence/site-map.html"), undefined);
    assert.notEqual(entry("/about.html").lastmod, "2099-03-04");
  });

  test("a record page takes the record's own updated date", () => {
    seedEvidence({ slug: "dated" });
    db.prepare("UPDATE evidence SET updated_at = '2026-11-12 08:00:00' WHERE slug = 'dated'").run();
    assert.equal(entry("/evidence/dated").lastmod, "2026-11-12");
  });

  test("a page with no known date has no lastmod, never today's date", () => {
    db.prepare("INSERT INTO news_articles (slug, news_article_title, published_draft) VALUES ('undated-news', 'Undated', 1)").run();
    seedEvidence({ slug: "no-date" });
    db.prepare("UPDATE evidence SET updated_at = NULL WHERE slug = 'no-date'").run();

    assert.equal(entry("/news-and-blog/news/undated-news").lastmod, null);
    assert.equal(entry("/evidence/no-date").lastmod, null);
    const xml = renderXml([{ loc: "https://thejesuswebsite.org/x", lastmod: null }]);
    assert.doesNotMatch(xml, /<lastmod>/);
  });
});

// Smoke tests for services/page-generator.js and the orphan cleanup of
// scripts/regenerate-pages.js. The database is in memory and the output
// directories are temporary (TEST-4); the config and content-pages modules are
// replaced in the module cache before the generator is required.

const { test, describe, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const os = require("os");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

const db = createTestDb();

const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: db,
};

// Pages are written to a temporary directory, never to frontend/ (TEST-4).
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "page-gen-test-"));

const realEvidenceTemplate = path.resolve(
  __dirname,
  "..",
  "..",
  "frontend",
  "evidence",
  "[slug].html",
);
const tempEvidenceDir = path.join(tmpDir, "evidence");
fs.mkdirSync(tempEvidenceDir, { recursive: true });
fs.copyFileSync(
  realEvidenceTemplate,
  path.join(tempEvidenceDir, "[slug].html"),
);

const realSiteTemplate = path.resolve(
  __dirname,
  "..",
  "..",
  "frontend",
  "evidence",
  "sites",
  "[slug].html",
);
const tempSitesDir = path.join(tmpDir, "sites");
fs.mkdirSync(tempSitesDir, { recursive: true });
fs.copyFileSync(realSiteTemplate, path.join(tempSitesDir, "[slug].html"));

const contentPagesPath = require.resolve(
  path.resolve(__dirname, "..", "config", "content-pages"),
);
const realContentPages = require("../config/content-pages");
Module._cache[contentPagesPath] = {
  id: contentPagesPath,
  filename: contentPagesPath,
  loaded: true,
  exports: {
    CONTENT_PAGES: {
      evidence: {
        ...realContentPages.CONTENT_PAGES.evidence,
        templatePath: path.join(tempEvidenceDir, "[slug].html"),
        outputDir: tempEvidenceDir,
      },
      sites: {
        ...realContentPages.CONTENT_PAGES.sites,
        templatePath: path.join(tempSitesDir, "[slug].html"),
        outputDir: tempSitesDir,
      },
      essays: {
        ...realContentPages.CONTENT_PAGES.essays,
        templatePath: path.join(tempEvidenceDir, "[slug].html"),
        outputDir: path.join(tmpDir, "contextual-essays"),
      },
      "blog-posts": {
        ...realContentPages.CONTENT_PAGES["blog-posts"],
        templatePath: path.join(tempEvidenceDir, "[slug].html"),
        outputDir: path.join(tmpDir, "news-and-blog", "blog"),
      },
      "popular-challenges": {
        ...realContentPages.CONTENT_PAGES["popular-challenges"],
        templatePath: path.join(tempEvidenceDir, "[slug].html"),
        outputDir: path.join(tmpDir, "popular-challenges"),
      },
    },
  },
};

const { generatePage, removePage } = require("../services/page-generator");

// ── Helpers ─────────────────────────────────────────────────────────────────

function seedEvidence(overrides = {}) {
  const description = overrides.description || "Test description.";
  return db
    .prepare(
      `INSERT INTO evidence
         (title, slug, description, description_plain, published_draft, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      overrides.title || "Test Evidence",
      overrides.slug || "test-evidence",
      JSON.stringify({
        version: 1,
        blocks: [{ type: "paragraph", content: [{ type: "text", text: description }] }],
      }),
      description,
      overrides.published_draft ?? 1,
      overrides.created_at || "2026-01-01T00:00:00Z",
    );
}

function clearAll() {
  db.exec("DELETE FROM evidence");
  db.exec("DELETE FROM context_essays");
  db.exec("DELETE FROM blog_posts");
  db.exec("DELETE FROM challenges");
  db.exec("DELETE FROM archaeological_sites");
}

afterEach(() => {
  for (const dir of [
    tempEvidenceDir,
    tempSitesDir,
    path.join(tmpDir, "contextual-essays"),
    path.join(tmpDir, "news-and-blog", "blog"),
  ]) {
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir);
      for (const f of files) {
        if (f !== "[slug].html") {
          fs.unlinkSync(path.join(dir, f));
        }
      }
    }
  }
});

// ── generatePage ─────────────────────────────────────────────────────────────

describe("generatePage", () => {
  beforeEach(clearAll);

  test("generates a file with the correct title in <title>", () => {
    seedEvidence({ slug: "test-item", title: "The Pilate Stone" });

    const result = generatePage("evidence", "test-item");
    assert.ok(result.ok);

    const output = fs.readFileSync(result.path, "utf8");
    assert.ok(
      output.includes(
        "<title>The Pilate Stone — Evidence — The Jesus Website</title>",
      ),
    );
  });

  test("output has exactly one <title> and one meta description", () => {
    seedEvidence({ slug: "one-head", title: "Single Head" });

    const result = generatePage("evidence", "one-head");
    assert.ok(result.ok);

    const output = fs.readFileSync(result.path, "utf8");
    assert.equal(output.match(/<title[\s>]/g).length, 1);
    assert.equal(output.match(/<meta\s+name="description"/g).length, 1);
  });

  test("no real template carries a <title>, or a description the generator also writes", () => {
    // The generator writes the <title> for every type, and the description
    // for types with a descriptionColumn. A static copy in a template would
    // appear twice in the generated page.
    for (const config of Object.values(realContentPages.CONTENT_PAGES)) {
      const template = fs.readFileSync(config.templatePath, "utf8");
      assert.doesNotMatch(
        template,
        /<title[\s>]/,
        `${config.templatePath} has a static <title>; page-generator.js writes it`,
      );
      if (config.descriptionColumn) {
        assert.doesNotMatch(
          template,
          /<meta\s+name="description"/,
          `${config.templatePath} has a static description; page-generator.js writes it`,
        );
      }
    }
  });

  test("the structured data of an evidence page, and of no other type, names the PURL", () => {
    const { lastInsertRowid } = seedEvidence({ slug: "cited" });
    db.prepare("INSERT INTO blog_posts (blog_title, slug, published_draft) VALUES ('Post', 'post', 1)").run();
    const record = (type, slug) => {
      const output = fs.readFileSync(generatePage(type, slug).path, "utf8");
      return JSON.parse(output.match(/<script type="application\/ld\+json">\s*(.*)\s*<\/script>/)[1]);
    };

    assert.equal(record("evidence", "cited").identifier, `https://thejesuswebsite.org/id/evidence/${lastInsertRowid}`);
    assert.ok(!("identifier" in record("blog-posts", "post")));
  });

  test("includes escaped OG tags", () => {
    seedEvidence({
      slug: "test-item",
      title: "Test & Evidence",
      description: 'A description with "quotes".',
    });

    const result = generatePage("evidence", "test-item");
    const output = fs.readFileSync(result.path, "utf8");

    assert.ok(output.includes("Test &amp; Evidence"));
    assert.ok(output.includes("&quot;quotes&quot;"));
    assert.ok(!output.includes("<title>Test & Evidence"));
  });

  test("includes the canonical URL", () => {
    seedEvidence({ slug: "test-item", title: "Test" });

    const result = generatePage("evidence", "test-item");
    const output = fs.readFileSync(result.path, "utf8");

    assert.ok(
      output.includes('href="https://thejesuswebsite.org/evidence/test-item"'),
    );
  });

  test("includes JSON-LD script", () => {
    seedEvidence({ slug: "test-item", title: "Test Item" });

    const result = generatePage("evidence", "test-item");
    const output = fs.readFileSync(result.path, "utf8");

    assert.ok(output.includes("application/ld+json"));
    assert.ok(output.includes('"@type":"CreativeWork"'));
    assert.ok(output.includes('"headline":"Test Item"'));
  });

  test("a title that holds </script> stays inside the JSON-LD block", () => {
    const title = "A </script><script>alert(1)</script> <!--<script> B";
    seedEvidence({ slug: "hostile", title });

    const output = fs.readFileSync(generatePage("evidence", "hostile").path, "utf8");
    const block = output.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];

    assert.ok(!block.includes("<"));
    assert.equal(JSON.parse(block).headline, title);
  });

  test("names the publisher, and writes it with the breadcrumb list in a kept block", () => {
    seedEvidence({ slug: "test-item", title: "Test Item" });

    const output = fs.readFileSync(generatePage("evidence", "test-item").path, "utf8");
    const [record, kept] = [...output.matchAll(/<script type="application\/ld\+json"( data-seo-keep)?>([\s\S]*?)<\/script>/g)];
    const graph = JSON.parse(kept[2])["@graph"];
    const publisher = graph.find((node) => node["@type"] === "Person");
    const trail = graph.find((node) => node["@type"] === "BreadcrumbList").itemListElement;

    assert.equal(record[1], undefined);
    assert.equal(kept[1], " data-seo-keep");
    assert.equal(JSON.parse(record[2]).publisher["@id"], publisher["@id"]);
    assert.equal(publisher.name, "Luke Isham");
    assert.deepEqual(
      trail.map((crumb) => [crumb.position, crumb.name, crumb.item]),
      [
        [1, "Home", "https://thejesuswebsite.org/"],
        [2, "Evidence", "https://thejesuswebsite.org/evidence/"],
        [3, "Test Item", "https://thejesuswebsite.org/evidence/test-item"],
      ],
    );
  });

  test("a title that holds replacement patterns is written as it is", () => {
    const title = "Cost $& and $' and $` and $$";
    seedEvidence({ slug: "dollars", title });

    const output = fs.readFileSync(generatePage("evidence", "dollars").path, "utf8");
    const block = output.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];

    assert.equal(JSON.parse(block).headline, title);
  });

  // The address mirrors the fetch in frontend/assets/js/api.js, which
  // api/tests/guide-publishing.test.js checks for every type.
  test("preloads the API read of the row, with crossorigin", () => {
    seedEvidence({ slug: "test-item", title: "Test Item" });

    const output = fs.readFileSync(generatePage("evidence", "test-item").path, "utf8");

    assert.ok(
      output.includes('<link rel="preload" as="fetch" crossorigin href="/api/evidence/test-item">'),
    );
  });

  test("the preload path follows the content type, not the page URL", () => {
    db.prepare(
      `INSERT INTO blog_posts (slug, blog_title, published_draft)
       VALUES (?, ?, ?)`,
    ).run("test-blog", "Blog Title", 1);

    const output = fs.readFileSync(generatePage("blog-posts", "test-blog").path, "utf8");

    assert.ok(output.includes('href="/api/blog-posts/test-blog"'));
  });

  test("the preload encodes a slug that has special characters", () => {
    seedEvidence({ slug: "odd slug&more", title: "Odd" });

    const output = fs.readFileSync(generatePage("evidence", "odd slug&more").path, "utf8");

    assert.ok(output.includes('href="/api/evidence/odd%20slug%26more"'));
    assert.ok(!output.includes('href="/api/evidence/odd slug'));
  });

  test("preloads the primary picture of an evidence row with its srcset", () => {
    seedEvidence({ slug: "pictured" });
    db.prepare(
      `UPDATE evidence SET image = ?, image_width = ?, image_height = ?, image_display_path = ?
       WHERE slug = ?`,
    ).run("/uploads/a.jpg", 1440, 785, "/uploads/a_720.jpg", "pictured");

    const output = fs.readFileSync(generatePage("evidence", "pictured").path, "utf8");

    assert.ok(
      output.includes(
        '<link rel="preload" as="image" fetchpriority="high" imagesrcset="/uploads/a_720.jpg 720w, /uploads/a.jpg 1440w" imagesizes="(max-width: 767px) calc(100vw - 32px), 720px">',
      ),
    );
  });

  test("preloads the storage copy alone, escaped, when there is no display copy", () => {
    seedEvidence({ slug: "plain-picture" });
    db.prepare("UPDATE evidence SET image = ? WHERE slug = ?").run('/uploads/a"b.jpg', "plain-picture");

    const output = fs.readFileSync(generatePage("evidence", "plain-picture").path, "utf8");

    assert.ok(
      output.includes('<link rel="preload" as="image" fetchpriority="high" href="/uploads/a&quot;b.jpg">'),
    );
  });

  test("writes no picture preload without a picture, or for another type", () => {
    seedEvidence({ slug: "no-picture" });
    db.prepare(
      "INSERT INTO blog_posts (slug, blog_title, blog_thumbnail, published_draft) VALUES (?, ?, ?, ?)",
    ).run("thumb-blog", "Blog", "/uploads/t.jpg", 1);

    for (const [type, slug] of [["evidence", "no-picture"], ["blog-posts", "thumb-blog"]]) {
      const output = fs.readFileSync(generatePage(type, slug).path, "utf8");
      assert.doesNotMatch(output, /as="image" fetchpriority="high" (href|imagesrcset)="\/uploads/);
    }
  });

  // Social previews need a full URL, so a stored `/uploads/...` path is made
  // absolute with the canonical site base.
  describe("social preview image", () => {
    const metaImage = (output, name) =>
      output.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)">`))?.[1];

    test("an absolute evidence picture is used unchanged for og:image and twitter:image", () => {
      seedEvidence({ slug: "abs-picture" });
      db.prepare("UPDATE evidence SET image = ? WHERE slug = ?").run(
        "https://cdn.example.test/abs.webp",
        "abs-picture",
      );

      const output = fs.readFileSync(generatePage("evidence", "abs-picture").path, "utf8");

      assert.equal(metaImage(output, "og:image"), "https://cdn.example.test/abs.webp");
      assert.equal(metaImage(output, "twitter:image"), "https://cdn.example.test/abs.webp");
    });

    test("a relative evidence picture becomes an absolute URL on the site", () => {
      seedEvidence({ slug: "rel-picture" });
      db.prepare("UPDATE evidence SET image = ? WHERE slug = ?").run("/uploads/x.webp", "rel-picture");

      const output = fs.readFileSync(generatePage("evidence", "rel-picture").path, "utf8");

      assert.equal(metaImage(output, "og:image"), "https://thejesuswebsite.org/uploads/x.webp");
      assert.equal(metaImage(output, "twitter:image"), "https://thejesuswebsite.org/uploads/x.webp");
    });

    test("an evidence row without a picture falls back to the site og_image", () => {
      const previous = db.prepare("SELECT og_image FROM site_settings WHERE id = 1").get().og_image;
      db.prepare("UPDATE site_settings SET og_image = ? WHERE id = 1").run("https://example.test/site-share.jpg");
      try {
        seedEvidence({ slug: "no-image" });

        const output = fs.readFileSync(generatePage("evidence", "no-image").path, "utf8");

        assert.equal(metaImage(output, "og:image"), "https://example.test/site-share.jpg");
        assert.equal(metaImage(output, "twitter:image"), "https://example.test/site-share.jpg");
      } finally {
        db.prepare("UPDATE site_settings SET og_image = ? WHERE id = 1").run(previous);
      }
    });

    test("a relative blog thumbnail becomes an absolute URL on the site", () => {
      db.prepare(
        "INSERT INTO blog_posts (slug, blog_title, blog_thumbnail, published_draft) VALUES (?, ?, ?, ?)",
      ).run("abs-thumb-blog", "Blog", "/uploads/2026/01/thumb.jpg", 1);

      const output = fs.readFileSync(generatePage("blog-posts", "abs-thumb-blog").path, "utf8");

      assert.equal(metaImage(output, "og:image"), "https://thejesuswebsite.org/uploads/2026/01/thumb.jpg");
      assert.equal(metaImage(output, "twitter:image"), "https://thejesuswebsite.org/uploads/2026/01/thumb.jpg");
    });
  });

  test("rejects an unpublished slug", () => {
    seedEvidence({
      slug: "draft-item",
      title: "Draft",
      published_draft: 0,
    });

    const result = generatePage("evidence", "draft-item");
    assert.ok(!result.ok);
    assert.ok(result.error.includes("No published row found"));
  });

  test("rejects an unknown content type", () => {
    const result = generatePage("nonexistent", "anything");
    assert.ok(!result.ok);
    assert.ok(result.error.includes("Unknown content type"));
  });

  test("rejects an empty slug", () => {
    const result = generatePage("evidence", "");
    assert.ok(!result.ok);
    assert.ok(result.error.includes("slug"));
  });

  test("does NOT include a second <h1> in the output", () => {
    // The template already has one <h1> — the SEO block must not add another.
    seedEvidence({ slug: "test-item", title: "Single H1 Test" });

    const result = generatePage("evidence", "test-item");
    const output = fs.readFileSync(result.path, "utf8");

    const h1Matches = output.match(/<h1[ >]/gi);
    // The template has exactly one <h1> — the sr-only page heading.
    assert.ok(h1Matches);
    assert.equal(h1Matches.length, 1);
  });

  test("generates page for type without description column", () => {
    db.prepare(
      `INSERT INTO context_essays (slug, essay_title, published_draft)
       VALUES (?, ?, ?)`,
    ).run("test-essay", "An Essay Title", 1);

    const result = generatePage("essays", "test-essay");
    assert.ok(result.ok);

    const output = fs.readFileSync(result.path, "utf8");
    assert.ok(output.includes("<title>An Essay Title"));
    assert.ok(!output.includes('<meta name="description"'));
  });

  test("generates page for type with extraWhere filter", () => {
    const insert = db.prepare(
      `INSERT INTO challenges (slug, challenge_title, academic_popular, published_draft)
       VALUES (?, ?, ?, 1)`,
    );
    insert.run("popular-one", "Popular One", "popular");
    insert.run("academic-one", "Academic One", "academic");

    const result = generatePage("popular-challenges", "popular-one");
    assert.ok(result.ok);
    assert.ok(
      fs.readFileSync(result.path, "utf8").includes("<title>Popular One — Popular Challenge"),
    );
    // The same table holds both kinds, so only extraWhere refuses this row.
    assert.ok(!generatePage("popular-challenges", "academic-one").ok);
  });

  // The API process lives across settings saves.
  test("uses a site name that was saved after an earlier page was built", () => {
    seedEvidence({ slug: "renamed", title: "Renamed" });
    const before = db.prepare("SELECT title FROM site_settings WHERE id = 1").get().title;
    generatePage("evidence", "renamed");
    try {
      db.prepare("UPDATE site_settings SET title = ? WHERE id = 1").run("New Name");
      const output = fs.readFileSync(generatePage("evidence", "renamed").path, "utf8");
      assert.ok(output.includes('og:site_name" content="New Name"'));
    } finally {
      db.prepare("UPDATE site_settings SET title = ? WHERE id = 1").run(before);
    }
  });
});

// ── removePage ───────────────────────────────────────────────────────────────

describe("body pre-render", () => {
  beforeEach(clearAll);

  function seedPrerendered() {
    seedEvidence({
      slug: "pre-item",
      title: "Stone <script>alert(1)</script> & co",
      description: "First paragraph.",
    });
    const document = {
      version: 1,
      blocks: [
        { type: "paragraph", content: [{ type: "text", text: "First <b>paragraph</b>." }] },
        { type: "figure", src: "/uploads/body.jpg", caption: "Body figure caption" },
        { type: "paragraph", content: [{ type: "text", text: "Second   paragraph." }] },
      ],
    };
    db.prepare(
      `UPDATE evidence
          SET description = ?, primary_verse = ?, secondary_verse = ?
        WHERE slug = ?`,
    ).run(JSON.stringify(document), "Micah 5:2", "Matthew 2:6", "pre-item");
    const result = generatePage("evidence", "pre-item");
    assert.ok(result.ok, result.error);
    return fs.readFileSync(result.path, "utf8");
  }

  const bodyOf = (page) => page.slice(page.indexOf("<body"));
  const headOf = (page) => page.slice(0, page.indexOf("</head>"));

  test("the title fills the h1 and the visible heading, escaped", () => {
    const body = bodyOf(seedPrerendered());
    const escaped = "Stone &lt;script&gt;alert(1)&lt;/script&gt; &amp; co";
    assert.ok(body.includes(`<h1 id="page-h1">${escaped}</h1>`), body);
    assert.ok(body.includes(`id="evidence-title">${escaped}</h2>`), body);
    assert.ok(!body.includes("<script>alert(1)"));
  });

  test("the description becomes escaped paragraphs and the verses plain lines", () => {
    const body = bodyOf(seedPrerendered());
    assert.ok(body.includes("<p>First &lt;b&gt;paragraph&lt;/b&gt;.</p>\n<p>Second paragraph.</p>"), body);
    // A body figure moves to the Pictures section when the script draws.
    assert.ok(!body.includes("Body figure caption"), body);
    assert.ok(body.includes("<p>Micah 5:2</p><p>Matthew 2:6</p>"), body);
  });

  test("footnote text is left out of the pre-rendered body", () => {
    seedEvidence({ slug: "noted-item" });
    const document = {
      version: 1,
      blocks: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "A claim." },
            { type: "footnote", text: "The note behind it." },
          ],
        },
      ],
    };
    db.prepare("UPDATE evidence SET description = ? WHERE slug = ?").run(JSON.stringify(document), "noted-item");
    const result = generatePage("evidence", "noted-item");
    assert.ok(result.ok, result.error);
    const body = bodyOf(fs.readFileSync(result.path, "utf8"));
    assert.ok(body.includes("<p>A claim.</p>"), body);
    assert.ok(!body.includes("The note behind it."), body);
  });

  test("the breadcrumbs link home and to the section", () => {
    const body = bodyOf(seedPrerendered());
    assert.ok(body.includes('<a href="/evidence/">Evidence</a>'), body);
    assert.ok(body.includes('<span class="breadcrumb-item current">Stone &lt;script&gt;'), body);
  });

  test("the article is shown and the skeleton hidden", () => {
    const body = bodyOf(seedPrerendered());
    assert.ok(body.includes('id="evidence-content" data-prerendered'), body);
    assert.ok(body.includes('id="skeleton-state" hidden'), body);
    assert.ok(!body.includes("data-prerender-"), body);
    assert.ok(!body.includes("<!-- PRERENDER:"), body);
  });

  // The head keeps only its description from the plain shadow; the
  // paragraphs and verses go into <main> alone.
  test("no pre-rendered markup enters the head (Publishing row 13)", () => {
    const head = headOf(seedPrerendered());
    assert.ok(!head.includes("<p>"), head);
    assert.ok(!head.includes("Micah 5:2"), head);
    assert.ok(!head.includes("breadcrumb-item"), head);
  });

  test("the primary picture keeps its box, files, alt and registry credit", () => {
    seedEvidence({ slug: "pic-item", title: "Picture Item" });
    db.prepare(
      `UPDATE evidence
          SET image = ?, image_width = 1600, image_height = 1200,
              image_display_path = ?, image_alt = NULL, image_caption = ?
        WHERE slug = ?`,
    ).run("/uploads/stone.jpg", "/uploads/stone_720.jpg", "A stone & its cast", "pic-item");
    db.prepare("INSERT INTO pictures (image_path, alt, caption, credit) VALUES (?, ?, ?, ?)").run(
      "/uploads/stone.jpg",
      "Registry alt",
      "Registry caption",
      "Photo: Someone",
    );
    try {
      const body = bodyOf(fs.readFileSync(generatePage("evidence", "pic-item").path, "utf8"));
      assert.ok(!/id="evidence-pictures-section"\s+hidden/.test(body), body);
      assert.ok(
        body.includes(
          '<a class="figure-full" href="/uploads/stone.jpg" title="Open the full-size picture"><img src="/uploads/stone.jpg" srcset="/uploads/stone_720.jpg 720w, /uploads/stone.jpg 1600w" sizes="(max-width: 767px) calc(100vw - 32px), 640px" alt="Registry alt" fetchpriority="high" data-stored-size width="1600" height="1200" /></a>',
        ),
        body,
      );
      assert.ok(
        body.includes('<figcaption><span class="fig-number">Fig. 1</span> \u2014 <span class="figure-caption">A stone &amp; its cast</span><span class="figure-credit">Photo: Someone</span></figcaption>'),
        body,
      );
    } finally {
      db.exec("DELETE FROM pictures");
    }
  });

  test("a row with no picture keeps the pictures section hidden", () => {
    const body = bodyOf(seedPrerendered());
    assert.ok(/id="evidence-pictures-section"\s+hidden\s*>/.test(body), body);
    assert.ok(!body.includes("<figure"), body);
  });

  test("a row with no primary verse writes no verse line", () => {
    seedEvidence({ slug: "no-verse", title: "No Verse" });
    db.prepare("UPDATE evidence SET secondary_verse = ? WHERE slug = ?").run("John 3:16", "no-verse");
    const body = bodyOf(fs.readFileSync(generatePage("evidence", "no-verse").path, "utf8"));
    assert.ok(!body.includes("John 3:16"), body);
  });

  test("a site page gets its title and plain description, and no breadcrumb", () => {
    db.prepare(
      "INSERT INTO archaeological_sites (slug, title, description, published_draft) VALUES (?, ?, ?, 1)",
    ).run("sample-site", "Tel Sample", "Walls & gates.\n\nA later tower.");
    const result = generatePage("sites", "sample-site");
    assert.ok(result.ok, result.error);
    const body = bodyOf(fs.readFileSync(result.path, "utf8"));
    assert.ok(body.includes('<h2 id="site-title">Tel Sample</h2>'), body);
    assert.ok(body.includes("<p>Walls &amp; gates.</p>\n<p>A later tower.</p>"), body);
    assert.ok(!body.includes("breadcrumb-item current"), body);
    assert.ok(body.includes('id="site-content" class="site-record" data-prerendered'), body);
    assert.ok(body.includes('class="loading-state" hidden'), body);
  });

  test("a site page shows its picture, modern name and credit, and hides them when absent", () => {
    db.prepare(
      "INSERT INTO archaeological_sites (slug, title, description, modern_name, image, image_alt, published_draft) VALUES (?, ?, ?, ?, ?, ?, 1)",
    ).run("pic-site", "Tel Pic", "Walls.", "Banias & co", "/uploads/tel.jpg", null);
    db.prepare("INSERT INTO pictures (image_path, alt, credit) VALUES (?, ?, ?)").run(
      "/uploads/tel.jpg",
      "Spring <b>and</b> cliff",
      "Photo: A. Person · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/",
    );
    db.prepare("INSERT INTO archaeological_sites (slug, title, description, published_draft) VALUES (?, ?, ?, 1)").run(
      "bare-site",
      "Tel Bare",
      "No picture.",
    );
    try {
      const body = bodyOf(fs.readFileSync(generatePage("sites", "pic-site").path, "utf8"));
      assert.ok(body.includes('id="site-picture" src="/uploads/tel.jpg" alt="Spring &lt;b&gt;and&lt;/b&gt; cliff" width="800" height="600" fetchpriority="high" />'), body);
      db.prepare("UPDATE pictures SET display_path = ?, width = ?, height = ? WHERE image_path = ?").run(
        "/uploads/tel-720.jpg",
        1600,
        1200,
        "/uploads/tel.jpg",
      );
      const sized = bodyOf(fs.readFileSync(generatePage("sites", "pic-site").path, "utf8"));
      assert.ok(
        sized.includes(
          'src="/uploads/tel.jpg" srcset="/uploads/tel-720.jpg 720w, /uploads/tel.jpg 1600w" sizes="(max-width: 767px) calc(100vw - 32px), 720px" alt="Spring &lt;b&gt;and&lt;/b&gt; cliff" width="1600" height="1200" fetchpriority="high" />',
        ),
        sized,
      );
      assert.ok(body.includes('id="site-modern-name">Modern name: Banias &amp; co</p>'), body);
      assert.ok(
        body.includes('id="site-picture-credit">Photo: A. Person \u00b7 <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a></p>'),
        body,
      );
      const bare = bodyOf(fs.readFileSync(generatePage("sites", "bare-site").path, "utf8"));
      assert.ok(bare.includes('id="site-picture" alt="" width="800" height="600" fetchpriority="high" hidden />'), bare);
      assert.ok(bare.includes('id="site-modern-name" hidden></p>'), bare);
      assert.ok(bare.includes('id="site-picture-credit" hidden></p>'), bare);
      assert.ok(!bare.includes("data-prerender-"), bare);
    } finally {
      db.exec("DELETE FROM pictures");
    }
  });

  test("a record with no sources or identifiers has no notice", () => {
    seedEvidence({ slug: "bare-record" });
    const body = bodyOf(fs.readFileSync(generatePage("evidence", "bare-record").path, "utf8"));
    assert.ok(!body.includes("<noscript"), body);
  });

  test("a record with only sources has a notice that names sources alone", () => {
    seedEvidence({ slug: "sourced" });
    const source = db.prepare("INSERT INTO mla_sources (mla_book_title) VALUES ('Invented Book')").run();
    db.prepare(
      "INSERT INTO evidence_mla_sources (evidence_id, mla_source_id) SELECT id, ? FROM evidence WHERE slug = 'sourced'",
    ).run(source.lastInsertRowid);
    try {
      const body = bodyOf(fs.readFileSync(generatePage("evidence", "sourced").path, "utf8"));
      assert.ok(body.includes("parts of the record: sources. "), body);
      assert.ok(body.includes('<a href="/api/evidence/sourced">JSON API</a>'), body);
    } finally {
      db.exec("DELETE FROM evidence_mla_sources");
      db.exec("DELETE FROM mla_sources");
    }
  });

  test("a site notice names the facts the site has, and a bare site has none", () => {
    const insert = db.prepare(
      "INSERT INTO archaeological_sites (slug, title, country, excavators, published_draft) VALUES (?, ?, ?, ?, 1)",
    );
    insert.run("facts-site", "Tel Facts", "Israel", "A. Digger");
    insert.run("empty-site", "Tel Empty", null, null);
    const body = bodyOf(fs.readFileSync(generatePage("sites", "facts-site").path, "utf8"));
    assert.ok(body.includes("parts of the record: location and excavators. "), body);
    assert.ok(body.includes('<a href="/api/sites/facts-site">JSON API</a>'), body);
    const empty = bodyOf(fs.readFileSync(generatePage("sites", "empty-site").path, "utf8"));
    assert.ok(!empty.includes("<noscript"), empty);
  });

  test("a template with no placeholder is written as before", () => {
    const template = fs.readFileSync(path.join(tempEvidenceDir, "[slug].html"), "utf8");
    const plainTemplate = template
      .replace(/<!-- PRERENDER:[A-Z]+ -->/g, "")
      .replace(/ data-prerender-(reveal|hide)/g, "");
    fs.writeFileSync(path.join(tempEvidenceDir, "[slug].html"), plainTemplate);
    try {
      seedEvidence({ slug: "plain-item", title: "Plain Item" });
      const body = bodyOf(fs.readFileSync(generatePage("evidence", "plain-item").path, "utf8"));
      assert.ok(body.includes('id="evidence-content" hidden>'), body);
      assert.ok(!body.includes("data-prerendered"), body);
    } finally {
      fs.writeFileSync(path.join(tempEvidenceDir, "[slug].html"), template);
    }
  });
});

describe("removePage", () => {
  test("deletes a generated file", () => {
    seedEvidence({ slug: "to-delete", title: "Delete Me" });

    const genResult = generatePage("evidence", "to-delete");
    assert.ok(genResult.ok);
    assert.ok(fs.existsSync(genResult.path));

    const delResult = removePage("evidence", "to-delete");
    assert.ok(delResult.ok);
    assert.ok(!fs.existsSync(genResult.path));
  });

  test("returns ok when the file does not exist (idempotent)", () => {
    const result = removePage("evidence", "never-existed");
    assert.ok(result.ok);
  });

  test("refuses to remove 'index' (reserved filename)", () => {
    const result = removePage("essays", "index");
    assert.ok(!result.ok);
    assert.ok(result.error.includes("Refusing to remove reserved filename"));
  });

  test("refuses to remove '[slug]' (reserved filename)", () => {
    const result = removePage("evidence", "[slug]");
    assert.ok(!result.ok);
    assert.ok(result.error.includes("Refusing to remove reserved filename"));
  });

  test("refuses to remove 'index' for any type", () => {
    const result = removePage("blog-posts", "index");
    assert.ok(!result.ok);
    assert.ok(result.error.includes("Refusing to remove reserved filename"));
  });
});

// ── Reserved names ──────────────────────────────────────────────────────────

describe("a reserved slug", () => {
  test("writes and removes nothing, so a tracked page survives", () => {
    const tracked = path.join(tempEvidenceDir, "arbor.html");
    fs.writeFileSync(tracked, "tracked", "utf8");
    seedEvidence({ slug: "arbor", title: "Arbor" });

    assert.equal(generatePage("evidence", "arbor").ok, false);
    assert.equal(removePage("evidence", "arbor").ok, false);
    assert.equal(fs.readFileSync(tracked, "utf8"), "tracked");
  });
});

// ── Orphan cleanup (JS-2) ────────────────────────────────────────────────────
// cleanOrphans() in regenerate-pages.js must protect index.html, [slug].html and
// published slugs. It deletes nothing outside a git repository, so these tests
// run it in an empty temporary one.

describe("orphan cleanup (regenerate-pages)", () => {
  const { cleanOrphans } = require("../scripts/regenerate-pages");
  const pages = Module._cache[contentPagesPath].exports.CONTENT_PAGES;
  const repoDir = path.join(tmpDir, "orphan-repo");
  const KEPT = ["index.html", "[slug].html", "keep-me.html"];
  let savedEvidence;
  let removed;

  before(() => {
    fs.mkdirSync(repoDir);
    execFileSync("git", ["init", "-q"], { cwd: repoDir });
    for (const file of [...KEPT, "orphan-slug.html"]) {
      fs.writeFileSync(path.join(repoDir, file), "<html></html>", "utf8");
    }
    // removePage(), which cleanOrphans() calls, reads the mocked config.
    savedEvidence = pages.evidence;
    pages.evidence = { ...savedEvidence, outputDir: repoDir };
    removed = cleanOrphans(pages.evidence, () => ["keep-me"]);
  });

  after(() => {
    pages.evidence = savedEvidence;
  });

  for (const file of KEPT) {
    test(`${file} survives orphan cleanup`, () => {
      assert.ok(fs.existsSync(path.join(repoDir, file)));
    });
  }

  test("orphaned slug page is removed (not in published set)", () => {
    assert.equal(removed, 1);
    assert.ok(!fs.existsSync(path.join(repoDir, "orphan-slug.html")));
  });
});

// ── gitTrackedHtml guard (JS-2) ──────────────────────────────────────────────
// Hand-written pages such as arbor.html and search.html have no database row,
// so cleanOrphans() in scripts/regenerate-pages.js must skip git-tracked files
// or it deletes them.

describe("git-tracked file guard (regenerate-pages)", () => {
  const {
    cleanOrphans,
    gitTrackedHtml,
  } = require("../scripts/regenerate-pages");

  beforeEach(() => {
    clearAll();
    if (fs.existsSync(tempEvidenceDir)) {
      const files = fs.readdirSync(tempEvidenceDir);
      for (const f of files) {
        if (f !== "[slug].html" && f.endsWith(".html")) {
          fs.unlinkSync(path.join(tempEvidenceDir, f));
        }
      }
    }
  });

  test("gitTrackedHtml returns git-tracked .html files in a directory", () => {
    // The temporary directory is outside git, so this reads the real one.
    const realEvidenceDir = path.resolve(
      __dirname,
      "..",
      "..",
      "frontend",
      "evidence",
    );
    const tracked = gitTrackedHtml(realEvidenceDir);
    assert.ok(tracked instanceof Set);
    assert.ok(tracked.has("arbor.html"), "arbor.html should be git-tracked");
    assert.ok(tracked.has("search.html"), "search.html should be git-tracked");
    assert.ok(
      tracked.has("[slug].html"),
      "[slug].html template should be git-tracked",
    );
  });

  test("cleanOrphans deletes nothing when git cannot list the directory", () => {
    const staticFileName = "arbor.html";
    const staticFilePath = path.join(tempEvidenceDir, staticFileName);
    fs.writeFileSync(
      staticFilePath,
      "<html><title>Arbor Diagram</title></html>",
      "utf8",
    );

    assert.ok(fs.existsSync(staticFilePath));

    // The temporary directory is outside git, so gitTrackedHtml() returns null
    // and cleanOrphans() must delete nothing.
    const config = require("../config/content-pages").CONTENT_PAGES.evidence;
    const testConfig = {
      ...config,
      outputDir: tempEvidenceDir,
      type: "evidence",
    };
    const removed = cleanOrphans(testConfig, () => []);

    assert.strictEqual(removed, 0);
    assert.ok(fs.existsSync(staticFilePath));
  });

  test("cleanOrphans keeps a git-tracked page and removes an untracked one", () => {
    const repoDir = path.join(tmpDir, "tracked-repo");
    const trackedPath = path.join(repoDir, "arbor.html");
    const orphanPath = path.join(repoDir, "orphan-slug.html");
    fs.mkdirSync(repoDir);
    fs.writeFileSync(trackedPath, "<html></html>", "utf8");
    fs.writeFileSync(orphanPath, "<html></html>", "utf8");
    execFileSync("git", ["init", "-q"], { cwd: repoDir });
    // A staged file is enough: git ls-files reads the index.
    execFileSync("git", ["add", "arbor.html"], { cwd: repoDir });

    // removePage(), which cleanOrphans() calls, reads the mocked config.
    const pages = Module._cache[contentPagesPath].exports.CONTENT_PAGES;
    const savedEvidence = pages.evidence;
    pages.evidence = { ...savedEvidence, outputDir: repoDir };
    try {
      assert.strictEqual(cleanOrphans(pages.evidence, () => []), 1);
    } finally {
      pages.evidence = savedEvidence;
    }

    assert.ok(fs.existsSync(trackedPath));
    assert.ok(!fs.existsSync(orphanPath));
  });
});

// ── Publish during a run ─────────────────────────────────────────────────────
// deploy.sh runs scripts/regenerate-pages.js while the API serves, so
// services/page-sync.js can write a page between its first read and its cleanup.

describe("a record published during a regeneration run", () => {
  test("keeps its page", () => {
    const { regenerateType } = require("../scripts/regenerate-pages");
    const pageGenerator = require("../services/page-generator");
    const pages = Module._cache[contentPagesPath].exports.CONTENT_PAGES;
    const repoDir = path.join(tmpDir, "midrun-repo");
    fs.mkdirSync(repoDir);
    execFileSync("git", ["init", "-q"], { cwd: repoDir });

    clearAll();
    seedEvidence({ slug: "published-before", title: "Before" });
    const savedEvidence = pages.evidence;
    const original = pageGenerator.generatePage;
    pages.evidence = { ...savedEvidence, outputDir: repoDir };
    pageGenerator.generatePage = (type, slug) => {
      pageGenerator.generatePage = original;
      seedEvidence({ slug: "published-midway", title: "Midway" });
      assert.equal(original(type, "published-midway").ok, true);
      return original(type, slug);
    };
    try {
      assert.deepEqual(regenerateType("evidence"), { generated: 1, removed: 0, errors: [] });
    } finally {
      pages.evidence = savedEvidence;
      pageGenerator.generatePage = original;
    }

    assert.ok(fs.existsSync(path.join(repoDir, "published-midway.html")));
  });

  test("unpublished during the run is not an error and leaves no page", () => {
    const { regenerateType } = require("../scripts/regenerate-pages");
    const pageGenerator = require("../services/page-generator");
    const pages = Module._cache[contentPagesPath].exports.CONTENT_PAGES;
    const repoDir = path.join(tmpDir, "unpublished-midrun-repo");
    fs.mkdirSync(repoDir);
    execFileSync("git", ["init", "-q"], { cwd: repoDir });

    clearAll();
    seedEvidence({ slug: "stays-published", title: "Stays" });
    seedEvidence({ slug: "unpublished-midway", title: "Midway" });
    const savedEvidence = pages.evidence;
    const original = pageGenerator.generatePage;
    pages.evidence = { ...savedEvidence, outputDir: repoDir };
    pageGenerator.generatePage = (type, slug) => {
      pageGenerator.generatePage = original;
      db.prepare("UPDATE evidence SET published_draft = 0 WHERE slug != ?").run(slug);
      return original(type, slug);
    };
    try {
      assert.deepEqual(regenerateType("evidence"), { generated: 1, removed: 0, errors: [] });
    } finally {
      pages.evidence = savedEvidence;
      pageGenerator.generatePage = original;
    }

    const pageFiles = fs.readdirSync(repoDir).filter((file) => file.endsWith(".html"));
    assert.equal(pageFiles.length, 1);
  });

  test("a real failure during the run is still reported as an error", () => {
    const { regenerateType } = require("../scripts/regenerate-pages");
    const pages = Module._cache[contentPagesPath].exports.CONTENT_PAGES;
    const repoDir = path.join(tmpDir, "failing-midrun-repo");
    fs.mkdirSync(repoDir);
    execFileSync("git", ["init", "-q"], { cwd: repoDir });

    clearAll();
    seedEvidence({ slug: "template-broken", title: "Broken" });
    const savedEvidence = pages.evidence;
    pages.evidence = {
      ...savedEvidence,
      outputDir: repoDir,
      templatePath: path.join(tmpDir, "no-such-template.html"),
    };
    try {
      const result = regenerateType("evidence");
      assert.equal(result.generated, 0);
      assert.equal(result.errors.length, 1);
      assert.match(result.errors[0], /^evidence\/template-broken: Template not found/);
    } finally {
      pages.evidence = savedEvidence;
    }
  });
});

describe("meta description leaves footnote text out", () => {
  test("the description is the body text without the note", () => {
    clearAll();
    const body = {
      version: 1,
      blocks: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "The stone names Pilate." },
            { type: "footnote", text: "Invented note text." },
          ],
        },
      ],
    };
    db.prepare(
      `INSERT INTO evidence (title, slug, description, description_plain, published_draft, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      "Note Stone",
      "note-stone",
      JSON.stringify(body),
      "The stone names Pilate. [Invented note text.]",
      1,
      "2026-01-01T00:00:00Z",
    );

    const result = generatePage("evidence", "note-stone");
    assert.ok(result.ok);
    const output = fs.readFileSync(result.path, "utf8");
    const [, content] = output.match(/<meta name="description" content="([^"]*)">/);
    assert.equal(content, "The stone names Pilate.");
  });
});

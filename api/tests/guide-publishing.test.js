// Guide test for setup/ARCHITECTURE/publishing.md ("Cross-module behaviour", rows 1 to 9 except 6).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const { read } = require("./helpers/page-contract");
const { CONTENT_PAGES } = require("../config/content-pages");
const { CONTENT_TYPES } = require("../scripts/generate-sitemap");

const GUIDE = "setup/ARCHITECTURE/publishing.md";
const PUBLISH = "api/routes/publish.js";
const GENERATOR = "api/services/page-generator.js";
const API_CLIENT = "frontend/assets/js/api.js";
const TYPES = Object.keys(CONTENT_PAGES);
const PAGES = Object.values(CONTENT_PAGES);
const TEMPLATES = PAGES.map((page) => page.templatePath);
const readTemplate = (file) => fs.readFileSync(file, "utf8");

/** Row 1: both page steps follow the model update, and neither result is read. */
function pageStepsHold(publishText) {
  const afterUpdate = publishText.split("model.update(")[1] ?? "";
  return [/\? generatePage\(pageType, slug\)/, /: removePage\(pageType, slug\);/, /if \(!page\.ok\)\s*console\.error\(/].every((step) => step.test(afterUpdate));
}

function preloadWritten(generatorText) {
  return /rel="preload" as="fetch" crossorigin href="\$\{escapeHTML\(`\/api\/\$\{config\.type\}\/\$\{encodeURIComponent\(row\.slug\)\}`\)\}"/.test(generatorText);
}

const fetchesDetail = (clientText, type) => clientText.includes("request(`/" + type + "/${encodeURIComponent(slug)}`)");

/** Row 3: the types whose template lacks the placeholder, or that `MODELS` does not name. */
function unreadyTypes(publishText, templateTexts) {
  const models = publishText.match(/const MODELS = \{([\s\S]*?)\n\};/)?.[1] ?? "";
  return TYPES.filter((type, i) => !templateTexts[i].includes("<!-- SEO -->") || !new RegExp(`^\\s+"?${type}"?:`, "m").test(models));
}

/** Row 5: the social image goes through absoluteAddress(), and evidence reads its picture from `image`. */
function socialImageAbsolute(generatorText, evidenceImageColumn) {
  return /const ogImage = absoluteAddress\(/.test(generatorText) && evidenceImageColumn === "image";
}

const sorted = (list) => [...list].sort();
const samePrefixes = (prefixes, patterns) => JSON.stringify(sorted(prefixes)) === JSON.stringify(sorted(patterns));

describe(`${GUIDE} cross-module behaviour`, () => {
  test(`row 1: ${PUBLISH} writes and removes the page after the update`, () => {
    assert.ok(pageStepsHold(read(PUBLISH)), `${PUBLISH} must call generatePage and removePage after the update, and log a failed step. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: the page head preloads the read from config.type", () => {
    assert.ok(preloadWritten(read(GENERATOR)), `${GENERATOR} no longer writes the API preload with crossorigin. Rule: ${GUIDE}, row 2.`);
  });

  for (const type of TYPES) {
    test(`row 2: ${API_CLIENT} fetches /${type}/<slug>`, () => {
      assert.ok(fetchesDetail(read(API_CLIENT), type), `${API_CLIENT} has no request for /${type}/<slug>, so the browser fetches the row twice. Rule: ${GUIDE}, row 2.`);
    });
  }

  test("row 3: each content type has a template and a publish model", () => {
    assert.ok(TYPES.length > 0, "CONTENT_PAGES is empty.");
    assert.deepEqual(unreadyTypes(read(PUBLISH), TEMPLATES.map(readTemplate)), [], `A type lacks the SEO placeholder or a MODELS key in ${PUBLISH}. Rule: ${GUIDE}, row 3.`);
  });

  test("row 4: the sitemap uses the address prefixes of the content types", () => {
    assert.ok(samePrefixes(CONTENT_TYPES.map((t) => t.urlPrefix), PAGES.map((p) => p.urlPattern)), `api/scripts/generate-sitemap.js and api/config/content-pages.js differ. Rule: ${GUIDE}, row 4.`);
  });

  test("row 5: the social image is made absolute, and evidence reads it from image", () => {
    assert.ok(socialImageAbsolute(read(GENERATOR), CONTENT_PAGES.evidence.imageColumn), `${GENERATOR} no longer makes the og:image absolute, or evidence has no imageColumn "image". Rule: ${GUIDE}, row 5.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a publish route that never removes the page is rejected", () => {
    assert.ok(!pageStepsHold(read(PUBLISH).replace("removePage(pageType, slug);", "")));
    assert.ok(!pageStepsHold(read(PUBLISH).replace("!page.ok", "false")));
  });

  test("row 2: a preload without crossorigin, and a missing fetch, are rejected", () => {
    assert.ok(!preloadWritten(read(GENERATOR).replace('as="fetch" crossorigin', 'as="fetch"')));
    assert.ok(!fetchesDetail(read(API_CLIENT).replace("request(`/essays/", "request(`/essay/"), "essays"));
  });

  test("row 3: a type with no model or no placeholder is reported", () => {
    const templates = TEMPLATES.map(readTemplate);
    assert.deepEqual(unreadyTypes(read(PUBLISH).replace("essays: essayModel,", ""), templates), ["essays"]);
    assert.deepEqual(unreadyTypes(read(PUBLISH), ["", ...templates.slice(1)]), [TYPES[0]]);
  });

  test("row 4: a changed prefix is rejected", () => {
    assert.ok(!samePrefixes(["/a/"], ["/b/"]));
  });

  test("row 5: removing the absolute step, or the evidence column, is rejected", () => {
    assert.ok(!socialImageAbsolute(read(GENERATOR).replace("const ogImage = absoluteAddress(", "const ogImage = ("), "image"));
    assert.ok(!socialImageAbsolute(read(GENERATOR), null));
  });
});

// Each entry: the file that holds a list, and the text that registers a blog post in it.
const BLOG_REGISTRATIONS = [
  { file: "api/routes/publish.js", needle: '"blog-posts": blogPostModel' },
  { file: "api/config/content-pages.js", needle: 'table: "blog_posts"' },
  { file: "api/scripts/generate-sitemap.js", needle: 'table: "blog_posts"' },
  { file: "api/models/search.model.js", needle: 'fts: "blog_posts_fts"' },
  { file: "database/schema.sql", needle: "CREATE TRIGGER blog_posts_fts_au" },
];

describe(`${GUIDE} row 7: a blog post is registered in every list`, () => {
  for (const { file, needle } of BLOG_REGISTRATIONS) {
    test(`${file} registers blog posts`, () => {
      assert.ok(
        read(file).includes(needle),
        `CORE-3, TEST-10: row 7: ${file} no longer contains ${needle}. See ${GUIDE}.`,
      );
    });
  }
});

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { JS_DIR } = require("./helpers/images");

  describe(`setup/ARCHITECTURE/publishing.md row 8: the head preload matches the picture`, () => {
    test("the head preload repeats the srcset descriptor and sizes of the primary picture", () => {
      const { DISPLAY_COPY_WIDTH } = require("../lib/image-display-copy");
      const generator = "api/services/page-generator.js";
      const script = `${JS_DIR}/evidence-detail.js`;
      const sizes = read(script).match(/sizes="([^"]+)"/)?.[1];
      assert.ok(sizes, `${script} has no sizes attribute on the primary picture. Rule: setup/ARCHITECTURE/publishing.md, row 8.`);
      assert.ok(
        read(generator).includes(`PRIMARY_IMAGE_SIZES = "${sizes}"`),
        `${generator} PRIMARY_IMAGE_SIZES differs from the sizes in ${script} ("${sizes}"). Rule: setup/ARCHITECTURE/publishing.md, row 8.`
      );
      assert.ok(
        read(generator).includes(` ${DISPLAY_COPY_WIDTH}w, `),
        `${generator} has no "${DISPLAY_COPY_WIDTH}w" descriptor in its preload. Rule: setup/ARCHITECTURE/publishing.md, row 8.`
      );
    });
  });
}

// ── Admin editors ───────────────────────────────────────────────────────────
{
  const path = require("path");
  const ADMIN_DIR = path.resolve(__dirname, "..", "..", "admin");

  // A page that posts this value offers a Publish button for a new record.
  const CREATES_PUBLISHED = "published_draft: publish ? 1 : 0";
  const scripts = fs
    .readdirSync(ADMIN_DIR, { recursive: true })
    .filter((file) => /\.(html|js)$/.test(file) && !file.startsWith("tests"))
    .map((file) => `admin/${file}`);
  const creators = scripts.filter((file) => read(file).includes(CREATES_PUBLISHED));

  /** A new-record page writes the page itself, or hands its type to the scaffold. */
  const createSyncs = (text) =>
    /api\.post\([\s\S]*?Admin\.syncPublicPage\(/.test(text) || /wireCreateHandlers\(\{[\s\S]*?publishType:/.test(text);

  const SCAFFOLD = "admin/assets/js/admin-editor-scaffold.js";
  const SAVERS = [
    { file: SCAFFOLD, save: /api\.put\(config\.putPath[^\n]*\n\s*var pageError = [\s\S]{0,80}?Admin\.syncPublicPage\(/ },
    { file: SCAFFOLD, save: /api\.post\(config\.postPath[\s\S]{0,120}?Admin\.syncPublicPage\(/ },
    { file: "admin/debate/challenge-edit-page.js", save: /api\.put\([^\n]*\n\s*const pageError = [^\n]*Admin\.syncPublicPage\(/ },
  ];

  describe(`${GUIDE} row 9: the record editors write the public page`, () => {
    test("each page that creates a published record writes its page", () => {
      assert.ok(creators.length > 0, "The scan found no new-record page.");
      assert.deepEqual(creators.filter((file) => !createSyncs(read(file))), [], `These pages create a published record and write no page. Rule: ${GUIDE}, row 9.`);
    });

    for (const { file, save } of SAVERS) {
      test(`${file} writes the page after ${save.source.slice(0, 12)}`, () => {
        assert.match(read(file), save, `${file} saves and writes no page. Rule: ${GUIDE}, row 9.`);
      });
    }

    test("the scan rejects a page that only posts", () => {
      assert.ok(!createSyncs("await Admin.api.post('/essays', payload);"));
      assert.ok(!SAVERS[0].save.test(read(SCAFFOLD).replaceAll("Admin.syncPublicPage(", "skip(")));
    });
  });
}

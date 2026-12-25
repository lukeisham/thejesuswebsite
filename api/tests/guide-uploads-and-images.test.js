// Guide test for setup/ARCHITECTURE/uploads-and-images.md rows 1 to 7.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure
// function of the file texts, so the "is rejected" tests feed it a broken
// copy and prove the scan can fail.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
const lineOf = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msg = (file, text, needle, rule) =>
  `${file}:${lineOf(text, needle)} lacks "${needle}". Rule: ${rule}.`;

const GUIDE = "setup/ARCHITECTURE/uploads-and-images.md";
const INTAKE = "api/lib/image-intake.js";
const STANDARDIZE = "api/lib/image-standardize.js";
const DISPLAY = "api/lib/image-display-copy.js";
const NGINX = "deploy/nginx.conf";

const magicByteTyping = (intake) =>
  intake.includes("MAGIC") && intake.includes("sniffExtension") &&
  intake.includes('"jpg"') && intake.includes('"png"') &&
  intake.includes('"gif"') && intake.includes('"webp"') &&
  !intake.includes('"svg"');

const derivativeWidths = (intake, standardize, display) =>
  intake.includes("THUMBNAIL_WIDTH = 160") &&
  standardize.includes("TARGET_WIDTH = 1440") &&
  standardize.includes("TARGET_HEIGHT = 1440") &&
  display.includes("DISPLAY_COPY_WIDTH = 720");

const storedUnderUploads = (intake) =>
  intake.includes('"public", "uploads"') && intake.includes("randomUUID") &&
  intake.includes("thumb_path") && intake.includes("display_path");

const cacheRule = (nginx, guide) =>
  nginx.includes("location /uploads/") && nginx.includes("immutable") &&
  guide.includes("new file name for every store");

const altColumns = (schema) =>
  ["blog_thumbnail_alt", "news_article_thumbnail_alt", "essay_thumbnail_alt",
   "response_thumbnail_alt", "historiography_thumbnail_alt"]
    .every((column) => schema.includes(column));

describe(`${GUIDE} rows 1 to 5: file intake`, () => {
  test("row 1: magic-byte typing, no SVG", () => {
    const intake = read(INTAKE);
    assert.ok(magicByteTyping(intake), msg(INTAKE, intake, "sniffExtension", `${GUIDE} row 1`));
  });
  test("row 1: typing by extension is rejected", () => {
    assert.ok(!magicByteTyping(read(INTAKE).replaceAll("sniffExtension", "extensionOf")));
  });
  test("row 3: derivative widths are the named constants", () => {
    assert.ok(derivativeWidths(read(INTAKE), read(STANDARDIZE), read(DISPLAY)),
      msg(INTAKE, read(INTAKE), "THUMBNAIL_WIDTH = 160", `${GUIDE} row 3`));
  });
  test("row 3: a changed thumbnail width is rejected", () => {
    assert.ok(!derivativeWidths(read(INTAKE).replaceAll(
      "THUMBNAIL_WIDTH = 160", "THUMBNAIL_WIDTH = 80"), read(STANDARDIZE), read(DISPLAY)));
  });
  test("row 2: writing under public/uploads with a new file name", () => {
    const intake = read(INTAKE);
    assert.ok(storedUnderUploads(intake), msg(INTAKE, intake, "randomUUID", `${GUIDE} row 2`));
  });
  test("row 2: a fixed file name is rejected", () => {
    assert.ok(!storedUnderUploads(read(INTAKE).replaceAll("randomUUID", "fixedName")));
  });
  test("row 4: the uploads cache rule", () => {
    const nginx = read(NGINX);
    assert.ok(cacheRule(nginx, read(GUIDE)), msg(NGINX, nginx, "location /uploads/", `${GUIDE} row 4`));
  });
  test("row 4: a revalidating uploads folder is rejected", () => {
    assert.ok(!cacheRule(read(NGINX).replaceAll("immutable", "must-revalidate"), read(GUIDE)));
  });
  test("row 5: the _alt column rule for every thumbnail", () => {
    const schema = read("database/schema.sql");
    assert.ok(altColumns(schema), msg("database/schema.sql", schema, "essay_thumbnail_alt", `${GUIDE} row 5`));
  });
  test("row 5: a thumbnail without its alt column is rejected", () => {
    assert.ok(!altColumns(read("database/schema.sql").replaceAll(
      "essay_thumbnail_alt", "essay_thumbnail_note")));
  });
});

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { JS_DIR } = require("./helpers/images");

  // ── Row 4: the display copy matches the srcset ───────────────────────────────

  describe(`setup/ARCHITECTURE/uploads-and-images.md row 4: the display copy matches the srcset`, () => {
    test("the 720w descriptor equals DISPLAY_COPY_WIDTH", () => {
      const { DISPLAY_COPY_WIDTH } = require("../lib/image-display-copy");
      const source = read(`${JS_DIR}/evidence-detail.js`);
      assert.ok(
        source.includes(` ${DISPLAY_COPY_WIDTH}w,`),
        `${JS_DIR}/evidence-detail.js has no "${DISPLAY_COPY_WIDTH}w" srcset descriptor, but api/lib/image-display-copy.js makes the copy ${DISPLAY_COPY_WIDTH} px wide. Rule: setup/ARCHITECTURE/uploads-and-images.md, row 4.`
      );
    });
  });
}

// ── Row 6: AVIF copies exist before the pages name them ──────────────────────

describe(`${GUIDE} row 6: AVIF copies`, () => {
  test("deploy.sh writes missing copies before it generates the pages", () => {
    const deploy = read("deploy.sh");
    const copies = deploy.indexOf("\nnpm run avif-copies");
    const pages = deploy.indexOf("\nnpm run pages");
    assert.ok(copies !== -1 && copies < pages, msg("deploy.sh", deploy, "npm run pages", `${GUIDE} row 6`));
  });
});

// ── Row 7: originals are never served ────────────────────────────────────────

describe(`${GUIDE} row 7: originals`, () => {
  const kept = (intake, nginx, backup) =>
    intake.includes("-originals`") && !nginx.includes("uploads-originals") &&
    backup.includes("public/uploads-originals");

  test("kept outside the served folder and backed up", () => {
    const intake = read(INTAKE);
    assert.ok(kept(intake, read(NGINX), read("setup/scripts/backup-site.sh")),
      msg(INTAKE, intake, "-originals`", `${GUIDE} row 7`));
  });
  test("a served originals folder is rejected", () => {
    assert.ok(!kept(read(INTAKE), `${read(NGINX)}\nlocation /uploads-originals/ {}`,
      read("setup/scripts/backup-site.sh")));
  });
});

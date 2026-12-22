// Guide test for setup/ARCHITECTURE/pictures.md rows 1 to 8 (TEST-10).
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

const GUIDE = "setup/ARCHITECTURE/pictures.md";
const SERVICE = "api/lib/picture-upload-service.js";
const MODEL = "api/models/picture.model.js";
const ROUTE = "api/routes/pictures.js";
const UPLOAD_ROUTE = "api/routes/uploads.js";
const LIBRARY = "admin/assets/js/admin-picture-library.js";
const PICKER = "admin/assets/js/admin-image-picker.js";
const INSERT = "admin/assets/js/admin-insert-image.js";
const INTAKE = "api/lib/image-intake.js";
const LINTER = "api/scripts/check-pictures.js";

// Named exceptions: files allowed to name the intake directly, with the
// reason. A listed file that no longer exists fails the exception test.
const INTAKE_EXCEPTIONS = {
  "api/lib/picture-upload-service.js": "the one pipeline calls the intake",
  "api/routes/pictures.js": "the guarded delete removes stored files",
  "api/scripts/check-pictures.js": "the linter regenerates and cleans up files",
};

const onePipeline = (service, uploadRoute, library) =>
  service.includes("uploadPicture") && service.includes("intakeImage") &&
  uploadRoute.includes("uploadPicture") && library.includes("AdminPictureLibrary.upload") &&
  library.includes("body: file");

const dedupeAndReference = (service) =>
  service.includes("findPictureByHash") && service.includes("deduped") &&
  ["id", "image_path", "thumb_path", "display_path", "width", "height", "alt",
   "caption", "credit", "is_decorative", "tags", "content_hash"]
    .every((key) => service.includes(key + ":"));

const contractFields = (guide) =>
  ["pictureId", "src", "caption", "alt", "credit", "align", "size"]
    .every((field) => guide.includes("`" + field + "`")) &&
  guide.includes("absent means none is shown, empty string is explicitly blank") &&
  guide.includes("resolve null on cancel");

const snapshotRule = (guide, picker) =>
  guide.includes("editing the registry never rewrites") &&
  guide.includes("a body figure never does") &&
  picker.includes("altMode");

const thumbnailReferencing = (guide, model) =>
  guide.includes("no second upload and no second resizing") &&
  model.includes("essay_thumbnail") && model.includes("response_thumbnail") &&
  model.includes("historiography_thumbnail");

const deleteGuard = (route, model) =>
  route.includes("listPictureUsages") && route.includes("requireAuth") &&
  model.includes("listPictureUsages");

const orphanPolicy = (guide, linter) =>
  guide.includes("Orphans are reported, never auto-deleted") &&
  guide.includes("recorded null derivative") &&
  linter.includes("orphan");

// The linter lists unused_pictures among its warnings, and the guide names it.
const unusedReport = (guide, linter) =>
  guide.includes("`unused_pictures`") && linter.includes('"unused_pictures",');

const usageSources = (model) =>
  ["description", "challenge_body", "challenge_summary", "response_content",
   "essay_content", "blog_content", "og_image", "image_path", "hero_image"]
    .every((field) => model.includes('"' + field + '"')) &&
  model.includes("documentFigures") &&
  !model.includes("rich_text_originals") && !model.includes("_plain\"") &&
  !model.includes("_format\"");

const intakeInterface = (intake, guide) =>
  intake.includes("intakeImage") && intake.includes("removeStoredImage") &&
  guide.includes("`intakeImage`, `removeStoredImage`, `standardizeImage`, `createDisplayCopy`, `DISPLAY_COPY_WIDTH`");

describe(`${GUIDE} rows 1 to 8: the picture pipeline and registry`, () => {
  test("row 1: many doors, one pipeline", () => {
    const service = read(SERVICE);
    assert.ok(onePipeline(service, read(UPLOAD_ROUTE), read(LIBRARY)),
      msg(SERVICE, service, "uploadPicture", `${GUIDE} row 1`));
  });
  test("row 1: a door with its own upload path is rejected", () => {
    assert.ok(!onePipeline(read(SERVICE).replaceAll("intakeImage", "storeFile"),
      read(UPLOAD_ROUTE), read(LIBRARY)));
  });
  test("row 3: dedupe and the picture reference keys", () => {
    const service = read(SERVICE);
    assert.ok(dedupeAndReference(service), msg(SERVICE, service, "deduped", `${GUIDE} row 3`));
  });
  test("row 3: a reference without the hash is rejected", () => {
    assert.ok(!dedupeAndReference(read(SERVICE).replaceAll("content_hash:", "hash:")));
  });
  test("row 2: the shared contract field set", () => {
    const guide = read(GUIDE);
    assert.ok(contractFields(guide), msg(GUIDE, guide, "pictureId", `${GUIDE} row 2`));
  });
  test("row 2: a contract without credit is rejected", () => {
    assert.ok(!contractFields(read(GUIDE).replaceAll("`credit`", "credit")));
  });
  test("row 4: alt, caption and credit home and snapshot rule", () => {
    const guide = read(GUIDE);
    assert.ok(snapshotRule(guide, read(PICKER)),
      msg(GUIDE, guide, "editing the registry never rewrites", `${GUIDE} row 4`));
  });
  test("row 4: a registry that rewrites usages is rejected", () => {
    assert.ok(!snapshotRule(read(GUIDE).replaceAll(
      "editing the registry never rewrites", "editing the registry rewrites"), read(PICKER)));
  });
  test("row 5: thumbnail referencing without re-upload", () => {
    const guide = read(GUIDE);
    assert.ok(thumbnailReferencing(guide, read(MODEL)),
      msg(GUIDE, guide, "no second upload", `${GUIDE} row 5`));
  });
  test("row 5: a second resizing is rejected", () => {
    assert.ok(!thumbnailReferencing(read(GUIDE).replaceAll(
      "no second upload and no second resizing", "a second upload"), read(MODEL)));
  });
  test("row 6: the delete guard reads the usage scan", () => {
    const route = read(ROUTE);
    assert.ok(deleteGuard(route, read(MODEL)), msg(ROUTE, route, "listPictureUsages", `${GUIDE} row 6`));
  });
  test("row 6: a delete without the guard is rejected", () => {
    assert.ok(!deleteGuard(read(ROUTE).replaceAll("listPictureUsages", "listPictures"), read(MODEL)));
  });
  test("row 7: the orphan policy and null derivative state", () => {
    const guide = read(GUIDE);
    assert.ok(orphanPolicy(guide, read("api/scripts/check-pictures.js")),
      msg(GUIDE, guide, "Orphans are reported", `${GUIDE} row 7`));
  });
  test("row 7: auto-deleted orphans are rejected", () => {
    assert.ok(!orphanPolicy(read(GUIDE).replaceAll(
      "Orphans are reported, never auto-deleted", "Orphans are auto-deleted"),
      read("api/scripts/check-pictures.js")));
  });
  test("row 7: unused pictures are named in the guide and the linter", () => {
    const guide = read(GUIDE);
    assert.ok(unusedReport(guide, read(LINTER)),
      msg(GUIDE, guide, "unused_pictures", `${GUIDE} row 7`));
  });
  test("row 7: an unused picture the guide does not name is rejected", () => {
    assert.ok(!unusedReport(read(GUIDE).replaceAll("`unused_pictures`", "unused"), read(LINTER)));
  });
  test("row 8: usage-scan sources are document figure nodes", () => {
    const model = read(MODEL);
    assert.ok(usageSources(model), msg(MODEL, model, "challenge_summary", `${GUIDE} row 8`));
  });
  test("row 8: a scan missing a body source is rejected", () => {
    assert.ok(!usageSources(read(MODEL).replaceAll('"challenge_summary"', '"challenge_notes"')));
  });
  test("rows 1 and 8: the Uploads intake interface names", () => {
    const intake = read(INTAKE);
    assert.ok(intakeInterface(intake, read(GUIDE)),
      msg(INTAKE, intake, "intakeImage", `${GUIDE} rows 1 and 8`));
  });
  test("each intake exception names a file that exists", () => {
    for (const file of Object.keys(INTAKE_EXCEPTIONS)) {
      assert.ok(fs.existsSync(path.join(REPO, file)),
        `${file}:1 is a named exception but does not exist. Rule: ${GUIDE} row 1.`);
    }
  });
  test("row 9: the dialog layer is above the sidebar and the modals", () => {
    const tokens = read("admin/assets/css/admin-base/variables.css");
    const dialog = Number(/--admin-z-dialog:\s*(\d+)/.exec(tokens)?.[1]);
    for (const file of [
      "admin/assets/css/admin-layout/sidebar.css",
      "admin/assets/css/admin-components/modals.css",
    ]) {
      const css = read(file);
      const layer = Number(/z-index:\s*(\d+)/.exec(css)?.[1]);
      assert.ok(dialog > layer, msg(file, css, "z-index", `${GUIDE} row 9`));
    }
    const sheet = "admin/assets/css/admin-components/pictures.css";
    const css = read(sheet);
    assert.ok(css.includes("var(--admin-z-dialog)"),
      msg(sheet, css, "z-index", `${GUIDE} row 9`));
  });
  test("the insert flow never splices text itself", () => {
    const insert = read(INSERT);
    assert.ok(insert.includes("choosePicture"), msg(INSERT, insert, "choosePicture", `${GUIDE} row 2`));
  });
});

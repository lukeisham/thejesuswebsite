// Thumbnail rebuild tests: a dry run changes nothing, an apply cuts a new
// thumbnail under a new file name and repoints the registry and evidence rows,
// and a thumbnail that cannot gain pixels is left alone. Runs against a fixture
// database and a temporary uploads root; nothing here touches a real database.

const { test, describe, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const sharp = require("sharp");
const { createTestDb } = require("./helpers/db");

const configPath = require.resolve("../config");
let db;
require.cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  get exports() {
    return db;
  },
};
const { rebuildThumbnails } = require("../scripts/rebuild-thumbnails");
const pictureModel = require("../models/picture.model");

let uploadsRoot;

function fileOf(storedPath) {
  return path.join(uploadsRoot, storedPath.replace(/^\/uploads\//, ""));
}

async function writeJpeg(storedPath, width, height) {
  fs.mkdirSync(path.dirname(fileOf(storedPath)), { recursive: true });
  await sharp({ create: { width, height, channels: 3, background: { r: 30, g: 60, b: 90 } } })
    .jpeg()
    .toFile(fileOf(storedPath));
}

/** A registered picture whose main copy is `mainWidth` wide and whose thumbnail is `thumbWidth` wide. */
async function registerPicture(name, mainWidth, thumbWidth) {
  const image = `/uploads/2026/12/${name}.jpg`;
  const thumb = `/uploads/2026/12/${name}_thumb.jpg`;
  await writeJpeg(image, mainWidth, Math.round(mainWidth / 2));
  await writeJpeg(thumb, thumbWidth, Math.round(thumbWidth / 2));
  return pictureModel.createPicture(
    { image_path: image, thumb_path: thumb, width: mainWidth, height: Math.round(mainWidth / 2) },
    db,
  );
}

function evidenceWithThumb(slug, thumbPath) {
  return db
    .prepare("INSERT INTO evidence (title, slug, thumbnail_path) VALUES (?, ?, ?)")
    .run(slug, slug, thumbPath).lastInsertRowid;
}

const run = (apply) => rebuildThumbnails(db, uploadsRoot, apply);

beforeEach(() => {
  db = createTestDb();
  uploadsRoot = fs.mkdtempSync(path.join(os.tmpdir(), "rebuild-thumbnails-"));
});

afterEach(() => {
  fs.rmSync(uploadsRoot, { recursive: true, force: true });
});

describe("rebuild-thumbnails", () => {
  test("a dry run reports the narrow thumbnail and writes nothing", async () => {
    const picture = await registerPicture("wide", 400, 80);
    const evidenceId = evidenceWithThumb("wide-evidence", picture.thumb_path);
    const before = fs.readdirSync(path.dirname(fileOf(picture.image_path))).sort();

    const summary = await run(false);

    assert.deepEqual(summary, { candidates: 1, rebuilt: 0, skipped: 0 });
    assert.deepEqual(fs.readdirSync(path.dirname(fileOf(picture.image_path))).sort(), before);
    assert.equal(pictureModel.getPicture(picture.id, db).thumb_path, picture.thumb_path);
    assert.equal(db.prepare("SELECT thumbnail_path FROM evidence WHERE id = ?").get(evidenceId).thumbnail_path, picture.thumb_path);
  });

  test("apply cuts a new file name with a 160 px short side and repoints the registry and evidence rows", async () => {
    const picture = await registerPicture("wide", 400, 80);
    const evidenceId = evidenceWithThumb("wide-evidence", picture.thumb_path);

    const summary = await run(true);

    assert.deepEqual(summary, { candidates: 1, rebuilt: 1, skipped: 0 });
    const updated = pictureModel.getPicture(picture.id, db);
    assert.notEqual(updated.thumb_path, picture.thumb_path);
    assert.match(updated.thumb_path, /^\/uploads\/2026\/12\/[a-f0-9-]+_thumb\.jpg$/);
    assert.equal((await sharp(fileOf(updated.thumb_path)).metadata()).height, 160);
    assert.equal(db.prepare("SELECT thumbnail_path FROM evidence WHERE id = ?").get(evidenceId).thumbnail_path, updated.thumb_path);
    assert.ok(fs.existsSync(fileOf(picture.thumb_path)), "the old thumbnail stays on disk for the orphan check");
  });

  test("a thumbnail with a 160 px short side is left alone", async () => {
    const picture = await registerPicture("full", 400, 320);
    const summary = await run(true);
    assert.deepEqual(summary, { candidates: 0, rebuilt: 0, skipped: 0 });
    assert.equal(pictureModel.getPicture(picture.id, db).thumb_path, picture.thumb_path);
  });

  test("a main copy no larger than its thumbnail is skipped, since a rebuild adds no pixels", async () => {
    const picture = await registerPicture("small", 60, 60);
    const summary = await run(true);
    assert.deepEqual(summary, { candidates: 0, rebuilt: 0, skipped: 0 });
    assert.equal(pictureModel.getPicture(picture.id, db).thumb_path, picture.thumb_path);
  });

  test("a missing thumbnail file is reported as skipped, not rebuilt", async () => {
    const picture = await registerPicture("gone", 400, 80);
    fs.rmSync(fileOf(picture.thumb_path));
    const summary = await rebuildThumbnails(db, uploadsRoot, true);
    assert.equal(summary.rebuilt, 0);
    assert.equal(summary.skipped, 1);
    assert.equal(pictureModel.getPicture(picture.id, db).thumb_path, picture.thumb_path);
  });
});

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const sharp = require("sharp");
const { createTestDb } = require("./helpers/db");
const { createAvifCopies } = require("../scripts/create-avif-copies");

test("writes a copy once, and skips a source that is missing", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "avif-"));
  const noise = { create: { width: 400, height: 300, channels: 3, noise: { type: "gaussian", mean: 128, sigma: 30 } } };
  await sharp(noise).jpeg({ quality: 95 }).toFile(path.join(root, "a.jpg"));
  const db = createTestDb();
  const insert = db.prepare("INSERT INTO evidence (title, slug, image) VALUES (?, ?, ?)");
  insert.run("One", "one", "/uploads/a.jpg");
  insert.run("Two", "two", "/uploads/gone.jpg");

  assert.deepEqual(await createAvifCopies(db, root), { written: 1, skipped: 1 });
  assert.equal((await sharp(path.join(root, "a.avif")).metadata()).format, "heif");
  assert.deepEqual(await createAvifCopies(db, root), { written: 0, skipped: 1 });
  fs.rmSync(root, { recursive: true, force: true });
});

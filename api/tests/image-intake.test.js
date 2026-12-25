// Image intake tests: magic-byte typing, derivative rules and safe
// removal, against a temporary uploads root.

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const sharp = require("sharp");
const { intakeImage, removeStoredImage } = require("../lib/image-intake");

let uploadsRoot;

before(() => {
  uploadsRoot = fs.mkdtempSync(path.join(os.tmpdir(), "image-intake-test-"));
});

after(() => {
  fs.rmSync(uploadsRoot, { recursive: true, force: true });
  fs.rmSync(`${uploadsRoot}-originals`, { recursive: true, force: true });
});

async function makePng(width, height, colour = { r: 40, g: 80, b: 120 }) {
  return sharp({ create: { width, height, channels: 3, background: colour } })
    .png()
    .toBuffer();
}

function onDisk(storedPath) {
  return path.join(uploadsRoot, storedPath.replace(/^\/uploads\//, ""));
}

describe("intakeImage", () => {
  test("types by magic bytes and writes main, thumbnail and display copies", async () => {
    const wide = await sharp({
      create: { width: 1000, height: 500, channels: 3, background: { r: 9, g: 9, b: 9 } },
    })
      .jpeg()
      .toBuffer();
    const stored = await intakeImage(wide, { uploadsRoot });
    assert.match(stored.image_path, /^\/uploads\/\d{4}\/\d{2}\/[a-f0-9-]+\.jpg$/);
    assert.ok(fs.existsSync(onDisk(stored.image_path)));
    assert.equal((await sharp(onDisk(stored.thumb_path)).metadata()).height, 160);
    assert.equal((await sharp(onDisk(stored.display_path)).metadata()).width, 720);
    assert.equal(stored.width, 1000);
  });

  test("a small picture gets a thumbnail and no display copy", async () => {
    const stored = await intakeImage(await makePng(100, 50), { uploadsRoot });
    assert.ok(stored.thumb_path);
    assert.equal(stored.display_path, null);
  });

  test("a GIF is stored untouched with no derivatives", async () => {
    const gif = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0, 0, 0]);
    const stored = await intakeImage(gif, { uploadsRoot });
    assert.match(stored.image_path, /\.gif$/);
    assert.equal(stored.thumb_path, null);
    assert.equal(stored.display_path, null);
    assert.deepEqual(fs.readFileSync(onDisk(stored.image_path)), gif);
  });

  test("refuses SVG, AVIF-shaped and empty bytes by magic bytes alone", async () => {
    await assert.rejects(
      intakeImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), { uploadsRoot }),
      (err) => err.code === "E-INPUT-009",
    );
    const avif = Buffer.concat([
      Buffer.alloc(4),
      Buffer.from("ftypavif"),
      Buffer.alloc(8),
    ]);
    await assert.rejects(intakeImage(avif, { uploadsRoot }), (err) => err.code === "E-INPUT-009");
    await assert.rejects(intakeImage(Buffer.alloc(0), { uploadsRoot }), (err) => err.code === "E-INPUT-058");
  });

  test("a failing thumbnail records null rather than refusing the picture", async () => {
    const failingSharp = () => {
      throw new Error("sharp is unavailable");
    };
    const stored = await intakeImage(await makePng(60, 40), {
      uploadsRoot,
      sharp: failingSharp,
    });
    assert.ok(fs.existsSync(onDisk(stored.image_path)));
    assert.equal(stored.thumb_path, null);
  });
});

describe("removeStoredImage", () => {
  test("removes stored files and treats a missing file as already removed", async () => {
    const stored = await intakeImage(await makePng(50, 50), { uploadsRoot });
    const first = removeStoredImage([stored.image_path, stored.thumb_path], { uploadsRoot });
    assert.equal(first.removed.length, 2);
    assert.equal(fs.existsSync(onDisk(stored.image_path)), false);

    const second = removeStoredImage([stored.image_path], { uploadsRoot });
    assert.deepEqual(second.missing, [stored.image_path]);
    assert.deepEqual(second.failed, []);
  });

  test("refuses anything outside the uploads root", () => {
    const result = removeStoredImage(
      ["/uploads/../secret.txt", "/etc/passwd", "https://example.com/x.jpg", null],
      { uploadsRoot },
    );
    assert.equal(result.refused.length, 3);
    assert.deepEqual(result.removed, []);
  });
});

describe("AVIF copies", () => {
  test("are written beside the stored copies and removed with them", async () => {
    const noise = { create: { width: 1000, height: 600, channels: 3, noise: { type: "gaussian", mean: 128, sigma: 10 } } };
    const stored = await intakeImage(await require("sharp")(noise).jpeg().toBuffer(), { uploadsRoot });
    const copies = [stored.image_path, stored.display_path].map((p) => p.replace(/\.jpg$/, ".avif"));
    for (const copy of copies) assert.equal(fs.existsSync(onDisk(copy)), true, copy);
    removeStoredImage([stored.image_path, stored.display_path], { uploadsRoot });
    for (const copy of copies) assert.equal(fs.existsSync(onDisk(copy)), false, copy);
  });
});

describe("originals", () => {
  test("the uploaded bytes are kept beside the uploads folder and removed with the picture", async () => {
    const noise = { type: "gaussian", mean: 128, sigma: 30 };
    const png = await sharp({ create: { width: 900, height: 600, channels: 3, noise } }).png().toBuffer();
    const stored = await intakeImage(png, { uploadsRoot });
    assert.match(stored.image_path, /\.jpg$/);
    const original = onDisk(stored.image_path)
      .replace(uploadsRoot, `${uploadsRoot}-originals`)
      .replace(/\.jpg$/, ".png");
    assert.deepEqual(fs.readFileSync(original), png);

    removeStoredImage([stored.thumb_path], { uploadsRoot });
    assert.ok(fs.existsSync(original), "a derivative leaves the original in place");
    removeStoredImage([stored.image_path], { uploadsRoot });
    assert.equal(fs.existsSync(original), false);
  });
});

describe("file names", () => {
  test("the stored name comes from the uploaded name, with a random tail", async () => {
    const stored = await intakeImage(await makePng(20, 20), { uploadsRoot, name: "Último Cena_720 (Léonard).PNG" });
    assert.match(stored.image_path, /\/ultimo-cena-720-leonard-[a-f0-9]{8}\.png$/);
    const unnamed = await intakeImage(await makePng(20, 20), { uploadsRoot, name: "../.." });
    assert.match(unnamed.image_path, /\/[a-f0-9-]{36}\.png$/);
  });
});

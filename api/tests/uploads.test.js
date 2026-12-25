// Upload route tests: POST /uploads with raw binary bodies, and invalid
// and oversized payloads. Every accepted upload registers a picture, so
// the route runs against a fixture database injected in place of the
// configured one.
//
// The suite mounts the real router (routes/uploads.js) (TEST-9). The router
// writes to public/uploads/<yyyy>/<mm>/, which cannot be injected, so every
// file the suite writes is tracked and removed in `after()`.

const { test, describe, before, after, beforeEach } = require("node:test");
const { removeStoredImage } = require("../lib/image-intake");
const assert = require("node:assert/strict");
const express = require("express");
const http = require("http");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const requireAuth = require("../middleware/auth");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
const { clearAuthSessions } = require("./helpers/test-setup");
const { createTestDb } = require("./helpers/db");

const testDb = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

// ── Helpers ─────────────────────────────────────────────────────────────────

let app;
let server;
let port;

const UPLOADS_ROOT = path.resolve(__dirname, "..", "..", "public", "uploads");
const writtenPaths = [];

// Four zero bytes: they match no picture's magic bytes.
const GARBAGE_BYTES = Buffer.alloc(4);

// A genuinely-decodable PNG, generated via sharp itself rather than a
// hand-copied byte literal — some minimal hand-written PNG fixtures pass a
// header-only metadata() read but fail libpng's stricter full pixel decode,
// which only matters once standardizeImage() actually re-encodes the file.
async function makeSmallPng() {
  return sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 10, g: 20, b: 30 } },
  })
    .png()
    .toBuffer();
}

function authCookie() {
  return `sid=${encodeURIComponent(requireAuth.createSession("test-user"))}`;
}

function createApp() {
  const app = express();
  app.use("/uploads", require("../routes/uploads"));
  return app;
}

function requestBinary(bodyBuffer, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: "/uploads",
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Length": bodyBuffer.length,
          cookie: authCookie(),
          ...headers,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          let parsed;
          try {
            parsed = JSON.parse(data);
          } catch {
            parsed = data;
          }
          for (const field of ["image_path", "thumb_path", "display_path"]) {
            if (parsed && parsed[field]) {
              writtenPaths.push(
                path.join(UPLOADS_ROOT, parsed[field].replace(/^\/uploads\//, "")),
              );
            }
          }
          resolve({ status: res.statusCode, body: parsed });
        });
      },
    );
    req.on("error", reject);
    req.end(bodyBuffer);
  });
}

async function makeOversizedJpeg() {
  return sharp({
    create: { width: 1600, height: 1200, channels: 3, background: { r: 200, g: 50, b: 50 } },
  })
    .jpeg()
    .toBuffer();
}

// ── Setup / Teardown ────────────────────────────────────────────────────────

beforeEach(() => {
  clearAuthSessions();
});

before(async () => {
  app = createApp();
  const created = await createTestServer(app);
  server = created.server;
  port = created.port;
});

after(async () => {
  await closeTestServer(server);

  // Clean up every file this suite actually wrote, then prune any now-empty
  // year/month directories it created (best-effort — never touches
  // pre-existing content).
  const dirsToTry = new Set();
  for (const filePath of writtenPaths) {
    // Takes the AVIF copy and the kept original with the file.
    removeStoredImage([`/uploads/${path.relative(UPLOADS_ROOT, filePath)}`]);
    dirsToTry.add(path.dirname(filePath));
  }
  for (const dir of dirsToTry) {
    try {
      fs.rmdirSync(dir);
      fs.rmdirSync(path.dirname(dir));
    } catch {
      // not empty (pre-existing files) or already removed — leave it
    }
  }
});

// ── Tests ───────────────────────────────────────────────────────────────────

describe("POST /uploads", () => {
  test("201: valid PNG returns image_path and dimensions", async () => {
    const png = await makeSmallPng();
    const { status, body } = await requestBinary(png, { "Content-Type": "image/png" });

    assert.equal(status, 201);
    assert.ok(body.image_path);
    assert.match(body.image_path, /^\/uploads\/\d{4}\/\d{2}\/[a-f0-9-]+\.png$/);
    assert.equal(body.width, 4);
    assert.equal(body.height, 4);

    const writtenPath = path.join(UPLOADS_ROOT, body.image_path.replace(/^\/uploads\//, ""));
    assert.ok(fs.existsSync(writtenPath));
  });

  test("201: valid JPEG returns image_path", async () => {
    const { status, body } = await requestBinary(Buffer.from([0xff, 0xd8, 0xff, 0xdb]), {
      "Content-Type": "image/jpeg",
    });

    assert.equal(status, 201);
    assert.match(body.image_path, /\.jpg$/);
  });

  test("201: valid GIF returns image_path, standardisation skipped", async () => {
    const { status, body } = await requestBinary(
      Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]),
      { "Content-Type": "image/gif" },
    );

    assert.equal(status, 201);
    assert.match(body.image_path, /\.gif$/);
    // A GIF is stored untouched, with no derivative copies, so its
    // animation survives.
    assert.equal(body.thumb_path, null);
    assert.equal(body.display_path, null);
  });

  test("201: valid WEBP returns image_path", async () => {
    const riff = Buffer.from("RIFF");
    const size = Buffer.alloc(4, 0);
    const webp = Buffer.from("WEBP");
    const webpMagic = Buffer.concat([riff, size, webp]);
    const { status, body } = await requestBinary(webpMagic, { "Content-Type": "image/webp" });

    assert.equal(status, 201);
    assert.match(body.image_path, /\.webp$/);
  });

  test("201: oversized JPEG is standardised to at most 1440x1440 on disk", async () => {
    const oversized = await makeOversizedJpeg();
    const { status, body } = await requestBinary(oversized, { "Content-Type": "image/jpeg" });

    assert.equal(status, 201);
    assert.equal(body.width, 1440);
    assert.equal(body.height, 1080);
    assert.ok(body.width <= 1440 && body.height <= 1440);

    const writtenPath = path.join(UPLOADS_ROOT, body.image_path.replace(/^\/uploads\//, ""));
    const onDisk = await sharp(fs.readFileSync(writtenPath)).metadata();
    assert.ok(onDisk.width <= 1440);
    assert.ok(onDisk.height <= 1440);
  });

  test("400: garbage bytes that don't match any magic bytes", async () => {
    const { status, body } = await requestBinary(GARBAGE_BYTES, { "Content-Type": "image/jpeg" });

    assert.equal(status, 400);
    assert.equal(body.error.code, "E-INPUT-009");
  });

  test("400: a JSON body is refused by the magic-byte check, not parsed", async () => {
    const jsonBody = Buffer.from(JSON.stringify({ filename: "test.png", data: "AAAA" }));
    const { status, body } = await requestBinary(jsonBody, { "Content-Type": "application/json" });

    assert.equal(status, 400);
    assert.equal(body.error.code, "E-INPUT-009");
  });

  test("413: file exceeding the 5 MB limit", async () => {
    const big = Buffer.alloc(5.05 * 1024 * 1024, 0xff);
    const { status, body } = await requestBinary(big, { "Content-Type": "image/jpeg" });

    assert.equal(status, 413);
    assert.equal(body.error.code, "E-INPUT-008");
  });

  test("401: no session cookie", async () => {
    const { status } = await requestBinary(Buffer.from([0xff, 0xd8, 0xff]), { cookie: "" });

    assert.equal(status, 401);
  });
});

describe("POST /uploads binary transport", () => {
  test("201: raw PNG bytes register a picture and return its reference", async () => {
    const png = await sharp({
      create: { width: 6, height: 5, channels: 3, background: { r: 99, g: 88, b: 77 } },
    })
      .png()
      .toBuffer();
    const { status, body } = await requestBinary(png, { "Content-Type": "image/png" });

    assert.equal(status, 201);
    assert.equal(body.deduped, false);
    assert.ok(body.id);
    assert.match(body.content_hash, /^[a-f0-9]{64}$/);
    const row = testDb.prepare("SELECT * FROM pictures WHERE id = ?").get(body.id);
    assert.equal(row.image_path, body.image_path);
    assert.equal(row.content_hash, body.content_hash);
  });

  test("201: the same bytes again dedupe to the existing picture", async () => {
    const png = await sharp({
      create: { width: 7, height: 5, channels: 3, background: { r: 11, g: 22, b: 33 } },
    })
      .png()
      .toBuffer();
    const first = await requestBinary(png);
    const second = await requestBinary(png);

    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(second.body.deduped, true);
    assert.equal(second.body.id, first.body.id);
    assert.equal(second.body.image_path, first.body.image_path);
    const rows = testDb
      .prepare("SELECT COUNT(*) AS n FROM pictures WHERE content_hash = ?")
      .get(first.body.content_hash);
    assert.equal(rows.n, 1);
  });

  test("400: bytes that are not a picture, whatever the content type claims", async () => {
    const { status, body } = await requestBinary(Buffer.from("<svg></svg>"), {
      "Content-Type": "image/png",
    });
    assert.equal(status, 400);
    assert.equal(body.error.code, "E-INPUT-009");
  });

  test("400: an empty binary body", async () => {
    const { status, body } = await requestBinary(Buffer.alloc(0));
    assert.equal(status, 400);
    assert.equal(body.error.code, "E-INPUT-058");
  });

  test("413: a binary body over the 5 MB limit", async () => {
    const { status, body } = await requestBinary(Buffer.alloc(5 * 1024 * 1024 + 1, 0xff));
    assert.equal(status, 413);
    assert.equal(body.error.code, "E-INPUT-008");
  });

  test("401: a binary body with no session cookie", async () => {
    const { status } = await requestBinary(Buffer.from([0xff, 0xd8, 0xff]), { cookie: "" });
    assert.equal(status, 401);
  });
});

describe("POST /uploads display copy", () => {
  test("a wide JPEG returns display_path, a file 720 px wide on disk", async () => {
    const res = await requestBinary(await makeOversizedJpeg(), { "Content-Type": "image/jpeg" });
    assert.equal(res.status, 201);
    assert.match(res.body.display_path, /^\/uploads\/\d{4}\/\d{2}\/.+_720\.jpg$/);
    const onDisk = path.join(UPLOADS_ROOT, res.body.display_path.replace(/^\/uploads\//, ""));
    assert.equal((await sharp(onDisk).metadata()).width, 720);
  });

  test("a small PNG returns display_path null", async () => {
    const res = await requestBinary(await makeSmallPng(), { "Content-Type": "image/png" });
    assert.equal(res.status, 201);
    assert.equal(res.body.display_path, null);
  });
});

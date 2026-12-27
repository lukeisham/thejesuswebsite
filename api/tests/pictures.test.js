// Picture registry tests: the pictures route, the upload service's
// rollback, and the thumbnail joins the record models read through.
//
// The route mounts for real (TEST-9) against a fixture database injected
// in place of the configured one. File writes go to a temporary uploads
// root through the service's test seam, except the delete test, whose
// files are created under the real uploads root and removed by the
// route itself.

const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const http = require("http");
const fs = require("fs");
const os = require("os");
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

const pictureModel = require("../models/picture.model");
const { uploadPicture } = require("../lib/picture-upload-service");
const blogModel = require("../models/blog-post.model");
const newsModel = require("../models/news-article.model");
const essayModel = require("../models/essay.model");
const responseModel = require("../models/response.model");
const historiographyModel = require("../models/historiography.model");

const UPLOADS_ROOT = path.resolve(__dirname, "..", "..", "public", "uploads");
let server;
let port;
let tempRoot;

function authCookie() {
  return `sid=${encodeURIComponent(requireAuth.createSession("test-user"))}`;
}

function request(method, reqPath, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const bodyStr = body === undefined ? "" : JSON.stringify(body);
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: reqPath,
        method,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(bodyStr),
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
          resolve({ status: res.statusCode, body: parsed });
        });
      },
    );
    req.on("error", reject);
    req.end(bodyStr);
  });
}

let sequence = 0;
function seedPicture(overrides = {}) {
  sequence += 1;
  return pictureModel.createPicture(
    {
      image_path: `/uploads/2026/01/picture-${sequence}.jpg`,
      thumb_path: `/uploads/2026/01/picture-${sequence}_thumb.jpg`,
      width: 800,
      height: 600,
      content_hash: `hash-${sequence}`,
      ...overrides,
    },
    testDb,
  );
}

before(async () => {
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pictures-test-"));
  const app = express();
  app.use("/pictures", require("../routes/pictures"));
  const created = await createTestServer(app);
  server = created.server;
  port = created.port;
});

after(async () => {
  await closeTestServer(server);
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

beforeEach(() => {
  clearAuthSessions();
  testDb.exec(
    "DELETE FROM pictures; DELETE FROM blog_posts; DELETE FROM news_articles;" +
      "DELETE FROM context_essays; DELETE FROM responses; DELETE FROM historiography;" +
      "DELETE FROM evidence; DELETE FROM challenges;",
  );
});

describe("pictures route gate", () => {
  test("every endpoint refuses without a session and passes with one", async () => {
    const picture = seedPicture();
    const calls = [
      ["GET", "/pictures", undefined],
      ["GET", `/pictures/${picture.id}`, undefined],
      ["PUT", `/pictures/${picture.id}`, { alt: "A gate" }],
      ["DELETE", `/pictures/${picture.id}`, undefined],
    ];
    for (const [method, reqPath, body] of calls) {
      const refused = await request(method, reqPath, body, { cookie: "" });
      assert.equal(refused.status, 401, `${method} ${reqPath} without a session`);
    }
    for (const [method, reqPath, body] of calls) {
      const allowed = await request(method, reqPath, body);
      assert.equal(allowed.status, 200, `${method} ${reqPath} with a session`);
    }
  });
});

describe("GET /pictures", () => {
  test("paginates with the page bounds clamped", async () => {
    for (let i = 0; i < 5; i++) seedPicture();
    const page = await request("GET", "/pictures?page=2&limit=2");
    assert.equal(page.status, 200);
    assert.equal(page.body.total, 5);
    assert.equal(page.body.items.length, 2);
    assert.equal(page.body.totalPages, 3);

    const clamped = await request("GET", "/pictures?limit=10000");
    assert.equal(clamped.body.limit, 100);
  });

  test("searches metadata and filters by gaps, tag and usage", async () => {
    const used = seedPicture({ alt: "A harbour at dawn", tags: "sea, dawn" });
    seedPicture({ alt: null, caption: "No alt here", tags: "sea" });
    seedPicture({ alt: "Decorative", is_decorative: 1 });
    testDb
      .prepare("INSERT INTO blog_posts (slug, blog_title, blog_thumbnail) VALUES (?, ?, ?)")
      .run("post", "Post", used.image_path);

    const search = await request("GET", "/pictures?search=harbour");
    assert.equal(search.body.total, 1);
    assert.equal(search.body.items[0].id, used.id);

    const missingAlt = await request("GET", "/pictures?filter=missing-alt");
    assert.equal(missingAlt.body.total, 1);

    const tagged = await request("GET", "/pictures?tag=dawn");
    assert.equal(tagged.body.total, 1);

    const usedOnly = await request("GET", "/pictures?filter=used");
    assert.equal(usedOnly.body.total, 1);
    const unused = await request("GET", "/pictures?filter=unused");
    assert.equal(unused.body.total, 2);

    const byType = await request("GET", "/pictures?contentType=blog-posts");
    assert.equal(byType.body.total, 1);
  });

  test("an unknown filter is refused naming the field", async () => {
    const res = await request("GET", "/pictures?filter=everything");
    assert.equal(res.status, 400);
    assert.equal(res.body.error.context.field, "filter");
  });
});

describe("GET /pictures/:id", () => {
  test("returns the picture with its usages", async () => {
    const picture = seedPicture({ alt: "Canonical alt" });
    testDb
      .prepare(
        "INSERT INTO blog_posts (slug, blog_title, blog_content) VALUES (?, ?, ?)",
      )
      .run(
        "post",
        "Post",
        JSON.stringify({
          version: 1,
          blocks: [
            { type: "paragraph", content: [{ type: "text", text: "Before." }] },
            {
              type: "figure",
              pictureId: picture.id,
              src: picture.image_path,
              caption: "A caption",
              alt: null,
              credit: null,
              align: null,
              size: null,
            },
            { type: "paragraph", content: [{ type: "text", text: "After." }] },
          ],
        }),
      );
    const res = await request("GET", `/pictures/${picture.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.usages.length, 1);
    assert.equal(res.body.usages[0].record_type, "blog-posts");
    assert.equal(res.body.usages[0].caption, "A caption");
  });

  test("a missing picture is a 404 with the picture code", async () => {
    const res = await request("GET", "/pictures/9999");
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, "E-INPUT-054");
  });
});

describe("PUT /pictures/:id", () => {
  test("updates metadata and normalises tags", async () => {
    const picture = seedPicture();
    const res = await request("PUT", `/pictures/${picture.id}`, {
      alt: "New alt",
      tags: ["Sea", " dawn ", "sea"],
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.alt, "New alt");
    assert.equal(res.body.tags, "sea,dawn");
  });

  test("stores ai_uses and refuses an unknown use", async () => {
    const picture = seedPicture();
    const put = (ai_uses) => request("PUT", `/pictures/${picture.id}`, { ai_uses });
    assert.equal((await put("generation")).body.ai_uses, "generation");
    assert.equal((await put("invented")).status, 400);
  });

  test("a decorative picture may not carry alt text", async () => {
    const picture = seedPicture({ alt: "Existing alt" });
    const res = await request("PUT", `/pictures/${picture.id}`, { is_decorative: true });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-056");
    assert.equal(res.body.error.context.field, "alt");
  });

  test("an unknown field is refused naming it", async () => {
    const picture = seedPicture();
    const res = await request("PUT", `/pictures/${picture.id}`, { image_path: "/uploads/x.jpg" });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.context.field, "image_path");
  });
});

describe("DELETE /pictures/:id", () => {
  test("refused while a record uses the picture", async () => {
    const picture = seedPicture();
    testDb
      .prepare("INSERT INTO blog_posts (slug, blog_title, blog_thumbnail) VALUES (?, ?, ?)")
      .run("post", "Post", picture.image_path);
    const res = await request("DELETE", `/pictures/${picture.id}`);
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, "E-INPUT-055");
    assert.ok(pictureModel.getPicture(picture.id, testDb));
  });

  test("refused while a body cannot be read", async () => {
    const picture = seedPicture();
    testDb
      .prepare(
        "INSERT INTO blog_posts (slug, blog_title, blog_content) VALUES (?, ?, ?)",
      )
      .run("post", "Post", "{not json");
    const res = await request("DELETE", `/pictures/${picture.id}`);
    assert.equal(res.status, 409);
    assert.equal(res.body.error.context.unreadable_count, 1);
  });

  test("an unused picture is deleted with its files", async () => {
    const dir = path.join(UPLOADS_ROOT, "2026", "01");
    fs.mkdirSync(dir, { recursive: true });
    const main = path.join(dir, "delete-me.jpg");
    const thumb = path.join(dir, "delete-me_thumb.jpg");
    fs.writeFileSync(main, "main");
    fs.writeFileSync(thumb, "thumb");
    const picture = pictureModel.createPicture(
      {
        image_path: "/uploads/2026/01/delete-me.jpg",
        thumb_path: "/uploads/2026/01/delete-me_thumb.jpg",
        content_hash: "delete-me",
      },
      testDb,
    );
    const res = await request("DELETE", `/pictures/${picture.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.deleted, true);
    assert.equal(res.body.removed_files.length, 2);
    assert.equal(fs.existsSync(main), false);
    assert.equal(fs.existsSync(thumb), false);
    assert.equal(pictureModel.getPicture(picture.id, testDb), undefined);
  });
});

describe("uploadPicture", () => {
  test("a registry failure removes the files it wrote", async () => {
    const png = await sharp({
      create: { width: 8, height: 8, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .png()
      .toBuffer();
    const failingModel = {
      findPictureByHash: () => undefined,
      createPicture: () => {
        throw new Error("registry is down");
      },
    };
    await assert.rejects(
      uploadPicture(png, { uploadsRoot: tempRoot, model: failingModel, database: null }),
      (err) => err.code === "E-PERSIST-032",
    );
    const leftovers = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) walk(path.join(dir, entry.name));
        else leftovers.push(entry.name);
      }
    };
    walk(tempRoot);
    assert.deepEqual(leftovers, []);
  });
});

describe("thumbnail reads", () => {
  test("each record type joins the derivative and the effective alt", () => {
    const picture = seedPicture({ alt: "Canonical alt" });
    const cases = [
      {
        table: "blog_posts",
        columns: "slug, blog_title, blog_thumbnail",
        values: "'b', 'B', ?",
        read: (id) => blogModel.getAdminById(id),
        thumb: "blog_thumbnail_thumb_path",
        alt: "blog_thumbnail_effective_alt",
      },
      {
        table: "news_articles",
        columns: "slug, news_article_title, news_article_thumbnail, news_article_thumbnail_alt",
        values: "'n', 'N', ?, ''",
        read: (id) => newsModel.getById(id),
        thumb: "news_article_thumbnail_thumb_path",
        alt: "news_article_thumbnail_effective_alt",
        expectedAlt: "",
      },
      {
        table: "context_essays",
        columns: "slug, essay_title, essay_thumbnail",
        values: "'e', 'E', ?",
        read: (id) => essayModel.getAdminById(id),
        thumb: "essay_thumbnail_thumb_path",
        alt: "essay_thumbnail_effective_alt",
      },
      {
        table: "responses",
        columns: "slug, response_title, response_thumbnail",
        values: "'r', 'R', ?",
        read: (id) => responseModel.getAdminById(id),
        thumb: "response_thumbnail_thumb_path",
        alt: "response_thumbnail_effective_alt",
      },
      {
        table: "historiography",
        columns: "slug, essay_title, historiography_thumbnail",
        values: "'h', 'H', ?",
        read: (id) => historiographyModel.getAdminById(id),
        thumb: "historiography_thumbnail_thumb_path",
        alt: "historiography_thumbnail_effective_alt",
      },
    ];
    for (const { table, columns, values, read, thumb, alt, expectedAlt } of cases) {
      const { lastInsertRowid } = testDb
        .prepare(`INSERT INTO ${table} (${columns}) VALUES (${values})`)
        .run(picture.image_path);
      const row = read(lastInsertRowid);
      assert.equal(row[thumb], picture.thumb_path, thumb);
      // A null per-use alt inherits the canonical alt; an empty string is
      // an explicit blank and wins.
      assert.equal(row[alt], expectedAlt ?? "Canonical alt", alt);
    }
  });
});

describe("picture name sort and usage places", () => {
  test("sorts by file name across folders, ignoring case, through its index", () => {
    const db = createTestDb();
    for (const path of ["/uploads/2026/01/c.jpg", "/uploads/2026/02/A.jpg", "/uploads/b.jpg"]) {
      pictureModel.createPicture({ image_path: path }, db);
    }
    assert.deepEqual(
      pictureModel.listPictures({ sort: "name", database: db }).items.map((p) => p.image_path),
      ["/uploads/2026/02/A.jpg", "/uploads/b.jpg", "/uploads/2026/01/c.jpg"],
    );
    const plan = db
      .prepare(
        "EXPLAIN QUERY PLAN SELECT id FROM pictures ORDER BY replace(image_path, rtrim(image_path, replace(image_path, '/', '')), '') COLLATE NOCASE ASC, id ASC",
      )
      .all();
    assert.match(plan[0].detail, /idx_pictures_file_name/);
  });

  test("an evidence record counts once, and a lone derivative still counts", () => {
    const db = createTestDb();
    const picture = pictureModel.createPicture(
      { image_path: "/uploads/p.jpg", thumb_path: "/uploads/p_thumb.jpg", display_path: "/uploads/p_720.jpg" },
      db,
    );
    const add = db.prepare(
      "INSERT INTO evidence (slug, title, image, thumbnail_path, image_display_path) VALUES (?, ?, ?, ?, ?)",
    );
    add.run("a", "A", "/uploads/p.jpg", "/uploads/p_thumb.jpg", "/uploads/p_720.jpg");
    add.run("b", "B", null, "/uploads/p_thumb.jpg", null);
    assert.deepEqual(
      pictureModel.listPictureUsages(picture, db).map((u) => [u.record_id, u.field]),
      [[1, "image"], [2, "thumbnail_path"]],
    );
  });
});

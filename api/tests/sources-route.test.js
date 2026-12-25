// Sources (MLA bibliography) route tests — uses node:test + node:assert.
// Covers the error registry (API-3), the rule that a source must hold some
// citation text on create and on update, and the write gate (TEST-7).

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const http = require("http");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
const { clearAuthSessions } = require("./helpers/test-setup");

const testDb = createTestDb();

const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

const requireAuth = require("../middleware/auth");

function createApp() {
  const app = express();
  app.use(express.json());

  const routePath = require.resolve("../routes/sources");
  delete require.cache[routePath];

  app.use("/sources", require("../routes/sources"));
  return app;
}

function request(app, { method, path: reqPath, body, headers }) {
  return createTestServer(app).then(
    ({ server, port }) =>
      new Promise((resolve, reject) => {
        const bodyStr = body !== undefined ? JSON.stringify(body) : "";
        const reqHeaders = {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(bodyStr),
          ...headers,
        };

        const req = http.request(
          { hostname: "127.0.0.1", port, path: reqPath, method, headers: reqHeaders },
          (res) => {
            let data = "";
            res.on("data", (chunk) => (data += chunk));
            res.on("end", () => {
              closeTestServer(server).then(() => {
                try {
                  resolve({ status: res.statusCode, body: JSON.parse(data) });
                } catch {
                  resolve({ status: res.statusCode, body: data });
                }
              });
            });
          },
        );

        req.on("error", (err) => {
          closeTestServer(server).then(() => reject(err));
        });

        if (bodyStr) req.write(bodyStr);
        req.end();
      }),
  );
}

function authCookie() {
  return `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;
}

function countSources() {
  return testDb.prepare("SELECT COUNT(*) AS n FROM mla_sources").get().n;
}

function storedSource(id) {
  return testDb.prepare("SELECT mla_website_title, mla_website_author FROM mla_sources WHERE id = ?").get(id);
}

beforeEach(() => {
  clearAuthSessions();
});

describe("GET /sources/:id", () => {
  test("returns 404 with E-PERSIST-004 for an unknown id", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: "/sources/999999",
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 404);
    assert.equal(result.body.error.code, "E-PERSIST-004");
  });
});

describe("POST /sources", () => {
  test("returns 400 with E-INPUT-001 when no valid fields are provided", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/sources",
      body: {},
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-001");
  });

  test("returns 400 and stores nothing when every citation field is blank", async () => {
    const before = countSources();
    const result = await request(createApp(), {
      method: "POST",
      path: "/sources",
      body: { mla_website_title: null, mla_book_title: "   ", published_draft: 1 },
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-001");
    assert.equal(countSources(), before);
  });
});

describe("PUT /sources/:id with no citation text", () => {
  test("returns 400 and keeps the stored row when every field is cleared", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/sources",
      body: { mla_website_title: "Site", mla_website_author: "Smith" },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);

    const cleared = await request(createApp(), {
      method: "PUT",
      path: `/sources/${created.body.id}`,
      body: { mla_website_title: null, mla_website_author: " " },
      headers: { cookie: authCookie() },
    });

    assert.equal(cleared.status, 400);
    assert.equal(cleared.body.error.code, "E-INPUT-001");
    assert.deepEqual(storedSource(created.body.id), { mla_website_title: "Site", mla_website_author: "Smith" });
  });

  test("returns 404 for an unknown id even when the body is blank", async () => {
    const result = await request(createApp(), {
      method: "PUT",
      path: "/sources/999999",
      body: { mla_website_title: null },
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 404);
    assert.equal(result.body.error.code, "E-PERSIST-004");
  });

  test("passes through with a valid session and saves a valid change", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/sources",
      body: { mla_website_title: "Site" },
      headers: { cookie: authCookie() },
    });

    const renamed = await request(createApp(), {
      method: "PUT",
      path: `/sources/${created.body.id}`,
      body: { mla_website_title: "Renamed" },
      headers: { cookie: authCookie() },
    });

    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.mla_website_title, "Renamed");
  });
});

describe("PUT /sources/:id clears a field sent as null", () => {
  test("PUT with mla_website_author null clears the stored author", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/sources",
      body: { mla_website_title: "Site", mla_website_author: "Smith" },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.mla_website_author, "Smith");

    const cleared = await request(createApp(), {
      method: "PUT",
      path: `/sources/${created.body.id}`,
      body: { mla_website_author: null },
      headers: { cookie: authCookie() },
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.mla_website_author, null);
  });
});

describe("POST and PUT /sources with a value that is not text", () => {
  test("returns 400 E-INPUT-038, names the field and writes nothing", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/sources",
      body: { mla_website_title: "Site" },
      headers: { cookie: authCookie() },
    });
    const before = countSources();

    for (const [method, path, body, field] of [
      ["POST", "/sources", { mla_website_title: false }, "mla_website_title"],
      ["PUT", `/sources/${created.body.id}`, { mla_website_author: {} }, "mla_website_author"],
    ]) {
      const result = await request(createApp(), { method, path, body, headers: { cookie: authCookie() } });
      assert.equal(result.status, 400);
      assert.equal(result.body.error.code, "E-INPUT-038");
      assert.equal(result.body.error.context.field, field);
    }
    assert.equal(countSources(), before);
  });
});

describe("published_draft on a source", () => {
  test("is ignored and not returned, because a source has no publish state", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/sources",
      body: { mla_book_title: "Flagged", published_draft: 1 },
      headers: { cookie: authCookie() },
    });
    assert.equal(result.status, 201);
    assert.equal(Object.hasOwn(result.body, "published_draft"), false);
  });
});

describe("DELETE /sources/:id", () => {
  async function createSource() {
    const result = await request(createApp(), {
      method: "POST",
      path: "/sources",
      body: { mla_book_title: "Cited" },
      headers: { cookie: authCookie() },
    });
    return result.body.id;
  }

  test("answers 401 without a session and deletes an uncited source with one", async () => {
    const id = await createSource();
    const before = countSources();
    assert.equal((await request(createApp(), { method: "DELETE", path: `/sources/${id}` })).status, 401);
    assert.equal(countSources(), before);

    const removed = await request(createApp(), { method: "DELETE", path: `/sources/${id}`, headers: { cookie: authCookie() } });
    assert.equal(removed.status, 204);
    assert.equal(countSources(), before - 1);
  });

  test("refuses a cited source and keeps it", async () => {
    const id = await createSource();
    const essay = testDb.prepare("INSERT INTO context_essays (slug, essay_title) VALUES ('cites', 'C')").run().lastInsertRowid;
    testDb.prepare("INSERT INTO context_essay_mla_sources (context_essay_id, mla_source_id) VALUES (?, ?)").run(essay, id);

    const result = await request(createApp(), { method: "DELETE", path: `/sources/${id}`, headers: { cookie: authCookie() } });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-046");
    assert.ok(storedSource(id));
  });
});

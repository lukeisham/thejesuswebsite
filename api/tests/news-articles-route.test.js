// News Articles route tests — uses node:test + node:assert.
// Minimum coverage proving the API-3 registry conversion: a 404 case and the
// create-validation 400 case both return { error: { code, message } }.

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

  const routePath = require.resolve("../routes/news-articles");
  delete require.cache[routePath];

  app.use("/news-articles", require("../routes/news-articles"));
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

beforeEach(() => {
  clearAuthSessions();
});

describe("GET /news-articles/admin", () => {
  test("returns 401 without a session cookie", async () => {
    const result = await request(createApp(), { method: "GET", path: "/news-articles/admin" });
    assert.equal(result.status, 401);
  });

  test("with a session cookie lists a draft that the public list leaves out", async () => {
    const headers = { cookie: authCookie() };
    await request(createApp(), { method: "POST", path: "/news-articles", body: { slug: "news-draft" }, headers });
    const slugs = (result) => result.body.map((row) => row.slug);

    const admin = await request(createApp(), { method: "GET", path: "/news-articles/admin", headers });
    const open = await request(createApp(), { method: "GET", path: "/news-articles" });

    assert.equal(admin.status, 200);
    assert.ok(slugs(admin).includes("news-draft"));
    assert.ok(!slugs(open).includes("news-draft"));
  });
});

describe("GET /news-articles/:slug", () => {
  test("returns 404 with E-PERSIST-004 for an unknown slug", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: "/news-articles/does-not-exist",
    });

    assert.equal(result.status, 404);
    assert.equal(result.body.error.code, "E-PERSIST-004");
  });
});

describe("POST /news-articles", () => {
  test("returns 400 with E-INPUT-001 when slug is missing", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/news-articles",
      body: {},
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-001");
  });
});

describe("PUT /news-articles/:id clears a field sent as null", () => {
  test("PUT with news_article_author null clears the stored author", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/news-articles",
      body: { slug: "null-clear", news_article_author: "Jane Doe" },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.news_article_author, "Jane Doe");

    const cleared = await request(createApp(), {
      method: "PUT",
      path: `/news-articles/${created.body.id}`,
      body: { news_article_author: null },
      headers: { cookie: authCookie() },
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.news_article_author, null);
  });
});

describe("news_article_url scheme check", () => {
  const stored = async (slug) => {
    const admin = await request(createApp(), { method: "GET", path: "/news-articles/admin", headers: { cookie: authCookie() } });
    return admin.body.find((row) => row.slug === slug);
  };

  test("POST with a javascript: URL returns 400 E-INPUT-039 and stores nothing", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/news-articles",
      body: { slug: "js-url-post", news_article_url: "javascript:alert(1)" },
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-039");
    assert.equal(await stored("js-url-post"), undefined);
  });

  test("PUT with a javascript: URL returns 400 and keeps the stored URL", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/news-articles",
      body: { slug: "js-url-put", news_article_url: "https://example.org/story" },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);

    const result = await request(createApp(), {
      method: "PUT",
      path: `/news-articles/${created.body.id}`,
      body: { news_article_url: "  JavaScript:alert(1)" },
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-039");
    assert.equal((await stored("js-url-put")).news_article_url, "https://example.org/story");
  });

  test("POST with a www. URL that has no scheme returns 400 E-INPUT-039 and stores nothing", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/news-articles",
      body: { slug: "www-url-post", news_article_url: "www.example.org/story" },
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-039");
    assert.equal(await stored("www-url-post"), undefined);
  });

  test("PUT with a www. URL that has no scheme returns 400 and keeps the stored URL", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/news-articles",
      body: { slug: "www-url-put", news_article_url: "https://example.org/story" },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);

    const result = await request(createApp(), {
      method: "PUT",
      path: `/news-articles/${created.body.id}`,
      body: { news_article_url: "  WWW.example.org/story" },
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-039");
    assert.equal((await stored("www-url-put")).news_article_url, "https://example.org/story");
  });

  test("POST with a bare host (example.com/x) returns 400 E-INPUT-039 and stores nothing", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/news-articles",
      body: { slug: "bare-host-post", news_article_url: "example.com/x" },
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-039");
    assert.equal(await stored("bare-host-post"), undefined);
  });

  test("PUT with a bare host (example.com/x) returns 400 and keeps the stored URL", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/news-articles",
      body: { slug: "bare-host-put", news_article_url: "https://example.org/story" },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);

    const result = await request(createApp(), {
      method: "PUT",
      path: `/news-articles/${created.body.id}`,
      body: { news_article_url: "example.com/x" },
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-039");
    assert.equal((await stored("bare-host-put")).news_article_url, "https://example.org/story");
  });

  test("POST with an https URL passes and stores it", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/news-articles",
      body: { slug: "https-url", news_article_url: "https://example.org/story" },
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 201);
    assert.equal(result.body.news_article_url, "https://example.org/story");
  });
});

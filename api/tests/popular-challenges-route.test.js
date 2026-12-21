// Popular Challenges route tests — uses node:test + node:assert.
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

  const routePath = require.resolve("../routes/popular-challenges");
  delete require.cache[routePath];

  app.use("/popular-challenges", require("../routes/popular-challenges"));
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

describe("GET /popular-challenges/:slug", () => {
  test("returns 404 with E-PERSIST-004 for an unknown slug", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: "/popular-challenges/does-not-exist",
    });

    assert.equal(result.status, 404);
    assert.equal(result.body.error.code, "E-PERSIST-004");
  });
});

describe("POST /popular-challenges", () => {
  test("returns 400 with E-INPUT-001 when slug is missing", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/popular-challenges",
      body: {},
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-001");
  });
});

describe("PUT /popular-challenges/:id clears a field sent as null", () => {
  test("PUT with challenge_summary null clears the stored summary to the empty document", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/popular-challenges",
      body: { slug: "null-clear", challenge_summary: { version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "Summary" }] }] } },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.challenge_summary_plain, "Summary");

    const cleared = await request(createApp(), {
      method: "PUT",
      path: `/popular-challenges/${created.body.id}`,
      body: { challenge_summary: null },
      headers: { cookie: authCookie() },
    });
    assert.equal(cleared.status, 200);
    assert.deepStrictEqual(JSON.parse(cleared.body.challenge_summary), {
      version: 1,
      blocks: [{ type: "paragraph", content: [] }],
    });
    assert.equal(cleared.body.challenge_summary_plain, "");
  });
});

describe("coded rich-text errors surface as 400s naming the field", () => {
  test("POST with an unsupported document version returns 400 E-INPUT-052", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/popular-challenges",
      body: {
        slug: "rich-version",
        challenge_summary: { version: 2, blocks: [] },
      },
      headers: { cookie: authCookie() },
    });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-052");
    assert.equal(result.body.error.context.field, "challenge_summary.version");
    assert.equal(result.body.error.context.path, "version");
  });

  test("PUT sending only a format key returns 400 E-INPUT-051", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/popular-challenges",
      body: { slug: "rich-format", challenge_summary: { version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "Words." }] }] } },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);

    const result = await request(createApp(), {
      method: "PUT",
      path: `/popular-challenges/${created.body.id}`,
      body: { challenge_summary_format: "document" },
      headers: { cookie: authCookie() },
    });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-051");
    assert.equal(result.body.error.context.field, "challenge_summary_format");
    assert.match(result.body.error.context.reason, /is not accepted/);
  });

  test("POST with a bad document and no session cookie returns 401", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/popular-challenges",
      body: {
        slug: "rich-anon",
        challenge_summary: { version: 2, blocks: [] },
      },
    });
    assert.equal(result.status, 401);
  });
});

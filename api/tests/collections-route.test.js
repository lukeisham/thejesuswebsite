// Collections route tests. Error responses must keep the registry shape
// { error: { code, message } } (API-3).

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
const collectionModel = require("../models/collection.model");

function createApp() {
  const app = express();
  app.use(express.json());

  const routePath = require.resolve("../routes/collections");
  delete require.cache[routePath];

  app.use("/collections", require("../routes/collections"));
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

const slide = { kind: "slide", image: "/assets/images/a.jpg", alt: "a", width: 2, height: 3, title: "A" };
const signedIn = () => ({ cookie: authCookie() });
const call = (method, path, body, headers = signedIn()) => request(createApp(), { method, path, body, headers });

describe("GET /collections/:slug", () => {
  test("returns 404 with E-PERSIST-004 for an unknown slug", async () => {
    const result = await call("GET", "/collections/does-not-exist", undefined, {});
    assert.equal(result.status, 404);
    assert.equal(result.body.error.code, "E-PERSIST-004");
  });

  test("leaves out a draft collection, which the admin read holds", async () => {
    collectionModel.create({ slug: "hidden", title: "Hidden" });
    assert.equal((await call("GET", "/collections/hidden", undefined, {})).status, 404);
    assert.equal((await call("GET", "/collections/admin", undefined, {})).status, 401);
    assert.equal((await call("GET", "/collections/admin")).status, 200);
  });
});

describe("write routes", () => {
  test("are closed without a session", async () => {
    const made = collectionModel.create({ slug: "gate", title: "Gate" });
    assert.equal((await call("POST", "/collections", { slug: "x", title: "X" }, {})).status, 401);
    assert.equal((await call("PUT", `/collections/${made.id}`, { items: [] }, {})).status, 401);
    assert.equal((await call("DELETE", `/collections/${made.id}`, undefined, {})).status, 401);
  });

  test("save the items with a session and delete the collection", async () => {
    const created = await call("POST", "/collections", { slug: "show", title: "Show", kind: "slideshow", items: [slide] });
    assert.equal(created.status, 201);
    assert.equal(created.body.items.length, 1);
    const changed = await call("PUT", `/collections/${created.body.id}`, { summary: "S", items: [] });
    assert.deepEqual([changed.status, changed.body.summary, changed.body.items], [200, "S", []]);
    assert.equal((await call("DELETE", `/collections/${created.body.id}`)).status, 204);
  });

  test("name the first item that is not valid", async () => {
    for (const bad of [
      { kind: "slide", ...slide, image: "https://elsewhere.test/a.jpg" },
      { kind: "slide", ...slide, image: "/assets/../secret" },
      { kind: "record", record_type: "users", record_id: 1 },
      { kind: "list", list_key: "nobody" },
      { kind: "text", body: "words" },
      { kind: "other" },
    ]) {
      const result = await call("POST", "/collections", { slug: "bad", title: "Bad", items: [slide, bad] });
      assert.equal(result.status, 400, JSON.stringify(bad));
      assert.match(JSON.stringify(result.body), /items\[1\]/);
    }
  });
});

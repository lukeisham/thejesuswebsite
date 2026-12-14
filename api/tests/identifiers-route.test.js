// Smoke tests of the identifier routes against an in-memory database (TEST-4).

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const http = require("http");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
const { clearAuthSessions } = require("./helpers/test-setup");
const requireAuth = require("../middleware/auth");

const testDb = createTestDb();

const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

function createApp() {
  const app = express();
  app.use(express.json());

  const routePath = require.resolve("../routes/identifiers");
  delete require.cache[routePath];

  app.use("/identifiers", require("../routes/identifiers"));
  return app;
}

const adminCookie = () => `sid=${requireAuth.createSession("admin")}`;

function request(app, { method, path: reqPath, headers, body }) {
  return createTestServer(app).then(
    ({ server, port }) =>
      new Promise((resolve, reject) => {
        const req = http.request(
          {
            hostname: "127.0.0.1",
            port,
            path: reqPath,
            method,
            headers: { "Content-Type": "application/json", ...headers },
          },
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

        req.end(body && JSON.stringify(body));
      }),
  );
}

beforeEach(() => {
  clearAuthSessions();
});

describe("GET /identifiers/:id", () => {
  test("returns 404 with E-PERSIST-004 for an unknown id", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: "/identifiers/999999",
      headers: { Cookie: adminCookie() },
    });

    assert.equal(result.status, 404);
    assert.equal(result.body.error.code, "E-PERSIST-004");
  });
});

describe("GET /identifiers page validation", () => {
  test("?page=abc returns 400 E-INPUT-005 naming page", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: "/identifiers?page=abc",
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-005");
    assert.equal(result.body.error.context.field, "page");
  });
});

describe("POST /identifiers body check", () => {
  test("a body with no writable field returns 400 E-INPUT-001", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/identifiers",
      headers: { Cookie: adminCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-001");
  });
});

describe("GET /identifiers/:id gate", () => {
  const draft = () =>
    testDb.prepare("INSERT INTO identifiers (title, published_draft) VALUES ('Draft', 0)").run()
      .lastInsertRowid;

  test("returns 401 without a session", async () => {
    const result = await request(createApp(), { method: "GET", path: `/identifiers/${draft()}` });

    assert.equal(result.status, 401);
  });

  test("returns the draft row with a valid session", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: `/identifiers/${draft()}`,
      headers: { Cookie: adminCookie() },
    });

    assert.equal(result.status, 200);
    assert.equal(result.body.title, "Draft");
  });
});

describe("identifier writes with a bad published_draft", () => {
  test("POST and PUT return 400 E-INPUT-038 and write nothing", async () => {
    const id = testDb.prepare("INSERT INTO identifiers (title, published_draft) VALUES ('Kept', 0)")
      .run().lastInsertRowid;
    const count = () => testDb.prepare("SELECT COUNT(*) AS total FROM identifiers").get().total;
    const before = count();

    for (const [method, reqPath] of [["POST", "/identifiers"], ["PUT", `/identifiers/${id}`]]) {
      for (const published_draft of [2, "1", true]) {
        const result = await request(createApp(), {
          method,
          path: reqPath,
          headers: { Cookie: adminCookie() },
          body: { title: "Changed", published_draft },
        });

        assert.equal(result.status, 400);
        assert.equal(result.body.error.code, "E-INPUT-038");
        assert.equal(result.body.error.context.field, "published_draft");
      }
    }
    assert.equal(count(), before);
    assert.equal(testDb.prepare("SELECT title FROM identifiers WHERE id = ?").get(id).title, "Kept");
  });
});

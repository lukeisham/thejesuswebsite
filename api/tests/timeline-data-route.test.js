// Tests for routes/timeline-data.js and models/timeline-data.model.js: the
// sign-in gate, the published filter, the batch save and the promotion.

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const testDb = createTestDb();
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };

const requireAuth = require("../middleware/auth");

let server;
let base;
let cookie;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/timeline-data", require("../routes/timeline-data"));
  const started = await createTestServer(app);
  server = started.server;
  base = `http://127.0.0.1:${started.port}/timeline-data`;
  cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;
});

after(() => closeTestServer(server));

async function call(method, route, { body, signedIn = true } = {}) {
  const response = await fetch(base + route, {
    method,
    headers: { "content-type": "application/json", ...(signedIn && { cookie }) },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const count = () => testDb.prepare("SELECT COUNT(*) AS total FROM timeline_data").get().total;

describe("timeline-data routes", () => {
  test("each write and unpublished read needs a sign-in", async () => {
    const calls = [
      ["GET", "/admin"], ["GET", "/admin/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"],
      ["POST", "/batch"], ["POST", "/1/promote"],
    ];
    for (const [method, route] of calls) {
      const response = await call(method, route, { signedIn: false });
      assert.equal(response.status, 401, `${method} ${route}`);
    }
  });

  test("a signed-in save takes a TD code, and a draft is not public", async () => {
    const created = await call("POST", "", { body: { title: "A coin", slug: "a-coin", year_from: 26, year_to: 36 } });
    assert.equal(created.status, 201);
    assert.equal(created.body.td_code, "TD-001");
    assert.equal(created.body.year_to, 36);
    assert.equal((await call("GET", "/a-coin", { signedIn: false })).status, 404);
    assert.equal((await call("GET", "/admin")).body[0].title, "A coin");

    testDb.prepare("UPDATE timeline_data SET published_draft = 1 WHERE id = ?").run(created.body.id);
    const read = await call("GET", "/a-coin", { signedIn: false });
    assert.equal(read.status, 200);
    assert.equal(read.body.td_code, undefined, "the code is not public");
  });

  test("years that cross are refused", async () => {
    const response = await call("POST", "", { body: { title: "B", slug: "b", year_from: 40, year_to: 30 } });
    assert.equal(response.status, 400);
    assert.equal(response.body.error.context.field, "year_to");
  });

  test("one bad change saves none of a batch", async () => {
    const before = count();
    const response = await call("POST", "/batch", {
      body: { changes: [{ title: "C", slug: "c" }, { title: "D", slug: "d", year_from: 0 }] },
    });
    assert.equal(response.status, 400);
    assert.deepEqual(response.body.error.context, { field: "year_from", index: 1 });
    assert.equal(count(), before);
  });

  test("a preview writes nothing, and the save makes and changes records", async () => {
    const before = count();
    const changes = [{ id: 1, note: "The small bronze one" }, { title: "E", slug: "e" }];
    const preview = await call("POST", "/batch", { body: { changes, dry_run: true } });
    assert.equal(preview.status, 200);
    assert.deepEqual(preview.body.saved, []);
    assert.equal(preview.body.records.length, 2);
    assert.equal(count(), before);
    assert.equal((await call("GET", "/admin/1")).body.note, null);

    const saved = await call("POST", "/batch", { body: { changes } });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.created.length, 1);
    assert.equal(saved.body.records[1].td_code, "TD-002", "the preview used no code");
    assert.equal(saved.body.records[1].published_draft, 0);
    assert.equal((await call("GET", "/admin/1")).body.note, "The small bronze one");
  });

  test("a promotion makes one draft witness, and a second one is refused", async () => {
    const first = await call("POST", "/1/promote", { body: { witness_type: "external" } });
    assert.equal(first.status, 201);
    assert.equal(first.body.witness_code, "EW-001");
    assert.equal(first.body.published_draft, 0);
    assert.equal((await call("GET", "/admin/1")).body.witness_id, first.body.id);

    const second = await call("POST", "/1/promote", { body: { witness_type: "external" } });
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, "E-PERSIST-034");
  });
});

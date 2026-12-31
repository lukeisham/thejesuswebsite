// Diagram route tests. Errors keep the registry shape (API-3).

const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const path = require("path");
const Module = require("module");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
const { createTestDb } = require("./helpers/db");

const testDb = createTestDb();
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };

function addRecord(slug, published) {
  const { lastInsertRowid } = testDb
    .prepare("INSERT INTO evidence (title, slug, published_draft) VALUES (?, ?, ?)")
    .run(`Invented ${slug}`, slug, published);
  testDb
    .prepare("INSERT INTO diagram_records SELECT id, ?, ? FROM diagrams WHERE slug = 'dating-diagram'")
    .run(slug, lastInsertRowid);
}
addRecord("shown", 1);
addRecord("draft", 0);

async function get(reqPath) {
  const app = express();
  app.use("/diagrams", require("../routes/diagrams"));
  const { server, port } = await createTestServer(app);
  try {
    const res = await fetch(`http://127.0.0.1:${port}${reqPath}`);
    return { status: res.status, body: await res.json() };
  } finally {
    await closeTestServer(server);
  }
}

test("GET /diagrams/:slug answers 200 with the published records", async () => {
  const { status, body } = await get("/diagrams/dating-diagram");
  assert.equal(status, 200);
  assert.deepEqual(body.records.map((r) => r.element_key), ["shown"]);
});

test("GET /diagrams/:slug answers 404 for an unknown slug", async () => {
  const { status, body } = await get("/diagrams/no-such-diagram");
  assert.equal(status, 404);
  assert.equal(body.error.code, "E-PERSIST-004");
});

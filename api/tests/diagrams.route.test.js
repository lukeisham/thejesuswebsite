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

const auth = require("../middleware/auth");
const session = () => ({ cookie: `${auth.SESSION_COOKIE}=${auth.createSession("tester")}` });

async function get(reqPath, options) {
  const app = express();
  app.use(express.json());
  app.use("/diagrams", require("../routes/diagrams"));
  const { server, port } = await createTestServer(app);
  try {
    const res = await fetch(`http://127.0.0.1:${port}${reqPath}`, options);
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

const GATED = [
  ["GET", "/diagrams/admin"],
  ["GET", "/diagrams/admin/dating-diagram"],
  ["PUT", "/diagrams/dating-diagram/parts/fixed-1"],
  ["DELETE", "/diagrams/dating-diagram/parts/fixed-1"],
  ["PUT", "/diagrams/dating-diagram/sequence"],
  ["PUT", "/diagrams/dating-diagram/texts/title"],
];
const put = (body) => ({
  method: "PUT",
  headers: { ...session(), "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

for (const [method, route] of GATED) {
  test(`${method} ${route} answers 401 without a session`, async () => {
    assert.equal((await get(route, { method })).status, 401);
  });
}

test("each gated route lets a session through", async () => {
  assert.equal((await get("/diagrams/admin", { headers: session() })).status, 200);
  assert.equal((await get("/diagrams/admin/dating-diagram", { headers: session() })).status, 200);
  const saved = await get("/diagrams/dating-diagram/parts/fixed-1", put({ shape: "drawn", label_title: " New " }));
  assert.equal(saved.status, 200);
  assert.equal(saved.body.parts[0].label_title, "New");
  const removed = await get("/diagrams/dating-diagram/parts/fixed-1", { method: "DELETE", headers: session() });
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.body.parts, []);
});

test("PUT refuses a box with no size and a record that does not exist", async () => {
  const box = await get("/diagrams/dating-diagram/parts/part-b", put({ shape: "box", x: 1, y: 1, width: 0, height: 5 }));
  assert.equal(box.status, 400);
  assert.equal(box.body.error.code, "E-INPUT-074");
  const link = await get("/diagrams/dating-diagram/parts/fixed-1", put({ shape: "drawn", evidence_id: 999999 }));
  assert.equal(link.body.error.code, "E-INPUT-075");
});

test("PUT sequence lets a session through and refuses a key named twice", async () => {
  const saved = await get("/diagrams/dating-diagram/sequence", put({ steps: ["fixed-1"] }));
  assert.equal(saved.status, 200);
  assert.equal(saved.body.parts.find((part) => part.element_key === "fixed-1").step_number, 1);
  const twice = await get("/diagrams/dating-diagram/sequence", put({ steps: ["fixed-1", "fixed-1"] }));
  assert.equal(twice.status, 400);
  assert.equal(twice.body.error.code, "E-INPUT-076");
});

test("PUT text lets a session through, and refuses long words and an unknown slug", async () => {
  const saved = await get("/diagrams/dating-diagram/texts/title", put({ body: " Invented " }));
  assert.deepEqual(saved.body.texts, [{ text_key: "title", body: "Invented" }]);
  const long = await get("/diagrams/dating-diagram/texts/title", put({ body: "a".repeat(601) }));
  assert.equal(long.status, 400);
  assert.equal(long.body.error.code, "E-INPUT-077");
  const unknown = await get("/diagrams/no-such-diagram/texts/title", put({ body: "Invented" }));
  assert.equal(unknown.body.error.code, "E-PERSIST-004");
});

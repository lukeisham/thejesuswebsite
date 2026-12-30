// Tests services/record-saves.js, routes/record-saves.js and
// models/record-save.model.js behind the real content routes.

const { test, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");

const { createTestDb } = require("./helpers/db");

const testDb = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };

// The publish route writes a real page. Without this it lands in frontend/,
// where a commit would publish it. Set before the routes are required.
const { CONTENT_PAGES } = require("../config/content-pages");
const pagesDir = fs.mkdtempSync(path.join(os.tmpdir(), "record-saves-test-"));
for (const [type, page] of Object.entries(CONTENT_PAGES)) {
  CONTENT_PAGES[type] = { ...page, outputDir: path.join(pagesDir, type) };
}

const auth = require("../middleware/auth");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.use(require("../services/record-saves"));
  // The picture routers read their own bodies, so they mount before the
  // shared JSON parser, as in server.js.
  app.use("/uploads", require("../routes/uploads"));
  app.use("/pictures", require("../routes/pictures"));
  app.use(express.json());
  app.use(require("../services/page-sync"));
  for (const name of [
    "essays", "evidence", "responses", "historiography", "blog-posts", "news-articles",
    "wikipedia", "popular-challenges", "academic-challenges", "collections",
    "identifiers", "sources", "resources", "maps", "arbor", "site-settings", "manuscripts",
    "publish", "record-saves", "footnote-notes", "witnesses",
  ]) {
    app.use(`/${name}`, require(`../routes/${name}`));
  }
  const started = await createTestServer(app);
  server = started.server;
  baseUrl = `http://127.0.0.1:${started.port}`;
});

after(async () => {
  await closeTestServer(server);
  fs.rmSync(pagesDir, { recursive: true, force: true });
});

beforeEach(() => {
  testDb.exec("DELETE FROM record_saves");
  auth.clearSessions();
});

async function call(method, path, { as, body, raw, contentType = "application/json" } = {}) {
  const headers = { "content-type": contentType };
  if (as) headers.cookie = `${auth.SESSION_COOKIE}=${auth.createSession(as)}`;
  const payload = raw ?? (body && JSON.stringify(body));
  const res = await fetch(baseUrl + path, { method, headers, body: payload });
  const text = await res.text();
  return { status: res.status, body: text && res.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text };
}

const rows = () =>
  testDb.prepare("SELECT record_type, record_id, created_by, updated_by FROM record_saves ORDER BY record_type, record_id").all();

test("the list answers 401 without a session and 200 with one", async () => {
  assert.equal((await call("GET", "/record-saves/admin")).status, 401);
  assert.equal((await call("GET", "/record-saves/admin", { as: "mary" })).status, 200);
});

test("a create names the creator, and a later save keeps it", async () => {
  const made = await call("POST", "/essays", { as: "mary", body: { slug: "one", essay_title: "One" } });
  assert.equal(made.status, 201);
  await call("PUT", `/essays/${made.body.id}`, { as: "john", body: { essay_title: "Two" } });
  const [row] = (await call("GET", "/record-saves/admin", { as: "admin" })).body;
  assert.equal(row.title, "Two");
  assert.equal(row.created_by, "mary");
  assert.equal(row.updated_by, "john");
});

test("each kind of record is listed after it is made", async () => {
  const post = async (path, body) => {
    const res = await call("POST", path, { as: "mary", body });
    assert.ok(res.status < 300, `${path} answered ${res.status}: ${JSON.stringify(res.body)}`);
    return res.body;
  };
  const a = await post("/evidence", { slug: "a", title: "A" });
  const b = await post("/evidence", { slug: "b", title: "B" });
  const challenge = await post("/popular-challenges", { slug: "p", challenge_title: "P" });
  await post("/academic-challenges", { slug: "q", challenge_title: "Q" });
  await post("/responses", { slug: "r", response_title: "R", challenge_id: challenge.id });
  await post("/historiography", { slug: "h", essay_title: "H" });
  await post("/blog-posts", { slug: "bp", blog_title: "BP" });
  await post("/news-articles", { slug: "n", news_article_title: "N" });
  await post("/wikipedia", { slug: "w", wikipedia_article_title: "W" });
  await post("/collections", { slug: "c", title: "C" });
  await post("/identifiers", { title: "I" });
  await post("/sources", { mla_book_title: "S" });
  await post("/resources", { list_key: "people", resource_title: "Res" });
  const map = await post("/maps", { map_key: "test-map", map_name: "M" });
  const town = await post("/evidence", { slug: "town", title: "Town", gospel_category: "places" });
  assert.equal((await call("PUT", `/maps/places/${town.id}`, { as: "mary", body: { map_key: "galilee", x: 1, y: 1 } })).status, 200);
  await post("/arbor", { source_id: a.id, target_id: b.id, relationship_type: "supports" });
  assert.equal((await call("PUT", `/arbor/nodes/${a.id}`, { as: "mary", body: { x: 1, y: 2 } })).status < 300, true);
  assert.equal((await call("PUT", "/site-settings", { as: "mary", body: { title: "T" } })).status, 200);

  const listed = (await call("GET", "/record-saves/admin", { as: "mary" })).body;
  const types = new Set(listed.map((row) => row.record_type));
  assert.deepEqual([...types].sort(), [
    "academic-challenges", "arbor-edges", "arbor-nodes", "blog-posts", "collections", "essays",
    "evidence", "historiography", "identifiers", "map-pins", "maps", "news-articles",
    "popular-challenges", "resources", "responses", "site-settings", "sources", "wikipedia",
  ].filter((type) => type !== "essays").sort());

  testDb.exec("DELETE FROM record_saves");
  await post(`/publish/evidence/${a.id}`);
  assert.ok(fs.existsSync(path.join(pagesDir, "evidence", "a.html")));
  assert.deepEqual(rows(), [
    { record_type: "evidence", record_id: a.id, created_by: null, updated_by: "mary" },
  ]);
});

test("a refused or failed write records nothing, and a deleted record leaves the list", async () => {
  await call("POST", "/essays", { body: { slug: "no" } });
  await call("PUT", "/essays/999999", { as: "mary", body: { essay_title: "x" } });
  assert.deepEqual(rows(), []);

  const made = await call("POST", "/essays", { as: "mary", body: { slug: "gone", essay_title: "Gone" } });
  await call("DELETE", `/essays/${made.body.id}`, { as: "mary" });
  assert.deepEqual((await call("GET", "/record-saves/admin", { as: "mary" })).body, []);
});

test("creating, editing, publishing and deleting a manuscript records the saver", async () => {
  const signedOut = await call("POST", "/manuscripts", { body: { technical_name: "NO1" } });
  assert.equal(signedOut.status, 401);
  assert.deepEqual(rows(), []);

  const made = await call("POST", "/manuscripts", {
    as: "mary",
    body: { common_name: "Test Codex", technical_name: "RS1", links: [] },
  });
  assert.equal(made.status, 201);
  assert.deepEqual(rows(), [
    { record_type: "manuscripts", record_id: made.body.id, created_by: "mary", updated_by: "mary" },
  ]);

  const edited = await call("PUT", `/manuscripts/${made.body.id}`, {
    as: "john",
    body: { common_name: "Renamed Codex", technical_name: "RS1", links: [] },
  });
  assert.equal(edited.status, 200);
  assert.deepEqual(rows(), [
    { record_type: "manuscripts", record_id: made.body.id, created_by: "mary", updated_by: "john" },
  ]);

  const listed = (await call("GET", "/record-saves/admin", { as: "admin" })).body;
  assert.ok(listed.some((row) => row.record_type === "manuscripts" && row.title === "Renamed Codex"));

  // Publishing goes through the identifiers publish route and records there.
  const published = await call("POST", `/publish/identifiers/${made.body.id}`, { as: "mary" });
  assert.equal(published.status, 200);
  assert.ok(
    rows().some(
      (row) => row.record_type === "identifiers" && row.record_id === made.body.id && row.updated_by === "mary",
    ),
  );

  const removed = await call("DELETE", `/manuscripts/${made.body.id}`, { as: "john" });
  assert.equal(removed.status, 204);
  const afterDelete = rows().find((row) => row.record_type === "manuscripts");
  assert.equal(afterDelete.created_by, "mary");
  assert.equal(afterDelete.updated_by, "john");
  // The deleted manuscript leaves the list, which joins on the record.
  const listedAfter = (await call("GET", "/record-saves/admin", { as: "admin" })).body;
  assert.ok(!listedAfter.some((row) => row.record_type === "manuscripts"));
});

test("a picture upload, metadata save and delete are recorded", async () => {
  const sharp = require("sharp");
  const png = await sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 7, g: 8, b: 9 } },
  })
    .png()
    .toBuffer();
  const uploaded = await call("POST", "/uploads", {
    as: "mary",
    raw: png,
    contentType: "image/png",
  });
  assert.equal(uploaded.status, 201);
  const pictureId = uploaded.body.id;

  let listed = (await call("GET", "/record-saves/admin", { as: "mary" })).body;
  const made = listed.find((row) => row.record_type === "pictures" && row.record_id === pictureId);
  assert.ok(made, "the upload is listed as a picture save");
  assert.equal(made.created_by, "mary");

  const saved = await call("PUT", `/pictures/${pictureId}`, {
    as: "john",
    body: { alt: "A dot" },
  });
  assert.equal(saved.status, 200);
  listed = (await call("GET", "/record-saves/admin", { as: "mary" })).body;
  const edited = listed.find((row) => row.record_type === "pictures" && row.record_id === pictureId);
  assert.equal(edited.title, "A dot");
  assert.equal(edited.created_by, "mary");
  assert.equal(edited.updated_by, "john");

  const removed = await call("DELETE", `/pictures/${pictureId}`, { as: "john" });
  assert.equal(removed.status, 200);
  listed = (await call("GET", "/record-saves/admin", { as: "mary" })).body;
  assert.equal(
    listed.some((row) => row.record_type === "pictures" && row.record_id === pictureId),
    false,
    "a deleted picture drops out of the list",
  );
});

test("a batch records each saved record, and a preview records none", async () => {
  const ids = [];
  for (const slug of ["saved-batch-a", "saved-batch-b"]) {
    ids.push((await call("POST", "/evidence", { as: "mary", body: { title: slug, slug } })).body.id);
  }
  const changes = ids.map((id) => ({ id, set: { map_location: "Galilee" } }));
  testDb.exec("DELETE FROM record_saves");
  await call("POST", "/evidence/batch", { as: "mary", body: { dry_run: true, changes } });
  assert.deepEqual(rows(), []);

  await call("POST", "/evidence/batch", { as: "mary", body: { changes } });
  assert.deepEqual(rows().map((row) => [row.record_type, row.record_id, row.updated_by]), ids.map((id) => ["evidence", id, "mary"]));
});

test("footnote note writes are recorded, and a reused id takes the new creator", async () => {
  const save = () => rows().find((row) => row.record_type === "footnote-notes");

  const made = await call("POST", "/footnote-notes", { as: "mary", body: { text: "A shared note." } });
  assert.equal(made.status, 201);
  assert.equal(save().created_by, "mary");

  await call("PUT", `/footnote-notes/${made.body.id}`, { as: "john", body: { text: "A changed note." } });
  assert.deepEqual([save().created_by, save().updated_by], ["mary", "john"]);
  const listed = (await call("GET", "/record-saves/admin", { as: "admin" })).body;
  assert.ok(listed.some((row) => row.record_type === "footnote-notes" && row.title === "A changed note."));

  assert.equal((await call("DELETE", `/footnote-notes/${made.body.id}`, { as: "admin" })).status, 200);
  assert.equal(save().updated_by, "admin");

  const next = await call("POST", "/footnote-notes", { as: "john", body: { text: "Another note." } });
  assert.equal(next.body.id, made.body.id);
  assert.deepEqual([save().created_by, save().updated_by], ["john", "john"]);
});

test("saving a witness's text counts as a save of the witness", async () => {
  const made = await call("POST", "/witnesses", { as: "mary", body: { witness_type: "external", slug: "w", title: "W" } });
  testDb.exec("DELETE FROM record_saves");
  const text = {
    body: JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "Words" }] }] }),
    source_note: "A book",
    format_note: "I added breaks.",
  };
  await call("PUT", `/witnesses/${made.body.id}/texts/passage`, { as: "john", body: text });
  assert.deepEqual(rows().map((r) => [r.record_type, r.record_id, r.updated_by]), [["witnesses", made.body.id, "john"]]);
});

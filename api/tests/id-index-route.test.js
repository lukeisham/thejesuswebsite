// Smoke tests of the ID index route against an in-memory database (TEST-4).

const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const testDb = createTestDb();
const configPath = require.resolve("../config");
Module._cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };

const add = (sql) => Number(testDb.prepare(sql).run().lastInsertRowid);
const published = add("INSERT INTO identifiers (wikidata_id, individual, published_draft) VALUES ('Q999001', 'Invented <Person>', 1)");
add("INSERT INTO identifiers (wikidata_id, published_draft) VALUES ('Q999002', 0)");
const doi = add("INSERT INTO identifiers (doi, published_draft) VALUES ('10.1234/abc', 1)");
const stone = add("INSERT INTO evidence (title, slug, published_draft) VALUES ('Invented stone', 'invented-stone', 1)");
const draft = add("INSERT INTO evidence (title, slug, published_draft) VALUES ('Draft stone', 'draft-stone', 0)");
const essay = add("INSERT INTO context_essays (essay_title, slug, published_draft) VALUES ('Invented essay', 'invented-essay', 1)");
add(`INSERT INTO evidence_identifiers (evidence_id, identifier_id) VALUES (${stone}, ${published}), (${draft}, ${published})`);
add(`INSERT INTO context_essay_identifiers (context_essay_id, identifier_id) VALUES (${essay}, ${doi})`);
add("INSERT INTO witnesses (witness_type, witness_code, slug, title, published_draft) VALUES ('external', 'EW-999', 'invented-witness', 'Invented witness', 1)");
add("INSERT INTO apologetics (code, slug, title, published_draft) VALUES ('AP-999', 'invented-defence', 'Invented defence', 1)");
add("INSERT INTO world_events (code, slug, title, published_draft) VALUES ('WE-999', 'invented-event', 'Invented event', 1)");

async function get(path) {
  const app = express();
  app.use("/id-index", require("../routes/id-index"));
  const { server, port } = await createTestServer(app);
  try {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    return { status: response.status, headers: response.headers, body: await response.text() };
  } finally {
    await closeTestServer(server);
  }
}

async function everyPage() {
  const first = await get("/id-index");
  const pages = Number(/Page 1 of (\d+)/.exec(first.body)?.[1] ?? 1);
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => get(`/id-index?page=${i + 2}`)));
  return { ...first, body: [first, ...rest].map((page) => page.body).join("") };
}

test("lists published IDs with their records and registry pages, escaped", async () => {
  const { status, headers, body } = await everyPage();
  assert.equal(status, 200);
  assert.equal(headers.get("x-robots-tag"), "noindex");
  assert.match(body, /Q999001.*Invented &lt;Person&gt;.*href="\/evidence\/invented-stone".*wikidata\.org\/wiki\/Q999001/);
  assert.match(body, /DOI.*10\.1234\/abc.*\/contextual-essays\/invented-essay.*doi\.org/);
});

test("leaves out drafts", async () => {
  const { body } = await everyPage();
  assert.doesNotMatch(body, /Q999002|draft-stone/);
});

test("leaves out the hidden record codes", async () => {
  const { body } = await everyPage();
  assert.doesNotMatch(body, /EW-999|AP-999|WE-999/);
});

test("refuses a page that is not a positive number", async () => {
  assert.equal((await get("/id-index?page=0")).status, 400);
});

test("answers 404 past the last page", async () => {
  assert.equal((await get("/id-index?page=2")).status, 404);
});

test("names an unnamed ID after the records that link it", async () => {
  const { body } = await everyPage();
  assert.match(body, /10\.1234\/abc<\/td><td>Invented essay<\/td>/);
});

test("lookup answers one ID as JSON, ignoring case, with published records only", async () => {
  const found = JSON.parse((await get("/id-index/lookup?id=q999001")).body).matches;
  assert.equal(found.length, 1);
  assert.equal(found[0].registry_url, "https://www.wikidata.org/wiki/Q999001");
  assert.deepEqual(found[0].records.map((r) => r.url), ["https://thejesuswebsite.org/evidence/invented-stone"]);
  assert.deepEqual(JSON.parse((await get("/id-index/lookup?id=Q999002")).body).matches, []);
  assert.equal((await get("/id-index/lookup")).status, 400);
});

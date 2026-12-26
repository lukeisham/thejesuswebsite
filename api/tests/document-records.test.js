// Smoke tests for the apologetic and world event records (TEST-2): codes, the
// shared ISBN, the publish filter, the derived lists and the write gate.

const { test, describe, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { createTestDb } = require("./helpers/db");
const { isbnKey } = require("../lib/isbn");

let db;
let server;
let base;
let cookie;

// Every module that holds the database is loaded again on each fresh one.
const FRESH = /[\\/]api[\\/](config|models|routes|middleware)/;

beforeEach(async () => {
  db = createTestDb();
  for (const key of Object.keys(require.cache)) if (FRESH.test(key)) delete require.cache[key];
  require.cache[require.resolve("../config")] = { exports: db, loaded: true };
  const { createSession } = require("../middleware/auth");
  const app = express();
  app.use(express.json());
  app.use("/apologetics", require("../routes/apologetics"));
  app.use("/world-events", require("../routes/world-events"));
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  cookie = `sid=${createSession("test")}`;
});

afterEach(() => new Promise((resolve) => server.close(resolve)));

const send = async (path, body, headers = { cookie }) => {
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...headers },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
};

const book = (slug, extra = {}) => ({ title: slug, slug, published_draft: 1, ...extra });

test("an ISBN-10 and the ISBN-13 of one book give one key, and a wrong digit gives none", () => {
  assert.equal(isbnKey("3-16-148410-X"), "9783161484100");
  assert.equal(isbnKey("978-3-16-148410-0"), "9783161484100");
  assert.equal(isbnKey("978-3-16-148410-1"), null);
});

describe("apologetics", () => {
  test("a write needs a session", async () => {
    assert.equal((await send("/apologetics", book("a"), {})).status, 401);
    assert.equal((await send("/apologetics", book("a"))).status, 201);
  });

  test("each record gets the next code, and one book is recorded once", async () => {
    const first = await send("/apologetics", book("first", { isbn: "3-16-148410-X" }));
    assert.equal(first.body.code, "AP-001");
    const copy = await send("/apologetics", book("copy", { isbn: "978-3-16-148410-0" }));
    assert.equal(copy.status, 409);
    assert.equal(copy.body.error.context.field, "isbn");
    // The refused save used no code, and two records with no ISBN do not clash.
    assert.equal((await send("/apologetics", book("second", { isbn: " " }))).body.code, "AP-002");
    assert.equal((await send("/apologetics", book("third"))).body.code, "AP-003");
  });

  test("an ISBN with a wrong check digit is refused by name", async () => {
    const reply = await send("/apologetics", book("a", { isbn: "978-3-16-148410-1" }));
    assert.equal(reply.status, 400);
    assert.equal(reply.body.error.context.field, "isbn");
  });
});

test("the lists and the public read hold published records only", async () => {
  await send("/world-events", book("shown", { location: "Rome" }));
  await send("/world-events", book("draft", { published_draft: 0 }));
  const resources = require("../models/resource.model");
  const rows = resources.getByListKey("world-events");
  assert.deepEqual(rows.map((row) => [row.code, row.resource_url]), [["WE-001", "/resources/world-events/shown"]]);
  assert.equal((await send("/world-events/draft")).status, 404);
  assert.throws(() => resources.create({ list_key: "apologetics", resource_title: "Hand row" }));
});

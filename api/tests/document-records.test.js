// Smoke tests for the apologetic and world event records (TEST-2): codes, the
// shared ISBN, the publish filter, the derived lists, the write gate, and a
// world event's place and category.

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
  assert.deepEqual(rows.map((row) => [row.code, row.resource_url]), [[undefined, "/resources/world-events/shown"]]);
  const shown = (await send("/world-events/shown")).body;
  assert.equal("code" in shown, false, "the code is hidden from the public read");
  assert.equal((await send("/world-events/draft")).status, 404);
  assert.throws(() => resources.create({ list_key: "apologetics", resource_title: "Hand row" }));
});

test("the one identifier field saves into the shared table and shows as text", async () => {
  const field = (value) => ({ identifier: { kind: "pleiades_number", value } });
  const first = await send("/world-events", book("first", field(" 123 ")));
  assert.deepEqual(first.body.identifier, { kind: "pleiades_number", value: "123" });
  await send("/world-events", book("second", field("123")));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM identifiers WHERE pleiades_number = '123'").get().n, 1, "one number, one row");
  assert.deepEqual((await send("/world-events/first")).body.numbers, [
    { text: "Pleiades 123", href: "https://pleiades.stoa.org/places/123", field: "pleiades_number", value: "123" },
  ]);
  const [row] = require("../models/resource.model").getByListKey("world-events");
  assert.equal(row.numbers[0].text, "Pleiades 123");
  assert.equal((await send("/world-events", book("bad", { identifier: { kind: "title", value: "x" } }))).status, 400);
});

test("an ISBN typed in the field keeps one record to a book", async () => {
  const field = (value) => ({ identifier: { kind: "isbn", value } });
  assert.equal((await send("/apologetics", book("first", field("3-16-148410-X")))).status, 201);
  assert.equal((await send("/apologetics", book("copy", field("978-3-16-148410-0")))).status, 409);
  assert.equal((await send("/apologetics", book("bad", field("978-3-16-148410-1")))).status, 400);
});

describe("world events", () => {
  test("each signed-in route is closed without a session and open with one", async () => {
    const { body: made } = await send("/world-events", book("gated", { published_draft: 0 }));
    // A PUT that sends published_draft is refused, so it sends a title alone.
    const bodies = { POST: book("other"), PUT: { title: "Renamed" } };
    const call = async (method, path, headers) =>
      (await fetch(base + path, {
        method,
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(bodies[method]),
      })).status;
    const routes = [
      ["GET", "/world-events/admin", 200],
      ["GET", `/world-events/admin/${made.id}`, 200],
      ["POST", "/world-events", 201],
      ["PUT", `/world-events/${made.id}`, 200],
      ["DELETE", `/world-events/${made.id}`, 204],
    ];
    for (const [method, path, open] of routes) {
      assert.equal(await call(method, path, {}), 401, `${method} ${path}`);
      assert.equal(await call(method, path, { cookie }), open, `${method} ${path}`);
    }
  });

  test("a bad year is refused by name", async () => {
    const reply = await send("/world-events", book("crossed", { date_from: 70, date_to: -4 }));
    assert.equal(reply.status, 400);
    assert.equal(reply.body.error.context.field, "date_to");
  });

  test("a code is not used again after a delete", async () => {
    const model = require("../models/world-event.model");
    const first = model.create(book("first"));
    model.remove(first.id);
    assert.equal(model.create(book("second")).code, "WE-002");
  });

  test("the list is oldest first, with undated events last", async () => {
    await send("/world-events", book("undated"));
    await send("/world-events", book("late", { date_from: 70 }));
    await send("/world-events", book("early", { date_from: -4 }));
    const rows = require("../models/resource.model").getByListKey("world-events");
    assert.deepEqual(rows.map((row) => row.resource_url.split("/").pop()), ["early", "late", "undated"]);
  });
});

test("a hand row is refused on the World Events list", () => {
  const resources = require("../models/resource.model");
  assert.throws(() => resources.create({ list_key: "world-events", resource_title: "Hand row" }));
});

test("a world event saves its place and link, and a latitude off the globe is refused by name", async () => {
  const place = { map_lat: 0, map_lng: 33.75, map_radius_km: 600, encyclopedia_url: "https://en.wikipedia.org/wiki/Rome" };
  assert.equal((await send("/world-events", book("placed", place))).status, 201);
  const shown = (await send("/world-events/placed")).body;
  assert.deepEqual(Object.fromEntries(Object.keys(place).map((key) => [key, shown[key]])), place);
  const refused = await send("/world-events", book("off", { map_lat: 100 }));
  assert.equal(refused.status, 400);
  assert.equal(refused.body.error.context.field, "map_lat");
});

test("a world event shows its category in the list, and an unknown one is refused by name", async () => {
  assert.equal((await send("/world-events", book("sorted", { category: "war", published_draft: 1 }))).status, 201);
  assert.equal((await send("/world-events/sorted")).body.category, "war");
  const resources = require("../models/resource.model");
  assert.equal(resources.getByListKey("world-events").find((row) => row.resource_url.endsWith("/sorted")).category, "war");
  const refused = await send("/world-events", book("odd", { category: "sport" }));
  assert.equal(refused.body.error.context.field, "category");
});

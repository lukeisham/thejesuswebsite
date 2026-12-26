// Resources API tests — model + route layer, using node:test + node:assert.
// Covers the holding-pen flag (in_holding_pen), the admin read routes
// (GET /resources/admin, GET /resources/admin/holding-pen), and list_key
// validation on create()/update().

process.env.DB_PATH = ":memory:";

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const express = require("express");
const http = require("http");

const SCHEMA_PATH = path.resolve(
  __dirname,
  "..",
  "..",
  "database",
  "schema.sql",
);

const db = require("../config");
const schema = fs.readFileSync(SCHEMA_PATH, "utf8");
db.exec(schema);

const resourceModel = require("../models/resource.model");
const requireAuth = require("../middleware/auth");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
const { createSession } = requireAuth;

// ── Helpers ───────────────────────────────────────────────────────────────────

function seedResource(overrides = {}) {
  return resourceModel.create({
    list_key: overrides.list_key || "ot-verses",
    resource_title: overrides.resource_title || "Test Resource",
    resource_url: overrides.resource_url,
    resource_description: overrides.resource_description || "A test resource.",
    sort_order: overrides.sort_order ?? 0,
    published_draft: overrides.published_draft ?? 1,
    in_holding_pen: overrides.in_holding_pen ?? 0,
    item_type: overrides.item_type || "item",
  });
}

/** Make an HTTP request against a mounted Express app, resolve { status, body }. */
function makeRequest(app, method, reqPath, { cookie, body } = {}) {
  return new Promise((resolve, reject) => {
    createTestServer(app).then(({ server, port }) => {
      const options = {
        hostname: "127.0.0.1",
        port,
        path: reqPath,
        method,
        headers: { "Content-Type": "application/json" },
      };
      if (cookie) options.headers.Cookie = cookie;

      const req = http.request(options, (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          closeTestServer(server);
          try {
            resolve({
              status: res.statusCode,
              body: data ? JSON.parse(data) : null,
            });
          } catch (_e) {
            resolve({ status: res.statusCode, body: data || null });
          }
        });
      });
      req.on("error", (e) => {
        closeTestServer(server);
        reject(e);
      });
      if (body) req.write(JSON.stringify(body));
      req.end();
    });
  });
}

function authCookie() {
  const token = createSession("admin");
  return `sid=${token}`;
}

function clearResources() {
  db.exec("DELETE FROM resources");
}

// ── Model: holding pen ─────────────────────────────────────────────────────────

describe("resource model: holding pen", () => {
  beforeEach(clearResources);

  test("getByListKeyAdmin excludes parked items", () => {
    seedResource({ resource_title: "Filed", list_key: "ot-verses" });
    seedResource({
      resource_title: "Parked",
      list_key: "ot-verses",
      in_holding_pen: 1,
    });

    const items = resourceModel.getByListKeyAdmin("ot-verses");
    const titles = items.map((r) => r.resource_title);
    assert.ok(titles.includes("Filed"));
    assert.ok(!titles.includes("Parked"));
  });

  test("getByListKey (public) excludes parked items", () => {
    seedResource({
      resource_title: "Public Filed",
      list_key: "ot-verses",
      published_draft: 1,
    });
    seedResource({
      resource_title: "Public Parked",
      list_key: "ot-verses",
      published_draft: 1,
      in_holding_pen: 1,
    });

    const items = resourceModel.getByListKey("ot-verses");
    const titles = items.map((r) => r.resource_title);
    assert.ok(titles.includes("Public Filed"));
    assert.ok(!titles.includes("Public Parked"));
  });

  test("getHoldingPen returns items from every list, ordered by title", () => {
    seedResource({
      resource_title: "Zebra",
      list_key: "objects",
      in_holding_pen: 1,
    });
    seedResource({
      resource_title: "Apple",
      list_key: "people",
      in_holding_pen: 1,
    });
    seedResource({ resource_title: "Not Parked", list_key: "objects" });

    const pen = resourceModel.getHoldingPen();
    assert.equal(pen.length, 2);
    assert.equal(pen[0].resource_title, "Apple");
    assert.equal(pen[1].resource_title, "Zebra");
    assert.equal(pen[1].list_key, "objects");
  });

  test("parking then filing moves an item between the pen and its list", () => {
    const item = seedResource({ resource_title: "Movable", list_key: "objects" });

    const parked = resourceModel.update(item.id, { in_holding_pen: 1 });
    assert.equal(parked.in_holding_pen, 1);
    assert.equal(parked.list_key, "objects"); // list_key preserved while parked
    assert.equal(resourceModel.getByListKeyAdmin("objects").length, 0);
    assert.equal(resourceModel.getHoldingPen().length, 1);

    const filed = resourceModel.update(item.id, {
      list_key: "objects",
      in_holding_pen: 0,
    });
    assert.equal(filed.in_holding_pen, 0);
    assert.equal(resourceModel.getByListKeyAdmin("objects").length, 1);
    assert.equal(resourceModel.getHoldingPen().length, 0);
  });

  test("update() rejects an invalid list_key", () => {
    const item = seedResource({ list_key: "objects" });
    assert.throws(
      () => resourceModel.update(item.id, { list_key: "not-a-real-list" }),
      (err) => err.code === "E-INPUT-035",
    );
  });

  test("getAllPublishedByListKey excludes parked items from the count", () => {
    seedResource({ resource_title: "A", list_key: "objects", published_draft: 1 });
    seedResource({
      resource_title: "B",
      list_key: "objects",
      published_draft: 1,
      in_holding_pen: 1,
    });

    const grouped = resourceModel.getAllPublishedByListKey();
    const row = grouped.find((g) => g.list_key === "objects");
    assert.equal(row.count, 1);
  });

  test("the Sources list is the cited sources of published records, in MLA order", () => {
    const source = (column, value, author) =>
      db.prepare(`INSERT INTO mla_sources (${column}, mla_book_author) VALUES (?, ?)`).run(value, author).lastInsertRowid;
    const evidence = (slug, published) =>
      db.prepare("INSERT INTO evidence (title, slug, published_draft) VALUES (?, ?, ?)").run(slug, slug, published).lastInsertRowid;
    const cite = db.prepare("INSERT INTO evidence_mla_sources (evidence_id, mla_source_id) VALUES (?, ?)");
    const shown = evidence("shown", 1);
    const draft = evidence("draft", 0);
    const byAuthor = source("mla_book_title", "Zebra Book", "Young, Ann");
    const byTitle = source("mla_book_title", "The Atlas", null);
    cite.run(shown, byAuthor);
    cite.run(shown, byTitle);
    cite.run(evidence("also-shown", 1), byTitle);
    cite.run(draft, source("mla_book_title", "Draft Only", null));
    source("mla_book_title", "Never Cited", null);

    const rows = resourceModel.getByListKey("sources");
    assert.deepEqual(rows.map((row) => row.resource_title), ["The Atlas", "Zebra Book"]);
    assert.equal(rows[1].author, "Young, Ann");
    assert.throws(() => seedResource({ list_key: "sources" }), (err) => err.code === "E-INPUT-035");
  });

  test("create() rejects an invalid list_key", () => {
    assert.throws(
      () =>
        resourceModel.create({
          list_key: "not-a-real-list",
          resource_title: "Bad",
        }),
      (err) => err.code === "E-INPUT-035",
    );
  });
});

// ── Model: subheadings ─────────────────────────────────────────────────────────

describe("resource model: subheadings", () => {
  beforeEach(clearResources);

  test("update() rejects an invalid item_type", () => {
    const item = seedResource({ list_key: "objects" });
    assert.throws(
      () => resourceModel.update(item.id, { item_type: "not-a-real-type" }),
      (err) => err.code === "E-INPUT-036",
    );
  });

  test("create() rejects an invalid item_type", () => {
    assert.throws(
      () =>
        resourceModel.create({
          list_key: "objects",
          resource_title: "Bad",
          item_type: "not-a-real-type",
        }),
      (err) => err.code === "E-INPUT-036",
    );
  });

  test("a subheading appears in the admin list", () => {
    seedResource({ resource_title: "Section A", list_key: "objects", item_type: "subheading" });
    seedResource({ resource_title: "Item under it", list_key: "objects" });

    const items = resourceModel.getByListKeyAdmin("objects");
    const types = items.map((r) => r.item_type);
    assert.ok(types.includes("subheading"));
    assert.ok(types.includes("item"));
  });

  test("a subheading is excluded from the public list count", () => {
    seedResource({
      resource_title: "Section A",
      list_key: "objects",
      item_type: "subheading",
      published_draft: 1,
    });
    seedResource({ resource_title: "Item under it", list_key: "objects", published_draft: 1 });

    const grouped = resourceModel.getAllPublishedByListKey();
    const row = grouped.find((g) => g.list_key === "objects");
    assert.equal(row.count, 1);
  });
});

// ── Routes: admin read endpoints ────────────────────────────────────────────────

describe("resources routes: admin read endpoints", () => {
  let app;
  beforeEach(() => {
    clearResources();
    app = express();
    app.use(express.json());
    app.use("/resources", require("../routes/resources"));
  });

  test("GET /resources/admin?list_key=… returns 401 without a session", async () => {
    const res = await makeRequest(app, "GET", "/resources/admin?list_key=ot-verses");
    assert.equal(res.status, 401);
  });

  test("GET /resources/admin/holding-pen returns 401 without a session", async () => {
    const res = await makeRequest(app, "GET", "/resources/admin/holding-pen");
    assert.equal(res.status, 401);
  });

  test("GET /resources/admin?list_key=… excludes parked items when authed", async () => {
    seedResource({ resource_title: "Filed", list_key: "ot-verses" });
    seedResource({
      resource_title: "Parked",
      list_key: "ot-verses",
      in_holding_pen: 1,
    });

    const res = await makeRequest(app, "GET", "/resources/admin?list_key=ot-verses", {
      cookie: authCookie(),
    });
    assert.equal(res.status, 200);
    const titles = res.body.map((r) => r.resource_title);
    assert.ok(titles.includes("Filed"));
    assert.ok(!titles.includes("Parked"));
  });

  test("GET /resources/admin/holding-pen returns parked items when authed", async () => {
    seedResource({
      resource_title: "Parked Item",
      list_key: "miracles",
      in_holding_pen: 1,
    });

    const res = await makeRequest(app, "GET", "/resources/admin/holding-pen", {
      cookie: authCookie(),
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].resource_title, "Parked Item");
    assert.equal(res.body[0].list_key, "miracles");
  });

  test("GET /resources/admin without list_key returns 400", async () => {
    const res = await makeRequest(app, "GET", "/resources/admin", {
      cookie: authCookie(),
    });
    assert.equal(res.status, 400);
  });

  test("PUT /resources/:id rejects an invalid list_key with 400", async () => {
    const item = seedResource({ list_key: "objects" });
    const res = await makeRequest(app, "PUT", `/resources/${item.id}`, {
      cookie: authCookie(),
      body: { list_key: "not-a-real-list" },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  test("PUT /resources/:id rejects an invalid item_type with 400", async () => {
    const item = seedResource({ list_key: "objects" });
    const res = await makeRequest(app, "PUT", `/resources/${item.id}`, {
      cookie: authCookie(),
      body: { item_type: "not-a-real-type" },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });
});

// ── Model: reorderList() bulk transaction ──────────────────────────────────────

describe("resource model: reorderList() bulk transaction", () => {
  beforeEach(clearResources);

  test("reorderList updates sort_order for multiple rows in one transaction", () => {
    const a = seedResource({ resource_title: "A", list_key: "objects", sort_order: 0 });
    const b = seedResource({ resource_title: "B", list_key: "objects", sort_order: 1 });
    const c = seedResource({ resource_title: "C", list_key: "objects", sort_order: 2 });

    const count = resourceModel.reorderList([
      { id: a.id, sort_order: 2 },
      { id: b.id, sort_order: 0 },
      { id: c.id, sort_order: 1 },
    ]);

    assert.equal(count, 3);

    const rows = db
      .prepare("SELECT id, sort_order FROM resources WHERE list_key = ? ORDER BY sort_order")
      .all("objects");
    assert.equal(rows[0].id, b.id);
    assert.equal(rows[0].sort_order, 0);
    assert.equal(rows[1].id, c.id);
    assert.equal(rows[1].sort_order, 1);
    assert.equal(rows[2].id, a.id);
    assert.equal(rows[2].sort_order, 2);
  });

  test("reorderList with empty array returns 0", () => {
    const count = resourceModel.reorderList([]);
    assert.equal(count, 0);
  });
});

// ── Routes: POST /resources/reorder ────────────────────────────────────────────

describe("resources routes: POST /resources/reorder", () => {
  let app;
  beforeEach(() => {
    clearResources();
    app = express();
    app.use(express.json());
    app.use("/resources", require("../routes/resources"));
  });

  test("POST /resources/reorder returns 401 without a session", async () => {
    const res = await makeRequest(app, "POST", "/resources/reorder", {
      body: { items: [{ id: 1, sort_order: 0 }] },
    });
    assert.equal(res.status, 401);
  });

  test("POST /resources/reorder succeeds with valid payload when authed", async () => {
    const a = seedResource({ resource_title: "First", list_key: "objects", sort_order: 0 });
    const b = seedResource({ resource_title: "Second", list_key: "objects", sort_order: 1 });

    const res = await makeRequest(app, "POST", "/resources/reorder", {
      cookie: authCookie(),
      body: { items: [{ id: a.id, sort_order: 1 }, { id: b.id, sort_order: 0 }] },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.count, 2);

    const rows = db
      .prepare("SELECT id, sort_order FROM resources WHERE list_key = ? ORDER BY sort_order")
      .all("objects");
    assert.equal(rows[0].id, b.id);
    assert.equal(rows[0].sort_order, 0);
    assert.equal(rows[1].id, a.id);
    assert.equal(rows[1].sort_order, 1);
  });

  test("POST /resources/reorder returns 400 for missing items field", async () => {
    const res = await makeRequest(app, "POST", "/resources/reorder", {
      cookie: authCookie(),
      body: {},
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  test("POST /resources/reorder returns 400 for empty items array", async () => {
    const res = await makeRequest(app, "POST", "/resources/reorder", {
      cookie: authCookie(),
      body: { items: [] },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  test("POST /resources/reorder returns 400 for non-integer id", async () => {
    const res = await makeRequest(app, "POST", "/resources/reorder", {
      cookie: authCookie(),
      body: { items: [{ id: "abc", sort_order: 0 }] },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  test("POST /resources/reorder returns 400 for non-integer sort_order", async () => {
    const res = await makeRequest(app, "POST", "/resources/reorder", {
      cookie: authCookie(),
      body: { items: [{ id: 1, sort_order: "high" }] },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });
});

describe("resources routes: PUT clears a field sent as null", () => {
  let app;
  beforeEach(() => {
    clearResources();
    app = express();
    app.use(express.json());
    app.use("/resources", require("../routes/resources"));
  });

  test("PUT with resource_url null clears the stored resource_url", async () => {
    const item = seedResource({ resource_url: "https://example.com/a" });
    assert.equal(item.resource_url, "https://example.com/a");

    const res = await makeRequest(app, "PUT", `/resources/${item.id}`, {
      cookie: authCookie(),
      body: { resource_url: null, resource_description: null },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.resource_url, null);
    assert.equal(res.body.resource_description, null);
  });
});

// ── Routes: manual Places rows are refused ───────────────────────────────────

describe("resources routes: manual Places refusal", () => {
  let app;
  beforeEach(() => {
    clearResources();
    app = express();
    app.use(express.json());
    app.use("/resources", require("../routes/resources"));
  });

  test("POST /resources to the places list is refused", async () => {
    const res = await makeRequest(app, "POST", "/resources", {
      cookie: authCookie(),
      body: { list_key: "places", resource_title: "Invented place" },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.context.field, "list_key");
  });

  test("PUT /resources/:id cannot move a row into the places list", async () => {
    const item = seedResource();
    const res = await makeRequest(app, "PUT", `/resources/${item.id}`, {
      cookie: authCookie(),
      body: { list_key: "places" },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.context.field, "list_key");
  });
});

// ── Routes: manual manuscripts rows are refused ─────────────────────────────

describe("resources routes: manual manuscripts refusal", () => {
  let app;
  beforeEach(() => {
    clearResources();
    app = express();
    app.use(express.json());
    app.use("/resources", require("../routes/resources"));
  });

  test("POST /resources with list_key manuscripts returns 400 naming list_key", async () => {
    const res = await makeRequest(app, "POST", "/resources", {
      cookie: authCookie(),
      body: { list_key: "manuscripts", resource_title: "Manual" },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.context.field, "list_key");
  });

  test("PUT moving a row into manuscripts returns 400 naming list_key", async () => {
    const item = seedResource({ list_key: "people" });
    const res = await makeRequest(app, "PUT", `/resources/${item.id}`, {
      cookie: authCookie(),
      body: { list_key: "manuscripts" },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.context.field, "list_key");
  });

  test("public GET /resources?list_key=manuscripts is refused; admin read stays", async () => {
    db.prepare(
      "INSERT INTO resources (list_key, resource_title, published_draft) VALUES ('manuscripts', 'Legacy', 1)",
    ).run();

    const publicRes = await makeRequest(app, "GET", "/resources?list_key=manuscripts");
    assert.equal(publicRes.status, 400);
    assert.equal(publicRes.body.error.context.field, "list_key");

    const adminRes = await makeRequest(app, "GET", "/resources/admin?list_key=manuscripts", {
      cookie: authCookie(),
    });
    assert.equal(adminRes.status, 200);
    assert.deepStrictEqual(adminRes.body.map((row) => row.resource_title), ["Legacy"]);
  });

  test("other list writes and reads are unchanged", async () => {
    const created = await makeRequest(app, "POST", "/resources", {
      cookie: authCookie(),
      body: { list_key: "people", resource_title: "Person", published_draft: 1 },
    });
    assert.equal(created.status, 201);

    const list = await makeRequest(app, "GET", "/resources?list_key=people");
    assert.equal(list.status, 200);
    assert.deepStrictEqual(list.body.map((row) => row.resource_title), ["Person"]);
  });
});

// ── Routes: resource link URL check ───────────────────────────────────────────

describe("resources routes: resource link URL check", () => {
  let app;
  beforeEach(() => {
    clearResources();
    app = express();
    app.use(express.json());
    app.use("/resources", require("../routes/resources"));
  });

  test("POST /resources refuses a javascript: resource_url", async () => {
    const res = await makeRequest(app, "POST", "/resources", {
      cookie: authCookie(),
      body: {
        list_key: "people",
        resource_title: "Unsafe",
        resource_url: "javascript:alert(1)",
      },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-061");
    assert.equal(res.body.error.context.field, "resource_url");
  });

  test("POST /resources accepts an https resource_url", async () => {
    const res = await makeRequest(app, "POST", "/resources", {
      cookie: authCookie(),
      body: {
        list_key: "people",
        resource_title: "Safe",
        resource_url: "https://example.org/person",
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.resource_url, "https://example.org/person");
  });

  test("PUT /resources/:id refuses a javascript: resource_url", async () => {
    const item = seedResource({ list_key: "people" });
    const res = await makeRequest(app, "PUT", `/resources/${item.id}`, {
      cookie: authCookie(),
      body: { resource_url: "javascript:alert(1)" },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-061");
    assert.equal(res.body.error.context.field, "resource_url");
  });

  test("PUT /resources/:id accepts an https resource_url", async () => {
    const item = seedResource({ list_key: "people" });
    const res = await makeRequest(app, "PUT", `/resources/${item.id}`, {
      cookie: authCookie(),
      body: { resource_url: "https://example.org/person" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.resource_url, "https://example.org/person");
  });
});

describe("resources: the Sites list", () => {
  test("is the published site records, and takes no manual row", () => {
    const db = require("../config");
    db.exec("INSERT INTO archaeological_sites (slug, title, modern_name, published_draft) VALUES ('invented', 'Invented', 'Tel Invented', 1), ('draft', 'Draft', NULL, 0)");
    assert.deepEqual(
      resourceModel.getByListKey("sites").map((r) => [r.resource_title, r.resource_url]),
      [["Invented", "/evidence/sites/invented"]],
    );
    assert.throws(() => resourceModel.create({ list_key: "sites", resource_title: "Manual" }));
  });
});

describe("resources: the witness lists", () => {
  test("are the published witnesses of one type, oldest first, and take no manual row", () => {
    const db = require("../config");
    db.exec(`INSERT INTO witnesses (witness_type, witness_code, slug, title, author, date_from, date_label, published_draft) VALUES
      ('internal', 'IW-001', 'undated', 'Undated', NULL, NULL, NULL, 1),
      ('internal', 'IW-002', 'later', 'Later', 'Nobody', 120, 'c. AD 120', 1),
      ('internal', 'IW-003', 'early', 'Early', NULL, -5, NULL, 1),
      ('internal', 'IW-004', 'draft', 'Draft', NULL, 1, NULL, 0),
      ('external', 'EW-001', 'outside', 'Outside', NULL, 90, NULL, 1)`);
    const rows = resourceModel.getByListKey("internal-witnesses");
    assert.deepEqual(rows.map((r) => r.resource_title), ["Early", "Later", "Undated"]);
    assert.equal(rows[1].resource_url, "/resources/witnesses/later");
    assert.equal(rows[1].resource_description, "Nobody · c. AD 120");
    assert.equal(rows[0].resource_description, null);
    assert.deepEqual(resourceModel.getByListKey("external-witnesses").map((r) => r.resource_title), ["Outside"]);
    assert.equal("witness_code" in rows[0], false, "the code is hidden");
    assert.throws(() => resourceModel.create({ list_key: "external-witnesses", resource_title: "Manual" }));
  });
});

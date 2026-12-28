// Smoke tests for api/models/map-label.model.js and api/routes/map-labels.js,
// on the seeded labels of database/schema.sql, and for the names that schema.sql
// and database/migrations/083_add_map_label_modern_names.sql give them.

const { test, describe, after, before } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Module = require("module");
const express = require("express");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const testDb = createTestDb();
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };

const mapLabelModel = require("../models/map-label.model");
const requireAuth = require("../middleware/auth");

async function request({ port }, method, url, { cookie, body } = {}) {
  const res = await fetch(`http://127.0.0.1:${port}${url}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const labelNamed = (name) => mapLabelModel.list().find((label) => label.popular_name === name);

// Places that no Bible, Greek or Latin text is known to name.
const NO_ANCIENT_NAME = {
  "Bay of Acre": "no attested name for the bay itself",
  "Garden Tomb": "a site first proposed in the 19th century",
  "Horns of Hattin": "no ancient name is attested for the hill",
  "Kidron tombs (Absalom, Zechariah)": "the names are later traditions",
  "Mt. Meron": "ancient texts name a village, not the mountain",
};

test("every seeded label has a modern name and an ancient name", () => {
  const labels = mapLabelModel.list();
  assert.deepEqual(labels.filter((label) => !label.modern_name).map((label) => label.popular_name), []);
  const unnamed = labels.filter((label) => !label.bible_name && !label.first_century_name);
  assert.deepEqual(unnamed.map((label) => label.popular_name).sort(), Object.keys(NO_ANCIENT_NAME).sort());
});

test("migration 083 gives an old database the seeded names and keeps a typed one", () => {
  const db = createTestDb();
  // Migrations 138, 141, 146 and 147 add these with their names, so an older database lacks them.
  const later = [
    "Bethany beyond the Jordan", "Bethphage", "Sychar", "En-rogel", "Huldah Gates",
    "Bastarnae", "Chatti", "Lugii", "Marcomanni", "Osrhoene", "Quadi",
    "Dibon", "Gadora", "Heshbon", "Medeba",
  ];
  db.prepare(`DELETE FROM map_labels WHERE popular_name IN (${later.map(() => "?").join(", ")})`).run(...later);
  // As before the migration: no column, and only one name, typed on the site.
  db.exec("ALTER TABLE map_labels DROP COLUMN modern_name;");
  db.exec("UPDATE map_labels SET bible_name = '', first_century_name = NULL;");
  db.exec("UPDATE map_labels SET bible_name = 'Typed name' WHERE popular_name = 'Azotus';");
  const sql = fs.readFileSync(
    path.resolve(__dirname, "../../database/migrations/083_add_map_label_modern_names.sql"),
    "utf8",
  );
  db.exec(sql.replace(/^\.bail on$/m, "")); // a command of the sqlite3 shell, not SQL

  const names = (source) =>
    source
      .prepare(
        `SELECT popular_name, NULLIF(bible_name, '') AS bible_name, first_century_name, modern_name
         FROM map_labels ORDER BY popular_name`,
      )
      .all();
  const expected = names(testDb).filter((row) => !later.includes(row.popular_name)).map((row) =>
    row.popular_name === "Azotus" ? { ...row, bible_name: "Typed name" } : row,
  );
  assert.deepEqual(names(db), expected);
});

describe("map labels", () => {
  let server;
  let cookie;

  before(async () => {
    const app = express();
    app.use(express.json());
    app.use("/map-labels", require("../routes/map-labels"));
    server = await createTestServer(app);
    cookie = `${requireAuth.SESSION_COOKIE}=${requireAuth.createSession("Tester")}`;
  });

  after(async () => {
    requireAuth.clearSessions();
    await closeTestServer(server.server);
  });

  test("GET /map-labels lists every seeded label with its point", async () => {
    const res = await request(server, "GET", "/map-labels");
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 299);
    assert.ok(res.body.every((label) => Number.isFinite(label.lat) && Number.isFinite(label.lng)));
  });

  test("the admin list and the write refuse a request with no session", async () => {
    assert.equal((await request(server, "GET", "/map-labels/admin")).status, 401);
    const { id } = labelNamed("Azotus");
    assert.equal((await request(server, "PUT", `/map-labels/${id}`, { body: { bible_name: "x" } })).status, 401);
    assert.equal(labelNamed("Azotus").bible_name, "Ashdod");
  });

  test("a signed-in editor reads the list and changes names and the number", async () => {
    assert.equal((await request(server, "GET", "/map-labels/admin", { cookie })).status, 200);
    const { id } = labelNamed("Azotus");
    const res = await request(server, "PUT", `/map-labels/${id}`, {
      cookie,
      body: { bible_name: " Ashdod ", first_century_name: "", pleiades_number: "687838" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.bible_name, "Ashdod");
    assert.equal(res.body.first_century_name, null);
  });

  test("latitude, longitude, maps, a blank or taken name and a bad number are refused", async () => {
    const before_ = labelNamed("Azotus");
    const refused = [
      [{ lat: 1 }, "lat"],
      [{ lng: 1 }, "lng"],
      [{ map_keys: "judea" }, "map_keys"],
      [{ popular_name: " " }, "popular_name"],
      [{ popular_name: "bethlehem" }, "popular_name"],
      [{ pleiades_number: "abc" }, "pleiades_number"],
    ];
    for (const [body, field] of refused) {
      const res = await request(server, "PUT", `/map-labels/${before_.id}`, { cookie, body });
      assert.equal(res.status, 400, field);
      assert.equal(res.body.error.context.field, field);
    }
    assert.deepEqual(labelNamed("Azotus"), before_);
  });
});

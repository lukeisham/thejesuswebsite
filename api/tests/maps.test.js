// Maps API tests — model + route layer, using node:test + node:assert.
// Covers the map rows, and the one pin of a record: PUT and DELETE
// /maps/places/:evidenceId, the holding-pen list, and which pins a map shows.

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

const mapModel = require("../models/map.model");
const evidenceModel = require("../models/evidence.model");
const requireAuth = require("../middleware/auth");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
const { createSession } = requireAuth;

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Seed a single map row and return it. */
function seedMap(overrides = {}) {
  return mapModel.createMap({
    map_key: overrides.map_key || "test-map",
    map_name: overrides.map_name || "Test Map",
    description: overrides.description || "A test map.",
    image_path: overrides.image_path || "/assets/images/maps/test.webp",
  });
}

/** Seed a map that has all the fields so getMapByKey can find it. */
let seededMapId;
function ensureSeededMap() {
  if (!seededMapId) {
    const map = seedMap({
      map_key: "galilee",
      map_name: "Galilee",
      description: "Region of Galilee.",
    });
    seededMapId = map.id;
  }
  return seededMapId;
}

/** Make an HTTP request against a mounted Express app, resolve { status, body }. */
function makeRequest(app, method, path, { cookie, body } = {}) {
  return new Promise((resolve, reject) => {
    createTestServer(app).then(({ server, port }) => {
      const options = {
        hostname: "127.0.0.1",
        port,
        path,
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

/** A record pinned at Capernaum unless `record` says otherwise. */
let records = 0;
function seedRecord(record = {}) {
  records += 1;
  return evidenceModel.create({
    title: `Record ${records}`,
    slug: `record-${records}`,
    gospel_category: "places",
    published_draft: 1,
    ...record,
  });
}

const CAPERNAUM = { lat: 32.8811, lng: 35.5751 };

function seedPin(record = {}, keys = "galilee") {
  const { id } = seedRecord(record);
  mapModel.savePin(id, { ...CAPERNAUM, map_keys: keys });
  return id;
}

function clearAll() {
  db.exec("DELETE FROM place_pins");
  db.exec("DELETE FROM evidence");
  db.exec("DELETE FROM maps");
  seededMapId = undefined;
}

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/maps", require("../routes/maps"));
  return app;
}

// ── Model: Maps ───────────────────────────────────────────────────────────────

describe("map model: getAllMaps", () => {
  beforeEach(() => {
    clearAll();
  });

  test("returns maps with pin_count of the pinnable records shown on each", () => {
    seedMap({ map_key: "galilee", map_name: "Galilee" });
    seedPin();
    seedPin({ published_draft: 0 });
    seedPin({ gospel_category: "parables" });

    const maps = mapModel.getAllMaps();
    assert.equal(maps.length, 1);
    assert.equal(maps[0].pin_count, 2);
  });

  test("pin_count is 0 when map has no pins", () => {
    seedMap({ map_key: "no-pins", map_name: "No Pins" });

    const maps = mapModel.getAllMaps();
    assert.equal(maps.length, 1);
    assert.equal(maps[0].pin_count, 0);
  });

  test("multiple maps ordered by map_key", () => {
    seedMap({ map_key: "z-map", map_name: "Z Map" });
    seedMap({ map_key: "a-map", map_name: "A Map" });

    const maps = mapModel.getAllMaps();
    assert.equal(maps.length, 2);
    assert.equal(maps[0].map_key, "a-map");
    assert.equal(maps[1].map_key, "z-map");
  });
});

describe("map model: getMapByKey / getMapById", () => {
  beforeEach(clearAll);

  test("a pin shows on each chosen map, at that map's own x and y", () => {
    seedMap({ map_key: "galilee", map_name: "Galilee" });
    seedMap({ map_key: "levant", map_name: "Levant" });
    seedMap({ map_key: "judea", map_name: "Judea" });
    const id = seedPin({ title: "Capernaum", timeline_era: "Life" }, "levant,galilee");

    const [galilee] = mapModel.getMapByKey("galilee").pins;
    const [levant] = mapModel.getMapByKey("levant").pins;
    assert.equal(mapModel.getMapByKey("judea").pins.length, 0);
    assert.notEqual(galilee.x, levant.x);
    assert.deepEqual(
      [galilee.id, galilee.evidence_id, galilee.label, galilee.lat, galilee.timeline_era, galilee.gospel_category],
      [id, id, "Capernaum", CAPERNAUM.lat, "Life", "places"],
    );
  });

  test("a draft record shows only when drafts are asked for, and a category without pins never", () => {
    const map = seedMap({ map_key: "galilee", map_name: "Galilee" });
    seedPin();
    seedPin({ published_draft: 0 });
    seedPin({ gospel_category: "parables" });

    assert.equal(mapModel.getMapByKey("galilee").pins.length, 1);
    assert.equal(mapModel.getMapByKey("galilee", { includeDrafts: true }).pins.length, 2);
    assert.equal(mapModel.getMapById(map.id).pins.length, 1);
  });

  test("unknown keys and ids give undefined", () => {
    assert.equal(mapModel.getMapByKey("nowhere"), undefined);
    assert.equal(mapModel.getMapById(99999), undefined);
  });
});

describe("map model: createMap / updateMap / removeMap", () => {
  beforeEach(() => {
    clearAll();
  });

  test("createMap returns the created map", () => {
    const map = mapModel.createMap({
      map_key: "new-map",
      map_name: "New Map",
      description: "Fresh map.",
    });
    assert.ok(map.id > 0);
    assert.equal(map.map_key, "new-map");
    assert.equal(map.map_name, "New Map");
  });

  test("updateMap changes writable fields", () => {
    const map = seedMap({ map_key: "original", map_name: "Original" });
    const updated = mapModel.updateMap(map.id, { map_name: "Updated" });
    assert.equal(updated.map_name, "Updated");
    assert.equal(updated.map_key, "original"); // unchanged
  });

  test("updateMap returns undefined for unknown id", () => {
    assert.equal(mapModel.updateMap(99999, { map_name: "Ghost" }), undefined);
  });

  test("removeMap deletes the map and keeps the place pin", () => {
    const map = seedMap({ map_key: "galilee", map_name: "Galilee" });
    const id = seedPin();
    assert.equal(mapModel.removeMap(map.id), true);
    assert.ok(mapModel.getPin(id));
  });

  test("removeMap returns false for unknown id", () => {
    assert.equal(mapModel.removeMap(99999), false);
  });
});

// ── Routes: place pins ────────────────────────────────────────────────────────

describe("maps routes: place pins", () => {
  const app = buildApp();
  const put = (id, body, cookie = authCookie()) => makeRequest(app, "PUT", `/maps/places/${id}`, { cookie, body });

  beforeEach(() => {
    clearAll();
    seedMap({ map_key: "galilee", map_name: "Galilee" });
  });

  test("a drop on a map pins the record there, on that map", async () => {
    const { id } = seedRecord();
    const res = await put(id, { map_key: "galilee", x: 50, y: 50 });
    assert.equal(res.status, 200);
    assert.equal(res.body.map_keys, "galilee");
    assert.ok(Number.isFinite(res.body.lat) && Number.isFinite(res.body.lng));
    const [pin] = mapModel.getMapByKey("galilee").pins;
    assert.ok(Math.abs(pin.x - 50) < 0.1 && Math.abs(pin.y - 50) < 0.1);
  });

  test("a typed position sets the maps, and a later drag keeps them", async () => {
    const { id } = seedRecord();
    const typed = await put(id, { ...CAPERNAUM, map_keys: ["galilee", "levant"] });
    assert.equal(typed.body.map_keys, "levant,galilee");
    const dragged = await put(id, { map_key: "galilee", x: 60, y: 40 });
    assert.equal(dragged.body.map_keys, "levant,galilee");
  });

  test("a record of each pinnable category is pinned and shown", async () => {
    for (const gospel_category of ["events", "miracles", "objects", "people", "places", "sermons", "aphorisms", "discourses"]) {
      const { id } = seedRecord({ gospel_category });
      assert.equal((await put(id, { map_key: "galilee", x: 50, y: 50 })).status, 200, gospel_category);
      assert.ok(mapModel.getMapByKey("galilee").pins.some((pin) => pin.id === id), gospel_category);
    }
  });

  test("a prediction, a parable, a theme, no category or no record is refused", async () => {
    for (const gospel_category of ["ot-predictions", "parables", "theme", null]) {
      const { id } = seedRecord({ gospel_category });
      const res = await put(id, { map_key: "galilee", x: 50, y: 50 });
      assert.equal(res.status, 400, String(gospel_category));
      assert.equal(res.body.error.code, "E-INPUT-063");
      assert.equal(mapModel.getPin(id), undefined);
    }
    assert.equal((await put(99999, { map_key: "galilee", x: 50, y: 50 })).status, 404);
  });

  test("a bad point, a map that does not hold it, or no map is refused", async () => {
    const { id } = seedRecord();
    for (const body of [{}, { lat: 32.8 }, { map_key: "galilee", x: 101, y: 1 }, { lat: 0, lng: 0, map_keys: ["galilee"] }]) {
      assert.equal((await put(id, body)).status, 400, JSON.stringify(body));
    }
    for (const map_keys of [[], ["mars"], "galilee"]) {
      assert.equal((await put(id, { ...CAPERNAUM, map_keys })).body.error.code, "E-INPUT-060");
    }
    assert.equal(mapModel.getPin(id), undefined);
  });

  test("GET gives one record's pin, or null, and needs a session", async () => {
    const id = seedPin();
    const unpinned = seedRecord().id;
    const get = (evidenceId) => makeRequest(app, "GET", `/maps/places/${evidenceId}`, { cookie: authCookie() });
    assert.equal((await makeRequest(app, "GET", `/maps/places/${id}`)).status, 401);
    const res = await get(id);
    assert.equal(res.status, 200);
    assert.deepEqual([res.body.pin.lat, res.body.pin.lng, res.body.pin.map_keys], [CAPERNAUM.lat, CAPERNAUM.lng, "galilee"]);
    assert.deepEqual(res.body.maps, [{ map_key: "galilee", map_name: "Galilee" }]);
    assert.ok(res.body.pinnable_categories.includes("places"));
    assert.equal((await get(unpinned)).body.pin, null);
  });

  test("DELETE removes the pin, then answers 404", async () => {
    const id = seedPin();
    const gone = () => makeRequest(app, "DELETE", `/maps/places/${id}`, { cookie: authCookie() });
    assert.equal((await gone()).status, 204);
    assert.equal((await gone()).status, 404);
  });

  test("PUT and DELETE answer 401 without a session", async () => {
    const id = seedPin();
    assert.equal((await put(id, { map_key: "galilee", x: 1, y: 1 }, null)).status, 401);
    assert.equal((await makeRequest(app, "DELETE", `/maps/places/${id}`)).status, 401);
    assert.ok(mapModel.getPin(id));
  });

  test("the holding pen lists pinnable records with no pin, drafts included", async () => {
    seedPin();
    seedRecord({ title: "Unpinned draft", published_draft: 0 });
    seedRecord({ title: "Unpinned person", gospel_category: "people" });
    seedRecord({ gospel_category: "parables" });
    assert.equal((await makeRequest(app, "GET", "/maps/admin/unplaced")).status, 401);
    const res = await makeRequest(app, "GET", "/maps/admin/unplaced", { cookie: authCookie() });
    assert.deepEqual(res.body.map((row) => [row.title, row.gospel_category]), [["Unpinned draft", "places"], ["Unpinned person", "people"]]);
  });

  test("the public map hides a draft's pin and the admin map shows it", async () => {
    seedPin({ published_draft: 0 });
    assert.equal((await makeRequest(app, "GET", "/maps/galilee")).body.pins.length, 0);
    assert.equal((await makeRequest(app, "GET", "/maps/admin/galilee")).status, 401);
    const admin = await makeRequest(app, "GET", "/maps/admin/galilee", { cookie: authCookie() });
    assert.equal(admin.body.pins.length, 1);
    assert.equal(admin.body.pins[0].evidence_published, 0);
  });
});

// ── Routes: Map metadata updates ────────────────────────────────────────────

describe("maps routes: map metadata", () => {
  let app;
  beforeEach(() => {
    clearAll();

    app = express();
    app.use(express.json());
    app.use("/maps", require("../routes/maps"));
  });

  test("PUT /maps/:id updates map_name", async () => {
    const map = seedMap({ map_key: "test-edit", map_name: "Original" });
    const res = await makeRequest(app, "PUT", `/maps/${map.id}`, {
      cookie: authCookie(),
      body: { map_name: "Renamed" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.map_name, "Renamed");
    assert.equal(res.body.map_key, "test-edit"); // unchanged
  });

  test("PUT /maps/:id updates description", async () => {
    const map = seedMap({
      map_key: "test-desc",
      map_name: "Map",
      description: "Old description.",
    });
    const res = await makeRequest(app, "PUT", `/maps/${map.id}`, {
      cookie: authCookie(),
      body: { description: "New description." },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.description, "New description.");
  });

  test("PUT /maps/:id updates image_path", async () => {
    const map = seedMap({
      map_key: "test-img",
      map_name: "Map",
      image_path: "/old/path.webp",
    });
    const res = await makeRequest(app, "PUT", `/maps/${map.id}`, {
      cookie: authCookie(),
      body: { image_path: "/new/path.svg" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.image_path, "/new/path.svg");
  });

  test("PUT /maps/:id rejects empty map_name", async () => {
    const map = seedMap({ map_key: "test-reject", map_name: "Original" });
    const res = await makeRequest(app, "PUT", `/maps/${map.id}`, {
      cookie: authCookie(),
      body: { map_name: "" },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  test("PUT /maps/:id returns 404 for unknown id", async () => {
    const res = await makeRequest(app, "PUT", "/maps/99999", {
      cookie: authCookie(),
      body: { map_name: "Ghost" },
    });
    assert.equal(res.status, 404);
  });

  test("PUT /maps/:id returns 401 without auth", async () => {
    const map = seedMap({ map_key: "test-auth", map_name: "Map" });
    const res = await makeRequest(app, "PUT", `/maps/${map.id}`, {
      body: { map_name: "Hacked" },
    });
    assert.equal(res.status, 401);
  });
});

describe("map model: archaeological sites", () => {
  test("a map carries the published sites inside its bounds, and no others", () => {
    seedMap({ map_key: "galilee", map_name: "Galilee" });
    const insert = db.prepare(
      "INSERT INTO archaeological_sites (slug, title, modern_name, latitude, longitude, published_draft) VALUES (?, ?, ?, ?, ?, ?)",
    );
    insert.run("inside", "Inside", "Tel Inside", 32.8, 35.5, 1);
    insert.run("draft", "Draft", null, 32.8, 35.5, 0);
    insert.run("outside", "Outside", null, 31.0, 34.5, 1);
    insert.run("unplaced", "Unplaced", null, null, null, 1);

    const sites = mapModel.getMapByKey("galilee", { includeDrafts: true }).sites;
    assert.deepEqual(sites.map((site) => site.slug), ["inside"]);
    assert.equal(sites[0].location, "Tel Inside");
    assert.ok(sites[0].x > 0 && sites[0].x < 100 && sites[0].y > 0 && sites[0].y < 100);
    db.exec("DELETE FROM archaeological_sites; DELETE FROM maps");
  });
});

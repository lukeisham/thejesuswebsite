// Evidence route tests (node:test + node:assert). The evidence editor relies on
// a PUT that clears a field sent as null and refuses a save from an old version.

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const http = require("http");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
const { clearAuthSessions } = require("./helpers/test-setup");

const testDb = createTestDb();

const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

const requireAuth = require("../middleware/auth");

function createApp() {
  const app = express();
  app.use(express.json());

  const routePath = require.resolve("../routes/evidence");
  delete require.cache[routePath];

  app.use("/evidence", require("../routes/evidence"));
  return app;
}

function request(app, { method, path: reqPath, body, headers }) {
  return createTestServer(app).then(
    ({ server, port }) =>
      new Promise((resolve, reject) => {
        const bodyStr = body !== undefined ? JSON.stringify(body) : "";
        const reqHeaders = {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(bodyStr),
          ...headers,
        };

        const req = http.request(
          { hostname: "127.0.0.1", port, path: reqPath, method, headers: reqHeaders },
          (res) => {
            let data = "";
            res.on("data", (chunk) => (data += chunk));
            res.on("end", () => {
              closeTestServer(server).then(() => {
                try {
                  resolve({ status: res.statusCode, body: JSON.parse(data) });
                } catch {
                  resolve({ status: res.statusCode, body: data });
                }
              });
            });
          },
        );

        req.on("error", (err) => {
          closeTestServer(server).then(() => reject(err));
        });

        if (bodyStr) req.write(bodyStr);
        req.end();
      }),
  );
}

function authCookie() {
  return `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;
}


beforeEach(() => {
  clearAuthSessions();
});

describe("PUT /evidence/:id clears a field sent as null", () => {
  test("PUT with primary_verse null clears the stored primary_verse", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/evidence",
      body: { title: "Null clear", slug: "null-clear", primary_verse: "John 3:16", timeline_offset_x: 2.5 },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.primary_verse, "John 3:16");

    const cleared = await request(createApp(), {
      method: "PUT",
      path: `/evidence/${created.body.id}`,
      body: { primary_verse: null, timeline_offset_x: null },
      headers: { cookie: authCookie() },
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.primary_verse, null);
    assert.equal(cleared.body.timeline_offset_x, null);
  });
});

describe("PUT /evidence/:id refuses a save from an old version", () => {
  const send = (method, reqPath, body) =>
    request(createApp(), { method, path: reqPath, body, headers: { cookie: authCookie() } });

  test("the second save from one version gets 409 and changes nothing", async () => {
    const created = await send("POST", "/evidence", { title: "Version", slug: "version" });
    const url = `/evidence/${created.body.id}`;
    const version = created.body.version_update;

    const first = await send("PUT", url, { title: "First", version_update: version });
    assert.equal(first.status, 200);
    assert.equal(first.body.version_update, version + 1);

    const second = await send("PUT", url, { title: "Second", version_update: version });
    assert.equal(second.status, 409);
    assert.equal(testDb.prepare("SELECT title FROM evidence WHERE id = ?").get(created.body.id).title, "First");
  });

  test("a save without a version passes and still counts", async () => {
    const created = await send("POST", "/evidence", { title: "Partial", slug: "partial" });
    const saved = await send("PUT", `/evidence/${created.body.id}`, { title: "Moved" });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.version_update, created.body.version_update + 1);
  });

  test("a version that is not a whole number gets 400", async () => {
    const created = await send("POST", "/evidence", { title: "Bad version", slug: "bad-version" });
    const res = await send("PUT", `/evidence/${created.body.id}`, { version_update: "1" });
    assert.equal(res.status, 400);
  });
});

describe("evidence verse fields are checked on save", () => {
  const storedRow = (slug) =>
    testDb.prepare("SELECT primary_verse FROM evidence WHERE slug = ?").get(slug);

  test("POST with a bad primary_verse returns 400 naming the field and writes no row", async () => {
    const res = await request(createApp(), {
      method: "POST",
      path: "/evidence",
      body: { title: "Bad primary", slug: "bad-primary", primary_verse: "Luke!1@1" },
      headers: { cookie: authCookie() },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-040");
    assert.equal(res.body.error.context.field, "primary_verse");
    assert.equal(storedRow("bad-primary"), undefined);
  });

  test("POST with a bad secondary_verse returns 400 naming the field and writes no row", async () => {
    const res = await request(createApp(), {
      method: "POST",
      path: "/evidence",
      body: { title: "Bad secondary", slug: "bad-secondary", secondary_verse: "x".repeat(61) },
      headers: { cookie: authCookie() },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-040");
    assert.equal(res.body.error.context.field, "secondary_verse");
    assert.equal(storedRow("bad-secondary"), undefined);
  });

  test("PUT with a bad primary_verse returns 400 and keeps the stored value", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/evidence",
      body: { title: "Keep verse", slug: "keep-verse", primary_verse: "John 3:16" },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);

    const res = await request(createApp(), {
      method: "PUT",
      path: `/evidence/${created.body.id}`,
      body: { primary_verse: "Luke!1@1" },
      headers: { cookie: authCookie() },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-040");
    assert.equal(res.body.error.context.field, "primary_verse");
    assert.equal(storedRow("keep-verse").primary_verse, "John 3:16");
  });

  test("PUT with only timeline keys still returns 200", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/evidence",
      body: { title: "Timeline only", slug: "timeline-only", primary_verse: "John 3:16" },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);

    const res = await request(createApp(), {
      method: "PUT",
      path: `/evidence/${created.body.id}`,
      body: { timeline_era: "GalileeMinistry", timeline_period: "GalileeCallingTwelve" },
      headers: { cookie: authCookie() },
    });
    assert.equal(res.status, 200);
  });
});

describe("evidence: a period belongs to its era", () => {
  const storedRow = (slug) => testDb.prepare("SELECT timeline_era FROM evidence WHERE slug = ?").get(slug);
  const send = (method, reqPath, body) =>
    request(createApp(), { method, path: reqPath, body, headers: { cookie: authCookie() } });

  test("a period of another era gets a 400 that names the field, and nothing is saved", async () => {
    const refused = await send("POST", "/evidence", {
      title: "Wrong era", slug: "wrong-era", timeline_era: "Life", timeline_period: "PassionFridayDeath",
    });
    assert.equal(refused.status, 400);
    assert.match(JSON.stringify(refused.body), /timeline_period/);
    assert.equal(storedRow("wrong-era"), undefined);
  });

  test("a body with the era alone is checked against the stored period", async () => {
    const created = await send("POST", "/evidence", {
      title: "Era alone", slug: "era-alone", timeline_era: "Life", timeline_period: "LifeBaptism",
    });
    const url = `/evidence/${created.body.id}`;
    assert.equal((await send("PUT", url, { timeline_era: "PassionWeek" })).status, 400);
    assert.equal(storedRow("era-alone").timeline_era, "Life");
    assert.equal((await send("PUT", url, { title: "Renamed", timeline_era: "Life" })).status, 200);
    assert.equal((await send("PUT", url, { timeline_era: "PassionWeek", timeline_period: null })).status, 200);
  });
});

describe("evidence: resource lists", () => {
  const send = (method, reqPath, body) =>
    request(createApp(), { method, path: reqPath, body, headers: { Cookie: authCookie() } });

  test("lists are saved, kept by a body without them, and cleared by an empty array", async () => {
    const created = await send("POST", "/evidence", {
      title: "Listed",
      slug: "listed",
      resource_list_keys: ["ot-verses"],
    });
    assert.deepStrictEqual(created.body.resource_list_keys, ["ot-verses"]);

    const url = `/evidence/${created.body.id}`;
    const kept = await send("PUT", url, { title: "Renamed" });
    assert.deepStrictEqual(kept.body.resource_list_keys, ["ot-verses"]);

    const cleared = await send("PUT", url, { resource_list_keys: [] });
    assert.deepStrictEqual(cleared.body.resource_list_keys, []);
  });

  test("the predictions category sets the lists, and leaving it drops its own", async () => {
    const created = await send("POST", "/evidence", {
      title: "Foretold",
      slug: "foretold",
      gospel_category: "ot-predictions",
      resource_list_keys: ["ot-verses"],
    });
    assert.deepStrictEqual(created.body.resource_list_keys, ["ot-predictions"]);

    const url = `/evidence/${created.body.id}`;
    const left = await send("PUT", url, {
      gospel_category: "events",
      resource_list_keys: ["ot-predictions"],
    });
    assert.deepStrictEqual(left.body.resource_list_keys, ["events"]);
  });

  test("an events record is listed with its subcategory, and leaving clears both", async () => {
    const created = await send("POST", "/evidence", {
      title: "Happening",
      slug: "happening",
      gospel_category: "events",
      event_group: "in-the-shadow",
    });
    assert.deepStrictEqual(created.body.resource_list_keys, ["events"]);
    assert.strictEqual(created.body.event_group, "in-the-shadow");

    const left = await send("PUT", `/evidence/${created.body.id}`, {
      gospel_category: "miracles",
      resource_list_keys: ["events"],
    });
    assert.deepStrictEqual(left.body.resource_list_keys, []);
    assert.strictEqual(left.body.event_group, null);
  });

  test("an unknown event subcategory gets 400", async () => {
    const res = await send("POST", "/evidence", { title: "Odd", slug: "odd", event_group: "other" });
    assert.strictEqual(res.status, 400);
  });

  test("an unknown list key gets 400 and writes nothing", async () => {
    const res = await send("POST", "/evidence", {
      title: "Refused",
      slug: "refused",
      resource_list_keys: ["nowhere"],
    });
    assert.equal(res.status, 400);
    assert.equal(testDb.prepare("SELECT COUNT(*) AS n FROM evidence WHERE slug = 'refused'").get().n, 0);
  });
});

describe("coded rich-text errors surface as 400s naming the field", () => {
  test("POST with an unsupported document version returns 400 E-INPUT-052", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/evidence",
      body: {
        title: "Rich version",
        slug: "rich-version",
        description: { version: 2, blocks: [] },
      },
      headers: { cookie: authCookie() },
    });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-052");
    assert.equal(result.body.error.context.field, "description.version");
    assert.equal(result.body.error.context.path, "version");
  });

  test("PUT sending only a format key returns 400 E-INPUT-051", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/evidence",
      body: { title: "Rich format", slug: "rich-format", description: { version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "Words." }] }] } },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);

    const result = await request(createApp(), {
      method: "PUT",
      path: `/evidence/${created.body.id}`,
      body: { description_format: "document" },
      headers: { cookie: authCookie() },
    });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-051");
    assert.equal(result.body.error.context.field, "description_format");
    assert.match(result.body.error.context.reason, /is not accepted/);
  });

  test("POST with a bad document and no session cookie returns 401", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/evidence",
      body: {
        title: "Rich anon",
        slug: "rich-anon",
        description: { version: 2, blocks: [] },
      },
    });
    assert.equal(result.status, 401);
  });
});

describe("evidence Trinity and God fields", () => {
  const save = (method, reqPath, body) =>
    request(createApp(), { method, path: reqPath, body, headers: { cookie: authCookie() } });

  test("a person of the Trinity turns God on, and God cannot be turned off under it", async () => {
    const created = await save("POST", "/evidence", { title: "Deity", slug: "deity", trinity_person: "son" });
    assert.equal(created.status, 201);
    assert.equal(created.body.is_god, 1);

    const kept = await save("PUT", `/evidence/${created.body.id}`, { is_god: 0 });
    assert.equal(kept.body.is_god, 1);

    const cleared = await save("PUT", `/evidence/${created.body.id}`, { trinity_person: null, is_god: 0 });
    assert.equal(cleared.body.trinity_person, null);
    assert.equal(cleared.body.is_god, 0);
  });

  test("a value outside the two fields gets a 400 that names the field", async () => {
    for (const [field, value] of [["trinity_person", "angel"], ["is_god", "yes"]]) {
      const res = await save("POST", "/evidence", { title: "Bad deity", slug: "bad-deity", [field]: value });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.context.field, field);
    }
  });

  test("a Spiritual Entities record saves and joins its list", async () => {
    const created = await save("POST", "/evidence", {
      title: "A being",
      slug: "a-being",
      gospel_category: "spiritual-entities",
      resource_list_keys: ["spiritual-entities"],
    });
    assert.equal(created.status, 201);
    assert.deepEqual(created.body.resource_list_keys, ["spiritual-entities"]);
  });
});

describe("GET /evidence/categories", () => {
  beforeEach(() => testDb.prepare("DELETE FROM evidence").run());

  function insert(slug, category, published) {
    testDb
      .prepare("INSERT INTO evidence (title, slug, gospel_category, published_draft) VALUES (?, ?, ?, ?)")
      .run(slug, slug, category, published);
  }

  test("names each category of a published record once, and no draft-only one", async () => {
    insert("one", "people", 1);
    insert("two", "people", 1);
    insert("draft", "miracles", 0);
    insert("none", null, 1);

    const res = await request(createApp(), { method: "GET", path: "/evidence/categories" });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, ["people"]);
  });
});

describe("GET /evidence/site-map", () => {
  beforeEach(() => testDb.prepare("DELETE FROM evidence").run());

  test("groups a published record and never holds a draft", async () => {
    const insert = testDb.prepare(
      "INSERT INTO evidence (title, slug, gospel_category, timeline_period, published_draft) VALUES (?, ?, 'people', 'LifeBaptism', ?)",
    );
    insert.run("Shown", "shown", 1);
    insert.run("Draft", "draft", 0);

    const res = await request(createApp(), { method: "GET", path: "/evidence/site-map" });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.eras.map((group) => group.era), ["Life"]);
    assert.deepEqual(res.body.eras[0].branches, [{ title: "People", records: [{ title: "Shown", slug: "shown" }] }]);
  });
});

describe("POST /evidence/batch", () => {
  const send = (path, body, headers = { cookie: authCookie() }) =>
    request(createApp(), { method: "POST", path, body, headers });
  const make = async (slug, extra = {}) => (await send("/evidence", { title: slug, slug, ...extra })).body;
  const stored = (id) => testDb.prepare("SELECT map_location, timeline_era, version_update FROM evidence WHERE id = ?").get(id);

  test("answers 401 without a session and writes nothing", async () => {
    const { id } = await make("batch-gate");
    const res = await send("/evidence/batch", { changes: [{ id, set: { map_location: "Galilee" } }] }, {});
    assert.equal(res.status, 401);
    assert.equal(stored(id).map_location, null);
  });

  test("saves every change, and add and remove keep the other items", async () => {
    const first = await make("batch-one", { gospel_category: "places", resource_list_keys: ["objects"] });
    const second = await make("batch-two");
    const res = await send("/evidence/batch", {
      changes: [
        { id: first.id, version_update: first.version_update, add: { resource_list_keys: ["people"] } },
        { id: second.id, set: { timeline_era: "Life" } },
      ],
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.saved, [first.id, second.id]);
    assert.deepEqual([...res.body.records[0].changes.resource_list_keys.to].sort(), ["objects", "people"]);
    assert.deepEqual(res.body.records[1].changes, { timeline_era: { from: null, to: "Life" } });

    const removed = await send("/evidence/batch", { changes: [{ id: first.id, remove: { resource_list_keys: ["objects"] } }] });
    assert.deepEqual(removed.body.records[0].changes.resource_list_keys.to, ["people"]);
  });

  test("a preview lists the changes and writes nothing", async () => {
    const { id } = await make("batch-preview");
    const before = stored(id);
    const res = await send("/evidence/batch", { dry_run: true, changes: [{ id, set: { map_location: "Judea" } }] });
    assert.deepEqual(res.body.saved, []);
    assert.deepEqual(res.body.records[0].changes, { map_location: { from: null, to: "Judea" } });
    assert.deepEqual(stored(id), before);
  });

  test("one bad change saves none, and the answer names its record", async () => {
    const good = await make("batch-good");
    const other = await make("batch-bad");
    const change = { id: good.id, set: { map_location: "Galilee" } };
    for (const [bad, status] of [
      [{ id: other.id, set: { timeline_era: "Nowhere", timeline_period: "LifeBaptism" } }, 400],
      [{ id: other.id, set: { published_draft: 1 } }, 400],
      [{ id: other.id, add: { title: ["x"] } }, 400],
      [{ id: other.id, set: { identifier_ids: "1" } }, 400],
      [{ id: other.id, add: { identifier_ids: [99999] } }, 500],
      [{ id: other.id, version_update: 99 }, 409],
      [{ id: 99999 }, 404],
    ]) {
      const res = await send("/evidence/batch", { changes: [change, bad] });
      assert.equal(res.status, status, JSON.stringify(bad));
      assert.equal(res.body.error.context.id, bad.id, JSON.stringify(bad));
    }
    assert.equal(stored(good.id).map_location, null);
  });

  test("more than 100 changes, or none, is refused", async () => {
    for (const changes of [[], Array.from({ length: 101 }, (_, i) => ({ id: i + 1 }))]) {
      assert.equal((await send("/evidence/batch", { changes })).status, 400);
    }
  });
});

test("GET /evidence/admin says which records have a pin and how many sources", async () => {
  const headers = { cookie: authCookie() };
  const post = async (slug) =>
    (await request(createApp(), { method: "POST", path: "/evidence", body: { title: slug, slug }, headers })).body.id;
  const pinned = await post("gaps-pinned");
  const bare = await post("gaps-bare");
  testDb.prepare("INSERT INTO place_pins (evidence_id, lat, lng, map_keys) VALUES (?, 32.88, 35.57, 'galilee')").run(pinned);
  const source = testDb.prepare("INSERT INTO mla_sources (mla_book_title) VALUES ('A book')").run().lastInsertRowid;
  testDb.prepare("INSERT INTO evidence_mla_sources (evidence_id, mla_source_id) VALUES (?, ?)").run(pinned, source);

  const { body } = await request(createApp(), { method: "GET", path: "/evidence/admin", headers });
  const gaps = (id) => body.filter((row) => row.id === id).map((row) => [row.has_pin, row.source_count]);
  assert.deepEqual(gaps(pinned), [[1, 1]]);
  assert.deepEqual(gaps(bare), [[0, 0]]);
});

test("PUT /evidence/:id stores ai_parts and refuses an unknown use", async () => {
  const headers = { cookie: authCookie() };
  const made = await request(createApp(), { method: "POST", path: "/evidence", body: { title: "Parts", slug: "ai-parts" }, headers });
  const put = (ai_parts) => request(createApp(), { method: "PUT", path: `/evidence/${made.body.id}`, body: { ai_parts }, headers });
  assert.equal((await put('{"sources":["search"]}')).body.ai_parts, '{"sources":["search"]}');
  assert.equal((await put('{"sources":["invented"]}')).status, 400);
});

test("only the public evidence detail carries the PURL", async () => {
  const headers = { cookie: authCookie() };
  const made = await request(createApp(), { method: "POST", path: "/evidence", body: { title: "Cited", slug: "cited" }, headers });
  testDb.prepare("UPDATE evidence SET published_draft = 1 WHERE id = ?").run(made.body.id);

  const shown = await request(createApp(), { method: "GET", path: "/evidence/cited" });
  assert.equal(shown.body.purl, `https://thejesuswebsite.org/id/evidence/${made.body.id}`);
  const admin = await request(createApp(), { method: "GET", path: `/evidence/admin/${made.body.id}`, headers });
  assert.equal(admin.status, 200);
  assert.ok(!("purl" in admin.body));
});

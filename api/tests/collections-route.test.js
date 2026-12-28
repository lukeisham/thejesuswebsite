// Collections route tests. Error responses must keep the registry shape
// { error: { code, message } } (API-3).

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
const collectionModel = require("../models/collection.model");

function createApp() {
  const app = express();
  app.use(express.json());

  const routePath = require.resolve("../routes/collections");
  delete require.cache[routePath];

  app.use("/collections", require("../routes/collections"));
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

describe("GET /collections/:slug", () => {
  test("returns 404 with E-PERSIST-004 for an unknown slug", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: "/collections/does-not-exist",
    });

    assert.equal(result.status, 404);
    assert.equal(result.body.error.code, "E-PERSIST-004");
  });
});

describe("GET /collections/:slug published-only evidence", () => {
  function seedMixedCollection(slug) {
    const collection = collectionModel.create({ slug, title: "Coll", published_draft: 1 });
    const insert = testDb.prepare(
      "INSERT INTO evidence (title, slug, published_draft) VALUES (?, ?, ?)",
    );
    for (const [suffix, published] of [["live", 1], ["draft", 0]]) {
      const evidenceSlug = `${slug}-${suffix}`;
      collectionModel.addEvidence(collection.id, insert.run(suffix, evidenceSlug, published).lastInsertRowid);
    }
    return collection;
  }

  async function publicEvidenceSlugs(slug) {
    const result = await request(createApp(), { method: "GET", path: `/collections/${slug}` });
    assert.equal(result.status, 200);
    return result.body.evidence.map((item) => item.slug);
  }

  test("leaves out draft evidence, even with a session cookie", async () => {
    seedMixedCollection("blocked");

    assert.ok(!(await publicEvidenceSlugs("blocked")).includes("blocked-draft"));

    const signedIn = await request(createApp(), {
      method: "GET",
      path: "/collections/blocked",
      headers: { cookie: authCookie() },
    });
    assert.deepEqual(signedIn.body.evidence.map((item) => item.slug), ["blocked-live"]);
  });

  test("returns published evidence", async () => {
    seedMixedCollection("permitted");

    assert.deepEqual(await publicEvidenceSlugs("permitted"), ["permitted-live"]);
  });

  test("the signed-in update response still holds draft evidence", async () => {
    const collection = seedMixedCollection("admin-read");

    const result = await request(createApp(), {
      method: "PUT",
      path: `/collections/${collection.id}`,
      body: { title: "Renamed" },
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 200);
    assert.deepEqual(
      result.body.evidence.map((item) => item.slug).sort(),
      ["admin-read-draft", "admin-read-live"],
    );
  });
});

describe("GET /collections evidence_count", () => {
  function seedLink(collectionId, slug, published) {
    const evidence = testDb
      .prepare("INSERT INTO evidence (title, slug, published_draft) VALUES (?, ?, ?)")
      .run(slug, slug, published);
    collectionModel.addEvidence(collectionId, evidence.lastInsertRowid);
  }

  async function listedCount(slug) {
    const result = await request(createApp(), { method: "GET", path: "/collections" });
    assert.equal(result.status, 200);
    return result.body.find((item) => item.slug === slug).evidence_count;
  }

  test("does not count a draft evidence link", async () => {
    const collection = collectionModel.create({ slug: "count-draft", title: "Draft", published_draft: 1 });
    seedLink(collection.id, "count-draft-live", 1);
    seedLink(collection.id, "count-draft-hidden", 0);

    assert.equal(await listedCount("count-draft"), 1);
  });

  test("counts each published evidence link", async () => {
    const collection = collectionModel.create({ slug: "count-live", title: "Live", published_draft: 1 });
    seedLink(collection.id, "count-live-one", 1);
    seedLink(collection.id, "count-live-two", 1);

    assert.equal(await listedCount("count-live"), 2);
  });
});

describe("POST /collections", () => {
  test("returns 400 with E-INPUT-001 when slug and title are missing", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/collections",
      body: {},
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-001");
  });
});

const WORDS = { version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "Words" }] }] };

describe("PUT /collections/:id clears a field sent as null", () => {
  test("PUT with description null clears the stored description", async () => {
    const created = await request(createApp(), {
      method: "POST",
      path: "/collections",
      body: { slug: "null-clear", title: "Coll", description: WORDS },
      headers: { cookie: authCookie() },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.description_plain, "Words");

    const cleared = await request(createApp(), {
      method: "PUT",
      path: `/collections/${created.body.id}`,
      body: { description: null },
      headers: { cookie: authCookie() },
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.description_plain, "");
  });

  test("a slide show is stored, and an unknown kind or plain text is refused", async () => {
    const post = (body) => request(createApp(), { method: "POST", path: "/collections", body, headers: { cookie: authCookie() } });
    const show = await post({ slug: "a-show", title: "Show", kind: "slideshow", description: WORDS });
    assert.equal(show.body.kind, "slideshow");
    assert.equal((await post({ slug: "bad-kind", title: "Bad", kind: "poster" })).status, 400);
    assert.equal((await post({ slug: "plain", title: "Plain", description: "Words" })).status, 400);
  });
});

describe("GET /collections/admin", () => {
  test("returns draft collections with a count of all linked evidence", async () => {
    const collection = collectionModel.create({ slug: "admin-list-draft", title: "Draft", published_draft: 0 });
    const evidence = testDb
      .prepare("INSERT INTO evidence (title, slug, published_draft) VALUES (?, ?, 0)")
      .run("Hidden", "admin-list-hidden");
    collectionModel.addEvidence(collection.id, evidence.lastInsertRowid);

    const result = await request(createApp(), {
      method: "GET",
      path: "/collections/admin",
      headers: { cookie: authCookie() },
    });

    assert.equal(result.status, 200);
    assert.equal(result.body.find((item) => item.slug === "admin-list-draft").evidence_count, 1);
  });
});

describe("collection evidence routes", () => {
  function send(method, reqPath, body) {
    return request(createApp(), { method, path: reqPath, body, headers: { cookie: authCookie() } });
  }

  function seedEvidence(slug) {
    return Number(testDb.prepare("INSERT INTO evidence (title, slug) VALUES (?, ?)").run(slug, slug).lastInsertRowid);
  }

  test("add, reorder and remove change the linked list", async () => {
    const collection = collectionModel.create({ slug: "links", title: "Links" });
    const base = `/collections/${collection.id}/evidence`;
    const first = seedEvidence("links-first");
    const second = seedEvidence("links-second");

    assert.equal((await send("POST", base, { evidence_id: first, sort_order: 0 })).status, 201);
    assert.equal((await send("POST", base, { evidence_id: second, sort_order: 1 })).status, 201);
    const reordered = await send("POST", `${base}/reorder`, {
      items: [{ evidence_id: second, sort_order: 0 }, { evidence_id: first, sort_order: 1 }],
    });
    assert.equal(reordered.status, 200);
    assert.deepEqual((await send("GET", base)).body.map((item) => item.id), [second, first]);

    assert.equal((await send("DELETE", `${base}/${second}`)).status, 204);
    assert.deepEqual((await send("GET", base)).body.map((item) => item.id), [first]);
  });

  test("rejects a bad id, a repeated link, a missing record and a missing collection", async () => {
    const collection = collectionModel.create({ slug: "links-bad", title: "Bad" });
    const base = `/collections/${collection.id}/evidence`;
    const evidenceId = seedEvidence("links-bad-evidence");

    assert.equal((await send("POST", base, { evidence_id: "1" })).status, 400);
    assert.equal((await send("POST", `${base}/reorder`, { items: [] })).status, 400);
    await send("POST", base, { evidence_id: evidenceId });
    assert.equal((await send("POST", base, { evidence_id: evidenceId })).body.error.code, "E-PERSIST-007");
    assert.equal((await send("POST", base, { evidence_id: 999999 })).body.error.code, "E-PERSIST-006");
    assert.equal((await send("POST", "/collections/999999/evidence", { evidence_id: evidenceId })).status, 404);
    assert.equal((await send("DELETE", `${base}/999999`)).status, 404);
  });
});

describe("collection witness routes", () => {
  const routes = [
    ["GET", "/collections/1/witnesses"],
    ["POST", "/collections/1/witnesses"],
    ["POST", "/collections/1/witnesses/reorder"],
    ["DELETE", "/collections/1/witnesses/1"],
  ];

  test("are closed without a session", async () => {
    for (const [method, path] of routes) {
      const result = await request(createApp(), { method, path });
      assert.equal(result.status, 401, `${method} ${path}`);
    }
  });

  test("add, list, reorder and remove with a session", async () => {
    const collection = collectionModel.create({ slug: "witness-routes", title: "Witness routes" });
    const witnessId = Number(testDb.prepare(
      "INSERT INTO witnesses (witness_type, witness_code, slug, title) VALUES ('external', 'EW-900', 'routes', 'Routes')",
    ).run().lastInsertRowid);
    const base = `/collections/${collection.id}/witnesses`;
    const call = (method, path, body) =>
      request(createApp(), { method, path, body, headers: { Cookie: authCookie() } });

    assert.equal((await call("POST", base, { witness_id: witnessId })).status, 201);
    assert.equal((await call("GET", base)).status, 200);
    assert.equal((await call("POST", `${base}/reorder`, { items: [{ witness_id: witnessId, sort_order: 2 }] })).status, 200);
    assert.equal((await call("POST", `${base}/reorder`, { items: [{ evidence_id: 1, sort_order: 2 }] })).status, 400);
    assert.equal((await call("DELETE", `${base}/${witnessId}`)).status, 204);
  });
});

describe("collection world event routes", () => {
  const routes = [
    ["GET", "/collections/1/world-events"],
    ["POST", "/collections/1/world-events"],
    ["POST", "/collections/1/world-events/reorder"],
    ["DELETE", "/collections/1/world-events/1"],
  ];

  test("are closed without a session", async () => {
    for (const [method, path] of routes) {
      const result = await request(createApp(), { method, path });
      assert.equal(result.status, 401, `${method} ${path}`);
    }
  });

  test("add, list, reorder and remove with a session", async () => {
    const collection = collectionModel.create({ slug: "collection-event-routes", title: "Event routes" });
    const eventId = Number(testDb.prepare(
      "INSERT INTO world_events (code, slug, title) VALUES ('WE-950', 'event-route-row', 'Routes')",
    ).run().lastInsertRowid);
    const base = `/collections/${collection.id}/world-events`;
    const call = (method, path, body) =>
      request(createApp(), { method, path, body, headers: { Cookie: authCookie() } });

    assert.equal((await call("POST", base, { world_event_id: eventId })).status, 201);
    assert.equal((await call("GET", base)).status, 200);
    assert.equal((await call("POST", `${base}/reorder`, { items: [{ world_event_id: eventId, sort_order: 2 }] })).status, 200);
    assert.equal((await call("DELETE", `${base}/${eventId}`)).status, 204);
  });
});

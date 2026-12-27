// MMDD route tests: the sign-in gate, the save rules, and that no public
// response carries an MMDD value.

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
const { clearAuthSessions } = require("./helpers/test-setup");

const testDb = createTestDb();

const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };
const requireAuth = require("../middleware/auth");

const app = express();
app.use(express.json());
for (const name of ["mmdd", "evidence", "arbor", "timeline", "search"]) {
  app.use(`/${name}`, require(`../routes/${name}`));
}

async function request(method, url, { body, cookie } = {}) {
  const { server, port } = await createTestServer(app);
  try {
    const response = await fetch(`http://127.0.0.1:${port}${url}`, {
      method,
      headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, text: await response.text() };
  } finally {
    await closeTestServer(server);
  }
}

const node = (subfield, x, y, z) => ({ subfield, x, y, z });
const link = (evidence_id, relationship_type = "supports") => ({ evidence_id, relationship_type });
const body = (changes) => ({ nodes: [], parents: [], children: [], ...changes });

describe("/mmdd", () => {
  let cookie;

  beforeEach(() => {
    clearAuthSessions();
    cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;
    testDb.exec("DELETE FROM evidence");
    const add = testDb.prepare("INSERT INTO evidence (id, title, slug, published_draft) VALUES (?, ?, ?, 1)");
    for (const id of [1, 2, 3]) add.run(id, `Record ${id}`, `record-${id}`);
  });

  test("both routes refuse a request with no session", async () => {
    assert.equal((await request("GET", "/mmdd/admin/1")).status, 401);
    assert.equal((await request("PUT", "/mmdd/1", { body: body() })).status, 401);
  });

  test("a signed-in admin saves positions in two subfields, a parent and a child", async () => {
    const saved = await request("PUT", "/mmdd/2", {
      cookie,
      body: body({ nodes: [node("miracles", 1, 2, 3), node("people", 1, 2, 3)], parents: [link(1)], children: [link(3, "leads_to")] }),
    });
    assert.equal(saved.status, 200);
    const data = JSON.parse((await request("GET", "/mmdd/admin/2", { cookie })).text);
    assert.equal(data.nodes.length, 2);
    assert.deepEqual(data.parents, [{ evidence_id: 1, relationship_type: "supports", title: "Record 1" }]);
    assert.deepEqual(data.children, [{ evidence_id: 3, relationship_type: "leads_to", title: "Record 3" }]);
    assert.deepEqual(data.subfields, ["miracles", "people"]);
    const parent = JSON.parse((await request("GET", "/mmdd/admin/1", { cookie })).text);
    assert.equal(parent.children[0].evidence_id, 2);
  });

  test("a point holds one record in a subfield, and the refused save changes nothing", async () => {
    await request("PUT", "/mmdd/1", { cookie, body: body({ nodes: [node("miracles", 0, 0, 0)] }) });
    const taken = await request("PUT", "/mmdd/2", { cookie, body: body({ nodes: [node("miracles", 0, 0, 0)] }) });
    assert.equal(taken.status, 409);
    assert.match(taken.text, /Record 1 is at 0, 0, 0 in miracles/);
    assert.equal(testDb.prepare("SELECT COUNT(*) FROM mmdd_nodes").pluck().get(), 1);
    const elsewhere = await request("PUT", "/mmdd/2", { cookie, body: body({ nodes: [node("people", 0, 0, 0)] }) });
    assert.equal(elsewhere.status, 200);
  });

  test("a value that the tables cannot hold is refused", async () => {
    for (const changes of [
      { nodes: [node("Miracles!", 0, 0, 0)] },
      { nodes: [node("miracles", 1.5, 0, 0)] },
      { nodes: [node("miracles", 0, 0, 0), node("miracles", 1, 0, 0)] },
      { parents: [link(2)] },
      { parents: [link(99)] },
      { children: [link(1, "root")] },
      { children: [link(1), link(1)] },
      { nodes: undefined },
    ]) {
      const response = await request("PUT", "/mmdd/2", { cookie, body: body(changes) });
      assert.equal(response.status, 400, JSON.stringify(changes));
    }
    assert.equal((await request("GET", "/mmdd/admin/99", { cookie })).status, 404);
  });

  test("deleting a record removes its positions and links", async () => {
    await request("PUT", "/mmdd/1", { cookie, body: body({ nodes: [node("miracles", 0, 0, 0)], children: [link(2)] }) });
    testDb.prepare("DELETE FROM evidence WHERE id = 1").run();
    assert.equal(testDb.prepare("SELECT COUNT(*) FROM mmdd_nodes").pluck().get(), 0);
    assert.equal(testDb.prepare("SELECT COUNT(*) FROM mmdd_links").pluck().get(), 0);
  });

  test("no public response carries an MMDD value", async () => {
    await request("PUT", "/mmdd/1", {
      cookie,
      body: body({ nodes: [node("zz-secret-subfield", 0, 0, 0)], children: [link(2, "leads_to")] }),
    });
    for (const url of ["/evidence", "/evidence/record-1", "/arbor", "/timeline", "/search?q=Record"]) {
      const response = await request("GET", url);
      assert.equal(response.status, 200, url);
      assert.doesNotMatch(response.text, /zz-secret-subfield|leads_to|mmdd|subfield/i, url);
    }
  });
});

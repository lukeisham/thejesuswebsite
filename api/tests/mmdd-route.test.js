// MMDD route tests: the sign-in gate, the save rules, the public feed, and that
// no other public response carries an MMDD value.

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
    testDb.exec("DELETE FROM evidence; DELETE FROM mmdd_subfields");
    // The public feed is off at first; most tests read it switched on.
    testDb.exec("INSERT OR REPLACE INTO mmdd_settings (id, public) VALUES (1, 1)");
    const addSubfield = testDb.prepare("INSERT INTO mmdd_subfields (key, title) VALUES (?, ?)");
    for (const key of ["miracles", "people", "zz-secret-subfield"]) addSubfield.run(key, key);
    const add = testDb.prepare("INSERT INTO evidence (id, title, slug, published_draft) VALUES (?, ?, ?, 1)");
    for (const id of [1, 2, 3]) add.run(id, `Record ${id}`, `record-${id}`);
  });

  test("every admin and write route refuses a request with no session", async () => {
    for (const [method, url] of [
      ["GET", "/mmdd/admin/1"],
      ["GET", "/mmdd/admin/subfields"],
      ["GET", "/mmdd/admin/diagram/miracles"],
      ["PUT", "/mmdd/1"],
      ["PUT", "/mmdd/nodes/1"],
      ["PUT", "/mmdd/subfields/new"],
      ["DELETE", "/mmdd/subfields/people"],
      ["PUT", "/mmdd/subfields/people/artwork"],
      ["DELETE", "/mmdd/subfields/people/artwork"],
      ["PUT", "/mmdd/visibility"],
    ]) {
      const response = await request(method, url, method === "PUT" ? { body: body() } : {});
      assert.equal(response.status, 401, `${method} ${url}`);
    }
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
    assert.deepEqual(data.subfields, ["miracles", "people", "zz-secret-subfield"]);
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
      { nodes: [node("not-registered", 0, 0, 0)] },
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

  test("an admin adds, places, moves and removes, and a used subfield stays", async () => {
    const added = await request("PUT", "/mmdd/subfields/parables", { cookie, body: { title: "Parables", x: 100, y: 0, z: -5 } });
    assert.equal(added.status, 200);
    assert.equal((await request("PUT", "/mmdd/subfields/bad", { cookie, body: { title: " ", x: 0, y: 0, z: 0 } })).status, 400);
    assert.equal((await request("PUT", "/mmdd/nodes/1", { cookie, body: node("parables", 1, 1, 1) })).status, 200);
    assert.equal((await request("PUT", "/mmdd/nodes/1", { cookie, body: node("parables", 2, 1, 1) })).status, 200);
    assert.equal((await request("PUT", "/mmdd/nodes/2", { cookie, body: node("parables", 2, 1, 1) })).status, 409);
    const diagram = JSON.parse((await request("GET", "/mmdd/admin/diagram/parables", { cookie })).text);
    assert.deepEqual(diagram.nodes.map((n) => [n.evidence_id, n.x]), [[1, 2]]);
    assert.deepEqual(diagram.unplaced.map((n) => n.evidence_id), [2, 3]);
    assert.equal((await request("DELETE", "/mmdd/subfields/parables", { cookie })).status, 409);
    assert.equal((await request("DELETE", "/mmdd/subfields/people", { cookie })).status, 204);
  });

  test("the public feed holds published, placed records and follows links across subfields", async () => {
    testDb.exec("UPDATE evidence SET published_draft = 0 WHERE id = 3");
    await request("PUT", "/mmdd/nodes/2", { cookie, body: node("people", 0, 0, 0) });
    await request("PUT", "/mmdd/1", {
      cookie,
      body: body({ nodes: [node("miracles", 0, 0, 0)], children: [link(2), link(3)] }),
    });
    await request("PUT", "/mmdd/nodes/3", { cookie, body: node("miracles", 9, 9, 9) });
    const list = JSON.parse((await request("GET", "/mmdd")).text);
    assert.deepEqual(list.subfields.map((s) => s.key), ["miracles", "people"]);
    const response = await request("GET", "/mmdd/miracles");
    assert.doesNotMatch(response.text, /Record 3/);
    const diagram = JSON.parse(response.text);
    assert.deepEqual(diagram.nodes.map((n) => n.evidence_id), [1]);
    assert.deepEqual(diagram.links.map((l) => [l.source_id, l.target_id]), [[1, 2]]);
    assert.deepEqual(diagram.elsewhere.map((n) => [n.evidence_id, n.subfield]), [[2, "people"]]);
    assert.equal((await request("GET", "/mmdd/zz-secret-subfield")).status, 404);
  });

  test("no other public response carries an MMDD value", async () => {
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

  test("while switched off, every public route answers 404", async () => {
    await request("PUT", "/mmdd/nodes/1", { cookie, body: node("miracles", 1, 1, 0) });
    const off = await request("PUT", "/mmdd/visibility", { cookie, body: { public: false } });
    assert.equal(off.status, 200);
    for (const url of ["/mmdd", "/mmdd/miracles", "/mmdd/record/record-1"]) {
      assert.equal((await request("GET", url)).status, 404, url);
    }
    assert.equal((await request("GET", "/mmdd/admin/diagram/miracles", { cookie })).status, 200);
  });

  test("a record lookup finds a published record and hides a draft", async () => {
    await request("PUT", "/mmdd/nodes/1", { cookie, body: node("miracles", 1, 1, 0) });
    const found = await request("GET", "/mmdd/record/record-1");
    assert.deepEqual(JSON.parse(found.text).positions, [{ evidence_id: 1, ...node("miracles", 1, 1, 0) }]);
    testDb.exec("UPDATE evidence SET published_draft = 0 WHERE id = 1");
    assert.equal((await request("GET", "/mmdd/record/record-1")).status, 404);
  });

  test("an upload is checked, sent with the diagram, and can be removed", async () => {
    const url = "/mmdd/subfields/miracles/artwork";
    const artwork = { layers: [{ depth: 0, shapes: [{ type: "circle", style: "line", cx: 1, cy: 2, r: 3 }] }] };
    const read = async () => JSON.parse((await request("GET", "/mmdd/admin/diagram/miracles", { cookie })).text).artwork;

    assert.equal((await request("PUT", url, { cookie, body: artwork })).status, 200);
    assert.equal((await request("PUT", url, { cookie, body: { layers: "no" } })).status, 400);
    assert.deepEqual(await read(), artwork);
    assert.equal((await request("DELETE", url, { cookie })).status, 200);
    assert.equal(await read(), null);
  });
});

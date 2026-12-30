const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { createTestDb } = require("./helpers/db");

const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: createTestDb() };

const { createSession, clearSessions } = require("../middleware/auth");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

let server;
let base;
let cookie;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/witnesses", require("../routes/witnesses"));
  const started = await createTestServer(app);
  server = started.server;
  base = `http://127.0.0.1:${started.port}/witnesses`;
  cookie = `sid=${createSession("admin")}`;
});

after(async () => {
  clearSessions();
  await closeTestServer(server);
});

const send = (method, path, body, signedIn = true) =>
  fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(signedIn ? { Cookie: cookie } : {}) },
    body: body && JSON.stringify(body),
  });

const valid = { witness_type: "external", title: "Invented", slug: "invented" };

describe("/witnesses", () => {
  test("every admin and write route is closed without a session", async () => {
    for (const [method, path] of [["GET", "/admin"], ["GET", "/admin/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"]]) {
      assert.equal((await send(method, path, undefined, false)).status, 401, `${method} ${path}`);
    }
  });

  test("a signed-in admin creates, reads, changes and deletes a witness", async () => {
    const created = await send("POST", "", valid);
    assert.equal(created.status, 201);
    const { id, witness_code: code } = await created.json();
    assert.equal(code, "EW-001");
    assert.equal((await send("GET", "/admin")).status, 200);
    assert.equal((await send("GET", `/admin/${id}`)).status, 200);
    assert.equal((await send("GET", "/invented", undefined, false)).status, 404);
    assert.equal((await send("PUT", `/${id}`, { author: "Nobody", date_from: 96 })).status, 200);
    assert.equal((await send("PUT", `/${id}`, { date_to: 90 })).status, 400, "crossed years");
    assert.equal((await send("PUT", `/${id}`, { witness_type: "internal" })).status, 400, "fixed type");
    assert.equal((await send("DELETE", `/${id}`)).status, 204);
  });

  test("a value the table cannot store is refused", async () => {
    const bad = [
      { witness_type: "other" }, { date_from: 0 }, { date_from: "96" }, { date_from: 100, date_to: 90 },
      { source_url: "javascript:alert(1)" }, { identifier_ids: "1" },
      { description: "plain words" }, { title: 5 },
    ];
    for (const value of bad) {
      const res = await send("POST", "", { ...valid, ...value });
      assert.equal(res.status, 400, JSON.stringify(value));
    }
    assert.equal((await send("POST", "", { ...valid, mla_source_ids: [99] })).status, 409, "unknown source");
  });

  test("a hosted text needs a session, a source and a published witness", async () => {
    const { id } = await (await send("POST", "", { ...valid, slug: "texts" })).json();
    const text = {
      body: JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "Words" }] }] }),
      source_note: "An invented book",
      format_note: "I added breaks.",
    };
    for (const [method, path] of [["GET", `/admin/${id}/texts`], ["PUT", `/${id}/texts/passage`], ["DELETE", `/${id}/texts/passage`]]) {
      assert.equal((await send(method, path, undefined, false)).status, 401, `${method} ${path}`);
    }
    assert.equal((await send("PUT", `/${id}/texts/passage`, { ...text, source_note: " " })).status, 400);
    const noted = JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content: [
      { type: "text", text: "Words" }, { type: "footnote", text: "A note" },
    ] }] });
    assert.equal((await send("PUT", `/${id}/texts/passage`, { ...text, body: noted })).status, 400, "footnote");
    assert.equal((await send("PUT", `/${id}/texts/other`, text)).status, 400);
    assert.equal((await send("PUT", "/999/texts/passage", text)).status, 404);
    assert.equal((await send("PUT", `/${id}/texts/passage`, text)).status, 200);
    assert.equal((await (await send("GET", `/admin/${id}/texts`)).json()).length, 1);
    assert.equal((await send("GET", "/texts/texts/passage", undefined, false)).status, 404, "draft");
    assert.equal((await send("PUT", `/${id}`, { published_draft: 1 })).status, 400);
    require("../models/witness.model").update(id, { published_draft: 1 });
    assert.equal((await send("GET", "/texts/texts/passage", undefined, false)).status, 200);
    assert.equal((await send("PUT", `/${id}`, { original_url: "javascript:alert(1)" })).status, 400);
    assert.equal((await send("PUT", `/${id}`, { original_kind: "copy" })).status, 400);
    assert.equal((await send("PUT", `/${id}`, { original_url: "https://example.org/ms", original_holder: "A library" })).status, 200);
    assert.equal((await send("DELETE", `/${id}/texts/passage`)).status, 204);
    assert.equal((await send("DELETE", `/${id}/texts/passage`)).status, 404);
  });
});

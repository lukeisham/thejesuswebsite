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
  app.use("/sites", require("../routes/sites"));
  const started = await createTestServer(app);
  server = started.server;
  base = `http://127.0.0.1:${started.port}/sites`;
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

describe("/sites", () => {
  test("every admin and write route is closed without a session", async () => {
    for (const [method, path] of [["GET", "/admin"], ["GET", "/admin/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"]]) {
      assert.equal((await send(method, path, undefined, false)).status, 401, `${method} ${path}`);
    }
  });

  test("a signed-in admin creates, reads, changes and deletes a site", async () => {
    const created = await send("POST", "", { title: "Invented", slug: "invented" });
    assert.equal(created.status, 201);
    const { id } = await created.json();
    assert.equal((await send("GET", "/admin")).status, 200);
    assert.equal((await send("GET", `/admin/${id}`)).status, 200);
    assert.equal((await send("GET", "/invented", undefined, false)).status, 404);
    assert.equal((await send("PUT", `/${id}`, { modern_name: "Tel Invented" })).status, 200);
    assert.equal((await send("DELETE", `/${id}`)).status, 204);
  });

  test("a value the table cannot store is refused", async () => {
    for (const bad of [{ latitude: 91 }, { pleiades_number: "x" }, { evidence_id: 99 }, { identifier_ids: [999999] }, { country: "Atlantis" }, { periods: "iron-age,later" }, { find_types: "gold" }, { website_url: "javascript:alert(1)" }]) {
      const res = await send("POST", "", { title: "A", slug: "a", ...bad });
      assert.equal(res.status, 400, Object.keys(bad)[0]);
    }
  });
});

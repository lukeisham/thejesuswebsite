// GET /performance alone, on an in-memory database that stands in for api/config.js.

const { test, describe, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const testDb = createTestDb();
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };

const { createSession, clearSessions } = require("../middleware/auth");
const analyticsModel = require("../models/analytics.model");

async function get(headers) {
  const app = express();
  app.use("/performance", require("../routes/performance"));
  const { server, port } = await createTestServer(app);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/performance`, { headers });
    return { status: response.status, body: await response.json() };
  } finally {
    await closeTestServer(server);
  }
}

describe("GET /performance", () => {
  afterEach(() => clearSessions());

  test("answers 401 without a session", async () => {
    assert.equal((await get()).status, 401);
  });

  test("with a session, judges each value against its limit", async () => {
    analyticsModel.recordWebVitals({ page: "/a", lcp_ms: 3000, cls: 0.01, inp_ms: null });

    const { status, body } = await get({ Cookie: `sid=${createSession("admin")}` });

    assert.equal(status, 200);
    assert.deepEqual(body.metrics.map((m) => [m.key, m.value, m.pass]), [["lcp", 3000, false], ["inp", null, null], ["cls", 0.01, true]]);
    assert.equal(body.pages[0].page, "/a");
  });
});

// The gate of the agent key (TEST-7): what it opens, and what stays closed.
const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const fs = require("fs");
const path = require("path");
const { createTestDb } = require("./helpers/db");

const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: createTestDb() };

const auth = require("../middleware/auth");
const { isAgentAllowed, isSameNetwork } = require("../middleware/agent-key");
const { getNetworks, recordTried, allowTried } = require("../models/agent-network.model");
recordTried(4, "127.0.0.1");
allowTried("127.0.0.1");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const KEY = "invented-test-key-0123456789abcdef";
let server;
let baseUrl;

before(async () => {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  for (const [mount, file] of [["/evidence", "evidence"], ["/publish", "publish"], ["/editors", "editors"],
    ["/passkey", "passkey"], ["/site-settings", "site-settings"], ["/agent-network", "agent-network"]]) {
    app.use(mount, require(`../routes/${file}`));
  }
  const started = await createTestServer(app);
  server = started.server;
  baseUrl = `http://127.0.0.1:${started.port}`;
});

after(() => {
  delete process.env.AGENT_KEY;
  return closeTestServer(server);
});

beforeEach(() => {
  process.env.AGENT_KEY = KEY;
});

async function call(method, path, { key = KEY, body, from } = {}) {
  const headers = { "content-type": "application/json", authorization: `Bearer ${key}` };
  if (from) headers["x-forwarded-for"] = from;
  const res = await fetch(baseUrl + path, { method, headers, body: body && JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

describe("the agent key", () => {
  test("creates, edits, publishes and unpublishes", async () => {
    const created = await call("POST", "/evidence", { body: { title: "Invented", slug: "invented" } });
    assert.equal(created.status, 201);
    const { id } = created.body;
    assert.equal((await call("PUT", `/evidence/${id}`, { body: { title: "Renamed" } })).status, 200);
    assert.equal((await call("POST", `/publish/evidence/${id}`)).status, 200);
    assert.equal((await call("DELETE", `/publish/evidence/${id}`)).status, 200);
  });

  test("cannot delete a record, and the record stays", async () => {
    const { body } = await call("POST", "/evidence", { body: { title: "Kept", slug: "kept" } });
    const refused = await call("DELETE", `/evidence/${body.id}`);
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error.code, "E-INPUT-068");
    assert.equal((await call("GET", `/evidence/admin/${body.id}`)).status, 200);
  });

  test("reaches no passkey, editor or settings route", async () => {
    for (const [method, path] of [["GET", "/editors"], ["POST", "/editors/invites"], ["DELETE", "/editors/sam"],
      ["GET", "/passkey/credentials"], ["DELETE", "/passkey/credentials/1"], ["PUT", "/site-settings"], ["GET", "/agent-network"], ["PUT", "/agent-network"], ["DELETE", "/agent-network"]]) {
      assert.equal((await call(method, path)).status, 403, `${method} ${path}`);
    }
  });

  test("is refused when wrong, unset or short", async () => {
    assert.equal((await call("GET", "/evidence/admin", { key: `${KEY}x` })).status, 401);
    delete process.env.AGENT_KEY;
    assert.equal((await call("GET", "/evidence/admin")).status, 401);
    process.env.AGENT_KEY = "short";
    assert.equal((await call("GET", "/evidence/admin", { key: "short" })).status, 401);
  });

  test("leaves the cookie sign-in as it was", async () => {
    const cookie = `${auth.SESSION_COOKIE}=${auth.createSession("admin")}`;
    const res = await fetch(`${baseUrl}/editors`, { headers: { cookie } });
    assert.equal(res.status, 200);
  });
});

test("the key may post an evidence or timeline-data batch, and no other batch", () => {
  assert.ok(isAgentAllowed("POST", "/evidence/batch"));
  assert.ok(isAgentAllowed("POST", "/timeline-data/batch"));
  assert.ok(!isAgentAllowed("POST", "/essays/batch"));
});

test("the key may save a timeline-data record, and may not delete or promote one", () => {
  assert.ok(isAgentAllowed("POST", "/timeline-data"));
  assert.ok(isAgentAllowed("PUT", "/timeline-data/1"));
  assert.ok(!isAgentAllowed("DELETE", "/timeline-data/1"));
  assert.ok(!isAgentAllowed("POST", "/timeline-data/1/promote"));
});

test("no delete route of any file is open to the key, but unpublish", () => {
  const dir = path.join(__dirname, "..", "routes");
  const open = [];
  let found = 0;
  for (const file of fs.readdirSync(dir)) {
    const text = fs.readFileSync(path.join(dir, file), "utf8");
    for (const [, route] of text.matchAll(/router\.delete\(\s*['"]([^'"]*)['"]/g)) {
      found += 1;
      const full = `/${file.replace(".js", "")}${route.replace(":type", "evidence").replace(/:\w+/g, "1")}`;
      if (isAgentAllowed("DELETE", full)) open.push(full);
    }
  }
  assert.ok(found > 20, "the scan found too few delete routes");
  assert.deepEqual(open, ["/publish/evidence/1"]);
});

describe("the network lock", () => {
  const owner = () => ({ cookie: `${auth.SESSION_COOKIE}=${auth.createSession("admin")}`, "content-type": "application/json" });
  const allow = (headers, address) =>
    fetch(`${baseUrl}/agent-network`, { method: "PUT", headers, body: JSON.stringify({ address }) });

  test("refuses the key from another network until the owner allows it", async () => {
    const away = { from: "203.0.113.7" };
    const refused = await call("GET", "/evidence/admin", away);
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error.code, "E-INPUT-069");
    assert.equal(getNetworks()[0].tried, "203.0.113.7");
    assert.equal((await allow(owner(), "198.51.100.1")).status, 400);
    assert.equal((await allow(owner(), "203.0.113.7")).status, 200);
    assert.equal((await call("GET", "/evidence/admin", away)).status, 200);
    assert.equal((await call("GET", "/evidence/admin")).status, 403);
  });

  test("a wrong key records no address", async () => {
    const before = getNetworks();
    await call("GET", "/evidence/admin", { key: "wrong", from: "203.0.113.99" });
    assert.deepEqual(getNetworks(), before);
  });

  test("an editor cannot change the lock", async () => {
    const editor = { cookie: `${auth.SESSION_COOKIE}=${auth.createSession("sam")}`, "content-type": "application/json" };
    assert.equal((await allow(editor, "203.0.113.7")).status, 403);
    assert.equal((await fetch(`${baseUrl}/agent-network`)).status, 401);
  });

  test("an IPv6 network is its /64", () => {
    assert.ok(isSameNetwork("2001:db8:1:2::1", "2001:db8:1:2:aaaa:bbbb:cccc:dddd"));
    assert.equal(isSameNetwork("2001:db8:1:2::1", "2001:db8:1:3::1"), false);
    assert.equal(isSameNetwork(null, "127.0.0.1"), false);
  });
});

test("the key is refused when the connection did not come through this machine", () => {
  process.env.AGENT_KEY = KEY;
  const req = {
    headers: { authorization: `Bearer ${KEY}` }, method: "GET", baseUrl: "/evidence", path: "/admin",
    ip: "127.0.0.1", socket: { remoteAddress: "203.0.113.7" },
  };
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json() {} };
  auth(req, res, () => assert.fail("the request passed the gate"));
  assert.equal(res.code, 403);
});

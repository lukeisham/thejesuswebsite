// Tests routes/editors.js, the /passkey/invite/* routes it depends on, and
// models/editor-invite.model.js, over a database built from schema.sql.

const { test, describe, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const { createTestDb } = require("./helpers/db");

const testDb = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: testDb };

const auth = require("../middleware/auth");
const credentialModel = require("../models/credential.model");
const { hashInviteToken } = require("../routes/passkey");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/passkey", require("../routes/passkey"));
  app.use("/editors", require("../routes/editors"));
  const started = await createTestServer(app);
  server = started.server;
  baseUrl = `http://127.0.0.1:${started.port}`;
});

after(() => closeTestServer(server));

beforeEach(() => {
  testDb.exec("DELETE FROM credentials; DELETE FROM editor_invites;");
  auth.clearSessions();
});

async function call(method, path, { as, token, body } = {}) {
  const headers = { "content-type": "application/json" };
  const session = token ?? (as && auth.createSession(as));
  if (session) headers.cookie = `${auth.SESSION_COOKIE}=${session}`;
  const res = await fetch(baseUrl + path, { method, headers, body: body && JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const addPasskey = (handle, id) =>
  credentialModel.create({ credential_id: id, public_key: "PEM", user_handle: handle, sign_count: 0 });

const invite = (handle) => call("POST", "/editors/invites", { as: "admin", body: { handle } });

/** The body that a browser sends to /passkey/invite/verify. */
async function registration(token, id) {
  const options = await call("POST", "/passkey/invite/options", { body: { token } });
  const clientData = { type: "webauthn.create", challenge: options.body.challenge };
  return {
    token,
    id,
    attemptId: options.body.attemptId,
    clientDataJSON: Buffer.from(JSON.stringify(clientData)).toString("base64url"),
    publicKeyPem: "PEM",
  };
}

describe("owner gate (TEST-7)", () => {
  const ROUTES = [
    ["GET", "/editors", 200],
    ["POST", "/editors/invites", 201, { handle: "sam" }],
    ["DELETE", "/editors/sam", 404],
    ["GET", "/passkey/credentials", 200],
    ["POST", "/passkey/credentials/add/options", 200],
    ["POST", "/passkey/credentials/add/verify", 400, {}],
    ["DELETE", "/passkey/credentials/999", 404],
  ];

  for (const [method, path, ownerStatus, body] of ROUTES) {
    test(`${method} ${path}: 401 signed out, 403 editor, ${ownerStatus} owner`, async () => {
      assert.equal((await call(method, path, { body })).status, 401);
      assert.equal((await call(method, path, { body, as: "sam" })).status, 403);
      assert.equal((await call(method, path, { body, as: "admin" })).status, ownerStatus);
    });
  }
});

describe("invites", () => {
  test("stores the hash of the token, never the token", async () => {
    const made = await invite("sam");
    const row = testDb.prepare("SELECT token_hash FROM editor_invites").get();
    assert.equal(row.token_hash, hashInviteToken(made.body.token));
    assert.notEqual(row.token_hash, made.body.token);
  });

  test("registers the editor under the invited handle, once", async () => {
    const { token } = (await invite("sam")).body;
    const body = await registration(token, "sam-key");
    assert.equal((await call("POST", "/passkey/invite/verify", { body })).status, 201);
    assert.equal(credentialModel.getByCredentialId("sam-key").user_handle, "sam");
    assert.equal((await call("POST", "/passkey/invite/options", { body: { token } })).status, 404);
    assert.equal((await call("POST", "/passkey/invite/verify", { body })).status, 404);
  });

  test("refuses an expired invite", async () => {
    const { token } = (await invite("sam")).body;
    testDb.prepare("UPDATE editor_invites SET expires_at = ?").run(new Date(0).toISOString());
    assert.equal((await call("POST", "/passkey/invite/options", { body: { token } })).status, 404);
  });

  test("a new invite for a handle replaces the old link", async () => {
    const first = (await invite("sam")).body.token;
    await invite("sam");
    assert.equal((await call("POST", "/passkey/invite/options", { body: { token: first } })).status, 404);
  });

  test("refuses the owner's handle, the agent's and a handle that has a passkey", async () => {
    addPasskey("sam", "sam-key");
    assert.equal((await invite("admin")).status, 409);
    assert.equal((await invite(auth.AGENT_HANDLE)).status, 409);
    assert.equal((await invite("sam")).status, 409);
  });
});

describe("removing a person", () => {
  test("deletes their passkeys and invite, and ends only their sessions", async () => {
    addPasskey("admin", "owner-key");
    addPasskey("sam", "sam-key");
    const owner = auth.createSession("admin");
    const editor = auth.createSession("sam");

    assert.equal((await call("DELETE", "/editors/sam", { token: owner })).status, 204);

    assert.equal(auth.getSession(editor), null);
    assert.ok(auth.getSession(owner));
    assert.equal(credentialModel.countByUserHandle("sam"), 0);
    assert.equal(credentialModel.countByUserHandle("admin"), 1);
  });

  test("never removes the owner", async () => {
    addPasskey("admin", "owner-key");
    assert.equal((await call("DELETE", "/editors/admin", { as: "admin" })).status, 409);
    assert.equal(credentialModel.countByUserHandle("admin"), 1);
  });

  test("lists editors without the owner", async () => {
    addPasskey("admin", "owner-key");
    addPasskey("sam", "sam-key");
    await invite("kim");
    const { body } = await call("GET", "/editors", { as: "admin" });
    assert.deepEqual(body.editors.map((e) => e.handle), ["sam"]);
    assert.deepEqual(body.invites.map((i) => i.handle), ["kim"]);
  });
});

describe("sign-in offers every enrolled passkey", () => {
  test("login/options lists the owner's and an editor's credentials", async () => {
    addPasskey("admin", "owner-key");
    addPasskey("sam", "sam-key");
    const { body } = await call("POST", "/passkey/login/options", { body: {} });
    assert.deepEqual(body.allowCredentials.map((c) => c.id).sort(), ["owner-key", "sam-key"]);
  });
});

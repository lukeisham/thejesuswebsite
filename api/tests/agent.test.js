// The commands of scripts/agent.js against the real routes on a test server.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createTestDb } = require("./helpers/db");

const db = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: db };

const { main } = require("../scripts/agent");
const { recordTried, allowTried } = require("../models/agent-network.model");
recordTried(4, "127.0.0.1");
allowTried("127.0.0.1");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "agent-test-"));
const file = (name, content) => {
  fs.writeFileSync(path.join(folder, name), content);
  return path.join(folder, name);
};
let server;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/evidence", require("../routes/evidence"));
  app.use("/publish", require("../routes/publish"));
  const started = await createTestServer(app);
  server = started.server;
  process.env.AGENT_KEY = "invented-test-key-0123456789abcdef";
  process.env.AGENT_BASE_URL = `http://127.0.0.1:${started.port}`;
});

after(async () => {
  delete process.env.AGENT_KEY;
  delete process.env.AGENT_BASE_URL;
  fs.rmSync(folder, { recursive: true, force: true });
  await closeTestServer(server);
});

/** Run one command and return what it printed, parsed. */
async function run(t, ...argv) {
  const log = t.mock.method(console, "log", () => {});
  assert.equal(await main(argv), 0);
  const output = JSON.parse(log.mock.calls.at(-1).arguments[0]);
  log.mock.restore();
  return output;
}

const stored = (id) => db.prepare("SELECT description_plain, published_draft FROM evidence WHERE id = ?").get(id);

test("create, text, publish and unpublish change the record", async (t) => {
  const { id } = await run(t, "create", "evidence", file("new.json", '{"title":"Invented","slug":"invented"}'));
  await run(t, "text", "evidence", String(id), "description", file("a.txt", "Invented words."));
  assert.equal(stored(id).description_plain, "Invented words.");
  await run(t, "publish", "evidence", String(id));
  assert.equal(stored(id).published_draft, 1);
  await run(t, "unpublish", "evidence", String(id));
  assert.equal(stored(id).published_draft, 0);
});

test("text refuses to erase formatting", async (t) => {
  const bold = { version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "Bold", marks: [{ type: "bold" }] }] }] };
  const record = { title: "Rich", slug: "rich", description: bold };
  const { id } = await run(t, "create", "evidence", file("rich.json", JSON.stringify(record)));
  await assert.rejects(main(["text", "evidence", String(id), "description", file("b.txt", "Plain.")]), /would erase/);
  assert.equal(stored(id).description_plain, "Bold");
});

test("a wrong command shows the usage and sends nothing", async (t) => {
  t.mock.method(console, "error", () => {});
  assert.equal(await main(["delete", "evidence", "1"]), 2);
});

test("the key is not sent without https", async (t) => {
  const local = process.env.AGENT_BASE_URL;
  t.after(() => { process.env.AGENT_BASE_URL = local; });
  const sent = t.mock.method(globalThis, "fetch");
  process.env.AGENT_BASE_URL = "http://example.invalid";
  await assert.rejects(main(["list", "evidence"]), /not https/);
  assert.equal(sent.mock.callCount(), 0);
});

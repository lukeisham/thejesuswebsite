// The contents-page cards: the auth gate of routes/page-cards.js and the HTML
// that services/page-card-writer.js writes. The writer reads the committed pages,
// and each write is kept in memory, so frontend/ is never touched.

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const fs = require("fs");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

function fake(id, exports) {
  const file = require.resolve(id);
  Module._cache[file] = { id: file, filename: file, loaded: true, exports };
}

const files = {};
fake("../config", createTestDb());
fake("../lib/io-guard", {
  safeReadFile: (file) => ({ ok: true, data: files[file] ?? fs.readFileSync(file, "utf8") }),
  safeWriteFile: (file, data) => {
    files[file] = data;
    return { ok: true };
  },
});
fake("../services/edge-purge", { purgePages: () => {} });

const requireAuth = require("../middleware/auth");
const pageCards = require("../routes/page-cards");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const PROPHECIES = "/collections/old-testament-prophecies.html";
const written = (name) => Object.entries(files).find(([file]) => file.endsWith(name))?.[1];

describe("page cards", () => {
  let server;
  let base;
  let cookie;

  before(async () => {
    const app = express();
    app.use(express.json());
    app.use("/page-cards", pageCards);
    const started = await createTestServer(app);
    server = started.server;
    base = `http://127.0.0.1:${started.port}/page-cards`;
    cookie = `${requireAuth.SESSION_COOKIE}=${requireAuth.createSession("tester")}`;
  });

  after(async () => {
    requireAuth.clearSessions();
    await closeTestServer(server);
  });

  const put = (body, headers = { cookie }) =>
    fetch(base, { method: "PUT", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const read = async () => (await fetch(`${base}/admin`, { headers: { cookie } })).json();
  const cardAt = async (url) => (await read()).flatMap((page) => page.cards).find((card) => card.url === url);

  test("the read and the save are refused without a session", async () => {
    assert.equal((await fetch(`${base}/admin`)).status, 401);
    assert.equal((await put({}, {})).status, 401);
  });

  test("a session reads the cards of each contents page as plain text", async () => {
    const pages = await read();
    assert.deepEqual(pages.map((page) => page.key), ["resources", "debate", "collections"]);
    assert.ok(pages.every((page) => page.cards.length > 0));
    assert.equal((await cardAt("/resources/sermons-and-sayings.html")).title, "Sermons & Sayings");
    assert.match((await cardAt(PROPHECIES)).description, /^\{count\} Old Testament/);
  });

  test("a save rewords one card, escapes it and keeps the live number", async () => {
    const response = await put({ url: PROPHECIES, title: "Verses <here>", description: "All {count} verses quoted." });
    assert.equal(response.status, 200);
    const page = written("index.html");
    assert.match(page, /<h3 class="card-title">Verses &lt;here&gt;<\/h3>/);
    assert.match(page, /All <span id="prophecies-count"><\/span>verses quoted\./);
    assert.match(page, /Rembrandt: paintings, etchings and drawings/);
    assert.deepEqual(await cardAt(PROPHECIES), { url: PROPHECIES, title: "Verses <here>", description: "All {count} verses quoted." });
  });

  test("a blank title and an unknown card are refused", async () => {
    assert.equal((await put({ url: PROPHECIES, title: "  ", description: "x" })).status, 400);
    assert.equal((await put({ url: "/nowhere", title: "x", description: "x" })).status, 404);
  });
});

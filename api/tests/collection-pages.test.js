// The hand-written collection pages: the auth gate of routes/collection-pages.js
// and what services/collection-page-writer.js writes. File reads and writes are
// faked, so frontend/ is never changed.

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

function fake(id, exports) {
  const file = require.resolve(id);
  Module._cache[file] = { id: file, filename: file, loaded: true, exports };
}

const FOLDER = path.join(__dirname, "..", "..", "frontend", "collections");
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
const collectionPages = require("../routes/collection-pages");
const model = require("../models/collection-page.model");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const written = (name) => files[path.join(FOLDER, name)];
const documentOf = (text) => ({ version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text }] }] });

describe("collection pages", () => {
  let server;
  let base;
  let cookie;

  before(async () => {
    const app = express();
    app.use(express.json());
    app.use("/collection-pages", collectionPages);
    const started = await createTestServer(app);
    server = started.server;
    base = `http://127.0.0.1:${started.port}/collection-pages`;
    cookie = `${requireAuth.SESSION_COOKIE}=${requireAuth.createSession("tester")}`;
  });

  after(async () => {
    requireAuth.clearSessions();
    await closeTestServer(server);
  });

  const put = (key, body, headers = { cookie }) =>
    fetch(`${base}/${key}`, { method: "PUT", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

  test("the read and the save refuse a visitor", async () => {
    assert.equal((await fetch(`${base}/admin/rembrandt`)).status, 401);
    assert.equal((await put("rembrandt", { heading: "x" }, {})).status, 401);
    assert.equal((await fetch(`${base}/admin/rembrandt`, { headers: { cookie } })).status, 200);
  });

  test("each page has seeded words", () => {
    for (const key of model.PAGE_KEYS) assert.ok(model.get(key)?.above, key);
  });

  test("a save writes the heading, the text around the list and the count", async () => {
    const response = await put("old-testament-prophecies", { heading: "New & heading", above: documentOf("{count}verses"), below: documentOf("After the list") });
    assert.equal(response.status, 200);
    const page = written("old-testament-prophecies.html");
    assert.match(page, /<h1>New &amp; heading<\/h1>/);
    assert.match(page, /<h2>New &amp; heading<\/h2>/);
    assert.match(page, /<span id="collection-count"><\/span>verses/);
    assert.match(page, /<section class="collections-after"><p>After the list<\/p><\/section>/);
    assert.match(page, /id="collection-list"/);
  });

  test("a save of the slides changes the page and the PowerPoint file", async () => {
    const slides = JSON.parse(model.get("rembrandt").slides);
    slides[0].title = "A <new> title";
    assert.equal((await put("rembrandt", { slides })).status, 200);
    assert.match(written("rembrandt.html"), /class="slide__title">A &lt;new&gt; title</);
    assert.equal(written("rembrandt.pptx").subarray(0, 2).toString(), "PK");
  });

  test("a slide with no title and an empty text above are refused", async () => {
    const slides = JSON.parse(model.get("rembrandt").slides);
    slides[0].title = " ";
    assert.equal((await put("rembrandt", { slides })).status, 400);
    assert.equal((await put("rembrandt", { above: "" })).status, 400);
  });
});

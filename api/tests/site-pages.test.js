// The Home and About pages: the auth gate of routes/site-pages.js and the HTML
// that services/site-page-writer.js writes. File reads and writes are faked, so
// frontend/ is never touched.

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

function fake(id, exports) {
  const file = require.resolve(id);
  Module._cache[file] = { id: file, filename: file, loaded: true, exports };
}

const files = {};
fake("../config", createTestDb());
fake("../lib/io-guard", {
  safeReadFile: (file) => ({
    ok: true,
    data: files[file] ?? "<head><!-- HERO-PRELOAD:START -->\nold\n<!-- HERO-PRELOAD:END --></head><main><!-- PAGE:START -->\nold\n<!-- PAGE:END --></main>",
  }),
  safeWriteFile: (file, data) => {
    files[file] = data;
    return { ok: true };
  },
});
fake("../services/edge-purge", { purgePages: () => {} });

const requireAuth = require("../middleware/auth");
const sitePages = require("../routes/site-pages");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const written = (name) => Object.entries(files).find(([file]) => file.endsWith(name))?.[1];
const paragraph = (text) => ({ type: "paragraph", content: [{ type: "text", text }] });
const heading = (text) => ({ type: "heading", level: 1, content: [{ type: "text", text }] });
const documentOf = (...blocks) => ({ version: 1, blocks });

describe("site pages", () => {
  let server;
  let base;
  let cookie;

  before(async () => {
    const app = express();
    app.use(express.json());
    app.use("/site-pages", sitePages);
    const started = await createTestServer(app);
    server = started.server;
    base = `http://127.0.0.1:${started.port}/site-pages`;
    cookie = `${requireAuth.SESSION_COOKIE}=${requireAuth.createSession("tester")}`;
  });

  after(async () => {
    requireAuth.clearSessions();
    await closeTestServer(server);
  });

  const put = (key, body, headers = { cookie }) =>
    fetch(`${base}/${key}`, { method: "PUT", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

  test("the read and the save are refused without a session", async () => {
    assert.equal((await fetch(`${base}/admin/about`)).status, 401);
    assert.equal((await put("about", {}, {})).status, 401);
  });

  test("a session reads the seeded text", async () => {
    const response = await fetch(`${base}/admin/about`, { headers: { cookie } });
    assert.equal(response.status, 200);
    assert.match((await response.json()).page_content, /Methodology/);
  });

  test("a save writes the About sections, their contents list and the AI data", async () => {
    const response = await put("about", {
      page_content: documentOf(heading("About"), paragraph("Opening <b>"), heading("Map Sources & Copyright"), paragraph("Credits")),
      ai_uses: "search",
    });
    assert.equal(response.status, 200);
    const page = written("about.html");
    assert.match(page, /<h2 class="about-title">About<\/h2>/);
    assert.match(page, /Opening &lt;b&gt;/);
    assert.match(page, /<a href="#map-sources">Map Sources &amp; Copyright<\/a>/);
    assert.match(page, /<section class="about-section" id="map-sources">/);
    assert.match(page, /data-ai-uses="search"/);
    assert.doesNotMatch(page, /\nold\n<!-- PAGE:END/);
  });

  test("the paragraph with the bitcoin address is in the About page but hidden", async () => {
    const address = `bc1q${"x".repeat(38)}`;
    await put("about", { page_content: documentOf(heading("About"), heading("Give"), paragraph("Shown"), paragraph(`Send to ${address}`)) });
    assert.match(written("about.html"), new RegExp(`<p>Shown</p><p hidden>Send to ${address}</p>`));
  });

  test("the About AI line sits under the AI paragraph, else its holder is hidden", async () => {
    await put("about", { page_content: documentOf(heading("About"), heading("Method"), paragraph("AI assistance: some"), paragraph("After")) });
    assert.match(written("about.html"), /AI assistance: some<\/p><div class="ai-key" id="ai-declaration"[^>]*><\/div><p>After/);
    await put("about", { page_content: documentOf(heading("About"), heading("Method"), paragraph("A.I. declaration: some"), paragraph("After")) });
    assert.match(written("about.html"), /A\.I\. declaration: some<\/p><div class="ai-key" id="ai-declaration"[^>]*><\/div><p>After/);
    await put("about", { page_content: documentOf(heading("About"), heading("Method"), paragraph("After")) });
    assert.match(written("about.html"), /id="ai-declaration" hidden/);
  });

  test("a save writes the Home title, tagline and hero preload", async () => {
    const hero = { type: "figure", src: "/assets/images/jesus_walking_on_water.jpg", alt: "Sea", size: "1024x572" };
    assert.equal((await put("home", { page_content: documentOf(hero, heading("Title"), paragraph("Tagline"), paragraph("Body")) })).status, 200);
    const page = written("index.html");
    assert.match(page, /<h2 class="home-title">Title<\/h2><p class="home-tagline">Tagline<\/p>/);
    assert.match(page, /width="1024" height="572"/);
    assert.match(page, /<link rel="preload"[^>]+jesus_walking_on_water-480\.avif 480w/);
  });

  test("a blank page and an unknown page are refused", async () => {
    assert.equal((await put("home", { page_content: "" })).status, 400);
    assert.equal((await put("contact", { ai_uses: "" })).status, 404);
  });
});

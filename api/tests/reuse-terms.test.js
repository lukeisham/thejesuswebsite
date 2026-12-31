// Reuse terms tests: each public record says how to credit it, and nothing else changes shape.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { reuseTerms, PAGE_PREFIXES } = require("../middleware/reuse-terms");
const { CONTENT_TYPES } = require("../scripts/generate-sitemap");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

function createApp() {
  const app = express();
  app.use(reuseTerms);
  app.get("/evidence", (req, res) => res.json([{ slug: "invented" }]));
  app.get("/evidence/categories", (req, res) => res.json(["event"]));
  app.get("/evidence/gone", (req, res) => res.status(404).json({ error: { code: "X" } }));
  app.get("/evidence/admin/:id", (req, res) => res.json({ slug: "draft" }));
  app.get("/:type/:slug", (req, res) => res.json({ slug: req.params.slug }));
  app.put("/evidence/:id", (req, res) => res.json({ slug: "saved" }));
  return app;
}

async function request(path, method = "GET") {
  const { server, port } = await createTestServer(createApp());
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, { method });
    return { link: res.headers.get("link"), body: await res.json() };
  } finally {
    await closeTestServer(server);
  }
}

describe("reuseTerms", () => {
  test("a single record names its page, credit line and license", async () => {
    const { body, link } = await request("/essays/invented");
    assert.equal(body.reuse.page_url, "https://thejesuswebsite.org/contextual-essays/invented");
    assert.equal(body.reuse.credit, `The Jesus Website, ${body.reuse.page_url}`);
    assert.equal(body.reuse.license, "CC BY-NC 4.0");
    assert.match(link, /llms\.txt>; rel="terms-of-service"/);
  });

  test("a list keeps its shape and carries the header", async () => {
    const { body, link } = await request("/evidence");
    assert.deepEqual(body, [{ slug: "invented" }]);
    assert.match(link, /terms-of-service/);
  });

  test("errors, category lists, admin reads and saves get no terms", async () => {
    assert.deepEqual((await request("/evidence/categories")).body, ["event"]);
    for (const [path, method] of [["/evidence/gone"], ["/evidence/admin/1"], ["/evidence/1", "PUT"], ["/other/invented"]]) {
      assert.equal((await request(path, method)).body.reuse, undefined, path);
    }
  });

  test("the page folders equal the sitemap's", () => {
    assert.ok(CONTENT_TYPES.length > 0);
    assert.deepEqual(
      Object.values(PAGE_PREFIXES).sort(),
      CONTENT_TYPES.map(({ urlPrefix }) => urlPrefix).sort(),
      "api/middleware/reuse-terms.js and api/scripts/generate-sitemap.js differ. Rule: setup/ARCHITECTURE/server-core.md, row 11.",
    );
  });
});

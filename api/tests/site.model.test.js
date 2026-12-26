const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");

const db = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: db };
const siteModel = require("../models/site.model");
// The tests give their rows fixed ids, which the map label seed also takes.
db.exec("DELETE FROM identifiers");

describe("site.model", () => {
  test("creates a site with its identifiers and publishes it", () => {
    db.exec("INSERT INTO identifiers (id, title, published_draft) VALUES (1, 'Invented', 1), (2, 'Draft', 0)");
    const site = siteModel.create({ title: "Invented", slug: "invented", identifier_ids: [1, 2] });
    assert.equal(site.identifiers.length, 2);
    assert.equal(siteModel.getBySlug("invented"), undefined);
    siteModel.update(site.id, { published_draft: 1 });
    assert.deepEqual(siteModel.getBySlug("invented").identifiers.map((i) => i.id), [1]);
    assert.equal(siteModel.getAllPublished().length, 1);
  });

  test("deleting the linked place record keeps the site", () => {
    db.exec("INSERT INTO evidence (id, title, slug, gospel_category) VALUES (1, 'Invented town', 'invented-town', 'places')");
    const site = siteModel.create({ title: "Kept", slug: "kept", evidence_id: 1 });
    db.exec("DELETE FROM evidence WHERE id = 1");
    assert.equal(siteModel.getById(site.id).evidence_id, null);
  });

  test("the public list carries published numbers only", () => {
    db.exec("INSERT INTO identifiers (id, iaa_number, published_draft) VALUES (10, '0/1', 1), (11, '0/2', 0)");
    siteModel.create({ title: "Numbered", slug: "numbered", country: "Israel", website_url: "https://example.org", identifier_ids: [10, 11], published_draft: 1 });
    const listed = siteModel.getAllPublished({ page: 1, limit: 50 }).items.find((s) => s.slug === "numbered");
    assert.equal(listed.country, "Israel");
    assert.equal(listed.website_url, "https://example.org");
    assert.deepEqual(listed.identifiers.map((i) => i.iaa_number), ["0/1"]);
  });
});

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");

const db = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: db };
const siteModel = require("../models/site.model");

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
});

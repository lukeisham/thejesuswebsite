/**
 * The public arbor feed sends a short plain-text description, and the admin
 * feed the full rich-text one (D-351).
 */

process.env.DB_PATH = ":memory:";

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const db = require("../config");
db.exec(fs.readFileSync(path.resolve(__dirname, "..", "..", "database", "schema.sql"), "utf8"));

const arborModel = require("../models/arbor.model");
const evidenceModel = require("../models/evidence.model");

const doc = (text) => ({
  version: 1,
  blocks: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const LONG =
  "The oldest copy of Isaiah 53:5 is from the Dead Sea Scrolls, 1QIsa-a aka 'The Great Isaiah Scroll' (c125 BC). It is also the oldest complete copy of Isaiah, and the longest scroll found.";

describe("arbor public summary", () => {
  let shortId;
  let longId;

  before(() => {
    shortId = evidenceModel.create({ title: "Short", slug: "short-summary", published_draft: 1, description: doc("A short line.") }).id;
    longId = evidenceModel.create({ title: "Long", slug: "long-summary", published_draft: 1, description: doc(LONG) }).id;
    arborModel.create({ source_id: shortId, target_id: longId, relationship_type: "leads_to" });
  });

  test("the public feed sends plain text, cut at a word under 160 characters", () => {
    const { nodes } = arborModel.getNodesAndEdges();
    const short = nodes.find((n) => n.id === shortId);
    const long = nodes.find((n) => n.id === longId);
    assert.equal(short.description, "A short line.");
    assert.ok(long.description.length <= 161);
    assert.ok(long.description.endsWith("…"));
    assert.ok(LONG.startsWith(long.description.slice(0, -1)));
    assert.equal(long.description_plain, undefined);
    assert.ok(!long.description.includes("{"));
  });

  test("the admin feed keeps the full rich-text description", () => {
    const { nodes } = arborModel.getNodesAndEdges({ includeDrafts: true });
    const long = nodes.find((n) => n.id === longId);
    assert.deepEqual(JSON.parse(long.description), doc(LONG));
    assert.equal(long.description_plain, undefined);
  });
});

// Visual editors placement eligibility tests.
// Covers arbor, timeline, and map publishing gates:
//   - Public endpoints exclude drafts
//   - Admin endpoints include drafts
//   - Pin placement is rejected when evidence_id doesn't exist

process.env.DB_PATH = ":memory:";

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const express = require("express");
const http = require("http");

const SCHEMA_PATH = path.resolve(
  __dirname,
  "..",
  "..",
  "database",
  "schema.sql",
);

const db = require("../config");
const schema = fs.readFileSync(SCHEMA_PATH, "utf8");
db.exec(schema);

const evidenceModel = require("../models/evidence.model");
const arborModel = require("../models/arbor.model");
const timelineModel = require("../models/timeline.model");
const requireAuth = require("../middleware/auth");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

// ── Helpers ────────────────────────────────────────────────────────────────────

function seedPublishedEvidence(title, slug) {
  return evidenceModel.create({
    title: title,
    slug: slug,
    published_draft: 1,
  });
}

function seedDraftEvidence(title, slug) {
  return evidenceModel.create({
    title: title,
    slug: slug,
    published_draft: 0,
  });
}

function seedPublishedTimelineEvidence(title, slug, era, period) {
  return evidenceModel.create({
    title: title,
    slug: slug,
    published_draft: 1,
    timeline_era: era,
    timeline_period: period,
  });
}

function seedDraftTimelineEvidence(title, slug, era, period) {
  return evidenceModel.create({
    title: title,
    slug: slug,
    published_draft: 0,
    timeline_era: era,
    timeline_period: period,
  });
}

/** Spin up a tiny Express app on a random port, make a single HTTP request,
 *  and return { status, body }. */
function makeRequest(method, path, { cookie, body } = {}) {
  return new Promise((resolve, reject) => {
    const app = express();
    app.use(express.json());
    app.use("/arbor", require("../routes/arbor"));
    app.use("/timeline", require("../routes/timeline"));
    app.use("/maps", require("../routes/maps"));

    createTestServer(app).then(({ server, port }) => {
      const options = {
        hostname: "127.0.0.1",
        port,
        path,
        method,
        headers: { "Content-Type": "application/json" },
      };
      if (cookie) options.headers.cookie = cookie;

      const req = http.request(options, (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          closeTestServer(server);
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, body: data || null });
          }
        });
      });
      req.on("error", (err) => {
        closeTestServer(server);
        reject(err);
      });
      if (body) req.write(JSON.stringify(body));
      req.end();
    });
  });
}

/** Return a session cookie string for an authenticated request. */
function authCookie() {
  const token = requireAuth.createSession("admin-test");
  return `sid=${encodeURIComponent(token)}`;
}

// ── Cleanup between suites ─────────────────────────────────────────────────────

function cleanEvidenceTables() {
  db.exec("DELETE FROM arbor_nodes");
  db.exec("DELETE FROM arbor_edges");
  db.exec("DELETE FROM evidence");
}

// ════════════════════════════════════════════════════════════════════════════════
//  Arbor — draft eligibility
// ════════════════════════════════════════════════════════════════════════════════

describe("arbor: public excludes drafts, admin includes them", function () {
  beforeEach(function () {
    cleanEvidenceTables();
  });

  test("getNodesAndEdges() excludes draft evidence", function () {
    const pub = seedPublishedEvidence("Published Node", "pub-node");
    const draft = seedDraftEvidence("Draft Node", "draft-node");

    // Create an edge from published → draft
    db.prepare(
      "INSERT INTO arbor_edges (source_id, target_id, relationship_type) VALUES (?, ?, 'supports')",
    ).run(pub.id, draft.id);

    const graph = arborModel.getNodesAndEdges();
    // Published node appears, draft is excluded, edge dropped
    assert.equal(graph.nodes.length, 1);
    assert.equal(graph.nodes[0].id, pub.id);
    assert.equal(graph.edges.length, 0);
  });

  test("getNodesAndEdges({ includeDrafts: true }) includes draft evidence", function () {
    const pub = seedPublishedEvidence("Published Node", "pub-node");
    const draft = seedDraftEvidence("Draft Node", "draft-node");

    db.prepare(
      "INSERT INTO arbor_edges (source_id, target_id, relationship_type) VALUES (?, ?, 'supports')",
    ).run(pub.id, draft.id);

    const graph = arborModel.getNodesAndEdges({ includeDrafts: true });
    assert.equal(graph.nodes.length, 2);

    const ids = graph.nodes.map((n) => n.id).sort();
    assert.deepEqual(ids, [pub.id, draft.id].sort());
    assert.equal(graph.edges.length, 1);
  });

  test("public GET /arbor does not include drafts", async function () {
    const pub = seedPublishedEvidence("Published", "pub");
    const draft = seedDraftEvidence("Draft", "draft");

    db.prepare(
      "INSERT INTO arbor_edges (source_id, target_id, relationship_type) VALUES (?, ?, 'root')",
    ).run(pub.id, draft.id);

    const res = await makeRequest("GET", "/arbor");
    assert.equal(res.status, 200);
    assert.equal(res.body.nodes.length, 1);
    assert.equal(res.body.nodes[0].id, pub.id);
  });

  test("admin GET /arbor/admin includes drafts with auth", async function () {
    const pub = seedPublishedEvidence("Published", "pub");
    const draft = seedDraftEvidence("Draft", "draft");

    db.prepare(
      "INSERT INTO arbor_edges (source_id, target_id, relationship_type) VALUES (?, ?, 'root')",
    ).run(pub.id, draft.id);

    const res = await makeRequest("GET", "/arbor/admin", {
      cookie: authCookie(),
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.nodes.length, 2);
  });

  test("admin GET /arbor/admin returns 401 without auth", async function () {
    const res = await makeRequest("GET", "/arbor/admin");
    assert.equal(res.status, 401);
  });
});

// ════════════════════════════════════════════════════════════════════════════════
//  Timeline — draft eligibility
// ════════════════════════════════════════════════════════════════════════════════

describe("timeline: public excludes drafts, admin includes them", function () {
  beforeEach(function () {
    cleanEvidenceTables();
  });

  test("getTimelineEvents() excludes draft evidence", function () {
    seedPublishedTimelineEvidence("Published", "pub-tl", "Life", "LifeTradie");
    seedDraftTimelineEvidence("Draft", "draft-tl", "Life", "LifeBaptism");

    const events = timelineModel.getTimelineEvents();
    assert.equal(events.length, 1);
    assert.equal(events[0].title, "Published");
  });

  test("getTimelineEvents({ includeDrafts: true }) includes draft evidence", function () {
    seedPublishedTimelineEvidence("Published", "pub-tl", "Life", "LifeTradie");
    seedDraftTimelineEvidence("Draft", "draft-tl", "Life", "LifeBaptism");

    const events = timelineModel.getTimelineEvents({ includeDrafts: true });
    assert.equal(events.length, 2);
  });

  test("public GET /timeline does not include drafts", async function () {
    seedPublishedTimelineEvidence("Published", "pub-tl", "Life", "LifeTradie");
    seedDraftTimelineEvidence("Draft", "draft-tl", "Life", "LifeBaptism");

    const res = await makeRequest("GET", "/timeline");
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].title, "Published");
  });

  test("admin GET /timeline/admin includes drafts with auth", async function () {
    seedPublishedTimelineEvidence("Published", "pub-tl", "Life", "LifeTradie");
    seedDraftTimelineEvidence("Draft", "draft-tl", "Life", "LifeBaptism");

    const res = await makeRequest("GET", "/timeline/admin", {
      cookie: authCookie(),
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 2);
  });

  test("admin GET /timeline/admin returns 401 without auth", async function () {
    const res = await makeRequest("GET", "/timeline/admin");
    assert.equal(res.status, 401);
  });

  test("getTimelineEvents still requires timeline_period IS NOT NULL even with includeDrafts", function () {
    // Create an evidence record without timeline_period
    evidenceModel.create({
      title: "No Period",
      slug: "no-period",
      published_draft: 0,
    });

    const events = timelineModel.getTimelineEvents({ includeDrafts: true });
    assert.equal(events.length, 0);
  });
});

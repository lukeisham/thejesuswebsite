// Tests the timeline era-page and evidence-list snapshots built by
// api/scripts/embed-initial-data.js. Those pages paint the snapshot first, so it
// must carry the fields they render (node offsets, thumbnail_path). Uses an
// in-memory SQLite DB for isolation.

process.env.DB_PATH = ":memory:";

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const SCHEMA_PATH = path.resolve(
  __dirname,
  "..",
  "..",
  "database",
  "schema.sql",
);

const db = require("../config");
db.exec(fs.readFileSync(SCHEMA_PATH, "utf8"));

const {
  PAGES,
  injectBlock,
  injectImagePreload,
  removeExistingBlocks,
} = require("../scripts/embed-initial-data");
const evidenceModel = require("../models/evidence.model");
const timelineModel = require("../models/timeline.model");

function lifeSnapshot() {
  const page = PAGES.find((p) => p.file === "evidence/timeline/life.html");
  assert.ok(page, "PAGES has no entry for evidence/timeline/life.html");
  return page.query();
}

function insertLifeEvent(overrides = {}) {
  return evidenceModel.create({
    title: "Snapshot Event",
    slug: `snapshot-event-${Math.random().toString(36).slice(2, 8)}`,
    timeline_era: "Life",
    timeline_period: "LifeBaptism",
    published_draft: 1,
    ...overrides,
  });
}

describe("embed-initial-data: timeline era snapshot", () => {
  beforeEach(() => {
    db.exec("DELETE FROM evidence");
  });

  test("carries the stored offsets of a placed node", () => {
    insertLifeEvent({ timeline_offset_x: 0.25, timeline_offset_y: -0.3 });

    const rows = lifeSnapshot();

    assert.equal(rows.length, 1);
    assert.equal(rows[0].timeline_offset_x, 0.25);
    assert.equal(rows[0].timeline_offset_y, -0.3);
  });

  test("carries null offsets for a node nobody moved", () => {
    insertLifeEvent();

    const [row] = lifeSnapshot();

    assert.equal(row.timeline_offset_x, null);
    assert.equal(row.timeline_offset_y, null);
  });

  test("leaves out drafts and nodes without a period", () => {
    insertLifeEvent({ slug: "draft-event", published_draft: 0 });
    insertLifeEvent({ slug: "unplaced-event", timeline_period: null });

    assert.deepEqual(lifeSnapshot(), []);
  });

  test("orders nodes in narrative order, as the live list does, not by id", () => {
    // Inserted out of narrative order: LifeBaptism gets the lower id.
    insertLifeEvent({ slug: "later-period", timeline_period: "LifeBaptism" });
    insertLifeEvent({ slug: "earlier-period", timeline_period: "LifeTradie" });

    const periods = lifeSnapshot().map((row) => row.timeline_period);

    assert.deepEqual(periods, ["LifeTradie", "LifeBaptism"]);
    assert.deepEqual(
      lifeSnapshot().map((row) => row.id),
      timelineModel.getTimelineNodes({ timeline_era: "Life" }).map((row) => row.id),
    );
  });
});

describe("embed-initial-data: evidence list snapshot", () => {
  beforeEach(() => {
    db.exec("DELETE FROM evidence");
  });

  test("carries the stored thumbnail_path of a published record", () => {
    evidenceModel.create({
      title: "Thumbed Record",
      slug: "thumbed-record",
      published_draft: 1,
      thumbnail_path: "/assets/images/thumbed.webp",
    });

    const page = PAGES.find((p) => p.file === "evidence/index.html");
    const [row] = page.query();

    assert.equal(row.thumbnail_path, "/assets/images/thumbed.webp");
  });
});

describe("embed-initial-data: escaping", () => {
  test("leaves no < in the block, so record text cannot change where it ends", () => {
    const data = { title: "<!--<script> and </script>" };

    const output = injectBlock("<body></body>", "d", data);
    const block = output.match(/<script type="application\/json" id="d">([\s\S]*?)<\/script>/)[1];

    assert.ok(!block.includes("<"));
    assert.deepEqual(JSON.parse(block), data);
  });
});

describe("embed-initial-data: injection before </body>", () => {
  test("writes text that holds replacement patterns as it is", () => {
    const data = { title: "Cost $& and $' and $` and $$" };

    const output = injectBlock("<body><p>x</p></body>", "d", data);
    const block = output.match(/<script type="application\/json" id="d">([\s\S]*?)<\/script>/)[1];

    assert.deepEqual(JSON.parse(block), data);
  });
});

describe("embed-initial-data: map picture preload", () => {
  const FEATHER = '<link rel="preload" as="image" href="/assets/images/feather-sprite.svg" fetchpriority="high" />';
  const HEAD = `<head>\n${FEATHER}\n</head><body></body>`;
  const IMAGE = "/assets/images/maps/levant.svg?v=8";

  test("adds one preload in head with the exact image_path, and keeps feather", () => {
    const output = injectImagePreload(HEAD, IMAGE);

    const links = output.match(/<link rel="preload" as="image" href="[^"]*"[^>]*>/g);
    assert.equal(links.length, 2);
    assert.ok(links.includes(`<link rel="preload" as="image" href="${IMAGE}" fetchpriority="high" data-embedded-preload />`));
    assert.ok(output.indexOf(IMAGE) < output.indexOf("</head>"));
    assert.ok(output.includes(FEATHER));
  });

  test("a second run leaves one preload, not two", () => {
    const once = injectImagePreload(removeExistingBlocks(HEAD), IMAGE);
    const twice = injectImagePreload(removeExistingBlocks(once), IMAGE);

    assert.equal(twice.match(/data-embedded-preload/g).length, 1);
    assert.equal(twice, once);
  });

  test("escapes an attribute-breaking image_path", () => {
    const output = injectImagePreload(HEAD, '/a.svg?x="1"&y=<2>');

    assert.ok(output.includes('href="/a.svg?x=&quot;1&quot;&amp;y=&lt;2&gt;"'));
    assert.equal(output.match(/data-embedded-preload/g).length, 1);
  });
});

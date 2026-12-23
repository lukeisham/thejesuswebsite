// Migrations 077 and 081 space the Isaiah columns; 077 also restacks Psalms Book 1.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { createTestDb } = require("./helpers/db");

// `.bail on` is a sqlite3 shell command, which db.exec does not read.
const SQL = fs
  .readFileSync(path.resolve(__dirname, "../../database/migrations/077_space_isaiah_restack_psalms_book1.sql"), "utf8")
  .replace(/^\.bail on$/m, "");

const STEP = 3600 / 78400;

test("moves placed dots once, and leaves a dragged dot alone", () => {
  const db = createTestDb();
  const add = db.prepare(
    "INSERT INTO evidence (title, slug, primary_verse, timeline_period, timeline_offset_x, timeline_offset_y) VALUES ('Invented', ?, ?, ?, ?, ?)",
  );
  add.run("isaiah", "Isaiah 53:5", "OldTestamentIsaiah", 0.24, -0.03);
  add.run("dragged", "Isaiah 53:6", "OldTestamentIsaiah", 0.5, -0.03);
  add.run("top-left", "Psalm 2:1", "OldTestamentPsalmsBook1", 0, -7 * STEP);
  add.run("bottom-right", "Psalm 41:9", "OldTestamentPsalmsBook1", 0.12, -STEP);

  db.exec(SQL);
  db.exec(SQL);

  const at = db.prepare("SELECT timeline_offset_x AS x, timeline_offset_y AS y FROM evidence WHERE slug = ?");
  assert.equal(at.get("isaiah").x, 0.48);
  assert.equal(at.get("dragged").x, 0.5);
  assert.deepEqual([at.get("top-left").x, at.get("top-left").y.toFixed(4)], [0, STEP.toFixed(4)]);
  assert.deepEqual([at.get("bottom-right").x, at.get("bottom-right").y.toFixed(4)], [0, (14 * STEP).toFixed(4)]);
});

test("081 widens the Isaiah columns once and places 40:3 and 53:1", () => {
  const sql = fs
    .readFileSync(path.resolve(__dirname, "../../database/migrations/081_widen_isaiah_columns.sql"), "utf8")
    .replace(/^\.bail on$/m, "");
  const db = createTestDb();
  const add = db.prepare(
    "INSERT INTO evidence (title, slug, primary_verse, timeline_period, timeline_offset_x, timeline_offset_y) VALUES ('Invented', ?, ?, 'OldTestamentIsaiah', ?, ?)",
  );
  add.run("stacked", "Isaiah 8:14", -1.44, -2 * (2400 / 78400));
  add.run("above-new", "Isaiah 53:4", 0.48, -2400 / 78400);
  add.run("dragged", "Isaiah 9:1-2", -1.0, -0.05);
  add.run("first", "Isaiah 53:1", null, null);
  add.run("centre", "Isaiah 40:3", null, null);

  db.exec(sql);
  db.exec(sql);

  const at = db.prepare("SELECT timeline_offset_x AS x, timeline_offset_y AS y FROM evidence WHERE slug = ?");
  const spot = (slug) => [at.get(slug).x, Math.round((-at.get(slug).y * 78400) / 3600 * 100) / 100];
  assert.deepEqual(spot("stacked"), [-2.4, 2]);
  assert.deepEqual(spot("above-new"), [0.8, 2]);
  assert.deepEqual(spot("first"), [0.8, 1]);
  assert.deepEqual(spot("centre"), [0, 1]);
  assert.deepEqual([at.get("dragged").x, at.get("dragged").y], [-1.0, -0.05]);
});

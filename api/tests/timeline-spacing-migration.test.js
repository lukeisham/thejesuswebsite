// Migration 077 spreads the Isaiah columns and restacks Psalms Book 1.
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

// Migration 075 files each Psalms record under one of the five books, and puts
// the Isaiah records in one period, stacked by chapter.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { createTestDb } = require("./helpers/db");

// `.bail on` is a sqlite3 shell command, which db.exec does not read.
const SQL = fs
  .readFileSync(path.resolve(__dirname, "../../database/migrations/075_split_psalms_merge_isaiah.sql"), "utf8")
  .replace(/^\.bail on$/m, "");

/** A database whose timeline_period CHECK still names the two old periods. */
function oldDb(rows) {
  const db = createTestDb();
  // Added after 075, whose table copy refuses a column it does not name.
  db.exec("ALTER TABLE evidence DROP COLUMN people_group");
  db.exec("ALTER TABLE evidence DROP COLUMN event_group");
  db.exec("ALTER TABLE evidence DROP COLUMN ai_uses");
  db.exec("ALTER TABLE evidence DROP COLUMN ai_parts");
  db.exec("ALTER TABLE evidence DROP COLUMN is_god; ALTER TABLE evidence DROP COLUMN trinity_person");
  db.pragma("ignore_check_constraints = ON");
  const add = db.prepare(
    "INSERT INTO evidence (title, slug, primary_verse, timeline_period, timeline_offset_x) VALUES ('Invented', ?, ?, ?, 0.2)",
  );
  rows.forEach(([verse, period], i) => add.run(`row-${i}`, verse, period));
  db.pragma("ignore_check_constraints = OFF");
  return db;
}

test("each row moves to the book of its psalm and keeps its offset", () => {
  const early = "OldTestamentPsalmsEarly";
  const later = "OldTestamentPsalmsLater";
  const db = oldDb([
    ["Psalm 2:7", early],
    ["Psalm 45:6", later],
    ["psalms 89:3", later],
    ["Psalm 91:11", later],
    ["Psalm 110:1", later],
    ["Proverbs 8:22", later],
    ["Genesis 3:15", "OldTestamentLaw"],
  ]);
  db.exec(SQL);
  db.exec(SQL);
  const rows = db.prepare("SELECT timeline_period, timeline_offset_x FROM evidence ORDER BY id").all();
  assert.deepEqual(
    rows.map((r) => r.timeline_period.replace("OldTestament", "")),
    ["PsalmsBook1", "PsalmsBook2", "PsalmsBook3", "PsalmsBook4", "PsalmsBook5", "PsalmsBook5", "Law"],
  );
  assert.ok(rows.every((r) => r.timeline_offset_x === 0.2));
});

test("Isaiah rows join one period and stack by chapter above the spine, once", () => {
  const db = oldDb([
    ["Isaiah 53:5", "OldTestamentIsaiahLater"],
    ["Isaiah 8:1", "OldTestamentIsaiahEarly"],
    ["Isaiah 53:3", "OldTestamentIsaiahLater"],
  ]);
  db.exec(SQL);
  const read = () => db.prepare(
    "SELECT timeline_period p, round(timeline_offset_x, 3) x, round(timeline_offset_y, 4) y FROM evidence ORDER BY id",
  ).all();
  const p = "OldTestamentIsaiah";
  assert.deepEqual(read(), [
    { p, x: 0.06, y: -0.0612 },
    { p, x: -0.06, y: -0.0306 },
    { p, x: 0.06, y: -0.0306 },
  ]);
  db.exec("UPDATE evidence SET timeline_offset_x = 0.5");
  db.exec(SQL);
  assert.ok(read().every((r) => r.x === 0.5));
});

test("a column that the copy would lose stops the migration", () => {
  const db = oldDb([["Psalm 2:7", "OldTestamentPsalmsEarly"]]);
  db.exec("ALTER TABLE evidence ADD COLUMN extra TEXT");
  assert.throws(() => db.exec(SQL), /NOT NULL constraint failed: evidence_new\.title/);
});

// Smoke tests for database/migrations/072_add_map_labels.sql. The rows are
// invented apart from the names, which the migration matches to its points.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { createTestDb } = require("./helpers/db");

const SQL = fs.readFileSync(
  path.resolve(__dirname, "../../database/migrations/072_add_map_labels.sql"),
  "utf8",
);

/** A database as it is before the migration, holding the given Places rows. */
function oldDb(rows) {
  const db = createTestDb();
  db.exec("DROP TABLE map_label_identifiers; DROP TABLE map_labels; DROP TABLE place_pins;");
  // Migration 131 drops this column after 072 has run.
  db.exec("ALTER TABLE resources ADD COLUMN pleiades_number TEXT");
  const add = db.prepare(
    `INSERT INTO resources (list_key, resource_title, biblical_name, pleiades_number, map_keys, published_draft)
     VALUES ('places', ?, ?, ?, 'judea', ?)`,
  );
  for (const [title, bibleName, number, published] of rows) add.run(title, bibleName, number, published);
  return db;
}

const labels = (db) =>
  db.prepare("SELECT popular_name, bible_name, pleiades_number, map_keys FROM map_labels ORDER BY id").all();

test("copies the published Places rows once and deletes nothing", () => {
  const db = oldDb([
    ["Bethlehem", "Invented name", "1", 1],
    ["judea", "", null, 1],
    ["Unpublished invented row", null, null, 0],
  ]);
  const before = db.prepare("SELECT COUNT(*) AS n FROM resources").get().n;
  db.exec(SQL);
  db.exec(SQL);
  assert.deepEqual(labels(db), [
    { popular_name: "Bethlehem", bible_name: "Invented name", pleiades_number: "1", map_keys: "judea" },
    { popular_name: "judea", bible_name: null, pleiades_number: null, map_keys: "judea" },
  ]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM resources").get().n, before);
});

test("a row with no point stops the migration and copies nothing", () => {
  const db = oldDb([["Bethlehem", null, null, 1], ["Nowhere Invented", null, null, 1]]);
  assert.throws(() => db.exec(SQL), /NOT NULL constraint failed: map_labels\.lat/);
  assert.deepEqual(labels(db), []);
});

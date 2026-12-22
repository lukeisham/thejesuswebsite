// Smoke test for database/migrations/073_drop_map_pins.sql. The rows are
// invented.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { createTestDb } = require("./helpers/db");

const SQL = fs.readFileSync(
  path.resolve(__dirname, "../../database/migrations/073_drop_map_pins.sql"),
  "utf8",
);

test("drops map_pins and the Places rows, keeps the rest, and can run twice", () => {
  const db = createTestDb();
  db.exec("CREATE TABLE map_pins (id INTEGER PRIMARY KEY); CREATE INDEX idx_map_pins_id ON map_pins (id);");
  const add = db.prepare("INSERT INTO resources (list_key, resource_title, published_draft) VALUES (?, ?, ?)");
  add.run("places", "Invented place", 1);
  add.run("places", "Invented draft place", 0);
  add.run("people", "Invented person", 1);
  db.exec(SQL);
  db.exec(SQL);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE '%map_pins%'").get().n, 0);
  assert.deepEqual(db.prepare("SELECT resource_title FROM resources").all(), [{ resource_title: "Invented person" }]);
});

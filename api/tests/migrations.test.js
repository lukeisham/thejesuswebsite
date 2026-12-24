const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Database = require("better-sqlite3");
const { pendingMigrations, applyMigration, prepareDatabase } = require("../lib/migrations");

const folders = [];
afterEach(() => folders.splice(0).forEach((dir) => fs.rmSync(dir, { recursive: true })));

/** A folder of invented migrations, and a database that has recorded none. */
function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "migrations-"));
  folders.push(dir);
  for (const [name, sql] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), sql);
  const db = new Database(":memory:");
  db.exec("CREATE TABLE parent (id INTEGER PRIMARY KEY); CREATE TABLE child (parent_id INTEGER REFERENCES parent(id) ON DELETE CASCADE)");
  db.exec("INSERT INTO parent VALUES (1); INSERT INTO child VALUES (1)");
  prepareDatabase(db);
  return { dir, db };
}

const count = (db, table) => db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get();

test("pending files apply in order, are recorded, and are then no longer pending", () => {
  const { dir, db } = fixture({
    "201_b.sql": "INSERT INTO invented VALUES (1);",
    "200_a.sql": ".bail on\nBEGIN;\nCREATE TABLE invented (n);\nCOMMIT;",
    "001_x.sql": "not sql",
  });
  assert.deepEqual(pendingMigrations(db, dir), ["200_a.sql", "201_b.sql"]);
  for (const file of pendingMigrations(db, dir)) applyMigration(db, file, dir);
  assert.equal(count(db, "invented"), 1);
  assert.deepEqual(pendingMigrations(db, dir), []);
});

test("a file that fails halfway changes nothing and stays pending", () => {
  for (const sql of [
    "ALTER TABLE parent ADD COLUMN a; ALTER TABLE parent ADD COLUMN a;",
    "BEGIN;\nALTER TABLE parent ADD COLUMN a;\nCOMMIT;\nINSERT INTO missing VALUES (1);",
  ]) {
    const { dir, db } = fixture({ "200_a.sql": sql });
    assert.throws(() => applyMigration(db, "200_a.sql", dir), /200_a\.sql was not applied, and changed nothing/);
    assert.deepEqual(db.pragma("table_info(parent)").map((column) => column.name), ["id"]);
    assert.deepEqual(pendingMigrations(db, dir), ["200_a.sql"]);
  }
});

test("a file's own foreign key setting holds, and it is off without one", () => {
  const { dir, db } = fixture({
    "200_off.sql": "DELETE FROM parent; INSERT INTO parent VALUES (1);",
    "201_on.sql": "PRAGMA foreign_keys = ON;\nDELETE FROM parent;",
  });
  applyMigration(db, "200_off.sql", dir);
  assert.equal(count(db, "child"), 1);
  applyMigration(db, "201_on.sql", dir);
  assert.equal(count(db, "child"), 0);
});

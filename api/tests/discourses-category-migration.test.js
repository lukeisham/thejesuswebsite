// Migration 125 rebuilds the evidence table to allow the discourses category.
// The rebuild must keep every record, list row and trigger, and must end with
// the table that database/schema.sql builds (MIG-4).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");
const { applyMigration, prepareDatabase } = require("../lib/migrations");

const FILE = "125_add_discourses_category.sql";
const SCHEMA = fs.readFileSync(path.resolve(__dirname, "../../database/schema.sql"), "utf8");

/** A database as it was before 125: the CHECK does not name discourses. */
function oldDb() {
  const db = new Database(":memory:");
  db.exec(SCHEMA.replace("'discourses', ", ""));
  // Migration 128 adds event_group after 125, whose copy refuses extra columns.
  db.exec("ALTER TABLE evidence DROP COLUMN event_group");
  // Migration 139 adds ai_parts, likewise after 125.
  db.exec("ALTER TABLE evidence DROP COLUMN ai_parts");
  return db;
}

const insert = (db) =>
  db.prepare("INSERT INTO evidence (title, slug, gospel_category) VALUES ('Invented', 'invented', 'discourses')").run();

const count = (db, table) => db.prepare(`SELECT count(*) FROM ${table}`).pluck().get();

const shape = (db) =>
  db
    .prepare("SELECT type, name, sql FROM sqlite_master WHERE tbl_name = 'evidence' AND sql IS NOT NULL ORDER BY name")
    .all()
    .map((row) => [row.type, row.name, row.sql.replace(/--.*$/gm, "").replace(/IF NOT EXISTS|["\s]/g, "")]);

test("a discourse can be stored only after the migration, and nothing is lost", () => {
  const db = oldDb();
  assert.throws(() => insert(db), /CHECK constraint/);
  const before = [count(db, "evidence"), count(db, "resources")];

  applyMigration(db, FILE);

  assert.deepEqual([count(db, "evidence"), count(db, "resources")], before);
  insert(db);
  assert.equal(db.prepare("SELECT count(*) FROM evidence_fts WHERE evidence_fts MATCH 'Invented'").pluck().get(), 1);
});

test("the migrated table, indexes and triggers match a new database", () => {
  const migrated = oldDb();
  applyMigration(migrated, FILE);
  applyMigration(migrated, "128_add_event_groups.sql");
  // The 125 rebuild drops the slug trigger that 170 creates.
  applyMigration(migrated, "170_add_slug_redirects.sql");
  // 139 also alters pictures, which this database already holds with the column.
  migrated.exec("ALTER TABLE evidence ADD COLUMN ai_parts TEXT");
  const fresh = new Database(":memory:");
  prepareDatabase(fresh);
  assert.deepEqual(shape(migrated), shape(fresh));
  assert.deepEqual(migrated.pragma("foreign_key_check"), []);
});

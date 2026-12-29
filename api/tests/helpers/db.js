// Test database helper: creates an in-memory SQLite database from
// schema.sql. schema.sql is the full current schema, so no migrations are
// applied. deploy.sh treats a fresh database the same way. Migrations only
// upgrade an older database, and they run for real on the server at deploy.
// Every test suite gets a fresh copy via createTestDb() (JS-2: no shared state).
//
// Usage:
//   const { createTestDb } = require('./helpers/db');
//   const testDb = createTestDb();
//
// createSchemaDb() keeps the content, for the checks of schema.sql itself.

const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const SCHEMA_PATH = path.resolve(
  __dirname,
  "..",
  "..",
  "..",
  "database",
  "schema.sql",
);

/**
 * The database that deploy.sh builds on a new server, with its seeded content.
 *
 * @returns {import('better-sqlite3').Database}
 */
function createSchemaDb() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  db.exec(fs.readFileSync(SCHEMA_PATH, "utf8"));
  return db;
}

/**
 * The schema with no content records, so that each suite counts only the rows
 * it adds. The maps, labels and settings stay, because the code needs them.
 *
 * @returns {import('better-sqlite3').Database}
 */
function createTestDb() {
  const db = createSchemaDb();
  // The cascade removes the list rows. The sequences restart, so that the first
  // record of a suite has id 1.
  db.exec("DELETE FROM evidence; DELETE FROM collections");
  db.exec("DELETE FROM sqlite_sequence WHERE name IN ('evidence', 'resources', 'collections', 'collection_items')");
  return db;
}

module.exports = { createSchemaDb, createTestDb };

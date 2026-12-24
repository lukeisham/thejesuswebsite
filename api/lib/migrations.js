// Brings a database up to the structure that database/ describes.
// api/scripts/apply-migrations.js runs it at each deploy, and
// api/scripts/check-schema.js uses pendingMigrations() to report what a database lacks.

const fs = require("fs");
const path = require("path");

const DATABASE_DIR = path.join(__dirname, "..", "..", "database");
const MIGRATIONS_DIR = path.join(DATABASE_DIR, "migrations");

// 001_ creates whole tables that schema.sql owns. schema.sql already holds the
// columns of 005_. A new entry makes a deploy differ from a local run (MIG-8).
const SKIPPED_PREFIXES = ["001_", "005_"];

const hasTable = (db, name) =>
  db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined;

const isEmpty = (db) => db.prepare("SELECT 1 FROM sqlite_master LIMIT 1").get() === undefined;

const record = (db, file) => db.prepare("INSERT INTO schema_migrations (filename) VALUES (?)").run(file);

/**
 * Every migration that a deploy applies, in the order it applies them.
 *
 * @param {string} [dir]
 * @returns {string[]} File names.
 */
function listMigrations(dir = MIGRATIONS_DIR) {
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".sql") && !SKIPPED_PREFIXES.some((prefix) => file.startsWith(prefix)))
    .sort();
}

/**
 * The migrations that a database has not recorded. Only reads the database.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {string} [dir]
 * @returns {string[]} File names, in the order they apply.
 */
function pendingMigrations(db, dir = MIGRATIONS_DIR) {
  const applied = new Set(
    hasTable(db, "schema_migrations") ? db.prepare("SELECT filename FROM schema_migrations").pluck().all() : [],
  );
  return listMigrations(dir).filter((file) => !applied.has(file));
}

/**
 * Split a migration into its foreign key setting and the SQL to run. SQLite
 * ignores that setting inside a transaction, and refuses a second BEGIN, so
 * neither can stay in the text that applyMigration() wraps.
 */
function readMigration(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const setting = text.match(/^\s*PRAGMA\s+foreign_keys\s*=\s*(ON|OFF)\s*;/im);
  return {
    foreignKeys: setting ? setting[1].toUpperCase() : "OFF",
    sql: text
      .replace(/^\.bail on[^\S\n]*$/gim, "")
      .replace(/^[^\S\n]*(BEGIN|COMMIT)(\s+TRANSACTION)?[^\S\n]*;/gim, ""),
  };
}

/**
 * Apply one migration and record it, or change nothing. A half-applied file
 * would fail on every later deploy, at the statements that did succeed.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {string} file - A name from pendingMigrations().
 * @param {string} [dir]
 * @returns {void}
 */
function applyMigration(db, file, dir = MIGRATIONS_DIR) {
  const { foreignKeys, sql } = readMigration(path.join(dir, file));
  db.pragma(`foreign_keys = ${foreignKeys}`);
  try {
    // Immediate: takes the write lock first, so a busy database makes it wait
    // instead of failing halfway.
    db.transaction(() => {
      db.exec(sql);
      record(db, file);
    }).immediate();
  } catch (error) {
    throw new Error(`${file} was not applied, and changed nothing: ${error.message}`, { cause: error });
  }
}

/**
 * Give a database its tables. An empty one gets schema.sql, which already holds
 * the result of every migration, so all of them are recorded and none runs.
 *
 * @param {import('better-sqlite3').Database} db
 * @returns {boolean} True when the database was empty.
 */
function prepareDatabase(db) {
  if (!isEmpty(db)) {
    db.exec(
      "CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at DATETIME DEFAULT CURRENT_TIMESTAMP)",
    );
    return false;
  }
  db.transaction(() => {
    db.exec(fs.readFileSync(path.join(DATABASE_DIR, "schema.sql"), "utf8"));
    for (const file of pendingMigrations(db)) record(db, file);
  }).immediate();
  return true;
}

module.exports = { SKIPPED_PREFIXES, listMigrations, pendingMigrations, applyMigration, prepareDatabase };

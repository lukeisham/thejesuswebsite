#!/usr/bin/env node
// check-schema.js — compare the structure of a database with database/schema.sql.
//
// For a database that no test can reach, such as the one on the server. It
// prints each table, column, check, key, index or trigger that is missing,
// extra or different, and each migration file that the database has not
// recorded. The database is opened read-only.
//
// Run:  node api/scripts/check-schema.js [--db <path>]
// Exit: 0 the structure matches, 1 it differs, 2 usage error.

const fs = require("fs");
const path = require("path");
const { KNOWN_DRIFT, schemaDrift } = require("../lib/schema-shape");

const DATABASE_DIR = path.join(__dirname, "..", "..", "database");
const USAGE = "Usage: node api/scripts/check-schema.js [--db <path>]";

// deploy.sh never applies or records the skipped files.
function unrecorded(db) {
  const tracked = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'schema_migrations'").get();
  const applied = new Set(tracked ? db.prepare("SELECT filename FROM schema_migrations").pluck().all() : []);
  return fs
    .readdirSync(path.join(DATABASE_DIR, "migrations"))
    .filter((file) => file.endsWith(".sql") && !/^00[15]_/.test(file) && !applied.has(file))
    .sort();
}

/**
 * Check one open database. Never writes to it.
 *
 * @param {import('better-sqlite3').Database} db - The database to check.
 * @param {(line: string) => void} [log]
 * @returns {number} The exit code: 0 or 1.
 */
function checkSchema(db, log = console.log) {
  const Database = require("better-sqlite3");
  const expected = new Database(":memory:");
  expected.exec(fs.readFileSync(path.join(DATABASE_DIR, "schema.sql"), "utf8"));
  const found = schemaDrift(db, expected).filter(({ part }) => !KNOWN_DRIFT.includes(part));
  expected.close();

  for (const { part, state } of found) log(`${state}: ${part}`);
  for (const file of unrecorded(db)) log(`not recorded: ${file}`);
  log(found.length === 0 ? "Schema check passed." : `Schema check failed: ${found.length} difference(s).`);
  return found.length === 0 ? 0 : 1;
}

function main(argv) {
  if (argv.length !== 0 && !(argv.length === 2 && argv[0] === "--db")) {
    console.log(USAGE);
    return 2;
  }
  const Database = require("better-sqlite3");
  const fromEnv = process.env.DB_PATH !== ":memory:" && process.env.DB_PATH;
  const dbPath = argv[1] || fromEnv || path.join(DATABASE_DIR, "thejesuswebsite.db");
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    return checkSchema(db);
  } finally {
    db.close();
  }
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`check-schema failed: ${error.message}`);
    process.exitCode = 2;
  }
}

module.exports = { checkSchema };

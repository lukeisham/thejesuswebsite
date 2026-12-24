#!/usr/bin/env node
// check-schema.js — say whether a database file is sound, complete and current.
//
// For a database that no test can reach, such as the one on the server or a
// copy of it. It prints each table, column, check, key, index or trigger that is
// missing, extra or different from database/schema.sql, each migration that the
// database has not recorded, each damaged part that SQLite finds, and each row
// that points to a missing row. The database is opened read-only.
//
// Run:  node api/scripts/check-schema.js [--db <path>]
// Exit: 0 no problem found, 1 a problem found, 2 usage error.

const fs = require("fs");
const path = require("path");
const { pendingMigrations } = require("../lib/migrations");
const { KNOWN_DRIFT, schemaDrift } = require("../lib/schema-shape");

const DATABASE_DIR = path.join(__dirname, "..", "..", "database");
const USAGE = "Usage: node api/scripts/check-schema.js [--db <path>]";

function structureProblems(db) {
  const Database = require("better-sqlite3");
  const expected = new Database(":memory:");
  expected.exec(fs.readFileSync(path.join(DATABASE_DIR, "schema.sql"), "utf8"));
  const found = schemaDrift(db, expected).filter(({ part }) => !KNOWN_DRIFT.includes(part));
  expected.close();
  return found.map(({ part, state }) => `${state}: ${part}`);
}

// A CHECK or a foreign key is tested only when a row is written, and a
// migration writes with foreign keys off, so a bad row can already be stored.
function storedDataProblems(db) {
  const damage = db.pragma("integrity_check", { simple: false }).map((row) => row.integrity_check);
  const orphans = db.pragma("foreign_key_check");
  return [
    ...damage.filter((line) => line !== "ok").map((line) => `damaged: ${line}`),
    ...orphans.map(({ table, rowid, parent }) => `broken link: ${table} row ${rowid} points to a missing ${parent} row`),
  ];
}

/**
 * Check one open database. Never writes to it.
 *
 * @param {import('better-sqlite3').Database} db - The database to check.
 * @param {(line: string) => void} [log]
 * @returns {number} The exit code: 0 or 1.
 */
function checkSchema(db, log = console.log) {
  const problems = [
    ...structureProblems(db),
    ...pendingMigrations(db).map((file) => `not recorded: ${file}`),
    ...storedDataProblems(db),
  ];
  problems.forEach((line) => log(line));
  log(problems.length === 0 ? "Schema check passed." : `Schema check failed: ${problems.length} problem(s).`);
  return problems.length === 0 ? 0 : 1;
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

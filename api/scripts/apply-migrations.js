#!/usr/bin/env node
// apply-migrations.js — build a new database, or apply the migrations that an
// existing one lacks. deploy.sh runs it, and stops when it fails.
//
// Each migration lands whole with its record, or not at all, so a failed
// deploy can run again after the file is corrected. The app keeps writing
// while this runs, so it waits for the write lock.
//
// Run:  node api/scripts/apply-migrations.js --db <path>
// Exit: 0 the database is up to date, 1 a migration failed, 2 usage error.

const Database = require("better-sqlite3");
const { pendingMigrations, applyMigration, prepareDatabase } = require("../lib/migrations");

const USAGE = "Usage: node api/scripts/apply-migrations.js --db <path>";
const LOCK_WAIT_MS = 30000;

/**
 * Bring one open database up to date.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {(line: string) => void} [log]
 * @returns {string[]} The migrations that ran.
 */
function migrate(db, log = console.log) {
  if (prepareDatabase(db)) log("New database: built from schema.sql, every migration recorded.");

  const pending = pendingMigrations(db);
  log(pending.length === 0 ? "No migration to apply." : `Migrations to apply: ${pending.length}.`);
  for (const file of pending) {
    applyMigration(db, file);
    log(`Applied: ${file}`);
  }
  return pending;
}

function main(argv) {
  if (argv.length !== 2 || argv[0] !== "--db") {
    console.error(USAGE);
    return 2;
  }
  const db = new Database(argv[1], { timeout: LOCK_WAIT_MS });
  try {
    migrate(db);
    return 0;
  } finally {
    db.close();
  }
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`apply-migrations failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { migrate };

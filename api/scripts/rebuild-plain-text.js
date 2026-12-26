#!/usr/bin/env node
// rebuild-plain-text.js — rewrites each `<field>_plain` shadow that differs
// from its document. A save is the only other writer of a shadow, so a
// change to plainText() in lib/rich-text-document.js does not reach a stored
// record until this runs or the record is saved again.
//
// It writes nothing without --apply. It takes its record types from
// check-rich-text.js, so both cover the same fields.
//
// Run:  node api/scripts/rebuild-plain-text.js [--apply] [--db <path>]

const path = require("path");
const { validateDocument, plainText } = require("../lib/rich-text-document");
const { SOURCES } = require("./check-rich-text");

const USAGE = "Usage: node api/scripts/rebuild-plain-text.js [--apply] [--db <path>]";

/** A null or blank body holds no words, so its shadow must be blank too. */
function shadowOf(body, field) {
  if (typeof body !== "string" || body.trim() === "") return { ok: true, plain: "" };
  const validated = validateDocument(body, field);
  return validated.ok ? { ok: true, plain: plainText(validated.document, field) } : validated;
}

function findStale(db) {
  const stale = [];
  const invalid = [];
  for (const { type, table, fields } of SOURCES) {
    for (const field of fields) {
      const rows = db
        .prepare(`SELECT id, ${field} AS body, ${field}_plain AS plain FROM ${table} ORDER BY id`)
        .iterate();
      for (const row of rows) {
        const where = { source: type, table, field, item_id: row.id };
        const shadow = shadowOf(row.body, field);
        if (!shadow.ok) invalid.push({ ...where, reason: shadow.reason });
        else if ((row.plain ?? "") !== shadow.plain) stale.push({ ...where, plain: shadow.plain });
      }
    }
  }
  return { stale, invalid };
}

// updated_at is restored because the record's words did not change. The
// table's *_updated_at trigger sets it on the first write and leaves the
// second alone, since that one changes the value itself.
function writeShadow(db, { table, field, item_id: id, plain }) {
  const { updated_at: updatedAt } = db.prepare(`SELECT updated_at FROM ${table} WHERE id = ?`).get(id);
  db.prepare(`UPDATE ${table} SET ${field}_plain = ? WHERE id = ?`).run(plain, id);
  db.prepare(`UPDATE ${table} SET updated_at = ? WHERE id = ?`).run(updatedAt, id);
}

/**
 * Find the stale shadows and, when asked, rewrite them. A body that does not
 * validate is reported and left as it is.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {{apply?: boolean}} [options]
 * @returns {{stale: object[], invalid: object[]}}
 */
function rebuildPlainText(db, { apply = false } = {}) {
  if (!apply) return findStale(db);
  // Immediate, so no admin save can land between the read and the write.
  return db
    .transaction(() => {
      const found = findStale(db);
      for (const row of found.stale) writeShadow(db, row);
      return found;
    })
    .immediate();
}

/**
 * @param {string[]} argv
 * @returns {{apply: boolean, dbPath: (string|null)}|null} Null on a usage error.
 */
function parseArgs(argv) {
  let apply = false;
  let dbPath = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--apply") apply = true;
    else if (argv[i] === "--db" && i + 1 < argv.length && !dbPath) dbPath = argv[++i];
    else return null;
  }
  return { apply, dbPath };
}

function formatResult({ stale, invalid }, apply) {
  const line = (row) => `  ${row.source} ${row.item_id} ${row.field}`;
  return [
    ...stale.map((row) => `${line(row)} ${apply ? "rebuilt" : "is stale"}`),
    ...invalid.map((row) => `${line(row)} skipped: ${row.reason}`),
    apply
      ? `${stale.length} shadow(s) rebuilt, ${invalid.length} invalid body(ies) skipped.`
      : `${stale.length} stale shadow(s), ${invalid.length} invalid body(ies). Nothing written. Use --apply to write.`,
  ].join("\n");
}

function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (!parsed) {
    console.log(USAGE);
    process.exitCode = 2;
    return;
  }
  const Database = require("better-sqlite3");
  const dbPath =
    parsed.dbPath ||
    (process.env.DB_PATH && process.env.DB_PATH !== ":memory:"
      ? process.env.DB_PATH
      : path.join(__dirname, "..", "..", "database", "thejesuswebsite.db"));
  const db = new Database(dbPath, { readonly: !parsed.apply, fileMustExist: true });
  try {
    db.pragma("foreign_keys = ON");
    console.log(formatResult(rebuildPlainText(db, parsed), parsed.apply));
  } finally {
    db.close();
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error("rebuild-plain-text failed:", error);
    process.exit(1);
  }
}

module.exports = { rebuildPlainText, parseArgs };

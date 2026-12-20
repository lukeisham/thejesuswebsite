#!/usr/bin/env node
// backfill-plain-shadows.js — recomputes the plain-text shadow of every body
// that is still markdown. Migration 061 copied the raw markdown into the
// shadow column, so search snippets showed markdown syntax until conversion.
// This script replaces that copy with the text the save path would store.
//
// Run:  DB_PATH=<file> node api/scripts/backfill-plain-shadows.js
// deploy.sh runs it after the migrations on every deploy. It writes only the
// rows whose shadow differs, so a second run changes nothing. Document bodies
// are never touched; their shadow comes from the document itself.

const Database = require("better-sqlite3");
const { plainTextFromMarkdown } = require("../lib/rich-text-document");
const { FIELDS } = require("./convert-markdown-to-rich-text");

/**
 * Footnote texts of one record, in display order, for the [fn:N] markers.
 *
 * @param {import("better-sqlite3").Database} db
 * @param {{footnoteTable: string|null, footnoteColumn: string|null}} entry
 * @param {number} recordId
 * @returns {string[]}
 */
function footnotesFor(db, entry, recordId) {
  if (!entry.footnoteTable) return [];
  return db
    .prepare(
      `SELECT content FROM ${entry.footnoteTable} WHERE ${entry.footnoteColumn} = ? ORDER BY sort_order`,
    )
    .all(recordId)
    .map((row) => row.content);
}

/**
 * Sets the shadow of every markdown body in FIELDS to its plain text.
 *
 * @param {import("better-sqlite3").Database} db
 * @returns {{updated: number, scanned: number}}
 */
function backfillPlainShadows(db) {
  let updated = 0;
  let scanned = 0;
  db.transaction(() => {
    for (const entry of FIELDS) {
      const body = entry.field;
      const plain = `${entry.field}_plain`;
      const format = `${entry.field}_format`;
      const rows = db
        .prepare(
          `SELECT id, ${body} AS body FROM ${entry.table} WHERE ${format} = 'markdown' AND ${body} IS NOT NULL`,
        )
        .all();
      const update = db.prepare(
        `UPDATE ${entry.table} SET ${plain} = ? WHERE id = ? AND ${plain} IS NOT ?`,
      );
      for (const row of rows) {
        scanned++;
        const text = plainTextFromMarkdown(row.body, {
          markdown: entry.markdown,
          footnotes: footnotesFor(db, entry, row.id),
        });
        updated += update.run(text, row.id, text).changes;
      }
    }
  })();
  return { updated, scanned };
}

function main() {
  const dbPath = process.env.DB_PATH;
  if (!dbPath) {
    console.error("backfill-plain-shadows: DB_PATH is not set.");
    process.exit(1);
  }
  const db = new Database(dbPath);
  db.pragma("foreign_keys = ON");
  try {
    const { updated, scanned } = backfillPlainShadows(db);
    console.log(`backfill-plain-shadows: ${scanned} markdown bodies checked, ${updated} shadows updated.`);
  } finally {
    db.close();
  }
}

if (require.main === module) main();

module.exports = { backfillPlainShadows };

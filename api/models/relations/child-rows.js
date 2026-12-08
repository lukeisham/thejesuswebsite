// Generic owned-child-row helper for ordered 1:N child tables (breakouts, footnotes).
// These tables have a foreign key back to a parent and a sort_order for ordering.
// All operations are synchronous (better-sqlite3). Uses the shared db connection
// from config so they participate in the caller's transactions automatically.

const db = require('../../config');
const { cachedStatement } = require('../model-helpers');

// SQL-4: identifiers interpolated into raw SQL below must come from these
// hardcoded whitelists. Derived from every call site of getChildren/
// replaceChildren across the models (the breakout tables share the title/content
// shape; the footnote tables use content only). A [fn:N] body marker points to
// a footnote by list position, so the order from getChildren() is the public
// numbering (setup/ARCHITECTURE/journal-article-fields.md).
const CHILD_TABLES = new Set([
  'response_breakouts',
  'essay_breakouts',
  'blog_breakouts',
  'historiography_breakouts',
  'essay_footnotes',
  'response_footnotes',
  'historiography_footnotes',
]);

const CHILD_FK_COLUMNS = new Set([
  'response_id',
  'context_essay_id',
  'blog_post_id',
  'historiography_id',
]);

const CHILD_WRITABLE_COLUMNS = new Set(['title', 'content']);

/** Throw if `value` is not present in `allowedSet`, tagging the error with `label`. */
function assertWhitelisted(value, allowedSet, label) {
  if (!allowedSet.has(value)) {
    throw new Error(`Unknown ${label}: ${value}`);
  }
}

/**
 * Fetch all child rows for a given parent, ordered by sort_order then id.
 *
 * Why: every composite read (responses, essays, etc.) needs to pull
 * breakouts and footnotes. This avoids duplicating the same SELECT pattern 10+
 * times across models.
 *
 * @param {string} table - child table name (e.g. 'essay_footnotes')
 * @param {string} fkColumn - foreign key column (e.g. 'context_essay_id')
 * @param {number} parentId
 * @returns {object[]}
 */
function getChildren(table, fkColumn, parentId) {
  assertWhitelisted(table, CHILD_TABLES, 'child table');
  assertWhitelisted(fkColumn, CHILD_FK_COLUMNS, 'child FK column');

  return cachedStatement(
    db,
    `SELECT * FROM ${table} WHERE ${fkColumn} = ? ORDER BY sort_order ASC, id ASC`
  ).all(parentId);
}

/**
 * Replace all child rows for a parent atomically inside a transaction.
 * Old rows are deleted, then new rows are inserted with sequential sort_order.
 *
 * Why transactional: a partial replace (deleted old rows but failed to insert new
 * ones) would silently lose data. Running inside the caller's db.transaction()
 * guarantees all-or-nothing.
 *
 * @param {string} table - child table name (e.g. 'essay_footnotes')
 * @param {string} fkColumn - foreign key column (e.g. 'context_essay_id')
 * @param {number} parentId
 * @param {object[]} rows - array of objects with column values (excluding id and fk)
 * @param {string[]} columns - column names to insert (excluding id and fkColumn)
 */
function replaceChildren(table, fkColumn, parentId, rows, columns) {
  assertWhitelisted(table, CHILD_TABLES, 'child table');
  assertWhitelisted(fkColumn, CHILD_FK_COLUMNS, 'child FK column');
  for (const col of columns) {
    assertWhitelisted(col, CHILD_WRITABLE_COLUMNS, 'child writable column');
  }

  cachedStatement(db, `DELETE FROM ${table} WHERE ${fkColumn} = ?`).run(parentId);

  if (!rows || rows.length === 0) return;

  const colNames = [fkColumn, 'sort_order', ...columns];
  const placeholders = colNames.map((c) => `@${c}`);
  const insert = cachedStatement(
    db,
    `INSERT INTO ${table} (${colNames.join(', ')}) VALUES (${placeholders.join(', ')})`
  );

  for (let i = 0; i < rows.length; i++) {
    const row = { [fkColumn]: parentId, sort_order: i };
    for (const col of columns) {
      row[col] = rows[i][col] !== undefined ? rows[i][col] : null;
    }
    insert.run(row);
  }
}

module.exports = { getChildren, replaceChildren };

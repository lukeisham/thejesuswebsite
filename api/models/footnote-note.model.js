// Data access for the `footnote_notes` table, and the propagation of a note
// into every record body that cites it. Called by api/routes/footnote-notes.js.

const db = require("../config");
const { SOURCES } = require("../lib/rich-text-sources");
const { validateDocument, applyRichTextFields } = require("../lib/rich-text-document");
const { pagedOrBoundedList } = require("./model-helpers");

const ALL_COLUMNS = "id, text, created_at, updated_at";

// Only a row that holds a footnote node can change, so the LIKE filter reads
// the few bodies that could. The stored JSON has no spaces, so the pattern is exact.
const FOOTNOTE_PATTERN = '%"type":"footnote"%';

// Names come from SOURCES and fixed SQL, never from the request (SQL-4).
const statements = new Map();
function statement(sql) {
  if (!statements.has(sql)) statements.set(sql, db.prepare(sql));
  return statements.get(sql);
}

function list(filters = {}) {
  const { page, limit } = filters;
  return pagedOrBoundedList(
    db,
    `SELECT ${ALL_COLUMNS} FROM footnote_notes ORDER BY id DESC`,
    "SELECT COUNT(*) AS total FROM footnote_notes",
    [],
    { page, limit },
  );
}

function getById(id) {
  return statement(`SELECT ${ALL_COLUMNS} FROM footnote_notes WHERE id = ?`).get(id);
}

/**
 * Walk every footnote node of a document and let `edit` change it in place.
 *
 * @param {object} document - A validated document.
 * @param {(node: object) => boolean} edit - True when it changed the node.
 * @returns {boolean} True when any node changed.
 */
function editFootnotes(document, edit) {
  let changed = false;
  const walk = (value) => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== "object") return;
    if (value.type === "footnote") {
      if (edit(value)) changed = true;
      return;
    }
    Object.values(value).forEach(walk);
  };
  walk(document.blocks);
  return changed;
}

// A stored body that no longer validates is left as it is, never rewritten,
// and logged so that someone can find and repair it.
function storedDocument(body, field, table, id) {
  const result = validateDocument(body, field);
  if (result.ok) return result.document;
  console.error(`${table} ${id} ${field} is not a valid document, so its footnotes were not updated: ${result.reason}`);
  return null;
}

/**
 * Apply `edit` to the footnote nodes of every record body in SOURCES, and
 * re-derive each changed body and its plain shadow the way a save does.
 *
 * @param {(node: object) => boolean} edit
 * @returns {Array<{table: string, id: number}>} The records whose body changed.
 */
function rewriteRecordBodies(edit) {
  const changed = new Map();
  for (const source of SOURCES) {
    for (const field of source.fields) {
      const rows = statement(
        `SELECT id, ${field} AS body FROM ${source.table} WHERE ${field} LIKE ?`,
      ).all(FOOTNOTE_PATTERN);
      for (const { id, body } of rows) {
        const document = storedDocument(body, field, source.table, id);
        if (!document || !editFootnotes(document, edit)) continue;
        const row = applyRichTextFields({}, { [field]: document }, [field]);
        statement(
          `UPDATE ${source.table} SET ${field} = ?, ${field}_plain = ? WHERE id = ?`,
        ).run(row[field], row[`${field}_plain`], id);
        changed.set(`${source.table}:${id}`, { table: source.table, id });
      }
    }
  }
  return [...changed.values()];
}

/**
 * Store a new note and link every existing footnote node with the same text
 * and no noteId, so copies already on records join the note.
 *
 * @param {string} text
 * @returns {{note: object, changed: Array<{table: string, id: number}>}}
 */
function create(text) {
  return db.transaction(() => {
    const { lastInsertRowid } = statement("INSERT INTO footnote_notes (text) VALUES (?)").run(text);
    const noteId = Number(lastInsertRowid);
    const changed = rewriteRecordBodies((node) => {
      if (node.noteId !== undefined || node.text !== text) return false;
      node.noteId = noteId;
      return true;
    });
    return { note: getById(noteId), changed };
  })();
}

/**
 * Store new text for a note and give it to every node that cites the note.
 *
 * @param {number} id
 * @param {string} text
 * @returns {{note: object, changed: Array<{table: string, id: number}>}}
 */
function update(id, text) {
  return db.transaction(() => {
    statement("UPDATE footnote_notes SET text = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(text, id);
    const changed = rewriteRecordBodies((node) => {
      if (node.noteId !== id || node.text === text) return false;
      node.text = text;
      return true;
    });
    return { note: getById(id), changed };
  })();
}

/**
 * Delete a note. Each node that cites it keeps its text and loses the noteId,
 * so the footnote stays on the record as an ordinary one.
 *
 * @param {number} id
 * @returns {{changed: Array<{table: string, id: number}>}}
 */
function remove(id) {
  return db.transaction(() => {
    statement("DELETE FROM footnote_notes WHERE id = ?").run(id);
    const changed = rewriteRecordBodies((node) => {
      if (node.noteId !== id) return false;
      delete node.noteId;
      return true;
    });
    return { changed };
  })();
}

module.exports = { list, getById, create, update, remove };

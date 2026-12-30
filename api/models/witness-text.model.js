// The hosted texts of a witness: one passage and one full work at most.
// routes/witnesses.js calls it, and models/witness.model.js reads summaries()
// for the buttons of a public record. A public read must keep the
// published_draft filter, or a draft witness's text is readable (API-5).

const db = require("../config");
const { applyRichTextFields } = require("../lib/rich-text-document");
const { cachedStatement } = require("./model-helpers");

// The CHECK in database/schema.sql, admin/assets/js/admin-witness-texts.js and
// frontend/assets/js/witness-text.js name the same two kinds.
const TEXT_KINDS = ["passage", "full"];

const COLUMNS = "t.kind, t.body, t.source_note, t.format_note, t.updated_at";

// A quote inside the text is escaped in the stored JSON, so this matches marks only.
const HIGHLIGHT_MARK = '"type":"highlight"';

/**
 * @param {number} witnessId
 * @returns {Array<{kind: string, highlighted: boolean}>}
 */
function summaries(witnessId) {
  return cachedStatement(
    db,
    "SELECT kind, instr(body, ?) > 0 AS highlighted FROM witness_texts WHERE witness_id = ? ORDER BY kind DESC",
  )
    .all(HIGHLIGHT_MARK, witnessId)
    .map(({ kind, highlighted }) => ({ kind, highlighted: highlighted === 1 }));
}

/**
 * Every stored text of one witness, drafts included, so signed-in routes only.
 *
 * @param {number} witnessId
 * @returns {object[]}
 */
function listAdmin(witnessId) {
  return cachedStatement(db, `SELECT ${COLUMNS} FROM witness_texts t WHERE t.witness_id = ?`).all(witnessId);
}

/**
 * @param {string} slug
 * @param {string} kind
 * @returns {object|undefined} The text of a published witness.
 */
function getPublished(slug, kind) {
  return cachedStatement(
    db,
    `SELECT ${COLUMNS} FROM witness_texts t JOIN witnesses w ON w.id = t.witness_id
     WHERE w.slug = ? AND t.kind = ? AND w.published_draft = 1`,
  ).get(slug, kind);
}

/**
 * Creates or replaces one text. Takes a validated body.
 *
 * @param {number} witnessId
 * @param {string} kind
 * @param {{body: string, source_note: string, format_note: string}} data
 * @returns {object} The stored text.
 */
function save(witnessId, kind, data) {
  const row = applyRichTextFields({}, data, ["body"]);
  cachedStatement(
    db,
    `INSERT INTO witness_texts (witness_id, kind, body, body_plain, source_note, format_note)
     VALUES (@witness_id, @kind, @body, @body_plain, @source_note, @format_note)
     ON CONFLICT (witness_id, kind) DO UPDATE SET body = excluded.body, body_plain = excluded.body_plain,
       source_note = excluded.source_note, format_note = excluded.format_note, updated_at = CURRENT_TIMESTAMP`,
  ).run({
    ...row,
    witness_id: witnessId,
    kind,
    source_note: data.source_note.trim(),
    format_note: data.format_note.trim(),
  });
  return cachedStatement(db, `SELECT ${COLUMNS} FROM witness_texts t WHERE t.witness_id = ? AND t.kind = ?`)
    .get(witnessId, kind);
}

/**
 * @param {number} witnessId
 * @param {string} kind
 * @returns {boolean} False when there was no such text.
 */
function remove(witnessId, kind) {
  return cachedStatement(db, "DELETE FROM witness_texts WHERE witness_id = ? AND kind = ?")
    .run(witnessId, kind).changes > 0;
}

module.exports = { TEXT_KINDS, summaries, listAdmin, getPublished, save, remove };

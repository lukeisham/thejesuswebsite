// All SQL for `diagrams`, `diagram_records`, `diagram_witnesses`, `diagram_parts` and `diagram_texts`.
// routes/diagrams.js calls it. frontend/assets/js/diagram-picture/diagram-parts.js
// draws the public read, and admin/assets/js/admin-diagrams/ edits the admin one.

const db = require('../config');
const { cachedStatement } = require('./model-helpers');

// The columns that one part's save writes. saveSequence alone writes step_number.
const EDIT_COLUMNS = ['element_key', 'shape', 'x', 'y', 'width', 'height', 'label_title', 'label_text', 'highlight'];
const PART_COLUMNS = [...EDIT_COLUMNS, 'step_number'].join(', ');

const findDiagram = (slug) =>
    cachedStatement(db, 'SELECT id, slug, title, diagram_class FROM diagrams WHERE slug = ?').get(slug);

const partsOf = (id) =>
    cachedStatement(db, `SELECT ${PART_COLUMNS} FROM diagram_parts WHERE diagram_id = ? ORDER BY element_key`).all(id);

const textsOf = (id) =>
    cachedStatement(db, 'SELECT text_key, body FROM diagram_texts WHERE diagram_id = ? ORDER BY text_key').all(id);

/**
 * A diagram with its changed parts and words, and the links of its parts to records.
 *
 * @param {string} slug - The page name under /evidence/ without `.html`.
 * @returns {{slug: string, title: string, diagram_class: 'data'|'visual', parts: object[],
 *   texts: Array<{text_key: string, body: string}>,
 *   records: Array<{element_key: string, title: string, url: string}>}|null}
 */
function getBySlug(slug) {
    const diagram = findDiagram(slug);
    if (!diagram) return null;
    const { id, ...fields } = diagram;
    // Published only, because the route is public (API-5).
    const records = cachedStatement(db, `
        SELECT r.element_key, e.title, '/evidence/' || e.slug AS url
        FROM diagram_records r
        JOIN evidence e ON e.id = r.evidence_id AND e.published_draft = 1
        WHERE r.diagram_id = @id
        UNION ALL
        -- The address is witnessHref of frontend/assets/js/witness-links.js.
        -- A record link on the same part wins, or the page would nest two links.
        SELECT w.element_key, s.title, '/resources/witnesses/' || s.slug
        FROM diagram_witnesses w
        JOIN witnesses s ON s.id = w.witness_id AND s.published_draft = 1
        WHERE w.diagram_id = @id AND NOT EXISTS (
            SELECT 1 FROM diagram_records r WHERE r.diagram_id = w.diagram_id AND r.element_key = w.element_key)
        ORDER BY element_key
    `).all({ id });
    return { ...fields, parts: partsOf(id), texts: textsOf(id), records };
}

/**
 * The diagrams that the dashboard can edit. A visual diagram has one drawing
 * for each view, which diagram_parts cannot place a part on.
 *
 * @returns {Array<{slug: string, title: string}>}
 */
function listEditable() {
    return cachedStatement(db, "SELECT slug, title FROM diagrams WHERE diagram_class = 'data' ORDER BY id LIMIT 100").all();
}

/**
 * The same diagram for the admin: a link to a draft record is included.
 *
 * @param {string} slug
 * @returns {{slug: string, title: string, parts: object[],
 *   texts: Array<{text_key: string, body: string}>,
 *   records: Array<{element_key: string, evidence_id: number, title: string, published: 0|1}>}|null}
 */
function getAdmin(slug) {
    const diagram = findDiagram(slug);
    if (!diagram) return null;
    const records = cachedStatement(db, `
        SELECT r.element_key, r.evidence_id, e.title, e.published_draft = 1 AS published
        FROM diagram_records r
        JOIN evidence e ON e.id = r.evidence_id
        WHERE r.diagram_id = ?
        ORDER BY r.element_key
    `).all(diagram.id);
    return { slug: diagram.slug, title: diagram.title, parts: partsOf(diagram.id), texts: textsOf(diagram.id), records };
}

/**
 * @param {number} evidenceId
 * @returns {boolean}
 */
function recordExists(evidenceId) {
    return Boolean(cachedStatement(db, 'SELECT 1 FROM evidence WHERE id = ?').get(evidenceId));
}

/**
 * Save one part and its record link together.
 *
 * @param {string} slug
 * @param {string} elementKey
 * @param {object} part - The validated columns, and `evidence_id` or null for no link.
 * @returns {boolean} False when there is no such diagram.
 */
function savePart(slug, elementKey, part) {
    const diagram = findDiagram(slug);
    if (!diagram) return false;
    const { evidence_id: evidenceId, ...columns } = part;
    db.transaction(() => {
        cachedStatement(db, `
            INSERT INTO diagram_parts (diagram_id, ${EDIT_COLUMNS.join(', ')})
            VALUES (@diagram_id, ${EDIT_COLUMNS.map((name) => `@${name}`).join(', ')})
            ON CONFLICT (diagram_id, element_key) DO UPDATE
            SET ${EDIT_COLUMNS.slice(1).map((name) => `${name} = excluded.${name}`).join(', ')}
        `).run({ ...columns, diagram_id: diagram.id, element_key: elementKey });
        if (evidenceId === null) {
            cachedStatement(db, 'DELETE FROM diagram_records WHERE diagram_id = ? AND element_key = ?').run(diagram.id, elementKey);
        } else {
            cachedStatement(db, 'INSERT OR REPLACE INTO diagram_records (diagram_id, element_key, evidence_id) VALUES (?, ?, ?)')
                .run(diagram.id, elementKey, evidenceId);
        }
    })();
    return true;
}

/**
 * Forget the changes to one part. A part of the page's drawing keeps its record
 * link and its place in the sequence; a drawn box or pin is gone, so both go
 * with it.
 *
 * @param {string} slug
 * @param {string} elementKey
 * @returns {boolean} False when the diagram holds no change for the key.
 */
function deletePart(slug, elementKey) {
    const diagram = findDiagram(slug);
    if (!diagram) return false;
    const key = [diagram.id, elementKey];
    const part = cachedStatement(db, 'SELECT shape FROM diagram_parts WHERE diagram_id = ? AND element_key = ?').get(...key);
    if (!part) return false;
    db.transaction(() => {
        if (part.shape === 'drawn') {
            cachedStatement(db, `
                UPDATE diagram_parts SET label_title = NULL, label_text = NULL, highlight = NULL
                WHERE diagram_id = ? AND element_key = ?
            `).run(...key);
            dropEmptyParts(diagram.id);
        } else {
            cachedStatement(db, 'DELETE FROM diagram_parts WHERE diagram_id = ? AND element_key = ?').run(...key);
            cachedStatement(db, 'DELETE FROM diagram_records WHERE diagram_id = ? AND element_key = ?').run(...key);
        }
    })();
    return true;
}

// A part of the page's drawing that changes nothing needs no row.
function dropEmptyParts(diagramId) {
    cachedStatement(db, `
        DELETE FROM diagram_parts
        WHERE diagram_id = ? AND shape = 'drawn' AND label_title IS NULL AND label_text IS NULL
          AND highlight IS NULL AND step_number IS NULL
    `).run(diagramId);
}

/**
 * Replace the highlight sequence of a diagram. A part with no saved change gets
 * a row of its own to hold its step.
 *
 * @param {string} slug
 * @param {string[]} keys - Element keys in the order a reader sees them, each once.
 * @returns {boolean} False when there is no such diagram.
 */
function saveSequence(slug, keys) {
    const diagram = findDiagram(slug);
    if (!diagram) return false;
    db.transaction(() => {
        cachedStatement(db, 'UPDATE diagram_parts SET step_number = NULL WHERE diagram_id = ?').run(diagram.id);
        const place = cachedStatement(db, `
            INSERT INTO diagram_parts (diagram_id, element_key, shape, step_number) VALUES (?, ?, 'drawn', ?)
            ON CONFLICT (diagram_id, element_key) DO UPDATE SET step_number = excluded.step_number
        `);
        keys.forEach((key, index) => place.run(diagram.id, key, index + 1));
        dropEmptyParts(diagram.id);
    })();
    return true;
}

/**
 * Replace the words of one line. An empty body forgets the change, so the page's
 * own words show again.
 *
 * @param {string} slug
 * @param {string} textKey - The `data-text` of the line.
 * @param {string} body - Trimmed words, or ''.
 * @returns {boolean} False when there is no such diagram.
 */
function saveText(slug, textKey, body) {
    const diagram = findDiagram(slug);
    if (!diagram) return false;
    if (body === '') {
        cachedStatement(db, 'DELETE FROM diagram_texts WHERE diagram_id = ? AND text_key = ?').run(diagram.id, textKey);
    } else {
        cachedStatement(db, `
            INSERT INTO diagram_texts (diagram_id, text_key, body) VALUES (?, ?, ?)
            ON CONFLICT (diagram_id, text_key) DO UPDATE SET body = excluded.body
        `).run(diagram.id, textKey, body);
    }
    return true;
}

module.exports = { getBySlug, listEditable, getAdmin, recordExists, savePart, deletePart, saveSequence, saveText };

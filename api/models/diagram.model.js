// All SQL for `diagrams`, `diagram_records` and `diagram_parts`.
// routes/diagrams.js calls it. frontend/assets/js/diagram-picture/diagram-parts.js
// draws the public read, and admin/assets/js/admin-diagrams/ edits the admin one.

const db = require('../config');
const { cachedStatement } = require('./model-helpers');

const PART_COLUMNS = 'element_key, shape, x, y, width, height, label_title, label_text, highlight';

const findDiagram = (slug) =>
    cachedStatement(db, 'SELECT id, slug, title, diagram_class FROM diagrams WHERE slug = ?').get(slug);

const partsOf = (id) =>
    cachedStatement(db, `SELECT ${PART_COLUMNS} FROM diagram_parts WHERE diagram_id = ? ORDER BY element_key`).all(id);

/**
 * A diagram with its changed parts and the links of its parts to records.
 *
 * @param {string} slug - The page name under /evidence/ without `.html`.
 * @returns {{slug: string, title: string, diagram_class: 'data'|'visual', parts: object[],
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
        WHERE r.diagram_id = ?
        ORDER BY r.element_key
    `).all(id);
    return { ...fields, parts: partsOf(id), records };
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
    return { slug: diagram.slug, title: diagram.title, parts: partsOf(diagram.id), records };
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
            INSERT OR REPLACE INTO diagram_parts (diagram_id, ${PART_COLUMNS})
            VALUES (@diagram_id, @element_key, @shape, @x, @y, @width, @height, @label_title, @label_text, @highlight)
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
 * link; a drawn box or pin is gone, so its link goes with it.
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
        cachedStatement(db, 'DELETE FROM diagram_parts WHERE diagram_id = ? AND element_key = ?').run(...key);
        if (part.shape !== 'drawn') {
            cachedStatement(db, 'DELETE FROM diagram_records WHERE diagram_id = ? AND element_key = ?').run(...key);
        }
    })();
    return true;
}

module.exports = { getBySlug, listEditable, getAdmin, recordExists, savePart, deletePart };

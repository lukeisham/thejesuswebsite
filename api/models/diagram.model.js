// All SQL for `diagrams` and `diagram_records`. routes/diagrams.js calls it, and
// frontend/assets/js/diagram-picture/diagram-records.js draws the result. A
// migration writes the rows; no admin editor exists.

const db = require('../config');
const { cachedStatement } = require('./model-helpers');

/**
 * A diagram with the links of its elements to records.
 *
 * @param {string} slug - The page name under /evidence/ without `.html`.
 * @returns {{slug: string, title: string, diagram_class: 'data'|'visual',
 *   records: Array<{element_key: string, title: string, url: string}>}|null}
 */
function getBySlug(slug) {
    const diagram = cachedStatement(db, 'SELECT id, slug, title, diagram_class FROM diagrams WHERE slug = ?').get(slug);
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
    return { ...fields, records };
}

module.exports = { getBySlug };

// The only reader and writer of mmdd_nodes and mmdd_links, the admin-only data
// of the Mobile Multi Dimensional Diagram. routes/mmdd.js is its one caller.
// api/tests/guide-mmdd.test.js fails when another file names these tables, so
// that no public response can pick them up.

const db = require("../config");
const { cachedStatement } = require("./model-helpers");

/**
 * The positions and links of one evidence record.
 *
 * @param {number} evidenceId
 * @returns {?{nodes: object[], parents: object[], children: object[], subfields: string[]}}
 *   null when no evidence record has the id. `subfields` lists every key in use,
 *   so that the editor can suggest one.
 */
function get(evidenceId) {
  if (!hasEvidence(evidenceId)) return null;
  return {
    nodes: cachedStatement(db, "SELECT subfield, x, y, z FROM mmdd_nodes WHERE evidence_id = ? ORDER BY subfield")
      .all(evidenceId),
    parents: cachedStatement(
      db,
      "SELECT l.source_id AS evidence_id, l.relationship_type, e.title FROM mmdd_links l " +
        "JOIN evidence e ON e.id = l.source_id WHERE l.target_id = ? ORDER BY l.source_id",
    ).all(evidenceId),
    children: cachedStatement(
      db,
      "SELECT l.target_id AS evidence_id, l.relationship_type, e.title FROM mmdd_links l " +
        "JOIN evidence e ON e.id = l.target_id WHERE l.source_id = ? ORDER BY l.target_id",
    ).all(evidenceId),
    subfields: cachedStatement(db, "SELECT DISTINCT subfield FROM mmdd_nodes ORDER BY subfield")
      .all()
      .map((row) => row.subfield),
  };
}

/**
 * @param {number} evidenceId
 * @returns {boolean}
 */
function hasEvidence(evidenceId) {
  return Boolean(cachedStatement(db, "SELECT 1 FROM evidence WHERE id = ?").get(evidenceId));
}

/**
 * The other record on a point, if one is there.
 *
 * @param {number} evidenceId - The record being saved, which may keep its own point.
 * @param {{subfield: string, x: number, y: number, z: number}} node
 * @returns {number|undefined} The evidence id of the holder.
 */
function findPointHolder(evidenceId, { subfield, x, y, z }) {
  return cachedStatement(
    db,
    "SELECT evidence_id FROM mmdd_nodes WHERE subfield = ? AND x = ? AND y = ? AND z = ? AND evidence_id <> ?",
  ).get(subfield, x, y, z, evidenceId)?.evidence_id;
}

/**
 * Replace the positions and every link of one record, in one transaction. A link
 * is stored once, so this also changes what the linked records show.
 *
 * @param {number} evidenceId
 * @param {{nodes: object[], parents: object[], children: object[]}} data - Checked by routes/mmdd.js.
 * @returns {object} The saved data, as get() returns it.
 */
function replace(evidenceId, { nodes, parents, children }) {
  db.transaction(() => {
    cachedStatement(db, "DELETE FROM mmdd_nodes WHERE evidence_id = ?").run(evidenceId);
    const addNode = cachedStatement(db, "INSERT INTO mmdd_nodes (evidence_id, subfield, x, y, z) VALUES (?, ?, ?, ?, ?)");
    for (const { subfield, x, y, z } of nodes) addNode.run(evidenceId, subfield, x, y, z);

    cachedStatement(db, "DELETE FROM mmdd_links WHERE source_id = ? OR target_id = ?").run(evidenceId, evidenceId);
    const addLink = cachedStatement(db, "INSERT INTO mmdd_links (source_id, target_id, relationship_type) VALUES (?, ?, ?)");
    for (const link of parents) addLink.run(link.evidence_id, evidenceId, link.relationship_type);
    for (const link of children) addLink.run(evidenceId, link.evidence_id, link.relationship_type);
  })();
  return get(evidenceId);
}

module.exports = { get, hasEvidence, findPointHolder, replace };

// The only reader and writer of the mmdd_ tables: positions, links, subfields,
// drawings and the public switch of the Mobile Multi Dimensional Diagram.
// routes/mmdd.js calls it, and scripts/generate-sitemap.js reads the switch from
// the database it passes in.
// api/tests/guide-mmdd.test.js fails when another file names these tables, so
// that no other response can pick them up.

const db = require("../config");
const { cachedStatement } = require("./model-helpers");

/**
 * The positions and links of one evidence record.
 *
 * @param {number} evidenceId
 * @returns {?{nodes: object[], parents: object[], children: object[], subfields: string[]}}
 *   null when no evidence record has the id. `subfields` lists every registered
 *   key, which are the only ones that a position can name.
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
    subfields: cachedStatement(db, "SELECT key FROM mmdd_subfields ORDER BY key")
      .all()
      .map((row) => row.key),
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

// Each list is capped (API-8), far above the number of records the diagram holds.
const DIAGRAM_LIMIT = 5000;

/**
 * Every subfield with its place in the whole, for the admin editor.
 *
 * @returns {{key: string, title: string, x: number, y: number, z: number, nodes: number, has_artwork: number}[]}
 */
function listSubfields() {
  return cachedStatement(
    db,
    "SELECT s.key, s.title, s.x, s.y, s.z, COUNT(n.evidence_id) AS nodes, " +
      "EXISTS (SELECT 1 FROM mmdd_artwork a WHERE a.subfield = s.key) AS has_artwork FROM mmdd_subfields s " +
      "LEFT JOIN mmdd_nodes n ON n.subfield = s.key GROUP BY s.key ORDER BY s.key",
  ).all();
}

/**
 * The subfields that hold a published record, for the public feed.
 *
 * @returns {{key: string, title: string, x: number, y: number, z: number}[]}
 */
function listPublishedSubfields() {
  return cachedStatement(
    db,
    "SELECT s.key, s.title, s.x, s.y, s.z FROM mmdd_subfields s WHERE EXISTS (" +
      "SELECT 1 FROM mmdd_nodes n JOIN evidence e ON e.id = n.evidence_id " +
      "WHERE n.subfield = s.key AND e.published_draft = 1) ORDER BY s.key",
  ).all();
}

/**
 * @param {string} key
 * @returns {boolean}
 */
function hasSubfield(key) {
  return Boolean(cachedStatement(db, "SELECT 1 FROM mmdd_subfields WHERE key = ?").get(key));
}

/**
 * Add a subfield, or change its title and place.
 *
 * @param {{key: string, title: string, x: number, y: number, z: number}} subfield
 * @returns {void}
 */
function saveSubfield(subfield) {
  cachedStatement(
    db,
    "INSERT INTO mmdd_subfields (key, title, x, y, z) VALUES (@key, @title, @x, @y, @z) " +
      "ON CONFLICT (key) DO UPDATE SET title = @title, x = @x, y = @y, z = @z",
  ).run(subfield);
}

/**
 * @param {string} key - A subfield that holds no position (routes/mmdd.js checks).
 * @returns {boolean} False when no subfield has the key.
 */
function removeSubfield(key) {
  return cachedStatement(db, "DELETE FROM mmdd_subfields WHERE key = ?").run(key).changes > 0;
}

/**
 * @param {string} key
 * @returns {boolean} True when a position names the subfield.
 */
function subfieldInUse(key) {
  return Boolean(cachedStatement(db, "SELECT 1 FROM mmdd_nodes WHERE subfield = ? LIMIT 1").get(key));
}

/**
 * Put one record on a point of one subfield, or move it there. Its links stay.
 *
 * @param {number} evidenceId
 * @param {{subfield: string, x: number, y: number, z: number}} node
 * @returns {void}
 */
function placeNode(evidenceId, { subfield, x, y, z }) {
  cachedStatement(
    db,
    "INSERT INTO mmdd_nodes (evidence_id, subfield, x, y, z) VALUES (@evidenceId, @subfield, @x, @y, @z) " +
      "ON CONFLICT (evidence_id, subfield) DO UPDATE SET x = @x, y = @y, z = @z",
  ).run({ evidenceId, subfield, x, y, z });
}

// A link belongs to a diagram when either end has a position in its subfield, so
// that a trace can leave one diagram for another. In the public read both ends
// must be published and placed, or the visitor would follow a link to nothing.
const LINKS_SQL =
  "SELECT l.source_id, l.target_id, l.relationship_type FROM mmdd_links l " +
  "JOIN evidence s ON s.id = l.source_id JOIN evidence t ON t.id = l.target_id " +
  "WHERE (l.source_id IN (SELECT evidence_id FROM mmdd_nodes WHERE subfield = @key) " +
  "OR l.target_id IN (SELECT evidence_id FROM mmdd_nodes WHERE subfield = @key)) " +
  "AND (@publishedOnly = 0 OR (s.published_draft = 1 AND t.published_draft = 1 " +
  "AND l.source_id IN (SELECT evidence_id FROM mmdd_nodes) " +
  "AND l.target_id IN (SELECT evidence_id FROM mmdd_nodes))) " +
  "ORDER BY l.source_id, l.target_id LIMIT @limit";

const NODES_SQL =
  "SELECT n.evidence_id, e.title, e.slug, e.primary_verse, n.subfield, n.x, n.y, n.z FROM mmdd_nodes n " +
  "JOIN evidence e ON e.id = n.evidence_id ";

/**
 * One subfield's diagram.
 *
 * @param {string} key
 * @param {boolean} publishedOnly - True for the public feed (API-5).
 * @returns {{subfield: object, artwork: ?object, nodes: object[], links: object[], elsewhere: object[]}|null}
 *   `elsewhere` holds the positions, in other subfields, of linked records that
 *   are not in this one. null when the subfield is unknown, or, in the public
 *   read, holds no published record.
 */
function getDiagram(key, publishedOnly) {
  const subfield = cachedStatement(db, "SELECT key, title, x, y, z FROM mmdd_subfields WHERE key = ?").get(key);
  if (!subfield) return null;
  const params = { key, publishedOnly: publishedOnly ? 1 : 0, limit: DIAGRAM_LIMIT };
  const nodes = cachedStatement(
    db,
    NODES_SQL + "WHERE n.subfield = @key AND (@publishedOnly = 0 OR e.published_draft = 1) ORDER BY n.evidence_id LIMIT @limit",
  ).all(params);
  if (publishedOnly && nodes.length === 0) return null;
  const links = cachedStatement(db, LINKS_SQL).all(params);
  const here = new Set(nodes.map((node) => node.evidence_id));
  const away = links.flatMap((link) => [link.source_id, link.target_id]).filter((id) => !here.has(id));
  const elsewhere = cachedStatement(
    db,
    NODES_SQL + "WHERE n.evidence_id IN (SELECT value FROM json_each(@ids)) AND n.subfield <> @key " +
      "ORDER BY n.evidence_id, n.subfield LIMIT @limit",
  ).all({ ids: JSON.stringify([...new Set(away)]), key, limit: DIAGRAM_LIMIT });
  return { subfield, artwork: getArtwork(key), nodes, links, elsewhere };
}

/**
 * The records with no position in a subfield, which the editor can place there.
 *
 * @param {string} key
 * @returns {{evidence_id: number, title: string}[]}
 */
function listUnplaced(key) {
  return cachedStatement(
    db,
    "SELECT id AS evidence_id, title FROM evidence WHERE id NOT IN " +
      "(SELECT evidence_id FROM mmdd_nodes WHERE subfield = ?) ORDER BY title LIMIT ?",
  ).all(key, DIAGRAM_LIMIT);
}

/**
 * @param {string} key
 * @returns {?object} The subfield's drawing, or null when none is uploaded.
 */
function getArtwork(key) {
  const row = cachedStatement(db, "SELECT artwork FROM mmdd_artwork WHERE subfield = ?").get(key);
  return row ? JSON.parse(row.artwork) : null;
}

/**
 * @param {string} key - A registered subfield (routes/mmdd.js checks).
 * @param {object} artwork - Accepted by lib/mmdd-artwork.js.
 * @returns {void}
 */
function saveArtwork(key, artwork) {
  cachedStatement(
    db,
    "INSERT INTO mmdd_artwork (subfield, artwork) VALUES (?, ?) ON CONFLICT (subfield) DO UPDATE SET artwork = excluded.artwork",
  ).run(key, JSON.stringify(artwork));
}

/**
 * @param {string} key
 * @returns {boolean} False when the subfield has no drawing.
 */
function removeArtwork(key) {
  return cachedStatement(db, "DELETE FROM mmdd_artwork WHERE subfield = ?").run(key).changes > 0;
}

/**
 * Whether the public diagram is switched on.
 *
 * @param {import("better-sqlite3").Database} [database] - scripts/generate-sitemap.js passes its own.
 * @returns {boolean}
 */
function isPublic(database = db) {
  return cachedStatement(database, "SELECT public FROM mmdd_settings WHERE id = 1").get()?.public === 1;
}

/**
 * @param {boolean} visible
 * @returns {void}
 */
function setPublic(visible) {
  cachedStatement(
    db,
    "INSERT INTO mmdd_settings (id, public) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET public = excluded.public",
  ).run(visible ? 1 : 0);
}

/**
 * Where a published record sits, so that a visitor's address can open on it.
 *
 * @param {string} slug
 * @returns {{evidence_id: number, subfield: string, x: number, y: number, z: number}[]}
 */
function findRecordPositions(slug) {
  return cachedStatement(
    db,
    "SELECT n.evidence_id, n.subfield, n.x, n.y, n.z FROM mmdd_nodes n JOIN evidence e ON e.id = n.evidence_id " +
      "WHERE e.slug = ? AND e.published_draft = 1 ORDER BY n.subfield LIMIT ?",
  ).all(slug, DIAGRAM_LIMIT);
}

module.exports = {
  getArtwork,
  saveArtwork,
  removeArtwork,
  isPublic,
  setPublic,
  findRecordPositions,
  get,
  hasEvidence,
  findPointHolder,
  replace,
  listSubfields,
  listPublishedSubfields,
  hasSubfield,
  saveSubfield,
  removeSubfield,
  subfieldInUse,
  placeNode,
  getDiagram,
  listUnplaced,
};

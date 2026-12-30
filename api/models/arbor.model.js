// Arbor data access — all SQL for `arbor_edges` and `arbor_nodes` lives here.
// It also reads `evidence` (Evidence records) for node text and publish state.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.

const db = require("../config");
const { pickWritable, runUpdate, cachedStatement } = require("./model-helpers");
const ERRORS = require("../lib/error-codes");
const { plainText } = require("../lib/rich-text-document");

// Named columns, not SELECT * (SQL-9). A new column in
// database/schema.sql reaches a response only after it is added here.
const NODE_COLUMNS = "id, evidence_id, x, y, created_at, updated_at";

// Columns the admin is allowed to write for arbor edge creation/updates.
const WRITABLE_COLUMNS = [
  "source_id",
  "target_id",
  "relationship_type",
  "sort_order",
  "waypoints",
];

// Upper bound on stored bend points per edge (re-route grid-snap feature).
const MAX_WAYPOINTS = 20;

/**
 * Validate a waypoints array: must be an array of at most MAX_WAYPOINTS
 * `{x, y}` objects with finite numeric coordinates. Throws an Error with
 * `.code === ERRORS.INVALID_JSON.code` on any violation (SQL-3/JS-2: never
 * let malformed shape reach the database).
 *
 * @param {*} waypoints
 */
function validateWaypoints(waypoints) {
  if (!Array.isArray(waypoints) || waypoints.length > MAX_WAYPOINTS) {
    throwInvalidWaypoints();
  }
  for (const point of waypoints) {
    if (
      !point ||
      typeof point !== "object" ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y)
    ) {
      throwInvalidWaypoints();
    }
  }
}

function throwInvalidWaypoints() {
  const err = new Error(ERRORS.INVALID_JSON.message);
  err.code = ERRORS.INVALID_JSON.code;
  throw err;
}

/**
 * Whitelist an edge create/update payload and JSON-encode `waypoints` for
 * storage, validating its shape first. `waypoints: null` (clear re-routing)
 * passes through unchanged; an absent `waypoints` key leaves existing
 * routing untouched on update.
 *
 * @param {object} data
 * @returns {object} row ready for INSERT/UPDATE
 */
function prepareEdgeRow(data) {
  const row = pickWritable(data, WRITABLE_COLUMNS);
  if ("waypoints" in row && row.waypoints !== null) {
    validateWaypoints(row.waypoints);
    row.waypoints = JSON.stringify(row.waypoints);
  }
  return row;
}

/**
 * Parse the raw `waypoints` TEXT column into an array in place. Missing or
 * malformed data falls back to `null` (default orthogonal routing) rather
 * than throwing — a bad row must never break rendering (JS-2).
 *
 * @param {object|undefined} row
 * @returns {object|undefined} the same row, `waypoints` replaced by an array or null
 */
function parseEdgeRow(row) {
  if (!row) return row;
  if (!row.waypoints) {
    row.waypoints = null;
    return row;
  }
  try {
    const parsed = JSON.parse(row.waypoints);
    validateWaypoints(parsed);
    row.waypoints = parsed;
  } catch (_err) {
    row.waypoints = null;
  }
  return row;
}

/**
 * Get all edges in the arbor diagram, ordered for rendering.
 * Includes both source and target evidence titles for display.
 */
function getAllEdges() {
  const sql = `
        SELECT
            ae.id,
            ae.source_id,
            ae.target_id,
            ae.relationship_type,
            ae.sort_order,
            ae.waypoints,
            ae.created_at,
            s.title AS source_title,
            t.title AS target_title
        FROM arbor_edges ae
        LEFT JOIN evidence s ON ae.source_id = s.id
        LEFT JOIN evidence t ON ae.target_id = t.id
        ORDER BY ae.sort_order, ae.created_at
    `;
  return cachedStatement(db, sql).all().map(parseEdgeRow);
}

/**
 * Get edges originating from a specific evidence node (parent → children).
 * Includes target evidence titles for display.
 */
function getOutgoingEdges(sourceId) {
  const sql = `
        SELECT
            ae.id,
            ae.source_id,
            ae.target_id,
            ae.relationship_type,
            ae.sort_order,
            ae.waypoints,
            ae.created_at,
            t.title AS target_title
        FROM arbor_edges ae
        LEFT JOIN evidence t ON ae.target_id = t.id
        WHERE ae.source_id = ?
        ORDER BY ae.sort_order, ae.created_at
    `;
  return db.prepare(sql).all(sourceId).map(parseEdgeRow);
}

/**
 * Get edges pointing to a specific evidence node (children → parent).
 * Includes source evidence titles for display.
 */
function getIncomingEdges(targetId) {
  const sql = `
        SELECT
            ae.id,
            ae.source_id,
            ae.target_id,
            ae.relationship_type,
            ae.sort_order,
            ae.waypoints,
            ae.created_at,
            s.title AS source_title
        FROM arbor_edges ae
        LEFT JOIN evidence s ON ae.source_id = s.id
        WHERE ae.target_id = ?
        ORDER BY ae.sort_order, ae.created_at
    `;
  return db.prepare(sql).all(targetId).map(parseEdgeRow);
}

/**
 * Get a single arbor edge by id. Returns the edge with evidence titles included.
 */
function getById(id) {
  const sql = `
        SELECT
            ae.id,
            ae.source_id,
            ae.target_id,
            ae.relationship_type,
            ae.sort_order,
            ae.waypoints,
            ae.created_at,
            s.title AS source_title,
            t.title AS target_title
        FROM arbor_edges ae
        LEFT JOIN evidence s ON ae.source_id = s.id
        LEFT JOIN evidence t ON ae.target_id = t.id
        WHERE ae.id = ?
    `;
  return parseEdgeRow(cachedStatement(db, sql).get(id));
}

/**
 * Create a new arbor edge. Returns the created edge with evidence titles included.
 */
function create(data) {
  const row = prepareEdgeRow(data);

  const columns = Object.keys(row);
  const placeholders = columns.map((column) => `@${column}`);

  const result = db
    .prepare(
      `INSERT INTO arbor_edges (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
    )
    .run(row);

  return getById(result.lastInsertRowid);
}

/**
 * Update an existing arbor edge. Only writable fields present in `data` are changed.
 * Returns the updated edge with evidence titles, or undefined if no edge has that id.
 */
function update(id, data) {
  if (!getById(id)) return undefined;

  const row = prepareEdgeRow(data);
  runUpdate(db, "arbor_edges", row, id);

  return getById(id);
}

/**
 * Delete an arbor edge by id. Returns true if a row was removed.
 */
function remove(id) {
  const result = db.prepare("DELETE FROM arbor_edges WHERE id = ?").run(id);
  return result.changes > 0;
}

/**
 * Reorder edges within a source node (drag-to-reorder in the diagram).
 * Accepts an array of {id, sort_order} objects.
 */
function reorderEdges(edges) {
  const stmt = db.prepare(
    "UPDATE arbor_edges SET sort_order = @sort_order WHERE id = @id",
  );
  const transaction = db.transaction(() => {
    for (const edge of edges) {
      stmt.run(edge);
    }
  });
  transaction();
  return edges.length;
}

const PUBLIC_SUMMARY_LENGTH = 160;

/**
 * The start of a plain-text description, cut at the last whole word within
 * PUBLIC_SUMMARY_LENGTH characters and ended with an ellipsis when cut.
 *
 * @param {string} plain - Plain text with no footnote text.
 * @returns {string}
 */
function shortSummary(plain) {
  const text = plain.replace(/\s+/g, " ").trim();
  if (text.length <= PUBLIC_SUMMARY_LENGTH) return text;
  const cut = text.slice(0, PUBLIC_SUMMARY_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.]+$/, "")}…`;
}

/**
 * Plain text of an evidence description document with footnote text left out,
 * since a node excerpt cannot show a note.
 *
 * @param {string|null} body - The stored description document (JSON text).
 * @returns {string}
 */
function teaserOf(body) {
  return body ? plainText(body, "description", { footnotes: false }) : "";
}

/**
 * Get full arbor graph: all edges plus the unique evidence nodes involved.
 * Returns { nodes: Array, edges: Array }.
 * Nodes include id, title, slug, primary_verse, and description.
 *
 * The public diagram gets a short plain-text description: the first
 * PUBLIC_SUMMARY_LENGTH characters of description_plain, cut at a word. The
 * full rich-text JSON made up about four fifths of the public feed, and the
 * public page only ever shows a line or two of it (D-351). The admin editor
 * (includeDrafts) still gets the full description.
 *
 * @param {Object} [opts]
 * @param {boolean} [opts.includeDrafts=false] - When true, draft evidence is included
 *   alongside published (for admin editors). The public frontend receives only
 *   published evidence.
 */
function getNodesAndEdges({ includeDrafts } = {}) {
  const edges = getAllEdges();

  const idSet = new Set();
  for (const edge of edges) {
    idSet.add(edge.source_id);
    idSet.add(edge.target_id);
  }

  // A node placed with no edge has left the holding pen, so without these rows
  // it would show nowhere.
  const placedRows = cachedStatement(
    db,
    "SELECT evidence_id FROM arbor_nodes",
  ).all();
  for (const row of placedRows) {
    idSet.add(row.evidence_id);
  }

  // The admin canvas also gets unplaced evidence, so nothing is hidden from an editor.
  if (includeDrafts) {
    for (const row of cachedStatement(db, "SELECT id FROM evidence").all()) {
      idSet.add(row.id);
    }
  }

  // The ids go in as one JSON value, so the statement text is fixed and cacheable.
  const rows = cachedStatement(
    db,
    `SELECT e.id, e.title, e.slug, e.primary_verse, e.description, e.published_draft, an.x, an.y
       FROM evidence e
       LEFT JOIN arbor_nodes an ON an.evidence_id = e.id
      WHERE e.id IN (SELECT value FROM json_each(?))`,
  ).all(JSON.stringify([...idSet]));
  const rowsById = new Map(rows.map((row) => [row.id, row]));

  // Node order follows idSet (edge ends first), not the order of the query.
  const nodes = [...idSet]
    .map((id) => rowsById.get(id))
    .filter((row) => row && (includeDrafts || row.published_draft === 1))
    .map((row) =>
      includeDrafts ? row : { ...row, description: shortSummary(teaserOf(row.description)) },
    );

  const nodeIds = new Set(nodes.map((n) => n.id));
  const filteredEdges = edges.filter(
    (e) => nodeIds.has(e.source_id) && nodeIds.has(e.target_id),
  );

  return { nodes, edges: filteredEdges };
}

/* ── Node position persistence ───────────────────────────────────────────────── */

/**
 * Insert or update the canvas position of an arbor node.
 *
 * @param {number} evidenceId
 * @param {number} x
 * @param {number} y
 * @returns {Object} the upserted row
 */
function upsertNodePosition(evidenceId, x, y) {
  const sql = `
        INSERT INTO arbor_nodes (evidence_id, x, y)
        VALUES (?, ?, ?)
        ON CONFLICT(evidence_id) DO UPDATE SET
            x = excluded.x,
            y = excluded.y,
            updated_at = CURRENT_TIMESTAMP
    `;
  db.prepare(sql).run(evidenceId, x, y);
  return db
    .prepare("SELECT " + NODE_COLUMNS + " FROM arbor_nodes WHERE evidence_id = ?")
    .get(evidenceId);
}

/**
 * Remove a node from the arbor canvas (does not delete the evidence record).
 *
 * @param {number} evidenceId
 * @returns {boolean} true if a row was removed
 */
function removeNode(evidenceId) {
  const result = db
    .prepare("DELETE FROM arbor_nodes WHERE evidence_id = ?")
    .run(evidenceId);
  return result.changes > 0;
}

/**
 * Get the saved position for a single node.
 *
 * @param {number} evidenceId
 * @returns {{ x: number, y: number }|undefined}
 */
function getNodePosition(evidenceId) {
  return db
    .prepare("SELECT x, y FROM arbor_nodes WHERE evidence_id = ?")
    .get(evidenceId);
}

/**
 * Get evidence records that have no arbor_node row (unplaced on the canvas),
 * ordered by title. Drafts are included so admins can place them from the
 * holding pen. Each row carries id, title, slug, primary_verse, and
 * published_draft for badge rendering.
 *
 * @returns {Array<Object>}
 */
function getUnplacedEvidence() {
  const sql = `
        SELECT e.id, e.title, e.slug, e.primary_verse, e.published_draft
        FROM evidence e
        LEFT JOIN arbor_nodes an ON e.id = an.evidence_id
        WHERE an.evidence_id IS NULL
        ORDER BY e.title COLLATE NOCASE
    `;
  return db.prepare(sql).all();
}

module.exports = {
  getAllEdges,
  getOutgoingEdges,
  getIncomingEdges,
  getById,
  create,
  update,
  remove,
  reorderEdges,
  getNodesAndEdges,
  upsertNodePosition,
  removeNode,
  getNodePosition,
  getUnplacedEvidence,
};

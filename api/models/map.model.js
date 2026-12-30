// Map data access — all SQL for the `maps` and `place_pins` tables lives here.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.
//
// An evidence record has at most one pin, stored as latitude and longitude. Each
// map in the pin's map_keys gets its x and y from lib/map-geo.js at read time.

const db = require("../config");
const { pickWritable, runUpdate, cachedStatement } = require("./model-helpers");
const { latLngToPercent, isInBounds } = require("../lib/map-geo");
// Sites belong to the Archaeological sites module, so its model reads them.
const { getPlacedSites } = require("./site.model");

// Columns the admin is allowed to write for map creation/updates.
// Named columns, not SELECT * (SQL-9). A new column in
// database/schema.sql reaches a response only after it is added here.
const MAP_WRITABLE_COLUMNS = [
  "map_key",
  "map_name",
  "description",
  "image_path",
];

const ALL_COLUMNS = "id, map_key, map_name, description, image_path";

// The gospel categories whose records can have a pin. routes/maps.js refuses a
// pin for any other, and the category choice of the unpinned list in
// admin/diagrams/maps.html offers these values, or records there cannot be found.
const PINNABLE_CATEGORIES = ["events", "miracles", "objects", "people", "places", "sermons", "aphorisms", "discourses"];

// Constants only, never input (SQL-4). A record with no category does not match.
const IS_PINNABLE = `e.gospel_category IN (${PINNABLE_CATEGORIES.map((category) => `'${category}'`).join(", ")})`;

// The category is tested at read time too, so a record that moves to a category
// without pins loses its marker without losing its position.
const PINS_SQL = `
    SELECT pp.evidence_id, pp.lat, pp.lng, pp.map_keys,
           e.title, e.slug, e.timeline_era, e.gospel_category, e.published_draft,
           e.map_location, e.primary_verse
    FROM place_pins pp
    JOIN evidence e ON e.id = pp.evidence_id
    WHERE ${IS_PINNABLE}
      AND instr(',' || pp.map_keys || ',', ',' || ? || ',') > 0
      AND (? = 1 OR e.published_draft = 1)
    ORDER BY e.title, e.id
    LIMIT 1000
`;

// The field names are a contract with frontend/assets/js/maps/maps-render.js
// and admin/assets/js/admin-maps/maps-pins.js. `id` is the evidence id.
function toMapPin(row, map) {
  const { x, y } = latLngToPercent(map.map_key, row.lat, row.lng);
  return {
    id: row.evidence_id,
    map_id: map.id,
    evidence_id: row.evidence_id,
    label: row.title,
    x,
    y,
    lat: row.lat,
    lng: row.lng,
    map_keys: row.map_keys,
    evidence_title: row.title,
    evidence_slug: row.slug,
    timeline_era: row.timeline_era,
    gospel_category: row.gospel_category,
    map_location: row.map_location,
    primary_verse: row.primary_verse,
    evidence_published: row.published_draft,
  };
}

// latLngToPercent throws for a map with no bounds, such as one an admin adds,
// and no pin can name such a map.
function getMapPins(map, includeDrafts) {
  return cachedStatement(db, PINS_SQL)
    .all(map.map_key, includeDrafts ? 1 : 0)
    .map((row) => toMapPin(row, map));
}

// Published sites inside the map's bounds, with the fields that the public
// maps-render.js reads. A site has no map_keys: its position alone decides.
function getMapSites(map) {
  return getPlacedSites()
    .filter((site) => isInBounds(map.map_key, site.latitude, site.longitude))
    .map((site) => ({
      id: site.id,
      slug: site.slug,
      title: site.title,
      location: site.location || site.modern_name,
      ...latLngToPercent(map.map_key, site.latitude, site.longitude),
    }));
}

/**
 * Get all maps with their pin counts for listing.
 */
function getAllMaps() {
  const sql = `
        SELECT
            m.id,
            m.map_key,
            m.map_name,
            m.description,
            m.image_path,
            (SELECT COUNT(*)
               FROM place_pins pp
               JOIN evidence e ON e.id = pp.evidence_id AND ${IS_PINNABLE}
              WHERE instr(',' || pp.map_keys || ',', ',' || m.map_key || ',') > 0) AS pin_count
        FROM maps m
        ORDER BY m.map_key
    `;
  return cachedStatement(db, sql).all();
}

/**
 * Get a single map by id with all associated pins and evidence data.
 * When `includeDrafts` is false (the default), pins linked to draft evidence
 * are excluded.
 *
 * @param {number} id
 * @param {Object} [opts]
 * @param {boolean} [opts.includeDrafts=false]
 * @returns {Object|undefined}
 */
function getMapById(id, { includeDrafts } = {}) {
  const map = db.prepare("SELECT " + ALL_COLUMNS + " FROM maps WHERE id = ?").get(id);
  if (!map) return undefined;

  return { ...map, pins: getMapPins(map, includeDrafts) };
}

/**
 * Get a map by its unique key (e.g., 'galilee', 'jerusalem').
 * When `includeDrafts` is false (the default), pins linked to draft evidence
 * are excluded from the result. `sites` holds published sites only, whatever
 * `includeDrafts` says.
 *
 * @param {string} mapKey
 * @param {Object} [opts]
 * @param {boolean} [opts.includeDrafts=false]
 * @returns {Object|undefined}
 */
function getMapByKey(mapKey, { includeDrafts } = {}) {
  const map = cachedStatement(db, "SELECT " + ALL_COLUMNS + " FROM maps WHERE map_key = ?").get(mapKey);
  if (!map) return undefined;

  return { ...map, pins: getMapPins(map, includeDrafts), sites: getMapSites(map) };
}

/**
 * Create a new map. Returns the created map (without pins).
 */
function createMap(data) {
  const row = pickWritable(data, MAP_WRITABLE_COLUMNS);

  const columns = Object.keys(row);
  const placeholders = columns.map((column) => `@${column}`);

  const result = db
    .prepare(
      `INSERT INTO maps (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
    )
    .run(row);

  return getMapById(result.lastInsertRowid);
}

/**
 * Update an existing map. Only writable fields in `data` are changed.
 * Returns the updated map, or undefined if not found.
 */
function updateMap(id, data) {
  if (!getMapById(id)) return undefined;

  const row = pickWritable(data, MAP_WRITABLE_COLUMNS);

  runUpdate(db, "maps", row, id);
  return getMapById(id);
}

/**
 * Delete a map by id. Returns true if removed. A pin keeps the map's key in its
 * map_keys, and shows there again if the map returns.
 */
function removeMap(id) {
  const result = db.prepare("DELETE FROM maps WHERE id = ?").run(id);
  return result.changes > 0;
}

/**
 * @param {number} evidenceId
 * @returns {{evidence_id: number, lat: number, lng: number, map_keys: string}|undefined}
 */
function getPin(evidenceId) {
  return cachedStatement(db, "SELECT evidence_id, lat, lng, map_keys FROM place_pins WHERE evidence_id = ?").get(evidenceId);
}

/**
 * Pin an evidence record, or move its pin. routes/maps.js checks the record, the
 * keys and the bounds first.
 *
 * @param {number} evidenceId
 * @param {{lat: number, lng: number, map_keys: string}} pin
 * @returns {object} The stored pin, with `id` set to the evidence id.
 */
function savePin(evidenceId, { lat, lng, map_keys }) {
  cachedStatement(db, `
    INSERT INTO place_pins (evidence_id, lat, lng, map_keys) VALUES (?, ?, ?, ?)
    ON CONFLICT (evidence_id) DO UPDATE SET lat = excluded.lat, lng = excluded.lng, map_keys = excluded.map_keys
  `).run(evidenceId, lat, lng, map_keys);
  return { id: evidenceId, ...getPin(evidenceId) };
}

/**
 * @param {number} evidenceId
 * @returns {boolean} True when a pin was removed.
 */
function removePin(evidenceId) {
  return cachedStatement(db, "DELETE FROM place_pins WHERE evidence_id = ?").run(evidenceId).changes > 0;
}

/**
 * The records that can have a pin and have none, drafts included, for the
 * editor's holding pen (admin/assets/js/admin-maps/maps-holding-pen.js), which
 * filters them by gospel_category.
 *
 * @returns {Array<{id: number, title: string, slug: string, timeline_era: ?string, gospel_category: string}>}
 */
function getUnplacedEvidence() {
  return cachedStatement(db, `
    SELECT e.id, e.title, e.slug, e.timeline_era, e.gospel_category
    FROM evidence e
    WHERE ${IS_PINNABLE}
      AND NOT EXISTS (SELECT 1 FROM place_pins pp WHERE pp.evidence_id = e.id)
    ORDER BY e.title
    LIMIT 1000
  `).all();
}

module.exports = {
  PINNABLE_CATEGORIES,
  getAllMaps,
  getMapById,
  getMapByKey,
  createMap,
  updateMap,
  removeMap,
  getPin,
  savePin,
  removePin,
  getUnplacedEvidence,
};

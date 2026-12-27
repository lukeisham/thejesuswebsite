// Maps HTTP routes. This file only handles the request/response layer:
// parse input, call the model, shape the response. All SQL lives in the model.

const express = require("express");
const mapModel = require("../models/map.model");
const evidenceModel = require("../models/evidence.model");
const { getMapKeys, isInBounds, percentToLatLng } = require("../lib/map-geo");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam } = require("../lib/request-params");

const router = express.Router();

// GET /maps — list all maps
router.get("/", (req, res) => {
  try {
    const items = mapModel.getAllMaps();
    res.json(items);
  } catch (error) {
    console.error("GET /maps failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// ── Pin endpoints ────────────────────────────────────────────────────────────
// One pin for each evidence record of a pinnable category. The editor
// (admin/assets/js/admin-maps/) calls these, on the Maps page and, through
// admin-evidence-pin-field.js, on the evidence edit page.

// A click or drag gives x and y on one map (`map_key`); a typed position gives
// lat and lng. Returns null when neither is a usable point.
function readPoint({ lat, lng, x, y, map_key }) {
  if (lat != null || lng != null) {
    const point = { lat: Number(lat ?? NaN), lng: Number(lng ?? NaN) };
    return Number.isFinite(point.lat) && Number.isFinite(point.lng) ? point : null;
  }
  const onMap = getMapKeys().includes(map_key) && [x, y].every((n) => typeof n === "number" && n >= 0 && n <= 100);
  return onMap ? percentToLatLng(map_key, x, y) : null;
}

// The maps the body names, or the pin's own maps. The map that a point was
// drawn on is always among them, or the marker would vanish where it was put.
function readMapKeys({ map_keys, map_key }, pin) {
  const named = map_keys ?? pin?.map_keys.split(",") ?? [];
  if (!Array.isArray(named)) return null;
  const wanted = new Set(map_key ? [...named, map_key] : named);
  if (wanted.size === 0 || [...wanted].some((key) => !getMapKeys().includes(key))) return null;
  return getMapKeys().filter((key) => wanted.has(key));
}

// GET /maps/places/:evidenceId — one record's pin, or null, with what the pin
// form of admin-evidence-pin-field.js offers (admin only)
router.get("/places/:evidenceId", requireAuth, (req, res) => {
  try {
    const evidenceId = parseIdParam(req, res, "evidenceId");
    if (evidenceId === null) return;
    res.json({
      pin: mapModel.getPin(evidenceId) ?? null,
      maps: mapModel.getAllMaps().map(({ map_key, map_name }) => ({ map_key, map_name })),
      pinnable_categories: mapModel.PINNABLE_CATEGORIES,
    });
  } catch (error) {
    console.error("GET /maps/places/:evidenceId failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /maps/places/:evidenceId — pin an evidence record or move its pin (admin only)
router.put("/places/:evidenceId", requireAuth, (req, res) => {
  try {
    const evidenceId = parseIdParam(req, res, "evidenceId");
    if (evidenceId === null) return;
    const record = evidenceModel.getById(evidenceId);
    if (!record) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "evidence", id: evidenceId });
    }
    if (!mapModel.PINNABLE_CATEGORIES.includes(record.gospel_category)) {
      return sendError(res, ERRORS.CATEGORY_NOT_PINNABLE, { id: evidenceId });
    }
    const point = readPoint(req.body);
    if (!point) return sendError(res, ERRORS.INVALID_COORDINATES);
    const keys = readMapKeys(req.body, mapModel.getPin(evidenceId));
    if (!keys) return sendValidationError(res, "map_keys", ERRORS.INVALID_PLACE_MAP_KEYS);
    const outside = keys.filter((key) => !isInBounds(key, point.lat, point.lng));
    if (outside.length > 0) {
      return sendError(res, ERRORS.INVALID_COORDINATES, {
        detail: `(${point.lat}, ${point.lng}) is outside the ${outside.join(", ")} map.`,
      });
    }
    res.json(mapModel.savePin(evidenceId, { ...point, map_keys: keys.join(",") }));
  } catch (error) {
    console.error("PUT /maps/places/:evidenceId failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /maps/places/:evidenceId — remove a record's pin from every map (admin only)
router.delete("/places/:evidenceId", requireAuth, (req, res) => {
  try {
    const evidenceId = parseIdParam(req, res, "evidenceId");
    if (evidenceId === null) return;
    if (!mapModel.removePin(evidenceId)) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "pin", id: evidenceId });
    }
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /maps/places/:evidenceId failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /maps/admin/unplaced — pinnable records with no pin (admin only)
router.get("/admin/unplaced", requireAuth, (req, res) => {
  try {
    res.json(mapModel.getUnplacedEvidence());
  } catch (error) {
    console.error("GET /maps/admin/unplaced failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /maps/admin/:map_key — single map including draft-evidence pins (admin only)
// Must be registered above GET /:map_key to avoid Express matching "admin" as a map_key.
router.get("/admin/:map_key", requireAuth, (req, res) => {
  try {
    const item = mapModel.getMapByKey(req.params.map_key, {
      includeDrafts: true,
    });
    if (!item)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, {
        entity: "map",
        map_key: req.params.map_key,
      });
    res.json(item);
  } catch (error) {
    console.error("GET /maps/admin/:map_key failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /maps/:map_key — single map by map_key (unique identifier, published evidence only)
router.get("/:map_key", (req, res) => {
  try {
    const item = mapModel.getMapByKey(req.params.map_key);
    if (!item)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, {
        entity: "map",
        map_key: req.params.map_key,
      });
    res.json(item);
  } catch (error) {
    console.error("GET /maps/:map_key failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// POST /maps — create new map (admin only)
router.post("/", requireAuth, (req, res) => {
  try {
    if (!req.body.map_key || !req.body.map_name) {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, {
        fields: ["map_key", "map_name"].filter((f) => !req.body[f]),
      });
    }
    const created = mapModel.createMap(req.body);
    res.status(201).json(created);
  } catch (error) {
    console.error("POST /maps failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /maps/:id — update map (admin only)
router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    // Reject empty map_name (JS-2: validate inputs)
    if (
      req.body.map_name !== undefined &&
      String(req.body.map_name).trim() === ""
    ) {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, {
        field: "map_name",
      });
    }
    const updated = mapModel.updateMap(id, req.body);
    if (!updated)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, {
        entity: "map",
        id: req.params.id,
      });
    res.json(updated);
  } catch (error) {
    console.error("PUT /maps/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /maps/:id — remove map (admin only)
router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const removed = mapModel.removeMap(id);
    if (!removed)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, {
        entity: "map",
        id: req.params.id,
      });
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /maps/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

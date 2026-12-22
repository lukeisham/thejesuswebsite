// Map label HTTP routes, mounted at /map-labels by server.js. All SQL lives in
// models/map-label.model.js. services/record-saves.js records each PUT.

const express = require("express");
const mapLabelModel = require("../models/map-label.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam } = require("../lib/request-params");

const router = express.Router();

// Trims the names and turns a blank optional value into NULL, so that "no name
// yet" has one stored form, which the admin filter counts.
function readChanges(req, res) {
  const fixed = Object.keys(req.body).find((key) => !mapLabelModel.WRITABLE_COLUMNS.includes(key));
  if (fixed !== undefined) {
    sendValidationError(res, fixed, ERRORS.FIXED_MAP_LABEL_FIELD);
    return null;
  }

  const changes = {};
  for (const [key, value] of Object.entries(req.body)) {
    if (value !== null && typeof value !== "string") {
      const code = key === "pleiades_number" ? ERRORS.INVALID_PLEIADES_NUMBER : ERRORS.INVALID_BIBLICAL_NAME;
      sendValidationError(res, key, code);
      return null;
    }
    changes[key] = value?.trim() || null;
  }

  if ("popular_name" in changes && changes.popular_name === null) {
    sendValidationError(res, "popular_name", ERRORS.MISSING_MAP_LABEL_NAME);
    return null;
  }
  if (changes.pleiades_number && !/^\d+$/.test(changes.pleiades_number)) {
    sendValidationError(res, "pleiades_number", ERRORS.INVALID_PLEIADES_NUMBER);
    return null;
  }
  return changes;
}

function sendList(res, route) {
  try {
    res.json(mapLabelModel.list());
  } catch (error) {
    console.error(`GET ${route} failed:`, error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
}

// GET /map-labels — every label. A label has no draft state.
router.get("/", (req, res) => sendList(res, "/map-labels"));

// GET /map-labels/admin — the same list for the editor. It answers 401 without
// a session, so the editor does not open for a signed-out visitor.
router.get("/admin", requireAuth, (req, res) => sendList(res, "/map-labels/admin"));

// PUT /map-labels/:id — change the names and Pleiades number only (admin only).
router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const changes = readChanges(req, res);
    if (changes === null) return;
    const updated = mapLabelModel.update(id, changes);
    if (!updated) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "map label", id: req.params.id });
    }
    res.json(updated);
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return sendValidationError(res, "popular_name", ERRORS.DUPLICATE_MAP_LABEL_NAME);
    }
    console.error("PUT /map-labels/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

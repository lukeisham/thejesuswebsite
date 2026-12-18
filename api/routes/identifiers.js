// Identifiers HTTP routes, mounted at /identifiers by the API wiring.
// admin/assets/js/admin-identifiers.js calls the admin list and the writes.

const express = require("express");
const identifiersModel = require("../models/identifiers.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams, refuseStateChange } = require("../lib/request-params");

const router = express.Router();

router.get("/", (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    const items = identifiersModel.getAllPublished(req.query);
    res.json(items);
  } catch (error) {
    console.error("GET /identifiers failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// Registered before /:id, or the parameter swallows this path (API-7).
router.get("/admin", requireAuth, (req, res) => {
  try {
    const items = identifiersModel.getAllAdmin();
    res.json(items);
  } catch (error) {
    console.error("GET /identifiers/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// Returns a draft row too, so it needs a session (API-5).
router.get("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const item = identifiersModel.getById(id);
    if (!item) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "identifier", id: req.params.id });
    res.json(item);
  } catch (error) {
    console.error("GET /identifiers/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.post("/", requireAuth, (req, res) => {
  try {
    const badField = identifiersModel.findWrongTypeField(req.body);
    if (badField) return sendValidationError(res, badField, ERRORS.INVALID_BODY_FIELD);
    if (!identifiersModel.hasWritableField(req.body))
      return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: [] });
    const created = identifiersModel.create(req.body);
    res.status(201).json(created);
  } catch (error) {
    console.error("POST /identifiers failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (refuseStateChange(req, res)) return;
    const badField = identifiersModel.findWrongTypeField(req.body);
    if (badField) return sendValidationError(res, badField, ERRORS.INVALID_BODY_FIELD);
    const updated = identifiersModel.update(id, req.body);
    if (!updated)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "identifier", id: req.params.id });
    res.json(updated);
  } catch (error) {
    console.error("PUT /identifiers/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const removed = identifiersModel.remove(id);
    if (!removed)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "identifier", id: req.params.id });
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /identifiers/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

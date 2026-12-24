// Historiography HTTP routes. This file only handles the request/response layer:
// parse input, call the model, shape the response. All SQL lives in the model.
// POST and PUT run validateJournalFields() first (lib/journal-field-validation.js):
// it checks the slug and the type of every writable column before the model.

const express = require("express");
const historiographyModel = require("../models/historiography.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendRichTextError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams, refuseStateChange } = require("../lib/request-params");
const { validateJournalFields, HISTORIOGRAPHY_COLUMNS } = require("../lib/journal-field-validation");

const router = express.Router();

// GET /historiography — public list of published historiography items
router.get("/", (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    const items = historiographyModel.getAllPublished(req.query);
    res.json(items);
  } catch (error) {
    console.error("GET /historiography failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /historiography/admin — full list (published + drafts) for the admin
// table. Auth-gated so drafts never leak on the public /historiography route.
router.get("/admin", requireAuth, (req, res) => {
  try {
    const items = historiographyModel.getAllAdmin();
    res.json(items);
  } catch (error) {
    console.error("GET /historiography/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /historiography/admin/:id — admin detail by id (must come before /:slug)
router.get("/admin/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const item = historiographyModel.getAdminById(id);
    if (!item)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "historiography", id: req.params.id });
    res.json(item);
  } catch (error) {
    console.error("GET /historiography/admin/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /historiography/:slug — public single item by slug
router.get("/:slug", (req, res) => {
  try {
    const item = historiographyModel.getDetailBySlug(req.params.slug);
    if (!item)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "historiography", slug: req.params.slug });
    res.json(item);
  } catch (error) {
    console.error("GET /historiography/:slug failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// POST /historiography — create new historiography item (admin only)
router.post("/", requireAuth, (req, res) => {
  try {
    if (!req.body.slug) {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: ["slug"] });
    }
    const problem = validateJournalFields(req.body, { allowStrength: false, columns: HISTORIOGRAPHY_COLUMNS });
    if (problem) {
      return sendValidationError(res, problem.field, problem.errorDef, problem.extra);
    }
    const created = historiographyModel.createComposite(req.body);
    res.status(201).json(created);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("POST /historiography failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /historiography/:id — update historiography item (admin only)
router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (refuseStateChange(req, res)) return;
    const stored = historiographyModel.getById(id);
    const problem = validateJournalFields(req.body, { allowStrength: false, columns: HISTORIOGRAPHY_COLUMNS, storedSlug: stored?.slug });
    if (problem) {
      return sendValidationError(res, problem.field, problem.errorDef, problem.extra);
    }
    const updated = historiographyModel.updateComposite(
      id,
      req.body,
    );
    if (!updated)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "historiography", id: req.params.id });
    res.json(updated);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("PUT /historiography/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /historiography/:id — remove historiography item (admin only)
router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const removed = historiographyModel.remove(id);
    if (!removed)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "historiography", id: req.params.id });
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /historiography/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

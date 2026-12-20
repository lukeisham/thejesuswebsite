// Essays HTTP routes. This file only handles the request/response layer:
// parse input, call the model, shape the response. All SQL lives in the model.
// POST and PUT run validateJournalFields() first (lib/journal-field-validation.js):
// it checks the slug and the type of every writable column before the model.

const express = require("express");
const essayModel = require("../models/essay.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams, refuseStateChange } = require("../lib/request-params");
const { validateJournalFields, ESSAY_COLUMNS } = require("../lib/journal-field-validation");

const router = express.Router();

// A coded rich-text refusal from the model (invalid document, unsupported
// version, broken citation or identifier) is a 400 naming the field and
// the path inside it, never a generic 500. Returns true when it sent
// that response, so the catch block can stop there.
function sendRichTextError(res, error) {
  const errorDef = {
    [ERRORS.INVALID_RICH_TEXT_DOCUMENT.code]: ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    [ERRORS.UNSUPPORTED_RICH_TEXT_VERSION.code]: ERRORS.UNSUPPORTED_RICH_TEXT_VERSION,
    [ERRORS.BROKEN_RICH_TEXT_REFERENCE.code]: ERRORS.BROKEN_RICH_TEXT_REFERENCE,
  }[error.code];
  if (!errorDef) return false;
  const field = error.field || "body";
  const where = error.path ? `${field}.${error.path}` : field;
  const reason =
    typeof error.message === "string" && error.message.startsWith(`${where}: `)
      ? error.message.slice(where.length + 2)
      : undefined;
  sendValidationError(res, where, error.errorDef || errorDef, {
    path: error.path || "",
    ...(reason ? { reason } : {}),
  });
  return true;
}

router.get("/", (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    const items = essayModel.getAllPublished(req.query);
    res.json(items);
  } catch (error) {
    console.error("GET /essays failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /essays/admin — full list (published + drafts) for the admin table.
// Auth-gated so drafts never leak on the public /essays route.
// Must be registered before /:slug or Express will treat "admin" as a slug.
router.get("/admin", requireAuth, (req, res) => {
  try {
    const items = essayModel.getAllAdmin();
    res.json(items);
  } catch (error) {
    console.error("GET /essays/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /essays/admin/:id — admin detail by id (must come before /:slug)
router.get("/admin/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const item = essayModel.getAdminById(id);
    if (!item)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "essay", id: req.params.id });
    res.json(item);
  } catch (error) {
    console.error("GET /essays/admin/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/:slug", (req, res) => {
  try {
    const item = essayModel.getDetailBySlug(req.params.slug);
    if (!item)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "essay", slug: req.params.slug });
    res.json(item);
  } catch (error) {
    console.error("GET /essays/:slug failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.post("/", requireAuth, (req, res) => {
  try {
    if (!req.body.slug) {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: ["slug"] });
    }
    const problem = validateJournalFields(req.body, { allowStrength: false, columns: ESSAY_COLUMNS });
    if (problem) {
      return sendValidationError(res, problem.field, problem.errorDef, problem.extra);
    }
    const created = essayModel.createComposite(req.body);
    res.status(201).json(created);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("POST /essays failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (refuseStateChange(req, res)) return;
    const stored = essayModel.getById(id);
    const problem = validateJournalFields(req.body, { allowStrength: false, columns: ESSAY_COLUMNS, storedSlug: stored?.slug });
    if (problem) {
      return sendValidationError(res, problem.field, problem.errorDef, problem.extra);
    }
    const updated = essayModel.updateComposite(id, req.body);
    if (!updated)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "essay", id: req.params.id });
    res.json(updated);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("PUT /essays/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const removed = essayModel.remove(id);
    if (!removed)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "essay", id: req.params.id });
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /essays/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

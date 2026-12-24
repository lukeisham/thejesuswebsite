// Academic Challenges HTTP routes. This file only handles the request/response layer:
// parse input, call the model, shape the response. All SQL lives in the model.

const express = require("express");
const challengeModel = require("../models/academic-challenges.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams, refuseStateChange } = require("../lib/request-params");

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

// GET /academic-challenges — public list of published academic challenges
router.get("/", (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    const items = challengeModel.getAllPublished(req.query);
    res.json(items);
  } catch (error) {
    console.error("GET /academic-challenges failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /academic-challenges/admin — admin list of ALL challenges incl. drafts (admin only).
// Declared before "/:slug" so the literal "admin" path is not captured as a slug.
router.get("/admin", requireAuth, (req, res) => {
  try {
    const items = challengeModel.getAllAdmin();
    res.json(items);
  } catch (error) {
    console.error("GET /academic-challenges/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /academic-challenges/admin/:id — admin detail with citations (admin only)
router.get("/admin/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const item = challengeModel.getAdminById(id);
    if (!item)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "academic challenge", id: req.params.id });
    res.json(item);
  } catch (error) {
    console.error("GET /academic-challenges/admin/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /academic-challenges/:slug — public single challenge by slug
router.get("/:slug", (req, res) => {
  try {
    const item = challengeModel.getDetailBySlug(req.params.slug);
    if (!item)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "academic challenge", slug: req.params.slug });
    res.json(item);
  } catch (error) {
    console.error("GET /academic-challenges/:slug failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// POST /academic-challenges — create new academic challenge with MLA links (admin only)
router.post("/", requireAuth, (req, res) => {
  try {
    if (!req.body.slug) {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: ["slug"] });
    }
    const created = challengeModel.createComposite(req.body);
    res.status(201).json(created);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    if (error.code === ERRORS.INVALID_SLUG.code) return sendValidationError(res, "slug", ERRORS.INVALID_SLUG);
    console.error("POST /academic-challenges failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /academic-challenges/:id — update academic challenge with MLA links (admin only)
router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (refuseStateChange(req, res)) return;
    const updated = challengeModel.updateComposite(id, req.body);
    if (!updated)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "academic challenge", id: req.params.id });
    res.json(updated);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    if (error.code === ERRORS.INVALID_SLUG.code) return sendValidationError(res, "slug", ERRORS.INVALID_SLUG);
    console.error("PUT /academic-challenges/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /academic-challenges/:id — remove academic challenge (admin only)
router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const removed = challengeModel.remove(id);
    if (!removed)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "academic challenge", id: req.params.id });
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /academic-challenges/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

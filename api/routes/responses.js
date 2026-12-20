// Responses HTTP routes. This file only handles the request/response layer:
// parse input, call the model, shape the response. All SQL lives in the model.
// POST and PUT run validateJournalFields() first (lib/journal-field-validation.js):
// it checks the slug and the type of every writable column before the model.

const express = require("express");
const responseModel = require("../models/response.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams, refuseStateChange } = require("../lib/request-params");
const { validateJournalFields, RESPONSE_COLUMNS } = require("../lib/journal-field-validation");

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

// GET /responses — public list of published responses, with optional filter by challenge_id
// e.g. /responses?challenge_id=1
router.get("/", (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    const items = responseModel.getAllPublished(req.query);
    res.json(items);
  } catch (error) {
    console.error("GET /responses failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /responses/admin — drafts and published, for the admin list. Auth-gated
// so drafts never reach the public routes. Registered before /:slug, or the
// parameter swallows this path (API-7).
router.get("/admin", requireAuth, (req, res) => {
  try {
    res.json(responseModel.getAllAdmin());
  } catch (error) {
    console.error("GET /responses/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /responses/admin/:id — admin detail by id (must come before /:slug)
router.get("/admin/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const item = responseModel.getAdminById(id);
    if (!item)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "response", id: req.params.id });
    res.json(item);
  } catch (error) {
    console.error("GET /responses/admin/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /responses/:slug — public single response by slug
router.get("/:slug", (req, res) => {
  try {
    const item = responseModel.getDetailBySlug(req.params.slug);
    if (!item)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "response", slug: req.params.slug });
    res.json(item);
  } catch (error) {
    console.error("GET /responses/:slug failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// Mirrors the responses CHECK (published_draft = 0 OR challenge_id IS NOT NULL)
// in schema.sql. On PUT the state is the stored one (refuseStateChange), and a
// challenge_id missing from the body keeps the stored value. POST has no stored row.
function isPublishedWithoutChallenge(body, stored) {
  const published = stored ? stored.published_draft : body.published_draft;
  const challengeId = "challenge_id" in body ? body.challenge_id : stored?.challenge_id;
  return published === 1 && challengeId == null;
}

// POST /responses — create new response (admin only)
router.post("/", requireAuth, (req, res) => {
  try {
    if (!req.body.slug) {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: ["slug"] });
    }
    const problem = validateJournalFields(req.body, { allowStrength: true, columns: RESPONSE_COLUMNS });
    if (problem) {
      return sendValidationError(res, problem.field, problem.errorDef, problem.extra);
    }
    const publishedWithoutChallenge = isPublishedWithoutChallenge(req.body);
    if (publishedWithoutChallenge) {
      return sendValidationError(res, "challenge_id", ERRORS.INVALID_BODY_FIELD);
    }
    const created = responseModel.createComposite(req.body);
    res.status(201).json(created);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("POST /responses failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /responses/:id — update response (admin only)
router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (refuseStateChange(req, res)) return;
    const stored = responseModel.getById(id);
    const problem = validateJournalFields(req.body, { allowStrength: true, columns: RESPONSE_COLUMNS, storedSlug: stored?.slug });
    if (problem) {
      return sendValidationError(res, problem.field, problem.errorDef, problem.extra);
    }
    const publishedWithoutChallenge = isPublishedWithoutChallenge(req.body, stored);
    if (publishedWithoutChallenge) {
      return sendValidationError(res, "challenge_id", ERRORS.INVALID_BODY_FIELD);
    }
    const updated = responseModel.updateComposite(
      id,
      req.body,
    );
    if (!updated)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "response", id: req.params.id });
    res.json(updated);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("PUT /responses/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /responses/:id — remove response (admin only)
router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const removed = responseModel.remove(id);
    if (!removed)
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "response", id: req.params.id });
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /responses/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

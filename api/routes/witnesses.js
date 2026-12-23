// Witness HTTP routes, mounted at /witnesses by api/server.js: parse, validate,
// call the model, respond. admin/assets/js/admin-witnesses.js and
// admin-witness-form.js call the signed-in routes; frontend/assets/js/api.js and
// the MCP tool getWitnessBySlug call the public ones. services/page-sync.js
// writes each page after a save.

const express = require("express");
const witnessModel = require("../models/witness.model");
const { validateSlug } = require("../models/model-helpers");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { validateBodyField } = require("../lib/rich-text-document");
const {
  parseIdParam, validatePageParams, refuseStateChange, isAllowedUrl, isIdArray,
} = require("../lib/request-params");

const router = express.Router();

const TEXT_FIELDS = [
  "title", "author", "date_label", "original_language", "reference", "source_url", "image", "image_alt",
];
const YEAR_FIELDS = ["date_from", "date_to"];
const ID_ARRAY_FIELDS = ["mla_source_ids", "identifier_ids"];

function isBlank(value) {
  return typeof value !== "string" || value.trim() === "";
}

const isSet = (value) => value !== undefined && value !== null;

// Returns { field, errorDef } for the first value the table cannot store, or
// null. A null clears a field.
function findBodyProblem(body) {
  const invalid = (field) => ({ field, errorDef: ERRORS.INVALID_BODY_FIELD });
  const richTextProblem = validateBodyField(body, "description");
  if (richTextProblem) return richTextProblem;
  const badText = TEXT_FIELDS.find((f) => isSet(body[f]) && typeof body[f] !== "string");
  if (badText) return invalid(badText);
  if (body.title !== undefined && isBlank(body.title)) return invalid("title");
  if (body.slug !== undefined) {
    try {
      validateSlug(body.slug);
    } catch {
      return invalid("slug");
    }
  }
  // There is no year 0 between 1 BC and AD 1.
  const badYear = YEAR_FIELDS.find((f) => isSet(body[f]) && !(Number.isInteger(body[f]) && body[f] !== 0));
  if (badYear) return invalid(badYear);
  const badUrl = ["image", "source_url"].find((f) => body[f] && !isAllowedUrl(body[f]));
  if (badUrl) return invalid(badUrl);
  if (![undefined, 0, 1].includes(body.published_draft)) return invalid("published_draft");
  const badIds = ID_ARRAY_FIELDS.find((f) => isSet(body[f]) && !isIdArray(body[f]));
  if (badIds) return invalid(badIds);
  return null;
}

// Checked against the merged record, so a PUT that sends one year cannot cross
// the stored other one and fail on the table's CHECK.
function yearsCross(from, to) {
  return isSet(from) && isSet(to) && to < from;
}

function sendSaveError(res, error, route) {
  if (error.code === "SQLITE_CONSTRAINT_FOREIGNKEY") return sendError(res, ERRORS.FOREIGN_KEY_VIOLATION);
  console.error(`${route} failed:`, error);
  sendError(res, ERRORS.SQL_QUERY_FAILURE);
}

router.get("/", (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    res.json(witnessModel.getAllPublished(req.query));
  } catch (error) {
    console.error("GET /witnesses failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// The /admin routes are registered before /:slug, or the parameter swallows them (API-7).
router.get("/admin", requireAuth, (req, res) => {
  try {
    res.json(witnessModel.getAllAdmin());
  } catch (error) {
    console.error("GET /witnesses/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/admin/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const witness = witnessModel.getAdminById(id);
    if (!witness) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "witness", id });
    res.json(witness);
  } catch (error) {
    console.error("GET /witnesses/admin/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/:slug", (req, res) => {
  try {
    const witness = witnessModel.getBySlug(req.params.slug);
    if (!witness) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "witness", slug: req.params.slug });
    res.json(witness);
  } catch (error) {
    console.error("GET /witnesses/:slug failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.post("/", requireAuth, (req, res) => {
  try {
    const missing = ["title", "slug", "witness_type"].filter((f) => isBlank(req.body[f]));
    if (missing.length) return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: missing });
    if (!Object.hasOwn(witnessModel.CODE_PREFIXES, req.body.witness_type))
      return sendValidationError(res, "witness_type", ERRORS.INVALID_BODY_FIELD);
    const problem = findBodyProblem(req.body);
    if (problem) return sendValidationError(res, problem.field, problem.errorDef);
    if (yearsCross(req.body.date_from, req.body.date_to))
      return sendValidationError(res, "date_to", ERRORS.INVALID_BODY_FIELD);
    res.status(201).json(witnessModel.create(req.body));
  } catch (error) {
    sendSaveError(res, error, "POST /witnesses");
  }
});

router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (refuseStateChange(req, res)) return;
    const fixed = ["witness_type", "witness_code"].find((f) => req.body[f] !== undefined);
    if (fixed) return sendValidationError(res, fixed, ERRORS.INVALID_BODY_FIELD);
    const problem = findBodyProblem(req.body);
    if (problem) return sendValidationError(res, problem.field, problem.errorDef);
    const stored = witnessModel.getById(id);
    if (!stored) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "witness", id });
    const merged = { ...stored, ...req.body };
    if (yearsCross(merged.date_from, merged.date_to))
      return sendValidationError(res, "date_to", ERRORS.INVALID_BODY_FIELD);
    res.json(witnessModel.update(id, req.body));
  } catch (error) {
    sendSaveError(res, error, "PUT /witnesses/:id");
  }
});

router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (!witnessModel.remove(id)) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "witness", id });
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /witnesses/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

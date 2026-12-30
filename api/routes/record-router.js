// The HTTP routes of one record type: parse, validate, call the model, respond.
// routes/witnesses.js, routes/apologetics.js and routes/world-events.js each
// call createRecordRouter. admin/assets/js/admin-records.js and
// admin-record-form.js call the signed-in routes; frontend/assets/js/api.js and
// the MCP record tools call the public ones. services/page-sync.js writes each
// page after a save.

const express = require("express");
const { validateSlug } = require("../models/model-helpers");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { validateBodyField } = require("../lib/rich-text-document");
const {
  parseIdParam, validatePageParams, refuseStateChange, isAllowedUrl, isIdArray,
} = require("../lib/request-params");
const { IDENTIFIER_KINDS } = require("../lib/record-identifiers");
const { isbnKey } = require("../lib/isbn");

const YEAR_FIELDS = ["date_from", "date_to"];
const ID_ARRAY_FIELDS = ["mla_source_ids", "identifier_ids"];

function isBlank(value) {
  return typeof value !== "string" || value.trim() === "";
}

const isSet = (value) => value !== undefined && value !== null;

// {kind, value}; a null or a blank value clears the field.
function isBadIdentifier({ kind, value }) {
  if (typeof value !== "string" || !IDENTIFIER_KINDS.some(({ column }) => column === kind)) return true;
  return kind === "isbn" && value.trim() !== "" && !isbnKey(value);
}

/**
 * @param {Object} config
 * @param {object} config.model - A models/document-record.model.js model.
 * @param {string} config.path - The mount path, for log lines.
 * @param {string} config.entity - The name an error gives the record.
 * @param {string[]} config.textFields - Body fields that take a string or null.
 * @param {string[]} config.fixedFields - Set on create only, and refused on update.
 * @param {string[]} [config.createRequired] - Required on create beside title and slug.
 * @param {(body: object) => (string|null)} [config.findExtraProblem] - Names a bad field of this type.
 * @returns {import("express").Router}
 */
function createRecordRouter(config) {
  const { model, path, entity, textFields, fixedFields, createRequired = [], findExtraProblem } = config;
  const router = express.Router();

  // Returns { field, errorDef } for the first value the table cannot store, or
  // null. A null clears a field.
  function findBodyProblem(body) {
    const invalid = (field) => ({ field, errorDef: ERRORS.INVALID_BODY_FIELD });
    const richTextProblem = validateBodyField(body, "description");
    if (richTextProblem) return richTextProblem;
    const badText = textFields.find((f) => isSet(body[f]) && typeof body[f] !== "string");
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
    const badUrl = ["image", "source_url", "original_url", "encyclopedia_url"].find((f) => body[f] && !isAllowedUrl(body[f]));
    if (badUrl) return invalid(badUrl);
    if (![undefined, 0, 1].includes(body.published_draft)) return invalid("published_draft");
    const badIds = ID_ARRAY_FIELDS.find((f) => isSet(body[f]) && !isIdArray(body[f]));
    if (badIds) return invalid(badIds);
    if (isSet(body.identifier) && isBadIdentifier(body.identifier)) return invalid("identifier");
    const extra = findExtraProblem?.(body);
    return extra ? invalid(extra) : null;
  }

  // Checked against the merged record, so a PUT that sends one year cannot cross
  // the stored other one and fail on the table's CHECK.
  function yearsCross(from, to) {
    return isSet(from) && isSet(to) && to < from;
  }

  function sendSaveError(res, error, route) {
    // A taken slug gets a suffix in the model, so the ISBN is the one unique
    // value an admin can clash on.
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE" && error.message.includes("isbn_key"))
      return sendValidationError(res, "isbn", ERRORS.UNIQUE_CONSTRAINT_VIOLATION);
    if (error.code === "SQLITE_CONSTRAINT_FOREIGNKEY") return sendError(res, ERRORS.FOREIGN_KEY_VIOLATION);
    console.error(`${route} failed:`, error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }

  router.get("/", (req, res) => {
    try {
      if (!validatePageParams(req, res)) return;
      res.json(model.getAllPublished(req.query));
    } catch (error) {
      console.error(`GET ${path} failed:`, error);
      sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
  });

  // The /admin routes are registered before /:slug, or the parameter swallows them (API-7).
  router.get("/admin", requireAuth, (req, res) => {
    try {
      res.json(model.getAllAdmin());
    } catch (error) {
      console.error(`GET ${path}/admin failed:`, error);
      sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
  });

  router.get("/admin/:id", requireAuth, (req, res) => {
    try {
      const id = parseIdParam(req, res);
      if (id === null) return;
      const record = model.getAdminById(id);
      if (!record) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity, id });
      res.json(record);
    } catch (error) {
      console.error(`GET ${path}/admin/:id failed:`, error);
      sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
  });

  router.get("/:slug", (req, res) => {
    try {
      const record = model.getBySlug(req.params.slug);
      if (!record) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity, slug: req.params.slug });
      res.json(record);
    } catch (error) {
      console.error(`GET ${path}/:slug failed:`, error);
      sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
  });

  router.post("/", requireAuth, (req, res) => {
    try {
      const missing = ["title", "slug", ...createRequired].filter((f) => isBlank(req.body[f]));
      if (missing.length) return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: missing });
      const problem = findBodyProblem(req.body);
      if (problem) return sendValidationError(res, problem.field, problem.errorDef);
      if (yearsCross(req.body.date_from, req.body.date_to))
        return sendValidationError(res, "date_to", ERRORS.INVALID_BODY_FIELD);
      res.status(201).json(model.create(req.body));
    } catch (error) {
      sendSaveError(res, error, `POST ${path}`);
    }
  });

  router.put("/:id", requireAuth, (req, res) => {
    try {
      const id = parseIdParam(req, res);
      if (id === null) return;
      if (refuseStateChange(req, res)) return;
      const fixed = fixedFields.find((f) => req.body[f] !== undefined);
      if (fixed) return sendValidationError(res, fixed, ERRORS.INVALID_BODY_FIELD);
      const problem = findBodyProblem(req.body);
      if (problem) return sendValidationError(res, problem.field, problem.errorDef);
      const stored = model.getById(id);
      if (!stored) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity, id });
      const merged = { ...stored, ...req.body };
      if (yearsCross(merged.date_from, merged.date_to))
        return sendValidationError(res, "date_to", ERRORS.INVALID_BODY_FIELD);
      res.json(model.update(id, req.body));
    } catch (error) {
      sendSaveError(res, error, `PUT ${path}/:id`);
    }
  });

  router.delete("/:id", requireAuth, (req, res) => {
    try {
      const id = parseIdParam(req, res);
      if (id === null) return;
      if (!model.remove(id)) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity, id });
      res.status(204).end();
    } catch (error) {
      console.error(`DELETE ${path}/:id failed:`, error);
      sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
  });

  return router;
}

module.exports = { createRecordRouter };

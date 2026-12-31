// Identifiers HTTP routes, mounted at /identifiers by the API wiring.
// admin/assets/js/admin-identifiers.js calls the admin list and the writes.

const express = require("express");
const identifiersModel = require("../models/identifiers.model");
const manuscriptsModel = require("../models/manuscripts.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams, refuseStateChange } = require("../lib/request-params");

const router = express.Router();

// Manuscript writes go through /manuscripts only, so its validation (names,
// dates, links, duplicate technical name) cannot be bypassed here and the
// two admin pages cannot diverge. This route refuses to create a
// manuscript, to edit manuscript fields or external_url on one, to turn a
// row into or out of a manuscript, and to delete one still cited or linked.
const MANUSCRIPT_FIELDS = [
  "manuscript_number",
  "manuscript_title",
  "manuscript_location",
  "manuscript_date_display",
  "manuscript_date_start_year",
  "manuscript_date_end_year",
  "manuscript_description",
  "manuscript_type",
  "manuscript_csntm_id",
  "manuscript_dss_id",
  "manuscript_ga_number",
];

function hasValue(value) {
  return value !== undefined && value !== null && !(typeof value === "string" && value.trim() === "");
}

// The first manuscript field a create body would set, or undefined. A body
// that only clears manuscript fields creates no manuscript.
function manuscriptFieldSetBy(body) {
  return MANUSCRIPT_FIELDS.find((field) => hasValue(body?.[field]));
}

// The first field an update body must not carry for this stored row, or
// undefined when the update is an ordinary identifier edit.
function manuscriptFieldRefusedFor(stored, body) {
  if (manuscriptsModel.isManuscript(stored)) {
    return [...MANUSCRIPT_FIELDS, "external_url"].find((field) =>
      Object.hasOwn(body ?? {}, field),
    );
  }
  return manuscriptFieldSetBy(body);
}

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
// With `has` (comma-separated columns) it answers one page of the rows of that
// type, for admin-identifiers.js. Without it, every row: the Sites editor
// (admin-sites.js) builds its identifier list from that.
router.get("/admin", requireAuth, (req, res) => {
  try {
    const { has, published, page, limit } = req.query;
    if (has === undefined) return res.json(identifiersModel.getAllAdmin());
    if (!validatePageParams(req, res)) return;
    const columns = typeof has === "string" ? has.split(",") : [];
    if (!columns.length || !columns.every(identifiersModel.isColumn))
      return sendValidationError(res, "has", ERRORS.INVALID_URL_PARAM);
    if (published !== undefined && published !== "0" && published !== "1")
      return sendValidationError(res, "published", ERRORS.INVALID_URL_PARAM);
    res.json(identifiersModel.getAdminPage({
      columns,
      publishedDraft: published === undefined ? undefined : Number(published),
      page: page === undefined ? undefined : Number(page),
      limit: limit === undefined ? undefined : Number(limit),
    }));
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
    const manuscriptField = manuscriptFieldSetBy(req.body);
    if (manuscriptField)
      return sendValidationError(res, manuscriptField, ERRORS.INVALID_BODY_FIELD);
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
    const stored = identifiersModel.getById(id);
    if (stored) {
      const manuscriptField = manuscriptFieldRefusedFor(stored, req.body);
      if (manuscriptField)
        return sendValidationError(res, manuscriptField, ERRORS.INVALID_BODY_FIELD);
    }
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
    const stored = identifiersModel.getById(id);
    if (manuscriptsModel.isManuscript(stored)) {
      const counts = manuscriptsModel.getCounts(id);
      if (counts.mention_count > 0 || counts.linked_count > 0) {
        return sendError(res, ERRORS.MANUSCRIPT_IN_USE, counts);
      }
    }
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

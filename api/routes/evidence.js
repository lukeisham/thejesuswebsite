// Evidence HTTP routes. This file only handles the request/response layer:
// parse input, call the model, shape the response. All SQL lives in the model.

const express = require("express");
const evidenceModel = require("../models/evidence.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendRichTextError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams, refuseStateChange, isIdArray } = require("../lib/request-params");
const { findBadField } = require("../lib/evidence-update-checks");
const { buildSiteMap } = require("../lib/site-map-eras");

const router = express.Router();

// A batch is checked and saved while the request holds the process, so it is bounded.
const MAX_BATCH = 100;

/** Send a 400 and return false when a field of a create or an update is refused. */
function validateFields(res, body, existing) {
  const bad = findBadField(body, existing);
  if (bad) sendValidationError(res, bad.field, bad.errorDef, bad.extra);
  return !bad;
}

const isPlainObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/** The part of a batch change that has the wrong shape, or null. */
function badShape({ set = {}, add = {}, remove = {} }) {
  if (![set, add, remove].every(isPlainObject)) return "changes";
  const unknown = Object.keys(set).find((key) => !evidenceModel.BATCH_FIELDS.includes(key));
  if (unknown) return unknown;
  for (const [key, value] of [...Object.entries(add), ...Object.entries(remove)]) {
    if (!Object.hasOwn(evidenceModel.LINKED_SETS, key) || !Array.isArray(value)) return key;
  }
  const linked = [set, add, remove].flatMap((part) => Object.entries(part));
  const badIds = linked.find(([key, value]) => key.endsWith("_ids") && !isIdArray(value));
  return badIds ? badIds[0] : null;
}

/**
 * The bodies to save for a batch, or null after a refusal was sent. The first
 * bad change refuses the whole batch, and the answer names its record.
 */
function readBatch(res, changes) {
  const refuse = (field, errorDef = ERRORS.INVALID_BODY_FIELD, extra = {}) => {
    sendValidationError(res, field, errorDef, extra);
    return null;
  };
  if (!Array.isArray(changes) || changes.length === 0 || changes.length > MAX_BATCH || !changes.every(isPlainObject)) {
    return refuse("changes");
  }
  const updates = [];
  for (const change of changes) {
    const { id, version_update: version } = change;
    if (!Number.isInteger(id) || updates.some((update) => update.id === id)) return refuse("id", undefined, { id });
    const record = evidenceModel.getAdminById(id);
    if (!record) {
      sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "evidence", id });
      return null;
    }
    const shape = badShape(change);
    if (shape) return refuse(shape, undefined, { id });
    const body = evidenceModel.mergeChange(record, change);
    const bad = findBadField(body, record);
    if (bad) return refuse(bad.field, bad.errorDef, { ...bad.extra, id });
    if (version !== undefined && evidenceModel.isStaleSave(record, { version_update: version })) {
      sendError(res, ERRORS.STALE_RECORD, { entity: "evidence", id });
      return null;
    }
    updates.push({ id, body });
  }
  return updates;
}

// GET /evidence — public list of published items, with optional filters.
// e.g. /evidence?timeline_era=GalileeMinistry&map_location=Galilee&page=1&limit=20
router.get("/", (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    const result = evidenceModel.getAllPublished(req.query);
    res.json(result);
  } catch (error) {
    console.error("GET /evidence failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /evidence/admin — all evidence across all publish states, for the admin
// list page. Must be defined before /admin/:id so Express doesn't match "admin"
// as an :id parameter.
router.get("/admin", requireAuth, (req, res) => {
  try {
    const items = evidenceModel.getAllAdmin();
    res.json(items);
  } catch (error) {
    console.error("GET /evidence/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /evidence/admin/:id — full detail including relations, any publish state
router.get("/admin/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const item = evidenceModel.getAdminById(id);
    if (!item) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "evidence", id });
    res.json(item);
  } catch (error) {
    console.error("GET /evidence/admin/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /evidence/categories — the categories with published records. Registered
// before /:slug, or the parameter swallows this path (API-7).
router.get("/categories", (req, res) => {
  try {
    res.json(evidenceModel.listPublishedCategories());
  } catch (error) {
    console.error("GET /evidence/categories failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /evidence/site-map — every published record, grouped under the eras by
// lib/site-map-eras.js. Registered before /:slug, like /categories (API-7).
router.get("/site-map", (req, res) => {
  try {
    res.json(buildSiteMap(evidenceModel.listPublishedForSiteMap()));
  } catch (error) {
    console.error("GET /evidence/site-map failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /evidence/:slug — public single item by slug with full relations
router.get("/:slug", (req, res) => {
  try {
    const item = evidenceModel.getDetailBySlug(req.params.slug);
    if (!item) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "evidence", slug: req.params.slug });
    res.json(item);
  } catch (error) {
    console.error("GET /evidence/:slug failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// POST /evidence/batch — change many records at once, or preview the changes
// with dry_run (admin only). services/page-sync.js and services/record-saves.js
// read `changes` from the request and `saved` from the answer.
router.post("/batch", requireAuth, (req, res) => {
  try {
    const { changes, dry_run: dryRun = false } = req.body;
    if (typeof dryRun !== "boolean") return sendValidationError(res, "dry_run", ERRORS.INVALID_BODY_FIELD);
    const updates = readBatch(res, changes);
    if (!updates) return;
    const records = evidenceModel.updateBatch(updates, { dryRun });
    res.json({ dry_run: dryRun, saved: dryRun ? [] : updates.map((update) => update.id), records });
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("POST /evidence/batch failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE, { id: error.recordId });
  }
});

// POST /evidence — create (admin only), accepts related arrays
router.post("/", requireAuth, (req, res) => {
  try {
    if (!req.body.title || !req.body.slug) {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, {
        fields: ["title", "slug"].filter((f) => !req.body[f]),
      });
    }
    if (!validateFields(res, req.body)) return;
    const created = evidenceModel.createComposite(req.body);
    res.status(201).json(created);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("POST /evidence failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /evidence/:id — update (admin only), accepts related arrays
router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (refuseStateChange(req, res)) return;
    const { version_update: version } = req.body;
    if (version !== undefined && !Number.isInteger(version)) {
      return sendValidationError(res, "version_update", ERRORS.INVALID_BODY_FIELD);
    }
    const existing = evidenceModel.getById(id);
    if (!validateFields(res, req.body, existing)) return;
    if (existing && evidenceModel.isStaleSave(existing, req.body)) {
      return sendError(res, ERRORS.STALE_RECORD, { entity: "evidence", id });
    }
    const updated = evidenceModel.updateComposite(id, req.body);
    if (!updated) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "evidence", id });
    res.json(updated);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("PUT /evidence/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /evidence/:id — remove (admin only)
router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const removed = evidenceModel.remove(id);
    if (!removed) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "evidence", id });
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /evidence/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

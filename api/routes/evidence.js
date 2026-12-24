// Evidence HTTP routes. This file only handles the request/response layer:
// parse input, call the model, shape the response. All SQL lives in the model.

const express = require("express");
const evidenceModel = require("../models/evidence.model");
const { VALID_LIST_KEYS } = require("../models/resource.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams, refuseStateChange } = require("../lib/request-params");
const { validatePassageFields } = require("../lib/passage-reference");
const { isAiUses } = require("../lib/ai-uses");
const { isPeriodInEra } = require("../lib/timeline-periods");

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

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Checked by api/lib/passage-reference.js on save. The same check guards the
// ESV lookup in routes/esv.js, so a saved verse always renders.
const VERSE_FIELDS = ["primary_verse", "secondary_verse"];

/** True when the body names no lists, or only lists an evidence record may join.
 *  Manuscripts is excluded: that list is derived from manuscript identifiers. */
function hasValidListKeys(body) {
  const keys = body.resource_list_keys;
  return keys === undefined || (Array.isArray(keys) && keys.every((key) => key !== "manuscripts" && VALID_LIST_KEYS.includes(key)));
}

/** Send a 400 and return false when the saved record would hold a period of
 *  another era. The timeline draws a record by its period and filters it by its
 *  era, so such a record shows in one place and is found in another. */
function validatePeriod(res, record) {
  if (isPeriodInEra(record)) return true;
  sendValidationError(res, "timeline_period", ERRORS.INVALID_BODY_FIELD, {
    reason: "The period does not belong to the era.",
  });
  return false;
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

// POST /evidence — create (admin only), accepts related arrays
router.post("/", requireAuth, (req, res) => {
  try {
    if (!req.body.title || !req.body.slug) {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, {
        fields: ["title", "slug"].filter((f) => !req.body[f]),
      });
    }
    if (!SLUG_PATTERN.test(req.body.slug)) {
      return sendValidationError(res, "slug", ERRORS.INVALID_SLUG, {
        received: req.body.slug,
      });
    }
    if (!validatePassageFields(req.body, res, VERSE_FIELDS)) return;
    if (!isAiUses(req.body.ai_uses)) {
      return sendValidationError(res, "ai_uses", ERRORS.INVALID_BODY_FIELD);
    }
    if (!hasValidListKeys(req.body)) {
      return sendValidationError(res, "resource_list_keys", ERRORS.INVALID_LIST_KEY);
    }
    if (!validatePeriod(res, req.body)) return;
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
    if (req.body.slug !== undefined && !SLUG_PATTERN.test(req.body.slug)) {
      return sendValidationError(res, "slug", ERRORS.INVALID_SLUG, {
        received: req.body.slug,
      });
    }
    if (!validatePassageFields(req.body, res, VERSE_FIELDS)) return;
    if (!isAiUses(req.body.ai_uses)) {
      return sendValidationError(res, "ai_uses", ERRORS.INVALID_BODY_FIELD);
    }
    if (!hasValidListKeys(req.body)) {
      return sendValidationError(res, "resource_list_keys", ERRORS.INVALID_LIST_KEY);
    }
    // The timeline editor sends the era or the period alone, so the check needs
    // the stored value of the other one.
    if (req.body.timeline_era !== undefined || req.body.timeline_period !== undefined) {
      if (!validatePeriod(res, { ...evidenceModel.getById(id), ...req.body })) return;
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

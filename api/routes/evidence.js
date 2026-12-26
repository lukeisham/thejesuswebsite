// Evidence HTTP routes. This file only handles the request/response layer:
// parse input, call the model, shape the response. All SQL lives in the model.

const express = require("express");
const evidenceModel = require("../models/evidence.model");
const { VALID_LIST_KEYS } = require("../models/resource.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendRichTextError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams, refuseStateChange } = require("../lib/request-params");
const { validatePassageFields } = require("../lib/passage-reference");
const { PEOPLE_GROUPS } = require("../lib/people-groups");
const { EVENT_GROUPS } = require("../lib/event-groups");
const { isAiUses } = require("../lib/ai-uses");
const { isPeriodInEra } = require("../lib/timeline-periods");

const router = express.Router();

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

// The trinity_person and is_god CHECKs of database/schema.sql.
// admin/assets/js/admin-trinity-field.js sends the same values.
const TRINITY_PERSONS = ["father", "son", "holy-spirit"];

/** Send a 400 and return false for a Trinity or God value the table refuses. */
function validateDeity(req, res) {
  const { trinity_person: person, is_god: isGod } = req.body;
  if (person !== undefined && person !== null && !TRINITY_PERSONS.includes(person)) {
    sendValidationError(res, "trinity_person", ERRORS.INVALID_BODY_FIELD);
    return false;
  }
  if (isGod !== undefined && isGod !== 0 && isGod !== 1) {
    sendValidationError(res, "is_god", ERRORS.INVALID_BODY_FIELD);
    return false;
  }
  return true;
}

const PEOPLE_GROUP_KEYS = PEOPLE_GROUPS.map((group) => group.key);

/** Send a 400 and return false for a People heading the table refuses. */
function validatePeopleGroup(req, res) {
  const group = req.body.people_group;
  if (group !== undefined && group !== null && !PEOPLE_GROUP_KEYS.includes(group)) {
    sendValidationError(res, "people_group", ERRORS.INVALID_BODY_FIELD);
    return false;
  }
  return true;
}

const EVENT_GROUP_KEYS = EVENT_GROUPS.map((group) => group.key);

/** Send a 400 and return false for an event subcategory the table refuses. */
function validateEventGroup(req, res) {
  const group = req.body.event_group;
  if (group !== undefined && group !== null && !EVENT_GROUP_KEYS.includes(group)) {
    sendValidationError(res, "event_group", ERRORS.INVALID_BODY_FIELD);
    return false;
  }
  return true;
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
    if (!validateDeity(req, res)) return;
    if (!validatePeopleGroup(req, res)) return;
    if (!validateEventGroup(req, res)) return;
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
    if (!validateDeity(req, res)) return;
    if (!validatePeopleGroup(req, res)) return;
    if (!validateEventGroup(req, res)) return;
    const { version_update: version } = req.body;
    if (version !== undefined && !Number.isInteger(version)) {
      return sendValidationError(res, "version_update", ERRORS.INVALID_BODY_FIELD);
    }
    // The timeline editor sends the era or the period alone, so the check needs
    // the stored value of the other one.
    if (req.body.timeline_era !== undefined || req.body.timeline_period !== undefined) {
      if (!validatePeriod(res, { ...evidenceModel.getById(id), ...req.body })) return;
    }
    const existing = evidenceModel.getById(id);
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

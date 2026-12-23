// Archaeological site HTTP routes, mounted at /sites by api/server.js: parse,
// validate, call the model, respond. admin/assets/js/admin-sites.js calls the
// signed-in routes. services/page-sync.js writes each page after a save.

const express = require("express");
const siteModel = require("../models/site.model");
const { validateSlug } = require("../models/model-helpers");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const {
  parseIdParam, validatePageParams, refuseStateChange, isAllowedUrl, isIdArray,
} = require("../lib/request-params");

const router = express.Router();

const TEXT_FIELDS = [
  "title", "description", "modern_name", "excavation_dates", "excavators",
  "main_finds", "pleiades_number", "image", "image_alt", "location", "country",
  "periods", "find_types", "website_url",
];
const RANGES = { latitude: 90, longitude: 180 };

function isBlank(value) {
  return typeof value !== "string" || value.trim() === "";
}

// The first field the table cannot store, or undefined. A null clears a field.
function findBadField(body) {
  const badText = TEXT_FIELDS.find((f) => body[f] !== undefined && body[f] !== null && typeof body[f] !== "string");
  if (badText) return badText;
  if (body.title !== undefined && isBlank(body.title)) return "title";
  if (body.slug !== undefined) {
    try {
      validateSlug(body.slug);
    } catch {
      return "slug";
    }
  }
  const badNumber = Object.keys(RANGES).find((f) => {
    const value = body[f];
    return value !== undefined && value !== null && !(Number.isFinite(value) && Math.abs(value) <= RANGES[f]);
  });
  if (badNumber) return badNumber;
  if (body.pleiades_number && !/^\d+$/.test(body.pleiades_number)) return "pleiades_number";
  if (body.country && !siteModel.COUNTRIES.includes(body.country)) return "country";
  const badList = [["periods", siteModel.PERIODS], ["find_types", siteModel.FIND_TYPES]]
    .find(([f, allowed]) => body[f] && !body[f].split(",").every((v) => allowed.includes(v)));
  if (badList) return badList[0];
  const badUrl = ["image", "website_url"].find((f) => body[f] && !isAllowedUrl(body[f]));
  if (badUrl) return badUrl;
  if (![undefined, 0, 1].includes(body.published_draft)) return "published_draft";
  const place = body.evidence_id;
  if (place !== undefined && place !== null && !(Number.isInteger(place) && siteModel.isPlaceRecord(place)))
    return "evidence_id";
  const ids = body.identifier_ids;
  if (ids !== undefined && !(isIdArray(ids) && siteModel.identifiersExist(ids))) return "identifier_ids";
  return undefined;
}

router.get("/", (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    res.json(siteModel.getAllPublished(req.query));
  } catch (error) {
    console.error("GET /sites failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// The /admin routes are registered before /:slug, or the parameter swallows them (API-7).
router.get("/admin", requireAuth, (req, res) => {
  try {
    res.json(siteModel.getAllAdmin());
  } catch (error) {
    console.error("GET /sites/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/admin/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const site = siteModel.getAdminById(id);
    if (!site) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "site", id });
    res.json(site);
  } catch (error) {
    console.error("GET /sites/admin/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/:slug", (req, res) => {
  try {
    const site = siteModel.getBySlug(req.params.slug);
    if (!site) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "site", slug: req.params.slug });
    res.json(site);
  } catch (error) {
    console.error("GET /sites/:slug failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.post("/", requireAuth, (req, res) => {
  try {
    const missing = ["title", "slug"].filter((f) => isBlank(req.body[f]));
    if (missing.length) return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: missing });
    const bad = findBadField(req.body);
    if (bad) return sendValidationError(res, bad, ERRORS.INVALID_BODY_FIELD);
    res.status(201).json(siteModel.create(req.body));
  } catch (error) {
    console.error("POST /sites failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (refuseStateChange(req, res)) return;
    const bad = findBadField(req.body);
    if (bad) return sendValidationError(res, bad, ERRORS.INVALID_BODY_FIELD);
    const updated = siteModel.update(id, req.body);
    if (!updated) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "site", id });
    res.json(updated);
  } catch (error) {
    console.error("PUT /sites/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (!siteModel.remove(id)) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "site", id });
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /sites/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

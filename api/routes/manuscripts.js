// Manuscripts HTTP routes, mounted at /manuscripts by the API wiring.
// The public list is published manuscripts oldest first; every other route
// needs a session. All SQL lives in models/manuscripts.model.js.

const express = require("express");
const manuscriptsModel = require("../models/manuscripts.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams, refuseStateChange } = require("../lib/request-params");

const router = express.Router();

const TEXT_FIELDS = ["common_name", "technical_name", "location", "date_display", "description", "type", "csntm_id", "dss_id", "ga_number"];

// The shapes REGISTRIES in frontend/assets/js/utils/rich-text.js links by. An ID
// saved in another shape would show no link, so it is refused here.
const LIBRARY_ID_SHAPES = {
  csntm_id: /^MNTGRC[A-Z0-9]+(?:_\d+)?$/,
  dss_id: /^[A-Za-z0-9][A-Za-z0-9 ._]*-\d+$/,
};

// The four Gregory-Aland series: papyri (P52), majuscules (a leading zero, 01),
// minuscules (33) and lectionaries (L5).
const GA_NUMBER_SHAPE = /^(?:P[1-9]\d{0,2}|0[1-9]\d{0,3}|[1-9]\d{0,3}|L[1-9]\d{0,3})$/;

// One stored spelling for each number, or uniqueness could be dodged by typing
// "p 52" or "GA 01". NFKC turns the printed signs 𝔓 and ℓ into plain letters.
function canonicalGaNumber(value) {
  const text = cleanText(value);
  return text && text.normalize("NFKC").replace(/\s+/g, "").toUpperCase().replace(/^GA/, "");
}

// Trimmed text, or null when absent or blank, so a blank name is no name.
function cleanText(value) {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/**
 * Check a create/update body and shape it for the model. Returns
 * { data } or { field, error } naming the first field that failed, so the
 * handler can answer with sendValidationError (API-4).
 */
function validateManuscript(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { field: "common_name", error: ERRORS.INVALID_BODY_FIELD };
  }
  for (const field of TEXT_FIELDS) {
    if (body[field] !== undefined && body[field] !== null && typeof body[field] !== "string") {
      return { field, error: ERRORS.INVALID_BODY_FIELD };
    }
  }

  const data = {
    common_name: cleanText(body.common_name),
    technical_name: cleanText(body.technical_name),
    location: cleanText(body.location),
    date_display: cleanText(body.date_display),
    description: cleanText(body.description),
    type: cleanText(body.type),
    csntm_id: cleanText(body.csntm_id),
    dss_id: cleanText(body.dss_id),
    ga_number: canonicalGaNumber(body.ga_number),
    date_start_year: body.date_start_year ?? null,
    date_end_year: body.date_end_year ?? null,
    links: body.links ?? [],
  };

  if (!data.common_name && !data.technical_name) {
    return { field: "common_name", error: ERRORS.MISSING_BODY_FIELD };
  }

  if (data.type !== null && !manuscriptsModel.MANUSCRIPT_TYPES.includes(data.type)) {
    return { field: "type", error: ERRORS.INVALID_BODY_FIELD };
  }

  for (const [field, shape] of Object.entries(LIBRARY_ID_SHAPES)) {
    if (data[field] !== null && !shape.test(data[field])) {
      return { field, error: ERRORS.INVALID_BODY_FIELD };
    }
  }

  if (data.ga_number !== null && !GA_NUMBER_SHAPE.test(data.ga_number)) {
    return { field: "ga_number", error: ERRORS.INVALID_BODY_FIELD };
  }

  // Date is all-or-nothing: display text and start year together, end year
  // optional and never before start, so a dated manuscript cannot sort as
  // undated and a range cannot run backwards.
  for (const field of ["date_start_year", "date_end_year"]) {
    const year = data[field];
    if (year !== null && (!Number.isInteger(year) || year === 0 || year < -3000 || year > 2100)) {
      return { field, error: ERRORS.INVALID_MANUSCRIPT_DATE };
    }
  }
  if ((data.date_display === null) !== (data.date_start_year === null)) {
    return {
      field: data.date_display === null ? "date_display" : "date_start_year",
      error: ERRORS.INVALID_MANUSCRIPT_DATE,
    };
  }
  if (data.date_end_year !== null && data.date_start_year === null) {
    return { field: "date_end_year", error: ERRORS.INVALID_MANUSCRIPT_DATE };
  }
  if (data.date_end_year !== null && data.date_end_year < data.date_start_year) {
    return { field: "date_end_year", error: ERRORS.INVALID_MANUSCRIPT_DATE };
  }

  if (!Array.isArray(data.links)) {
    return { field: "links", error: ERRORS.INVALID_MANUSCRIPT_LINK };
  }
  const seenUrls = new Set();
  const links = [];
  for (const link of data.links) {
    const label = cleanText(link?.label);
    const url = cleanText(link?.url);
    let protocol = null;
    try {
      protocol = url ? new URL(url).protocol : null;
    } catch {
      protocol = null;
    }
    if (!label || (protocol !== "http:" && protocol !== "https:") || seenUrls.has(url)) {
      return { field: "links", error: ERRORS.INVALID_MANUSCRIPT_LINK };
    }
    seenUrls.add(url);
    links.push({ label, url });
  }
  data.links = links;

  return { data };
}

// Model refusals that name a field become that field's 400; a race that reaches
// a unique index lands here too, as the same duplicate.
function sendModelRefusal(res, error) {
  if (error.code === ERRORS.DUPLICATE_MANUSCRIPT.code) {
    return sendValidationError(res, "technical_name", ERRORS.DUPLICATE_MANUSCRIPT);
  }
  if (String(error.message).includes("idx_identifiers_manuscript_number_key")) {
    return sendValidationError(res, "technical_name", ERRORS.DUPLICATE_MANUSCRIPT);
  }
  // SQLite names the column, not the index, in a unique failure.
  if (
    error.code === ERRORS.DUPLICATE_GA_NUMBER.code ||
    String(error.message).includes("identifiers.manuscript_ga_number")
  ) {
    return sendValidationError(res, "ga_number", ERRORS.DUPLICATE_GA_NUMBER);
  }
  if (error.code === ERRORS.MANUSCRIPT_IN_USE.code) {
    return sendError(res, ERRORS.MANUSCRIPT_IN_USE, {
      mention_count: error.mention_count,
      linked_count: error.linked_count,
    });
  }
  return null;
}

/**
 * Check the public list's filter query values and shape them for the model.
 * Returns { filters } or { field, error } like validateManuscript. A blank
 * value is no filter.
 */
function parseListFilters(query) {
  const filters = {};
  for (const name of ["type", "location", "from_year", "to_year", "min_citations"]) {
    if (query[name] !== undefined && typeof query[name] !== "string") {
      return { field: name, error: ERRORS.INVALID_BODY_FIELD };
    }
  }
  const type = cleanText(query.type);
  if (type !== null) {
    if (!manuscriptsModel.MANUSCRIPT_TYPES.includes(type)) {
      return { field: "type", error: ERRORS.INVALID_BODY_FIELD };
    }
    filters.type = type;
  }
  const location = cleanText(query.location);
  if (location !== null) filters.location = location;
  for (const [name, key, pattern] of [
    ["from_year", "fromYear", /^-?[1-9]\d{0,3}$/],
    ["to_year", "toYear", /^-?[1-9]\d{0,3}$/],
    ["min_citations", "minCitations", /^[1-9]\d{0,5}$/],
  ]) {
    const raw = cleanText(query[name]);
    if (raw === null) continue;
    if (!pattern.test(raw)) return { field: name, error: ERRORS.INVALID_NUMERIC_PARAM };
    filters[key] = Number(raw);
  }
  return { filters };
}

router.get("/", (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    const { filters, field, error } = parseListFilters(req.query);
    if (error) return sendValidationError(res, field, error);
    const { page, limit } = req.query;
    res.json(manuscriptsModel.getPublishedManuscripts({ ...filters, page, limit }));
  } catch (error) {
    console.error("GET /manuscripts failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// Registered before /:id, or the parameter swallows this path (API-7).
// Drafts appear here, so it needs a session (API-5).
router.get("/admin", requireAuth, (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    const filter = req.query.filter ?? "all";
    if (!Object.hasOwn(manuscriptsModel.ADMIN_FILTERS, filter)) {
      return sendValidationError(res, "filter", ERRORS.INVALID_BODY_FIELD);
    }
    res.json(
      manuscriptsModel.getAdminManuscripts({
        page: req.query.page,
        limit: req.query.limit,
        filter,
        search: req.query.search,
        mode: req.query.mode,
      }),
    );
  } catch (error) {
    console.error("GET /manuscripts/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.post("/", requireAuth, (req, res) => {
  try {
    if (refuseStateChange(req, res)) return;
    const { data, field, error } = validateManuscript(req.body);
    if (error) return sendValidationError(res, field, error);
    res.status(201).json(manuscriptsModel.createManuscript(data));
  } catch (error) {
    if (sendModelRefusal(res, error)) return;
    console.error("POST /manuscripts failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (refuseStateChange(req, res)) return;
    const { data, field, error } = validateManuscript(req.body);
    if (error) return sendValidationError(res, field, error);
    const updated = manuscriptsModel.updateManuscript(id, data);
    if (!updated) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "manuscript", id });
    }
    res.json(updated);
  } catch (error) {
    if (sendModelRefusal(res, error)) return;
    console.error("PUT /manuscripts/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (!manuscriptsModel.removeManuscript(id)) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "manuscript", id });
    }
    res.status(204).end();
  } catch (error) {
    if (sendModelRefusal(res, error)) return;
    console.error("DELETE /manuscripts/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

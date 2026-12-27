// Pictures HTTP routes: the admin registry list, one picture with its
// usages, metadata edits and the guarded delete. Thin handlers over the
// picture model (API-1); uploads themselves go through POST /uploads.
// Mounted at /pictures in server.js, before the global JSON parser, so
// this router carries its own parser for the metadata edit.

const express = require("express");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams } = require("../lib/request-params");
const pictureModel = require("../models/picture.model");
const { isAiUses } = require("../lib/ai-uses");
const { DETAIL_FIELDS, parseDetails } = require("../lib/picture-details");
const { removeStoredImage } = require("../lib/image-intake");

const router = express.Router();
router.use(express.json({ limit: "1mb" }));

const FILTERS = [
  "all",
  "used",
  "unused",
  "missing-alt",
  "missing-caption",
  "missing-credit",
];
const SORTS = ["newest", "oldest", "name"];
const CONTENT_TYPES = [
  "evidence",
  "essays",
  "responses",
  "historiography",
  "blog-posts",
  "news-articles",
  "academic-challenges",
  "popular-challenges",
  "challenges",
  "site-settings",
  "maps",
];
const METADATA_FIELDS = ["alt", "caption", "credit", "details", "tags", "is_decorative", "ai_uses"];
const TEXT_MAX_LENGTH = 2000;
const TAG_MAX_LENGTH = 50;
const TAGS_MAX_COUNT = 50;
const TAG_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u;

/** The registry row as the admin reads it: the flag is a boolean here. */
function presentPicture(row) {
  return { ...row, details: parseDetails(row.details), is_decorative: Boolean(row.is_decorative) };
}

function invalidMetadata(res, field) {
  return sendValidationError(res, field, ERRORS.INVALID_PICTURE_METADATA);
}

// The source link becomes an href on public pages, so only https passes.
function validDetails(details) {
  if (typeof details !== "object" || Array.isArray(details)) return false;
  return Object.entries(details).every(([field, value]) =>
    DETAIL_FIELDS.includes(field) &&
    (value === null ||
      (typeof value === "string" &&
        value.length <= TEXT_MAX_LENGTH &&
        (field !== "source_url" || !value.trim() || /^https:\/\/\S+$/.test(value.trim())))));
}

/** First metadata problem in a PUT body, as a field name, or null. */
function metadataProblem(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "body";
  for (const field of Object.keys(body)) {
    if (!METADATA_FIELDS.includes(field)) return field;
  }
  for (const field of ["alt", "caption", "credit"]) {
    const value = body[field];
    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== "string" || value.length > TEXT_MAX_LENGTH)
    ) {
      return field;
    }
  }
  if (!isAiUses(body.ai_uses)) return "ai_uses";
  if (body.details !== undefined && body.details !== null && !validDetails(body.details)) {
    return "details";
  }
  if (body.tags !== undefined && body.tags !== null) {
    const tags = Array.isArray(body.tags) ? body.tags : String(body.tags).split(",");
    if (
      typeof body.tags !== "string" &&
      !Array.isArray(body.tags)
    ) {
      return "tags";
    }
    const cleaned = tags.map((tag) => String(tag).trim()).filter(Boolean);
    if (
      cleaned.length > TAGS_MAX_COUNT ||
      cleaned.some(
        (tag) => tag.length > TAG_MAX_LENGTH || !TAG_PATTERN.test(tag),
      )
    ) {
      return "tags";
    }
  }
  if (
    body.is_decorative !== undefined &&
    typeof body.is_decorative !== "boolean" &&
    body.is_decorative !== 0 &&
    body.is_decorative !== 1
  ) {
    return "is_decorative";
  }
  return null;
}

// GET /pictures — the registry grid: paginated, searchable, filtered.
router.get("/", requireAuth, (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    const { search, mode, filter, sort, tag, contentType } = req.query;
    if (filter !== undefined && !FILTERS.includes(filter)) {
      return sendValidationError(res, "filter", ERRORS.INVALID_BODY_FIELD, {
        allowed: FILTERS,
      });
    }
    if (sort !== undefined && !SORTS.includes(sort)) {
      return sendValidationError(res, "sort", ERRORS.INVALID_BODY_FIELD, {
        allowed: SORTS,
      });
    }
    if (contentType !== undefined && !CONTENT_TYPES.includes(contentType)) {
      return sendValidationError(res, "contentType", ERRORS.INVALID_BODY_FIELD, {
        allowed: CONTENT_TYPES,
      });
    }
    for (const [field, value] of [
      ["search", search],
      ["tag", tag],
    ]) {
      if (value !== undefined && typeof value !== "string") {
        return sendValidationError(res, field, ERRORS.INVALID_BODY_FIELD);
      }
    }
    const result = pictureModel.listPictures({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 60,
      search,
      mode,
      filter,
      sort,
      tag,
      contentType,
    });
    res.json({ ...result, items: result.items.map(presentPicture) });
  } catch (error) {
    console.error("GET /pictures failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /pictures/:id — one picture with every usage the scan finds.
router.get("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const picture = pictureModel.getPicture(id);
    if (!picture) return sendError(res, ERRORS.PICTURE_NOT_FOUND, { id });
    res.json({
      ...presentPicture(picture),
      usages: pictureModel.listPictureUsages(picture),
    });
  } catch (error) {
    console.error("GET /pictures/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /pictures/:id — canonical alt, caption, credit, details, tags, decorative.
router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const problem = metadataProblem(req.body);
    if (problem) return invalidMetadata(res, problem);
    const existing = pictureModel.getPicture(id);
    if (!existing) return sendError(res, ERRORS.PICTURE_NOT_FOUND, { id });

    const merged = { ...existing, ...req.body };
    if (merged.is_decorative && merged.alt) {
      return invalidMetadata(res, "alt");
    }
    const updated = pictureModel.updatePicture(id, req.body);
    res.json(presentPicture(updated));
  } catch (error) {
    console.error("PUT /pictures/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /pictures/:id — only when the usage scan shows no usage. A body
// the scan cannot read blocks the delete too: it might hold this picture.
router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const picture = pictureModel.getPicture(id);
    if (!picture) return sendError(res, ERRORS.PICTURE_NOT_FOUND, { id });

    const usages = pictureModel.listPictureUsages(picture);
    if (usages.length) {
      return sendError(res, ERRORS.PICTURE_IN_USE, {
        id,
        usage_count: usages.filter((usage) => !usage.unreadable).length,
        unreadable_count: usages.filter((usage) => usage.unreadable).length,
      });
    }

    pictureModel.deletePicture(id);
    const removal = removeStoredImage([
      picture.image_path,
      picture.thumb_path,
      picture.display_path,
    ]);
    if (removal.failed.length || removal.refused.length) {
      console.warn(`DELETE /pictures/${id} left files behind:`, removal);
    }
    res.json({
      id,
      deleted: true,
      removed_files: removal.removed,
      missing_files: removal.missing,
      file_removal_failures: removal.failed,
      refused_files: removal.refused,
    });
  } catch (error) {
    console.error("DELETE /pictures/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

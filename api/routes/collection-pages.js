// The admin read and save of the hand-written collection pages, mounted at
// /collection-pages in server.js and called by admin/collections/page.html. There
// is no public read: a save writes the files that visitors load.

const express = require("express");
const collectionPageModel = require("../models/collection-page.model");
const writer = require("../services/collection-page-writer");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendRichTextError, sendValidationError } = require("../lib/error-handler");
const { validateBodyField } = require("../lib/rich-text-document");

const MAX_HEADING = 200;
const MAX_SLIDE_FIELD = 500;
const MAX_SLIDES = 100;
const SLIDE_FIELDS = ["image", "title", "artist", "medium", "label", "verses", "credit"];

const router = express.Router();

const isShortText = (value, max) => typeof value === "string" && value.length <= max;

function isSlideList(slides) {
  return (
    Array.isArray(slides) &&
    slides.length <= MAX_SLIDES &&
    slides.every(
      (slide) =>
        slide !== null &&
        typeof slide === "object" &&
        SLIDE_FIELDS.every((field) => isShortText(slide[field], MAX_SLIDE_FIELD)) &&
        slide.title.trim() !== "",
    )
  );
}

function findBodyProblem(body) {
  const invalid = (field) => ({ field, errorDef: ERRORS.INVALID_BODY_FIELD });
  if (body.heading !== undefined && !(isShortText(body.heading, MAX_HEADING) && body.heading.trim())) return invalid("heading");
  // The page always has text above the list, so an empty `above` is a mistake.
  if (body.above === null || body.above === "") return invalid("above");
  if (body.slides !== undefined && !isSlideList(body.slides)) return invalid("slides");
  return validateBodyField(body, "above") || validateBodyField(body, "below");
}

router.get("/admin/:key", requireAuth, (req, res) => {
  try {
    const page = collectionPageModel.get(req.params.key);
    if (!page) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "page", id: req.params.key });
    res.json({ ...page, records: writer.slideRecords(req.params.key) });
  } catch (error) {
    console.error("GET /collection-pages/admin/:key failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.put("/:key", requireAuth, async (req, res) => {
  try {
    const problem = findBodyProblem(req.body);
    if (problem) return sendValidationError(res, problem.field, problem.errorDef, problem.extra || {});
    const saved = collectionPageModel.update(req.params.key, req.body);
    if (!saved) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "page", id: req.params.key });
    // admin/assets/js/admin.js warns on this header. The save stays.
    const written = await writer.publishCollectionPage(req.params.key);
    if (!written.ok) res.setHeader("X-Public-Page", "failed");
    res.json(saved);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("PUT /collection-pages/:key failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

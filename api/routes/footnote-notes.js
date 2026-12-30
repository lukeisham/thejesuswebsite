// Shared footnote note HTTP routes, mounted at /footnote-notes by api/server.js.
// The admin footnote editor calls them. A note's text reaches the public pages
// only through the records that cite it, so every route needs a session (API-5).

const express = require("express");
const footnoteNoteModel = require("../models/footnote-note.model");
const pageSync = require("../services/page-sync");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { MAX_FOOTNOTE_CHARS } = require("../lib/rich-text-document");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam, validatePageParams } = require("../lib/request-params");

const router = express.Router();

// The text a footnote node may hold, so a note is never longer than its copies.
// Returns the text, or null after a 400 was sent.
function readText(req, res) {
  const text = req.body?.text;
  if (text === undefined || text === null) {
    sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: ["text"] });
    return null;
  }
  if (typeof text !== "string" || text.trim() === "" || text.length > MAX_FOOTNOTE_CHARS) {
    sendValidationError(res, "text", ERRORS.INVALID_BODY_FIELD, {
      reason: `text must be 1 to ${MAX_FOOTNOTE_CHARS} characters`,
    });
    return null;
  }
  return text;
}

router.get("/", requireAuth, (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    res.json(footnoteNoteModel.list(req.query));
  } catch (error) {
    console.error("GET /footnote-notes failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.post("/", requireAuth, (req, res) => {
  try {
    const text = readText(req, res);
    if (text === null) return;
    const { note, changed } = footnoteNoteModel.create(text);
    // services/record-saves.js reads the top-level id to name the creator.
    res.status(201).json({ id: note.id, note, recordsChanged: changed.length });
  } catch (error) {
    console.error("POST /footnote-notes failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const text = readText(req, res);
    if (text === null) return;
    if (!footnoteNoteModel.getById(id)) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "footnote note", id: req.params.id });
    }
    const { note, changed } = footnoteNoteModel.update(id, text);
    // The text is printed on each page that cites it, so those pages are rewritten.
    if (!pageSync.regenerateRecordPages(changed)) res.setHeader(pageSync.FAILED_HEADER, "failed");
    res.json({ note, recordsChanged: changed.length });
  } catch (error) {
    console.error("PUT /footnote-notes/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.delete("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (!footnoteNoteModel.getById(id)) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "footnote note", id: req.params.id });
    }
    const { changed } = footnoteNoteModel.remove(id);
    res.json({ id, recordsChanged: changed.length });
  } catch (error) {
    console.error("DELETE /footnote-notes/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

// The admin read and save of the Home and About pages, mounted at /site-pages in
// server.js and called by admin/pages/index.html. There is no public read: a save
// writes the HTML file that visitors load.

const express = require("express");
const sitePageModel = require("../models/site-page.model");
const writer = require("../services/site-page-writer");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendRichTextError, sendValidationError } = require("../lib/error-handler");
const { validateBodyField } = require("../lib/rich-text-document");
const { isAiUses, isAiParts } = require("../lib/ai-uses");

const router = express.Router();

function findBodyProblem(body) {
  if (!isAiUses(body.ai_uses)) return { field: "ai_uses", errorDef: ERRORS.INVALID_BODY_FIELD };
  if (!isAiParts(body.ai_parts)) return { field: "ai_parts", errorDef: ERRORS.INVALID_BODY_FIELD };
  // A page is never blank, so a save that sends no text for it is a mistake.
  if (body.page_content === null || body.page_content === "") {
    return { field: "page_content", errorDef: ERRORS.INVALID_BODY_FIELD };
  }
  return validateBodyField(body, "page_content");
}

router.get("/admin/:key", requireAuth, (req, res) => {
  try {
    const page = sitePageModel.get(req.params.key);
    if (!page) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "page", id: req.params.key });
    res.json(page);
  } catch (error) {
    console.error("GET /site-pages/admin/:key failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.put("/:key", requireAuth, (req, res) => {
  try {
    const problem = findBodyProblem(req.body);
    if (problem) return sendValidationError(res, problem.field, problem.errorDef, problem.extra || {});
    const saved = sitePageModel.update(req.params.key, req.body);
    if (!saved) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "page", id: req.params.key });
    // admin/assets/js/admin.js warns on this header. The save stays.
    const written = writer.publishSitePage(req.params.key);
    if (!written.ok) res.setHeader("X-Public-Page", "failed");
    res.json(saved);
  } catch (error) {
    if (sendRichTextError(res, error)) return;
    console.error("PUT /site-pages/:key failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

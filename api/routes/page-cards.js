// The admin read and save of the contents-page cards, mounted at /page-cards in
// server.js and called by admin/cards/index.html. There is no public read: a save
// writes the HTML file that visitors load. A card exists only if its page holds it,
// so there is no create or delete.

const express = require("express");
const pageCardModel = require("../models/page-card.model");
const writer = require("../services/page-card-writer");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");

const router = express.Router();

// The same limits as the maxlength values in admin/assets/js/admin-cards.js.
const MAX_LENGTHS = { title: 120, description: 400 };

function findBodyProblem(body) {
  for (const [field, max] of Object.entries(MAX_LENGTHS)) {
    const value = body[field];
    if (typeof value !== "string" || !value.trim()) return { field, errorDef: ERRORS.INVALID_BODY_FIELD };
    if (value.length > max) {
      return { field, errorDef: ERRORS.INPUT_EXCEEDS_MAX_LENGTH, extra: { max, received: value.length } };
    }
  }
  return null;
}

router.get("/admin", requireAuth, (req, res) => {
  try {
    res.json(writer.listCardPages());
  } catch (error) {
    console.error("GET /page-cards/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.put("/", requireAuth, (req, res) => {
  try {
    const problem = findBodyProblem(req.body);
    if (problem) return sendValidationError(res, problem.field, problem.errorDef, problem.extra || {});
    const { url } = req.body;
    const page = writer.listCardPages().find(({ cards }) => cards.some((card) => card.url === url));
    if (!page) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "card", id: url });
    const title = req.body.title.trim();
    const description = req.body.description.trim();
    pageCardModel.save(url, title, description);
    // admin/assets/js/admin.js warns on this header. The save stays.
    const written = writer.publishCardPage(page.key);
    if (!written.ok) res.setHeader("X-Public-Page", "failed");
    res.json({ url, title, description });
  } catch (error) {
    console.error("PUT /page-cards failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

// All-content HTTP route. Admin dashboard view of every content record
// (published + draft) across every entity except Wikipedia and News Articles.
// Read-only here; editing and publishing happen via each entity's own route.
// All SQL lives in the model.

const express = require("express");
const contentModel = require("../models/content.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");

const router = express.Router();

// GET /content?search=term&mode=fuzzy — every content item across all entities
// (admin only). Both values are optional. `search` takes a title or a unique ID.
router.get("/", requireAuth, (req, res) => {
  try {
    res.json(contentModel.getAllContent(req.query));
  } catch (error) {
    console.error("GET /content failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

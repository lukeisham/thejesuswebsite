// The list of recent saves for the Settings page. Any signed-in person can read
// it. admin/assets/js/admin-recent-saves.js is the one caller.

const express = require("express");
const requireAuth = require("../middleware/auth");
const recordSaveModel = require("../models/record-save.model");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");

const router = express.Router();
const LIST_LIMIT = 100;

// GET /record-saves/admin — the latest saves, newest first.
router.get("/admin", requireAuth, (req, res) => {
  try {
    res.json(recordSaveModel.listRecent(LIST_LIMIT));
  } catch (error) {
    console.error("GET /record-saves/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

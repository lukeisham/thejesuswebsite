// Mounted at /api/timeline. The public routes are read-only and api/models/
// timeline.model.js keeps drafts out of them.

const express = require("express");
const timelineModel = require("../models/timeline.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");

const router = express.Router();

// Whole records, for AI agents (the MCP tool getTimelineEvents). The public page
// reads /nodes instead.
router.get("/", (req, res) => {
  try {
    // Forward only the era filter. Spreading req.query here would let an
    // anonymous caller set includeDrafts and unpublish the draft guard
    // (API-5: the model decides published-only, never the query string).
    res.json(
      timelineModel.getTimelineEvents({ timeline_era: req.query.timeline_era }),
    );
  } catch (error) {
    console.error("GET /timeline failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// Registered before /:era, or the parameter swallows this path (API-7).
// The public page reads it through getTimelineNodes in frontend/assets/js/api.js.
router.get("/nodes", (req, res) => {
  try {
    // Only the era filter passes, for the same reason as on GET / (API-5).
    res.json(
      timelineModel.getTimelineNodes({ timeline_era: req.query.timeline_era }),
    );
  } catch (error) {
    console.error("GET /timeline/nodes failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// Read by the admin timeline editor; `?unplaced=1` gives its holding pen.
// Registered before /:era, or the parameter swallows this path (API-7).
router.get("/admin", requireAuth, (req, res) => {
  try {
    if (req.query.unplaced === "1") {
      return res.json(timelineModel.getUnplacedEvents());
    }
    res.json(
      timelineModel.getTimelineEvents({ ...req.query, includeDrafts: true }),
    );
  } catch (error) {
    console.error("GET /timeline/admin failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/:era", (req, res) => {
  try {
    if (!timelineModel.ERA_ORDER.includes(req.params.era)) {
      return sendError(res, ERRORS.INVALID_URL_PARAM, { field: "era", received: req.params.era });
    }
    res.json(timelineModel.getByEra(req.params.era));
  } catch (error) {
    console.error("GET /timeline/:era failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

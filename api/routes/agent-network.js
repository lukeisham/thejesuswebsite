// Owner-only: which networks the agent key works from. The key cannot reach
// these routes, so it cannot move its own lock.
// admin/assets/js/admin-agent-network.js is the one caller.
const express = require("express");
const auth = require("../middleware/auth");
const { getNetworks, allowTried, clearAllowed } = require("../models/agent-network.model");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");

const router = express.Router();

function handle(route, action) {
  return (req, res) => {
    try {
      action(req, res);
    } catch (error) {
      console.error(`${route} failed:`, error);
      sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
  };
}

router.get("/", auth.requireOwner, handle("GET /agent-network", (req, res) => {
  res.json({ networks: getNetworks() });
}));

router.put("/", auth.requireOwner, handle("PUT /agent-network", (req, res) => {
  const { address } = req.body ?? {};
  if (typeof address !== "string" || !allowTried(address)) {
    return sendError(res, ERRORS.MISSING_BODY_FIELD, { field: "address" });
  }
  res.json({ networks: getNetworks() });
}));

router.delete("/", auth.requireOwner, handle("DELETE /agent-network", (req, res) => {
  clearAllowed();
  res.json({ networks: getNetworks() });
}));

module.exports = router;

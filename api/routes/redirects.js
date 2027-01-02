// Mounted at /redirects by api/server.js. The @moved location of
// deploy/nginx.conf sends here each page address that has no file, which
// includes each evidence PURL (lib/evidence-purl.js) and timeline-data PURL.

const express = require("express");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");
const redirectModel = require("../models/redirect.model");

const router = express.Router();

// Before the catch-all, which would take these paths (API-7). A 302, because a
// 301 tells a client to replace the PURL with the slug address.
router.get("/id/timeline-data/:id", (req, res) => {
  try {
    // Not parseIdParam: it answers 400, and an address that cannot exist is a 404.
    const id = /^[1-9]\d*$/.test(req.params.id) ? Number(req.params.id) : null;
    const target = id && redirectModel.findTimelineDataAddress(id);
    if (!target) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "page" });
    res.redirect(302, target);
  } catch (error) {
    console.error("GET /redirects/id/timeline-data/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/id/evidence/:id", (req, res) => {
  try {
    // Not parseIdParam: it answers 400, and an address that cannot exist is a 404.
    const id = /^[1-9]\d*$/.test(req.params.id) ? Number(req.params.id) : null;
    const address = id && redirectModel.findEvidenceAddress(id);
    if (!address) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "page" });
    res.redirect(302, address);
  } catch (error) {
    console.error("GET /redirects/id/evidence/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get(/.*/, (req, res) => {
  try {
    const address = redirectModel.findNewAddress(decodeURIComponent(req.path));
    if (!address) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "page" });
    // middleware/security-headers.js gives this a 60-second lifetime. A browser
    // keeps a 301 with none for ever, so a slug changed back would loop.
    res.redirect(301, address);
  } catch (error) {
    // A malformed escape such as "%zz" is an address that cannot exist.
    if (error instanceof URIError) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "page" });
    // The path is the caller's text, so it is never part of the format string:
    // an escape such as "%c3" there would swallow the error.
    console.error("GET /redirects%s failed:", req.path, error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

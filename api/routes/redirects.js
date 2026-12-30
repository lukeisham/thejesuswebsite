// Mounted at /redirects by api/server.js. The @moved location of
// deploy/nginx.conf sends here each page address that has no file.

const express = require("express");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");
const redirectModel = require("../models/redirect.model");

const router = express.Router();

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
    console.error(`GET /redirects${req.path} failed:`, error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

// Analytics HTTP routes. The POST endpoint is public (the site records its own
// page views); the dashboard reads are admin-only. All SQL lives in the model.
// The one writer is recordPageView() in frontend/assets/js/api.js. The reader is
// admin/assets/js/analytics.js, which renders the response keys by name.
// Guide: setup/ARCHITECTURE/analytics.md.
// This file wins a disagreement with setup/ARCHITECTURE/analytics.md.

const express = require("express");
const analyticsModel = require("../models/analytics.model");
const requireAuth = require("../middleware/auth");
const rateLimit = require("../middleware/rate-limit");
const uaParser = require("../services/ua-parser");
const geoip = require("../services/geoip");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");

const router = express.Router();

const analyticsPostLimit = rateLimit({ maxAttempts: 30, windowMs: 60_000 });

// recordPageView() in frontend/assets/js/api.js cuts page and referrer to the
// same numbers. It never reads the reply, so a longer value loses the view.
const MAX_FIELD_LENGTHS = { page: 500, referrer: 500, session_id: 100 };

// SQLite reads a negative LIMIT as "no limit" and rejects a fraction.
function boundedLimit(raw, fallback, max) {
  return Math.max(1, Math.min(Math.trunc(Number(raw)) || fallback, max));
}

router.post("/", analyticsPostLimit, (req, res) => {
  try {
    if (!req.body.page || typeof req.body.page !== "string") {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, { field: "page" });
    }

    // better-sqlite3 cannot bind an object or a boolean, so a wrong type must
    // stop here (API-4). Both optional fields can be null or absent.
    for (const field of ["referrer", "session_id"]) {
      const value = req.body[field];
      if (value !== undefined && value !== null && typeof value !== "string") {
        return sendValidationError(res, field, ERRORS.INVALID_BODY_FIELD);
      }
    }

    // JS-2: cap field lengths before they reach the database.
    for (const field of ["page", "referrer", "session_id"]) {
      const value = req.body[field];
      if (
        typeof value === "string" &&
        value.length > MAX_FIELD_LENGTHS[field]
      ) {
        return sendError(res, ERRORS.INPUT_EXCEEDS_MAX_LENGTH, { field });
      }
    }

    // The server derives the values below from the request, so the client has no
    // body field for them. Each one is optional: a failure is logged and the
    // view is still recorded. The logs leave out the IP address and the
    // referrer, which identify a visitor.
    const ua = req.get("user-agent") || null;
    let device = { device_type: null, browser: null, os: null };
    if (ua) {
      try {
        device = uaParser.parse(ua);
      } catch (error) {
        console.warn("POST /analytics: user-agent parse failed:", error);
      }
    }

    let geo = { country: null };
    try {
      geo = geoip.lookup(req.ip);
    } catch (error) {
      console.warn("POST /analytics: country lookup failed:", error);
    }

    let isBot = 0;
    try {
      isBot = uaParser.isBot(ua) ? 1 : 0;
    } catch (error) {
      console.warn("POST /analytics: bot detection failed:", error);
    }

    let searchTerms = null;
    try {
      searchTerms = uaParser.parseSearchTerms(req.body.referrer || null);
    } catch (error) {
      console.warn("POST /analytics: search-term parse failed:", error);
    }

    analyticsModel.record({
      page: req.body.page,
      referrer: req.body.referrer || null,
      user_agent: ua,
      session_id: req.body.session_id || null,
      device_type: device.device_type,
      browser: device.browser,
      os: device.os,
      country: geo.country,
      is_bot: isBot,
      search_terms: searchTerms,
    });
    res.status(204).end();
  } catch (error) {
    console.error("POST /analytics failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// ?since= takes an ISO 8601 date. The model converts it to the stored format.
router.get("/summary", requireAuth, (req, res) => {
  try {
    res.json(analyticsModel.getSummary(req.query.since || null));
  } catch (error) {
    console.error("GET /analytics/summary failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/top-pages", requireAuth, (req, res) => {
  try {
    res.json(
      analyticsModel.getTopPages(boundedLimit(req.query.limit, 20, 100)),
    );
  } catch (error) {
    console.error("GET /analytics/top-pages failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// ?external=true excludes same-site referrers (thejesuswebsite.org).
router.get("/top-referrers", requireAuth, (req, res) => {
  try {
    const external = req.query.external === "true";
    res.json(
      analyticsModel.getTopReferrers(
        boundedLimit(req.query.limit, 20, 100),
        external,
      ),
    );
  } catch (error) {
    console.error("GET /analytics/top-referrers failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// ?days= accepts only the values that getTopPagesWithTrend() allows.
router.get("/", requireAuth, (req, res) => {
  try {
    const daysParam = req.query.days;
    let days = 30;

    if (daysParam !== undefined) {
      days = Number(daysParam);
      if (![7, 30, 90].includes(days)) {
        return sendError(res, ERRORS.INVALID_NUMERIC_PARAM, { field: "days", received: daysParam });
      }
    }

    const since = new Date(
      Date.now() - days * 24 * 60 * 60 * 1000,
    ).toISOString();
    const summary = analyticsModel.getSummary(since);
    const pageViews = analyticsModel.getTopPagesWithTrend(days, 5);
    const referrers = analyticsModel.getTopReferrers(20, true);

    const stats = [
      { label: "Total Page Views", value: summary.total_views },
      { label: "Unique Sessions", value: summary.unique_sessions },
      { label: "Top Page", value: pageViews[0]?.views || 0 },
      { label: "Top Referrer", value: referrers[0]?.count || 0 },
    ];

    res.json({ stats, pageViews, referrers });
  } catch (error) {
    console.error("GET /analytics failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/recent", requireAuth, (req, res) => {
  try {
    res.json(
      analyticsModel.getRecent(boundedLimit(req.query.limit, 50, 200)),
    );
  } catch (error) {
    console.error("GET /analytics/recent failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/top-countries", requireAuth, (req, res) => {
  try {
    res.json(
      analyticsModel.getTopCountries(
        req.query.since || null,
        boundedLimit(req.query.limit, 10, 50),
      ),
    );
  } catch (error) {
    console.error("GET /analytics/top-countries failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/device-breakdown", requireAuth, (req, res) => {
  try {
    res.json(analyticsModel.getDeviceBreakdown(req.query.since || null));
  } catch (error) {
    console.error("GET /analytics/device-breakdown failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/search-terms", requireAuth, (req, res) => {
  try {
    res.json(
      analyticsModel.getSearchTerms(
        req.query.since || null,
        boundedLimit(req.query.limit, 20, 100),
      ),
    );
  } catch (error) {
    console.error("GET /analytics/search-terms failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/bot-stats", requireAuth, (req, res) => {
  try {
    res.json(analyticsModel.getBotStats(req.query.since || null));
  } catch (error) {
    console.error("GET /analytics/bot-stats failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

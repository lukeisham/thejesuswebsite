// Analytics HTTP routes. The two POST endpoints are public (the site records its
// own page views and speed values); the dashboard reads are admin-only. All SQL lives in the model.
// The writers are recordPageView() and recordWebVitals() in
// frontend/assets/js/api.js. routes/performance.js reads the speed values. The reader is
// admin/assets/js/analytics.js, which renders the response keys by name.
// Guide: setup/ARCHITECTURE/analytics.md.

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

const vitalsPostLimit = rateLimit({ maxAttempts: 30, windowMs: 60_000 });

// The most a real page can report. Without a ceiling one forged row could be any
// size. CLS has no unit; the times are milliseconds. The keys are columns of
// web_vitals and the values that utils/web-vitals.js sends from the browser.
const VITAL_MAXIMUMS = { lcp_ms: 600_000, cls: 100, inp_ms: 600_000 };

// recordPageView() in frontend/assets/js/api.js cuts page and referrer to the
// same numbers. It never reads the reply, so a longer value loses the view.
const MAX_FIELD_LENGTHS = { page: 500, referrer: 500, session_id: 100 };

// The caller sets the user-agent header and a row is kept for a year, so an uncut
// value lets one address fill the disk. It is cut, not rejected, so the view still
// counts. The parsers read the whole header.
const MAX_USER_AGENT_LENGTH = 512;

// SQLite reads a negative LIMIT as "no limit" and rejects a fraction.
function boundedLimit(raw, fallback, max) {
  return Math.max(1, Math.min(Math.trunc(Number(raw)) || fallback, max));
}

// Reads ?since=. Returns null when absent or empty, the ISO string when it parses,
// and undefined when it cannot be read. The caller answers undefined with 400.
// A time with no zone is UTC, like the stored visited_at values. Date.parse alone
// would read it as the server's local time.
// A date that does not parse would otherwise match nothing and look like "no data".
function readSince(raw) {
  if (raw === undefined || raw === "") return null;
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(raw)) return undefined;
  const zoneless = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(raw);
  const ms = Date.parse(zoneless ? `${raw.replace(" ", "T")}Z` : raw);
  if (Number.isNaN(ms)) return undefined;
  return new Date(ms).toISOString();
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

    const { touch } = req.body;
    if (touch !== undefined && typeof touch !== "boolean") {
      return sendValidationError(res, "touch", ERRORS.INVALID_BODY_FIELD);
    }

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
    // body field for them. `touch` is the one hint the request headers lack: it
    // goes to the parser and is not stored. Each one is optional: a failure is logged and the
    // view is still recorded. The logs leave out the IP address and the
    // referrer, which identify a visitor.
    const ua = req.get("user-agent") || null;
    let device = { device_type: null, browser: null, os: null };
    if (ua) {
      try {
        device = uaParser.parse(ua, touch);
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
      user_agent: ua?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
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

// A visitor has no sign-in, so none is asked for. Its own limit stops speed
// reports from using up the page-view limit.
router.post("/web-vitals", vitalsPostLimit, (req, res) => {
  try {
    const { page } = req.body ?? {};
    if (!page || typeof page !== "string") {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, { field: "page" });
    }
    if (page.length > MAX_FIELD_LENGTHS.page) {
      return sendError(res, ERRORS.INPUT_EXCEEDS_MAX_LENGTH, { field: "page" });
    }

    const row = { page };
    for (const [field, maximum] of Object.entries(VITAL_MAXIMUMS)) {
      const value = req.body[field] ?? null;
      if (value !== null && !(Number.isFinite(value) && value >= 0 && value <= maximum)) {
        return sendValidationError(res, field, ERRORS.INVALID_BODY_FIELD);
      }
      row[field] = value;
    }
    if (Object.keys(VITAL_MAXIMUMS).every((field) => row[field] === null)) {
      return sendValidationError(res, "lcp_ms", ERRORS.INVALID_BODY_FIELD);
    }

    // A crawler's timings are not a visitor's experience.
    if (!uaParser.isBot(req.get("user-agent") || null)) analyticsModel.recordWebVitals(row);
    res.status(204).end();
  } catch (error) {
    console.error("POST /analytics/web-vitals failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// ?since= takes an ISO 8601 date. The model converts it to the stored format.
// Every route that reads since answers an unreadable date with 400 (readSince).
// ?external=true excludes same-site referrers (thejesuswebsite.org).
router.get("/top-referrers", requireAuth, (req, res) => {
  try {
    const external = req.query.external === "true";
    const since = readSince(req.query.since);
    if (since === undefined) {
      return sendValidationError(res, "since", ERRORS.INVALID_DATE_FORMAT);
    }
    res.json(
      analyticsModel.getTopReferrers(
        boundedLimit(req.query.limit, 20, 100),
        external,
        since,
      ),
    );
  } catch (error) {
    console.error("GET /analytics/top-referrers failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// ?days= accepts only the values that getTopPagesWithTrend() allows. The response
// `since` is the window start every query used; the dashboard sends it back to
// the other reads so they all cover the same window.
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

    const since = analyticsModel.windowStart(days);
    const summary = analyticsModel.getSummary(since);
    const pageViews = analyticsModel.getTopPagesWithTrend(days, 5, since);
    const referrers = analyticsModel.getTopReferrers(20, true, since);

    const stats = [
      { label: "Total Page Views", value: summary.total_views },
      { label: "Unique Sessions", value: summary.unique_sessions },
      { label: "Top Page Views", value: pageViews[0]?.views || 0 },
      { label: "Top Referrer Visits", value: referrers[0]?.count || 0 },
    ];

    res.json({ stats, pageViews, referrers, since });
  } catch (error) {
    console.error("GET /analytics failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/top-countries", requireAuth, (req, res) => {
  try {
    const since = readSince(req.query.since);
    if (since === undefined) {
      return sendValidationError(res, "since", ERRORS.INVALID_DATE_FORMAT);
    }
    res.json(
      analyticsModel.getTopCountries(since, boundedLimit(req.query.limit, 10, 50)),
    );
  } catch (error) {
    console.error("GET /analytics/top-countries failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/device-breakdown", requireAuth, (req, res) => {
  try {
    const since = readSince(req.query.since);
    if (since === undefined) {
      return sendValidationError(res, "since", ERRORS.INVALID_DATE_FORMAT);
    }
    res.json(analyticsModel.getDeviceBreakdown(since));
  } catch (error) {
    console.error("GET /analytics/device-breakdown failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/search-terms", requireAuth, (req, res) => {
  try {
    const since = readSince(req.query.since);
    if (since === undefined) {
      return sendValidationError(res, "since", ERRORS.INVALID_DATE_FORMAT);
    }
    res.json(
      analyticsModel.getSearchTerms(since, boundedLimit(req.query.limit, 20, 100)),
    );
  } catch (error) {
    console.error("GET /analytics/search-terms failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/bot-stats", requireAuth, (req, res) => {
  try {
    const since = readSince(req.query.since);
    if (since === undefined) {
      return sendValidationError(res, "since", ERRORS.INVALID_DATE_FORMAT);
    }
    res.json(analyticsModel.getBotStats(since));
  } catch (error) {
    console.error("GET /analytics/bot-stats failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

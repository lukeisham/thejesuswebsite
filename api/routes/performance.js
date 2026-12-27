// Real-visitor speed report for admin/assets/js/performance.js. It reads the
// values that POST /analytics/web-vitals stored and judges them against the
// limits. LCP and CLS use the same file as the Lighthouse check, so a lab result
// and a field result cannot disagree about what passes. INP is in its own file
// because a Lighthouse report has no INP.

const express = require("express");
const analyticsModel = require("../models/analytics.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");
const labBudget = require("../scripts/performance-budget.json");
const fieldBudget = require("../scripts/field-budget.json");

const router = express.Router();

const REPORT_DAYS = 30;

// `column` is the key of analyticsModel.getWebVitals(); performance.js shows
// `label` and formats by `key`.
const METRICS = [
  { key: "lcp", column: "lcp_ms", label: "Load time (LCP)", limit: labBudget.lcp.limit },
  { key: "inp", column: "inp_ms", label: "Response delay (INP)", limit: fieldBudget.inp.limit },
  { key: "cls", column: "cls", label: "Layout shift (CLS)", limit: labBudget.cls.limit },
];

function judge(metric, { p75, samples }) {
  return { value: p75, samples, pass: p75 === null ? null : p75 <= metric.limit };
}

router.get("/", requireAuth, (req, res) => {
  try {
    const { overall, pages } = analyticsModel.getWebVitals(analyticsModel.windowStart(REPORT_DAYS));
    res.json({
      days: REPORT_DAYS,
      metrics: METRICS.map((metric) => ({
        key: metric.key,
        label: metric.label,
        limit: metric.limit,
        ...judge(metric, overall[metric.column]),
      })),
      pages: pages.map((page) => ({
        page: page.page,
        loads: page.loads,
        ...Object.fromEntries(METRICS.map((metric) => [metric.key, judge(metric, page[metric.column])])),
      })),
    });
  } catch (error) {
    console.error("GET /performance failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

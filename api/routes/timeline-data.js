// Timeline-data HTTP routes, mounted at /timeline-data by api/server.js over
// routes/record-router.js, with the batch save and the promotion added here.
// api/scripts/agent.js calls the batch, and
// admin/assets/js/admin-record-form.js calls the promotion.
// middleware/agent-key.js lets the agent key use the batch and not the
// promotion. services/page-sync.js and services/record-saves.js read `saved`
// and `created` from the batch answer.

const timelineDataModel = require("../models/timeline-data.model");
const witnessModel = require("../models/witness.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam } = require("../lib/request-params");
const { createRecordRouter } = require("./record-router");

// A batch is checked and saved while the request holds the process, so it is
// bounded. services/page-sync.js reads the same number of changes.
const MAX_BATCH = 100;

const router = createRecordRouter({
  model: timelineDataModel,
  path: "/timeline-data",
  entity: "timeline-data record",
  textFields: [
    "title", "author", "date_label", "original_language", "reference", "source_url", "original_url",
    "original_holder", "original_kind", "fact_key", "note",
  ],
  fixedFields: ["td_code"],
  yearFields: ["year_from", "year_to"],
  // The column is NOT NULL, so a null is refused too.
  findExtraProblem: (body) =>
    body.original_kind !== undefined && !witnessModel.ORIGINAL_KINDS.includes(body.original_kind)
      ? "original_kind"
      : null,
});

const isPlainObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * True when every change can be saved. Otherwise the refusal was sent, and it
 * names the bad change by its place in the list, counted from 0.
 */
function checkBatch(res, changes) {
  const refuse = (field, errorDef = ERRORS.INVALID_BODY_FIELD, extra = {}) => {
    sendValidationError(res, field, errorDef, extra);
    return false;
  };
  if (!Array.isArray(changes) || !changes.length || changes.length > MAX_BATCH || !changes.every(isPlainObject)) {
    return refuse("changes");
  }
  const seen = new Set();
  for (const [index, change] of changes.entries()) {
    const { id, ...body } = change;
    // A batch makes drafts and leaves the state of a record alone.
    if (body.published_draft !== undefined) return refuse("published_draft", undefined, { index });
    if (id === undefined) {
      const problem = router.findNewProblem(body);
      if (problem) return refuse(problem.field, problem.errorDef, { index });
      continue;
    }
    if (!Number.isInteger(id) || seen.has(id)) return refuse("id", undefined, { index, id });
    seen.add(id);
    const stored = timelineDataModel.getById(id);
    if (!stored) {
      sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "timeline-data record", id, index });
      return false;
    }
    const problem = router.findChangeProblem(body, stored);
    if (problem) return refuse(problem.field, problem.errorDef, { index, id });
  }
  return true;
}

// POST /timeline-data/batch — make and change many records at once, or preview
// that with dry_run.
router.post("/batch", requireAuth, (req, res) => {
  try {
    const { changes, dry_run: dryRun = false } = req.body ?? {};
    if (typeof dryRun !== "boolean") return sendValidationError(res, "dry_run", ERRORS.INVALID_BODY_FIELD);
    if (!checkBatch(res, changes)) return;
    const { records, created } = timelineDataModel.saveBatch(changes, { dryRun });
    res.json({
      dry_run: dryRun,
      saved: dryRun ? [] : records.map((record) => record.id),
      created: dryRun ? [] : created,
      records,
    });
  } catch (error) {
    console.error("POST /timeline-data/batch failed:", error);
    const errorDef = error.code === "SQLITE_CONSTRAINT_FOREIGNKEY" ? ERRORS.FOREIGN_KEY_VIOLATION : ERRORS.SQL_QUERY_FAILURE;
    sendError(res, errorDef, { index: error.changeIndex });
  }
});

// POST /timeline-data/:id/promote — make a draft witness from the record.
router.post("/:id/promote", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const witnessType = req.body?.witness_type;
    if (!Object.hasOwn(witnessModel.CODE_PREFIXES, witnessType ?? ""))
      return sendValidationError(res, "witness_type", ERRORS.INVALID_BODY_FIELD);
    const result = timelineDataModel.promote(id, witnessType);
    if (!result) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "timeline-data record", id });
    if (result.promoted) return sendError(res, ERRORS.ALREADY_PROMOTED, { id });
    res.status(201).json(result.witness);
  } catch (error) {
    console.error("POST /timeline-data/:id/promote failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

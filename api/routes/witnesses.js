// Witness HTTP routes, mounted at /witnesses by api/server.js over
// routes/record-router.js, with the hosted texts of a witness added here.
// admin/assets/js/admin-witness-texts.js calls the signed-in text routes;
// frontend/assets/js/api.js calls the public one.

const witnessModel = require("../models/witness.model");
const witnessTextModel = require("../models/witness-text.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam } = require("../lib/request-params");
const { validateBodyField, plainText } = require("../lib/rich-text-document");
const { createRecordRouter } = require("./record-router");

const router = createRecordRouter({
  model: witnessModel,
  path: "/witnesses",
  entity: "witness",
  textFields: [
    "title", "author", "date_label", "original_language", "reference", "source_url", "original_url",
    "original_holder", "original_kind", "image", "image_alt",
  ],
  fixedFields: ["witness_type", "witness_code"],
  createRequired: ["witness_type"],
  // Runs on every body, so an absent value passes: create requires the type above.
  findExtraProblem: (body) => {
    if (body.witness_type !== undefined && !Object.hasOwn(witnessModel.CODE_PREFIXES, body.witness_type))
      return "witness_type";
    // The column is NOT NULL, so a null is refused too.
    if (body.original_kind !== undefined && !witnessModel.ORIGINAL_KINDS.includes(body.original_kind))
      return "original_kind";
    return null;
  },
});

const TEXT_FIELDS = ["body", "source_note", "format_note"];

// The text page draws no citations or footnotes, and lib/rich-text-sources.js
// does not list witness_texts, so a shared footnote would never update there.
const REFUSED_NODE = /"type":"(footnote|mla|identifier)"/;

function fail(res, error, route) {
  console.error(`${route} failed:`, error);
  sendError(res, ERRORS.SQL_QUERY_FAILURE);
}

// Answers the error itself and returns null when the id or the kind is unusable.
function findTarget(req, res) {
  const id = parseIdParam(req, res);
  if (id === null) return null;
  const { kind } = req.params;
  if (!witnessTextModel.TEXT_KINDS.includes(kind)) {
    sendValidationError(res, "kind", ERRORS.INVALID_BODY_FIELD);
    return null;
  }
  if (!witnessModel.getById(id)) {
    sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "witness", id });
    return null;
  }
  return { id, kind };
}

router.get("/admin/:id/texts", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (!witnessModel.getById(id)) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "witness", id });
    res.json(witnessTextModel.listAdmin(id));
  } catch (error) {
    fail(res, error, "GET /witnesses/admin/:id/texts");
  }
});

router.put("/:id/texts/:kind", requireAuth, (req, res) => {
  try {
    const target = findTarget(req, res);
    if (!target) return;
    const body = req.body ?? {};
    const missing = TEXT_FIELDS.filter((f) => typeof body[f] !== "string" || !body[f].trim());
    if (missing.length) return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: missing });
    const problem = validateBodyField(body, "body");
    if (problem) return sendValidationError(res, problem.field, problem.errorDef);
    if (!plainText(body.body)) return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: ["body"] });
    const document = typeof body.body === "string" ? JSON.parse(body.body) : body.body;
    if (REFUSED_NODE.test(JSON.stringify(document))) return sendValidationError(res, "body", ERRORS.INVALID_BODY_FIELD);
    res.json(witnessTextModel.save(target.id, target.kind, body));
  } catch (error) {
    fail(res, error, "PUT /witnesses/:id/texts/:kind");
  }
});

router.delete("/:id/texts/:kind", requireAuth, (req, res) => {
  try {
    const target = findTarget(req, res);
    if (!target) return;
    if (!witnessTextModel.remove(target.id, target.kind))
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "witness text", id: target.id });
    res.status(204).end();
  } catch (error) {
    fail(res, error, "DELETE /witnesses/:id/texts/:kind");
  }
});

router.get("/:slug/texts/:kind", (req, res) => {
  try {
    const { slug, kind } = req.params;
    const text = witnessTextModel.getPublished(slug, kind);
    if (!text) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "witness text", slug });
    res.json(text);
  } catch (error) {
    fail(res, error, "GET /witnesses/:slug/texts/:kind");
  }
});

module.exports = router;

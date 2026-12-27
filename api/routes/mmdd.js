// MMDD HTTP routes, mounted at /mmdd by server.js. All SQL lives in
// models/mmdd.model.js. admin/assets/js/admin-mmdd-field.js is the caller. Every
// route needs a session, because MMDD data is never public.

const express = require("express");
const mmddModel = require("../models/mmdd.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam } = require("../lib/request-params");

const router = express.Router();

// The subfield CHECK and the relationship_type CHECK of database/schema.sql.
// admin-mmdd-field.js offers the same types.
const SUBFIELD_PATTERN = /^[a-z0-9-]+$/;
const LINK_TYPES = ["supports", "leads_to", "related"];

function isNode(node) {
  return (
    typeof node?.subfield === "string" &&
    SUBFIELD_PATTERN.test(node.subfield) &&
    [node.x, node.y, node.z].every(Number.isSafeInteger)
  );
}

/** The reason a body cannot be saved, as [field, reason], or null. */
function findFault(evidenceId, body) {
  const { nodes, parents, children } = body;
  for (const [field, list] of Object.entries({ nodes, parents, children })) {
    if (!Array.isArray(list)) return [field, "A list is required."];
  }
  if (!nodes.every(isNode)) {
    return ["nodes", "Each position needs a subfield (a-z, 0-9, hyphens) and whole numbers x, y and z."];
  }
  if (new Set(nodes.map((node) => node.subfield)).size !== nodes.length) {
    return ["nodes", "A record has one position in each subfield."];
  }
  const linked = [...parents, ...children];
  for (const link of linked) {
    if (!Number.isSafeInteger(link?.evidence_id) || !LINK_TYPES.includes(link.relationship_type)) {
      return ["links", "Each link needs a record ID and a type."];
    }
    if (link.evidence_id === evidenceId) return ["links", "A record cannot link to itself."];
    if (!mmddModel.hasEvidence(link.evidence_id)) {
      return ["links", `No evidence record has ID ${link.evidence_id}.`];
    }
  }
  // Parents and children are checked apart: two records can each be the other's parent.
  for (const [field, list] of Object.entries({ parents, children })) {
    if (new Set(list.map((link) => link.evidence_id)).size !== list.length) {
      return [field, "The same record is listed twice."];
    }
  }
  return null;
}

// GET /mmdd/admin/:id — the positions and links of one evidence record.
router.get("/admin/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const data = mmddModel.get(id);
    if (!data) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "evidence", id });
    res.json(data);
  } catch (error) {
    console.error("GET /mmdd/admin/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /mmdd/:id — replace the positions, parents and children of one record.
router.put("/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (!mmddModel.hasEvidence(id)) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "evidence", id });
    const fault = findFault(id, req.body ?? {});
    if (fault) {
      const [field, reason] = fault;
      return sendValidationError(res, field, ERRORS.INVALID_BODY_FIELD, { reason });
    }
    for (const node of req.body.nodes) {
      const holder = mmddModel.findPointHolder(id, node);
      if (holder !== undefined) {
        return sendValidationError(res, "nodes", ERRORS.TAKEN_MMDD_POSITION, {
          reason: `Record ${holder} is at ${node.x}, ${node.y}, ${node.z} in ${node.subfield}.`,
        });
      }
    }
    res.json(mmddModel.replace(id, req.body));
  } catch (error) {
    console.error("PUT /mmdd/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

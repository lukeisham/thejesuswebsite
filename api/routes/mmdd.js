// MMDD HTTP routes, mounted at /mmdd by server.js. All SQL lives in
// models/mmdd.model.js. admin/assets/js/admin-mmdd-field.js and
// admin-mmdd-data.js call the admin routes. GET /, GET /record/:slug and
// GET /:subfield are the public feed, which frontend/assets/js/api.js calls. It
// holds published records only, and answers 404 while the switch is off. Every
// other route needs a session.

const express = require("express");
const mmddModel = require("../models/mmdd.model");
const { checkArtwork } = require("../lib/mmdd-artwork");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam } = require("../lib/request-params");

const router = express.Router();

// The subfield and key CHECKs and the relationship_type CHECK of database/schema.sql.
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

const isPoint = (body) => [body?.x, body?.y, body?.z].every(Number.isSafeInteger);

/** Send the 409 and return true when another record holds the point. */
function refuseTakenPoint(res, id, node) {
  const holder = mmddModel.findPointHolder(id, node);
  if (holder === undefined) return false;
  sendValidationError(res, "nodes", ERRORS.TAKEN_MMDD_POSITION, {
    reason: `Record ${holder} is at ${node.x}, ${node.y}, ${node.z} in ${node.subfield}.`,
  });
  return true;
}

/** Send the 404 and return true while the public diagram is switched off. */
function refuseHidden(res) {
  if (mmddModel.isPublic()) return false;
  sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "mmdd", id: "public" });
  return true;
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
  const unknown = nodes.find((node) => !mmddModel.hasSubfield(node.subfield));
  if (unknown) return ["nodes", `No subfield has the key ${unknown.subfield}.`];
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

// GET /mmdd — the public list of subfields and their place in the whole.
router.get("/", (req, res) => {
  try {
    if (refuseHidden(res)) return;
    res.json({ subfields: mmddModel.listPublishedSubfields() });
  } catch (error) {
    console.error("GET /mmdd failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /mmdd/admin/subfields — every subfield. Registered before /admin/:id, or
// the parameter swallows this path (API-7).
router.get("/admin/subfields", requireAuth, (req, res) => {
  try {
    res.json({ subfields: mmddModel.listSubfields(), public: mmddModel.isPublic() });
  } catch (error) {
    console.error("GET /mmdd/admin/subfields failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /mmdd/admin/diagram/:subfield — one diagram with drafts, and the records
// that can still be placed in it.
router.get("/admin/diagram/:subfield", requireAuth, (req, res) => {
  try {
    const key = req.params.subfield;
    const diagram = mmddModel.getDiagram(key, false);
    if (!diagram) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "mmdd subfield", id: key });
    res.json({ ...diagram, unplaced: mmddModel.listUnplaced(key) });
  } catch (error) {
    console.error("GET /mmdd/admin/diagram/:subfield failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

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

// GET /mmdd/record/:slug — where one published record sits.
router.get("/record/:slug", (req, res) => {
  try {
    if (refuseHidden(res)) return;
    const positions = mmddModel.findRecordPositions(req.params.slug);
    if (positions.length === 0) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "mmdd record", id: req.params.slug });
    }
    res.json({ positions });
  } catch (error) {
    console.error("GET /mmdd/record/:slug failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /mmdd/:subfield — the public feed of one diagram.
router.get("/:subfield", (req, res) => {
  try {
    if (refuseHidden(res)) return;
    const diagram = mmddModel.getDiagram(req.params.subfield, true);
    if (!diagram) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "mmdd subfield", id: req.params.subfield });
    }
    res.json(diagram);
  } catch (error) {
    console.error("GET /mmdd/:subfield failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /mmdd/subfields/:key — add a subfield, or change its title and place.
router.put("/subfields/:key", requireAuth, (req, res) => {
  try {
    const { key } = req.params;
    if (!SUBFIELD_PATTERN.test(key)) {
      return sendValidationError(res, "key", ERRORS.INVALID_BODY_FIELD, { reason: "Use a-z, 0-9 and hyphens." });
    }
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    if (!title) return sendValidationError(res, "title", ERRORS.INVALID_BODY_FIELD, { reason: "A title is required." });
    if (!isPoint(req.body)) {
      return sendValidationError(res, "x", ERRORS.INVALID_BODY_FIELD, { reason: "x, y and z are whole numbers." });
    }
    const { x, y, z } = req.body;
    mmddModel.saveSubfield({ key, title, x, y, z });
    res.json({ subfields: mmddModel.listSubfields() });
  } catch (error) {
    console.error("PUT /mmdd/subfields/:key failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /mmdd/subfields/:key — only an empty subfield can go.
router.delete("/subfields/:key", requireAuth, (req, res) => {
  try {
    const { key } = req.params;
    if (mmddModel.subfieldInUse(key)) return sendError(res, ERRORS.MMDD_SUBFIELD_IN_USE, { id: key });
    if (!mmddModel.removeSubfield(key)) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "mmdd subfield", id: key });
    }
    res.status(204).end();
  } catch (error) {
    console.error("DELETE /mmdd/subfields/:key failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /mmdd/subfields/:key/artwork — upload or replace one diagram's drawing.
router.put("/subfields/:key/artwork", requireAuth, (req, res) => {
  try {
    const { key } = req.params;
    if (!mmddModel.hasSubfield(key)) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "mmdd subfield", id: key });
    }
    const { artwork, fault } = checkArtwork(req.body);
    if (fault) return sendValidationError(res, "artwork", ERRORS.INVALID_BODY_FIELD, { reason: fault });
    mmddModel.saveArtwork(key, artwork);
    res.json({ subfields: mmddModel.listSubfields() });
  } catch (error) {
    console.error("PUT /mmdd/subfields/:key/artwork failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /mmdd/subfields/:key/artwork — the records stay, on a plain ground.
router.delete("/subfields/:key/artwork", requireAuth, (req, res) => {
  try {
    const { key } = req.params;
    if (!mmddModel.removeArtwork(key)) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "mmdd artwork", id: key });
    }
    res.json({ subfields: mmddModel.listSubfields() });
  } catch (error) {
    console.error("DELETE /mmdd/subfields/:key/artwork failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /mmdd/visibility — show or hide the public diagram. Registered before
// PUT /:id, or the parameter swallows this path (API-7).
router.put("/visibility", requireAuth, (req, res) => {
  try {
    const visible = req.body?.public;
    if (typeof visible !== "boolean") {
      return sendValidationError(res, "public", ERRORS.INVALID_BODY_FIELD, { reason: "Send true or false." });
    }
    mmddModel.setPublic(visible);
    res.json({ public: mmddModel.isPublic() });
  } catch (error) {
    console.error("PUT /mmdd/visibility failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /mmdd/nodes/:id — place or move one record in one subfield.
router.put("/nodes/:id", requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (!mmddModel.hasEvidence(id)) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "evidence", id });
    const node = req.body ?? {};
    if (!isNode(node) || !mmddModel.hasSubfield(node.subfield)) {
      return sendValidationError(res, "nodes", ERRORS.INVALID_BODY_FIELD, {
        reason: "A position needs a known subfield and whole numbers x, y and z.",
      });
    }
    if (refuseTakenPoint(res, id, node)) return;
    mmddModel.placeNode(id, node);
    res.json({ evidence_id: id, subfield: node.subfield, x: node.x, y: node.y, z: node.z });
  } catch (error) {
    console.error("PUT /mmdd/nodes/:id failed:", error);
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
    if (req.body.nodes.some((node) => refuseTakenPoint(res, id, node))) return;
    res.json(mmddModel.replace(id, req.body));
  } catch (error) {
    console.error("PUT /mmdd/:id failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

// Publish HTTP routes. The only routes that change an entity's published_draft
// flag, by delegating to that entity's own model; this route owns no SQL.
// services/page-sync.js sees each success and writes or removes the static page.

const express = require("express");

const evidenceModel = require("../models/evidence.model");
const essayModel = require("../models/essay.model");
const responseModel = require("../models/response.model");
const historiographyModel = require("../models/historiography.model");
const blogPostModel = require("../models/blog-post.model");
const newsArticleModel = require("../models/news-article.model");
const wikipediaModel = require("../models/wikipedia.model");
const popularChallengesModel = require("../models/popular-challenges.model");
const academicChallengesModel = require("../models/academic-challenges.model");
const collectionModel = require("../models/collection.model");
const identifiersModel = require("../models/identifiers.model");
const resourceModel = require("../models/resource.model");
const siteModel = require("../models/site.model");
const witnessModel = require("../models/witness.model");
const apologeticModel = require("../models/apologetic.model");
const worldEventModel = require("../models/world-event.model");
const timelineDataModel = require("../models/timeline-data.model");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { parseIdParam } = require("../lib/request-params");

const router = express.Router();

// Map a URL-friendly type to the model that knows how to update it. Only entities
// carrying a published_draft flag appear here (JS-2: an unknown type is rejected,
// never guessed).
const MODELS = {
  evidence: evidenceModel,
  essays: essayModel,
  responses: responseModel,
  historiography: historiographyModel,
  "blog-posts": blogPostModel,
  "news-articles": newsArticleModel,
  wikipedia: wikipediaModel,
  "popular-challenges": popularChallengesModel,
  "academic-challenges": academicChallengesModel,
  collections: collectionModel,
  identifiers: identifiersModel,
  resources: resourceModel,
  sites: siteModel,
  witnesses: witnessModel,
  apologetics: apologeticModel,
  "world-events": worldEventModel,
  "timeline-data": timelineDataModel,
};

// Shared handler for both publish (1) and unpublish (0): resolve the model,
// validate the id, then reuse the entity's own update().
function setPublished(req, res, publishedDraft) {
  // JS-2: resolve by real, enumerable own keys only. A plain-object bracket
  // lookup also returns inherited Object.prototype keys (constructor,
  // toString, etc.) which would cause a 500 at the model call below.
  if (!Object.hasOwn(MODELS, req.params.type))
    return sendError(res, ERRORS.UNKNOWN_ENTITY_TYPE, { type: req.params.type });

  const model = MODELS[req.params.type];

  const id = parseIdParam(req, res);
  if (id === null) return;

  if (req.params.type === "resources" && model.getById(id)?.evidence_id != null)
    return sendError(res, ERRORS.LINKED_ROW_STATE, { id });
  // A manual manuscripts row can never be republished over the derived
  // list. Unpublishing one stays allowed, so a legacy row can be withdrawn.
  if (
    publishedDraft === 1 &&
    req.params.type === "resources" &&
    model.getById(id)?.list_key === "manuscripts"
  )
    return sendValidationError(res, "list_key", ERRORS.INVALID_LIST_KEY);
  // A manuscript needs its technical name before it can be published; a
  // missing date or location only warns in the backend and the linter.
  if (publishedDraft === 1 && req.params.type === "identifiers") {
    const stored = model.getById(id);
    const isManuscript =
      stored && (stored.manuscript_number != null || stored.manuscript_title != null);
    if (isManuscript && !(stored.manuscript_number ?? "").trim())
      return sendValidationError(res, "manuscript_number", ERRORS.INVALID_BODY_FIELD);
  }
  // The table's CHECK refuses a published response with no challenge.
  if (publishedDraft === 1 && req.params.type === "responses") {
    const stored = model.getById(id);
    if (stored && stored.challenge_id == null)
      return sendValidationError(res, "challenge_id", ERRORS.INVALID_BODY_FIELD);
  }

  const updated = model.update(id, { published_draft: publishedDraft });
  if (!updated)
    return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, {
      entity: req.params.type,
      id,
    });

  return res.json(updated);
}

// POST /publish/:type/:id — make an item live
router.post("/:type/:id", requireAuth, (req, res) => {
  try {
    setPublished(req, res, 1);
  } catch (error) {
    console.error("POST /publish failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /publish/:type/:id — return an item to draft
router.delete("/:type/:id", requireAuth, (req, res) => {
  try {
    setPublished(req, res, 0);
  } catch (error) {
    console.error("DELETE /publish failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;

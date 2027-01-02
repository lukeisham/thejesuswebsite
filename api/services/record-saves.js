// Notes who saved which record, from the address of a successful write. It is
// mounted once in server.js, so that no route has to remember to call it. A new
// write route is recorded only when it matches a rule below, and its type needs
// an entry in models/record-save.model.js.

const recordSaveModel = require("../models/record-save.model");

const CONTENT_TYPES = [
  "evidence", "essays", "responses", "historiography", "blog-posts", "news-articles",
  "wikipedia", "popular-challenges", "academic-challenges", "collections",
  "identifiers", "sources", "resources", "maps", "manuscripts", "map-labels",
  "sites", "witnesses", "apologetics", "world-events", "timeline-data",
].join("|");

// A rule with no `id` group and no fixed `id` makes a new record, whose id is
// in the response body. A reorder has no rule: it moves rows and edits none.
const RULES = [
  { method: "POST", path: new RegExp(`^/(?<type>${CONTENT_TYPES})$`, "i"), isNew: true },
  // The ids of a batch are in the answer, and a preview answers with none. A
  // batch that also makes records names those in `created`.
  { method: "POST", path: /^\/(?<type>evidence|timeline-data)\/batch$/i, isBatch: true },
  // Promotion answers with the new witness (routes/timeline-data.js).
  { method: "POST", path: /^\/timeline-data\/\d+\/promote$/i, type: "witnesses", isNew: true },
  { method: "PUT", path: new RegExp(`^/(?<type>${CONTENT_TYPES})/(?<id>\\d+)$`, "i") },
  // A manuscript delete is recorded too, so who removed it stays traceable
  // after the row (and its list entry) is gone.
  { method: "DELETE", path: /^\/manuscripts\/(?<id>\d+)$/i, type: "manuscripts" },
  { method: "POST", path: /^\/publish\/(?<type>[a-z-]+)\/(?<id>\d+)$/i },
  { method: "DELETE", path: /^\/publish\/(?<type>[a-z-]+)\/(?<id>\d+)$/i },
  // A hosted text is part of its witness (routes/witnesses.js).
  { method: "PUT", path: /^\/witnesses\/(?<id>\d+)\/texts\/(?:passage|full)$/i, type: "witnesses" },
  { method: "DELETE", path: /^\/witnesses\/(?<id>\d+)\/texts\/(?:passage|full)$/i, type: "witnesses" },
  // A place pin is addressed by its evidence id.
  { method: "PUT", path: /^\/maps\/places\/(?<id>\d+)$/i, type: "map-pins" },
  { method: "POST", path: /^\/arbor$/i, type: "arbor-edges", isNew: true },
  { method: "PUT", path: /^\/arbor\/(?<id>\d+)$/i, type: "arbor-edges" },
  { method: "PUT", path: /^\/arbor\/nodes\/(?<id>\d+)$/i, type: "arbor-nodes" },
  { method: "PUT", path: /^\/site-settings$/i, type: "site-settings", id: 1 },
  // An upload registers a picture, so it is the picture's creating save;
  // its id is in the response body, like any other new record.
  { method: "POST", path: /^\/uploads$/i, type: "pictures", isNew: true },
  // Only the note is recorded, not the record bodies the write also rewrites.
  { method: "POST", path: /^\/footnote-notes$/i, type: "footnote-notes", isNew: true },
  { method: "PUT", path: /^\/footnote-notes\/(?<id>\d+)$/i, type: "footnote-notes" },
  { method: "DELETE", path: /^\/footnote-notes\/(?<id>\d+)$/i, type: "footnote-notes" },
  { method: "PUT", path: /^\/pictures\/(?<id>\d+)$/i, type: "pictures" },
  // A picture delete is recorded too, so who removed it stays traceable
  // after the row is gone, as with a manuscript delete.
  { method: "DELETE", path: /^\/pictures\/(?<id>\d+)$/i, type: "pictures" },
];

function matchRule(method, path) {
  const trimmed = path.replace(/(?<=.)\/$/, "");
  for (const rule of RULES) {
    if (rule.method !== method) continue;
    const match = rule.path.exec(trimmed);
    if (!match) continue;
    return {
      type: (rule.type ?? match.groups.type).toLowerCase(),
      id: rule.id ?? match.groups?.id,
      isNew: Boolean(rule.isNew),
      isBatch: Boolean(rule.isBatch),
    };
  }
  return null;
}

/**
 * Express middleware. It records when the response ends, because only then are
 * req.user (set by requireAuth in the route) and the status known.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {void}
 */
function recordSaves(req, res, next) {
  const save = matchRule(req.method, req.path);
  if (!save) return next();

  let responseBody;
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    responseBody = body;
    return sendJson(body);
  };

  // Written before the response leaves, so a reload that follows it sees the row.
  const end = res.end.bind(res);
  res.end = (...args) => {
    const succeeded = res.statusCode >= 200 && res.statusCode < 300;
    if (req.user && succeeded) {
      const single = save.isNew ? responseBody?.id : save.id;
      const ids = save.isBatch ? (responseBody?.saved ?? []) : [single];
      // The record is already stored, so a failure here must not turn the
      // response into an error that makes the editor save it a second time.
      try {
        for (const id of ids.map(Number)) {
          if (!Number.isInteger(id)) throw new Error("the response has no record id");
          const isNew = save.isNew || Boolean(responseBody?.created?.includes(id));
          recordSaveModel.record({ type: save.type, id, handle: req.user.handle, isNew });
        }
      } catch (error) {
        console.error(`${req.method} ${req.path}: the save was not recorded:`, error);
      }
    }
    return end(...args);
  };
  next();
}

module.exports = recordSaves;

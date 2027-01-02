// Keeps each static page in step with its record. It is mounted once in
// server.js, before the content routes, so that no route or admin page has to
// remember a page step. A write route is followed only when its address matches
// a rule below (the address rules mirror services/record-saves.js).

const fs = require("fs");
const path = require("path");
const db = require("../config");
const { CONTENT_PAGES } = require("../config/content-pages");
const { generatePage, removePage } = require("./page-generator");
// Held as a module object so that a test can replace the file write.
const deckWriter = require("./collection-deck-writer");
const { readPublishedSlugs } = require("../scripts/regenerate-pages");
// Held as module objects so that a test can replace the call that writes
// frontend/sitemap.xml or reaches Cloudflare.
const sitemap = require("../scripts/generate-sitemap");
const edgePurge = require("./edge-purge");

const BASE_URL = "https://thejesuswebsite.org";

// The admin reads this header and warns (admin/assets/js/admin.js).
const FAILED_HEADER = "X-Public-Page";

const RECORD_PATH = /^\/(?<type>[a-z-]+)(?:\/(?<id>\d+))?$/i;
const BATCH_PATH = /^\/(?<type>evidence|timeline-data)\/batch\/?$/i;
const PUBLISH_PATH = /^\/publish\/(?<type>[a-z-]+)\/(?<id>\d+)$/i;

// A type with no page of its own. Its writes still change the pages that cite it.
const PAGELESS_TYPES = ["identifiers"];

function matchWrite(method, path) {
  const trimmed = path.replace(/(?<=.)\/$/, "");
  const published = PUBLISH_PATH.exec(trimmed);
  const match = published ?? RECORD_PATH.exec(trimmed);
  if (!match) return null;
  const type = match.groups.type.toLowerCase();
  const { id } = match.groups;
  const hasPage = Object.hasOwn(CONTENT_PAGES, type);
  if (!hasPage && !(PAGELESS_TYPES.includes(type) && id)) return null;

  const allowed = published ? ["POST", "DELETE"] : id ? ["PUT", "DELETE"] : ["POST"];
  if (!allowed.includes(method)) return null;
  // An unpublish or a delete removes a page even when the record was a draft.
  return {
    type,
    hasPage,
    id: Number(id),
    isRemoval: method === "DELETE",
    isDelete: method === "DELETE" && !published,
  };
}

const statements = new Map();

function readRecord(type, id) {
  const config = CONTENT_PAGES[type];
  if (!statements.has(type)) {
    // Names come from CONTENT_PAGES, never from the request (SQL-4).
    statements.set(
      type,
      db.prepare(
        `SELECT ${config.slugColumn} AS slug, published_draft FROM ${config.table}
         WHERE id = ? ${config.extraWhere || ""}`,
      ),
    );
  }
  return statements.get(type).get(id);
}

const CHALLENGE_TYPES = ["popular-challenges", "academic-challenges"];
let responseSlugs;

// database/schema.sql deletes a challenge's responses with it, and no response
// route runs, so their pages must be found before the delete.
function cascadedPages({ type, id, isDelete }) {
  if (!isDelete || !CHALLENGE_TYPES.includes(type)) return [];
  responseSlugs ??= db.prepare(
    "SELECT slug FROM responses WHERE challenge_id = ? AND published_draft = 1",
  );
  return responseSlugs.all(id).map(({ slug }) => ({ type: "responses", slug }));
}

// The record pages whose no-script notice depends on their identifiers. The site
// notice counts published identifiers only, so any write can change it. The
// evidence notice counts drafts too, so only a delete can.
const CITING_PAGES = [
  { type: "sites", junction: "site_identifiers", ownerColumn: "site_id", onlyOnDelete: false },
  { type: "evidence", junction: "evidence_identifiers", ownerColumn: "evidence_id", onlyOnDelete: true },
];

const citingStatements = new Map();

function citingSlugs({ type, junction, ownerColumn }, identifierId) {
  if (!citingStatements.has(type)) {
    const config = CONTENT_PAGES[type];
    // Names come from CITING_PAGES and CONTENT_PAGES, never from the request (SQL-4).
    citingStatements.set(
      type,
      db.prepare(
        `SELECT o.${config.slugColumn} AS slug FROM ${junction} j
         JOIN ${config.table} o ON o.id = j.${ownerColumn}
         WHERE j.identifier_id = ? AND o.published_draft = 1`,
      ),
    );
  }
  return citingStatements
    .get(type)
    .all(identifierId)
    .filter(({ slug }) => slug)
    .map(({ slug }) => ({ type, slug }));
}

// Must run before the write: a delete cascades the junction rows away.
function linkedPages({ type, id, isDelete }) {
  if (type !== "identifiers") return [];
  return CITING_PAGES.filter((citer) => isDelete || !citer.onlyOnDelete).flatMap((citer) =>
    citingSlugs(citer, id),
  );
}

function pageAddresses(type, slug) {
  const address = `${BASE_URL}${CONTENT_PAGES[type].urlPattern}${encodeURIComponent(slug)}`;
  return [address, `${address}.html`];
}

// Not awaited: the file takes longer than the response, so a failure is logged
// and the next save or deploy writes it again.
function writeDecks(...slugs) {
  for (const slug of new Set(slugs.filter(Boolean))) {
    deckWriter.writeCollectionDeck(slug).then((result) => {
      if (!result.ok) console.error(`PowerPoint step failed for collections/${slug}: ${result.error}`);
    });
  }
}

// Returns false when a page step failed. A failure never undoes the write. A
// batch gives many records, and the public copies are refreshed once for all.
function syncPages({ type, isRemoval }, records, cascaded, linked) {
  const changed = [];
  const failures = [];

  const run = (step, slug, pageType = type) => {
    const result = step(pageType, slug);
    if (result.ok) changed.push(...pageAddresses(pageType, slug));
    else failures.push(`${slug}: ${result.error}`);
  };

  for (const { before, after } of records) {
    const wasPublished = before?.published_draft === 1;
    const isPublished = after?.published_draft === 1;
    const isStale = !isPublished || after.slug !== before?.slug;
    if (before?.slug && isStale && (wasPublished || isRemoval)) run(removePage, before.slug);
    if (isPublished && after.slug) run(generatePage, after.slug);
    if (type === "collections") writeDecks(before?.slug, after?.slug);
  }
  for (const page of cascaded) if (page.slug) run(removePage, page.slug, page.type);
  for (const page of linked) run(generatePage, page.slug, page.type);

  if (changed.length) refreshPublicCopies(changed);
  for (const failure of failures) console.error(`Page step failed for ${type}/${failure}`);
  return failures.length === 0;
}

/**
 * Write the page of each published record that has none. server.js calls it at
 * start-up: a restart or a half-reset template can leave a saved record with no
 * page, and nothing else would write it before the next deploy.
 *
 * @returns {void}
 */
function writeMissingPages() {
  const written = [];
  for (const type of Object.keys(CONTENT_PAGES)) {
    const config = CONTENT_PAGES[type];
    try {
      for (const slug of readPublishedSlugs(config)) {
        if (fs.existsSync(path.join(config.outputDir, `${slug}.html`))) continue;
        const result = generatePage(type, slug);
        if (result.ok) written.push(...pageAddresses(type, slug));
        else console.error(`Page step failed for ${type}/${slug}: ${result.error}`);
      }
    } catch (error) {
      // The API must still start and serve the other types.
      console.error(`Missing pages not checked for ${type}:`, error);
    }
  }
  if (!written.length) return;
  console.warn(`Wrote ${written.length / 2} missing page(s):`, written.filter((url) => !url.endsWith(".html")).join(" "));
  refreshPublicCopies(written);
}

// frontend/sitemap.xml is tracked, so a local publish must not rewrite it.
function refreshPublicCopies(urls) {
  if (process.env.NODE_ENV === "production") {
    try {
      const result = sitemap.writeSitemap();
      if (result.ok) urls.push(`${BASE_URL}/sitemap.xml`);
      else console.error("Sitemap rebuild failed:", result.error);
    } catch (error) {
      console.error("Sitemap rebuild failed:", error);
    }
  }
  // Not awaited: the response does not wait for Cloudflare.
  edgePurge.purgePages(urls);
}

// routes/evidence.js and routes/timeline-data.js bound a batch and name the
// saved records in `saved`.
function syncBatch(req, res, next) {
  const type = BATCH_PATH.exec(req.path).groups.type.toLowerCase();
  const before = new Map();
  try {
    const changes = Array.isArray(req.body?.changes) ? req.body.changes.slice(0, 100) : [];
    for (const change of changes) {
      if (Number.isInteger(change?.id)) before.set(change.id, readRecord(type, change.id));
    }
  } catch (error) {
    console.error(`${req.method} ${req.path}: the records were not read for their pages:`, error);
    return next();
  }

  let responseBody;
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    responseBody = body;
    return sendJson(body);
  };

  const end = res.end.bind(res);
  res.end = (...args) => {
    if (res.statusCode >= 200 && res.statusCode < 300 && responseBody?.saved?.length) {
      try {
        const records = responseBody.saved.map((id) => ({ before: before.get(id), after: readRecord(type, id) }));
        if (!syncPages({ type, isRemoval: false }, records, [], [])) res.setHeader(FAILED_HEADER, "failed");
      } catch (error) {
        console.error(`${req.method} ${req.path}: the public pages were not updated:`, error);
        res.setHeader(FAILED_HEADER, "failed");
      }
    }
    return end(...args);
  };
  next();
}

/**
 * Express middleware. It reads the record before the route runs, then writes or
 * removes its page before the response leaves.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {void}
 */
function pageSync(req, res, next) {
  if (req.method === "POST" && BATCH_PATH.test(req.path)) return syncBatch(req, res, next);
  const write = matchWrite(req.method, req.path);
  if (!write) return next();

  let before;
  let cascaded = [];
  let linked = [];
  try {
    before = write.hasPage && write.id ? readRecord(write.type, write.id) : undefined;
    cascaded = cascadedPages(write);
    linked = linkedPages(write);
  } catch (error) {
    // The route reports a broken database; the page step has nothing to compare.
    console.error(`${req.method} ${req.path}: the record was not read for its page:`, error);
    return next();
  }

  let responseBody;
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    responseBody = body;
    return sendJson(body);
  };

  const end = res.end.bind(res);
  res.end = (...args) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      const id = write.id || Number(responseBody?.id);
      try {
        const after = write.hasPage && Number.isInteger(id) ? readRecord(write.type, id) : undefined;
        if (!syncPages(write, [{ before, after }], cascaded, linked)) res.setHeader(FAILED_HEADER, "failed");
      } catch (error) {
        console.error(`${req.method} ${req.path}: the public page was not updated:`, error);
        res.setHeader(FAILED_HEADER, "failed");
      }
    }
    return end(...args);
  };
  next();
}

/**
 * Rewrite the public page of each stored record that a shared change touched,
 * as a save of that record would. A record of a type with no page is skipped,
 * and a draft gets no page. Used by routes that change bodies they do not own
 * (api/models/footnote-note.model.js), so the page step stays in one place.
 *
 * @param {Array<{table: string, id: number}>} changed - Records by table name.
 * @returns {boolean} False when a page step failed or the pages could not be read.
 */
function regenerateRecordPages(changed) {
  try {
    const byType = new Map();
    for (const { table, id } of changed) {
      for (const type of Object.keys(CONTENT_PAGES)) {
        if (CONTENT_PAGES[type].table !== table) continue;
        const record = readRecord(type, id);
        if (!record) continue;
        byType.set(type, [...(byType.get(type) ?? []), { before: record, after: record }]);
      }
    }
    let ok = true;
    for (const [type, records] of byType) {
      if (!syncPages({ type, isRemoval: false }, records, [], [])) ok = false;
    }
    return ok;
  } catch (error) {
    console.error("Shared-change pages were not updated:", error);
    return false;
  }
}

module.exports = pageSync;
module.exports.writeMissingPages = writeMissingPages;
module.exports.regenerateRecordPages = regenerateRecordPages;
module.exports.FAILED_HEADER = FAILED_HEADER;

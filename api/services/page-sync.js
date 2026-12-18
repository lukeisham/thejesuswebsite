// Keeps each static page in step with its record. It is mounted once in
// server.js, before the content routes, so that no route or admin page has to
// remember a page step. A write route is followed only when its address matches
// a rule below (the address rules mirror services/record-saves.js).

const db = require("../config");
const { CONTENT_PAGES } = require("../config/content-pages");
const { generatePage, removePage } = require("./page-generator");
// Held as module objects so that a test can replace the call that writes
// frontend/sitemap.xml or reaches Cloudflare.
const sitemap = require("../scripts/generate-sitemap");
const edgePurge = require("./edge-purge");

const BASE_URL = "https://thejesuswebsite.org";

// The admin reads this header and warns (admin/assets/js/admin.js).
const FAILED_HEADER = "X-Public-Page";

const RECORD_PATH = /^\/(?<type>[a-z-]+)(?:\/(?<id>\d+))?$/i;
const PUBLISH_PATH = /^\/publish\/(?<type>[a-z-]+)\/(?<id>\d+)$/i;

function matchWrite(method, path) {
  const trimmed = path.replace(/(?<=.)\/$/, "");
  const published = PUBLISH_PATH.exec(trimmed);
  const match = published ?? RECORD_PATH.exec(trimmed);
  if (!match) return null;
  const type = match.groups.type.toLowerCase();
  const { id } = match.groups;
  if (!Object.hasOwn(CONTENT_PAGES, type)) return null;

  const allowed = published ? ["POST", "DELETE"] : id ? ["PUT", "DELETE"] : ["POST"];
  if (!allowed.includes(method)) return null;
  // An unpublish or a delete removes a page even when the record was a draft.
  return { type, id: Number(id), isRemoval: method === "DELETE" };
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

function pageAddresses(type, slug) {
  const address = `${BASE_URL}${CONTENT_PAGES[type].urlPattern}${encodeURIComponent(slug)}`;
  return [address, `${address}.html`];
}

// Returns false when a page step failed. A failure never undoes the write.
function syncPage({ type, isRemoval }, before, after) {
  const wasPublished = before?.published_draft === 1;
  const isPublished = after?.published_draft === 1;
  const isStale = !isPublished || after.slug !== before?.slug;
  const changed = [];
  const failures = [];

  const run = (step, slug) => {
    const result = step(type, slug);
    if (result.ok) changed.push(...pageAddresses(type, slug));
    else failures.push(`${slug}: ${result.error}`);
  };

  if (before?.slug && isStale && (wasPublished || isRemoval)) run(removePage, before.slug);
  if (isPublished && after.slug) run(generatePage, after.slug);

  if (changed.length) refreshPublicCopies(changed);
  for (const failure of failures) console.error(`Page step failed for ${type}/${failure}`);
  return failures.length === 0;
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
  const write = matchWrite(req.method, req.path);
  if (!write) return next();

  let before;
  try {
    before = write.id ? readRecord(write.type, write.id) : undefined;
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
        const after = Number.isInteger(id) ? readRecord(write.type, id) : undefined;
        if (!syncPage(write, before, after)) res.setHeader(FAILED_HEADER, "failed");
      } catch (error) {
        console.error(`${req.method} ${req.path}: the public page was not updated:`, error);
        res.setHeader(FAILED_HEADER, "failed");
      }
    }
    return end(...args);
  };
  next();
}

module.exports = pageSync;

// Tells an agent how to reuse and credit what it reads. api/server.js mounts it
// before the content routes. A list is a flat array that the public pages and
// the MCP tools iterate, so it carries the terms in a header only.

const BASE_URL = "https://thejesuswebsite.org";

// The same text as REUSE_TERMS in mcp-server/reuse-terms.js: the MCP server is a
// separate package and cannot import this file (mcp-server.md, row 12).
const REUSE_TERMS = {
  license: "CC BY-NC 4.0",
  license_url: "https://creativecommons.org/licenses/by-nc/4.0/",
  not_covered: "ESV Bible text, and pictures, map data and quotations credited to other sources",
  terms_url: `${BASE_URL}/llms.txt`,
};

// API mount path to the public page folder. The folders equal the urlPrefix
// values in scripts/generate-sitemap.js, or an agent cites a dead address.
const PAGE_PREFIXES = {
  "evidence": "/evidence/",
  "sites": "/evidence/sites/",
  "witnesses": "/resources/witnesses/",
  "apologetics": "/resources/apologetics/",
  "world-events": "/resources/world-events/",
  "timeline-data": "/resources/timeline-data/",
  "essays": "/contextual-essays/",
  "responses": "/debate/responses/",
  "blog-posts": "/news-and-blog/blog/",
  "collections": "/collections/",
  "historiography": "/debate/historiography/",
  "popular-challenges": "/debate/popular-challenges/",
  "academic-challenges": "/debate/academic-challenges/",
  "news-articles": "/news-and-blog/news/",
};

const RECORD_PATH = /^\/([a-z-]+)\/[^/]+\/?$/;

/**
 * Adds the terms header to each read, and a `reuse` object to each single record.
 *
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {import("express").NextFunction} next
 * @returns {void}
 */
function reuseTerms(req, res, next) {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  res.setHeader("Link", `<${REUSE_TERMS.terms_url}>; rel="terms-of-service"`);

  const prefix = PAGE_PREFIXES[req.path.match(RECORD_PATH)?.[1]];
  if (!prefix) return next();

  // The slug marks a record: an error body, a category list and the evidence
  // site map share this path shape and have none.
  const sendJson = res.json;
  res.json = (body) => {
    if (typeof body?.slug !== "string") return sendJson.call(res, body);
    const pageUrl = `${BASE_URL}${prefix}${encodeURIComponent(body.slug)}`;
    const reuse = { credit: `The Jesus Website, ${pageUrl}`, page_url: pageUrl, ...REUSE_TERMS };
    return sendJson.call(res, { ...body, reuse });
  };
  next();
}

module.exports = { reuseTerms, REUSE_TERMS, PAGE_PREFIXES };

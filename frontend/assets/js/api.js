/**
 * Every frontend page script imports its data fetches from here; all raw `fetch()` calls live here (JS-5).
 * Helpers return an ApiResult and never throw.
 *
 * @module api
 */

// Only records the failure: the page decides whether to show a toast, and
// toasts.js adds this request to that toast's Copy text.
import { noteFailedRequest } from "./utils/toasts.js";

const BASE = "/api";

/**
 * Result of every helper in this file. `data` is the parsed JSON body, or null on error and on 204.
 * `error` is null on success, a message string, or the structured `{ code, message, detail }` object
 * the API returns for registry errors (API-3).
 *
 * @typedef {{ data: *, error: string | { code: string, message: string, detail?: * } | null }} ApiResult
 */

/**
 * Internal fetch wrapper with JSON parsing and error normalisation.
 *
 * @param {string} url
 * @param {RequestInit} [options]
 * @returns {Promise<ApiResult>}
 */
async function request(url, options = {}) {
  // `headers` is split out so `...rest` cannot overwrite the merged headers
  // and drop the default Content-Type.
  const { headers, ...rest } = options;
  try {
    const res = await fetch(BASE + url, {
      ...rest,
      headers: { "Content-Type": "application/json", ...headers },
    });

    if (res.status === 204) return { data: null, error: null };

    const data = await res.json();

    if (!res.ok) {
      // The structured object is passed through whole so callers can branch on `code`.
      const errPayload = data.error;
      noteFailedRequest({ method: rest.method, url: BASE + url, status: res.status, code: errPayload?.code });
      let error = `Request failed (${res.status})`;
      if (typeof errPayload === "string" && errPayload) {
        error = errPayload;
      } else if (errPayload && typeof errPayload === "object") {
        error = errPayload;
      }
      return { data: null, error };
    }

    return { data, error: null };
  } catch (err) {
    noteFailedRequest({ method: rest.method, url: BASE + url });
    return { data: null, error: err.message || "Network error" };
  }
}

// The most rows one list call returns: MAX_PAGE_LIMIT in api/models/model-helpers.js.
const LIST_PAGE_LIMIT = 100;

/**
 * Every row of a list, for a page that shows or counts the whole list. A list call
 * without `page` stops at LIST_PAGE_LIMIT rows and does not say that more exist.
 *
 * @param {string} path
 * @param {Object} [params] - Filters only: this function sets `page` and `limit`.
 * @returns {Promise<ApiResult>} `data` is a flat array.
 */
async function requestAll(path, params = {}) {
  const pageUrl = (page) => `${path}?${new URLSearchParams({ ...params, page, limit: LIST_PAGE_LIMIT })}`;

  const first = await request(pageUrl(1));
  // GET /resources answers a bare [] for a list key that it does not know.
  if (first.error || Array.isArray(first.data)) return first;

  const rest = await Promise.all(
    Array.from({ length: Math.max(first.data.totalPages - 1, 0) }, (_, i) => request(pageUrl(i + 2))),
  );
  const failed = rest.find((page) => page.error);
  if (failed) return failed;
  return { data: [first, ...rest].flatMap((page) => page.data.items), error: null };
}

// ─── Evidence ────────────────────────────────────────────────────────────────

/**
 * @param {Object} [params] - Query filter params (e.g. { timeline_era, map_location }).
 * @returns {Promise<ApiResult>}
 */
export async function getEvidence(params) {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request(`/evidence${qs}`);
}

/**
 * The categories that hold at least one published record.
 *
 * @returns {Promise<ApiResult>} `data` is an array of `gospel_category` values.
 */
export async function getEvidenceCategories() {
  return request("/evidence/categories");
}

/**
 * Every published record, grouped into the stops of the evidence site map.
 *
 * @returns {Promise<ApiResult>} `data` is `{ stops, other }`, as api/lib/life-stops.js builds it.
 */
export async function getEvidenceSiteMap() {
  return request("/evidence/site-map");
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getEvidenceBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/evidence/${encodeURIComponent(slug)}`);
}

// ─── Collections ─────────────────────────────────────────────────────────────

/**
 * Published collections made in the admin, newest first.
 *
 * @returns {Promise<ApiResult>}
 */
export async function getCollections() {
  return requestAll("/collections");
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getCollectionBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/collections/${encodeURIComponent(slug)}`);
}

// ─── Diagrams ────────────────────────────────────────────────────────────────

/**
 * A diagram's class, saved parts and record links, for diagram-picture/diagram-parts.js.
 *
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getDiagram(slug) {
  return request(`/diagrams/${encodeURIComponent(slug)}`);
}

// ─── Essays / Contextual ─────────────────────────────────────────────────────

/**
 * @param {Object} [params]
 * @returns {Promise<ApiResult>}
 */
export async function getEssays(params) {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request(`/essays${qs}`);
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getEssayBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/essays/${encodeURIComponent(slug)}`);
}

// ─── Timeline ─────────────────────────────────────────────────────────────────

/**
 * Published events with only the fields the timeline draws. timeline-data.js
 * calls it; the full `/timeline` route is for AI agents and is too large for a page.
 *
 * @param {Object} [params] - Query filter params (e.g. { timeline_era }).
 * @returns {Promise<ApiResult>}
 */
export async function getTimelineNodes(params) {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request(`/timeline/nodes${qs}`);
}

// ─── Maps ─────────────────────────────────────────────────────────────────────

/**
 * @param {Object} [params]
 * @returns {Promise<ApiResult>}
 */
export async function getMaps(params) {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request(`/maps${qs}`);
}

/**
 * @param {string} mapKey
 * @returns {Promise<ApiResult>}
 */
export async function getMapByKey(mapKey) {
  if (!mapKey) return { data: null, error: "Map key is required" };
  return request(`/maps/${encodeURIComponent(mapKey)}`);
}

// ─── Arbor ────────────────────────────────────────────────────────────────────

/**
 * @param {Object} [params]
 * @returns {Promise<ApiResult>}
 */
export async function getArbor(params) {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request(`/arbor${qs}`);
}

// ─── Pathways (MMDD) ──────────────────────────────────────────────────────────
// Every one of these answers 404 while the admin has the public diagram off.

/** @returns {Promise<ApiResult>} `data.subfields`: each diagram's key, title and place. */
export async function getMmddSubfields() {
  return request("/mmdd");
}

/**
 * @param {string} key
 * @returns {Promise<ApiResult>} One diagram: artwork, records and links.
 */
export async function getMmddDiagram(key) {
  return request(`/mmdd/${encodeURIComponent(key)}`);
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>} `data.positions`: where the record sits.
 */
export async function getMmddRecord(slug) {
  return request(`/mmdd/record/${encodeURIComponent(slug)}`);
}

// ─── Search ───────────────────────────────────────────────────────────────────

/**
 * @param {string} query
 * @param {string|null} type - One result type, or null for all.
 * @param {"fuzzy"|"exact"} mode - Only "fuzzy" forgives typos.
 * @param {Object<string, string>} [filters] - Evidence filters; any one keeps evidence only.
 * @returns {Promise<ApiResult>}
 */
export async function search(query, type, mode, filters = {}) {
  if (!query) return { data: [], error: null };
  let url = `/search?q=${encodeURIComponent(query)}&mode=${encodeURIComponent(mode)}`;
  if (type) url += `&type=${encodeURIComponent(type)}`;
  for (const [key, value] of Object.entries(filters)) url += `&${key}=${encodeURIComponent(value)}`;
  return request(url);
}

// ─── Debate ───────────────────────────────────────────────────────────────────

/**
 * @param {Object} [params] - Filters. Every page is fetched.
 * @returns {Promise<ApiResult>} `data` is an array.
 */
export async function getPopularChallenges(params) {
  return requestAll("/popular-challenges", params);
}

/**
 * @param {Object} [params] - Filters. Every page is fetched.
 * @returns {Promise<ApiResult>} `data` is an array.
 */
export async function getAcademicChallenges(params) {
  return requestAll("/academic-challenges", params);
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getChallengeBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/popular-challenges/${encodeURIComponent(slug)}`);
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getAcademicChallengeBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/academic-challenges/${encodeURIComponent(slug)}`);
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getResponseBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/responses/${encodeURIComponent(slug)}`);
}

/**
 * @param {Object} [params] - Filters. Every page is fetched.
 * @returns {Promise<ApiResult>} `data` is an array.
 */
export async function getResponses(params) {
  return requestAll("/responses", params);
}

/**
 * @param {Object} [params]
 * @returns {Promise<ApiResult>}
 */
export async function getHistoriography(params) {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request(`/historiography${qs}`);
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getHistoriographyBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/historiography/${encodeURIComponent(slug)}`);
}

// ─── Archaeological sites ────────────────────────────────────────────────────

/**
 * Published sites by title, with their numbers.
 *
 * @returns {Promise<ApiResult>} `data` is an array.
 */
export async function getSites() {
  return requestAll("/sites");
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getSiteBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/sites/${encodeURIComponent(slug)}`);
}

// ─── Witnesses, apologetics and world events ─────────────────────────────────

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getWitnessBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/witnesses/${encodeURIComponent(slug)}`);
}

/**
 * One hosted text of a published witness.
 *
 * @param {string} slug
 * @param {string} kind - "passage" or "full".
 * @returns {Promise<ApiResult>}
 */
export async function getWitnessText(slug, kind) {
  if (!slug || !kind) return { data: null, error: "Slug and kind are required" };
  return request(`/witnesses/${encodeURIComponent(slug)}/texts/${encodeURIComponent(kind)}`);
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getApologeticBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/apologetics/${encodeURIComponent(slug)}`);
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getWorldEventBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/world-events/${encodeURIComponent(slug)}`);
}

// ─── Blog & News ──────────────────────────────────────────────────────────────

/**
 * @param {Object} [params]
 * @returns {Promise<ApiResult>}
 */
export async function getBlogPosts(params) {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request(`/blog-posts${qs}`);
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getBlogPostBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/blog-posts/${encodeURIComponent(slug)}`);
}

/**
 * @param {Object} [params]
 * @returns {Promise<ApiResult>}
 */
export async function getNewsArticles(params) {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request(`/news-articles${qs}`);
}

/**
 * @param {string} slug
 * @returns {Promise<ApiResult>}
 */
export async function getNewsArticleBySlug(slug) {
  if (!slug) return { data: null, error: "Slug is required" };
  return request(`/news-articles/${encodeURIComponent(slug)}`);
}

// ─── Resources ────────────────────────────────────────────────────────────────

/**
 * @param {Object} [params] - Filters. Every page is fetched.
 * @returns {Promise<ApiResult>} `data` is an array.
 */
export async function getResources(params) {
  return requestAll("/resources", params);
}

/**
 * The names the map art writes, with their points and maps.
 *
 * @returns {Promise<ApiResult>}
 */
export async function getMapLabels() {
  return request("/map-labels");
}

/**
 * Published manuscripts, oldest to newest with undated entries last.
 *
 * @param {Object} [params]
 * @param {number} [params.page]
 * @param {number} [params.limit]
 * Any other key is a filter of routes/manuscripts.js, such as `type`.
 * @returns {Promise<ApiResult>} `data` is `{ items, total, page, limit, totalPages }`.
 */
export async function getManuscripts({ page = 1, limit = 30, ...filters } = {}) {
  const qs = new URLSearchParams({ page, limit, ...filters }).toString();
  return request(`/manuscripts?${qs}`);
}

// ─── Site Settings ────────────────────────────────────────────────────────────

/**
 * Global site-branding metadata: title, description, og_image.
 *
 * @returns {Promise<ApiResult>}
 */
export async function getSiteSettings() {
  return request("/site-settings");
}

// ─── Static data files ────────────────────────────────────────────────────────

/**
 * Git-stamped Created and Edited dates for the static About page. The file is
 * written by the deploy-time stamp script, so it is missing on local dev until
 * the first deploy; the caller must render the page without it.
 *
 * @returns {Promise<ApiResult>} `data` is `{ created, edited }` on success.
 */
export async function getAboutDates() {
  try {
    const res = await fetch("/assets/data/about-dates.json");
    if (!res.ok) return { data: null, error: `Request failed (${res.status})` };
    return { data: await res.json(), error: null };
  } catch (err) {
    return { data: null, error: err.message || "Network error" };
  }
}

// ─── Embedded Data (SR-3: first-paint content) ───────────────────────────────

/**
 * Read deploy-time embedded data from a <script type="application/json"> block.
 * Returns the parsed object or null if the block is missing, empty, or malformed.
 * Used by list/visual pages to render first-paint content immediately without
 * waiting for a network round-trip (SR-3).
 *
 * @param {string} scriptId - The id attribute of the script element.
 * @returns {Object|Array|null}
 */
export function readEmbeddedData(scriptId) {
  try {
    const el = document.getElementById(scriptId);
    if (!el || !el.textContent || !el.textContent.trim()) return null;
    return JSON.parse(el.textContent);
  } catch {
    return null;
  }
}

// ─── Wikipedia ────────────────────────────────────────────────────────────────

/**
 * @param {Object} [params]
 * @returns {Promise<ApiResult>}
 */
export async function getWikipediaArticles(params) {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request(`/wikipedia${qs}`);
}

// ─── ESV passages ─────────────────────────────────────────────────────────────

/**
 * @param {string} reference - Bible reference, e.g. "Luke 1:1-3".
 * @returns {Promise<ApiResult>}
 */
export async function getEsvPassage(reference) {
  if (!reference) return { data: null, error: "Reference is required" };
  return request(`/esv/passage?q=${encodeURIComponent(reference)}`);
}

/**
 * Check whether the browser can reach esv.org. A no-cors reply hides the
 * status, so a resolved promise means only that the host answered. The ESV
 * link guard calls this beside a verse-link click; every raw fetch stays in
 * this file (JS-5).
 *
 * @param {string} origin - The esv.org origin, from ESV_ORIGIN.
 * @returns {Promise<boolean>} True when the probe resolves, false on a network
 *   failure or timeout.
 */
export async function probeEsvOrigin(origin) {
  try {
    await fetch(`${origin}/favicon.ico`, {
      method: "HEAD",
      mode: "no-cors",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return true;
  } catch (error) {
    console.warn("probeEsvOrigin: esv.org could not be reached", error);
    return false;
  }
}

// ─── Analytics (record only — admin reads handled in admin JS) ────────────────

/**
 * Return the random ID that links the page views of one browser tab. It is in
 * sessionStorage, not localStorage, so that it does not follow a visitor after
 * the tab closes. The privacy notice in about.html says this.
 *
 * @returns {string} 16-character hex session ID
 */
function getOrCreateSessionId() {
  const KEY = "_ajs_session_id";
  try {
    let id = sessionStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      sessionStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    // sessionStorage unavailable (e.g. privacy mode in some browsers)
    return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  }
}

/**
 * Record a page view. Fire and forget — never throws, never blocks the page.
 *
 * Sends page path, referrer, the tab session_id and a touch-screen flag to the analytics
 * endpoint. The server enriches the record with geo and device data from
 * the request headers — the client never sends its own location or user-agent.
 *
 * @param {string} page - The URL path.
 * @returns {Promise<void>} Resolves once the request settles; the result is not read.
 */
export async function recordPageView(page) {
  if (typeof page !== "string" || page.length === 0) return;
  try {
    // 500 equals MAX_FIELD_LENGTHS.page and .referrer in api/routes/analytics.js.
    // The route rejects a longer value with a 400, and the view is then lost
    // silently, so raise both numbers together.
    const ANALYTICS_MAX_FIELD_LENGTH = 500;
    const referrer =
      typeof document !== "undefined"
        ? (document.referrer || "").slice(0, ANALYTICS_MAX_FIELD_LENGTH)
        : "";
    const sessionId = getOrCreateSessionId();

    await fetch(BASE + "/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        page: page.slice(0, ANALYTICS_MAX_FIELD_LENGTH),
        referrer: referrer || null,
        session_id: sessionId,
        // An iPad can send a Mac user agent. api/services/ua-parser.js needs
        // this flag to count it as a tablet.
        touch: navigator.maxTouchPoints > 1,
      }),
    });
  } catch {
    // Page views must never break the user experience.
  }
}

/**
 * Record the speed values of one page load. Fire and forget: never throws.
 * main.js calls it, behind the consent check.
 * `keepalive` lets the request finish while the page is closing.
 *
 * @param {string} page - The URL path.
 * @param {{lcp_ms: number|null, cls: number|null, inp_ms: number|null}} vitals - From watchWebVitals().
 * @returns {Promise<void>} Resolves once the request settles; the result is not read.
 */
export async function recordWebVitals(page, vitals) {
  try {
    await fetch(BASE + "/analytics/web-vitals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // 500 equals MAX_FIELD_LENGTHS.page in api/routes/analytics.js.
      body: JSON.stringify({ page: page.slice(0, 500), ...vitals }),
      keepalive: true,
    });
  } catch {
    // Speed values must never break the user experience.
  }
}

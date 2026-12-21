// Route-side request checks: path and query parameters, a write's state field
// and a stored link URL, so a bad value gets a 400 naming its field before it
// reaches a model (API-4). Called by every route in routes/ that takes a
// numeric :id, by the public list routes that accept ?page= and ?limit=, and
// by the news and resource routes that store a link. models/model-helpers.js
// paginate() still throws INVALID_NUMERIC_PARAM for a bad page; that throw is
// the backstop for a caller that skips validatePageParams().

const ERRORS = require("./error-codes");
const { sendValidationError } = require("./error-handler");

// A stored link field may be blank, a site path, or an http: or https: URL.
// This must equal safeHref() in frontend/assets/js/utils/safe-url.js, which
// builds the href on the page: a difference lets a URL pass one side and fail
// the other.
const ALLOWED_URL_PROTOCOLS = new Set(["http:", "https:"]);
const URL_PARSE_BASE = "http://localhost";

/**
 * True when a stored link field may reach an href: blank, a site path, or an
 * http: or https: URL. A bare host such as `example.com/x` is refused, because
 * it parses as a relative path and the link breaks.
 *
 * @param {*} value
 * @returns {boolean}
 */
function isAllowedUrl(value) {
  if (value === undefined || value === null) return true;
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/^(?![/#?]|\.{1,2}\/)[^/?#]*\./.test(trimmed)) return false;
  try {
    return ALLOWED_URL_PROTOCOLS.has(new URL(trimmed, URL_PARSE_BASE).protocol);
  } catch {
    return false;
  }
}

// Digits only: Number() alone would read "1e2", "0x10" and " 5 " as integers.
function isPositiveInteger(text) {
  return /^[1-9]\d*$/.test(String(text)) && Number.isSafeInteger(Number(text));
}

/**
 * Read a numeric path parameter. Sends a 400 naming the parameter and returns
 * null when it is not a positive integer, so a handler can write
 * `if (id === null) return;`.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {string} [name="id"] - The route parameter name, e.g. "mapId".
 * @returns {number|null} The id, or null after a 400 response was sent.
 */
function parseIdParam(req, res, name = "id") {
  const raw = req.params[name];
  if (!isPositiveInteger(raw)) {
    sendValidationError(res, name, ERRORS.INVALID_NUMERIC_PARAM, { received: raw });
    return null;
  }
  return Number(raw);
}

/**
 * Check the optional ?page= and ?limit= query values of a list route. Each,
 * when present, must be a positive integer. Sends a 400 naming the first bad
 * parameter and returns false; the handler then returns without calling the
 * model.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {boolean} True when both are absent or valid.
 */
function validatePageParams(req, res) {
  for (const name of ["page", "limit"]) {
    const raw = req.query[name];
    if (raw !== undefined && !isPositiveInteger(raw)) {
      sendValidationError(res, name, ERRORS.INVALID_NUMERIC_PARAM, { received: raw });
      return false;
    }
  }
  return true;
}

/**
 * True when `value` is an array whose every item is a positive integer; an
 * empty array passes, because it clears a relation list.
 *
 * @param {*} value
 * @returns {boolean}
 */
function isIdArray(value) {
  return Array.isArray(value) && value.every((item) => Number.isInteger(item) && item >= 1);
}

/**
 * Block a save that carries published_draft. Only routes/publish.js changes the
 * state of a record; every PUT route of a publishable type calls this
 * (api/tests/guide-publishing.test.js).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {boolean} True after a 400 response was sent.
 */
function refuseStateChange(req, res) {
  if (!Object.hasOwn(req.body ?? {}, "published_draft")) return false;
  sendValidationError(res, "published_draft", ERRORS.INVALID_BODY_FIELD);
  return true;
}

module.exports = { parseIdParam, validatePageParams, isIdArray, refuseStateChange, isAllowedUrl };

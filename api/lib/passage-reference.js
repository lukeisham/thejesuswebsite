// Syntax check for Bible passage references ("Luke 1:1-3", "John 3:16"). It
// checks characters and length only, not book names. Used by routes/esv.js for
// the ?q= query and by evidence-update-checks.js for primary_verse and secondary_verse,
// so a bad reference is refused before it is saved or sent upstream. The
// length limit and the pattern are read as text by
// api/tests/guide-esv-api.test.js (row 9); keep their declarations in this form.
// Guide: setup/ARCHITECTURE/esv-api.md.

const ERRORS = require("./error-codes");
const { sendValidationError } = require("./error-handler");

const MAX_PASSAGE_REFERENCE_LENGTH = 60;
const PASSAGE_REFERENCE_PATTERN = /^[\w\s.:,–-]+$/;

/**
 * Trim a reference and collapse each run of whitespace to one space. Null and
 * undefined become an empty string, so a caller can test the result for "".
 *
 * @param {*} value - The raw reference from a request.
 * @returns {string} The normalized reference.
 */
function normalizePassageReference(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim().replace(/\s+/g, " ");
}

/**
 * True when `text` is a non-empty string of at most 60 characters that uses
 * only the allowed characters. Pass the normalized reference, so that
 * surrounding whitespace does not count toward the length.
 *
 * @param {*} text - The reference to test.
 * @returns {boolean}
 */
function isPassageReference(text) {
  return (
    typeof text === "string" &&
    text.length > 0 &&
    text.length <= MAX_PASSAGE_REFERENCE_LENGTH &&
    PASSAGE_REFERENCE_PATTERN.test(text)
  );
}

/**
 * @param {object|undefined} body - The parsed request body.
 * @param {string[]} fields - The body keys to check.
 * @returns {?string} The first field that holds a bad reference. Absent, null
 *   and blank values are skipped, so a partial update still passes.
 */
function findBadPassageField(body, fields) {
  const isBad = (value) => {
    if (value === undefined || value === null) return false;
    // A number or object is refused before normalization turns it into text.
    if (typeof value !== "string") return true;
    const reference = normalizePassageReference(value);
    return reference !== "" && !isPassageReference(reference);
  };
  return fields.find((field) => isBad(body?.[field])) ?? null;
}

/**
 * Check the passage-reference fields of a request body. A field that is
 * absent, null or blank is skipped, so a partial update still passes. The
 * first field that is not a valid reference sends a 400 that names it, and
 * the function returns false; the handler must then return without saving.
 * Values are checked but never stored trimmed: the caller saves `body` as sent.
 *
 * @param {object|undefined} body - The parsed request body.
 * @param {import('express').Response} res
 * @param {string[]} fields - The body keys to check, e.g. ["primary_verse"].
 * @returns {boolean} True when every present field is a valid reference.
 */
function validatePassageFields(body, res, fields) {
  const field = findBadPassageField(body, fields);
  if (field === null) return true;
  sendValidationError(res, field, ERRORS.INVALID_VERSE_REFERENCE, { received: body[field] });
  return false;
}

module.exports = { normalizePassageReference, isPassageReference, findBadPassageField, validatePassageFields };

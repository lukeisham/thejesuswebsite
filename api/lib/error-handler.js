/**
 * Express error response helper — produces consistent JSON error bodies for
 * every API route. Import the error codes from error-codes.js and pass them
 * to sendError() or sendValidationError().
 *
 * In non-production environments the response includes the technical `detail`
 * field to speed up debugging. Production responses only surface `code`,
 * `message`, and optional `context`.
 *
 * @module lib/error-handler
 */

const ERRORS = require("./error-codes");

/**
 * @param {import('express').Response} res
 * @param {object} errorDef  - An error definition from error-codes.js.
 * @param {object} [context] - Arbitrary key/value pairs appended to the error
 *                             object (e.g. { field: 'slug', received: 'Foo Bar' }).
 */
function sendError(res, errorDef, context = {}) {
  const body = {
    error: {
      code: errorDef.code,
      message: errorDef.message,
    },
  };

  // In production, error detail never reaches the client: technical detail is
  // an information-disclosure risk (the same rule as stack traces), and the
  // client only needs the stable code + message. Detail is a development aid.
  if (process.env.NODE_ENV !== "production" && errorDef.detail) {
    body.error.detail = errorDef.detail;
  }

  if (context && Object.keys(context).length > 0) {
    body.error.context = context;
  }

  return res.status(errorDef.httpStatus).json(body);
}

/**
 * Convenience wrapper for field-level validation errors. Wraps sendError
 * and automatically populates context.field.
 *
 * @param {import('express').Response} res
 * @param {string} fieldName - The name of the field that failed validation.
 * @param {object} errorDef   - An error definition from error-codes.js.
 * @param {object} [extra]    - Additional context keys to merge with { field }.
 */
function sendValidationError(res, fieldName, errorDef, extra = {}) {
  return sendError(res, errorDef, { field: fieldName, ...extra });
}

/**
 * Answers a refusal that api/lib/rich-text-document.js coded with a 400 that names
 * the field and the path inside it. The write routes of every record with a
 * rich-text body call it first in their catch block, or the refusal becomes a
 * general 500.
 *
 * @param {import('express').Response} res
 * @param {Error & {code?: string, field?: string, path?: string, errorDef?: object}} error
 * @returns {boolean} True when it sent the response, so the catch block stops.
 */
function sendRichTextError(res, error) {
  const errorDef = {
    [ERRORS.INVALID_RICH_TEXT_DOCUMENT.code]: ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    [ERRORS.UNSUPPORTED_RICH_TEXT_VERSION.code]: ERRORS.UNSUPPORTED_RICH_TEXT_VERSION,
    [ERRORS.BROKEN_RICH_TEXT_REFERENCE.code]: ERRORS.BROKEN_RICH_TEXT_REFERENCE,
  }[error.code];
  if (!errorDef) return false;
  const field = error.field || "body";
  const where = error.path ? `${field}.${error.path}` : field;
  const reason =
    typeof error.message === "string" && error.message.startsWith(`${where}: `)
      ? error.message.slice(where.length + 2)
      : undefined;
  sendValidationError(res, where, error.errorDef || errorDef, {
    path: error.path || "",
    ...(reason ? { reason } : {}),
  });
  return true;
}

module.exports = { sendError, sendValidationError, sendRichTextError };

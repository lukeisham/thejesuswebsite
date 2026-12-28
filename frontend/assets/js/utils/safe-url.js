/**
 * The one check for a URL that goes into an `href` (JS-6, HTML-6).
 * `escapeHTML()` keeps a value inside its attribute but does not stop a
 * `javascript:` URL from running when a reader clicks the link. Every
 * module that puts a database URL in an `href` calls this function first.
 *
 * @module utils/safe-url
 */

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

// A relative URL resolves against this base, so it keeps its own scheme-less
// form and passes. The browser strips tabs and newlines inside a scheme
// (`java\nscript:`); the URL parser strips them too, so both see one scheme.
const RELATIVE_BASE = "https://relative.invalid";

/**
 * Return the URL when it is a relative path, an `http` or `https` URL, or a
 * plain `mailto:` address with no headers.
 * Return an empty string for any other scheme (`javascript:`, `data:`,
 * `vbscript:`), for a bare host with no scheme (`example.com/x`), and for a
 * value that is not a string or does not parse.
 *
 * @param {*} value
 * @returns {string}
 */
export function safeHref(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  // The same shape as isSafeLinkHref() in api/lib/rich-text-document.js.
  if (/^mailto:[^/?#]+@[^/?#]+$/i.test(trimmed)) return trimmed;
  // With no scheme, a dot in the first segment (before the first `/`, `?` or `#`)
  // marks a bare host. Without this check the value parses as a relative path and
  // the link breaks. This regex must equal the one in api/routes/news-articles.js,
  // the server gate for the same field.
  if (/^(?![/#?]|\.{1,2}\/)[^/?#]*\./.test(trimmed)) return "";
  try {
    const { protocol } = new URL(trimmed, RELATIVE_BASE);
    return ALLOWED_PROTOCOLS.has(protocol) ? trimmed : "";
  } catch {
    return "";
  }
}

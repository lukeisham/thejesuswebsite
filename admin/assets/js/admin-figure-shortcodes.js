// [figure] parser and writer for the insert-image and caption panels. Its
// grammar must equal frontend/assets/js/utils/figure-shortcodes.js, or the
// public page reads an inserted picture differently. The grammar is
// [figure src="..." caption="..." alt="..." credit="..." align="left|right"
// size="WxH"] in that fixed order: caption, alt and credit are optional, an
// absent attribute inherits the registry value, and an empty attribute is
// explicitly blank and wins. Old shortcodes without alt or credit parse
// unchanged, with alt and credit null.

// Runs as a classic script in the browser (window is the global) and via
// node --test under CommonJS (no window) — fall back to `global` there.
var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminFigureShortcodes = {};

var AdminFigureShortcodes = globalScope.AdminFigureShortcodes;

var FIGURE_RE = /\[figure\s+src="([^"]*)"(?:\s+caption="([^"]*)")?(?:\s+alt="([^"]*)")?(?:\s+credit="([^"]*)")?(?:\s+align="(left|right)")?(?:\s+size="([1-9]\d*)x([1-9]\d*)")?\]/g;

/**
 * Decode the &quot; escaping used to keep a value from breaking out of its
 * shortcode attribute.
 *
 * @param {string} value
 * @returns {string}
 */
function decodeAttribute(value) {
  if (!value) return "";
  return value.replace(/&quot;/g, '"');
}

/**
 * Escape double-quotes so a value can't break out of its attribute.
 *
 * @param {string} value
 * @returns {string}
 */
function encodeAttribute(value) {
  if (!value) return "";
  return value.replace(/"/g, "&quot;");
}

/**
 * Parse every [figure] shortcode in `text`, in document order. Caption,
 * alt and credit are null when the attribute is absent (inherit the
 * registry value) and "" when it is present and empty (explicitly blank).
 *
 * @param {string} text
 * @returns {Array<{src: string, caption: (string|null), alt: (string|null),
 *   credit: (string|null), align: (string|null), width: (number|null),
 *   height: (number|null), start: number, end: number, raw: string}>}
 */
function parseFigures(text) {
  if (typeof text !== "string") return [];

  var figures = [];
  // A shared /g literal would carry lastIndex from one call into the next.
  var re = new RegExp(FIGURE_RE.source, "g");
  var match;

  while ((match = re.exec(text)) !== null) {
    figures.push({
      src: match[1] || "",
      caption: match[2] === undefined ? null : decodeAttribute(match[2]),
      alt: match[3] === undefined ? null : decodeAttribute(match[3]),
      credit: match[4] === undefined ? null : decodeAttribute(match[4]),
      align: match[5] || null,
      width: Number(match[6]) || null,
      height: Number(match[7]) || null,
      start: match.index,
      end: match.index + match[0].length,
      raw: match[0],
    });
  }

  return figures;
}

/**
 * Build a [figure] shortcode in the fixed attribute order. A caption, alt
 * or credit of null or undefined is left out (inherit the registry value);
 * an empty string is written as an empty attribute (explicitly blank).
 * Align and size are left out when they have no usable value, because the
 * grammar does not match align="none" or size="0x0".
 *
 * @param {{src: string, caption?: string|null, alt?: string|null,
 *   credit?: string|null, align?: string, width?: (number|null),
 *   height?: (number|null), size?: string|null}} figure
 * @returns {string}
 */
function buildFigureShortcode(figure) {
  figure = figure || {};
  var out = '[figure src="' + (figure.src || "") + '"';
  ["caption", "alt", "credit"].forEach(function (key) {
    var value = figure[key];
    if (value !== null && value !== undefined) {
      out += " " + key + '="' + encodeAttribute(String(value).trim()) + '"';
    }
  });
  if (figure.align === "left" || figure.align === "right") {
    out += ' align="' + figure.align + '"';
  }
  var size = figure.size;
  if (!size && figure.width > 0 && figure.height > 0) {
    size = figure.width + "x" + figure.height;
  }
  if (size && /^[1-9]\d*x[1-9]\d*$/.test(size)) {
    out += ' size="' + size + '"';
  }
  out += "]";
  return out;
}

/**
 * Replace the shortcode at `figure`'s [start, end) span with a rebuilt
 * shortcode. A field absent from `updates` keeps the figure's stored
 * value, including a null that inherits; the size belongs to the file, so
 * it is kept. Splices by offset because two figures can share a src.
 *
 * @param {string} text
 * @param {{src: string, caption: (string|null), alt: (string|null),
 *   credit: (string|null), align: (string|null), width: (number|null),
 *   height: (number|null), start: number, end: number}} figure
 * @param {{caption?: string|null, alt?: string|null, credit?: string|null,
 *   align?: string|null}} updates
 * @returns {string}
 */
function replaceFigureAt(text, figure, updates) {
  updates = updates || {};
  function pick(key) {
    return updates[key] === undefined ? figure[key] : updates[key];
  }
  var replacement = buildFigureShortcode({
    src: figure.src,
    caption: pick("caption"),
    alt: pick("alt"),
    credit: pick("credit"),
    align: pick("align"),
    width: figure.width,
    height: figure.height,
  });
  return text.slice(0, figure.start) + replacement + text.slice(figure.end);
}

/**
 * Remove the shortcode at `figure`'s [start, end) span from `text`.
 * If the shortcode occupies its own line (a newline immediately follows
 * its end), that single trailing newline is removed too so deletion
 * doesn't leave a blank paragraph behind.
 *
 * @param {string} text
 * @param {{start: number, end: number}} figure
 * @returns {string}
 */
function removeFigureAt(text, figure) {
  var end = figure.end;
  if (text.charAt(end) === "\n") {
    end += 1;
  }
  var spliced = text.slice(0, figure.start) + text.slice(end);
  // Paragraphs are separated by a blank line ("\n\n"). Removing a shortcode
  // that sat in its own paragraph, between two blank lines, would otherwise
  // leave a run of 3+ newlines (an empty paragraph) at the seam.
  return spliced.replace(/\n{3,}/g, "\n\n");
}

AdminFigureShortcodes.parseFigures = parseFigures;
AdminFigureShortcodes.buildFigureShortcode = buildFigureShortcode;
AdminFigureShortcodes.replaceFigureAt = replaceFigureAt;
AdminFigureShortcodes.removeFigureAt = removeFigureAt;
AdminFigureShortcodes.encodeAttribute = encodeAttribute;
AdminFigureShortcodes.decodeAttribute = decodeAttribute;
// The caption names stay as aliases: older callers and tests use them.
AdminFigureShortcodes.encodeCaption = encodeAttribute;
AdminFigureShortcodes.decodeCaption = decodeAttribute;

if (typeof module !== "undefined" && module.exports) {
  module.exports = AdminFigureShortcodes;
}

// [figure] parser and writer for the insert-image and caption panels. Its
// grammar must equal frontend/assets/js/utils/figure-shortcodes.js, or the
// public page reads an inserted picture differently.

// Runs as a classic script in the browser (window is the global) and via
// node --test under CommonJS (no window) — fall back to `global` there.
var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminFigureShortcodes = {};

var AdminFigureShortcodes = globalScope.AdminFigureShortcodes;

var FIGURE_RE = /\[figure\s+src="([^"]*)"(?:\s+caption="([^"]*)")?(?:\s+align="(left|right)")?(?:\s+size="([1-9]\d*)x([1-9]\d*)")?\]/g;

/**
 * Decode the &quot; escaping used to keep captions from breaking out of the
 * shortcode's caption="..." attribute.
 *
 * @param {string} caption
 * @returns {string}
 */
function decodeCaption(caption) {
  if (!caption) return "";
  return caption.replace(/&quot;/g, '"');
}

/**
 * Escape double-quotes so a caption can't break out of caption="...".
 *
 * @param {string} caption
 * @returns {string}
 */
function encodeCaption(caption) {
  if (!caption) return "";
  return caption.replace(/"/g, "&quot;");
}

/**
 * Parse every [figure] shortcode in `text`, in document order.
 *
 * @param {string} text
 * @returns {Array<{src: string, caption: string, align: (string|null), width: (number|null), height: (number|null), start: number, end: number, raw: string}>}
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
      caption: decodeCaption(match[2] || ""),
      align: match[3] || null,
      width: Number(match[4]) || null,
      height: Number(match[5]) || null,
      start: match.index,
      end: match.index + match[0].length,
      raw: match[0],
    });
  }

  return figures;
}

/**
 * Build a [figure] shortcode. An attribute with no usable value is left out,
 * because the public grammar does not match align="none" or size="0x0".
 *
 * @param {{src: string, caption?: string, align?: string, width?: (number|null), height?: (number|null)}} figure
 * @returns {string}
 */
function buildFigureShortcode(figure) {
  figure = figure || {};
  var src = figure.src || "";
  var caption = (figure.caption || "").trim();
  var align = figure.align;

  var out = '[figure src="' + src + '"';
  if (caption) {
    out += ' caption="' + encodeCaption(caption) + '"';
  }
  if (align === "left" || align === "right") {
    out += ' align="' + align + '"';
  }
  if (figure.width > 0 && figure.height > 0) {
    out += ' size="' + figure.width + "x" + figure.height + '"';
  }
  out += "]";
  return out;
}

/**
 * Replace the shortcode at `figure`'s [start, end) span with a rebuilt
 * shortcode with the new caption/align. The size belongs to the file, so it is
 * kept. Splices by offset because two figures can share a src.
 *
 * @param {string} text
 * @param {{src: string, width: (number|null), height: (number|null), start: number, end: number}} figure
 * @param {{caption?: string, align?: string}} updates
 * @returns {string}
 */
function replaceFigureAt(text, figure, updates) {
  updates = updates || {};
  var replacement = buildFigureShortcode({
    src: figure.src,
    caption: updates.caption,
    align: updates.align,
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
AdminFigureShortcodes.encodeCaption = encodeCaption;
AdminFigureShortcodes.decodeCaption = decodeCaption;

if (typeof module !== "undefined" && module.exports) {
  module.exports = AdminFigureShortcodes;
}

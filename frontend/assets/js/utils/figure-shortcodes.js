/**
 * The one public `[figure]` shortcode grammar, used by content-markers.js,
 * evidence-detail.js and markdown.js (which keeps a matching marker from being
 * escaped). admin-figure-shortcodes.js holds a copy that must stay equal
 * (setup/ARCHITECTURE/public-figures.md).
 *
 * The grammar is [figure src="..." caption="..." alt="..." credit="..."
 * align="left|right" size="WxH"] in that fixed order. Caption, alt and credit
 * are optional: an absent attribute inherits the registry value, and an empty
 * attribute is explicitly blank and wins. Old shortcodes without alt or
 * credit parse unchanged, with alt and credit null. The insert flow snapshots
 * the inherited alt and credit into the shortcode, so the public page renders
 * the stored values and never fetches the registry.
 *
 * @module utils/figure-shortcodes
 */

const FIGURE_SHORTCODE_SOURCE =
  '\\[figure\\s+src="([^"]*)"(?:\\s+caption="([^"]*)")?(?:\\s+alt="([^"]*)")?(?:\\s+credit="([^"]*)")?(?:\\s+align="(left|right)")?(?:\\s+size="([1-9]\\d*)x([1-9]\\d*)")?\\]';

/**
 * A new `[figure]` RegExp on every call, because a shared `/g` literal carries
 * `lastIndex` from one caller into the next. Groups: src, caption, alt,
 * credit, align, width, height.
 *
 * @returns {RegExp}
 */
export function FIGURE_SHORTCODE_PATTERN() {
  return new RegExp(FIGURE_SHORTCODE_SOURCE, "g");
}

/**
 * Decode the &quot; escaping used to keep a value from breaking out of its
 * shortcode attribute. The admin writer encodes a double quote this way, so
 * every reader decodes it before escaping the value for HTML.
 *
 * @param {string} value
 * @returns {string}
 */
export function decodeFigureAttribute(value) {
  if (!value) return "";
  return value.replace(/&quot;/g, '"');
}

/**
 * Parse every `[figure]` shortcode in `text`, in document order. Caption, alt
 * and credit are null when the attribute is absent (inherit the registry
 * value) and "" when it is present and empty (explicitly blank).
 *
 * @param {string} text
 * @returns {Array<{src: string, caption: (string|null), alt: (string|null),
 *   credit: (string|null), align: (string|null), width: (number|null),
 *   height: (number|null)}>}
 */
export function parseFigureShortcodes(text) {
  if (typeof text !== "string") return [];

  const figures = [];
  const re = FIGURE_SHORTCODE_PATTERN();
  let match;

  while ((match = re.exec(text)) !== null) {
    figures.push({
      src: match[1] || "",
      caption: match[2] === undefined ? null : decodeFigureAttribute(match[2]),
      alt: match[3] === undefined ? null : decodeFigureAttribute(match[3]),
      credit: match[4] === undefined ? null : decodeFigureAttribute(match[4]),
      align: match[5] || null,
      width: Number(match[6]) || null,
      height: Number(match[7]) || null,
    });
  }

  return figures;
}

/**
 * The size to write on a figure's `<img>` tag, so the page reserves its box
 * before the picture loads (setup/ARCHITECTURE/Website_guide.md, app law 10).
 *
 * The standard figure box takes the real size, which figure-orientation.js must
 * then keep (`stored`). Any other figure shows 720px wide, so only the height
 * follows the picture's shape. A shortcode with no size gets 720x480.
 *
 * @param {number|null} width - Stored pixel width.
 * @param {number|null} height - Stored pixel height.
 * @param {boolean} isStandard - The figure has class `figure-standard`.
 * @returns {{width: number, height: number, stored: boolean}}
 */
export function figureTagSize(width, height, isStandard) {
  if (!width || !height) return { width: 720, height: 480, stored: false };
  if (isStandard) return { width, height, stored: true };
  return { width: 720, height: Math.round((720 * height) / width), stored: false };
}

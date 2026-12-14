/**
 * The one public `[figure]` shortcode grammar, used by content-markers.js,
 * evidence-detail.js and markdown.js (which keeps a matching marker from being
 * escaped). admin-figure-shortcodes.js holds a copy that must stay equal
 * (setup/ARCHITECTURE/public-figures.md).
 *
 * @module utils/figure-shortcodes
 */

const FIGURE_SHORTCODE_SOURCE =
  '\\[figure\\s+src="([^"]*)"(?:\\s+caption="([^"]*)")?(?:\\s+align="(left|right)")?(?:\\s+size="([1-9]\\d*)x([1-9]\\d*)")?\\]';

/**
 * A new `[figure]` RegExp on every call, because a shared `/g` literal carries
 * `lastIndex` from one caller into the next. Groups: src, caption, align,
 * width, height.
 *
 * @returns {RegExp}
 */
export function FIGURE_SHORTCODE_PATTERN() {
  return new RegExp(FIGURE_SHORTCODE_SOURCE, "g");
}

/**
 * Parse every `[figure]` shortcode in `text`, in document order.
 *
 * @param {string} text
 * @returns {Array<{src: string, caption: string, align: (string|null), width: (number|null), height: (number|null)}>}
 */
export function parseFigureShortcodes(text) {
  if (typeof text !== "string") return [];

  const figures = [];
  const re = FIGURE_SHORTCODE_PATTERN();
  let match;

  while ((match = re.exec(text)) !== null) {
    figures.push({
      src: match[1] || "",
      caption: match[2] || "",
      align: match[3] || null,
      width: Number(match[4]) || null,
      height: Number(match[5]) || null,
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

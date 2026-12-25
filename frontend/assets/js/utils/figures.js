/**
 * Figure sizing, numbering and the shared caption markup.
 *
 * Queries all `<figure>` elements inside a container and injects sequential
 * `Fig. N` labels into each `<figcaption>`. Must be called on initial page load
 * and after each infinite-scroll batch insert. The count covers the whole
 * container and restarts at 1 on every call, so a caller numbers the widest
 * container that holds the sequence, never a section of it.
 *
 * @module utils/figures
 */

import { escapeHTML } from "./escape-html.js";
import { creditParts } from "./picture-credit.js";

// *title* is the mark that api/lib/picture-details.js writes; escaping comes
// first, so the only tag in the result is this one (JS-6).
function captionHTML(caption) {
  return escapeHTML(caption).replace(/\*([^*]+)\*/g, "<cite>$1</cite>");
}

function creditHTML(credit) {
  return creditParts(credit)
    .map(({ text, href }) =>
      href ? `<a href="${escapeHTML(href)}">${escapeHTML(text)}</a>` : escapeHTML(text),
    )
    .join(" \u00b7 ");
}

/**
 * The `<figcaption>` for a figure: the Fig. number and caption on one line,
 * the credit on its own line below. An absent or empty caption or credit
 * renders nothing for that part, and a figure with no number, caption or
 * credit gets no `<figcaption>` at all. Every value is escaped here (JS-6),
 * so callers pass stored text as it stands.
 *
 * @param {{caption?: (string|null), credit?: (string|null),
 *   number?: (number|null)}} parts
 * @returns {string} Safe HTML string.
 */
export function figureCaptionHTML({ caption, credit, number } = {}) {
  const head = [];
  if (Number.isInteger(number) && number > 0) {
    head.push(`<span class="fig-number">Fig. ${number}</span>`);
  }
  if (caption) {
    head.push(`<span class="figure-caption">${captionHTML(caption)}</span>`);
  }
  const creditLine = credit
    ? `<span class="figure-credit">${creditHTML(credit)}</span>`
    : "";
  if (!head.length && !creditLine) return "";
  return `<figcaption>${head.join(" \u2014 ")}${creditLine}</figcaption>`;
}

/**
 * Number all `<figure>` elements inside `container` sequentially.
 * Prefixes each `<figcaption>` with "Fig. N" and resets numbering per call.
 * A figure with no caption still takes its number, in a `<figcaption>` made
 * for it, so the sequence has no gaps and matches the document renderer,
 * which numbers every figure node.
 *
 * @param {Element} container - The DOM element containing figures to number.
 *
 * @example
 * numberFigures(document.getElementById('card-grid'));
 */
export function numberFigures(container) {
  if (!(container instanceof Element)) return;

  const figures = container.querySelectorAll('figure');
  let count = 0;

  figures.forEach((fig) => {
    count++;
    let caption = fig.querySelector('figcaption');
    if (!caption) {
      caption = document.createElement('figcaption');
      fig.appendChild(caption);
    }

    // Remove any existing "Fig. N" prefix, and the separator that followed
    // it, to avoid duplication on re-runs over the whole container.
    const existingPrefix = caption.querySelector('.fig-number');
    if (existingPrefix) existingPrefix.remove();
    const first = caption.firstChild;
    if (first && first.nodeType === 3) {
      first.textContent = first.textContent.replace(/^\s*\u2014\s*/, "");
      if (!first.textContent) first.remove();
    }

    const prefix = document.createElement('span');
    prefix.className = 'fig-number';
    prefix.textContent = `Fig. ${count}`;

    caption.prepend(prefix);
    // The separator belongs between the number and a caption. A credit-only
    // caption takes the number, then the credit on its own line.
    if (caption.querySelector('.figure-caption')) {
      prefix.insertAdjacentText('afterend', ' \u2014 ');
    }
  });
}

/**
 * The size to write on a figure's `<img>` tag, so the page reserves its box
 * before the picture loads (setup/ARCHITECTURE/Website_guide.md, app law 10).
 *
 * The standard figure box takes the real size, which figure-orientation.js must
 * then keep (`stored`). Any other figure shows up to 720px wide and never wider
 * than its stored pixels, because a stretched picture is soft. A figure with no
 * stored size gets 720x480.
 *
 * @param {number|null} width - Stored pixel width.
 * @param {number|null} height - Stored pixel height.
 * @param {boolean} isStandard - The figure has class `figure-standard`.
 * @returns {{width: number, height: number, stored: boolean}}
 */
export function figureTagSize(width, height, isStandard) {
  if (!width || !height) return { width: 720, height: 480, stored: false };
  if (isStandard) return { width, height, stored: true };
  const shown = Math.min(720, width);
  return { width: shown, height: Math.round((shown * height) / width), stored: false };
}

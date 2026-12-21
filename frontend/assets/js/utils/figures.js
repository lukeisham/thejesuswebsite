/**
 * Figure numbering and the shared caption markup.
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

/**
 * The alt text for a body figure. A stored alt wins, including an explicitly
 * blank one. Only an absent alt (null or undefined, an old shortcode written
 * before alt had its own attribute) falls back to the caption, which doubled
 * as the alt text then. A figure node passes its alt alone, so its caption
 * never stands in for alt text.
 *
 * @param {{alt?: (string|null), caption?: (string|null)}} figure
 * @returns {string}
 */
export function figureAltText(figure) {
  if (figure && figure.alt !== null && figure.alt !== undefined) {
    return String(figure.alt);
  }
  return figure && figure.caption ? String(figure.caption) : "";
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
    head.push(`<span class="figure-caption">${escapeHTML(caption)}</span>`);
  }
  const creditLine = credit
    ? `<span class="figure-credit">${escapeHTML(credit)}</span>`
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

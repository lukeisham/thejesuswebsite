/**
 * The source buttons of a witness: read the passage, read the full work, and see
 * where the original or earliest copy is held. record-detail.js draws them on
 * the witness page and witness-text.js on the text page, from the record that
 * GET /witnesses/:slug returns. A button with nothing behind it is not drawn.
 *
 * @module witness-links
 */

import { safeHref } from "./utils/safe-url.js";

/**
 * The list page of each witness type. api/config/content-pages.js WITNESS_LISTS
 * names the same pages in the generated head.
 */
export const WITNESS_LISTS = {
  internal: { label: "Internal Witnesses", href: "/resources/internal-witnesses.html" },
  external: { label: "External Witnesses", href: "/resources/external-witnesses.html" },
};

/**
 * @param {string} slug
 * @returns {string} The witness page.
 */
export const witnessHref = (slug) => `/resources/witnesses/${encodeURIComponent(slug)}`;

const textHref = (slug, kind) => `/resources/witness-text.html?slug=${encodeURIComponent(slug)}&text=${kind}`;

function outside(title, address, name) {
  const href = safeHref(address);
  if (!href) return null;
  const host = new URL(href, "https://thejesuswebsite.org").hostname.replace(/^www\./, "");
  return { title, note: `${name || host} ↗`, href };
}

/**
 * The buttons of one witness, in page order.
 *
 * @param {object} record - With `texts`, one {kind, highlighted} for each hosted text.
 * @param {string|null} [current] - The text kind in view; its button leads back to the record.
 * @returns {Array<{title: string, note: string, href: string}>}
 */
export function witnessLinks(record, current = null) {
  const hosted = (kind) => (record.texts ?? []).find((text) => text.kind === kind);
  const back = { title: "Back to the record", note: record.title, href: witnessHref(record.slug) };
  const onSite = (kind, title, note) =>
    current === kind ? back : { title, note, href: textHref(record.slug, kind) };

  const passage = hosted("passage");
  return [
    passage && onSite("passage", "Read this passage", passage.highlighted ? "On this site · key quotes marked" : "On this site"),
    hosted("full")
      ? onSite("full", "Read the full work", "On this site")
      : outside("Read the full work", record.source_url),
    outside(
      record.original_kind === "original" ? "See the original" : "See the earliest copy",
      record.original_url,
      record.original_holder,
    ),
  ].filter(Boolean);
}

/**
 * Fill a `.record-links` element, and hide it when there is no button.
 *
 * @param {HTMLElement} container
 * @param {Array<{title: string, note: string, href: string}>} links
 * @returns {void}
 */
export function renderWitnessLinks(container, links) {
  container.replaceChildren(...links.map(({ title, note, href }) => {
    const link = Object.assign(document.createElement("a"), { href, className: "record-link", textContent: title });
    link.append(Object.assign(document.createElement("span"), { className: "record-link-note", textContent: note }));
    return link;
  }));
  container.hidden = !links.length;
}

/**
 * The visible credit under a picture, shared by site-detail.js and
 * witness-detail.js. A licensed picture may not be shown without it.
 *
 * @module utils/picture-credit
 */

import { safeHref } from "./safe-url.js";

/**
 * The parts of a picture's credit. Parts are divided by " · ", and a part that
 * ends in an https address is a link with the rest of the part as its text,
 * which is how a licence asks for its licence and source to be named.
 *
 * @param {string|null|undefined} credit - `pictures.credit`, as the record models send it.
 * @returns {Array<{text: string, href: string|null}>}
 */
export function creditParts(credit) {
  return (credit ?? "").split(" · ").filter(Boolean).map((part) => {
    const [, text, href] = part.match(/^(.+) (https:\/\/\S+)$/) ?? [];
    return href ? { text, href: safeHref(href) || null } : { text: part, href: null };
  });
}

/**
 * Fill `target` with the credit, and hide it when there is none. Every value is
 * set as text, never as HTML (JS-6).
 *
 * @param {HTMLElement} target
 * @param {string|null|undefined} credit
 * @returns {void}
 */
export function renderCredit(target, credit) {
  const nodes = creditParts(credit).map(({ text, href }) =>
    href ? Object.assign(document.createElement("a"), { href, textContent: text }) : document.createTextNode(text),
  );
  target.replaceChildren(...nodes.flatMap((node, i) => (i ? [" · ", node] : [node])));
  target.hidden = !nodes.length;
}

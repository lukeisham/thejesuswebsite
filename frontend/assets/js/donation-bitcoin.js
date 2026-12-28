/**
 * The bitcoin donation box of about.html, with a button that copies the address.
 *
 * The About text comes from the admin editor, which cannot add a class or a
 * button, so the paragraph is found by the address in it. Removing that
 * paragraph in the editor removes the box. about.css styles the classes set here.
 *
 * @module donation-bitcoin
 */

import { copyToClipboard } from "./footer.js";

const ADDRESS = /\bbc1[02-9ac-hj-np-z]{39,59}\b/;
const SVG_NS = "http://www.w3.org/2000/svg";
const TEXT_NODE = 3;
// The opening words of the sentence as the admin editor holds it.
const MINIMUM_START = "Send at least";

function copyIcon() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", "/assets/images/feather-sprite.svg#icon-copy");
  svg.append(use);
  return svg;
}

// The minimum is a warning about lost money, so it gets its own line.
function setMinimumApart(text) {
  for (const node of [...text.childNodes]) {
    const start = node.nodeType === TEXT_NODE ? node.textContent.indexOf(MINIMUM_START) : -1;
    if (start < 0) continue;
    const minimum = document.createElement("span");
    minimum.className = "donate-address__minimum";
    const sentence = node.splitText(start);
    sentence.replaceWith(minimum);
    minimum.append(sentence);
    return;
  }
}

/**
 * Turns each paragraph that holds a bitcoin address into the donation box.
 * The button copies the address shown in that paragraph, so the two always match.
 *
 * @param {Iterable<HTMLElement>} paragraphs
 * @returns {void}
 */
export function addCopyButtons(paragraphs) {
  for (const paragraph of paragraphs) {
    const address = paragraph.textContent.match(ADDRESS)?.[0];
    if (!address) continue;
    // One wrapper, or each bold word and run of text becomes its own flex item.
    const text = document.createElement("span");
    text.className = "donate-address__text";
    text.append(...paragraph.childNodes);
    setMinimumApart(text);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn--ghost donate-address__copy";
    button.setAttribute("aria-label", "Copy bitcoin address");
    button.append(copyIcon(), "Copy");
    button.addEventListener("click", () => copyToClipboard(address, "Bitcoin address copied"));
    paragraph.classList.add("donate-address");
    paragraph.append(text, button);
  }
}

if (typeof document !== "undefined") {
  addCopyButtons(document.querySelectorAll("#contributions p"));
}

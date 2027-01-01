/**
 * The plain-text copy of a diagram: its data as a list, with the credit.
 *
 * It reads the key below the drawing, which gives every point of the drawing in
 * words and holds the admin's saved lines (diagram-parts.js). It is read at
 * the moment of copying, so it shows what the page shows.
 *
 * @module diagram-picture/diagram-copy-text
 */

// The licence of the LICENSE file, which api/middleware/reuse-terms.js also sends.
const CREDIT = "Credit: theJesuswebsite.org, CC BY-NC 4.0 (https://creativecommons.org/licenses/by-nc/4.0/)";

const words = (element) => element.textContent.replace(/\s+/g, " ").trim();

/**
 * @param {Document} root - a diagram picture page
 * @param {string} url - the address of the page
 * @returns {string} The heading, each group of the key as a list, then the credit.
 */
export function diagramText(root, url) {
  const lines = [...root.querySelectorAll(".diagram-picture-header h2, .diagram-picture-header p")].map(words);
  // The heading "Key" names the panel, not a group of data, so its id leaves it out.
  const key = root.querySelectorAll(".diagram-picture-key :is(h3:not([id]), li, p:not(li p))");
  if (!key.length) console.warn("diagram-copy-text: the page has no key to copy");
  for (const element of key) {
    if (element.tagName === "H3") lines.push("", words(element));
    else if (element.tagName === "LI") lines.push(`- ${words(element)}`);
    else lines.push("", words(element));
  }
  return [...lines, "", CREDIT, url].join("\n");
}

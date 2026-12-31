/**
 * The words that the admin saved for a data diagram. Each row replaces the words
 * of the element with that `data-text`: a drawn line, the heading, the
 * introduction or the footnote. A line with no row keeps the page's words.
 *
 * diagram-parts.js calls it with the `texts` of GET /diagrams/:slug.
 *
 * @module diagram-picture/diagram-text
 */

/**
 * @param {Document} root - the page
 * @param {Array<{text_key: string, body: string}>} texts
 * @returns {void}
 */
export function showSavedTexts(root, texts) {
  for (const { text_key: key, body } of texts) {
    // api/routes/diagrams.js limits a key to a-z, 0-9 and "-", so it needs no
    // escaping in a selector.
    const element = root.querySelector(`[data-text="${key}"]`);
    if (!element) {
      console.warn("diagram-text: the page has no line", key);
      continue;
    }
    element.textContent = body;
  }
}

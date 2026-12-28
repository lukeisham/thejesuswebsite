// The one way the server rewrites part of a tracked page. services/site-page-writer.js
// and services/collection-page-writer.js call it; the pages carry the
// <!-- NAME:START --> and <!-- NAME:END --> comments that it looks for.

/**
 * @param {string} page - The text of the HTML file.
 * @param {string} name - The marker name.
 * @param {string} content - Already safe HTML for between the two comments.
 * @returns {string} The page with that part replaced. Throws when the markers are absent.
 */
function replaceBetween(page, name, content) {
  const marked = new RegExp(`(<!-- ${name}:START[^>]*-->)[\\s\\S]*?(<!-- ${name}:END -->)`);
  if (!marked.test(page)) throw new Error(`no ${name} markers`);
  // A function, because a string replacement reads `$&` in the text as a pattern.
  return page.replace(marked, (all, start, end) => `${start}\n${content}\n${end}`);
}

module.exports = { replaceBetween };

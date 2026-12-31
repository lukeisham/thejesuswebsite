// The permanent web address of an evidence record, for citation. It goes to
// models/evidence.model.js (the public detail) and services/page-generator.js
// (structured data). The page script reads it from the API and never builds it.
//
// routes/redirects.js answers PURL_PATH with the record's present page. The
// form of the address is printed and cited, so it never changes.

const PURL_PATH = "/id/evidence/";

/**
 * @param {number} id - `evidence.id`, the record number.
 * @returns {string} The full PURL.
 */
function evidencePurl(id) {
  return `https://thejesuswebsite.org${PURL_PATH}${id}`;
}

module.exports = { PURL_PATH, evidencePurl };

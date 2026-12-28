// All SQL for `collection_pages`, the words of the hand-written collection pages.
// routes/collection-pages.js saves through here, and
// services/collection-page-writer.js reads to write the pages.

const db = require("../config");
const { serialiseDocument } = require("../lib/rich-text-document");

const COLUMNS = "page_key, heading, above, below, slides, updated_at";

/** Each key is a file name in frontend/collections/ and is in the CHECK on collection_pages.page_key. */
const PAGE_KEYS = ["old-testament-prophecies", "named-in-the-gospels", "rembrandt"];

function get(key) {
  return db.prepare(`SELECT ${COLUMNS} FROM collection_pages WHERE page_key = ?`).get(key);
}

// A field the request leaves out keeps its stored value; null clears `below`.
function update(key, data) {
  const stored = get(key);
  if (!stored) return undefined;
  const next = { ...stored };
  if (data.heading !== undefined) next.heading = data.heading.trim();
  if (data.above !== undefined) next.above = serialiseDocument(data.above, "above");
  if (data.below !== undefined) next.below = data.below === null ? null : serialiseDocument(data.below, "below");
  if (data.slides !== undefined) next.slides = JSON.stringify(data.slides);
  db.prepare(
    `UPDATE collection_pages SET heading = @heading, above = @above, below = @below, slides = @slides,
       updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
     WHERE page_key = @page_key`,
  ).run(next);
  return get(key);
}

module.exports = { PAGE_KEYS, get, update };

// All SQL for `site_pages`, the text of the Home and About pages. routes/site-pages.js
// saves through here, and services/site-page-writer.js reads to write the HTML files.

const db = require("../config");
const { serialiseDocument } = require("../lib/rich-text-document");

const COLUMNS = "page_key, page_content, ai_uses, ai_parts, updated_at";

/** The keys match the CHECK on site_pages.page_key in database/schema.sql. */
const PAGE_KEYS = ["home", "about"];

function get(key) {
  return db.prepare(`SELECT ${COLUMNS} FROM site_pages WHERE page_key = ?`).get(key);
}

// A field the request leaves out keeps its stored value; null clears an AI field.
function update(key, data) {
  const stored = get(key);
  if (!stored) return undefined;
  const next = { ...stored };
  if (data.page_content !== undefined) next.page_content = serialiseDocument(data.page_content, "page_content");
  if (data.ai_uses !== undefined) next.ai_uses = data.ai_uses;
  if (data.ai_parts !== undefined) next.ai_parts = data.ai_parts;
  db.prepare(
    `UPDATE site_pages SET page_content = @page_content, ai_uses = @ai_uses, ai_parts = @ai_parts,
       updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
     WHERE page_key = @page_key`,
  ).run(next);
  return get(key);
}

module.exports = { PAGE_KEYS, get, update };

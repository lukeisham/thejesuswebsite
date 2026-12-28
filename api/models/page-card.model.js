// All SQL for `page_cards`, the reworded cards of the contents pages.
// services/page-card-writer.js is the only caller: it lays these rows over the
// wording committed in the HTML files.

const db = require("../config");

function getAll() {
  return db.prepare("SELECT card_url, title, description FROM page_cards").all();
}

function save(cardUrl, title, description) {
  db.prepare(
    `INSERT INTO page_cards (card_url, title, description) VALUES (?, ?, ?)
     ON CONFLICT (card_url) DO UPDATE SET title = excluded.title, description = excluded.description,
       updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')`,
  ).run(cardUrl, title, description);
}

module.exports = { getAll, save };

// Reads the cards of the contents pages and writes the reworded ones into their
// HTML files. A card is an <a class="card"> that holds a card-title and a
// card-description, and its address is its key in `page_cards`. Only the text in
// those two elements changes. Called by routes/page-cards.js and, because a
// deploy resets the files, by scripts/regenerate-pages.js.

const path = require("path");
const pageCardModel = require("../models/page-card.model");
const { safeReadFile, safeWriteFile } = require("../lib/io-guard");
const { escapeHTML } = require("../lib/escape-html");
const edgePurge = require("./edge-purge");

const FRONTEND = path.resolve(__dirname, "..", "..", "frontend");
const BASE_URL = "https://thejesuswebsite.org";
const CARD_PAGES = {
  resources: { label: "Resources", file: "resources/index.html", url: `${BASE_URL}/resources/` },
  debate: { label: "Debate", file: "debate/index.html", url: `${BASE_URL}/debate/` },
  collections: { label: "Collections", file: "collections/index.html", url: `${BASE_URL}/collections/` },
};

// A live number that frontend/assets/js/collections-index.js writes into the
// sentence, by the id of its holder. The admin sees and types it as {count}.
const COUNT_TOKEN = "{count}";
const COUNT_IDS = {
  "/collections/old-testament-prophecies.html": "prophecies-count",
  "/collections/named-in-the-gospels.html": "people-count",
};

const CARD = /<a\b[^>]*\bclass="(?:[^"]*\s)?card(?:\s[^"]*)?"[^>]*>[\s\S]*?<\/a>/g;
const TITLE = /(<h3\b[^>]*\bcard-title\b[^>]*>)([\s\S]*?)(<\/h3>)/;
const DESCRIPTION = /(<p\b[^>]*\bcard-description\b[^>]*>)([\s\S]*?)(<\/p>)/;
const ENTITIES = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'", "&#39;": "'", "&amp;": "&" };

const addressOf = (card) => card.match(/\bhref="([^"]*)"/)?.[1];

function toText(html) {
  return html
    // The script puts its own space after the number, so the admin's text gets one.
    .replace(/<span id="[\w-]+-count"><\/span>/, `${COUNT_TOKEN} `)
    .replace(/&(?:lt|gt|quot|#x27|#39|amp);/g, (entity) => ENTITIES[entity])
    .replace(/\s+/g, " ")
    .trim();
}

function toHtml(text, cardUrl) {
  const html = escapeHTML(text);
  const id = COUNT_IDS[cardUrl];
  return id ? html.replace(/\{count\} ?/, `<span id="${id}"></span>`) : html;
}

function cardsIn(page) {
  return [...page.matchAll(CARD)].flatMap(([card]) => {
    const title = card.match(TITLE);
    const description = card.match(DESCRIPTION);
    if (!title || !description) return [];
    return [{ url: addressOf(card), title: toText(title[2]), description: toText(description[2]) }];
  });
}

function reworded(page, rows) {
  const byUrl = new Map(rows.map((row) => [row.card_url, row]));
  return page.replace(CARD, (card) => {
    const url = addressOf(card);
    const row = byUrl.get(url);
    if (!row) return card;
    // Functions, because a string replacement reads `$&` in the text as a pattern.
    return card
      .replace(TITLE, (all, open, old, close) => `${open}${escapeHTML(row.title)}${close}`)
      .replace(DESCRIPTION, (all, open, old, close) => `${open}${toHtml(row.description, url)}${close}`);
  });
}

function readPage(key) {
  const file = path.join(FRONTEND, CARD_PAGES[key].file);
  const read = safeReadFile(file);
  if (!read.ok) throw new Error(`${file}: ${read.code}`);
  return { file, page: read.data };
}

/**
 * Every contents page with its cards, in page order, as visitors see them.
 *
 * @returns {{ key: string, label: string, cards: { url: string, title: string, description: string }[] }[]}
 */
function listCardPages() {
  const rows = pageCardModel.getAll();
  return Object.entries(CARD_PAGES).map(([key, { label }]) => ({
    key,
    label,
    cards: cardsIn(reworded(readPage(key).page, rows)),
  }));
}

/**
 * @param {string} key  a key of CARD_PAGES
 * @returns {{ ok: boolean, error?: string }}
 */
function writeCardPage(key) {
  try {
    const { file, page } = readPage(key);
    const next = reworded(page, pageCardModel.getAll());
    if (next === page) return { ok: true };
    const written = safeWriteFile(file, next);
    return written.ok ? { ok: true } : { ok: false, error: `${file}: ${written.code}` };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

/**
 * writeCardPage(), then drop the old copy from Cloudflare.
 *
 * @param {string} key  a key of CARD_PAGES
 * @returns {{ ok: boolean, error?: string }}
 */
function publishCardPage(key) {
  const result = writeCardPage(key);
  // Not awaited: the response does not wait for Cloudflare.
  if (result.ok) edgePurge.purgePages([CARD_PAGES[key].url]);
  else console.error(`Page step failed for the ${key} cards: ${result.error}`);
  return result;
}

module.exports = { CARD_PAGES, listCardPages, writeCardPage, publishCardPage };

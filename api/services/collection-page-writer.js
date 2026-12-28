// Writes the words of the hand-written pages in frontend/collections/ from
// `collection_pages`. Only the parts between the PAGE markers and the text of the
// slide__ elements change, so the pictures, links, lists and asset stamps stay.
// Called on each admin save (routes/collection-pages.js) and, because a deploy
// resets the files, by scripts/regenerate-pages.js.

const path = require("path");
const collectionPageModel = require("../models/collection-page.model");
const { safeReadFile, safeWriteFile } = require("../lib/io-guard");
const { escapeHTML } = require("../lib/escape-html");
const { replaceBetween } = require("../lib/page-markers");
const slideDeck = require("./slide-deck");
const edgePurge = require("./edge-purge");

const FRONTEND = path.resolve(__dirname, "..", "..", "frontend");
const BASE_URL = "https://thejesuswebsite.org";
// The slide show's download is made from its page (collections.md row 15).
const DECKS = { rembrandt: "rembrandt.pptx" };
const SLIDE_TEXT = ["title", "artist", "medium", "label", "verses", "credit"];
// Typed in the editor where the number of records goes; collection-list-page.js
// fills the element.
const COUNT_TOKEN = "{count}";

// The public renderer itself, loaded on first use: a Node that cannot load it
// must still start the API.
function render(stored) {
  if (!stored) return "";
  const document = JSON.parse(stored);
  const empty = document.blocks.every((block) => block.type === "paragraph" && !block.content?.length);
  return empty ? "" : require("../../frontend/assets/js/utils/rich-text.js").renderRichText(document);
}

/** The words of each slide, matched by picture, so a moved slide keeps its own. */
function fillSlides(page, slides) {
  const byImage = new Map(slides.map((slide) => [slide.image, slide]));
  return page.replace(/<article class="slide">[\s\S]*?<\/article>/g, (article) => {
    // A deploy may add a version to the picture address.
    const slide = byImage.get(article.match(/<img src="([^"?]+)/)?.[1]);
    if (!slide) return article;
    return SLIDE_TEXT.reduce(
      (html, field) =>
        html.replace(new RegExp(`(class="slide__${field}"[^>]*>)[^<]*(<)`), (all, open, close) => `${open}${escapeHTML(slide[field])}${close}`),
      article,
    );
  });
}

/**
 * The record that each slide of a page links to, by picture. The link stays in
 * the page, so the editor can send the admin to the record.
 *
 * @param {string} key
 * @returns {{ image: string, href: string }[]}
 */
function slideRecords(key) {
  const read = safeReadFile(path.join(FRONTEND, "collections", `${key}.html`));
  if (!read.ok) return [];
  return (read.data.match(/<article class="slide">[\s\S]*?<\/article>/g) ?? []).flatMap((article) => {
    const image = article.match(/<img src="([^"?]+)/)?.[1];
    const href = article.match(/class="slide__link" href="([^"]+)"/)?.[1];
    return image && href ? [{ image, href }] : [];
  });
}

function fillPage(page, row) {
  const heading = escapeHTML(row.heading);
  const above = render(row.above).replace(COUNT_TOKEN, '<span id="collection-count"></span>');
  let filled = replaceBetween(page, "PAGE-H1", `<h1>${heading}</h1>`);
  filled = replaceBetween(filled, "PAGE-CRUMB", `<span class="breadcrumb-item current">${heading}</span>`);
  filled = replaceBetween(filled, "PAGE-HEADING", `<h2>${heading}</h2>`);
  filled = replaceBetween(filled, "PAGE-ABOVE", above);
  const below = render(row.below);
  filled = replaceBetween(filled, "PAGE-BELOW", below && `<section class="collections-after">${below}</section>`);
  return row.slides ? fillSlides(filled, JSON.parse(row.slides)) : filled;
}

/**
 * @param {string} key - A key of collection-page.model.js PAGE_KEYS.
 * @returns {Promise<{ ok: boolean, error?: string }>}
 */
async function writeCollectionPage(key) {
  try {
    const row = collectionPageModel.get(key);
    if (!row) return { ok: false, error: `no stored text for the ${key} page` };
    const file = path.join(FRONTEND, "collections", `${key}.html`);
    const read = safeReadFile(file);
    if (!read.ok) return { ok: false, error: `${file}: ${read.code}` };
    const page = fillPage(read.data, row);
    if (page !== read.data) {
      const written = safeWriteFile(file, page);
      if (!written.ok) return { ok: false, error: `${file}: ${written.code}` };
    }
    if (!DECKS[key]) return { ok: true };
    const deck = path.join(FRONTEND, "collections", DECKS[key]);
    const written = safeWriteFile(deck, await slideDeck.buildSlideDeck(page));
    return written.ok ? { ok: true } : { ok: false, error: `${deck}: ${written.code}` };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

/**
 * writeCollectionPage(), then drop the old copies from Cloudflare.
 *
 * @param {string} key
 * @returns {Promise<{ ok: boolean, error?: string }>}
 */
async function publishCollectionPage(key) {
  const result = await writeCollectionPage(key);
  if (!result.ok) {
    console.error(`Page step failed for the ${key} collection page: ${result.error}`);
    return result;
  }
  const files = [`${key}.html`, ...(DECKS[key] ? [DECKS[key]] : [])];
  // Not awaited: the response does not wait for Cloudflare.
  edgePurge.purgePages(files.map((file) => `${BASE_URL}/collections/${file}`));
  return result;
}

module.exports = { slideRecords, writeCollectionPage, publishCollectionPage };

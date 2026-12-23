/**
 * Turns Bible chapter-and-verse references in escaped HTML into links to
 * each passage's page on esv.org (ESV guide row 10). Authors type plain
 * references; every site text surface calls this one module, so the links
 * match everywhere. `ESV_ORIGIN` is the one copy of the host that the ESV
 * link guard and tooltip read; this file fetches no ESV text.
 *
 * @module utils/verse-links
 */

import { escapeHTML } from "./escape-html.js";
import { safeHref } from "./safe-url.js";

// Accepted book names, canonical name first. Matching is case-sensitive, so
// "is 3:1" and "am 3:16" stay plain. Longer forms are tried first (see
// BOOK_ALTERNATION) so "1 John" wins over "John".
// people-search.js (booksIn) orders the sentence searches' book choices by this list, so it stays in Bible order.
/** @type {string[]} */
export const BOOK_FORMS = [
  "Genesis", "Gen", "Exodus", "Exod", "Ex", "Leviticus", "Lev", "Numbers",
  "Num", "Deuteronomy", "Deut", "Joshua", "Josh", "Judges", "Judg", "Ruth",
  "1 Samuel", "1 Sam", "2 Samuel", "2 Sam", "1 Kings", "1 Kgs", "2 Kings",
  "2 Kgs", "1 Chronicles", "1 Chron", "2 Chronicles", "2 Chron", "Ezra",
  "Nehemiah", "Neh", "Esther", "Esth", "Job", "Psalms", "Psalm", "Pss", "Ps",
  "Proverbs", "Prov", "Ecclesiastes", "Eccl", "Eccles", "Song of Songs",
  "Song of Solomon", "Song", "Isaiah", "Isa", "Jeremiah", "Jer", "Lamentations",
  "Lam", "Ezekiel", "Ezek", "Daniel", "Dan", "Hosea", "Hos", "Joel", "Amos",
  "Obadiah", "Obad", "Jonah", "Jon", "Micah", "Mic", "Nahum", "Nah", "Habakkuk",
  "Hab", "Zephaniah", "Zeph", "Haggai", "Hag", "Zechariah", "Zech", "Malachi",
  "Mal", "Matthew", "Matt", "Mt", "Mark", "Mk", "Luke", "Lk", "John", "Jn",
  "Acts", "Romans", "Rom", "1 Corinthians", "1 Cor", "2 Corinthians", "2 Cor",
  "Galatians", "Gal", "Ephesians", "Eph", "Philippians", "Phil", "Colossians",
  "Col", "1 Thessalonians", "1 Thess", "2 Thessalonians", "2 Thess",
  "1 Timothy", "1 Tim", "2 Timothy", "2 Tim", "Titus", "Tit", "Philemon",
  "Phlm", "Hebrews", "Heb", "James", "Jas", "1 Peter", "1 Pet", "2 Peter",
  "2 Pet", "1 John", "1 Jn", "2 John", "2 Jn", "3 John", "3 Jn", "Jude",
  "Revelation", "Rev",
];

const BOOK_ALTERNATION = [...BOOK_FORMS]
  .sort((a, b) => b.length - a.length)
  .join("|");

// A reference is a book, a chapter, a colon and a verse. An optional range
// follows, with an en dash or hyphen, either to a verse in the same chapter
// or to a verse in a later chapter. A comma or semicolon after it ends the
// link, so "John 3:16, 18" links only "John 3:16".
const REFERENCE = new RegExp(
  `\\b(?:${BOOK_ALTERNATION})\\.?\\s+\\d+:\\d+(?:\\s*[\\u2013-]\\s*(?:\\d+:)?\\d+)?`,
  "g",
);

// Elements whose text stays plain. A link inside a link is invalid HTML, and
// a caption, code block or manuscript badge is not body prose.
const SKIPPED_ELEMENTS = new Set(["a", "code", "pre", "figcaption"]);

const VOID_ELEMENTS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
  "param", "source", "track", "wbr",
]);

/**
 * Link every chapter-and-verse reference in escaped HTML to its esv.org page.
 * Tags and the text of a skipped element pass through unchanged. The text
 * that is linked is kept as the author typed it, and only the address is
 * built here, from the reference, so no author text reaches an attribute
 * without escaping.
 *
 * @param {string} html - HTML whose text is already escaped (escapeHTML).
 * @returns {string} The same HTML with each reference linked; "" for a
 *   non-string input.
 */
export function linkVerseReferences(html) {
  if (typeof html !== "string") return "";
  const open = [];
  return html
    .split(/(<[^>]*>)/)
    .map((part, index) => {
      // split() with a capture group puts every tag at an odd index.
      if (index % 2 === 1) {
        trackOpenElements(part, open);
        return part;
      }
      if (open.some((element) => element.skipped)) return part;
      return linkText(part);
    })
    .join("");
}

/**
 * The esv.org origin. The link guard probes it and the tooltip reads the
 * reference from one of its links, so this file is the only home of the host.
 * Changing it moves every verse link and the reachability probe together.
 *
 * @type {string}
 */
export const ESV_ORIGIN = "https://www.esv.org";

/**
 * The esv.org passage page for a reference, in the address form that the
 * citation link in frontend/about.html uses and the ESV tooltip reads back.
 *
 * @param {string} reference - For example "Psalm 40:6-8".
 * @returns {string}
 */
export function esvPassageUrl(reference) {
  return `${ESV_ORIGIN}/${encodeURI(reference.trim().replace(/\s+/g, "+"))}/`;
}

function linkText(text) {
  return text.replace(REFERENCE, (reference) => {
    const href = safeHref(esvPassageUrl(passageAddress(reference)));
    if (!href) return reference;
    return `<a href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">${reference}</a>`;
  });
}

// The address form of a typed reference: an en dash becomes a hyphen, and the
// period of an abbreviation goes ("Gen. 1:1" becomes "Gen 1:1").
function passageAddress(reference) {
  return reference.replace(/\u2013/g, "-").replace(/\./g, "");
}

// Keeps a stack of open elements so the text inside a skipped one is found
// at any depth. A closing tag pops back to its opener, which copes with a
// stray close tag without losing the rest of the stack.
function trackOpenElements(tag, open) {
  const match = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)/.exec(tag);
  if (!match) return;
  const [, closing, rawName] = match;
  const name = rawName.toLowerCase();

  if (closing) {
    const index = open.findLastIndex((element) => element.name === name);
    if (index >= 0) open.length = index;
    return;
  }
  if (VOID_ELEMENTS.has(name) || /\/>$/.test(tag)) return;
  open.push({ name, skipped: isSkippedElement(name, tag) });
}

function isSkippedElement(name, tag) {
  if (SKIPPED_ELEMENTS.has(name)) return true;
  return name === "span" && /class="[^"]*\binline-identifier\b/.test(tag);
}

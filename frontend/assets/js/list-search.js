/**
 * The sentence search for the lists that have no sentence of their own.
 * resources.js mounts it and redraws the list with the rows it returns. It
 * filters the rows already in memory, so a search makes no request.
 *
 * A choice is offered only where the rows hold its data, so an empty list, or
 * one with no verses, still has a word to search by. NO_WORD_BOX and BY_REGION
 * name the exceptions.
 *
 * @module list-search
 */

import { bookOf, booksIn, buildSelect } from "./people-search.js";

// Only the lists drawn from witnesses, apologetics and world events send
// numbers and date_from, and only some of them author or location
// (api/models/resource.model.js).
const WORD_FIELDS = ["resource_title", "resource_description", "author", "location"];

// Their sentence ends after its choices.
const NO_WORD_BOX = ["internal-witnesses", "external-witnesses", "ot-verses", "miracles", "events", "spiritual-entities", "objects", "world-events"];

// The values are the ones api/routes/world-events.js accepts.
const CATEGORIES = [
  ["war", "war"],
  ["empire", "empire"],
  ["religion", "religion"],
  ["thought", "thought and literature"],
  ["society", "society and culture"],
];

// Their sentence offers a region and a century even while no row holds one, so
// that it says what the list is searched by. A region is a row's `location`.
const BY_REGION = ["world-events"];

// Their sentence also offers the stored subheadings, as sub-sections.
const SECTIONED = ["events"];

/** The lists this module serves, and the noun each sentence uses. */
export const LIST_NOUNS = {
  "spiritual-entities": "spiritual entities",
  objects: "objects",
  "ot-verses": "Old Testament verses",
  "ot-predictions": "predictions",
  "internal-witnesses": "internal witnesses",
  "external-witnesses": "external witnesses",
  "world-events": "world events",
  miracles: "miracles",
  events: "events",
  apologetics: "apologetics",
  sources: "sources",
};

/**
 * @param {number|null|undefined} year - Signed, negative for BC.
 * @returns {number} The signed century, so -1 is the 1st century BC; 0 when undated.
 */
export function centuryOf(year) {
  if (!year) return 0;
  return Math.sign(year) * Math.ceil(Math.abs(year) / 100);
}

/**
 * @param {number} century - As centuryOf returns it, and not 0.
 * @returns {string} For example "the 2nd century".
 */
export function centuryLabel(century) {
  const number = Math.abs(century);
  const suffix = [11, 12, 13].includes(number % 100) ? "th" : (["th", "st", "nd", "rd"][number % 10] ?? "th");
  return `the ${number}${suffix} century${century < 0 ? " BC" : ""}`;
}

/**
 * @param {object[]} rows
 * @returns {string[]} The subheadings that have a row under them, in list order.
 */
export function sectionsIn(rows) {
  const sections = new Set();
  let heading = "";
  for (const row of rows) {
    if (row.item_type === "subheading") heading = row.resource_title;
    else if (heading) sections.add(heading);
  }
  return [...sections];
}

/**
 * Subheadings are kept, because resources.js drops any with no row under it.
 *
 * @param {object[]} rows - In list order, because a row's sub-section is the
 *   subheading above it.
 * @param {{word?: string, book?: string, fulfilled?: string, century?: string, region?: string, category?: string, author?: string, section?: string}} choice
 *   An empty value means no limit.
 * @returns {object[]}
 */
export function filterList(rows, { word = "", book = "", fulfilled = "", century = "", region = "", category = "", author = "", section = "" }) {
  const needle = word.trim().toLowerCase();
  let heading = "";
  return rows.filter((row) => {
    if (row.item_type === "subheading") {
      heading = row.resource_title;
      return true;
    }
    return (
      (!section || heading === section) &&
      (!book || bookOf(row.primary_verse) === book) &&
      (!fulfilled || bookOf(row.secondary_verse) === fulfilled) &&
      (!century || centuryOf(row.date_from) === Number(century)) &&
      (!region || row.location === region) &&
      (!category || row.category === category) &&
      (!author || row.author === author) &&
      (!needle ||
        WORD_FIELDS.some((field) => row[field]?.toLowerCase().includes(needle)) ||
        row.numbers?.some(({ text }) => text.toLowerCase().includes(needle)))
    );
  });
}

const bookSelect = (name, label, any, books) =>
  buildSelect(name, label, [["", any], ...books.map((book) => [book, book])]);

function wordClause() {
  const word = document.createElement("input");
  word.type = "search";
  word.name = "word";
  word.className = "sentence-search__input";
  word.placeholder = "any word";
  word.setAttribute("aria-label", "Word to search for");
  return [" mentioning ", word];
}

// The sentence's clauses between its opening and the word box.
function clausesFor(listKey, rows) {
  const clauses = [];
  const books = booksIn(rows);

  if (listKey === "ot-predictions") {
    const fulfilments = booksIn(rows, ["secondary_verse"]);
    if (books.length) clauses.push(" made in ", bookSelect("book", "Book of the prediction", "any book", books));
    if (fulfilments.length) {
      clauses.push(" and fulfilled in ", bookSelect("fulfilled", "Book of the fulfilment", "any book", fulfilments));
    }
    return clauses;
  }

  const byRegion = BY_REGION.includes(listKey);
  if (byRegion) {
    clauses.push(" about ", buildSelect("category", "Subject", [["", "any subject"], ...CATEGORIES]));
    const regions = [...new Set(rows.map((row) => row.location).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    clauses.push(" in ", buildSelect("region", "Region", [["", "any region"], ...regions.map((name) => [name, name])]));
  }

  if (books.length) {
    clauses.push(" from ", bookSelect("book", "Book of the Bible", "any book of the Bible", books));
  }

  const centuries = [...new Set(rows.map((row) => centuryOf(row.date_from)).filter(Boolean))].sort((a, b) => a - b);
  if (centuries.length || byRegion) {
    clauses.push(" from ", buildSelect("century", "Century", [
      ["", "any century"],
      ...centuries.map((century) => [String(century), centuryLabel(century)]),
    ]));
  }

  const authors = [...new Set(rows.map((row) => row.author).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (authors.length) {
    clauses.push(" by ", buildSelect("author", "Author", [["", "any author"], ...authors.map((name) => [name, name])]));
  }

  const sections = SECTIONED.includes(listKey) ? sectionsIn(rows) : [];
  if (sections.length) {
    clauses.push(" in ", buildSelect("section", "Sub-section", [["", "any sub-section"], ...sections.map((name) => [name, name])]));
  }

  return clauses;
}

/**
 * @param {string} listKey - A key of LIST_NOUNS.
 * @param {object[]} rows - Every row of that list.
 * @param {(matches: object[]) => void} onChange - Called after each choice and keystroke.
 * @returns {HTMLFormElement} The sentence, ready to be placed on the page.
 */
export function createListSearch(listKey, rows, onChange) {
  const noun = LIST_NOUNS[listKey];
  const form = document.createElement("form");
  form.className = "sentence-search";
  form.setAttribute("role", "search");
  form.setAttribute("aria-label", `Search ${noun}`);

  const ending = NO_WORD_BOX.includes(listKey) ? [] : wordClause();
  form.append(`Show ${noun}`, ...clausesFor(listKey, rows), ...ending, ".");

  form.addEventListener("input", () => {
    onChange(filterList(rows, Object.fromEntries(new FormData(form))));
  });
  // Enter in a text box would otherwise submit the form and reload.
  form.addEventListener("submit", (event) => event.preventDefault());
  return form;
}

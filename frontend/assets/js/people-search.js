/**
 * The sentence search at the top of the People list. resources.js mounts it
 * and redraws the list with the rows it returns. It filters the rows already
 * in memory, so a search makes no request.
 *
 * @module people-search
 */

import { BOOK_FORMS } from "./utils/verse-links.js";

const NAMING_OPTIONS = [
  ["", "named and unnamed"],
  ["named", "named"],
  ["unnamed", "unnamed"],
];

/**
 * A person with no name is recorded by a title that starts with "Unnamed".
 *
 * @param {{resource_title: string}} row
 * @returns {boolean}
 */
export function isNamed(row) {
  return !/^unnamed\b/i.test(row.resource_title.trim());
}

/**
 * @param {string|null|undefined} reference - For example "1 Corinthians 15:5".
 * @returns {string} The book name; "" when there is no chapter to cut at.
 */
export function bookOf(reference) {
  return /^(.+?)\s+\d/.exec(reference?.trim() ?? "")?.[1] ?? "";
}

/**
 * The books that the rows' references come from, in Bible order.
 *
 * @param {Array<{primary_verse?: string, secondary_verse?: string}>} rows
 * @param {string[]} [fields] - The reference fields to read from each row.
 * @returns {string[]}
 */
export function booksIn(rows, fields = ["primary_verse"]) {
  const books = new Set(
    rows.flatMap((row) => fields.map((field) => bookOf(row[field]))),
  );
  books.delete("");
  return [...books].sort((a, b) => BOOK_FORMS.indexOf(a) - BOOK_FORMS.indexOf(b));
}

/**
 * Subheadings are kept, because resources.js drops any with no person under it.
 *
 * @param {object[]} rows
 * @param {{naming: string, book: string}} choice - "" means no limit.
 * @returns {object[]}
 */
export function filterPeople(rows, { naming, book }) {
  return rows.filter(
    (row) =>
      row.item_type === "subheading" ||
      ((!naming || isNamed(row) === (naming === "named")) &&
        (!book || bookOf(row.primary_verse) === book)),
  );
}

/**
 * A drop-down that reads as part of a sentence; parables-search.js builds its
 * own sentence with it.
 *
 * @param {string} name
 * @param {string} label - The accessible name, because the sentence has no <label>.
 * @param {Array<[string, string]>} options - [value, text] pairs.
 * @returns {HTMLSelectElement}
 */
export function buildSelect(name, label, options) {
  const select = document.createElement("select");
  select.className = "sentence-search__select";
  select.name = name;
  select.setAttribute("aria-label", label);
  select.append(...options.map(([value, text]) => new Option(text, value)));
  return select;
}

/**
 * @param {object[]} rows - Every row of the People list.
 * @param {(matches: object[]) => void} onChange - Called after each choice.
 * @returns {HTMLFormElement} The sentence, ready to be placed on the page.
 */
export function createPeopleSearch(rows, onChange) {
  const form = document.createElement("form");
  form.className = "sentence-search";
  form.setAttribute("role", "search");
  form.setAttribute("aria-label", "Search people");

  const naming = buildSelect("naming", "Named or unnamed", NAMING_OPTIONS);
  const book = buildSelect("book", "Book of the Bible", [
    ["", "any book of the Bible"],
    ...booksIn(rows).map((name) => [name, name]),
  ]);
  form.append("Show ", naming, " people from ", book, ".");

  form.addEventListener("change", () => {
    onChange(filterPeople(rows, { naming: naming.value, book: book.value }));
  });
  return form;
}

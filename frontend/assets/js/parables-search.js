/**
 * The sentence search at the top of the Parables list. resources.js mounts it
 * and redraws the list with the rows it returns. It filters the rows already
 * in memory, so a search makes no request.
 *
 * @module parables-search
 */

import { bookOf, booksIn, buildSelect } from "./people-search.js";

// A parable's parallel passage is its secondary verse, so both name its books.
/**
 * sermons-search.js searches the same two passages.
 *
 * @type {string[]}
 */
export const VERSE_FIELDS = ["primary_verse", "secondary_verse"];

/**
 * Subheadings are kept, because resources.js drops any with no parable under it.
 *
 * @param {object[]} rows
 * @param {string} book - "" means no limit.
 * @returns {object[]}
 */
export function filterParables(rows, book) {
  return rows.filter(
    (row) =>
      row.item_type === "subheading" ||
      !book ||
      VERSE_FIELDS.some((field) => bookOf(row[field]) === book),
  );
}

/**
 * @param {object[]} rows - Every row of the Parables list.
 * @param {(matches: object[]) => void} onChange - Called after each choice.
 * @returns {HTMLFormElement} The sentence, ready to be placed on the page.
 */
export function createParablesSearch(rows, onChange) {
  const form = document.createElement("form");
  form.className = "sentence-search";
  form.setAttribute("role", "search");
  form.setAttribute("aria-label", "Search parables");

  const book = buildSelect("book", "Book of the gospels", [
    ["", "any book of the gospels"],
    ...booksIn(rows, VERSE_FIELDS).map((name) => [name, name]),
  ]);
  form.append("Show parables from ", book, ".");

  form.addEventListener("change", () => onChange(filterParables(rows, book.value)));
  return form;
}

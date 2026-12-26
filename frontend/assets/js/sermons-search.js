/**
 * The sentence search at the top of the Sermons & Sayings list. resources.js
 * mounts it and redraws the list with the rows it returns. It filters the rows
 * already in memory, so a search makes no request.
 *
 * @module sermons-search
 */

import { booksIn, buildSelect } from "./people-search.js";
import { filterParables, VERSE_FIELDS } from "./parables-search.js";

// The values are the gospel_category of each row's record (database/schema.sql).
const CATEGORY_OPTIONS = [
  ["", "all"],
  ["sermons", "sermons"],
  ["discourses", "discourses"],
  ["aphorisms", "aphorisms"],
];

/**
 * Subheadings are kept, because resources.js drops any with no row under it.
 * The book matches either passage, as it does for a parable.
 *
 * @param {object[]} rows
 * @param {{category: string, book: string}} choice - "" means no limit.
 * @returns {object[]}
 */
export function filterSermons(rows, { category, book }) {
  return filterParables(rows, book).filter(
    (row) => row.item_type === "subheading" || !category || row.gospel_category === category,
  );
}

/**
 * @param {object[]} rows - Every row of the Sermons & Sayings list.
 * @param {(matches: object[]) => void} onChange - Called after each choice.
 * @returns {HTMLFormElement} The sentence, ready to be placed on the page.
 */
export function createSermonsSearch(rows, onChange) {
  const form = document.createElement("form");
  form.className = "sentence-search";
  form.setAttribute("role", "search");
  form.setAttribute("aria-label", "Search sermons, discourses and aphorisms");

  const category = buildSelect("category", "Sermons, discourses, aphorisms or all", CATEGORY_OPTIONS);
  const book = buildSelect("book", "Book of the Bible", [
    ["", "any book of the Bible"],
    ...booksIn(rows, VERSE_FIELDS).map((name) => [name, name]),
  ]);
  form.append("Show ", category, " from ", book, ".");

  form.addEventListener("change", () => {
    onChange(filterSermons(rows, { category: category.value, book: book.value }));
  });
  return form;
}

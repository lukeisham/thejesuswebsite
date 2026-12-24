/**
 * Which rows of a live list belong to each hand-written collection. The
 * collection page and the count on the contents page both read these, so the
 * two always agree.
 *
 * @module collection-items
 */

import { bookOf, isNamed } from "./people-search.js";

/** The Gospels in Bible order. */
export const GOSPELS = ["Matthew", "Mark", "Luke", "John"];

// Named in a Gospel, but not contemporaries of Jesus. An address here must
// change with the slug of its record, or the record shows on the page.
const NOT_CONTEMPORARIES = [
  "/evidence/the-logos", // The Logos is Jesus himself.
  "/evidence/zechariah-son-of-barachiah", // From an earlier generation.
];

const isRecord = (row) => row.item_type !== "subheading";

/**
 * @param {object[]} rows - Rows of the `ot-predictions` list.
 * @returns {object[]} The prophecies, in list order.
 */
export function prophecies(rows) {
  return rows.filter(isRecord);
}

/**
 * @param {object[]} rows - Rows of the `people` list.
 * @returns {object[]} The contemporaries of Jesus named in a Gospel, in list order.
 */
export function namedContemporaries(rows) {
  return rows.filter(
    (row) =>
      isRecord(row) &&
      isNamed(row) &&
      GOSPELS.includes(bookOf(row.primary_verse)) &&
      !NOT_CONTEMPORARIES.includes(row.resource_url),
  );
}

/**
 * Which rows of a live list belong to each hand-written collection. The
 * collection page and the count on the contents page both read these, so the
 * two always agree.
 *
 * @module collection-items
 */

const isRecord = (row) => row.item_type !== "subheading";

/**
 * @param {object[]} rows - Rows of the `ot-predictions` list.
 * @returns {object[]} The prophecies, in list order.
 */
export function prophecies(rows) {
  return rows.filter(isRecord);
}

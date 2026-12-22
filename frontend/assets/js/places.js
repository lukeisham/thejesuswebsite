/**
 * The Places page: one row for each published place record. `resources/places.html`
 * loads this module instead of `resources.js`. The rows are
 * GET /resources?list_key=places (api/models/resource.model.js), which gives
 * each record's title, verse, page and the maps of its pin.
 *
 * @module places
 */

import { getResources } from "./api.js";
import { esvPassageUrl } from "./utils/verse-links.js";
import { createLink, mapCell, startPlaceTable, textValue } from "./utils/place-table.js";

/**
 * @param {object} record A row of the Places list.
 * @returns {HTMLTableRowElement}
 */
export function buildPlaceRow(record) {
  const row = document.createElement("tr");
  const titleCell = document.createElement("th");
  titleCell.scope = "row";
  titleCell.appendChild(createLink(textValue(record.resource_title), record.record_url));

  const verseCell = document.createElement("td");
  const verse = textValue(record.primary_verse);
  if (verse) {
    const link = createLink(verse, esvPassageUrl(verse));
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    verseCell.appendChild(link);
  } else {
    verseCell.textContent = "—";
  }

  row.append(titleCell, verseCell, mapCell(record));
  return row;
}

function init() {
  startPlaceTable({
    prefix: "places",
    noun: "place",
    fetchRows: () => getResources({ list_key: "places" }),
    buildRow: buildPlaceRow,
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}

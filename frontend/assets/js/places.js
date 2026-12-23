/**
 * The Places page: one row for each published place record, with browser-side
 * filters. `resources/places.html` loads this module instead of `resources.js`.
 * The rows are GET /resources?list_key=places (api/models/resource.model.js).
 * Map labels are listed only on resources/map-labels.html; each page's intro
 * links to the other.
 *
 * @module places
 */

import { getResources } from "./api.js";
import { esvPassageUrl } from "./utils/verse-links.js";
import {
  createLink,
  mapCell,
  pleiadesCell,
  recordMapKeys,
  startPlaceTable,
  textValue,
} from "./utils/place-table.js";

/**
 * Filter place rows without changing them. An empty value keeps every row.
 *
 * @param {object[]} rows
 * @param {{ mapKey?: string, pleiades?: ''|'with'|'without' }} [options]
 * @returns {object[]}
 */
export function filterRows(rows, { mapKey = "", pleiades = "" } = {}) {
  return rows.filter(
    (row) =>
      (!mapKey || recordMapKeys(row).includes(mapKey)) &&
      (!pleiades || Boolean(textValue(row.pleiades_number)) === (pleiades === "with")),
  );
}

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

  row.append(titleCell, verseCell, pleiadesCell(record), mapCell(record));
  return row;
}

function init() {
  const $form = document.getElementById("places-filter");
  const $map = document.getElementById("places-map");
  const $pleiades = document.getElementById("places-pleiades");

  if (!$form || !$map || !$pleiades) {
    console.warn("places.js: required filter elements are missing");
    return;
  }

  const table = startPlaceTable({
    prefix: "places",
    noun: "place",
    fetchRows: () => getResources({ list_key: "places" }),
    buildRow: buildPlaceRow,
    visibleRows: (rows) =>
      filterRows(rows, { mapKey: $map.value, pleiades: $pleiades.value }),
  });
  if (!table) return;

  $form.addEventListener("submit", (event) => event.preventDefault());
  $form.addEventListener("change", table.render);
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}

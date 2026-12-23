/**
 * The Places page: place records and the names written on the maps in one table,
 * with browser-side filters. `resources/places.html` loads this module instead of
 * `resources.js`. Records are GET /resources?list_key=places
 * (api/models/resource.model.js) and labels are GET /map-labels
 * (api/models/map-label.model.js). The two stay separate rows, so a name that is
 * both a record and a label shows twice, told apart by its Type.
 *
 * @module places
 */

import { getMapLabels, getResources } from "./api.js";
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
 * Join the two lists, sorted by name. `kind` drives the Type column and filter.
 *
 * @param {object[]} places  rows of the Places list
 * @param {object[]} labels  map labels
 * @returns {object[]}
 */
export function mergeRows(places, labels) {
  return [
    ...places.map((place) => ({ ...place, kind: "place", name: textValue(place.resource_title) })),
    ...labels.map((label) => ({ ...label, kind: "label", name: textValue(label.popular_name) })),
  ].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Filter merged rows without changing them. An empty value keeps every row.
 *
 * @param {object[]} rows
 * @param {{ kind?: ''|'place'|'label', mapKey?: string, pleiades?: ''|'with'|'without' }} [options]
 * @returns {object[]}
 */
export function filterRows(rows, { kind = "", mapKey = "", pleiades = "" } = {}) {
  return rows.filter(
    (row) =>
      (!kind || row.kind === kind) &&
      (!mapKey || recordMapKeys(row).includes(mapKey)) &&
      (!pleiades || Boolean(textValue(row.pleiades_number)) === (pleiades === "with")),
  );
}

/**
 * @param {object} record A merged row.
 * @returns {HTMLTableRowElement}
 */
export function buildPlaceRow(record) {
  const row = document.createElement("tr");
  const titleCell = document.createElement("th");
  titleCell.scope = "row";
  // Only a place record has a page of its own.
  if (record.record_url) {
    titleCell.appendChild(createLink(record.name, record.record_url));
  } else {
    titleCell.textContent = record.name;
  }

  const typeCell = document.createElement("td");
  typeCell.className = "places-type";
  typeCell.textContent = record.kind === "place" ? "Place" : "Map label";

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

  row.append(titleCell, typeCell, verseCell, pleiadesCell(record), mapCell(record));
  return row;
}

// Both lists or neither: half a list would read as the whole of it.
async function fetchRows() {
  const [places, labels] = await Promise.all([getResources({ list_key: "places" }), getMapLabels()]);
  const error = places.error || labels.error;
  if (error) return { data: null, error };
  return { data: mergeRows(places.data ?? [], labels.data ?? []), error: null };
}

function init() {
  const $form = document.getElementById("places-filter");
  const $kind = document.getElementById("places-kind");
  const $map = document.getElementById("places-map");
  const $pleiades = document.getElementById("places-pleiades");

  if (!$form || !$kind || !$map || !$pleiades) {
    console.warn("places.js: required filter elements are missing");
    return;
  }

  const table = startPlaceTable({
    prefix: "places",
    noun: "result",
    fetchRows,
    buildRow: buildPlaceRow,
    visibleRows: (rows) =>
      filterRows(rows, { kind: $kind.value, mapKey: $map.value, pleiades: $pleiades.value }),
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

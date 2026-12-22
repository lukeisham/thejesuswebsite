/**
 * The Map Labels page: the names the map art writes, with browser-side filters.
 * `resources/map-labels.html` loads this module. The rows are GET /map-labels
 * (api/models/map-label.model.js).
 *
 * @module map-labels
 */

import { getMapLabels } from "./api.js";
import { createLink, mapCell, recordMapKeys, startPlaceTable, textValue } from "./utils/place-table.js";

function trailingPleiadesDigits(value) {
  return textValue(value).match(/(\d+)$/)?.[1] || "";
}

/**
 * Filter label rows without changing the supplied records.
 *
 * @param {Array<object>} records
 * @param {{mode?: 'all'|'map'|'pleiades'|'no-pleiades', mapKey?: string, pleiadesPrefix?: string}} [options]
 * @returns {Array<object>}
 */
export function filterLabels(
  records,
  { mode = "all", mapKey = "", pleiadesPrefix = "" } = {},
) {
  const rows = Array.isArray(records) ? records : [];
  const prefix = textValue(pleiadesPrefix).replace(/\D/g, "");

  switch (mode) {
    case "all":
      return rows.filter(() => true);
    case "map":
      return rows.filter((record) => recordMapKeys(record).includes(mapKey));
    case "pleiades":
      return rows.filter((record) => {
        const digits = trailingPleiadesDigits(record.pleiades_number);
        return digits !== "" && digits.startsWith(prefix);
      });
    case "no-pleiades":
      return rows.filter(
        (record) => trailingPleiadesDigits(record.pleiades_number) === "",
      );
    default:
      return [];
  }
}

function textCell(value) {
  const cell = document.createElement("td");
  cell.textContent = textValue(value) || "—";
  return cell;
}

function buildLabelRow(label) {
  const row = document.createElement("tr");
  const titleCell = document.createElement("th");
  titleCell.scope = "row";
  titleCell.textContent = textValue(label.popular_name);

  const numberCell = textCell(label.pleiades_number);
  const number = textValue(label.pleiades_number);
  if (/^\d+$/.test(number)) {
    const link = createLink(number, `https://pleiades.stoa.org/places/${number}`);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    numberCell.replaceChildren(link);
  }

  row.append(titleCell, textCell(label.bible_name), textCell(label.first_century_name), numberCell, mapCell(label));
  return row;
}

function init() {
  const $form = document.getElementById("map-labels-filter");
  const $mode = document.getElementById("map-labels-mode");
  const $mapField = document.getElementById("map-labels-map-field");
  const $map = document.getElementById("map-labels-map");
  const $numberField = document.getElementById("map-labels-number-field");
  const $numberPrefix = document.getElementById("map-labels-number-prefix");

  if (!$form || !$mode || !$mapField || !$map || !$numberField || !$numberPrefix) {
    console.warn("map-labels.js: required filter elements are missing");
    return;
  }

  const table = startPlaceTable({
    prefix: "map-labels",
    noun: "map label",
    fetchRows: getMapLabels,
    buildRow: buildLabelRow,
    visibleRows: (records) =>
      filterLabels(records, { mode: $mode.value, mapKey: $map.value, pleiadesPrefix: $numberPrefix.value }),
  });
  if (!table) return;

  function updateControls() {
    $mapField.hidden = $mode.value !== "map";
    $numberField.hidden = $mode.value !== "pleiades";
    table.render();
  }

  $form.addEventListener("submit", (event) => event.preventDefault());
  $mode.addEventListener("change", updateControls);
  $map.addEventListener("change", table.render);
  $numberPrefix.addEventListener("input", table.render);
  updateControls();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}

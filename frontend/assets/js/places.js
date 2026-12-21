/**
 * Places table and browser-side filters. `resources/places.html` loads this
 * module instead of `resources.js`; this module uses `getResources` for the
 * one list request and `showToast` for failed requests. Changing the page ids
 * or response fields without updating this module leaves the table empty.
 *
 * @module places
 */

import { getResources } from "./api.js";
import { showToast } from "./utils/toasts.js";

const MAPS = [
  { key: "roman-empire", name: "Roman Empire" },
  { key: "levant", name: "The Levant" },
  { key: "judea", name: "Judea" },
  { key: "galilee", name: "Galilee" },
  { key: "jerusalem", name: "Jerusalem" },
];

function textValue(value) {
  return typeof value === "string" || typeof value === "number"
    ? String(value).trim()
    : "";
}

function trailingPleiadesDigits(value) {
  return textValue(value).match(/(\d+)$/)?.[1] || "";
}

function recordMapKeys(record) {
  const values = Array.isArray(record.map_keys)
    ? record.map_keys
    : textValue(record.map_keys).split(",");
  return values.map((key) => textValue(key)).filter(Boolean);
}

/**
 * Filter Places rows without changing the supplied records.
 * Pleiades comparisons use the trailing digit run because linked identifiers
 * may include descriptive text before the number.
 *
 * @param {Array<object>} records
 * @param {{mode?: 'all'|'map'|'pleiades'|'no-pleiades', mapKey?: string, pleiadesPrefix?: string}} [options]
 * @returns {Array<object>}
 */
export function filterPlaces(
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

function createLink(label, href) {
  const link = document.createElement("a");
  link.textContent = label;
  link.href = href;
  return link;
}

function appendMapList(cell, record) {
  const keys = new Set(recordMapKeys(record));
  const maps = MAPS.filter((map) => keys.has(map.key));

  if (maps.length === 0) {
    cell.textContent = "—";
    return;
  }

  const list = document.createElement("ul");
  list.className = "places-map-list";
  maps.forEach((map) => {
    const item = document.createElement("li");
    item.appendChild(
      createLink(map.name, `/evidence/maps/${map.key}.html`),
    );
    list.appendChild(item);
  });
  cell.appendChild(list);
}

function buildPlaceRow(record) {
  const row = document.createElement("tr");
  const titleCell = document.createElement("th");
  const title = textValue(record.resource_title);
  titleCell.scope = "row";
  if (record.record_url) {
    titleCell.appendChild(createLink(title, record.record_url));
  } else {
    titleCell.textContent = title;
  }

  const biblicalCell = document.createElement("td");
  biblicalCell.textContent = textValue(record.biblical_name) || "—";

  const numberCell = document.createElement("td");
  const number = textValue(record.pleiades_number);
  if (!number) {
    numberCell.textContent = "—";
  } else if (/^\d+$/.test(number)) {
    const link = createLink(number, `https://pleiades.stoa.org/places/${number}`);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    numberCell.appendChild(link);
  } else {
    numberCell.textContent = number;
  }

  const mapCell = document.createElement("td");
  appendMapList(mapCell, record);
  row.append(titleCell, biblicalCell, numberCell, mapCell);
  return row;
}

function init() {
  const $form = document.getElementById("places-filter");
  const $mode = document.getElementById("places-mode");
  const $mapField = document.getElementById("places-map-field");
  const $map = document.getElementById("places-map");
  const $numberField = document.getElementById("places-number-field");
  const $numberPrefix = document.getElementById("places-number-prefix");
  const $resultCount = document.getElementById("places-result-count");
  const $tableWrap = document.getElementById("places-table-wrap");
  const $tableBody = document.getElementById("places-table-body");
  const $loading = document.getElementById("loading-state");
  const $empty = document.getElementById("empty-state");
  const $emptyMessage = $empty?.querySelector(".empty-state__message");
  const $error = document.getElementById("error-state");
  const $retry = document.getElementById("retry-load");

  if (
    !$form ||
    !$mode ||
    !$mapField ||
    !$map ||
    !$numberField ||
    !$numberPrefix ||
    !$resultCount ||
    !$tableWrap ||
    !$tableBody ||
    !$loading ||
    !$empty ||
    !$emptyMessage ||
    !$error ||
    !$retry
  ) {
    console.warn("places.js: required Places page elements are missing");
    return;
  }

  let records = [];
  let isLoading = false;
  let hasLoaded = false;

  function showState(name) {
    [$loading, $empty, $error].forEach((element) => {
      element.hidden = true;
    });
    if (name === "loading") $loading.hidden = false;
    if (name === "empty") $empty.hidden = false;
    if (name === "error") $error.hidden = false;
  }

  function renderResults() {
    const visible = filterPlaces(records, {
      mode: $mode.value,
      mapKey: $map.value,
      pleiadesPrefix: $numberPrefix.value,
    });

    $resultCount.textContent = `${visible.length} place${visible.length === 1 ? "" : "s"}`;
    $resultCount.hidden = false;
    $tableBody.replaceChildren(...visible.map(buildPlaceRow));
    $tableWrap.hidden = visible.length === 0;

    if (visible.length === 0) {
      $emptyMessage.textContent =
        records.length === 0
          ? "No places in this category yet."
          : "No places match these filters.";
      showState("empty");
      return;
    }

    showState("none");
  }

  function updateControls() {
    $mapField.hidden = $mode.value !== "map";
    $numberField.hidden = $mode.value !== "pleiades";
    if (hasLoaded) renderResults();
  }

  async function loadPlaces() {
    if (isLoading) return;
    isLoading = true;
    hasLoaded = false;
    records = [];
    $tableBody.replaceChildren();
    $tableWrap.hidden = true;
    $resultCount.hidden = true;
    showState("loading");

    try {
      const { data, error } = await getResources({ list_key: "places" });
      if (error) {
        showState("error");
        showToast("Failed to load places", "error");
        return;
      }

      records = Array.isArray(data) ? data : [];
      hasLoaded = true;
      renderResults();
    } catch {
      showState("error");
      showToast("Failed to load places", "error");
    } finally {
      isLoading = false;
    }
  }

  $form.addEventListener("submit", (event) => event.preventDefault());
  $mode.addEventListener("change", updateControls);
  $map.addEventListener("change", renderResults);
  $numberPrefix.addEventListener("input", renderResults);
  $retry.addEventListener("click", loadPlaces);
  updateControls();
  loadPlaces();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}

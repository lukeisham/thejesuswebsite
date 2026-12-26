/**
 * What the Places and Map Labels pages share: the map and Pleiades cells of a
 * row, and the table's loading, empty, error and retry states. places.js and map-labels.js
 * call it. Each page's element ids start with that page's `prefix`, and its
 * styles are assets/css/pages/places.css.
 *
 * @module utils/place-table
 */

import { showToast } from "./toasts.js";
import { registryHref } from "./rich-text.js";

// The five map keys, in display order. api/models/resource.model.js holds the
// same list; guide-map-labels.test.js checks both against api/lib/map-geo.js.
const MAPS = [
  { key: "roman-empire", name: "Roman Empire" },
  { key: "levant", name: "The Levant" },
  { key: "judea", name: "Judea" },
  { key: "galilee", name: "Galilee" },
  { key: "jerusalem", name: "Jerusalem" },
];

/**
 * @param {*} value
 * @returns {string} The trimmed text of a string or number, or "".
 */
export function textValue(value) {
  return typeof value === "string" || typeof value === "number"
    ? String(value).trim()
    : "";
}

/**
 * @param {{ map_keys?: string }} record
 * @returns {string[]} The map keys of a row's comma-separated `map_keys`.
 */
export function recordMapKeys(record) {
  return textValue(record.map_keys).split(",").map(textValue).filter(Boolean);
}

/**
 * @param {string} label
 * @param {string} href
 * @returns {HTMLAnchorElement}
 */
export function createLink(label, href) {
  const link = document.createElement("a");
  link.textContent = label;
  link.href = href;
  return link;
}

/**
 * @param {{ map_keys?: string }} record
 * @returns {HTMLTableCellElement} A cell linking to each map of the row.
 */
export function mapCell(record) {
  const cell = document.createElement("td");
  const keys = new Set(recordMapKeys(record));
  const maps = MAPS.filter((map) => keys.has(map.key));

  if (maps.length === 0) {
    cell.textContent = "—";
    return cell;
  }

  const list = document.createElement("ul");
  list.className = "places-map-list";
  maps.forEach((map) => {
    const item = document.createElement("li");
    item.appendChild(createLink(map.name, `/evidence/maps/${map.key}.html`));
    list.appendChild(item);
  });
  cell.appendChild(list);
  return cell;
}

/**
 * @param {{ pleiades_number?: string }} record
 * @returns {HTMLTableCellElement} The number, linked to its gazetteer page when
 *   it is digits only, or a dash.
 */
export function pleiadesCell(record) {
  const cell = document.createElement("td");
  const number = textValue(record.pleiades_number);
  if (/^\d+$/.test(number)) {
    const link = createLink(number, registryHref("pleiades_number", number));
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    cell.appendChild(link);
  } else {
    cell.textContent = number || "—";
  }
  return cell;
}

/**
 * Fetch a table's rows once, draw them, and show the state that applies.
 *
 * @param {object} options
 * @param {string} options.prefix       start of the page's element ids
 * @param {string} options.noun         singular name of a row
 * @param {() => Promise<{ data: ?object[], error: * }>} options.fetchRows
 * @param {(record: object) => HTMLTableRowElement} options.buildRow
 * @param {(records: object[]) => object[]} [options.visibleRows] the rows the filters keep
 * @returns {?{ render: () => void }} Null when the page lacks an element.
 */
export function startPlaceTable({ prefix, noun, fetchRows, buildRow, visibleRows = (records) => records }) {
  const $resultCount = document.getElementById(`${prefix}-result-count`);
  const $tableWrap = document.getElementById(`${prefix}-table-wrap`);
  const $tableBody = document.getElementById(`${prefix}-table-body`);
  const $loading = document.getElementById("loading-state");
  const $empty = document.getElementById("empty-state");
  const $emptyMessage = $empty?.querySelector(".empty-state__message");
  const $error = document.getElementById("error-state");
  const $retry = document.getElementById("retry-load");

  if (!$resultCount || !$tableWrap || !$tableBody || !$loading || !$emptyMessage || !$error || !$retry) {
    console.warn(`place-table.js: required elements of the ${prefix} page are missing`);
    return null;
  }

  let records = [];
  let isLoading = false;
  let hasLoaded = false;

  function showState(name) {
    $loading.hidden = name !== "loading";
    $empty.hidden = name !== "empty";
    $error.hidden = name !== "error";
  }

  function render() {
    if (!hasLoaded) return;
    const visible = visibleRows(records);

    $resultCount.textContent = `${visible.length} ${noun}${visible.length === 1 ? "" : "s"}`;
    $resultCount.hidden = false;
    $tableBody.replaceChildren(...visible.map(buildRow));
    $tableWrap.hidden = visible.length === 0;

    if (visible.length === 0) {
      $emptyMessage.textContent =
        records.length === 0 ? `No ${noun}s listed yet.` : `No ${noun}s match these filters.`;
      showState("empty");
      return;
    }
    showState("none");
  }

  async function load() {
    if (isLoading) return;
    isLoading = true;
    hasLoaded = false;
    records = [];
    $tableBody.replaceChildren();
    $tableWrap.hidden = true;
    $resultCount.hidden = true;
    showState("loading");

    const fail = () => {
      showState("error");
      showToast(`Failed to load ${noun}s`, "error");
    };
    try {
      const { data, error } = await fetchRows();
      if (error) return fail();
      records = Array.isArray(data) ? data : [];
      hasLoaded = true;
      render();
    } catch (error) {
      console.error(`place-table.js: the ${prefix} rows did not load:`, error);
      fail();
    } finally {
      isLoading = false;
    }
  }

  $retry.addEventListener("click", load);
  load();
  return { render };
}

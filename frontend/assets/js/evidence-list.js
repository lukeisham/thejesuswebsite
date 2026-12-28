/**
 * Evidence list page: one filtered page of evidence rows. The first page of the
 * unfiltered list paints from the deploy-time snapshot, then re-reads the API.
 *
 * @module evidence-list
 */

import { getEvidence, getEvidenceCategories, readEmbeddedData } from "./api.js";
import { html, raw } from "./utils/templates.js";
import { getParams, pushState } from "./utils/router.js";
import { esvPassageUrl } from "./utils/verse-links.js";
import { numberFigures } from "./utils/figures.js";
import { delegate } from "./utils/dom.js";
import { initFilterPanel } from "./utils/filter-panel.js";
import { createPagedList, sliceRows } from "./utils/paged-list.js";

const EVIDENCE_LIST_ID = "evidence-list";
const FILTER_CHIPS_ID = "filter-chips";
const CLEAR_FILTERS_ID = "clear-filters";

let activeFilters = {};
// Null until read, and after a failed read: every chip then stays on the page.
let usedCategories = null;
// The deploy-time rows, used once for the first paint.
let snapshot = null;
let pagedList = null;

const $list = document.getElementById(EVIDENCE_LIST_ID);
const $chips = document.getElementById(FILTER_CHIPS_ID);
const $clearFilters = document.getElementById(CLEAR_FILTERS_ID);

// ─── Filter logic ────────────────────────────────────────────────────────────

function parseUrlFilters() {
  const params = getParams();
  const filters = {};
  for (const key of [
    "timeline_era",
    "timeline_period",
    "gospel_category",
    "map_location",
  ]) {
    const val = params.get(key);
    if (val) filters[key] = val;
  }
  return filters;
}

function syncChipUI(filters) {
  if (!$chips) return;
  // A group lead has no data-filter: utils/filter-panel.js owns it.
  const buttons = $chips.querySelectorAll(".filter-chip[data-filter]");
  buttons.forEach((btn) => {
    const key = btn.dataset.filter;
    const val = btn.dataset.value;
    if (key === "all") {
      const hasAny = Object.keys(filters).length > 0;
      btn.classList.toggle("filter-chip--active", !hasAny);
    } else if (filters[key] === val) {
      btn.classList.add("filter-chip--active");
    } else {
      btn.classList.remove("filter-chip--active");
    }
    // An active chip stays, so a visitor from a filtered address can turn it off.
    if (key === "gospel_category" && usedCategories) {
      btn.hidden = !usedCategories.includes(val) && filters[key] !== val;
    }
  });
}

async function hideEmptyCategoryChips() {
  const { data, error } = await getEvidenceCategories();
  if (error || !Array.isArray(data)) {
    console.warn("evidence-list: could not read the categories in use", error);
    return;
  }
  usedCategories = data;
  syncChipUI(activeFilters);
}

function applyFilters(filters) {
  activeFilters = { ...filters };
  const qs = new URLSearchParams(filters).toString();
  pushState(window.location.pathname + (qs ? "?" + qs : ""));
  syncChipUI(filters);
  pagedList.restart();
}

// ─── Data fetching ───────────────────────────────────────────────────────────

async function fetchRows(request) {
  if (snapshot) {
    const rows = snapshot;
    snapshot = null;
    return sliceRows(rows, request);
  }
  return getEvidence({ ...activeFilters, page: String(request.page), limit: String(request.limit) });
}

// ─── Rendering ───────────────────────────────────────────────────────────────

function renderRows(items) {
  if (!$list) return;
  $list.replaceChildren();

  items.forEach((item) => {
    const rowHTML = renderEvidenceRow(item);
    const temp = document.createElement("div");
    temp.innerHTML = rowHTML.toString();
    const rowEl = temp.firstElementChild;
    if (rowEl) {
      $list.appendChild(rowEl);
    }
  });

  // Number figures in newly rendered content
  numberFigures($list);
}

/**
 * Render a single evidence row as a safe HTML string.
 *
 * Emits an <li> row with:
 *   - thumbnail from `thumbnail_path`, or a placeholder box when the row has none
 *   - title as the stretched link to /evidence/<slug>, so the whole row is clickable
 *   - primary_verse as an esv.org link above the stretched title (no link in a link)
 *
 * All values are escaped via the `html` tagged template (JS-6).
 * Thumbnail `alt=""` per HTML-2 (title sits beside it).
 *
 * @param {Object} item - Evidence row from the API.
 * @returns {SafeString}
 */
function renderEvidenceRow(item) {
  const url = `/evidence/${encodeURIComponent(item.slug || "")}`;
  const title = item.title || "Untitled";
  const verse = item.primary_verse || "";
  const thumbnail = item.thumbnail_path || "";

  return html`
    <li class="evidence-row">
      <div class="evidence-row__link">
        <div class="evidence-row__thumbnail">
          ${thumbnail
            ? html`<img
                class="evidence-row__thumb-img"
                data-src="${thumbnail}"
                src=""
                alt=""
                width="64"
                height="64"
                loading="lazy"
              />`
            : raw(
                '<div class="evidence-row__thumb-placeholder" aria-hidden="true"></div>',
              )}
        </div>
        <div class="evidence-row__body">
          <a class="evidence-row__title" href="${url}">${title}</a>
          ${verse
            ? html`<a
                class="evidence-row__verse"
                href="${esvPassageUrl(verse)}"
                target="_blank"
                rel="noopener noreferrer"
                >${verse}</a
              >`
            : raw("")}
        </div>
      </div>
    </li>
  `;
}

// ─── Event wiring ────────────────────────────────────────────────────────────

function bindFilterChips() {
  if (!$chips) return;

  delegate($chips, ".filter-chip[data-filter]", "click", (_e, target) => {
    const filterKey = target.dataset.filter;
    if (filterKey === "all") {
      applyFilters({});
      return;
    }

    const filterValue = target.dataset.value;
    const newFilters = { ...activeFilters };

    if (newFilters[filterKey] === filterValue) {
      delete newFilters[filterKey];
    } else {
      newFilters[filterKey] = filterValue;
    }

    applyFilters(newFilters);
  });
}

// ─── Initialisation ──────────────────────────────────────────────────────────

async function init() {
  activeFilters = parseUrlFilters();
  syncChipUI(activeFilters);
  // After the sync, so that the group of a filter in the address opens.
  initFilterPanel();
  hideEmptyCategoryChips();

  pagedList = createPagedList({
    fetchRows,
    draw: renderRows,
    failMessage: "Failed to load evidence",
    readAddress() {
      activeFilters = parseUrlFilters();
      syncChipUI(activeFilters);
    },
  });

  bindFilterChips();
  if ($clearFilters) delegate(document.body, `#${CLEAR_FILTERS_ID}`, "click", () => applyFilters({}));

  // The snapshot (SR-3) holds only the unfiltered list, and only its first page
  // is certain to be right.
  const embedded = readEmbeddedData("evidence-list-data");
  const unfilteredStart = Object.keys(activeFilters).length === 0 && !getParams().has("page");
  if (unfilteredStart && Array.isArray(embedded) && embedded.length > 0) snapshot = embedded;
  const fromSnapshot = snapshot !== null;

  await pagedList.show();
  // The snapshot is only as fresh as the last deploy.
  if (fromSnapshot) await pagedList.show({ quiet: true });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

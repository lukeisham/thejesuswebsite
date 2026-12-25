/**
 * Evidence list page: fetch, filter, infinite scroll, and sessionStorage caching.
 *
 * @module evidence-list
 */

import { getEvidence, getEvidenceCategories, readEmbeddedData } from "./api.js";
import { html, raw } from "./utils/templates.js";
import { getParams, isBackForwardVisit, pushState } from "./utils/router.js";
import { showToast } from "./utils/toasts.js";
import { formatItemsLoaded } from "./utils/format.js";
import { esvPassageUrl } from "./utils/verse-links.js";
import { numberFigures } from "./utils/figures.js";
import { delegate } from "./utils/dom.js";
import { initFilterPanel } from "./utils/filter-panel.js";
import { loadWholeListOnPrint } from "./utils/print-whole-list.js";

const SENTINEL_ID = "scroll-sentinel";
const EVIDENCE_LIST_ID = "evidence-list";
const LOADING_ID = "loading-state";
const EMPTY_ID = "empty-state";
const ERROR_ID = "error-state";
const END_ID = "end-of-list";
const FILTER_CHIPS_ID = "filter-chips";
const CLEAR_FILTERS_ID = "clear-filters";
const RETRY_ID = "retry-load";

const PAGE_SIZE = 20;
const SCROLL_THRESHOLD = 300;

// One entry holds the items with the paging state and filters, so a restored
// list keeps loading where it stopped. restoreFromCache() discards any other
// shape, which a tab can still hold in sessionStorage.
const STORAGE_KEY_ITEMS = "evidence_list_items";
const STORAGE_KEY_SCROLL = "evidence_list_scroll";

let currentPage = 1;
let hasMore = true;
let isLoading = false;
// Bumped on every restart (filter change or retry). A page request that began
// under an older value is dropped, so its rows never reach the new view.
let listGeneration = 0;
// The page request in flight. A caller that asks for a page while one loads
// waits on this promise instead of getting nothing.
let pendingPage = null;
// The list generation when the print began. A restart after that fails the print.
let printGeneration = null;
let allItems = [];
let activeFilters = {};
// Null until read, and after a failed read: every chip then stays on the page.
let usedCategories = null;
let observer = null;
let clearFiltersTeardown = null;
let retryTeardown = null;

// ─── DOM refs (cached — JS-6) ───────────────────────────────────────────────

const $list = document.getElementById(EVIDENCE_LIST_ID);
const $sentinel = document.getElementById(SENTINEL_ID);
const $loading = document.getElementById(LOADING_ID);
const $empty = document.getElementById(EMPTY_ID);
const $error = document.getElementById(ERROR_ID);
const $end = document.getElementById(END_ID);
const $chips = document.getElementById(FILTER_CHIPS_ID);
const $clearFilters = document.getElementById(CLEAR_FILTERS_ID);
const $retry = document.getElementById(RETRY_ID);

// ─── State management ────────────────────────────────────────────────────────

function showState(name) {
  [$loading, $empty, $error, $end].forEach((el) => el && (el.hidden = true));
  const target = { loading: $loading, empty: $empty, error: $error, end: $end }[
    name
  ];
  if (target) target.hidden = false;
  if ($sentinel) $sentinel.hidden = name !== "none";
}

function hideAllStates() {
  [$loading, $empty, $error, $end].forEach((el) => el && (el.hidden = true));
}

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
  const buttons = $chips.querySelectorAll(".filter-chip");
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
  resetAndLoad();
}

async function resetAndLoad() {
  listGeneration++;
  pendingPage = null;
  isLoading = false;
  currentPage = 1;
  hasMore = true;
  allItems = [];
  if ($list) $list.innerHTML = "";
  if ($sentinel) $sentinel.hidden = false;
  hideAllStates();
  clearCachedItems();
  await loadPage();
  restoreScrollPosition();
}

// ─── Data fetching ───────────────────────────────────────────────────────────

/**
 * Loads the next page, or waits for the page already loading.
 *
 * @returns {Promise<boolean>} true when the page loaded or there is nothing
 *   more to load; false when the request failed.
 */
async function loadPage() {
  if (pendingPage) return pendingPage;
  if (!hasMore) return true;
  const request = fetchNextPage();
  pendingPage = request;
  try {
    return await request;
  } finally {
    if (pendingPage === request) pendingPage = null;
  }
}

async function fetchNextPage() {
  const generation = listGeneration;
  isLoading = true;
  showState("loading");

  const params = {
    ...activeFilters,
    page: String(currentPage),
    limit: String(PAGE_SIZE),
  };

  const { data, error } = await getEvidence(params);

  // A restart began while this page loaded. The rows belong to the old view.
  if (generation !== listGeneration) return false;
  isLoading = false;

  if (error) {
    showState("error");
    showToast("Failed to load evidence", "error");
    return false;
  }

  // Server returns paginated shape: { items, total, page, limit, totalPages }
  // when page/limit params are sent.
  const pageItems = data?.items || data || [];
  const total = data?.total ?? pageItems.length;

  if (!Array.isArray(pageItems) || pageItems.length === 0) {
    // Ends paging. Without it a print that waits for every page would ask again forever.
    hasMore = false;
    if (allItems.length === 0) {
      showState("empty");
    } else {
      $sentinel.hidden = true;
      showState("end");
      if ($end) $end.textContent = formatItemsLoaded(total);
    }
    return true;
  }

  allItems = [...allItems, ...pageItems];
  renderRows(pageItems);

  if (pageItems.length < PAGE_SIZE || allItems.length >= total) {
    hasMore = false;
    $sentinel.hidden = true;
    showState("end");
    if ($end) $end.textContent = formatItemsLoaded(total);
  } else {
    currentPage++;
    hideAllStates();
    $sentinel.hidden = false;
    if (observer && $sentinel) observer.observe($sentinel);
  }
  // After the paging state moves on, or a restore would fetch this page again.
  cacheItems();
  return true;
}

// ─── Print ───────────────────────────────────────────────────────────────────

/**
 * Loads the next page for the print sheet. Fails when the view changed since
 * the print began, so footer.js prints nothing rather than a mix of views.
 *
 * @returns {Promise<boolean>}
 */
async function loadNextPageForPrint() {
  if (printGeneration !== listGeneration) return false;
  return (await loadPage()) && printGeneration === listGeneration;
}

// ─── Rendering ───────────────────────────────────────────────────────────────

function renderRows(items) {
  if (!$list) return;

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

// ─── Infinite scroll (IntersectionObserver) ──────────────────────────────────

function initInfiniteScroll() {
  if (!$sentinel) return;

  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && hasMore && !isLoading) {
          loadPage();
        }
      });
    },
    { rootMargin: `${SCROLL_THRESHOLD}px` },
  );

  observer.observe($sentinel);
}

// ─── SessionStorage caching (back-nav) ───────────────────────────────────────

function cacheItems() {
  try {
    sessionStorage.setItem(
      STORAGE_KEY_ITEMS,
      JSON.stringify({
        items: allItems,
        currentPage,
        hasMore,
        // Tag the cache with the filter state it was built under (JS-6) so
        // restoreFromCache() can refuse a mismatched snapshot — e.g. back-
        // navigating from /evidence?timeline_era=Life to the unfiltered
        // /evidence must not show the filtered cache.
        filters: activeFilters,
      }),
    );
    sessionStorage.setItem(STORAGE_KEY_SCROLL, String(window.scrollY));
  } catch {
    /* quota exceeded — non-critical */
  }
}

/** Shallow key/value equality check for the small filter-params objects. */
function filtersEqual(a, b) {
  const aKeys = Object.keys(a || {});
  const bKeys = Object.keys(b || {});
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => a[key] === b[key]);
}

function clearCachedItems() {
  try {
    sessionStorage.removeItem(STORAGE_KEY_ITEMS);
    sessionStorage.removeItem(STORAGE_KEY_SCROLL);
  } catch {
    /* ignore */
  }
}

/**
 * Silently fetch page 1 and replace the rendered list if the server
 * data differs from the embedded snapshot on screen. Never shows loading
 * or error states, because the snapshot already provides visible content.
 */
async function silentlyRefreshPage1() {
  try {
    // Capture the filter context at the moment the fetch is issued (JS-5) so
    // the callback below can detect if the user changed filters while this
    // request was in flight and discard a now-stale response instead of
    // silently overwriting a filtered view with unfiltered data.
    const requestFilters = { ...activeFilters };
    const params = { ...requestFilters, page: "1", limit: String(PAGE_SIZE) };
    const { data, error } = await getEvidence(params);
    if (error || !data) return;

    // Filters diverged while the fetch was in flight — this response no
    // longer describes the view the user is looking at. Discard it.
    if (!filtersEqual(requestFilters, activeFilters)) return;

    const freshItems = data?.items || data || [];
    const freshTotal = data?.total ?? freshItems.length;
    if (!Array.isArray(freshItems)) return;

    // Everything in the snapshot has been unpublished since the deploy.
    if (freshItems.length === 0) {
      allItems = [];
      hasMore = false;
      if ($list) $list.innerHTML = "";
      clearCachedItems();
      showState("empty");
      return;
    }

    // Only replace if the data actually changed
    if (
      freshItems.length === allItems.length &&
      JSON.stringify(freshItems) === JSON.stringify(allItems)
    ) {
      // Identical — update the end counter just in case total changed
      if (freshTotal !== allItems.length) {
        if ($end) $end.textContent = formatItemsLoaded(freshTotal);
      }
      return;
    }

    // Data differs — replace the rendered list
    allItems = freshItems;
    if ($list) $list.innerHTML = "";
    renderRows(allItems);

    // Update pagination state from the fresh page-1 data
    if (freshItems.length < PAGE_SIZE || allItems.length >= freshTotal) {
      hasMore = false;
      $sentinel && ($sentinel.hidden = true);
      showState("end");
      if ($end) $end.textContent = formatItemsLoaded(freshTotal);
    } else {
      hasMore = true;
      currentPage = 2;
      hideAllStates();
      $sentinel && ($sentinel.hidden = false);
      if (observer && $sentinel) observer.observe($sentinel);
    }
    cacheItems();
  } catch {
    /* network error — leave cached list in place */
  }
}

function restoreFromCache() {
  try {
    const cached = sessionStorage.getItem(STORAGE_KEY_ITEMS);
    if (!cached) return false;
    const parsed = JSON.parse(cached);
    if (!Array.isArray(parsed?.items) || parsed.items.length === 0) return false;
    if (!parsed.currentPage) return false;
    // Back from a filtered URL to the unfiltered list must not show the
    // filtered items.
    if (!filtersEqual(parsed.filters, activeFilters)) return false;

    allItems = parsed.items;
    currentPage = parsed.currentPage;
    hasMore = parsed.hasMore;
    if ($list) $list.innerHTML = "";
    renderRows(allItems);
    if (hasMore) {
      hideAllStates();
      $sentinel && ($sentinel.hidden = false);
    } else {
      showState("end");
      if ($end) $end.textContent = formatItemsLoaded(allItems.length);
    }
    return true;
  } catch {
    /* ignore */
  }
  return false;
}

function restoreScrollPosition() {
  try {
    const scrollY = sessionStorage.getItem(STORAGE_KEY_SCROLL);
    if (scrollY) {
      requestAnimationFrame(() => window.scrollTo(0, Number(scrollY)));
    }
  } catch {
    /* ignore */
  }
}

// ─── Event wiring ────────────────────────────────────────────────────────────

function bindFilterChips() {
  if (!$chips) return;

  delegate($chips, ".filter-chip", "click", (_e, target) => {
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

function bindClearFilters() {
  if (!$clearFilters) return;
  if (clearFiltersTeardown) clearFiltersTeardown();
  clearFiltersTeardown = delegate(
    document.body,
    `#${CLEAR_FILTERS_ID}`,
    "click",
    () => {
      applyFilters({});
    },
  );
}

function bindRetry() {
  if (!$retry) return;
  if (retryTeardown) retryTeardown();
  retryTeardown = delegate(document.body, `#${RETRY_ID}`, "click", () => {
    resetAndLoad();
  });
}

function bindPrint() {
  // Registered before the helper's listener, so the view is recorded before its loop starts.
  document.addEventListener("print:prepare", () => {
    printGeneration = listGeneration;
  });
  loadWholeListOnPrint({ hasMore: () => hasMore, loadPage: loadNextPageForPrint });
}

// ─── Initialisation ──────────────────────────────────────────────────────────

function init() {
  initFilterPanel();
  bindFilterChips();
  bindClearFilters();
  bindRetry();
  bindPrint();

  activeFilters = parseUrlFilters();
  syncChipUI(activeFilters);
  hideEmptyCategoryChips();

  // A filtered URL (direct visit or back-navigation) must always render live
  // filtered data — the cached/embedded paths below only ever hold the
  // unfiltered default listing, so skip straight to the live fetch.
  const hasActiveFilters = Object.keys(activeFilters).length > 0;

  if (!hasActiveFilters) {
    // Back or Forward only: a new visit must not show a saved list.
    const restored = isBackForwardVisit() && restoreFromCache();
    if (restored) {
      initInfiniteScroll();
      restoreScrollPosition();
      return;
    }

    // Try embedded data (deploy-time snapshot for first-paint content — SR-3)
    const embedded = readEmbeddedData("evidence-list-data");
    if (embedded && Array.isArray(embedded) && embedded.length > 0) {
      const pageItems = embedded.slice(0, PAGE_SIZE);
      allItems = pageItems;
      renderRows(pageItems);
      hasMore = embedded.length > PAGE_SIZE;
      hideAllStates();
      if (!hasMore) {
        $sentinel.hidden = true;
        showState("end");
        if ($end) $end.textContent = formatItemsLoaded(allItems.length);
      } else {
        currentPage = 2;
        $sentinel.hidden = false;
      }
      cacheItems();
      initInfiniteScroll();

      // Revalidate against live data in the background: an
      // embedded snapshot is only as fresh as the last deploy, so always
      // check for changes after first paint.
      silentlyRefreshPage1();

      return;
    }
  }

  initInfiniteScroll();
  loadPage();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

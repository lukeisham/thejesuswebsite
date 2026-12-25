/**
 * Historiography list page: fetch paginated historiography articles,
 * render cards, infinite scroll, and sessionStorage caching.
 *
 * @module historiography-list
 */

import { getHistoriography } from './api.js';
import { renderCard } from './utils/templates.js';
import { showToast } from './utils/toasts.js';
import { delegate } from './utils/dom.js';
import { isBackForwardVisit } from './utils/router.js';
import { formatDate } from './utils/date-format.js';
import { loadWholeListOnPrint } from './utils/print-whole-list.js';

const SENTINEL_ID = 'scroll-sentinel';
const CARD_GRID_ID = 'card-grid';
const LOADING_ID = 'loading-state';
const EMPTY_ID = 'empty-state';
const ERROR_ID = 'error-state';
const END_ID = 'end-of-list';
const RETRY_ID = 'retry-load';

const PAGE_SIZE = 20;
const SCROLL_THRESHOLD = 300;

// One entry holds the items with the paging state, so a restored list can keep
// loading where it stopped. restoreFromCache() discards an entry of any other
// shape, which a tab can still hold in sessionStorage.
const STORAGE_KEY_ITEMS = 'historiography_list_items';
const STORAGE_KEY_SCROLL = 'historiography_list_scroll';

let currentPage = 1;
let hasMore = true;
// The page load in progress. A print or scroll during a load awaits it
// rather than starting a second request.
let pendingLoad = null;
// Bumped on restart, so a load from the old list resolves false and adds nothing.
let listGeneration = 0;
let allItems = [];
let observer = null;
let retryTeardown = null;

// ─── DOM refs (cached — JS-6) ───────────────────────────────────────────────

const $grid     = document.getElementById(CARD_GRID_ID);
const $sentinel = document.getElementById(SENTINEL_ID);
const $loading  = document.getElementById(LOADING_ID);
const $empty    = document.getElementById(EMPTY_ID);
const $error    = document.getElementById(ERROR_ID);
const $end      = document.getElementById(END_ID);
const $retry    = document.getElementById(RETRY_ID);

// ─── State management ────────────────────────────────────────────────────────

function showState(name) {
  [$loading, $empty, $error, $end].forEach((el) => el && (el.hidden = true));
  const target = { loading: $loading, empty: $empty, error: $error, end: $end }[name];
  if (target) target.hidden = false;
  if ($sentinel) $sentinel.hidden = name !== 'none';
}

function hideAllStates() {
  [$loading, $empty, $error, $end].forEach((el) => el && (el.hidden = true));
}

// ─── Data fetching ───────────────────────────────────────────────────────────

// Resolves true when the page is loaded and false when it failed. A call during
// a load returns that load, so a print that starts mid-scroll waits for it.
async function loadPage() {
  if (pendingLoad) return pendingLoad;
  if (!hasMore) return true;
  const load = fetchPage();
  pendingLoad = load;
  try {
    return await load;
  } finally {
    if (pendingLoad === load) pendingLoad = null;
  }
}

async function fetchPage() {
  const generation = listGeneration;
  showState('loading');

  // The API answers { items, total, page, limit, totalPages } when page/limit are sent.
  const { data, error } = await getHistoriography({
    page: currentPage,
    limit: PAGE_SIZE,
  });

  if (generation !== listGeneration) return false;

  if (error) {
    showState('error');
    showToast('Failed to load historiography articles', 'error');
    return false;
  }

  return appendPage(data);
}

function appendPage(data) {
  const pageItems = data?.items ?? [];

  if (pageItems.length === 0) {
    // An empty page ends the list, or the print loop would request it forever.
    hasMore = false;
    if (allItems.length === 0) {
      showState('empty');
    } else {
      $sentinel && ($sentinel.hidden = true);
      showEndOfList();
    }
    return true;
  }

  allItems = [...allItems, ...pageItems];
  renderCards(pageItems);

  hasMore = currentPage < data.totalPages;
  if (hasMore) currentPage++;
  cacheItems();

  if (!hasMore) {
    $sentinel && ($sentinel.hidden = true);
    showEndOfList();
  } else {
    hideAllStates();
    $sentinel && ($sentinel.hidden = false);
    if (observer && $sentinel) observer.observe($sentinel);
  }
  return true;
}

function showEndOfList() {
  showState('end');
  const total = allItems.length;
  if ($end) $end.textContent = `All ${total} article${total !== 1 ? 's' : ''} loaded`;
}

// ─── Rendering ───────────────────────────────────────────────────────────────

function renderCards(items) {
  if (!$grid) return;

  items.forEach((item) => {
    const date = item.published_at || item.created_at;
    const dateStr = formatDate(date, '');
    const byline = item.author
      ? `${item.author}${dateStr ? ` \u00B7 ${dateStr}` : ''}`
      : dateStr;

    const cardHTML = renderCard({
      title: item.title || 'Untitled',
      description: byline || '',
      url: `/debate/historiography/${encodeURIComponent(item.slug || '')}`,
      badges: [],
      // The registered derivative, or the stored picture itself when no
      // derivative exists; null renders the placeholder box.
      thumbnail:
        item.historiography_thumbnail_thumb_path ||
        item.historiography_thumbnail ||
        null,
    });

    const temp = document.createElement('div');
    temp.innerHTML = cardHTML;
    const cardEl = temp.firstElementChild;
    if (cardEl) {
      const typeBadge = cardEl.querySelector('.card-badges');
      if (typeBadge) {
        const histBadge = document.createElement('span');
        histBadge.className = 'badge';
        histBadge.textContent = 'Historiography';
        typeBadge.appendChild(histBadge);
      }
      $grid.appendChild(cardEl);
    }
  });
}

// ─── Infinite scroll ─────────────────────────────────────────────────────────

function initInfiniteScroll() {
  if (!$sentinel) return;

  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && hasMore) {
          loadPage();
        }
      });
    },
    { rootMargin: `${SCROLL_THRESHOLD}px` }
  );

  observer.observe($sentinel);
}

// ─── SessionStorage caching ──────────────────────────────────────────────────

function cacheItems() {
  try {
    sessionStorage.setItem(
      STORAGE_KEY_ITEMS,
      JSON.stringify({ items: allItems, currentPage, hasMore }),
    );
    sessionStorage.setItem(STORAGE_KEY_SCROLL, String(window.scrollY));
  } catch { /* quota exceeded */ }
}

function clearCachedItems() {
  try {
    sessionStorage.removeItem(STORAGE_KEY_ITEMS);
    sessionStorage.removeItem(STORAGE_KEY_SCROLL);
  } catch { /* ignore */ }
}

function restoreFromCache() {
  try {
    const cached = sessionStorage.getItem(STORAGE_KEY_ITEMS);
    if (cached) {
      const state = JSON.parse(cached);
      if (!Array.isArray(state?.items) || !Number.isInteger(state.currentPage)) {
        clearCachedItems();
        return false;
      }
      allItems = state.items;
      currentPage = state.currentPage;
      hasMore = state.hasMore === true;
      if ($grid) $grid.innerHTML = '';
      renderCards(allItems);
      if (hasMore) {
        hideAllStates();
        $sentinel && ($sentinel.hidden = false);
      } else {
        $sentinel && ($sentinel.hidden = true);
        showEndOfList();
      }
      return true;
    }
  } catch (err) {
    console.warn(
      `historiography-list: cached list in sessionStorage "${STORAGE_KEY_ITEMS}" is unreadable; reloading from the API.`,
      err,
    );
    clearCachedItems();
    allItems = [];
  }
  return false;
}

function restoreScrollPosition() {
  try {
    const scrollY = sessionStorage.getItem(STORAGE_KEY_SCROLL);
    if (scrollY) {
      requestAnimationFrame(() => window.scrollTo(0, Number(scrollY)));
    }
  } catch { /* ignore */ }
}

// ─── Event wiring ────────────────────────────────────────────────────────────

function bindRetry() {
  if (!$retry) return;
  if (retryTeardown) retryTeardown();
  retryTeardown = delegate(document.body, `#${RETRY_ID}`, 'click', () => {
    listGeneration++;
    pendingLoad = null;
    currentPage = 1;
    hasMore = true;
    allItems = [];
    clearCachedItems();
    if ($grid) $grid.innerHTML = '';
    hideAllStates();
    $sentinel && ($sentinel.hidden = false);
    loadPage();
  });
}

// ─── Initialisation ──────────────────────────────────────────────────────────

function init() {
  bindRetry();
  initInfiniteScroll();
  loadWholeListOnPrint({ hasMore: () => hasMore, loadPage });

  const restored = isBackForwardVisit() && restoreFromCache();
  if (restored) {
    restoreScrollPosition();
    return;
  }

  loadPage();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

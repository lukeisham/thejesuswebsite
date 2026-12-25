/**
 * Responses list page: fetch paginated debate responses, render cards,
 * infinite scroll, and sessionStorage caching.
 *
 * @module responses-list
 */

import { getResponses } from './api.js';
import { renderCard } from './utils/templates.js';
import { showToast } from './utils/toasts.js';
import { delegate } from './utils/dom.js';
import { isBackForwardVisit } from './utils/router.js';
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
const STORAGE_KEY_ITEMS = 'responses_list_items';
const STORAGE_KEY_SCROLL = 'responses_list_scroll';

let currentPage = 1;
let hasMore = true;
let isLoading = false;
// Bumped on every restart (retry). A page request begun under an older value is dropped.
let listGeneration = 0;
// The page request in flight; a print waits on it rather than skipping the load.
let pendingPage = null;
// The list generation when the print began. A restart after that fails the print.
let printGeneration = null;
let allItems = [];
// Every row of the view, which one API helper call returns whole. Each scroll or print
// step renders a slice of it; a restart must clear it or the old rows come back.
let fullList = null;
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
  showState('loading');

  const { data, error } = fullList ? { data: fullList, error: null } : await getResponses();

  // A retry began while this page loaded. The rows belong to the old view.
  if (generation !== listGeneration) return false;
  isLoading = false;

  if (error) {
    showState('error');
    showToast('Failed to load responses', 'error');
    return false;
  }

  if (!data || data.length === 0) {
    // Ends paging. Without it a print that waits for every page would ask again forever.
    hasMore = false;
    if (allItems.length === 0) {
      showState('empty');
    } else {
      $sentinel && ($sentinel.hidden = true);
      showState('end');
      const total = allItems.length;
      if ($end) $end.textContent = `All ${total} response${total !== 1 ? 's' : ''} loaded`;
    }
    return true;
  }

  fullList = data;
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = data.slice(start, start + PAGE_SIZE);

  if (pageItems.length === 0) {
    hasMore = false;
    $sentinel && ($sentinel.hidden = true);
    showState('end');
    const total = allItems.length;
    if ($end) $end.textContent = `All ${total} response${total !== 1 ? 's' : ''} loaded`;
    return true;
  }

  allItems = [...allItems, ...pageItems];
  renderCards(pageItems);

  if (pageItems.length < PAGE_SIZE || start + pageItems.length >= data.length) {
    hasMore = false;
    $sentinel && ($sentinel.hidden = true);
    showState('end');
    const total = allItems.length;
    if ($end) $end.textContent = `All ${total} response${total !== 1 ? 's' : ''} loaded`;
  } else {
    currentPage++;
    hideAllStates();
    $sentinel && ($sentinel.hidden = false);
    if (observer && $sentinel) observer.observe($sentinel);
  }
  // After the paging state moves on, or a restore would append this page again.
  cacheItems();
  return true;
}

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

function renderCards(items) {
  if (!$grid) return;

  items.forEach((item) => {
    const date = item.response_date || item.created_at;
    const dateStr = date
      ? new Date(date).toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric' })
      : '';
    const byline = item.response_author
      ? `${item.response_author}${dateStr ? ` · ${dateStr}` : ''}`
      : dateStr;

    const cardHTML = renderCard({
      title: item.response_title || 'Untitled',
      description: byline || '',
      url: `/debate/responses/${encodeURIComponent(item.slug || '')}`,
      badges: [],
      // The registered derivative, or the stored picture itself when no
      // derivative exists; null renders the placeholder box.
      thumbnail:
        item.response_thumbnail_thumb_path || item.response_thumbnail || null,
    });

    const temp = document.createElement('div');
    temp.innerHTML = cardHTML;
    const cardEl = temp.firstElementChild;
    if (cardEl) {
      const typeBadge = cardEl.querySelector('.card-badges');
      if (typeBadge) {
        const respBadge = document.createElement('span');
        respBadge.className = 'badge';
        respBadge.textContent = 'Response';
        typeBadge.appendChild(respBadge);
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
        if (entry.isIntersecting && hasMore && !isLoading) {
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
    sessionStorage.setItem(STORAGE_KEY_ITEMS, JSON.stringify({ items: allItems, currentPage, hasMore }));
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
    const parsed = cached ? JSON.parse(cached) : null;
    if (Array.isArray(parsed?.items) && parsed.currentPage) {
      allItems = parsed.items;
      currentPage = parsed.currentPage;
      hasMore = parsed.hasMore;
      if ($grid) $grid.innerHTML = '';
      renderCards(allItems);
      if (hasMore) {
        hideAllStates();
        $sentinel && ($sentinel.hidden = false);
      } else {
        showState('end');
        const total = allItems.length;
        if ($end) $end.textContent = `All ${total} response${total !== 1 ? 's' : ''} loaded`;
      }
      return true;
    }
  } catch { /* ignore */ }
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
    pendingPage = null;
    isLoading = false;
    currentPage = 1;
    hasMore = true;
    allItems = [];
    fullList = null;
    clearCachedItems();
    if ($grid) $grid.innerHTML = '';
    hideAllStates();
    $sentinel && ($sentinel.hidden = false);
    loadPage();
  });
}

// ─── Initialisation ──────────────────────────────────────────────────────────

function bindPrint() {
  // Registered before the helper's listener, so the view is recorded before its loop starts.
  document.addEventListener('print:prepare', () => {
    printGeneration = listGeneration;
  });
  loadWholeListOnPrint({ hasMore: () => hasMore, loadPage: loadNextPageForPrint });
}

function init() {
  bindRetry();
  bindPrint();
  initInfiniteScroll();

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

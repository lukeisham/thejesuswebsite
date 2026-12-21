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

async function loadPage() {
  if (isLoading || !hasMore) return;
  isLoading = true;
  showState('loading');

  const { data, error } = await getResponses();

  isLoading = false;

  if (error) {
    showState('error');
    showToast('Failed to load responses', 'error');
    return;
  }

  if (!data || data.length === 0) {
    if (allItems.length === 0) {
      showState('empty');
    } else {
      hasMore = false;
      $sentinel && ($sentinel.hidden = true);
      showState('end');
      const total = allItems.length;
      if ($end) $end.textContent = `All ${total} response${total !== 1 ? 's' : ''} loaded`;
    }
    return;
  }

  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = data.slice(start, start + PAGE_SIZE);

  if (pageItems.length === 0) {
    hasMore = false;
    $sentinel && ($sentinel.hidden = true);
    showState('end');
    const total = allItems.length;
    if ($end) $end.textContent = `All ${total} response${total !== 1 ? 's' : ''} loaded`;
    return;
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

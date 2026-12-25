/**
 * News list page: fetch paginated news articles, render row-based cards
 * with thumbnail, title, meta (Author · Publisher · Date), and infinite scroll.
 * Items open a safe external article URL in a new tab and otherwise link to
 * the site's own article page. (JS-5, JS-6)
 *
 * @module news-list
 */

import { getNewsArticles } from './api.js';
import { showToast } from './utils/toasts.js';
import { delegate } from './utils/dom.js';
import { isBackForwardVisit } from './utils/router.js';
import { resolveRowLink, resolveArchiveHref } from './news-row-link.js';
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

// Versioned key: the entry holds the items with the paging state, and
// restoreFromCache() discards any other shape.
const STORAGE_KEY_ITEMS = 'news_list_items_v2';
const STORAGE_KEY_SCROLL = 'news_list_scroll';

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

// ─── DOM refs (JS-6: cached queries) ──────────────────────────────────────────

const $grid = document.getElementById(CARD_GRID_ID);
const $sentinel = document.getElementById(SENTINEL_ID);
const $loading = document.getElementById(LOADING_ID);
const $empty = document.getElementById(EMPTY_ID);
const $error = document.getElementById(ERROR_ID);
const $end = document.getElementById(END_ID);
const $retry = document.getElementById(RETRY_ID);

// ─── State management (JS-2: defensive null checks) ───────────────────────────

function showState(name) {
  [$loading, $empty, $error, $end].forEach((el) => el && (el.hidden = true));
  const target = { loading: $loading, empty: $empty, error: $error, end: $end }[name];
  if (target) target.hidden = false;
  if ($sentinel) $sentinel.hidden = name !== 'none';
}

function hideAllStates() {
  [$loading, $empty, $error, $end].forEach((el) => el && (el.hidden = true));
}

// ─── Helpers (JS-2: validated input) ──────────────────────────────────────────

function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    return new Date(dateStr).toLocaleDateString('en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

/**
 * Build structured meta parts for a news article.
 * Publisher is flagged italic so the DOM builder wraps it in <em>.
 */
function buildMeta(article) {
  const parts = [];
  if (article.news_article_author) {
    parts.push({ text: article.news_article_author });
  }
  if (article.news_article_publisher) {
    parts.push({ text: article.news_article_publisher, italic: true });
  }
  if (article.news_article_date || article.created_at) {
    parts.push({ text: formatDate(article.news_article_date || article.created_at) });
  }
  return parts;
}

/**
 * Build a .news-blog-row-meta <p> from structured parts.
 * Each part: { text, italic? }. Italic parts get <em> wrapping.
 * Separator " · " is plain text nodes between parts. (JS-6: DOM, not innerHTML)
 */
function buildMetaElement(parts) {
  if (!parts || !parts.length) return null;
  const p = document.createElement('p');
  p.className = 'news-blog-row-meta';
  parts.forEach((part, i) => {
    if (i > 0) {
      p.appendChild(document.createTextNode(' \u00b7 '));
    }
    if (part.italic) {
      const em = document.createElement('em');
      em.textContent = part.text;
      p.appendChild(em);
    } else {
      p.appendChild(document.createTextNode(part.text));
    }
  });
  return p;
}

// ─── Data fetching (JS-5: async/await, centralized fetch) ─────────────────────

// Called by loadPage inside its try/catch, so a bad record shows the error
// state instead of leaving the loading state on screen. `data` is the
// { items, totalPages } envelope the API sends when page and limit are given.
function handleLoadedArticles(data) {
  const articles = data?.items ?? [];

  if (articles.length === 0) {
    // An empty page ends the list, or the print loop would request it forever.
    hasMore = false;
    if (allItems.length === 0) {
      showState('empty');
    } else {
      $sentinel && ($sentinel.hidden = true);
      showEndOfList();
    }
    return;
  }

  allItems = [...allItems, ...articles];
  renderCards(articles);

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
}

function showEndOfList() {
  showState('end');
  const total = allItems.length;
  if ($end) $end.textContent = `All ${total} article${total !== 1 ? 's' : ''} loaded`;
}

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

  const { data, error } = await getNewsArticles({
    page: currentPage,
    limit: PAGE_SIZE,
  });

  if (generation !== listGeneration) return false;

  if (error) {
    showState('error');
    showToast('Failed to load news articles', 'error');
    return false;
  }

  try {
    handleLoadedArticles(data);
    return true;
  } catch (err) {
    console.error('news-list loadPage: failed to render fetched articles', err);
    showState('error');
    showToast('Failed to load news articles', 'error');
    return false;
  }
}

// ─── Rendering (JS-6: DOM construction, no innerHTML for user data) ───────────

function renderCards(items) {
  if (!$grid) return;

  items.forEach((item) => {
    const { href, external } = resolveRowLink(item);

    const row = document.createElement('a');
    row.className = 'news-blog-row';
    row.href = href;
    if (external) {
      row.setAttribute('target', '_blank');
      row.setAttribute('rel', 'noopener noreferrer');
    }

    // Thumbnail: the registered derivative, or the stored picture itself
    // when no derivative exists (a GIF, or a picture too small to shrink).
    const thumbSrc =
      item.news_article_thumbnail_thumb_path || item.news_article_thumbnail;
    if (thumbSrc) {
      const img = document.createElement('img');
      img.className = 'news-blog-row-thumb';
      img.src = thumbSrc;
      img.alt = '';
      img.loading = 'lazy';
      img.width = 80;
      img.height = 80;
      row.appendChild(img);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'news-blog-row-thumb news-blog-row-thumb--empty';
      placeholder.setAttribute('aria-hidden', 'true');
      row.appendChild(placeholder);
    }

    const body = document.createElement('div');
    body.className = 'news-blog-row-body';

    const titleEl = document.createElement('h3');
    titleEl.className = 'news-blog-row-title';
    titleEl.textContent = item.news_article_title || 'Untitled';
    body.appendChild(titleEl);

    const metaEl = buildMetaElement(buildMeta(item));
    if (metaEl) body.appendChild(metaEl);

    row.appendChild(body);
    $grid.appendChild(row);

    // A sibling of the row, because a link cannot sit inside the row's own link.
    const archiveHref = resolveArchiveHref(item);
    if (archiveHref) {
      row.classList.add('news-blog-row--archived');
      $grid.appendChild(buildArchiveLine(archiveHref));
    }
  });
}

function buildArchiveLine(href) {
  const line = document.createElement('p');
  line.className = 'news-blog-row-archive';
  const link = document.createElement('a');
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Archived copy on the Internet Archive';
  line.appendChild(link);
  return line;
}

// ─── Infinite scroll (JS-6) ───────────────────────────────────────────────────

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

// ─── SessionStorage caching (JS-2: try/catch for quota) ───────────────────────

function cacheItems() {
  try {
    sessionStorage.setItem(
      STORAGE_KEY_ITEMS,
      JSON.stringify({ items: allItems, currentPage, hasMore }),
    );
    sessionStorage.setItem(STORAGE_KEY_SCROLL, String(window.scrollY));
  } catch { /* quota exceeded — non-critical */ }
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
    console.warn('news-list restoreFromCache: discarding unreadable cache', err);
    clearCachedItems();
    allItems = [];
    currentPage = 1;
    hasMore = true;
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

// ─── Event wiring (JS-6: delegation + teardown) ───────────────────────────────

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

// ─── Initialisation ───────────────────────────────────────────────────────────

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

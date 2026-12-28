/**
 * Debate list pages: one page of ranked challenge cards, for both the popular
 * and the academic list. `data-type` on <main> picks the API endpoint. A filter
 * choice goes back to the first page.
 *
 * @module debate
 */

import { getPopularChallenges, getAcademicChallenges } from './api.js';
import { getParams, pushState } from './utils/router.js';
import { html, raw } from './utils/templates.js';
import { delegate } from './utils/dom.js';
import { renderExcerpt } from './utils/excerpt.js';
import { bodyFromRecord } from './utils/rich-text.js';
import { createPagedList, sliceRows } from './utils/paged-list.js';

const LIST_ID = 'challenge-list';
const FILTER_CHIPS_ID = 'filter-chips';
const CLEAR_FILTERS_ID = 'clear-filters';

let activeFilters = {};
let listType = null; // 'popular' or 'academic'
// Every row of the view, which one API helper call returns whole. A filter
// change must clear it or the old rows come back.
let fullList = null;
let pagedList = null;

const $list = document.getElementById(LIST_ID);
const $chips = document.getElementById(FILTER_CHIPS_ID);
const $clearFilters = document.getElementById(CLEAR_FILTERS_ID);

// ─── Filter logic ────────────────────────────────────────────────────────────

function parseUrlFilters() {
  const params = getParams();
  const filters = {};
  const category = params.get('category');
  if (category) filters.category = category;
  return filters;
}

function syncChipUI(filters) {
  if (!$chips) return;
  const buttons = $chips.querySelectorAll('.filter-chip');
  buttons.forEach((btn) => {
    const key = btn.dataset.filter;
    const val = btn.dataset.value;
    if (key === 'all') {
      btn.classList.toggle('filter-chip--active', Object.keys(filters).length === 0);
    } else if (filters[key] === val) {
      btn.classList.add('filter-chip--active');
    } else {
      btn.classList.remove('filter-chip--active');
    }
  });
}

function applyFilters(filters) {
  activeFilters = { ...filters };
  const qs = new URLSearchParams(filters).toString();
  pushState(window.location.pathname + (qs ? '?' + qs : ''));
  syncChipUI(filters);
  fullList = null;
  pagedList.restart();
}

// ─── Data fetching ───────────────────────────────────────────────────────────

async function fetchRows(request) {
  if (!fullList) {
    const filters = activeFilters;
    const fetchFn = listType === 'academic' ? getAcademicChallenges : getPopularChallenges;
    const { data, error } = await fetchFn(filters);
    if (error) return { data: null, error };
    // A later filter choice must not be served rows fetched for this one.
    if (filters !== activeFilters) return sliceRows(data, request);
    fullList = data;
  }
  return sliceRows(fullList, request);
}

// ─── Rendering ───────────────────────────────────────────────────────────────

// Card summaries read the summary's plain-text shadow where the record
// carries one, and the document itself where it does not.
function summaryExcerpt(item) {
  const summary = bodyFromRecord(item, 'challenge_summary', ['summary']);
  if (summary.plain) return renderExcerpt(summary.plain, 300, { plain: true });
  if (!summary.value) return '';
  return renderExcerpt(summary.value, 300);
}

function renderChallengeCards(items, offset) {
  items.forEach((item, index) => {
    const rank = offset + index + 1;
    const detailUrl = listType === 'academic'
      ? `/debate/academic-challenges/${encodeURIComponent(item.slug || '')}`
      : `/debate/popular-challenges/${encodeURIComponent(item.slug || '')}`;

    const card = document.createElement('div');
    card.className = 'challenge-rank-card';

    card.innerHTML = html`
      <div class="challenge-rank-header">
        <span class="challenge-rank-number">${rank}</span>
        <div class="challenge-rank-content">
          <a class="challenge-rank-title" href="${detailUrl}">${item.title || 'Untitled'}</a>
          ${summaryExcerpt(item) ? html`<div class="challenge-rank-summary"><p>${raw(summaryExcerpt(item))}</p></div>` : ''}
        </div>
      </div>
      <div class="challenge-rank-footer">
        <span class="challenge-rank-response-count">${item.response_count || 0} response${item.response_count !== 1 ? 's' : ''}</span>
      </div>
      ${item.category ? html`<span class="badge">${item.category}</span>` : ''}
    `;

    $list.appendChild(card);
  });
}

// ─── Event wiring ────────────────────────────────────────────────────────────

function bindFilterChips() {
  if (!$chips) return;

  delegate($chips, '.filter-chip', 'click', (_e, target) => {
    const filterKey = target.dataset.filter;
    if (filterKey === 'all') {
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
  clearFiltersTeardown = delegate(document.body, `#${CLEAR_FILTERS_ID}`, 'click', () => {
    applyFilters({});
  });
}

// ─── Initialisation ──────────────────────────────────────────────────────────

function init() {
  listType = document.getElementById('main-content')?.dataset.type || 'popular';
  activeFilters = parseUrlFilters();
  syncChipUI(activeFilters);

  pagedList = createPagedList({
    fetchRows,
    draw(items, offset) {
      if (!$list) return;
      $list.replaceChildren();
      renderChallengeCards(items, offset);
    },
    failMessage: 'Failed to load challenges',
    readAddress() {
      activeFilters = parseUrlFilters();
      syncChipUI(activeFilters);
      fullList = null;
    },
  });

  bindFilterChips();
  if ($clearFilters) delegate(document.body, `#${CLEAR_FILTERS_ID}`, 'click', () => applyFilters({}));
  pagedList.show();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

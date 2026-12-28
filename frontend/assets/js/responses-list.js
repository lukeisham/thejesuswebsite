/**
 * Responses list page: one page of debate response cards. getResponses returns
 * every response, so this page slices it.
 *
 * @module responses-list
 */

import { getResponses } from "./api.js";
import { renderCard } from "./utils/templates.js";
import { createPagedList, sliceRows } from "./utils/paged-list.js";

// ─── Data ───────────────────────────────────────────────────────────────────

let allResponses = null;

async function fetchRows(request) {
  if (!allResponses) {
    const { data, error } = await getResponses();
    if (error) return { data: null, error };
    allResponses = data;
  }
  return sliceRows(allResponses, request);
}

// ─── Rendering ───────────────────────────────────────────────────────────────

function renderCards($grid, items) {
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

// ─── Initialisation ─────────────────────────────────────────────────────────

function init() {
  const $grid = document.getElementById("card-grid");
  createPagedList({
    fetchRows: fetchRows,
    draw(items) {
      if (!$grid) return;
      $grid.replaceChildren();
      renderCards($grid, items);
    },
    failMessage: "Failed to load responses",
  }).show();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

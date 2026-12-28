/**
 * Historiography list page: one page of historiography cards.
 *
 * @module historiography-list
 */

import { getHistoriography } from "./api.js";
import { renderCard } from "./utils/templates.js";
import { formatDate } from "./utils/date-format.js";
import { createPagedList } from "./utils/paged-list.js";

// ─── Rendering ───────────────────────────────────────────────────────────────

function renderCards($grid, items) {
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

// ─── Initialisation ─────────────────────────────────────────────────────────

function init() {
  const $grid = document.getElementById("card-grid");
  createPagedList({
    fetchRows: getHistoriography,
    draw(items) {
      if (!$grid) return;
      $grid.replaceChildren();
      renderCards($grid, items);
    },
    failMessage: "Failed to load historiography articles",
  }).show();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

/**
 * News list page: one page of news article rows with thumbnail, title and
 * meta (Author · Publisher · Date). Items open a safe external article URL in a
 * new tab and otherwise link to the site's own article page.
 *
 * @module news-list
 */

import { getNewsArticles } from "./api.js";
import { resolveRowLink, resolveArchiveHref } from "./news-row-link.js";
import { createPagedList } from "./utils/paged-list.js";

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

// ─── Rendering (JS-6: DOM construction, no innerHTML for user data) ───────────

function renderCards($grid, items) {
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

// ─── Initialisation ─────────────────────────────────────────────────────────

function init() {
  const $grid = document.getElementById("card-grid");
  createPagedList({
    fetchRows: getNewsArticles,
    draw(items) {
      if (!$grid) return;
      $grid.replaceChildren();
      renderCards($grid, items);
    },
    failMessage: "Failed to load news articles",
  }).show();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

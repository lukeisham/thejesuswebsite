/**
 * Blog list page: one page of blog post rows with title, date and excerpt.
 *
 * @module blog-list
 */

import { getBlogPosts } from "./api.js";
import { renderExcerpt } from "./utils/excerpt.js";
import { formatDateShort } from "./utils/date-format.js";
import { createPagedList } from "./utils/paged-list.js";

// ─── Row shape ──────────────────────────────────────────────────────────────

// The list rows carry a prefix of the blog_content_plain shadow, which is all
// renderExcerpt needs for a 150-character excerpt.
function toRow(post) {
  return {
    ...post,
    _title: post.blog_title,
    _date: post.blog_date || post.created_at,
    _excerpt: renderExcerpt(post.blog_content_plain, 150, { plain: true }),
  };
}

// ─── Rendering (JS-6: textContent for user data) ──────────────────────────────

function renderCards($grid, items) {
  items.map(toRow).forEach((item) => {
    const url = `/news-and-blog/blog/${encodeURIComponent(item.slug || '')}`;

    const row = document.createElement('a');
    row.className = 'news-blog-row';
    row.href = url;
    row.setAttribute('target', '_blank');
    row.setAttribute('rel', 'noopener noreferrer');

    // The registered derivative, or the stored picture itself when no
    // derivative exists. The hero image is the one named legacy fallback,
    // kept on this list only and only where no thumbnail is set.
    const thumbSrc =
      item.blog_thumbnail_thumb_path || item.blog_thumbnail || item.hero_image;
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
    titleEl.textContent = item._title || 'Untitled';
    body.appendChild(titleEl);

    if (item._date) {
      const meta = document.createElement('p');
      meta.className = 'news-blog-row-meta';
      meta.textContent = formatDateShort(item._date);
      body.appendChild(meta);
    }

    if (item._excerpt) {
      const excerpt = document.createElement('p');
      excerpt.className = 'news-blog-row-excerpt';
      // Safe: item._excerpt comes from renderExcerpt(), which HTML-escapes
      // author text before adding <strong>/<em> — the only tags it can
      // emit (JS-6).
      excerpt.innerHTML = item._excerpt;
      body.appendChild(excerpt);
    }

    row.appendChild(body);
    $grid.appendChild(row);
  });
}

// ─── Initialisation ─────────────────────────────────────────────────────────

function init() {
  const $grid = document.getElementById("card-grid");
  createPagedList({
    fetchRows: getBlogPosts,
    draw(items) {
      if (!$grid) return;
      $grid.replaceChildren();
      renderCards($grid, items);
    },
    failMessage: "Failed to load blog posts",
  }).show();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

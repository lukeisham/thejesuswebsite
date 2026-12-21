/**
 * News & Blog landing page: fetch the latest 5 news articles and 3 blog posts,
 * render each in a horizontal row with thumbnail, title, meta, and excerpt.
 * Section headings link to full endless-scroll pages.
 *
 * @module news-and-blog
 */

import { getBlogPosts, getNewsArticles } from './api.js';
import { showToast } from './utils/toasts.js';
import { renderExcerpt } from './utils/excerpt.js';
import { resolveRowLink } from './news-row-link.js';

// ─── DOM refs (JS-6: cached queries) ──────────────────────────────────────────

const $newsList = document.getElementById('news-list');
const $blogList = document.getElementById('blog-list');
const $loading = document.getElementById('loading-state');
const $error = document.getElementById('error-state');
const $retry = document.getElementById('retry-load');

// ─── State ────────────────────────────────────────────────────────────────────

function showLoading() {
  if ($loading) $loading.hidden = false;
  if ($error) $error.hidden = true;
}

function showError() {
  if ($loading) $loading.hidden = true;
  if ($error) $error.hidden = false;
}

function hideLoading() {
  if ($loading) $loading.hidden = true;
}

// ─── Data fetching (JS-5: async/await, centralized fetch) ─────────────────────

async function init() {
  showLoading();

  // With `limit`, both routes answer { items, ... } and not a bare array
  // (paginate() in api/models/model-helpers.js).
  const [newsResult, blogResult] = await Promise.all([
    getNewsArticles({ limit: 5 }),
    getBlogPosts({ limit: 3 }),
  ]);

  if (newsResult.error || blogResult.error) {
    showError();
    showToast('Failed to load posts', 'error');
    return;
  }

  hideLoading();

  const latestNews = newsResult.data?.items || [];
  const latestBlog = blogResult.data?.items || [];

  if (latestNews.length > 0) renderNewsRows(latestNews);
  if (latestBlog.length > 0) renderBlogRows(latestBlog);
}

// ─── Rendering ────────────────────────────────────────────────────────────────

function renderNewsRows(articles) {
  if (!$newsList) return;

  articles.forEach((article) => {
    const { href, external } = resolveRowLink(article);
    const row = buildRow({
      title: article.news_article_title,
      meta: buildNewsMeta(article),
      thumbnail:
        article.news_article_thumbnail_thumb_path ||
        article.news_article_thumbnail ||
        null,
      url: href,
    });
    if (external) {
      row.setAttribute('target', '_blank');
      row.setAttribute('rel', 'noopener noreferrer');
    }
    $newsList.appendChild(row);
  });
}

function renderBlogRows(posts) {
  if (!$blogList) return;

  posts.forEach((post) => {
    const row = buildRow({
      title: post.blog_title,
      meta: buildBlogMeta(post),
      // No hero fallback here: that legacy exception belongs to the blog
      // list alone and is not extended to this landing page.
      thumbnail:
        post.blog_thumbnail_thumb_path || post.blog_thumbnail || null,
      excerpt: renderExcerpt(post.blog_content_plain, 150, { plain: true }),
      url: `/news-and-blog/blog/${encodeURIComponent(post.slug || '')}`,
    });
    row.setAttribute('target', '_blank');
    row.setAttribute('rel', 'noopener noreferrer');
    $blogList.appendChild(row);
  });
}

// ─── Row builder ──────────────────────────────────────────────────────────────

/**
 * Build a horizontal row link element.
 * `meta` is an array of { text, italic? } objects for safe DOM construction.
 */
function buildRow({ title, meta, thumbnail, excerpt, url }) {
  const a = document.createElement('a');
  a.className = 'news-blog-row';
  a.href = url || '#';

  // Thumbnail — a null/empty thumbnail must never reach an <img src>: an
  // empty or broken src fires a real 404 request and paints the browser's
  // broken-image glyph. The branch exists so a missing thumbnail renders the
  // placeholder <div> below instead.
  if (thumbnail) {
    const img = document.createElement('img');
    img.className = 'news-blog-row-thumb';
    img.src = thumbnail;
    img.alt = '';
    img.loading = 'lazy';
    img.width = 80;
    img.height = 80;
    a.appendChild(img);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'news-blog-row-thumb news-blog-row-thumb--empty';
    placeholder.setAttribute('aria-hidden', 'true');
    a.appendChild(placeholder);
  }

  // Text body
  const body = document.createElement('div');
  body.className = 'news-blog-row-body';

  const titleEl = document.createElement('h3');
  titleEl.className = 'news-blog-row-title';
  titleEl.textContent = title || 'Untitled';
  body.appendChild(titleEl);

  if (meta && meta.length) {
    const metaEl = buildMetaElement(meta);
    body.appendChild(metaEl);
  }

  if (excerpt) {
    const excerptEl = document.createElement('p');
    excerptEl.className = 'news-blog-row-excerpt';
    // Safe: excerpt comes from renderExcerpt(), which HTML-escapes author
    // text before adding <strong>/<em> — the only tags it can emit (JS-6).
    excerptEl.innerHTML = excerpt;
    body.appendChild(excerptEl);
  }

  a.appendChild(body);
  return a;
}

/**
 * Build a .news-blog-row-meta <p> from an array of parts.
 * Each part: { text: string, italic?: boolean }.
 * Publisher parts are wrapped in <em> for italic styling.
 * Separator " · " is plain text between parts.
 */
function buildMetaElement(parts) {
  const p = document.createElement('p');
  p.className = 'news-blog-row-meta';

  parts.forEach((part, i) => {
    if (i > 0) {
      p.appendChild(document.createTextNode(' · '));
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

// ─── Meta helpers ─────────────────────────────────────────────────────────────

function buildNewsMeta(article) {
  const parts = [];
  if (article.news_article_author) {
    parts.push({ text: article.news_article_author });
  }
  if (article.news_article_publisher) {
    parts.push({ text: article.news_article_publisher, italic: true });
  }
  if (article.news_article_date) {
    parts.push({ text: formatDate(article.news_article_date) });
  }
  return parts;
}

function buildBlogMeta(post) {
  const parts = [];
  if (post.blog_date) {
    parts.push({ text: formatDate(post.blog_date) });
  } else if (post.created_at) {
    parts.push({ text: formatDate(post.created_at) });
  }
  return parts;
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

// ─── Event wiring ─────────────────────────────────────────────────────────────

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

if ($retry) {
  $retry.addEventListener('click', () => {
    if ($newsList) $newsList.innerHTML = '';
    if ($blogList) $blogList.innerHTML = '';
    init();
  });
}

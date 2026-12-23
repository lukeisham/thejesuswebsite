/**
 * Where a news row links. One resolver for every news row, so the landing page
 * and the news list send a visitor to the same place for the same article.
 *
 * Callers: `renderNewsRows` in news-and-blog.js and `renderCards` in news-list.js.
 * Both use the returned `href` for the row link and set `target` and `rel`
 * only when `external` is true. The slug page is the fallback, so a row never
 * links to `#` when the article has no safe URL.
 *
 * @module news-row-link
 */

import { safeHref } from './utils/safe-url.js';

/**
 * Choose where a row links. A stored article URL opens in a new tab only when
 * safeHref accepts it as an absolute http(s) URL; any other value (a
 * `javascript:` URL, a relative path, junk) falls back to the site's own
 * article page.
 *
 * @param {{news_article_url?: *, slug?: string}} item
 * @returns {{href: string, external: boolean}}
 */
export function resolveRowLink(item) {
  const articleUrl = safeHref(item.news_article_url);
  if (/^https?:/i.test(articleUrl)) return { href: articleUrl, external: true };
  return { href: `/news-and-blog/news/${encodeURIComponent(item.slug || '')}`, external: false };
}

/**
 * The archive copy's address, or "" when the article has none that is safe to
 * link. api/lib/news-archiving.js or the admin News page fills the field.
 *
 * @param {{news_article_archive_url?: *}} item
 * @returns {string}
 */
export function resolveArchiveHref(item) {
  const href = safeHref(item.news_article_archive_url);
  return /^https?:/i.test(href) ? href : "";
}

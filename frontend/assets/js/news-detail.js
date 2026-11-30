/**
 * News article page. Loaded by frontend/news-and-blog/news/[slug].html, whose
 * element ids it reads. The article is the raw `news_articles` row that
 * api/models/news-article.model.js sends, so a renamed column must change here.
 *
 * @module news-detail
 */

import { getNewsArticleBySlug } from "./api.js";
import { getSegment } from "./utils/router.js";
import { requireNode } from "./utils/template-nodes.js";
import { setSEO } from "./seo.js";
import { renderBadge } from "./utils/templates.js";
import { formatDate } from "./utils/format.js";
import { safeHref } from "./utils/safe-url.js";
import { showToast } from "./utils/toasts.js";

// requireNode warns for an id the template dropped; the `if ($node)` guards below
// then keep the rest of the page rendering.
const $skeleton = requireNode("skeleton-state", "news-detail");
const $error = requireNode("error-state", "news-detail");
const $content = requireNode("news-content", "news-detail");
const $title = requireNode("page-h1", "news-detail");
const $meta = requireNode("news-meta", "news-detail");
const $sourceLink = requireNode("news-source-link", "news-detail");
const $externalLink = requireNode("news-external-link", "news-detail");
const $sourceName = requireNode("news-source-name", "news-detail");
const $keywordsSection = requireNode("news-keywords", "news-detail");
const $keywordsItems = requireNode("news-keywords-items", "news-detail");

function getSlugFromUrl() {
  // The address is /news-and-blog/news/{slug}, so the slug is segment 2.
  const segment = getSegment(2);
  if (!segment) {
    showError("No news article specified.");
    return null;
  }
  return segment;
}

function showSkeleton() {
  if ($skeleton) $skeleton.hidden = false;
  if ($error) $error.hidden = true;
  if ($content) $content.hidden = true;
}

function hideSkeleton() {
  if ($skeleton) $skeleton.hidden = true;
}

function showError(message) {
  hideSkeleton();
  if ($error) {
    $error.hidden = false;
    const msg = $error.querySelector(".error-state__message");
    if (msg) msg.textContent = message;
  }
  if ($content) $content.hidden = true;
}

function showContent() {
  hideSkeleton();
  if ($error) $error.hidden = true;
  if ($content) $content.hidden = false;
}

function renderHeader(article) {
  if ($title) $title.textContent = article.news_article_title || "Untitled";

  if ($meta) {
    $meta.textContent = [
      article.news_article_publisher,
      article.news_article_author,
      formatDate(article.news_article_date, "en-GB"),
    ]
      .filter(Boolean)
      .join(" · ");
  }
}

function renderExternalLink(article) {
  const url = safeHref(article.news_article_url);
  if ($sourceLink) $sourceLink.hidden = !url;
  if (!url) return;

  if ($externalLink) $externalLink.href = url;
  if ($sourceName) $sourceName.textContent = article.news_article_publisher || url;
}

// `metadata_keywords` is one comma-separated string.
function splitKeywords(text) {
  return (text ?? "")
    .split(",")
    .map((keyword) => keyword.trim())
    .filter(Boolean);
}

function renderKeywords(article) {
  const keywords = splitKeywords(article.metadata_keywords);
  if ($keywordsSection) $keywordsSection.hidden = keywords.length === 0;
  if ($keywordsItems) {
    $keywordsItems.innerHTML = keywords.map((keyword) => renderBadge(keyword)).join("");
  }
}

function applySEO(article) {
  const headline = article.news_article_title;
  const author = article.news_article_author;
  const publisher = article.news_article_publisher;

  setSEO({
    title: headline
      ? `${headline} — News — The Jesus Website`
      : "News Article — The Jesus Website",
    description: "A curated news article from The Jesus Website.",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: headline || undefined,
      datePublished: article.news_article_date || undefined,
      url: safeHref(article.news_article_url) || undefined,
      author: author ? { "@type": "Person", name: author } : undefined,
      publisher: publisher ? { "@type": "Organization", name: publisher } : undefined,
    },
  });
}

async function init() {
  const slug = getSlugFromUrl();
  if (!slug) return;

  showSkeleton();

  const { data, error } = await getNewsArticleBySlug(slug);

  if (error) {
    // The route sends E-PERSIST-004 for a missing slug. This page has no empty
    // state, so "not found" reuses the error state, without the failure toast.
    const is404 = typeof error === "object" && error.code === "E-PERSIST-004";
    if (is404) {
      showError("News article not found.");
    } else {
      showError("Failed to load this news article.");
      showToast("Failed to load news article", "error");
    }
    return;
  }

  if (!data) {
    showError("News article not found.");
    return;
  }

  renderHeader(data);
  renderExternalLink(data);
  renderKeywords(data);
  applySEO(data);
  showContent();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

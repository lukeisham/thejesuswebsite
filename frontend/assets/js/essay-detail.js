/**
 * Essay detail page: fetch essay by slug, render journal-article format
 * with title block, abstract, keywords, body, footnotes, bibliography,
 * and schema.org/ScholarlyArticle JSON-LD.
 *
 * @module essay-detail
 */

import { getEssayBySlug } from "./api.js";
import { getSegment } from "./utils/router.js";
import { requireNode } from "./utils/template-nodes.js";
import { setSEO } from "./seo.js";
import { html, raw } from "./utils/templates.js";
import { renderBadge } from "./utils/templates.js";
import { numberFigures } from "./utils/figures.js";
import { showToast } from "./utils/toasts.js";
import { parseContentBody } from "./utils/content-markers.js";
import { linkVerseReferences } from "./utils/verse-links.js";
import { escapeHTML } from "./utils/escape-html.js";
import { footnoteListHTML } from "./utils/footnotes.js";
import { formatMlaCitation } from "./utils/mla.js";
import {
  bodyFromRecord,
  collectRichTextFootnotes,
  hydrateRichTextVideos,
} from "./utils/rich-text.js";
import { renderCreatedEditedLine } from "./utils/date-format.js";

// ─── DOM refs (cached — JS-6) ───────────────────────────────────────────────
// requireNode warns for an id the template dropped; the `if ($node)` guards below
// then keep the rest of the page rendering.

const $skeleton = requireNode("skeleton-state", "essay-detail");
const $error = requireNode("error-state", "essay-detail");
const $empty = requireNode("empty-state", "essay-detail");
const $content = requireNode("essay-content", "essay-detail");
const $h1 = requireNode("page-h1", "essay-detail");
const $breadcrumbs = requireNode("breadcrumbs", "essay-detail");

// Title block
const $titleBlock = requireNode("essay-title-block", "essay-detail");
const $title = requireNode("essay-title", "essay-detail");
const $author = requireNode("essay-author", "essay-detail");
const $authorBio = requireNode("essay-author-bio", "essay-detail");
const $date = requireNode("essay-date", "essay-detail");
const $doi = requireNode("essay-doi", "essay-detail");

// Abstract & keywords
const $abstract = requireNode("essay-abstract", "essay-detail");
const $abstractBody = requireNode("essay-abstract-body", "essay-detail");
const $keywords = requireNode("essay-keywords", "essay-detail");
const $keywordsList = requireNode("essay-keywords-list", "essay-detail");

// Body
const $body = requireNode("essay-body", "essay-detail");

// Footnotes & references
const $footnotes = requireNode("essay-footnotes", "essay-detail");
const $footnotesList = requireNode("essay-footnotes-list", "essay-detail");
const $references = requireNode("essay-references", "essay-detail");
const $referencesList = requireNode("essay-references-list", "essay-detail");

// ─── Slug extraction ─────────────────────────────────────────────────────────

function getSlugFromUrl() {
  // URL pattern: /contextual-essays/{slug}
  const segment = getSegment(1);
  if (!segment) {
    showError("No essay specified.");
    return null;
  }
  return segment;
}

// ─── State helpers ───────────────────────────────────────────────────────────

function showSkeleton() {
  if ($skeleton) $skeleton.hidden = false;
  if ($error) $error.hidden = true;
  if ($empty) $empty.hidden = true;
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
  if ($empty) $empty.hidden = true;
  if ($content) $content.hidden = true;
}

function showEmpty() {
  hideSkeleton();
  if ($error) $error.hidden = true;
  if ($empty) $empty.hidden = false;
  if ($content) $content.hidden = true;
}

function showContent() {
  hideSkeleton();
  if ($error) $error.hidden = true;
  if ($empty) $empty.hidden = true;
  if ($content) $content.hidden = false;
}

// ─── Render functions ────────────────────────────────────────────────────────

function renderBreadcrumbs(essay) {
  if (!$breadcrumbs) return;

  $breadcrumbs.innerHTML = html`
    <span class="breadcrumb-item"><a href="/">Home</a></span>
    <span class="breadcrumb-separator">/</span>
    <span class="breadcrumb-item"
      ><a href="/contextual-essays/">Contextual Essays</a></span
    >
    <span class="breadcrumb-separator">/</span>
    <span class="breadcrumb-item current">${essay.title}</span>
  `;
}

function renderTitleBlock(essay) {
  if ($title) $title.textContent = essay.title || "Untitled Essay";

  if ($author) {
    if (essay.author) {
      $author.textContent = essay.author;
    } else {
      $author.textContent = "";
    }
  }

  // Author bio (optional)
  if ($authorBio) {
    if (essay.author_bio) {
      $authorBio.textContent = essay.author_bio;
      $authorBio.hidden = false;
    } else {
      $authorBio.hidden = true;
    }
  }

  if ($date) {
    const dateStr = essay.published_at || essay.created_at;
    if (dateStr) {
      const d = new Date(dateStr);
      $date.textContent = d.toLocaleDateString("en-GB", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      $date.setAttribute("datetime", dateStr);
    } else {
      $date.textContent = "";
    }
  }

  // DOI (optional)
  if ($doi) {
    if (essay.doi) {
      $doi.textContent = `DOI: ${essay.doi}`;
      $doi.hidden = false;
    } else {
      $doi.hidden = true;
    }
  }
}

function renderAbstract(essay) {
  if (!essay.abstract) {
    if ($abstract) $abstract.hidden = true;
    return;
  }
  if ($abstract) $abstract.hidden = false;
  if ($abstractBody) {
    $abstractBody.innerHTML = linkVerseReferences(escapeHTML(essay.abstract));
  }
}

function renderKeywords(essay) {
  if (
    !essay.keywords ||
    !Array.isArray(essay.keywords) ||
    essay.keywords.length === 0
  ) {
    if ($keywords) $keywords.hidden = true;
    return;
  }
  if ($keywords) $keywords.hidden = false;
  if ($keywordsList) {
    $keywordsList.innerHTML = essay.keywords
      .map((kw) => renderBadge(kw))
      .join("");
  }
}

function renderBody(essay) {
  if (!$body) return;

  const body = bodyFromRecord(essay, "essay_content", ["body"]);
  if (!body.value) {
    $body.innerHTML = "";
    return;
  }

  const htmlContent = parseContentBody(body.value, {
    format: body.format,
    mlaSources: essay.mla_sources || [],
    identifiers: essay.identifiers || [],
    footnotes: essay.footnotes || [],
    citationStyle: "superscript",
    useMarkdown: true,
  });
  $body.innerHTML = htmlContent;

  // A document body numbers its own figures; the markdown path leaves
  // numbering to numberFigures(). Video blocks wire up either way.
  if (body.format !== "document") numberFigures($body);
  hydrateRichTextVideos($body);
}

function renderFootnotes(essay) {
  const body = bodyFromRecord(essay, "essay_content", ["body"]);
  const notes =
    body.format === "document"
      ? collectRichTextFootnotes(body.value)
      : essay.footnotes;
  if (!Array.isArray(notes) || notes.length === 0) {
    if ($footnotes) $footnotes.hidden = true;
    return;
  }
  if ($footnotes) $footnotes.hidden = false;
  if ($footnotesList) {
    // Runs after renderBody(), so the helper can find the rendered fnref ids.
    $footnotesList.innerHTML = footnoteListHTML(notes, $body);
  }
}

function renderBibliography(essay) {
  if (
    !essay.bibliography ||
    !Array.isArray(essay.bibliography) ||
    essay.bibliography.length === 0
  ) {
    if ($references) $references.hidden = true;
    return;
  }

  // Pair each citation with its row before dropping empties, so a source
  // that formats empty cannot shift later ids onto the wrong entry.
  const citations = essay.bibliography
    .map((ref) => ({ ref, citation: formatMlaCitation(ref) }))
    .filter((entry) => entry.citation);

  if (citations.length === 0) {
    if ($references) $references.hidden = true;
    return;
  }

  if ($references) $references.hidden = false;
  if ($referencesList) {
    $referencesList.innerHTML = citations
      .map(({ ref, citation }) => {
        return ref && ref.id
          ? html`<li id="mla-${ref.id}">${raw(citation)}</li>`
          : html`<li>${raw(citation)}</li>`;
      })
      .join("");
  }
}

// ─── SEO ─────────────────────────────────────────────────────────────────────

function applySEO(essay) {
  const title = essay.title
    ? `${essay.title} — Contextual Essays — The Jesus Website`
    : "Essay — The Jesus Website";

  const description = essay.abstract
    ? truncateText(essay.abstract, 160)
    : "A contextual essay from The Jesus Website.";

  setSEO({
    title,
    description,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "ScholarlyArticle",
      headline: essay.title,
      description: essay.abstract || essay.description || undefined,
      datePublished: essay.published_at || essay.created_at,
      dateModified: essay.updated_at || essay.published_at || essay.created_at,
      author: {
        "@type": "Person",
        name: essay.author || "Luke Isham",
      },
      ...(essay.keywords && essay.keywords.length > 0
        ? { keywords: essay.keywords.join(", ") }
        : {}),
    },
  });
}

// ─── Utilities ───────────────────────────────────────────────────────────────

function truncateText(text, maxLen) {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1).trimEnd() + "\u2026";
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function init() {
  const slug = getSlugFromUrl();
  if (!slug) return;

  showSkeleton();

  const { data, error } = await getEssayBySlug(slug);

  if (error) {
    const is404 =
      error === "Slug is required" ||
      (typeof error === "object" && error.code === "E-PERSIST-004");
    if (is404) {
      showEmpty();
    } else {
      showError("Failed to load this essay.");
      showToast("Failed to load essay", "error");
    }
    return;
  }

  if (!data) {
    showEmpty();
    return;
  }

  if ($h1) $h1.textContent = data.title || "Essay";

  renderBreadcrumbs(data);
  renderTitleBlock(data);
  renderAbstract(data);
  renderKeywords(data);
  renderBody(data);
  renderFootnotes(data);
  renderBibliography(data);
  renderCreatedEditedLine(data.created_at, data.updated_at);

  applySEO(data);

  // Two-column layout flag (optional)
  if (data.two_column && $body) {
    $body.classList.add("journal-body--two-column");
  }

  showContent();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

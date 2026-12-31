/**
 * Evidence detail single-page: read slug, fetch full record, render all sections.
 * It fills the ids of evidence/[slug].html from GET /api/evidence/<slug>, and
 * reads GET /api/manuscripts so manuscript names in the description link to
 * their Manuscripts page entries.
 * See setup/STYLE_GUIDE/content-patterns.md §9.19 for the picture patterns.
 *
 * @module evidence-detail
 */

import { getEvidenceBySlug, getManuscripts } from "./api.js";
import { getSegment } from "./utils/router.js";
import { requireNode } from "./utils/template-nodes.js";
import { setSEO } from "./seo.js";
import { html, raw } from "./utils/templates.js";
import { safeHref } from "./utils/safe-url.js";
import { formatDate, formatVerse } from "./utils/format.js";
import { esvPassageUrl } from "./utils/verse-links.js";
import { figureCaptionHTML, numberFigures } from "./utils/figures.js";
import { applyFigureOrientation } from "./utils/figure-orientation.js";
import { showToast } from "./utils/toasts.js";
import { formatMlaCitation } from "./utils/mla.js";
import {
  bodyFromRecord,
  extractRichTextFigures,
  getIdentifierLabel,
  identifierHref,
  hydrateRichTextVideos,
  isManuscriptIdentifier,
  manuscriptEntryHref,
  renderRichText,
  renderRichTextFigure,
  richTextPlainText,
  EXTERNAL_LINK_ICON,
} from "./utils/rich-text.js";
import { renderFootnoteSection } from "./utils/footnotes.js";
import { aiAttribute, renderAiLine } from "./utils/ai-highlight.js";

// ─── DOM refs ───────────────────────────────────────────────────────────────
// requireNode warns for an id the template dropped; the `if ($node)` guards below
// then keep the rest of the page rendering.

const $skeleton = requireNode("skeleton-state", "evidence-detail");
const $error = requireNode("error-state", "evidence-detail");
const $content = requireNode("evidence-content", "evidence-detail");
const $h1 = requireNode("page-h1", "evidence-detail");
const $breadcrumbs = requireNode("breadcrumbs", "evidence-detail");

const $title = requireNode("evidence-title", "evidence-detail");
const $verse = requireNode("evidence-verse", "evidence-detail");
const $footnotes = requireNode("evidence-footnotes", "evidence-detail");
const $footnotesList = requireNode("evidence-footnotes-list", "evidence-detail");
const $desc = requireNode("evidence-description", "evidence-detail");
const $descSection = requireNode("evidence-description-section", "evidence-detail");
const $sources = requireNode("evidence-sources", "evidence-detail");
const $sourcesSection = requireNode("evidence-sources-section", "evidence-detail");

const $picturesSection = requireNode("evidence-pictures-section", "evidence-detail");
const $pictures = requireNode("evidence-pictures", "evidence-detail");

const $dates = requireNode("evidence-dates", "evidence-detail");
const $record = requireNode("evidence-record", "evidence-detail");

const $infoRow = requireNode("evidence-info-row", "evidence-detail");
const $identifiersPanel = requireNode("evidence-identifiers-panel", "evidence-detail");

// ─── Slug extraction ─────────────────────────────────────────────────────────

function getSlugFromUrl() {
  // Segment 0 of /evidence/<slug> is "evidence".
  const segment = getSegment(1);
  if (!segment) {
    showError("No evidence item specified.");
    return null;
  }
  return segment;
}

// ─── State helpers ───────────────────────────────────────────────────────────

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

// ─── Render functions ────────────────────────────────────────────────────────

function renderBreadcrumbs(item) {
  if (!$breadcrumbs) return;

  $breadcrumbs.innerHTML = html`
    <span class="breadcrumb-item"><a href="/">Home</a></span>
    <span class="breadcrumb-separator">/</span>
    <span class="breadcrumb-item"><a href="/evidence/">Evidence</a></span>
    <span class="breadcrumb-separator">/</span>
    <span class="breadcrumb-item current">${item.title}</span>
  `;
}

function renderHero(item) {
  if ($title) $title.textContent = item.title || "Untitled";

  // Filter on the formatted text: a whitespace-only value is truthy but formats
  // to "". A record with no primary verse shows no verse block.
  const verses = (item.primary_verse ? [item.primary_verse, item.secondary_verse] : [])
    .map((verse) => formatVerse(verse))
    .filter(Boolean);

  if ($verse && verses.length > 0) {
    // The ESV tooltip listens on the document and finds these links by their
    // esv.org address (ESV guide row 2), so the page wires nothing for them.
    $verse.innerHTML = verses
      .map((verse) => html`<p><a href="${esvPassageUrl(verse)}" target="_blank" rel="noopener noreferrer">${verse}</a></p>`)
      .join("");
    $verse.hidden = false;
  } else if ($verse) {
    $verse.hidden = true;
  }
}

// Every published manuscript, page by page. A failed read leaves the names
// plain rather than holding up the record.
async function loadPublishedManuscripts() {
  const manuscripts = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await getManuscripts({ page, limit: 100 });
    if (error || !Array.isArray(data?.items)) return manuscripts;
    manuscripts.push(...data.items);
    if (page >= (data.totalPages || 0)) return manuscripts;
  }
}

function renderDescription(item, manuscripts) {
  const body = bodyFromRecord(item, "description");
  if (!body.value) {
    if ($descSection) $descSection.hidden = true;
    return;
  }
  if ($descSection) $descSection.hidden = false;
  if ($desc) {
    $desc.innerHTML = renderRichText(body.value, {
      mlaSources: item.mla_sources || [],
      identifiers: item.identifiers || [],
      citationStyle: "superscript",
      standardFigures: true,
      pictureAiUses: item.picture_ai_uses,
      manuscripts,
    });
    // The renderer numbers the description's remaining figures; extracted
    // figures are numbered in the Pictures section.
    applyFigureOrientation($desc);
    hydrateRichTextVideos($desc);
    renderFootnoteSection($footnotes, $footnotesList, body.value, $desc);
  }
}

/**
 * Fill the Pictures section with the primary picture and the description's
 * figures, and return the description with those figures removed. Exported
 * for the page test, which reads the section markup it writes.
 *
 * @param {string|object} description - Stored description document.
 * @param {string} primaryImage - Primary picture path.
 * @param {string} primaryImageAlt - Primary picture alt text.
 * @param {string} primaryImageCaption - Primary picture caption.
 * @param {{width?: number, height?: number, displayPath?: string,
 *   fullPath?: string, slug?: string}} [primarySize] - Stored size, display
 *   copy and stored main copy.
 * @param {string} [primaryImageCredit] - Primary picture credit.
 * @returns {string|object|null} The description without its figures.
 */
export function renderPictures(description, primaryImage, primaryImageAlt, primaryImageCaption, primarySize = {}, primaryImageCredit = "", pictureAiUses = {}) {
  // The pictures section shows the record's primary picture, then the
  // description's figure nodes. The figures are removed from the
  // returned body, so renderDescription does not draw them a second time.
  if (!$picturesSection || !$pictures) return description || "";

  const extracted = extractRichTextFigures(description);
  const figures = extracted.figures;
  const cleaned = extracted.document;

  if (!primaryImage && figures.length === 0) {
    $picturesSection.hidden = true;
    return cleaned;
  }

  $picturesSection.hidden = false;

  // Alt, caption and credit are separate: none stands in for another. The
  // registry credit reaches this page as image_credit, joined from the
  // registry by the evidence read.
  const primaryCaption = figureCaptionHTML({
    caption: primaryImageCaption || "",
    credit: primaryImageCredit || "",
  });
  const { width, height, displayPath, fullPath, slug } = primarySize;
  const hasSize = Boolean(width && height);
  if (primaryImage && !hasSize) {
    console.warn(`evidence-detail: no stored picture size for "${slug}", reserving 720x480.`);
  }
  // 720w repeats DISPLAY_COPY_WIDTH in api/lib/image-display-copy.js. `sizes`
  // mirrors the figure box in figures.css: on desktop the picture fits 720 by
  // 480 and is never enlarged, so a portrait is narrower than the column; below
  // 768px it is the viewport minus the page padding. api/services/page-generator.js preloads this
  // picture with the same srcset and sizes; if they differ, the browser can
  // download two files. A null display copy is normal (a GIF, or a picture
  // no wider than the display width): the primary file serves alone.
  const shownWidth = hasSize
    ? Math.min(720, width, Math.round((480 * width) / height))
    : 720;
  const srcset =
    displayPath && hasSize
      ? ` srcset="${html`${displayPath}`} 720w, ${html`${primaryImage}`} ${Number(width)}w" sizes="(max-width: 767px) calc(100vw - 32px), ${shownWidth}px"`
      : "";
  // The primary picture is the likely LCP element, so it loads eagerly; the
  // extracted figure pictures below stay lazy.
  // The link is the way to the full-size copy: the tag shows an AVIF or 720px
  // copy, which is also what a right click would save.
  const primaryImg = primaryImage
    ? `<img src="${html`${primaryImage}`}"${srcset} alt="${html`${primaryImageAlt || ""}`}" fetchpriority="high"${hasSize ? " data-stored-size" : ""} width="${hasSize ? Number(width) : 720}" height="${hasSize ? Number(height) : 480}" />`
    : "";
  const primaryHTML = primaryImage
    ? `<figure class="figure-standard"${aiAttribute(pictureAiUses[fullPath || primaryImage])}>
        <a class="figure-full" href="${html`${fullPath || primaryImage}`}" title="Open the full-size picture">${primaryImg}</a>
        ${primaryCaption}
      </figure>`
    : "";

  // Each figure node carries its own alt, caption and credit; the
  // Pictures section numbers it with the primary picture.
  const itemsHTML = figures
    .map((fig) => renderRichTextFigure(fig, { standardFigures: true, pictureAiUses }))
    .join("");

  $pictures.innerHTML = primaryHTML + itemsHTML;
  numberFigures($pictures);
  applyFigureOrientation($pictures);

  return cleaned;
}

function renderDates(item) {
  if (!$dates) return;
  const created = item.created_at ? formatDate(item.created_at) : null;
  const modified =
    item.updated_at && item.updated_at !== item.created_at
      ? formatDate(item.updated_at)
      : null;

  if (!created) {
    $dates.hidden = true;
    return;
  }

  const parts = [html`Created ${created}`];
  if (modified) {
    parts.push(html` · Modified ${modified}`);
  }
  $dates.innerHTML = parts.join("");
}

/**
 * The line a reader cites. It has its own element because renderDates() hides
 * the dates line for a record with no created date. Exported for the page test.
 *
 * @param {{id?: number, purl?: string}} item - The public evidence detail.
 *   `purl` comes from api/lib/evidence-purl.js. A cached API answer can lack it,
 *   and then the line stays hidden.
 * @returns {void}
 */
export function renderRecordNumber(item) {
  if (!$record) return;
  $record.hidden = !item.purl;
  if (!item.purl) return;
  $record.innerHTML = String(html`Record number: ${item.id}, PURL: <a href="${safeHref(item.purl)}">${item.purl}</a>`);
}

function renderSources(mlaSources) {
  if (!mlaSources || mlaSources.length === 0) {
    if ($sourcesSection) $sourcesSection.hidden = true;
    return;
  }

  if ($sourcesSection) $sourcesSection.hidden = false;

  const itemsHTML = mlaSources
    .map((src) => {
      const citation = formatMlaCitation(src);
      if (!citation) return "";
      return src && src.id
        ? html`<li class="source-list__item" id="mla-${src.id}">${raw(citation)}</li>`
        : html`<li class="source-list__item">${raw(citation)}</li>`;
    })
    .filter(Boolean)
    .join("");

  if ($sources) $sources.innerHTML = itemsHTML;
}

/**
 * Build a single `<li>` for the identifiers panel. A manuscript links
 * same-tab to its Manuscripts page entry (a draft stays unlinked); any
 * other identifier links out with an external-link icon when identifierHref
 * gives an address. The label, link and manuscript rule come from rich-text.js,
 * so the panel and inline badges cannot drift.
 *
 * @param {object} identifier
 * @returns {object} SafeString `<li>`, or "" when there is no label.
 */
export function buildIdentifierItem(identifier) {
  const label = getIdentifierLabel(identifier);
  if (!label) return "";

  const badge = html`<span class="inline-identifier">${label}</span>`;

  let content = badge;
  if (isManuscriptIdentifier(identifier)) {
    const entryHref = manuscriptEntryHref(identifier);
    if (entryHref) {
      content = html`<a
        href="${entryHref}"
        class="identifier-link"
        aria-label="${`${label} — manuscript entry on the Manuscripts page`}"
        >${badge}</a
      >`;
    }
  } else {
    const href = identifierHref(identifier);
    if (href) {
      content = html`<a
        href="${href}"
        target="_blank"
        rel="noopener noreferrer"
        class="identifier-link"
        >${badge}${raw(EXTERNAL_LINK_ICON)}</a
      >`;
    }
  }

  return html`<li class="info-panel__item">${content}</li>`;
}

function renderIdentifiersPanel(identifiers) {
  if (!$infoRow || !$identifiersPanel) return;

  const items = (identifiers || [])
    .map(buildIdentifierItem)
    .filter(Boolean);

  if (items.length === 0) {
    $infoRow.hidden = true;
    return;
  }

  $identifiersPanel.innerHTML = items.join("");
  $infoRow.hidden = false;
}

// ─── SEO ─────────────────────────────────────────────────────────────────────

function applySEO(item) {
  const title = item.title
    ? `${item.title} — Evidence — The Jesus Website`
    : "Evidence Detail — The Jesus Website";

  const body = bodyFromRecord(item, "description");
  const plain = richTextPlainText(body.value, { footnotes: false });
  const description = plain
    ? truncateText(plain, 160)
    : "Historical evidence for Jesus of Nazareth.";

  setSEO({
    title,
    description,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      name: item.title,
      description: plain || undefined,
      dateCreated: item.created_at,
      dateModified: item.updated_at || item.created_at,
      identifier: item.purl,
      author: {
        "@type": "Person",
        name: "Luke Isham",
      },
    },
  });
}

// ─── Utilities ───────────────────────────────────────────────────────────────

function truncateText(text, maxLen) {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1).trimEnd() + "…";
}

// ─── Main ────────────────────────────────────────────────────────────────────

// A generated page arrives with the record's text already in the article
// (api/services/page-generator.js marks it data-prerendered). That text stays
// on screen while the read runs and after a failed read; each render function
// below replaces its element's content, so nothing shows twice.
function isPrerendered() {
  return Boolean($content && "prerendered" in $content.dataset);
}

async function init() {
  const slug = getSlugFromUrl();
  if (!slug) return;

  const prerendered = isPrerendered();
  if (!prerendered) showSkeleton();

  const [{ data, error }, manuscripts] = await Promise.all([
    getEvidenceBySlug(slug),
    loadPublishedManuscripts(),
  ]);

  const is404 =
    Boolean(error) &&
    (error === "Slug is required" ||
      (typeof error === "object" && error.code === "E-PERSIST-004"));

  // A failed read keeps the pre-rendered text; a record that is gone does not.
  if (error && !is404 && prerendered) {
    showToast("Failed to load evidence", "error");
    return;
  }

  if (error) {
    if (error === "Slug is required") {
      showError("No evidence item specified.");
    } else if (is404) {
      showError("Evidence item not found.");
    } else {
      showError("Failed to load this evidence item.");
      showToast("Failed to load evidence", "error");
    }
    return;
  }

  if (!data) {
    showError("Evidence item not found.");
    return;
  }

  if ($h1) $h1.textContent = data.title || "Evidence Detail";

  renderBreadcrumbs(data);
  renderHero(data);
  const cleanDescription = renderPictures(
    data.description,
    // The AVIF copies, when the server has them. api/services/page-generator.js
    // preloads by the same rule.
    data.image_avif_path || data.image,
    data.image_alt,
    data.image_caption,
    {
      width: data.image_width,
      height: data.image_height,
      displayPath: data.image_display_avif_path || data.image_display_path,
      fullPath: data.image,
      slug: data.slug,
    },
    data.image_credit || "",
    data.picture_ai_uses || {},
  );
  renderDescription({ ...data, description: cleanDescription }, manuscripts);
  renderSources(data.mla_sources);
  renderDates(data);
  renderRecordNumber(data);
  renderAiLine($content, {
    uses: data.ai_uses,
    parts: data.ai_parts,
    partElements: { sources: $sourcesSection },
    proofread: [$title, $desc],
    before: $dates,
  });
  renderIdentifiersPanel(data.identifiers);

  applySEO(data);

  showContent();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

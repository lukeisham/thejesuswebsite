/**
 * Evidence detail single-page: read slug, fetch full record, render all sections.
 * It fills the ids of evidence/[slug].html from GET /api/evidence/<slug>.
 * See setup/STYLE_GUIDE/content-patterns.md §9.19 for the picture patterns.
 *
 * @module evidence-detail
 */

import { getEvidenceBySlug } from "./api.js";
import { enhanceEsvVerses } from "./esv_verse.js";
import { getSegment } from "./utils/router.js";
import { requireNode } from "./utils/template-nodes.js";
import { setSEO } from "./seo.js";
import { html, raw } from "./utils/templates.js";
import { safeHref } from "./utils/safe-url.js";
import { formatDate, formatVerse } from "./utils/format.js";
import { esvPassageUrl } from "./utils/verse-links.js";
import {
  figureAltText,
  figureCaptionHTML,
  numberFigures,
} from "./utils/figures.js";
import { applyFigureOrientation } from "./utils/figure-orientation.js";
import { showToast } from "./utils/toasts.js";
import { formatMlaCitation } from "./utils/mla.js";
import {
  parseContentBody,
  getIdentifierLabel,
  isManuscriptIdentifier,
  manuscriptEntryHref,
  EXTERNAL_LINK_ICON,
} from "./utils/content-markers.js";
import {
  FIGURE_SHORTCODE_PATTERN,
  figureTagSize,
  parseFigureShortcodes,
} from "./utils/figure-shortcodes.js";
import {
  bodyFromRecord,
  extractRichTextFigures,
  hydrateRichTextVideos,
  renderRichTextFigure,
  richTextPlainText,
} from "./utils/rich-text.js";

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
const $desc = requireNode("evidence-description", "evidence-detail");
const $descSection = requireNode("evidence-description-section", "evidence-detail");
const $sources = requireNode("evidence-sources", "evidence-detail");
const $sourcesSection = requireNode("evidence-sources-section", "evidence-detail");

const $picturesSection = requireNode("evidence-pictures-section", "evidence-detail");
const $pictures = requireNode("evidence-pictures", "evidence-detail");

const $dates = requireNode("evidence-dates", "evidence-detail");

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
  // to "", and an empty data-esv-ref element has no fallback if the ESV fetch fails.
  // A record with no primary verse shows no verse block.
  const verses = (item.primary_verse ? [item.primary_verse, item.secondary_verse] : [])
    .map((verse) => formatVerse(verse))
    .filter(Boolean);

  if ($verse && verses.length > 0) {
    // The reference link sits after the data-esv-ref element, which the verse
    // script replaces with the passage text (ESV guide row 2).
    $verse.innerHTML = verses
      .map((verse) => html`<p data-esv-ref="${verse}">${verse}</p>
        <p><a href="${esvPassageUrl(verse)}" target="_blank" rel="noopener noreferrer">${verse}</a></p>`)
      .join("");
    $verse.hidden = false;
    enhanceEsvVerses($verse);
  } else if ($verse) {
    $verse.hidden = true;
  }
}

function renderDescription(item) {
  const body = bodyFromRecord(item, "description");
  if (!body.value) {
    if ($descSection) $descSection.hidden = true;
    return;
  }
  if ($descSection) $descSection.hidden = false;
  if ($desc) {
    $desc.innerHTML = parseContentBody(body.value, {
      format: body.format,
      mlaSources: item.mla_sources || [],
      identifiers: item.identifiers || [],
      citationStyle: "superscript",
      standardFigures: true,
    });
    // A document body numbers its own remaining figures; extracted
    // figures are numbered in the Pictures section either way.
    if (body.format !== "document") numberFigures($desc);
    applyFigureOrientation($desc);
    hydrateRichTextVideos($desc);
  }
}

/**
 * Fill the Pictures section with the primary picture and the description's
 * figures, and return the description with those figures removed. Exported
 * for the page test, which reads the section markup it writes.
 *
 * @param {string|object} description - Stored description body.
 * @param {string} primaryImage - Primary picture path.
 * @param {string} primaryImageAlt - Primary picture alt text.
 * @param {string} primaryImageCaption - Primary picture caption.
 * @param {{width?: number, height?: number, displayPath?: string,
 *   slug?: string}} [primarySize] - Stored size and display copy.
 * @param {string|null} [format] - Declared body format.
 * @param {string} [primaryImageCredit] - Primary picture credit.
 * @returns {string|object} The description without its figures.
 */
export function renderPictures(description, primaryImage, primaryImageAlt, primaryImageCaption, primarySize = {}, format = null, primaryImageCredit = "") {
  // The pictures section shows the record's primary picture, then the
  // description's figures — [figure] shortcodes in a markdown/plain body,
  // figure nodes in a document body. The figures are removed from the
  // returned body, so renderDescription does not draw them a second time.
  if (!$picturesSection || !$pictures) return description || "";

  const isDocument = format === "document";
  const extracted = isDocument
    ? extractRichTextFigures(description)
    : { figures: parseFigureShortcodes(description || ""), document: null };
  const figures = extracted.figures;
  let cleaned = isDocument ? extracted.document : description || "";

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
  const { width, height, displayPath, slug } = primarySize;
  const hasSize = Boolean(width && height);
  if (primaryImage && !hasSize) {
    console.warn(`evidence-detail: no stored picture size for "${slug}", reserving 720x480.`);
  }
  // 720w repeats DISPLAY_COPY_WIDTH in api/lib/image-display-copy.js. `sizes`
  // mirrors the figure box in figures.css: 720px on desktop, the viewport minus
  // the page padding below 768px. api/services/page-generator.js preloads this
  // picture with the same srcset and sizes; if they differ, the browser can
  // download two files. A null display copy is normal (a GIF, or a picture
  // no wider than the display width): the primary file serves alone.
  const srcset =
    displayPath && hasSize
      ? ` srcset="${html`${displayPath}`} 720w, ${html`${primaryImage}`} ${Number(width)}w" sizes="(max-width: 767px) calc(100vw - 32px), 720px"`
      : "";
  // The primary picture is the likely LCP element, so it loads eagerly; inline
  // [figure] pictures below stay lazy.
  const primaryHTML = primaryImage
    ? `<figure class="figure-standard">
        <img src="${html`${primaryImage}`}"${srcset} alt="${html`${primaryImageAlt || ""}`}" fetchpriority="high"${hasSize ? " data-stored-size" : ""} width="${hasSize ? Number(width) : 720}" height="${hasSize ? Number(height) : 480}" />
        ${primaryCaption}
      </figure>`
    : "";

  const itemsHTML = figures
    .map((fig) => {
      if (isDocument) {
        // The figure node carries its own alt, caption and credit; the
        // Pictures section numbers it with the primary picture.
        return renderRichTextFigure(fig, { standardFigures: true });
      }
      // A stored alt wins, including an explicitly blank one; only an old
      // shortcode with no alt attribute falls back to its caption.
      const alt = figureAltText(fig);
      const figClass =
        fig.align === "left"
          ? "figure-align-left"
          : fig.align === "right"
            ? "figure-align-right"
            : "figure-standard";
      const size = figureTagSize(fig.width, fig.height, figClass === "figure-standard");
      return `<figure class="${figClass}">
        <img src="${html`${fig.src}`}" alt="${html`${alt}`}" loading="lazy"${size.stored ? " data-stored-size" : ""} width="${size.width}" height="${size.height}" />
        ${figureCaptionHTML({ caption: fig.caption, credit: fig.credit })}
      </figure>`;
    })
    .join("");

  $pictures.innerHTML = primaryHTML + itemsHTML;
  numberFigures($pictures);
  applyFigureOrientation($pictures);

  if (!isDocument) {
    cleaned = cleaned
      .replace(FIGURE_SHORTCODE_PATTERN(), "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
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
 * other identifier links out with an external-link icon when it has an
 * external_url. The label and manuscript rule come from content-markers.js,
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
    const href = safeHref(identifier.external_url);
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
  const plain =
    body.plain ??
    (body.format === "document"
      ? richTextPlainText(body.value)
      : body.value);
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

async function init() {
  const slug = getSlugFromUrl();
  if (!slug) return;

  showSkeleton();

  const { data, error } = await getEvidenceBySlug(slug);

  if (error) {
    const is404 =
      error === "Slug is required" ||
      (typeof error === "object" && error.code === "E-PERSIST-004");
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
    data.image,
    data.image_alt,
    data.image_caption,
    {
      width: data.image_width,
      height: data.image_height,
      displayPath: data.image_display_path,
      slug: data.slug,
    },
    data.description_format || null,
    data.image_credit || "",
  );
  renderDescription({ ...data, description: cleanDescription });
  renderSources(data.mla_sources);
  renderDates(data);
  renderIdentifiersPanel(data.identifiers);

  applySEO(data);

  showContent();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

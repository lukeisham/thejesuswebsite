/**
 * Public page of one published collection: title, description with its videos,
 * and the linked evidence and records in the order the admin saved. A slide show
 * gives each Heading of the description, and each record, a slide of its own. The rules shared with
 * other files are in setup/ARCHITECTURE/collections.md.
 *
 * @module collection-detail
 */

import { getCollectionBySlug } from "./api.js";
import { getSegment } from "./utils/router.js";
import { requireNode } from "./utils/template-nodes.js";
import { setSEO } from "./seo.js";
import { html, raw, safeJoin } from "./utils/templates.js";
import { renderExcerpt } from "./utils/excerpt.js";
import { renderRichText } from "./utils/rich-text.js";
import { startSlides } from "./slides.js";
import { showToast } from "./utils/toasts.js";
import { embedVideos } from "./utils/video-embed.js";
import { linkVerseReferences } from "./utils/verse-links.js";
import { renderCreatedEditedLine } from "./utils/date-format.js";

const EXCERPT_LENGTH = 200;
const SEO_DESCRIPTION_LENGTH = 160;

const $skeleton = requireNode("skeleton-state", "collection-detail");
const $error = requireNode("error-state", "collection-detail");
const $empty = requireNode("empty-state", "collection-detail");
const $content = requireNode("collection-content", "collection-detail");
const $breadcrumbs = requireNode("breadcrumbs", "collection-detail");
const $title = requireNode("page-h1", "collection-detail");
const $description = requireNode("collection-description", "collection-detail");
const $evidence = requireNode("collection-evidence", "collection-detail");
const $evidenceList = requireNode("collection-evidence-list", "collection-detail");
const $slides = requireNode("collection-slides", "collection-detail");
const $controls = requireNode("slide-controls", "collection-detail");
const $previous = requireNode("previous-slide", "collection-detail");
const $next = requireNode("next-slide", "collection-detail");
const $position = requireNode("slide-position", "collection-detail");
const $records = [
  ["witnesses", "witnesses"], ["apologetics", "apologetics"], ["world-events", "world_events"],
].map(([folder, key]) => ({
  folder,
  key,
  section: requireNode(`collection-${folder}`, "collection-detail"),
  list: requireNode(`collection-${folder}-list`, "collection-detail"),
}));

/** Show one of the page states and hide the other three. */
function showState($state) {
  for (const $node of [$skeleton, $error, $empty, $content]) {
    if ($node) $node.hidden = $node !== $state;
  }
}

function showError(message) {
  const $message = $error?.querySelector(".error-state__message");
  if ($message) $message.textContent = message;
  showState($error);
}

function renderBreadcrumbs(collection) {
  if (!$breadcrumbs) return;
  $breadcrumbs.innerHTML = html`
    <span class="breadcrumb-item"><a href="/">Home</a></span>
    <span class="breadcrumb-separator">/</span>
    <span class="breadcrumb-item"><a href="/collections/">Collections</a></span>
    <span class="breadcrumb-separator">/</span>
    <span class="breadcrumb-item current">${collection.title}</span>
  `;
}

// The renderer escapes the document (JS-6), and its verse references are then
// linked (ESV guide row 10).
function documentHtml(blocks) {
  return linkVerseReferences(renderRichText({ version: 1, blocks }));
}

function descriptionBlocks(description) {
  try {
    return description ? JSON.parse(description).blocks : [];
  } catch (error) {
    console.warn("collection-detail: the description is not a document", error);
    return [];
  }
}

function renderDescription(blocks) {
  if (!$description) return;
  $description.innerHTML = documentHtml(blocks);
  // Works on the finished paragraphs, so it has to follow the write above.
  embedVideos($description);
}

function evidenceItem(record) {
  // An evidence description is a document; its plain-text shadow is the
  // excerpt source where the record carries one. renderExcerpt escapes
  // the text itself, so raw() keeps it from a second escape.
  const excerpt = record.description_plain
    ? renderExcerpt(record.description_plain, EXCERPT_LENGTH, { plain: true })
    : renderExcerpt(record.description, EXCERPT_LENGTH);
  return html`<li class="collection-evidence__item">
    <a href="/evidence/${encodeURIComponent(record.slug)}">${record.title}</a>
    ${excerpt ? html`<p>${raw(excerpt)}</p>` : ""}
  </li>`;
}

function renderEvidence(records) {
  if (!$evidence || !$evidenceList) return;
  $evidence.hidden = records.length === 0;
  $evidenceList.innerHTML = safeJoin(records.map(evidenceItem));
}

/** The blocks before the first Heading, then one group for each Heading. */
function slideGroups(blocks) {
  const groups = [[]];
  for (const block of blocks) {
    // Level 2 is the editor's Subheading, which stays on its slide.
    if (block.type === "heading" && block.level !== 2 && groups.at(-1).length) groups.push([]);
    groups.at(-1).push(block);
  }
  return groups.filter((group) => group.length);
}

function slide(rendered) {
  const article = document.createElement("article");
  article.className = "slide slide--text";
  article.innerHTML = rendered;
  return article;
}

/** The records become slides in place of their lists. */
function renderSlideShow(collection, blocks) {
  const slides = [
    ...slideGroups(blocks).map((group) => slide(documentHtml(group))),
    ...(collection.evidence ?? []).map((record) => slide(html`<ul class="slide__records">${raw(evidenceItem(record))}</ul>`)),
    ...$records.flatMap(({ folder, key }) =>
      (collection[key] ?? []).map((record) => slide(html`<ul class="slide__records">${raw(recordItem(folder, record))}</ul>`)),
    ),
  ];
  if (!$slides || !slides.length) return;
  $slides.replaceChildren(...slides);
  embedVideos($slides);
  $description.hidden = true;
  startSlides({ slides, previous: $previous, next: $next, position: $position });
  $slides.hidden = false;
  $controls.hidden = false;
}

// One list each for witnesses, apologetics and world events: the section of
// [slug].html, and the response key of GET /collections/:slug.
function recordItem(folder, record) {
  const facts = [record.author ?? record.location, record.date_label].filter(Boolean).join(" · ");
  return html`<li class="collection-records__item">
    <a href="/resources/${folder}/${encodeURIComponent(record.slug)}">${record.title}</a>
    ${facts ? html`<p>${facts}</p>` : ""}
  </li>`;
}

function renderRecords(collection) {
  for (const { folder, section, list, key } of $records) {
    if (!section || !list) continue;
    const records = collection[key] ?? [];
    section.hidden = records.length === 0;
    list.innerHTML = safeJoin(records.map((record) => recordItem(folder, record)));
  }
}

function applySEO(collection) {
  const title = `${collection.title} — Collections — The Jesus Website`;
  // The first paragraph of the plain words that is not a [video] line.
  const firstParagraph =
    (collection.description_plain ?? "").split("\n").find((line) => line.trim() && !line.trim().startsWith("[video")) ?? "";
  const description =
    firstParagraph.replace(/\s+/g, " ").slice(0, SEO_DESCRIPTION_LENGTH) ||
    "A collection of evidence from The Jesus Website.";

  setSEO({
    title,
    description,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      headline: collection.title,
      description,
      datePublished: collection.created_at,
      dateModified: collection.updated_at,
    },
  });
}

async function init() {
  // URL pattern: /collections/{slug}
  const segment = getSegment(1);
  if (!segment) {
    showError("No collection specified.");
    return;
  }

  showState($skeleton);

  const { data, error } = await getCollectionBySlug(segment);

  if (error) {
    if (error.code === "E-PERSIST-004") {
      showState($empty);
    } else {
      showError("Failed to load this collection.");
      showToast("Failed to load collection", "error");
    }
    return;
  }

  if (!data) {
    showState($empty);
    return;
  }

  try {
    renderBreadcrumbs(data);
    if ($title) $title.textContent = data.title;
    const blocks = descriptionBlocks(data.description);
    if (data.kind === "slideshow") {
      renderSlideShow(data, blocks);
    } else {
      renderDescription(blocks);
      renderEvidence(data.evidence ?? []);
      renderRecords(data);
    }
    renderCreatedEditedLine(data.created_at, data.updated_at);
    applySEO(data);
    showState($content);
  } catch (err) {
    console.error(`collection-detail init: failed to render "${segment}"`, err);
    showError("Failed to display this collection.");
    showToast("Failed to display collection", "error");
  }
}

// A module script runs after the document is parsed, so the nodes above exist.
init();

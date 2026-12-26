/**
 * Public page of one published collection: title, description with its videos,
 * and the linked evidence and records in the order the admin saved. The rules shared with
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
import { showToast } from "./utils/toasts.js";
import { embedVideos } from "./utils/video-embed.js";
import { linkVerseReferences } from "./utils/verse-links.js";
import { escapeHTML } from "./utils/escape-html.js";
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

// Collections stay plain-with-video (outside the document scope): the
// description is plain text, a blank line starts a paragraph. Each block is
// escaped before it is written, so nothing in it is parsed as HTML (JS-6),
// and its verse references are then linked (ESV guide row 10).
function renderDescription(description) {
  if (!$description) return;
  const blocks = (description ?? "").split(/\n\s*\n/).map((block) => block.trim());
  const paragraphs = blocks.filter(Boolean).map((block) => {
    const paragraph = document.createElement("p");
    paragraph.innerHTML = linkVerseReferences(escapeHTML(block));
    return paragraph;
  });
  $description.replaceChildren(...paragraphs);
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

// One list each for witnesses, apologetics and world events: the section of
// [slug].html, and the response key of GET /collections/:slug.
function recordItem(folder, record) {
  const code = record.witness_code ?? record.code;
  const facts = [record.author ?? record.location, record.date_label].filter(Boolean).join(" · ");
  return html`<li class="collection-records__item">
    <a href="/resources/${folder}/${encodeURIComponent(record.slug)}">${record.title}</a>
    <p>${facts ? `${code} · ${facts}` : code}</p>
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
  // Read from the page, after embedVideos took the [video] paragraphs out, so
  // no shortcode reaches the description.
  const firstParagraph = $description?.querySelector(":scope > p")?.textContent ?? "";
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
    renderDescription(data.description);
    renderEvidence(data.evidence ?? []);
    renderRecords(data);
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

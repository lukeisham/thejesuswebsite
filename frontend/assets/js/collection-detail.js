/**
 * Public page of one published collection: title, introduction with its videos,
 * then the items in the order the admin saved. A slide show keeps the
 * introduction above and gives each item a slide of its own. The rules shared
 * with other files are in setup/ARCHITECTURE/collections.md.
 *
 * @module collection-detail
 */

import { getCollectionBySlug, getResources } from "./api.js";
import { getSegment } from "./utils/router.js";
import { requireNode } from "./utils/template-nodes.js";
import { setSEO } from "./seo.js";
import { html } from "./utils/templates.js";
import { startSlides } from "./slides.js";
import { showToast } from "./utils/toasts.js";
import { embedVideos } from "./utils/video-embed.js";
import { renderCreatedEditedLine } from "./utils/date-format.js";
import { documentHtml, listRecords, liveListHtml, pictureSlideHtml, recordListHtml } from "./collection-item-render.js";
import { richTextPlainText } from "./utils/rich-text.js";

const SEO_DESCRIPTION_LENGTH = 160;
// Typed in the introduction where the number of rows of the first live list goes.
const COUNT_TOKEN = "{count}";

const $skeleton = requireNode("skeleton-state", "collection-detail");
const $error = requireNode("error-state", "collection-detail");
const $empty = requireNode("empty-state", "collection-detail");
const $content = requireNode("collection-content", "collection-detail");
const $breadcrumbs = requireNode("breadcrumbs", "collection-detail");
const $title = requireNode("page-h1", "collection-detail");
const $description = requireNode("collection-description", "collection-detail");
const $items = requireNode("collection-items", "collection-detail");
const $download = requireNode("collection-download", "collection-detail");
const $slides = requireNode("collection-slides", "collection-detail");
const $controls = requireNode("slide-controls", "collection-detail");
const $previous = requireNode("previous-slide", "collection-detail");
const $next = requireNode("next-slide", "collection-detail");
const $position = requireNode("slide-position", "collection-detail");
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

function descriptionBlocks(description) {
  try {
    return description ? JSON.parse(description).blocks : [];
  } catch (error) {
    console.warn("collection-detail: the description is not a document", error);
    return [];
  }
}

/** The rows of each live list in the items, by list key. */
async function loadLists(items) {
  const keys = [...new Set(items.filter((item) => item.kind === "list").map((item) => item.list_key))];
  const loaded = await Promise.all(
    keys.map(async (key) => {
      const { data, error } = await getResources({ list_key: key });
      if (error) {
        console.warn(`collection-detail: the ${key} list did not load`, error);
        showToast("Failed to load part of this collection", "error");
      }
      return [key, error ? [] : data];
    }),
  );
  return new Map(loaded);
}

function renderDescription(blocks, items, lists) {
  if (!$description) return;
  const first = items.find((item) => item.kind === "list");
  const count = first ? String(listRecords(lists.get(first.list_key)).length || "") : "";
  $description.innerHTML = documentHtml(blocks).replaceAll(COUNT_TOKEN, count && `${count} `);
  // Works on the finished paragraphs, so it has to follow the write above.
  embedVideos($description);
}

// One record item, a run of them, or one item of another kind, as HTML.
function itemHtml(group, lists) {
  const [item] = group;
  if (item.kind === "record") return recordListHtml(group);
  if (item.kind === "text") return documentHtml(item.body?.blocks ?? []);
  if (item.kind === "list") return liveListHtml(item.list_key, lists.get(item.list_key));
  return pictureSlideHtml(item);
}

function element(tag, className, rendered) {
  const node = document.createElement(tag);
  node.className = className;
  node.innerHTML = rendered;
  return node;
}

function renderPage(items, lists) {
  if (!$items) return;
  const groups = [];
  for (const item of items) {
    if (item.kind === "record" && groups.at(-1)?.[0].kind === "record") groups.at(-1).push(item);
    else groups.push([item]);
  }
  $items.replaceChildren(
    ...groups.map((group) => {
      const picture = group[0].kind === "slide";
      return element(picture ? "article" : "div", picture ? "slide" : "collection__item", itemHtml(group, lists));
    }),
  );
  embedVideos($items);
}

function renderSlideShow(items, lists) {
  const slides = items.map((item) =>
    element("article", item.kind === "slide" ? "slide" : "slide slide--text", itemHtml([item], lists)),
  );
  if (!$slides || !slides.length) return;
  $slides.replaceChildren(...slides);
  embedVideos($slides);
  startSlides({ slides, previous: $previous, next: $next, position: $position });
  $slides.hidden = false;
  $controls.hidden = false;
}

// services/collection-deck-writer.js writes the file under the same rule.
function offerDownload(collection, items) {
  if (!$download) return;
  const hasDeck = collection.kind === "slideshow" && items.length > 0 && items.every((item) => item.kind === "slide");
  $download.hidden = !hasDeck;
  if (hasDeck) $download.href = `/collections/${encodeURIComponent(collection.slug)}.pptx`;
}

function applySEO(collection) {
  const title = `${collection.title} — Collections — The Jesus Website`;
  // The first paragraph of the plain words that is not a [video] line.
  const firstParagraph =
    richTextPlainText(collection.description, { footnotes: false })
      .split("\n")
      .find((line) => line.trim() && !line.trim().startsWith("[video")) ?? "";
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
  // URL pattern: /collections/{slug}.
  const segment = getSegment(1);
  if (!segment) {
    showError("No collection specified.");
    return;
  }

  showState($skeleton);

  // An older link ends in .html.
  const { data, error } = await getCollectionBySlug(segment.replace(/\.html$/, ""));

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
    const items = data.items ?? [];
    const lists = await loadLists(items);
    renderDescription(descriptionBlocks(data.description), items, lists);
    if (data.kind === "slideshow") renderSlideShow(items, lists);
    else renderPage(items, lists);
    offerDownload(data, items);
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

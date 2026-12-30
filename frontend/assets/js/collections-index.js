/**
 * Contents page of the collections: a card for each published one, with its
 * summary or, without one, the first paragraph of its introduction.
 *
 * @module collections-index
 */

import { getCollections } from "./api.js";
import { requireNode } from "./utils/template-nodes.js";
import { renderCard, safeJoin } from "./utils/templates.js";
import { richTextPlainText } from "./utils/rich-text.js";
import { showToast } from "./utils/toasts.js";

// A description can hold a [video] line, which only collection-detail.js turns
// into a player, so a card must not print it.
function firstTextParagraph(plain) {
  const paragraphs = (plain ?? "").split("\n").map((text) => text.trim());
  return paragraphs.find((text) => text && !text.startsWith("[video")) ?? "";
}

function collectionCard(collection) {
  return renderCard({
    title: collection.title,
    description: collection.summary || firstTextParagraph(richTextPlainText(collection.description, { footnotes: false }).replaceAll("{count} ", "")),
    url: `/collections/${encodeURIComponent(collection.slug)}`,
    badges: [collection.kind === "slideshow" ? "Slide show" : "Web page"],
  });
}

async function showPublished() {
  const $published = requireNode("published-collections", "collections-index");
  if (!$published) return;

  const { data, error } = await getCollections();
  if (error) {
    showToast("Failed to load some collections", "error");
    return;
  }

  $published.innerHTML = safeJoin(data.map(collectionCard));
  $published.hidden = data.length === 0;
}

showPublished();

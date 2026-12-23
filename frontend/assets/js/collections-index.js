/**
 * Contents page of the collections. The hand-written collections are cards in
 * frontend/collections/index.html; this adds the ones published in the admin.
 *
 * @module collections-index
 */

import { getCollections } from "./api.js";
import { requireNode } from "./utils/template-nodes.js";
import { renderCard, safeJoin } from "./utils/templates.js";
import { showToast } from "./utils/toasts.js";

// A description made in the admin can hold a [video] paragraph, which only
// collection-detail.js turns into a player, so a card must not print it.
function firstTextParagraph(description) {
  const paragraphs = (description ?? "").split(/\n\s*\n/).map((text) => text.trim());
  return paragraphs.find((text) => text && !text.startsWith("[video")) ?? "";
}

function collectionCard(collection) {
  return renderCard({
    title: collection.title,
    description: firstTextParagraph(collection.description),
    url: `/collections/${encodeURIComponent(collection.slug)}`,
    badges: ["Web page"],
  });
}

async function init() {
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

init();

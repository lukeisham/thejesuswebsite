/**
 * Contents page of the collections. The hand-written collections are cards in
 * frontend/collections/index.html; this adds their live counts and the
 * collections published in the admin.
 *
 * @module collections-index
 */

import { getCollections, getResources } from "./api.js";
import { namedContemporaries, prophecies } from "./collection-items.js";
import { requireNode } from "./utils/template-nodes.js";
import { renderCard, safeJoin } from "./utils/templates.js";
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
    description: firstTextParagraph(collection.description_plain),
    url: `/collections/${encodeURIComponent(collection.slug)}`,
    badges: [collection.kind === "slideshow" ? "Slide show" : "Web page"],
  });
}

// A card reads correctly without its number, so a failed count shows no toast.
async function fillCount($count, listKey, select) {
  if (!$count) return;
  const { data, error } = await getResources({ list_key: listKey });
  if (error) {
    console.warn(`collections-index: no count for the ${listKey} list`, error);
    return;
  }
  // The trailing space parts the number from the next word of the sentence.
  $count.textContent = `${select(data).length} `;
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

fillCount(requireNode("prophecies-count", "collections-index"), "ot-predictions", prophecies);
fillCount(requireNode("people-count", "collections-index"), "people", namedContemporaries);
showPublished();

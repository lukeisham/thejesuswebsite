/**
 * Loads one resource list into a hand-written collection page and shows its
 * count, loading, empty and error states. ot-prophecies.js and named-in-gospels.js
 * call it; their pages in frontend/collections/ hold the ids below.
 *
 * @module collection-list-page
 */

import { getResources } from "./api.js";
import { requireNode } from "./utils/template-nodes.js";
import { showToast } from "./utils/toasts.js";

/**
 * @param {Object} page
 * @param {string} page.name - Script name, so a warning locates the caller.
 * @param {string} page.listKey - A list key of api/models/resource.model.js.
 * @param {(rows: object[]) => object[]} page.select - The rows that the count includes.
 * @param {(rows: object[]) => string} page.render - Escaped HTML for the rows;
 *   "" shows the empty state.
 * @returns {Promise<void>}
 */
export async function startCollectionPage({ name, listKey, select, render }) {
  const $list = requireNode("collection-list", name);
  const $count = requireNode("collection-count", name);
  const $loading = requireNode("loading-state", name);
  const $empty = requireNode("empty-state", name);
  const $error = requireNode("error-state", name);
  const $retry = requireNode("retry-load", name);

  const show = ($state) => {
    for (const $node of [$list, $loading, $empty, $error]) {
      if ($node) $node.hidden = $node !== $state;
    }
  };

  async function load() {
    show($loading);
    const { data, error } = await getResources({ list_key: listKey });
    if (error) {
      show($error);
      showToast("Failed to load this collection", "error");
      return;
    }
    const rowsHtml = render(data);
    if ($list) $list.innerHTML = rowsHtml;
    // The trailing space parts the number from the next word of the sentence.
    if ($count && rowsHtml) $count.textContent = `${select(data).length} `;
    show(rowsHtml ? $list : $empty);
  }

  $retry?.addEventListener("click", load);
  await load();
}

/**
 * Print-time loading for paged lists. The footer Print button sends
 * `print:prepare` (footer.js); a list that holds only its loaded pages
 * answers it here so the printed sheet holds every entry.
 *
 * @module utils/print-whole-list
 */

/**
 * Registers a `print:prepare` listener that loads the remaining pages before
 * the browser prints. The listener passes `waitUntil` a promise that rejects
 * when a page fails, so footer.js prints nothing rather than a partial list.
 *
 * @param {{ hasMore: () => boolean, loadPage: () => Promise<boolean> }} options
 *   `hasMore` reports whether pages remain. `loadPage` loads the next page and
 *   resolves true on success or false on failure. It must make progress on each
 *   call, or the loop never ends.
 * @returns {void}
 */
export function loadWholeListOnPrint({ hasMore, loadPage }) {
  document.addEventListener("print:prepare", (event) => {
    event.detail.waitUntil(loadRemainingPages(hasMore, loadPage));
  });
}

/**
 * Loads pages until `hasMore` reports none remain.
 *
 * @param {() => boolean} hasMore - Reports whether pages remain.
 * @param {() => Promise<boolean>} loadPage - Loads the next page.
 * @returns {Promise<void>} Resolves when the list is complete; rejects on a failed page.
 */
async function loadRemainingPages(hasMore, loadPage) {
  while (hasMore()) {
    if (!(await loadPage())) {
      throw new Error("A page of the list failed to load for printing.");
    }
  }
}

/**
 * One page of a public list at a time, with links to the pages beside it. Every
 * list page script uses it (style guide §8.17), so the page size, the `page`
 * address value and the loading, empty and error states stay the same.
 *
 * The page markup supplies `loading-state`, `empty-state`, `error-state`,
 * `retry-load` and the `next-page` link. The previous-page link is added here,
 * so no list page can lack it. `components/infinite-scroll.css` styles both.
 *
 * @module utils/paged-list
 */

import { isBackForwardVisit } from "./router.js";
import { showToast } from "./toasts.js";

export const PAGE_SIZE = 25;

// The most rows one list call returns: MAX_PAGE_LIMIT in api/models/model-helpers.js.
const PRINT_BATCH = 100;

/**
 * @param {string} search - A query string such as "?page=3".
 * @returns {number} The page it names; 1 for anything that is not a page number.
 */
export function pageFromSearch(search) {
  const page = Number(new URLSearchParams(search).get("page"));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/**
 * A `fetchRows` result for a list that is already whole in the browser.
 *
 * @param {Array<*>} rows
 * @param {{page: number, limit: number}} request
 * @returns {{data: {items: Array<*>, total: number, totalPages: number}, error: null}}
 */
export function sliceRows(rows, { page, limit }) {
  return {
    data: {
      items: rows.slice((page - 1) * limit, page * limit),
      total: rows.length,
      totalPages: Math.ceil(rows.length / limit),
    },
    error: null,
  };
}

async function everyRow(fetchRows) {
  const rows = [];
  for (let page = 1, last = 1; page <= last; page++) {
    const { data, error } = await fetchRows({ page, limit: PRINT_BATCH });
    if (error) throw new Error(`A page of the list failed to load for printing: ${error}`);
    rows.push(...data.items);
    last = data.totalPages;
  }
  return rows;
}

function addressOfPage(page) {
  const url = new URL(window.location.href);
  if (page > 1) url.searchParams.set("page", page);
  else url.searchParams.delete("page");
  return url.pathname + url.search;
}

function addPreviousLink($next) {
  const $previous = document.createElement("a");
  $previous.className = "next-page previous-page";
  $previous.textContent = `Previous ${PAGE_SIZE}`;
  $previous.hidden = true;
  $next.before($previous);
  return $previous;
}

const byId = (id) => document.getElementById(id);
const scrollKey = () => `list_scroll:${window.location.pathname}${window.location.search}`;

/**
 * @param {object} options
 * @param {(request: {page: number, limit: number}) => Promise<{data: ?{items: Array<*>, total: number, totalPages: number}, error: *}>} options.fetchRows
 * @param {(items: Array<*>, offset: number, total: number) => void} options.draw
 *   Replaces what the list shows. `offset` counts the rows on earlier pages.
 * @param {string} [options.failMessage]
 * @param {() => void} [options.readAddress] - Re-reads the page's own filters
 *   from the address after Back or Forward.
 * @returns {{show: (how?: {quiet?: boolean}) => Promise<void>, restart: () => Promise<void>, goTo: (page: number) => Promise<void>}}
 *   `quiet` keeps what is on screen until the new rows arrive, and after a failure.
 */
export function createPagedList({ fetchRows, draw, failMessage = "Failed to load the list", readAddress }) {
  const $next = byId("next-page");
  const $previous = $next && addPreviousLink($next);
  let page = pageFromSearch(window.location.search);
  // Compared on popstate, which a change of the #fragment also fires.
  let shownSearch = window.location.search;
  // A response from an older page or filter choice is dropped.
  let generation = 0;
  let restoreScroll = isBackForwardVisit();

  function setState(name) {
    for (const state of ["loading", "empty", "error"]) {
      const element = byId(`${state}-state`);
      if (element) element.hidden = state !== name;
    }
  }

  async function show({ quiet = false } = {}) {
    const own = ++generation;
    if (!quiet) {
      setState("loading");
      if ($next) $next.hidden = true;
      if ($previous) $previous.hidden = true;
      draw([], 0, 0);
    }
    const { data, error } = await fetchRows({ page, limit: PAGE_SIZE });
    if (own !== generation) return;
    if (error) {
      if (quiet) return;
      setState("error");
      showToast(failMessage, "error");
      return;
    }
    // An old address can name a page that the list no longer reaches.
    if (data.items.length === 0 && data.total > 0 && page > 1) return goTo(1);

    draw(data.items, (page - 1) * PAGE_SIZE, data.total);
    setState(data.total === 0 ? "empty" : "");
    if ($next) {
      $next.hidden = page >= data.totalPages;
      $next.href = addressOfPage(page + 1);
    }
    if ($previous) {
      $previous.hidden = page <= 1 || data.total === 0;
      $previous.href = addressOfPage(page - 1);
    }
    if (restoreScroll) {
      restoreScroll = false;
      const y = Number(sessionStorage.getItem(scrollKey()));
      if (y) requestAnimationFrame(() => window.scrollTo(0, y));
    }
  }

  function goTo(next) {
    page = next;
    history.replaceState(history.state, "", addressOfPage(page));
    shownSearch = window.location.search;
    return show();
  }

  // Each link is a real address, so a new tab works; a plain click stays on the
  // page and keeps the choices of a sentence search.
  function turnOnClick($link, step) {
    $link?.addEventListener("click", (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      page += step;
      history.pushState(null, "", addressOfPage(page));
      shownSearch = window.location.search;
      window.scrollTo(0, 0);
      show();
    });
  }
  turnOnClick($next, 1);
  turnOnClick($previous, -1);

  window.addEventListener("popstate", () => {
    if (window.location.search === shownSearch) return;
    shownSearch = window.location.search;
    page = pageFromSearch(shownSearch);
    readAddress?.();
    show();
  });

  window.addEventListener("pagehide", () => {
    try {
      sessionStorage.setItem(scrollKey(), String(window.scrollY));
    } catch (err) {
      console.warn("paged-list: could not save the scroll position", err);
    }
  });

  byId("retry-load")?.addEventListener("click", () => show());

  // Printing gives the whole list, not only the page on screen. footer.js waits
  // for the promise and prints nothing when it rejects.
  let printed = false;
  document.addEventListener("print:prepare", (event) => {
    const own = generation;
    event.detail.waitUntil(
      everyRow(fetchRows).then((rows) => {
        if (own !== generation) throw new Error("The list changed while loading.");
        printed = true;
        draw(rows, 0, rows.length);
      }),
    );
  });
  window.addEventListener("afterprint", () => {
    if (printed) show({ quiet: true });
    printed = false;
  });

  return { show, goTo, restart: () => goTo(1) };
}

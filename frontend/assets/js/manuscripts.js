/**
 * Manuscripts page: the derived chronological list of published manuscript
 * identifiers, oldest to newest with undated entries last. Batches load from
 * `GET /api/manuscripts` as the reader scrolls; a `#manuscript-<id>` arrival
 * loads further batches until that entry exists, so a mention link lands on
 * its entry however deep in the list it sits. The sentence filter of
 * `resources/manuscripts.html` restarts the list with the server's filters.
 * The footer Print button (footer.js) asks for the whole list first.
 *
 * @module manuscripts
 */

import { getManuscripts } from "./api.js";
import { html, raw, safeJoin } from "./utils/templates.js";
import { safeHref } from "./utils/safe-url.js";
import { escapeHTML } from "./utils/escape-html.js";
import { linkVerseReferences } from "./utils/verse-links.js";
import { registryHref } from "./utils/rich-text.js";
import { showToast } from "./utils/toasts.js";

const PAGE_SIZE = 30;
const SCROLL_THRESHOLD = 300;

const LIST_ID = "manuscripts-list";
const LOADING_ID = "loading-state";
const EMPTY_ID = "empty-state";
const ERROR_ID = "error-state";
const END_ID = "end-of-list";
const SENTINEL_ID = "scroll-sentinel";
const RETRY_ID = "retry-load";
const NOT_FOUND_ID = "manuscript-not-found";
const COUNT_ID = "manuscripts-result-count";
const FILTER_ID = "manuscripts-filter";
const MODE_ID = "manuscripts-mode";
const TYPE_ID = "manuscripts-type";
const DATE_ID = "manuscripts-date";
const LOCATION_ID = "manuscripts-location";
const CITED_ID = "manuscripts-cited";
// Typing restarts the list only after a pause, to spare the API rate limit.
const TYPING_PAUSE_MS = 300;

// Each type has a name colour in pages/resources.css. An unknown or empty
// type takes no class, so the name keeps the ordinary title colour.
const TYPE_CLASSES = new Map([
  ["codex", " manuscript-item--codex"],
  ["dead-sea-scroll", " manuscript-item--dead-sea-scroll"],
  ["papyrus", " manuscript-item--papyrus"],
  ["commentary", " manuscript-item--commentary"],
  ["scroll", " manuscript-item--scroll"],
]);

// The library ID fields of a list item. registryHref builds each address.
const LIBRARY_LINKS = [
  ["csntm_id", "CSNTM"],
  ["dss_id", "Dead Sea Scrolls Library"],
];

// ─── Pure row building (exported for tests) ─────────────────────────────────

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * The anchor id of one entry. Mention badges link to this id, so the format
 * is a public contract shared with the mention renderer.
 *
 * @param {object} item
 * @returns {string}
 */
export function manuscriptEntryId(item) {
  return `manuscript-${item.id}`;
}

/**
 * Common name first; the technical name stands alone when there is no
 * common name.
 *
 * @param {object} item
 * @returns {string}
 */
export function manuscriptDisplayName(item) {
  return text(item.common_name) || text(item.technical_name) || "Untitled manuscript";
}

/**
 * The line under the name: the technical name when it adds to the common
 * name, then the date and location. An undated entry says so in words,
 * because colour alone must never carry the missing date.
 *
 * @param {object} item
 * @returns {string}
 */
export function formatManuscriptMeta(item) {
  const common = text(item.common_name);
  const technical = text(item.technical_name);
  const parts = [];
  if (common && technical && technical !== common) parts.push(technical);
  parts.push(text(item.date_display) || "Date unknown");
  const location = text(item.location);
  if (location) parts.push(location);
  return parts.join(" · ");
}

/**
 * The webpage links that may render, typed webpages first so a click on the
 * entry keeps opening one, then the library ID links. A typed URL must be
 * `http:`/`https:`, through the same protocol check as every other stored URL.
 *
 * @param {object} item
 * @returns {Array<{label: string, url: string}>}
 */
export function validManuscriptLinks(item) {
  const links = Array.isArray(item.links) ? item.links : [];
  const typed = links
    .map((link) => {
      const url = safeHref(link?.url);
      if (!/^https?:\/\//i.test(url)) return null;
      return { label: text(link.label) || url, url };
    })
    .filter(Boolean);
  const library = LIBRARY_LINKS.map(([field, label]) => ({ label, url: registryHref(field, item[field]) }))
    .filter((link) => link.url && !typed.some((own) => own.url === link.url));
  return [...typed, ...library];
}

/**
 * The first rendered webpage, which a click anywhere on the entry opens.
 *
 * @param {object} item
 * @returns {string} The URL, or "" when the entry has no webpage.
 */
export function primaryManuscriptUrl(item) {
  return validManuscriptLinks(item)[0]?.url || "";
}

/**
 * One entry as an `<li>` string. The primary webpage stays a real
 * keyboard-focusable labelled link; the whole-entry click is a convenience
 * layered over it, never the only path.
 *
 * @param {object} item
 * @param {number} ordinal - Chronological position, continuing across batches.
 * @returns {string}
 */
export function buildManuscriptItemHtml(item, ordinal) {
  const links = validManuscriptLinks(item);
  const primary = links[0]?.url || "";

  // Plain text: escape first, then link verses (ESV guide row 10). The entry
  // click handler below skips links, so a verse link opens only its passage.
  const descriptionHTML = text(item.description)
    ? html`<p class="resource-description manuscript-description">
        ${raw(linkVerseReferences(escapeHTML(text(item.description))))}
      </p>`
    : "";
  const linksHTML = links.length
    ? html`<p class="manuscript-links">
        ${safeJoin(
          links.map(
            (link) =>
              html`<a
                href="${link.url}"
                target="_blank"
                rel="noopener noreferrer"
                >${link.label}</a
              >`,
          ),
        )}
      </p>`
    : "";

  return String(html`<li
    id="${manuscriptEntryId(item)}"
    class="resource-item manuscript-item${primary
      ? " manuscript-item--clickable"
      : ""}${TYPE_CLASSES.get(item.type) ?? ""}"
    ${primary ? html`data-primary-url="${primary}"` : ""}
  >
    <span class="resource-ordinal">${ordinal}</span>
    <div class="resource-content">
      <div class="resource-title manuscript-name">
        <span class="manuscript-name__text">${manuscriptDisplayName(item)}</span>
      </div>
      <p class="manuscript-meta">${formatManuscriptMeta(item)}</p>
      ${descriptionHTML}${linksHTML}
    </div>
  </li>`);
}

/**
 * The manuscript id a `#manuscript-<id>` fragment names, or null for any
 * other fragment.
 *
 * @param {string} hash
 * @returns {number|null}
 */
export function parseManuscriptAnchor(hash) {
  const match = /^#manuscript-(\d+)$/.exec(hash || "");
  return match ? Number(match[1]) : null;
}

/**
 * Whether a click on an entry opens its primary webpage. Selecting text and
 * clicking a labelled webpage link keep their own behaviour; an entry with
 * no webpage is not clickable.
 *
 * @param {object} click
 * @param {string} click.primaryUrl
 * @param {boolean} click.clickedLink - The click landed on a link in the entry.
 * @param {string} [click.selectionText] - The reader's current text selection.
 * @param {number} [click.button] - Mouse button; only the primary button acts.
 * @param {boolean} [click.defaultPrevented]
 * @returns {boolean}
 */
export function shouldOpenPrimaryWebpage({
  primaryUrl,
  clickedLink,
  selectionText = "",
  button = 0,
  defaultPrevented = false,
}) {
  if (!primaryUrl || clickedLink || defaultPrevented || button !== 0) {
    return false;
  }
  return !selectionText.trim();
}

/**
 * The query values of GET /manuscripts for the sentence filter's choice. Only
 * the control the chosen mode shows counts, and an empty one filters nothing.
 *
 * @param {object} choice
 * @param {"all"|"type"|"date"|"location"|"cited"} choice.mode
 * @param {string} [choice.type]
 * @param {string} [choice.years] - "from,to" signed years of a date option.
 * @param {string} [choice.location]
 * @param {string} [choice.minCitations]
 * @returns {Record<string, string>}
 */
export function manuscriptFilterParams({ mode, type, years, location, minCitations }) {
  if (mode === "type" && text(type)) return { type: text(type) };
  if (mode === "date" && text(years)) {
    const [from_year, to_year] = text(years).split(",");
    return { from_year, to_year };
  }
  if (mode === "location" && text(location)) return { location: text(location) };
  if (mode === "cited" && /^[1-9]\d{0,5}$/.test(text(minCitations))) {
    return { min_citations: text(minCitations) };
  }
  return {};
}

// ─── Pager (exported for tests) ─────────────────────────────────────────────

/**
 * Batch loader over the paginated manuscripts endpoint. Ordinals continue
 * across batches, a failed batch does not advance the page so retry asks for
 * the same batch again, and `loadUntil` keeps loading until an anchored
 * entry exists or the list ends.
 *
 * @param {object} options
 * @param {(page: number, limit: number) => Promise<{data: object|null, error: *}>} options.fetchPage
 * @param {number} [options.limit]
 * @param {(entries: Array<{item: object, ordinal: number}>) => void} [options.onBatch]
 * @returns {object}
 */
export function createManuscriptPager({
  fetchPage,
  limit = PAGE_SIZE,
  onBatch = () => {},
}) {
  let page = 0;
  let total = null;
  let loaded = 0;
  let hasMore = true;
  let inFlight = null;
  const loadedIds = new Set();

  async function loadNext() {
    if (!hasMore) return { status: "done", entries: [] };
    if (inFlight) return inFlight;

    inFlight = (async () => {
      const { data, error } = await fetchPage(page + 1, limit);
      if (error || !data || !Array.isArray(data.items)) {
        return {
          status: "error",
          entries: [],
          error: error || "Unexpected response from the manuscripts list.",
        };
      }

      page = Number.isInteger(data.page) ? data.page : page + 1;
      total = Number.isInteger(data.total) ? data.total : total;
      const entries = data.items.map((item, index) => ({
        item,
        ordinal: loaded + index + 1,
      }));
      loaded += entries.length;
      entries.forEach(({ item }) => loadedIds.add(item.id));

      // An empty batch ends the list even if the counts disagree, so an
      // anchored arrival can never load for ever.
      if (entries.length === 0) {
        hasMore = false;
      } else if (Number.isInteger(data.totalPages)) {
        hasMore = page < data.totalPages;
      } else if (total !== null) {
        hasMore = loaded < total;
      } else {
        hasMore = entries.length >= limit;
      }

      onBatch(entries);
      return { status: hasMore ? "loaded" : "done", entries };
    })();

    try {
      return await inFlight;
    } finally {
      inFlight = null;
    }
  }

  async function loadUntil(id) {
    while (!loadedIds.has(id) && hasMore) {
      const result = await loadNext();
      if (result.status === "error") return result;
    }
    return loadedIds.has(id)
      ? { status: "found", entries: [] }
      : { status: "not-found", entries: [] };
  }

  async function loadAll() {
    while (hasMore) {
      const result = await loadNext();
      if (result.status === "error") return result;
    }
    return { status: "done", entries: [] };
  }

  return {
    loadNext,
    loadUntil,
    loadAll,
    hasLoaded: (id) => loadedIds.has(id),
    get loadedCount() {
      return loaded;
    },
    get total() {
      return total;
    },
    get hasMore() {
      return hasMore;
    },
  };
}

// ─── Page wiring ────────────────────────────────────────────────────────────

if (typeof document !== "undefined") {
  const $list = document.getElementById(LIST_ID);

  if ($list) {
    const $loading = document.getElementById(LOADING_ID);
    const $empty = document.getElementById(EMPTY_ID);
    const $error = document.getElementById(ERROR_ID);
    const $end = document.getElementById(END_ID);
    const $sentinel = document.getElementById(SENTINEL_ID);
    const $retry = document.getElementById(RETRY_ID);
    const $notFound = document.getElementById(NOT_FOUND_ID);

    const $count = document.getElementById(COUNT_ID);
    const $filter = document.getElementById(FILTER_ID);
    const $mode = document.getElementById(MODE_ID);
    const controls = {
      type: document.getElementById(TYPE_ID),
      date: document.getElementById(DATE_ID),
      location: document.getElementById(LOCATION_ID),
      cited: document.getElementById(CITED_ID),
    };
    const hasFilter = Boolean($filter && $mode && Object.values(controls).every(Boolean));
    if (!hasFilter) console.warn("manuscripts.js: required filter elements are missing");

    let busy = false;
    let pendingAnchorId = null;
    let observer = null;
    let filters = {};
    let typingTimer = null;
    let pager = createPager();

    // Each filter change makes a new pager. A batch that an old pager still
    // had on the way is dropped, so it cannot join the new list.
    function createPager() {
      const query = filters;
      const own = createManuscriptPager({
        fetchPage: (page, limit) => getManuscripts({ ...query, page, limit }),
        onBatch(entries) {
          if (own !== pager) return;
          $list.insertAdjacentHTML(
            "beforeend",
            entries
              .map(({ item, ordinal }) => buildManuscriptItemHtml(item, ordinal))
              .join(""),
          );
        },
      });
      return own;
    }

    function readFilters() {
      return manuscriptFilterParams({
        mode: $mode.value,
        type: controls.type.value,
        years: controls.date.value,
        location: controls.location.value,
        minCitations: controls.cited.value,
      });
    }

    function showChosenControl() {
      for (const [mode, control] of Object.entries(controls)) {
        control.closest(".places-filter__phrase").hidden = $mode.value !== mode;
      }
    }

    function restart() {
      clearTimeout(typingTimer);
      showChosenControl();
      const next = readFilters();
      if (JSON.stringify(next) === JSON.stringify(filters)) return;
      filters = next;
      pager = createPager();
      busy = false;
      pendingAnchorId = null;
      $list.replaceChildren();
      if ($count) $count.hidden = true;
      if ($notFound) $notFound.hidden = true;
      loadNextBatch();
    }

    function showState(name) {
      [$loading, $empty, $error, $end].forEach(
        (el) => el && (el.hidden = true),
      );
      const target = {
        loading: $loading,
        empty: $empty,
        error: $error,
        end: $end,
      }[name];
      if (target) target.hidden = false;
      if ($sentinel) $sentinel.hidden = name !== "none";
    }

    function settle() {
      if ($count && pager.total !== null) {
        $count.textContent = `${pager.total} manuscript${pager.total !== 1 ? "s" : ""}`;
        $count.hidden = false;
      }
      if (pager.total === 0) {
        const $message = $empty?.querySelector(".empty-state__message");
        if ($message) {
          $message.textContent = Object.keys(filters).length
            ? "No manuscripts match this search."
            : "No manuscripts yet.";
        }
        showState("empty");
      } else if (!pager.hasMore) {
        showState("end");
        if ($end) {
          const count = pager.total ?? pager.loadedCount;
          $end.textContent = `All ${count} manuscript${count !== 1 ? "s" : ""} loaded`;
        }
      } else {
        showState("none");
        if (observer && $sentinel) observer.observe($sentinel);
      }
    }

    function fail() {
      showState("error");
      showToast("Failed to load manuscripts", "error");
    }

    async function loadNextBatch() {
      if (busy || !pager.hasMore) return;
      busy = true;
      showState("loading");
      const current = pager;
      const result = await current.loadNext();
      if (current !== pager) return;
      busy = false;
      if (result.status === "error") {
        fail();
      } else if (pendingAnchorId !== null) {
        // An anchor arrived while this batch was loading.
        seekAnchor(pendingAnchorId);
      } else {
        settle();
      }
    }

    async function seekAnchor(id) {
      if (busy) {
        pendingAnchorId = id;
        return;
      }
      busy = true;
      pendingAnchorId = id;
      showState("loading");
      const current = pager;
      const result = await current.loadUntil(id);
      if (current !== pager) return;
      busy = false;

      if (result.status === "error") {
        fail();
        return;
      }
      pendingAnchorId = null;
      settle();
      if (result.status === "found") {
        if ($notFound) $notFound.hidden = true;
        // `:target` is not applied to an entry added after the page loaded.
        // Navigating to the same fragment again applies it and scrolls.
        window.location.replace(`#manuscript-${id}`);
      } else if ($notFound) {
        $notFound.hidden = false;
      }
    }

    async function loadWholeList() {
      const current = pager;
      if (current.hasMore) showState("loading");
      const result = await current.loadAll();
      if (current !== pager) throw new Error("The search changed while loading.");
      if (result.status === "error") {
        fail();
        throw new Error(String(result.error));
      }
      settle();
    }

    function handleAnchor() {
      const id = parseManuscriptAnchor(window.location.hash);
      if (id === null) {
        // A malformed manuscript fragment names no entry that could load.
        if (
          window.location.hash.startsWith("#manuscript-") &&
          $notFound
        ) {
          $notFound.hidden = false;
        }
        return false;
      }
      // A filtered list may not hold the entry, so an anchor clears the search.
      if (hasFilter && Object.keys(filters).length) {
        $filter.reset();
        restart();
      }
      seekAnchor(id);
      return true;
    }

    $list.addEventListener("click", (event) => {
      const entry = event.target.closest(".manuscript-item");
      if (!entry || !$list.contains(entry)) return;
      const primaryUrl = entry.dataset.primaryUrl || "";
      const open = shouldOpenPrimaryWebpage({
        primaryUrl,
        clickedLink: Boolean(event.target.closest("a")),
        selectionText: window.getSelection()?.toString() || "",
        button: event.button,
        defaultPrevented: event.defaultPrevented,
      });
      if (open) window.open(primaryUrl, "_blank", "noopener,noreferrer");
    });

    if ($retry) {
      $retry.addEventListener("click", () => {
        if (pendingAnchorId !== null) seekAnchor(pendingAnchorId);
        else loadNextBatch();
      });
    }

    if ($sentinel && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          if (
            entries.some((entry) => entry.isIntersecting) &&
            pendingAnchorId === null
          ) {
            loadNextBatch();
          }
        },
        { rootMargin: `${SCROLL_THRESHOLD}px` },
      );
      observer.observe($sentinel);
    }

    window.addEventListener("hashchange", handleAnchor);
    // Sent by footer.js. The browser's own print command cannot wait for a
    // fetch, so only the Print button reaches this.
    document.addEventListener("print:prepare", (event) =>
      event.detail.waitUntil(loadWholeList()),
    );

    if (hasFilter) {
      $filter.addEventListener("submit", (event) => {
        event.preventDefault();
        restart();
      });
      $filter.addEventListener("change", restart);
      $filter.addEventListener("input", (event) => {
        if (event.target.tagName !== "INPUT") return;
        clearTimeout(typingTimer);
        typingTimer = setTimeout(restart, TYPING_PAUSE_MS);
      });
    }

    const init = () => {
      // A browser can restore old choices on Back; the list must match them,
      // except on an anchor arrival, which needs the whole list.
      if (hasFilter) {
        if (parseManuscriptAnchor(window.location.hash) !== null) $filter.reset();
        showChosenControl();
        filters = readFilters();
        pager = createPager();
      }
      if (!handleAnchor()) loadNextBatch();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }
}

/**
 * Manuscripts page: the derived chronological list of published manuscript
 * identifiers, oldest to newest with undated entries last. Batches load from
 * `GET /api/manuscripts` as the reader scrolls; a `#manuscript-<id>` arrival
 * loads further batches until that entry exists, so a mention link lands on
 * its entry however deep in the list it sits.
 *
 * @module manuscripts
 */

import { getManuscripts } from "./api.js";
import { html, raw, safeJoin } from "./utils/templates.js";
import { safeHref } from "./utils/safe-url.js";
import { escapeHTML } from "./utils/escape-html.js";
import { linkVerseReferences } from "./utils/verse-links.js";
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

// Each type has a name colour in pages/resources.css. An unknown or empty
// type takes no class, so the name keeps the ordinary title colour.
const TYPE_CLASSES = new Map([
  ["codex", " manuscript-item--codex"],
  ["dead-sea-scroll", " manuscript-item--dead-sea-scroll"],
  ["papyrus", " manuscript-item--papyrus"],
  ["commentary", " manuscript-item--commentary"],
  ["scroll", " manuscript-item--scroll"],
]);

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
 * The webpage links that may render: `http:`/`https:` only, through the same
 * protocol check as every other stored URL. A relative or `javascript:` value
 * is dropped rather than rendered as a broken or unsafe link.
 *
 * @param {object} item
 * @returns {Array<{label: string, url: string}>}
 */
export function validManuscriptLinks(item) {
  const links = Array.isArray(item.links) ? item.links : [];
  return links
    .map((link) => {
      const url = safeHref(link?.url);
      if (!/^https?:\/\//i.test(url)) return null;
      return { label: text(link.label) || url, url };
    })
    .filter(Boolean);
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

  return {
    loadNext,
    loadUntil,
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

    let busy = false;
    let pendingAnchorId = null;
    let observer = null;

    const pager = createManuscriptPager({
      fetchPage: (page, limit) => getManuscripts({ page, limit }),
      onBatch(entries) {
        $list.insertAdjacentHTML(
          "beforeend",
          entries
            .map(({ item, ordinal }) => buildManuscriptItemHtml(item, ordinal))
            .join(""),
        );
      },
    });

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
      if (pager.total === 0) {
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
      const result = await pager.loadNext();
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
      const result = await pager.loadUntil(id);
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

    const init = () => {
      if (!handleAnchor()) loadNextBatch();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }
}

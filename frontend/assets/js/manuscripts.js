/**
 * Manuscripts page: one page of the derived chronological list of published
 * manuscript identifiers, oldest to newest with undated entries last, from
 * `GET /api/manuscripts`. A `#manuscript-<id>` arrival opens the page that
 * holds that entry, so a mention link lands on it however deep it sits. The
 * sentence filter of `resources/manuscripts.html` sends the server's filters.
 *
 * @module manuscripts
 */

import { getManuscripts } from "./api.js";
import { html, raw, safeJoin } from "./utils/templates.js";
import { safeHref } from "./utils/safe-url.js";
import { escapeHTML } from "./utils/escape-html.js";
import { linkVerseReferences } from "./utils/verse-links.js";
import { registryHref } from "./utils/rich-text.js";
import { createPagedList, PAGE_SIZE } from "./utils/paged-list.js";

const LIST_ID = "manuscripts-list";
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

// The list item fields that link to an outside record: the field, the link
// text and the kind that registryHref builds the address from.
const LIBRARY_LINKS = [
  ["csntm_id", "CSNTM", "csntm_id"],
  ["dss_id", "Dead Sea Scrolls Library", "dss_id"],
  ["ga_number", "INTF Virtual Manuscript Room", "manuscript_ga_number"],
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
 * name, then the GA number, date and location. An undated entry says so in words,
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
  const gaNumber = text(item.ga_number);
  if (gaNumber) parts.push(`GA ${gaNumber}`);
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
  const library = LIBRARY_LINKS.map(([field, label, kind]) => ({ label, url: registryHref(kind, item[field]) }))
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

// ─── Anchor search (exported for tests) ─────────────────────────────────────

/**
 * The page of the list that holds one manuscript.
 *
 * @param {(request: {page: number, limit: number}) => Promise<{data: ?object, error: *}>} fetchRows
 * @param {number} id
 * @returns {Promise<{page: number|null, error: *}>} `page` is null when no page holds it.
 */
export async function findManuscriptPage(fetchRows, id) {
  for (let page = 1, last = 1; page <= last; page++) {
    const { data, error } = await fetchRows({ page, limit: PAGE_SIZE });
    if (error) return { page: null, error };
    if (data.items.some((item) => item.id === id)) return { page, error: null };
    last = data.totalPages;
  }
  return { page: null, error: null };
}

// ─── Page wiring ────────────────────────────────────────────────────────────

if (typeof document !== "undefined") {
  const $list = document.getElementById(LIST_ID);

  if ($list) {
    const $empty = document.getElementById("empty-state");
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

    let filters = {};
    let typingTimer = null;
    let pagedList = null;

    const fetchRows = (request) => getManuscripts({ ...filters, ...request });

    function draw(items, offset, total) {
      $list.innerHTML = items
        .map((item, index) => buildManuscriptItemHtml(item, offset + index + 1))
        .join("");
      if ($count) {
        $count.textContent = `${total} manuscript${total !== 1 ? "s" : ""}`;
        $count.hidden = total === 0;
      }
      const $message = $empty?.querySelector(".empty-state__message");
      if ($message) {
        $message.textContent = Object.keys(filters).length
          ? "No manuscripts match this search."
          : "No manuscripts yet.";
      }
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
      if ($notFound) $notFound.hidden = true;
      pagedList.restart();
    }

    async function seekAnchor(id) {
      const { page, error } = await findManuscriptPage(fetchRows, id);
      if (page === null) {
        // A failed search still shows the list, with its own error and Retry.
        if (!error && $notFound) $notFound.hidden = false;
        await pagedList.show();
        return;
      }
      if ($notFound) $notFound.hidden = true;
      await pagedList.goTo(page);
      // `:target` is not applied to an entry added after the page loaded.
      // Navigating to the same fragment again applies it and scrolls.
      window.location.replace(`#manuscript-${id}`);
    }

    function handleAnchor() {
      const id = parseManuscriptAnchor(window.location.hash);
      if (id === null) {
        // A malformed manuscript fragment names no entry that could load.
        if (window.location.hash.startsWith("#manuscript-") && $notFound) {
          $notFound.hidden = false;
        }
        return false;
      }
      if (document.getElementById(`manuscript-${id}`)) return true;
      // A filtered list may not hold the entry, so an anchor clears the search.
      if (hasFilter && Object.keys(filters).length) {
        $filter.reset();
        showChosenControl();
        filters = {};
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
      }
      pagedList = createPagedList({ fetchRows, draw, failMessage: "Failed to load manuscripts" });
      window.addEventListener("hashchange", handleAnchor);
      if (!handleAnchor()) pagedList.show();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }
}

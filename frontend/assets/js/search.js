/**
 * Search page: results that update while the visitor types, a fuzzy or exact
 * toggle, record type chips and evidence filters.
 *
 * @module search
 */

import { search as apiSearch } from "./api.js";
import { debounce } from "./utils/debounce.js";
import { html, renderBadge, renderSnippet, raw, safeJoin } from "./utils/templates.js";
import { getParams } from "./utils/router.js";
import { showToast } from "./utils/toasts.js";
import { initFilterPanel } from "./utils/filter-panel.js";

// ─── DOM refs ────────────────────────────────────────────────────────────────

// evidence/search.html writes these ids. The data-type, data-mode, data-filter
// and data-value values of its chips go to the search API unchanged
// (api/routes/search.js).

const $input = document.getElementById("search-input");
const $results = document.getElementById("search-results");
const $loading = document.getElementById("loading-state");
const $empty = document.getElementById("empty-state");
const $noResults = document.getElementById("no-results-state");
const $error = document.getElementById("error-state");
const $typeChips = document.getElementById("type-chips");
const $panel = document.getElementById("filter-chips");
const $modeChips = document.getElementById("mode-chips");

// Each pause this long sends one request, counted against the search rate
// limit in api/routes/search.js, so a shorter wait needs a higher limit.
const DEBOUNCE_MS = 200;

let activeType = "all";
let activeMode = "fuzzy";
// One value for each data-filter name. Only evidence has these fields.
const evidenceFilters = {};
// Replies can arrive out of order. Only the latest request may draw.
let latestRequest = 0;

// ─── State helpers ───────────────────────────────────────────────────────────

function showState(name) {
  [$loading, $empty, $noResults, $error].forEach(
    (el) => el && (el.hidden = true),
  );
  if ($results) $results.hidden = true;

  const target = {
    loading: $loading,
    empty: $empty,
    noResults: $noResults,
    error: $error,
  }[name];
  if (target) target.hidden = false;
}

function showResults() {
  [$loading, $empty, $noResults, $error].forEach(
    (el) => el && (el.hidden = true),
  );
  if ($results) $results.hidden = false;
}

// ─── Search ──────────────────────────────────────────────────────────────────

async function performSearch(query) {
  const request = ++latestRequest;
  if (!query || query.trim().length === 0) {
    showState("empty");
    return;
  }

  // Results already on screen stay until the new ones replace them, so typing
  // does not flash the list away.
  if ($results?.hidden !== false) showState("loading");

  const typeParam = activeType === "all" ? null : activeType;
  const { data, error } = await apiSearch(query, typeParam, activeMode, evidenceFilters);
  if (request !== latestRequest) return;

  if (error) {
    showState("error");
    showToast("Search failed", "error");
    return;
  }

  if (!data || data.length === 0) {
    showState("noResults");
    return;
  }

  renderResults(data);
  showResults();
}

const debouncedSearch = debounce((query) => performSearch(query), DEBOUNCE_MS);

// ─── Rendering ───────────────────────────────────────────────────────────────

function renderResults(items) {
  if (!$results) return;

  const grouped = groupBy(items, "result_type");

  const groupLabels = {
    evidence: "Evidence",
    essays: "Essays",
    responses: "Responses",
    blog: "Blog Posts",
    news: "News",
    sites: "Sites",
    witnesses: "Witnesses",
    apologetics: "Apologetics",
    "world-events": "World Events",
    "bible-verses": "Bible Verses",
  };

  const sectionsHTML = Object.entries(grouped).map(([type, groupItems]) => {
    const label = groupLabels[type] || type;
    const rowsHTML = safeJoin(
      groupItems.map((item) => renderResultRow(item, type)),
    );

    return html`
      <div class="search-results__group">
        <h3 class="search-results__group-heading">
          ${label} (${groupItems.length})
        </h3>
        <div class="search-results__rows">${rowsHTML}</div>
      </div>
    `;
  });

  $results.innerHTML = safeJoin(sectionsHTML);
}

function renderResultRow(item, type) {
  const title = item.title || "Untitled";
  const snippet = item.snippet || "";
  const url = getResultUrl(item, type);
  const badge = renderBadge(typeLabels[type] || type);
  // The standard list thumbnail: placeholder box when the result has none,
  // empty alt beside the title, lazy, and a tag size matching the CSS box.
  // The search read supplies the stored picture path in `thumbnail`.
  const thumbnail = item.thumbnail || "";

  const thumbnailHTML = thumbnail
    ? html`<img
        class="search-result-row__thumb-img"
        data-src="${thumbnail}"
        src=""
        alt=""
        width="64"
        height="64"
        loading="lazy"
      />`
    : raw(
        '<div class="search-result-row__thumb-placeholder" aria-hidden="true"></div>',
      );

  return html`
    <a href="${url}" class="search-result-row">
      <div class="search-result-row__thumbnail">${thumbnailHTML}</div>
      <div class="search-result-row__body">
        <div class="search-result-row__header">
          <span class="search-result-row__title">${title}</span>
          <span class="search-result-row__badge">${badge}</span>
        </div>
        <p class="search-result-row__snippet">${renderSnippet(snippet)}</p>
      </div>
    </a>
  `;
}

function getResultUrl(item, type) {
  const slug = item.slug || "";
  switch (type) {
    case "evidence":
      return `/evidence/${encodeURIComponent(slug)}`;
    case "essays":
      return `/contextual-essays/${encodeURIComponent(slug)}`;
    case "responses":
      return `/debate/responses/${encodeURIComponent(slug)}`;
    case "blog":
      return `/news-and-blog/blog/${encodeURIComponent(slug)}`;
    case "news":
      return `/news-and-blog/news/${encodeURIComponent(slug)}`;
    case "sites":
      return `/evidence/sites/${encodeURIComponent(slug)}`;
    case "witnesses":
    case "apologetics":
    case "world-events":
      return `/resources/${type}/${encodeURIComponent(slug)}`;
    case "bible-verses":
      // The slug of a verse result is its list key.
      if (slug === "ot-predictions") return "/resources/ot-predictions.html";
      return "/resources/ot-verses.html";
    default:
      return "#";
  }
}

const typeLabels = {
  evidence: "Evidence",
  essays: "Essays",
  responses: "Responses",
  blog: "Blog",
  news: "News",
  sites: "Site",
  witnesses: "Witness",
  apologetics: "Apologetics",
  "world-events": "World Event",
  "bible-verses": "Bible Verses",
};

// ─── Utilities ───────────────────────────────────────────────────────────────

function groupBy(arr, key) {
  return arr.reduce((acc, item) => {
    const group = item[key] || "other";
    if (!acc[group]) acc[group] = [];
    acc[group].push(item);
    return acc;
  }, {});
}

// ─── Filter chips ────────────────────────────────────────────────────────────

function selectChip($group, chip) {
  $group.querySelectorAll(".filter-chip").forEach((c) => {
    c.classList.toggle("filter-chip--active", c === chip);
    if (c.hasAttribute("aria-pressed")) c.setAttribute("aria-pressed", String(c === chip));
  });
}

function searchAgain() {
  if (!$input?.value.trim()) return;
  debouncedSearch.cancel();
  performSearch($input.value.trim());
}

function selectType(type) {
  const chip = $typeChips?.querySelector(`[data-type="${type}"]`);
  if (!chip) return;
  selectChip($typeChips, chip);
  activeType = type;
}

function syncEvidenceChips() {
  $panel?.querySelectorAll(".filter-chip[data-filter]").forEach((chip) => {
    const on = evidenceFilters[chip.dataset.filter] === chip.dataset.value;
    chip.classList.toggle("filter-chip--active", on);
    chip.setAttribute("aria-pressed", String(on));
  });
}

function clearEvidenceFilters() {
  for (const key of Object.keys(evidenceFilters)) delete evidenceFilters[key];
  syncEvidenceChips();
}

function bindEvidenceFilters() {
  $panel?.addEventListener("click", (e) => {
    const chip = e.target.closest(".filter-chip[data-filter]");
    if (!chip) return;
    const { filter, value } = chip.dataset;
    if (evidenceFilters[filter] === value) {
      delete evidenceFilters[filter];
    } else {
      evidenceFilters[filter] = value;
      selectType("evidence");
    }
    syncEvidenceChips();
    searchAgain();
  });
}

function bindChips($group, apply) {
  if (!$group) return;

  $group.addEventListener("click", (e) => {
    const chip = e.target.closest(".filter-chip");
    if (!chip) return;

    selectChip($group, chip);
    apply(chip);
    searchAgain();
  });
}

// ─── URL param initialisation ────────────────────────────────────────────────

function initFromUrl() {
  const params = getParams();
  const initialType = params.get("type");
  if (initialType) selectType(initialType);
  // After the type chip is set, so that its group opens.
  initFilterPanel();

  // Last, because the request carries the type that is active when it starts.
  const q = params.get("q");
  if (q && $input) {
    $input.value = q;
    performSearch(q);
  }
}

// ─── Initialisation ──────────────────────────────────────────────────────────

function init() {
  if (!$input) return;

  bindChips($typeChips, (chip) => {
    activeType = chip.dataset.type || "all";
    // Any other type has none of the filtered fields, so nothing would match.
    if (activeType !== "evidence") clearEvidenceFilters();
  });
  bindEvidenceFilters();
  bindChips($modeChips, (chip) => {
    activeMode = chip.dataset.mode;
  });

  $input.addEventListener("input", () => {
    const query = $input.value.trim();
    if (query) {
      debouncedSearch(query);
    } else {
      // A cleared box must not be filled again by a search still on its way.
      debouncedSearch.cancel();
      latestRequest += 1;
      showState("empty");
    }
  });

  initFromUrl();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

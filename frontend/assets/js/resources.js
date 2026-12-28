/**
 * Resources list page: reads `key` URL param, fetches resources, and renders
 * them as `<section>` groups — one per subheading, each with its own
 * restarted `<ol>` numbering — one page of items at a time. The list pages in
 * frontend/resources/ load it (setup/ARCHITECTURE/about-and-resources-pages.md).
 * The rows come from api/models/resource.model.js; only the lists drawn from
 * witnesses, apologetics and world events send `numbers` and a `thumbnail`.
 *
 * @module resources
 */

import { getResources } from "./api.js";
import { getParams } from "./utils/router.js";
import { html, raw, safeJoin } from "./utils/templates.js";
import { safeHref } from "./utils/safe-url.js";
import { esvPassageUrl } from "./utils/verse-links.js";
import { setSEO } from "./seo.js";
import { createPagedList, sliceRows } from "./utils/paged-list.js";
import { createPeopleSearch } from "./people-search.js";
import { createParablesSearch } from "./parables-search.js";
import { createSermonsSearch } from "./sermons-search.js";
import { createListSearch, LIST_NOUNS } from "./list-search.js";
import { formatMlaCitation } from "./utils/mla.js";
import { registryHref } from "./utils/rich-text.js";

const VALID_LIST_KEYS = [
  "sermons-and-sayings",
  "parables",
  "objects",
  "people",
  "spiritual-entities",
  "sites",
  "ot-verses",
  "ot-predictions",
  "internal-witnesses",
  "external-witnesses",
  "places",
  "world-events",
  "miracles",
  "events",
  "apologetics",
  "sources",
];

const DATED_LIST_KEYS = ["internal-witnesses", "external-witnesses", "world-events", "apologetics"];

const LIST_KEY_LABELS = {
  "sermons-and-sayings": "Sermons & Sayings",
  parables: "Parables",
  objects: "Objects",
  people: "People",
  "spiritual-entities": "Spiritual Entities",
  sites: "Sites",
  "ot-verses": "OT Verses",
  "ot-predictions": "OT Predictions",
  "internal-witnesses": "Internal Witnesses",
  "external-witnesses": "External Witnesses",
  places: "Places",
  "world-events": "World Events",
  miracles: "Miracles",
  events: "Events",
  apologetics: "Apologetics",
  sources: "Sources",
};

// The sentence search above each other list. It is mounted from here, not from
// the page's HTML: every list page shares this script, and each id it looks up
// must exist on all of them.
const SEARCHES = {
  "sermons-and-sayings": { create: createSermonsSearch, noMatch: "No sermons, aphorisms or discourses match this search." },
  people: { create: createPeopleSearch, noMatch: "No people match this search." },
  parables: { create: createParablesSearch, noMatch: "No parables match this search." },
  ...Object.fromEntries(
    Object.entries(LIST_NOUNS).map(([key, noun]) => [
      key,
      { create: (rows, onChange) => createListSearch(key, rows, onChange), noMatch: `No ${noun} match this search.` },
    ]),
  ),
};

const LIST_ID = "resources-list";
const TITLE_ID = "resources-title";
const DESC_ID = "resources-description";

let activeKey = null;
let pagedList = null;

// The rows from the API (null until they arrive), and the render plan of the
// rows that the sentence search keeps.
let allRows = null;
let renderPlan = [];

// The currently open section's <ol> — new item entries append here until a
// new heading entry replaces it.
let $currentSectionOl = null;

// ─── DOM refs (cached — JS-6) ───────────────────────────────────────────────
// Guarded so this module can be imported in a non-browser environment (e.g.
// a Node test importing the pure grouping functions below) without throwing.

let $list = null;
let $title = null;
let $desc = null;

if (typeof document !== "undefined") {
  $list = document.getElementById(LIST_ID);
  $title = document.getElementById(TITLE_ID);
  $desc = document.getElementById(DESC_ID);
}

// ─── Pure grouping logic (exported for tests) ───────────────────────────────

/**
 * Group a flat list of resource rows into sections, restarting item
 * numbering under each subheading. Items before the first subheading form a
 * leading, unlabelled section. A subheading with nothing under it (trailing,
 * or immediately followed by another subheading) produces no section at all
 * — an empty heading must never render on the public page.
 *
 * @param {Array<object>} rows
 * @returns {Array<{heading: object|null, items: object[]}>}
 */
export function groupIntoSections(rows) {
  const sections = [];
  let current = { heading: null, items: [] };

  rows.forEach((row) => {
    if (row.item_type === "subheading") {
      if (current.items.length > 0) sections.push(current);
      current = { heading: row, items: [] };
    } else {
      current.items.push(row);
    }
  });

  if (current.items.length > 0) sections.push(current);
  return sections;
}

/**
 * Flatten grouped sections into an ordered render plan: one "heading" entry
 * per section (heading may be null for the leading section) followed by its
 * "item" entries, each carrying the ordinal restarted for that section.
 *
 * @param {Array<object>} rows
 * @returns {Array<{type: 'heading', sectionIndex: number, heading: object|null}
 *                | {type: 'item', sectionIndex: number, ordinal: number, item: object}>}
 */
export function buildRenderPlan(rows) {
  const sections = groupIntoSections(rows);
  const plan = [];

  sections.forEach((section, sectionIndex) => {
    plan.push({ type: "heading", sectionIndex, heading: section.heading });
    section.items.forEach((item, i) => {
      plan.push({ type: "item", sectionIndex, ordinal: i + 1, item });
    });
  });

  return plan;
}

/**
 * The plan entries for one page: its items, each under its section's heading
 * with its ordinal from the whole list.
 *
 * @param {Array<object>} plan - From buildRenderPlan.
 * @param {Array<object>} items - The item entries of `plan` to keep.
 * @returns {Array<object>}
 */
export function planForItems(plan, items) {
  const kept = new Set(items);
  const sections = new Set(items.map((entry) => entry.sectionIndex));
  return plan.filter((entry) =>
    entry.type === "heading" ? sections.has(entry.sectionIndex) : kept.has(entry),
  );
}

// ─── Data fetching ───────────────────────────────────────────────────────────

async function fetchRows(request) {
  if (!allRows) {
    const { data, error } = await getResources({ list_key: activeKey });
    if (error) return { data: null, error };
    let rows = Array.isArray(data) ? data : [];
    // A source with no title gives no citation, so it must not be counted or drawn.
    if (activeKey === "sources") rows = rows.filter((row) => formatMlaCitation(row));
    allRows = rows;
    renderPlan = buildRenderPlan(rows);

    if (SEARCHES[activeKey]) {
      $list?.before(SEARCHES[activeKey].create(rows, showRows));
    }
  }
  return sliceRows(renderPlan.filter((entry) => entry.type === "item"), request);
}

// Called by a sentence search with the rows it keeps.
function showRows(rows) {
  renderPlan = buildRenderPlan(rows);
  pagedList.restart();
}

function drawPage(items, offset, total) {
  if (!$list) return;
  $list.innerHTML = "";
  $currentSectionOl = null;
  renderPlanEntries(planForItems(renderPlan, items));

  if (allRows && total === 0) {
    const emptyMsg = document.querySelector("#empty-state .empty-state__message");
    if (emptyMsg) {
      emptyMsg.textContent =
        (allRows.length && SEARCHES[activeKey]?.noMatch) || "No resources in this category yet.";
    }
  }
}

// The whole list is already in memory, so it can be drawn inside `beforeprint`,
// which covers the browser's own print command. The footer Print button takes
// the same list through utils/paged-list.js.
function renderAllForPrint() {
  if (allRows) drawPage(renderPlan.filter((entry) => entry.type === "item"), 0, allRows.length);
}

// ─── Rendering ───────────────────────────────────────────────────────────────

function renderPlanEntries(entries) {
  if (!$list) return;

  entries.forEach((entry) => {
    if (entry.type === "heading") {
      const section = document.createElement("section");
      section.className = "resources-section";

      if (entry.heading) {
        const h3 = document.createElement("h3");
        h3.className = "resource-subheading";
        h3.textContent = entry.heading.resource_title;
        section.appendChild(h3);
      }

      const ol = document.createElement("ol");
      ol.className = "resources-list";
      ol.setAttribute(
        "aria-label",
        entry.heading ? entry.heading.resource_title : "Resource items",
      );
      section.appendChild(ol);

      $list.appendChild(section);
      $currentSectionOl = ol;
    } else if ($currentSectionOl) {
      $currentSectionOl.appendChild(
        buildResourceItem(entry.item, entry.ordinal),
      );
    }
  });
}

/**
 * The verse links after a resource title. `secondary_verse` comes from the
 * linked evidence record through api/models/resource.model.js. Only the OT
 * predictions list shows it: there the primary verse is the prediction and the
 * secondary verse is its New Testament fulfilment.
 *
 * @param {object} item - A resource row with `primary_verse` and
 *   `secondary_verse`, both escaped by the `html` template.
 * @param {string|null} listKey - The active resource list key.
 * @returns {string} HTML for the verse links; "" when there is no primary verse.
 */
export function resourceVerseHTML(item, listKey) {
  if (!item.primary_verse) return "";

  const verseLink = (verse) =>
    html`<a
      href="${esvPassageUrl(verse)}"
      target="_blank"
      rel="noopener noreferrer"
      >${verse}</a
    >`;
  const primary = html` <span class="resource-verse"
    >(${verseLink(item.primary_verse)})</span
  >`;

  if (listKey !== "ot-predictions" || !item.secondary_verse) {
    return String(primary);
  }

  // The arrow is decorative: the hidden " to " gives the same direction to a
  // screen reader without reading the glyph.
  const secondary = html` <span
      class="resource-verse-arrow"
      aria-hidden="true"
      >→</span
    ><span class="sr-only"> to </span> <span class="resource-verse"
      >(${verseLink(item.secondary_verse)})</span
    >`;
  return String(html`${primary}${secondary}`);
}

// A works-cited entry has no rank number. formatMlaCitation escapes each field.
function buildCitationItem(source) {
  const li = document.createElement("li");
  li.className = "resource-item resource-citation";
  li.id = `mla-${source.id}`;
  li.innerHTML = formatMlaCitation(source);
  return li;
}

function buildResourceItem(item, ordinal) {
  if (activeKey === "sources") return buildCitationItem(item);

  // A stored javascript: address would run when clicked, so the title links
  // only through safeHref(); an empty result leaves the title as plain text.
  const href = safeHref(item.resource_url);
  const titleHTML = href
    ? html`<a href="${href}" target="_blank" rel="noopener noreferrer"
        >${item.resource_title}</a
      >`
    : html`${item.resource_title}`;

  // Only a row linked to an evidence record has a verse. The helper escapes
  // the verse text, so its HTML is safe to keep as a SafeString here.
  const verseHTML = raw(resourceVerseHTML(item, activeKey));

  // The thumbnail links to the page that shows the picture's credit, and the
  // link is hidden from assistive tools because the title repeats it.
  const thumbnailHTML = item.thumbnail && href
    ? html`<a class="resource-thumbnail" href="${href}" tabindex="-1" aria-hidden="true"
        ><img class="card-thumbnail" src="${item.thumbnail}" alt="" width="80" height="80" loading="lazy"
      /></a>`
    : "";

  // Only the witness, apologetics and world events rows send numbers.
  const numbers = (item.numbers ?? []).map(({ text, href, field, value }) => {
    const address = safeHref(href) || registryHref(field, value);
    return address
      ? html`<a href="${address}" target="_blank" rel="noopener noreferrer">${text}</a>`
      : html`<span>${text}</span>`;
  });

  const li = document.createElement("li");
  li.className = "resource-item";
  li.innerHTML = html`
    <span class="resource-ordinal">${ordinal}</span>
    ${raw(String(thumbnailHTML))}
    <div class="resource-content">
      <div class="resource-title">${titleHTML}${verseHTML}</div>
      ${item.resource_description
        ? html`<p class="resource-description">
            ${item.resource_description}
          </p>`
        : ""}
      ${numbers.length ? html`<p class="resource-description">${safeJoin(numbers, raw(" · "))}</p>` : ""}
    </div>
  `;

  return li;
}

function setPageTitle(key) {
  const label = LIST_KEY_LABELS[key] || key;

  if ($title) $title.textContent = label;

  setSEO({
    title: `${label} — Resources — The Jesus Website`,
    // Record lists are in date order, and Sources is a citation list; neither is ranked.
    description:
      key === "sources"
        ? "An MLA list of every source cited on The Jesus Website."
        : `Browse the curated, ${DATED_LIST_KEYS.includes(key) ? "dated" : "ranked"} list of ${label.toLowerCase()} resources.`,
  });
}

// ─── Initialisation ──────────────────────────────────────────────────────────

function init() {
  // Read `list_key` from URL param (supports both `key` and `list_key`),
  // falling back to the `data-category` attribute on `<body>` of each list page.
  const params = getParams();
  activeKey =
    params.get("key") ||
    params.get("list_key") ||
    document.body.dataset.category ||
    null;

  if (!activeKey || !VALID_LIST_KEYS.includes(activeKey)) {
    const $empty = document.getElementById("empty-state");
    if ($empty) $empty.hidden = false;
    return;
  }

  setPageTitle(activeKey);
  pagedList = createPagedList({ fetchRows, draw: drawPage, failMessage: "Failed to load resources" });
  window.addEventListener("beforeprint", renderAllForPrint);
  window.addEventListener("afterprint", () => {
    if (allRows) pagedList.show({ quiet: true });
  });
  pagedList.show();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}

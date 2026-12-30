/**
 * Evidence site map page: the stops of the life of Jesus, each with its
 * evidence branched by kind. api/lib/life-stops.js does the grouping, and
 * assets/css/pages/evidence/evidence-site-map.css draws the lines of the tree.
 * `evidence/site-map.html` holds the element ids that this module fills.
 *
 * @module evidence-site-map
 */

import { getEvidenceSiteMap } from "./api.js";
import { delegate } from "./utils/dom.js";
import { showToast } from "./utils/toasts.js";

// Records a branch shows before its button is pressed.
const SHOWN = 2;
const MORE_SELECTOR = ".site-map__more";
const SHOW_LESS = "− Show less";

const moreLabel = (count) => `+ ${count} more`;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function recordItem({ title, slug }, index) {
  const item = element("li", "site-map__record");
  const link = element("a", "site-map__link", title);
  link.href = `/evidence/${encodeURIComponent(slug)}`;
  item.hidden = index >= SHOWN;
  item.append(link);
  return item;
}

/**
 * One branch: its kind, its records and, past the first two, the button.
 *
 * @param {{title: string, records: Array<{title: string, slug: string}>}} branch
 * @returns {HTMLLIElement}
 */
export function renderBranch({ title, records }) {
  const list = element("ul", "site-map__records");
  list.append(...records.map(recordItem));

  const rest = records.length - SHOWN;
  if (rest > 0) {
    const item = element("li", "site-map__record");
    const button = element("button", "site-map__more", moreLabel(rest));
    button.type = "button";
    button.setAttribute("aria-expanded", "false");
    item.append(button);
    list.append(item);
  }

  const node = element("li", "site-map__branch");
  node.append(element("h3", "site-map__kind", title), list);
  return node;
}

/**
 * Open or close the records past the first two of one branch.
 *
 * @param {HTMLButtonElement} button - The button of the branch.
 * @returns {void}
 */
export function toggleBranch(button) {
  const open = button.getAttribute("aria-expanded") !== "true";
  // The last item holds the button itself.
  const records = [...button.parentElement.parentElement.children].slice(0, -1);
  records.forEach((item, index) => {
    item.hidden = !open && index >= SHOWN;
  });
  button.setAttribute("aria-expanded", String(open));
  button.textContent = open ? SHOW_LESS : moreLabel(records.length - SHOWN);
}

function renderStop({ title, branches }) {
  const list = element("ul", "site-map__branches");
  list.append(...branches.map(renderBranch));
  const node = element("li", "site-map__stop");
  node.append(element("h2", "site-map__stop-title", title), list);
  return node;
}

/**
 * Read the map and draw it, or show the error state.
 *
 * @returns {Promise<void>}
 */
export async function loadSiteMap() {
  document.getElementById("loading-state").hidden = false;
  document.getElementById("error-state").hidden = true;

  const { data, error } = await getEvidenceSiteMap();
  document.getElementById("loading-state").hidden = true;
  if (error || !data?.stops) {
    console.warn("evidence-site-map: could not read the site map", error);
    document.getElementById("error-state").hidden = false;
    showToast("Failed to load evidence", "error", { details: String(error?.message ?? error ?? "") });
    return;
  }

  document.getElementById("site-map-stops").replaceChildren(...data.stops.map(renderStop));
  document.getElementById("site-map-outside-branches").replaceChildren(...data.other.map(renderBranch));
  document.getElementById("site-map-outside").hidden = data.other.length === 0;
  document.getElementById("empty-state").hidden = data.stops.length + data.other.length > 0;
}

function init() {
  delegate(document.getElementById("main-content"), MORE_SELECTOR, "click", (_event, button) => toggleBranch(button));
  delegate(document.getElementById("main-content"), "#retry-load", "click", loadSiteMap);
  loadSiteMap();
}

// Absent when a test imports this module.
if (typeof document !== "undefined" && document.getElementById("site-map-stops")) init();

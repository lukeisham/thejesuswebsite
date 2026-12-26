/**
 * The Sites page: every published site record with its location and official
 * numbers, narrowed in the browser by the sentence filter.
 * `resources/sites.html` loads this module instead of `resources.js`. The
 * whole list renders at once, so printing needs no further requests.
 *
 * @module sites
 */

import { getSites } from "./api.js";
import { html, raw, safeJoin } from "./utils/templates.js";
import { safeHref } from "./utils/safe-url.js";
import { registryHref } from "./utils/rich-text.js";
import { showToast } from "./utils/toasts.js";

// The stored values are the ones api/models/site.model.js accepts.
export const SITE_PERIOD_LABELS = {
  "bronze-age": "Bronze Age",
  "iron-age": "Iron Age",
  persian: "Persian",
  hellenistic: "Hellenistic",
  "early-roman": "Early Roman",
  "late-roman": "Late Roman",
  byzantine: "Byzantine",
};
export const FIND_LABELS = {
  manuscripts: "Manuscripts",
  inscriptions: "Inscriptions",
  artefacts: "Artefacts",
  buildings: "Buildings",
};

const split = (value) => (value ? value.split(",") : []);

/**
 * @param {object[]} sites
 * @param {{ country?: string, period?: string, find?: string }} [options] An empty value keeps every site.
 * @returns {object[]}
 */
export function filterSites(sites, { country = "", period = "", find = "" } = {}) {
  return sites.filter(
    (site) =>
      (!country || site.country === country) &&
      (!period || split(site.periods).includes(period)) &&
      (!find || split(site.find_types).includes(find)),
  );
}

// The registers that number a site, in the order that both site pages show them.
// Pleiades follows them. site-detail.js imports this list.
export const SITE_REGISTERS = [
  ["IAA site", "iaa_number"],
  ["MEGA-Jordan", "mega_jordan_number"],
  ["EAMENA", "eamena_number"],
];

/**
 * The official numbers of one site, IAA first.
 *
 * @param {object} site A row of GET /sites.
 * @returns {Array<{text: string, href: string}>} `href` is "" when there is no webpage.
 */
export function siteNumbers(site) {
  const identifiers = site.identifiers ?? [];
  const numbers = SITE_REGISTERS.flatMap(([label, key]) =>
    identifiers
      .filter((identifier) => identifier[key])
      .map((identifier) => ({
        text: `${label} ${identifier[key]}`,
        href: safeHref(identifier.external_url) || registryHref(key, identifier[key]),
      })),
  );
  if (site.pleiades_number) {
    numbers.push({
      text: `Pleiades ${site.pleiades_number}`,
      href: registryHref("pleiades_number", site.pleiades_number),
    });
  }
  return numbers;
}

// The thumbnail must stay a link to the site page: that page carries the photo
// credit that the picture's licence requires (archaeological-sites.md row 8).
// The title beside it is the same link, so keyboard and screen reader skip this one.
function thumbnailHTML(site, href) {
  const src = site.image_thumb_path || site.image;
  if (!src) return "";
  return html`<a href="${href}" tabindex="-1" aria-hidden="true"
    ><img class="card-thumbnail" src="${src}" alt="" width="80" height="80" loading="lazy"
  /></a>`;
}

/**
 * @param {object} site A row of GET /sites.
 * @param {number} ordinal
 * @returns {string} One escaped `<li>`.
 */
export function siteItemHTML(site, ordinal) {
  const where = [site.location, site.country].filter(Boolean).join(", ");
  const about = [
    where || "Location not recorded",
    split(site.periods).map((value) => SITE_PERIOD_LABELS[value] ?? value).join(", "),
    split(site.find_types).map((value) => FIND_LABELS[value] ?? value).join(", "),
  ].filter(Boolean);
  // The site's own website is left to the site page (site-detail.js).
  const links = siteNumbers(site).map(({ text, href }) =>
    href
      ? html`<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`
      : html`<span>${text}</span>`,
  );
  const href = `/evidence/sites/${encodeURIComponent(site.slug)}`;
  return String(html`<li class="resource-item">
    <span class="resource-ordinal">${ordinal}</span>
    ${raw(String(thumbnailHTML(site, href)))}
    <div class="resource-content">
      <div class="resource-title"><a href="${href}">${site.title}</a></div>
      <p class="resource-description">${about.join(" · ")}</p>
      ${links.length ? html`<p class="resource-description site-numbers">${safeJoin(links, raw(" · "))}</p>` : ""}
    </div>
  </li>`);
}

function init() {
  const byId = (id) => document.getElementById(id);
  const $list = byId("sites-list");
  const $form = byId("sites-filter");
  const controls = { country: byId("sites-country"), period: byId("sites-period"), find: byId("sites-finds") };
  if (!$list || !$form || !Object.values(controls).every(Boolean)) {
    console.warn("sites.js: required page elements are missing");
    return;
  }
  let sites = [];

  const show = (id) => {
    for (const state of ["loading-state", "empty-state", "error-state"]) byId(state).hidden = state !== id;
  };

  function render() {
    const choice = Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.value]));
    const visible = filterSites(sites, choice);
    $list.innerHTML = visible.map((site, index) => siteItemHTML(site, index + 1)).join("");
    byId("sites-result-count").textContent = `${visible.length} site${visible.length === 1 ? "" : "s"}`;
    byId("sites-result-count").hidden = false;
    byId("empty-state").querySelector(".empty-state__message").textContent = sites.length
      ? "No sites match this search."
      : "No sites yet.";
    show(visible.length ? "" : "empty-state");
  }

  async function load() {
    show("loading-state");
    const { data, error } = await getSites();
    if (error || !Array.isArray(data)) {
      console.warn("sites.js: GET /sites failed", error);
      show("error-state");
      showToast("Failed to load sites", "error");
      return;
    }
    sites = data;
    render();
  }

  $form.addEventListener("submit", (event) => event.preventDefault());
  $form.addEventListener("change", render);
  byId("retry-load").addEventListener("click", load);
  load();
}

// site-detail.js imports the labels, so only the list page may start.
if (typeof document !== "undefined" && document.getElementById("sites-list")) init();

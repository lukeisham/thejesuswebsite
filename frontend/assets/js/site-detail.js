/**
 * Archaeological site page (frontend/evidence/sites/[slug].html). The static
 * head comes from api/services/page-generator.js; this fills the body from
 * GET /sites/:slug. Every value is set as text, never as HTML (JS-6).
 *
 * @module site-detail
 */

import { getSiteBySlug } from "./api.js";
import { getSegment } from "./utils/router.js";
import { safeHref } from "./utils/safe-url.js";
import { renderCredit } from "./utils/picture-credit.js";
import { getIdentifierLabel, identifierHref, registryHref } from "./utils/rich-text.js";
import { showToast } from "./utils/toasts.js";
import { FIND_LABELS, SITE_PERIOD_LABELS, SITE_REGISTERS } from "./sites.js";

/**
 * The fact rows that have a value, in page order.
 *
 * @param {object} site
 * @returns {Array<{label: string, items: Array<{text: string, href: string|null}>}>}
 */
export function siteFacts(site) {
  const facts = [];
  const add = (label, ...items) => {
    const shown = items.filter((item) => item.text);
    if (shown.length) facts.push({ label, items: shown });
  };
  const plain = (value) => ({ text: value || "", href: null });
  const labelled = (value, labels) => (value ? value.split(",").map((v) => labels[v] ?? v).join(", ") : "");
  add("Location", plain([site.location, site.country].filter(Boolean).join(", ")));
  add("Periods", plain(labelled(site.periods, SITE_PERIOD_LABELS)));
  add("Finds", plain(labelled(site.find_types, FIND_LABELS)));
  if (site.latitude != null && site.longitude != null) add("Coordinates", plain(`${site.latitude}, ${site.longitude}`));
  add("Excavation dates", plain(site.excavation_dates));
  add("Excavators", plain(site.excavators));
  add("Main finds", plain(site.main_finds));
  const identifiers = site.identifiers ?? [];
  const link = (text, identifier) => ({ text, href: identifierHref(identifier) || null });
  // A title hides the number in getIdentifierLabel, so each register has its own line.
  // The registered name shows when a number covers a wider area than the site.
  for (const [label, key] of SITE_REGISTERS) {
    add(`${label} number`, ...identifiers.filter((i) => i[key]).map((i) =>
      ({
        text: key === "iaa_number" && i.iaa_location ? `${i[key]} (${i.iaa_location})` : i[key],
        href: safeHref(i.external_url) || registryHref(key, i[key]) || null,
      })));
  }
  if (site.pleiades_number) {
    add("Pleiades", { text: site.pleiades_number, href: registryHref("pleiades_number", site.pleiades_number) || null });
  }
  add("Identifiers", ...identifiers
    .filter((i) => !SITE_REGISTERS.some(([, key]) => i[key] && getIdentifierLabel(i) === i[key]))
    // The Pleiades line above already shows this number.
    .filter((i) => !site.pleiades_number || getIdentifierLabel(i) !== site.pleiades_number)
    .map((i) => link(getIdentifierLabel(i), i)));
  const website = safeHref(site.website_url);
  if (website) add("Website", { text: new URL(website, "https://thejesuswebsite.org").hostname.replace(/^www\./, ""), href: website });
  if (site.place) add("Place record", { text: site.place.title, href: `/evidence/${encodeURIComponent(site.place.slug)}` });
  return facts;
}

const byId = (id) => document.getElementById(id);

function show(id) {
  for (const section of ["loading-state", "error-state", "empty-state", "site-content"]) {
    byId(section).hidden = section !== id;
  }
}

// A licensed picture may not be shown without its credit.
function showCredit(credit) {
  renderCredit(byId("site-picture-credit"), credit);
}

function factNodes({ label, items }) {
  const term = document.createElement("dt");
  term.textContent = label;
  return [term, ...items.map(({ text, href }) => {
    const value = document.createElement("dd");
    const node = href ? Object.assign(document.createElement("a"), { href }) : value;
    // A placeholder address would otherwise replace this page with an empty one.
    if (href === "about:blank") node.target = "_blank";
    node.textContent = text;
    if (node !== value) value.append(node);
    return value;
  })];
}

// The page's HTML holds the trail as far as "Sites"; the name is known only from the data.
function addCurrentCrumb(title) {
  const crumb = (className, textContent) =>
    Object.assign(document.createElement("span"), { className, textContent });
  byId("breadcrumbs").append(
    crumb("breadcrumb-separator", "/"),
    crumb("breadcrumb-item current", title),
  );
}

function render(site) {
  addCurrentCrumb(site.title);
  byId("page-h1").textContent = site.title;
  byId("site-title").textContent = site.title;
  byId("site-modern-name").textContent = site.modern_name ? `Modern name: ${site.modern_name}` : "";
  byId("site-modern-name").hidden = !site.modern_name;
  // The link opens the stored main copy, which the reader can save.
  if (site.image) byId("site-picture-link").href = site.image;
  // A picture the generator already drew may be the AVIF or display copy; setting
  // src to the original would fetch it a second time.
  if (site.image && byId("site-picture").hidden) {
    Object.assign(byId("site-picture"), { src: site.image, alt: site.image_effective_alt || "", hidden: false });
    showCredit(site.image_credit);
  }
  byId("site-description").replaceChildren(
    Object.assign(document.createElement("p"), { textContent: site.description || "" }),
  );
  byId("site-facts").replaceChildren(...siteFacts(site).flatMap(factNodes));
}

// A generated page arrives with the site's title and description already in
// the article (api/services/page-generator.js marks it data-prerendered). A
// failed read keeps that text on screen; render() replaces each element's
// content, so nothing shows twice. The breadcrumb trail is not pre-rendered,
// because addCurrentCrumb() appends to the trail in the HTML.
function isPrerendered() {
  return "prerendered" in byId("site-content").dataset;
}

async function init() {
  const slug = getSegment(2);
  const { data, error } = slug ? await getSiteBySlug(slug) : {};
  if (error) {
    if (error.code === "E-PERSIST-004") return show("empty-state");
    if (isPrerendered()) {
      showToast("Failed to load site", "error");
      return;
    }
    byId("error-state").querySelector(".error-state__message").textContent = "Failed to load this site.";
    show("error-state");
    showToast("Failed to load site", "error");
    return;
  }
  if (!data) return show("empty-state");
  render(data);
  show("site-content");
}

if (typeof document !== "undefined") init();

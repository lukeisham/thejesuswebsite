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
import { getIdentifierLabel } from "./utils/rich-text.js";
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
  const link = (text, identifier) => ({ text, href: safeHref(identifier.external_url) || null });
  // A title hides the number in getIdentifierLabel, so each register has its own line.
  // The registered name shows when a number covers a wider area than the site.
  for (const [label, key] of SITE_REGISTERS) {
    add(`${label} number`, ...identifiers.filter((i) => i[key]).map((i) =>
      link(key === "iaa_number" && i.iaa_location ? `${i[key]} (${i.iaa_location})` : i[key], i)));
  }
  if (site.pleiades_number) {
    add("Pleiades", { text: site.pleiades_number, href: `https://pleiades.stoa.org/places/${encodeURIComponent(site.pleiades_number)}` });
  }
  add("Identifiers", ...identifiers
    .filter((i) => !SITE_REGISTERS.some(([, key]) => i[key] && getIdentifierLabel(i) === i[key]))
    .map((i) => link(getIdentifierLabel(i), i)));
  const website = safeHref(site.website_url);
  if (website) add("Website", { text: new URL(website, "https://thejesuswebsite.org").hostname.replace(/^www\./, ""), href: website });
  if (site.place) add("Place record", { text: site.place.title, href: `/evidence/${encodeURIComponent(site.place.slug)}` });
  return facts;
}

/**
 * The parts of a picture's credit. Parts are divided by " · ", and a part that
 * ends in an https address is a link with the rest of the part as its text,
 * which is how a licence asks for its licence and source to be named.
 *
 * @param {string|null|undefined} credit - `pictures.credit`, as site.model.js sends it.
 * @returns {Array<{text: string, href: string|null}>}
 */
export function creditParts(credit) {
  return (credit ?? "").split(" · ").filter(Boolean).map((part) => {
    const [, text, href] = part.match(/^(.+) (https:\/\/\S+)$/) ?? [];
    return href ? { text, href: safeHref(href) || null } : { text: part, href: null };
  });
}

const byId = (id) => document.getElementById(id);

function show(id) {
  for (const section of ["loading-state", "error-state", "empty-state", "site-content"]) {
    byId(section).hidden = section !== id;
  }
}

function linkNode({ text, href }) {
  if (!href) return document.createTextNode(text);
  return Object.assign(document.createElement("a"), { href, textContent: text });
}

function showCredit(credit) {
  const parts = creditParts(credit);
  byId("site-picture-credit").replaceChildren(
    ...parts.flatMap((part, i) => (i ? [" · ", linkNode(part)] : [linkNode(part)])),
  );
  byId("site-picture-credit").hidden = !parts.length;
}

function factNodes({ label, items }) {
  const term = document.createElement("dt");
  term.textContent = label;
  return [term, ...items.map(({ text, href }) => {
    const value = document.createElement("dd");
    const node = href ? Object.assign(document.createElement("a"), { href }) : value;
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
  if (site.image) {
    Object.assign(byId("site-picture"), { src: site.image, alt: site.image_effective_alt || "", hidden: false });
    showCredit(site.image_credit);
  }
  byId("site-description").replaceChildren(
    Object.assign(document.createElement("p"), { textContent: site.description || "" }),
  );
  byId("site-facts").replaceChildren(...siteFacts(site).flatMap(factNodes));
}

async function init() {
  const slug = getSegment(2);
  const { data, error } = slug ? await getSiteBySlug(slug) : {};
  if (error) {
    if (error.code === "E-PERSIST-004") return show("empty-state");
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

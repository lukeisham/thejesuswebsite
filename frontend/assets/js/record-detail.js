/**
 * Record page of witnesses, apologetics, world events and timeline data: the
 * frontend/resources/<kind>/[slug].html templates. The static head comes from
 * api/services/page-generator.js; this fills the body from GET /<kind>/:slug.
 * A witness also gets the source buttons of witness-links.js, in the
 * `record-links` element that each template carries.
 * Record fields are set as text; only renderRichText and formatMlaCitation,
 * which escape their input, give markup (JS-6). A record with a position also
 * gets a globe from globe/globe-view.js, which only the world event template
 * styles.
 *
 * @module record-detail
 */

import { getApologeticBySlug, getTimelineDataBySlug, getWitnessBySlug, getWorldEventBySlug } from "./api.js";
import { getSegment } from "./utils/router.js";
import { safeHref } from "./utils/safe-url.js";
import { WITNESS_LISTS, renderWitnessLinks, witnessLinks } from "./witness-links.js";
import {
  bodyFromRecord,
  hydrateRichTextVideos,
  registryHref,
  renderRichText,
} from "./utils/rich-text.js";
import { renderFootnoteSection } from "./utils/footnotes.js";
import { formatMlaCitation } from "./utils/mla.js";
import { renderCredit } from "./utils/picture-credit.js";
import { renderCreatedEditedLine } from "./utils/date-format.js";
import { showToast } from "./utils/toasts.js";

// The link text of a "Read more" address. Any other site shows its host name.
const ENCYCLOPEDIAS = {
  "britannica.com": "Encyclopaedia Britannica",
  "encyclopedia.com": "Encyclopedia.com",
  "wikipedia.org": "Wikipedia",
};

const hostName = (href) => new URL(href, "https://thejesuswebsite.org").hostname.replace(/^www\./, "");

function encyclopediaName(href) {
  const host = hostName(href);
  const site = Object.keys(ENCYCLOPEDIAS).find((domain) => host === domain || host.endsWith(`.${domain}`));
  return site ? ENCYCLOPEDIAS[site] : host;
}

// Keyed by the folder in the page address. Each href is a list page that
// api/models/resource.model.js fills. A witness has two, one for each type.
const KINDS = {
  witnesses: {
    noun: "witness",
    read: getWitnessBySlug,
    list: (record) => WITNESS_LISTS[record.witness_type],
    links: witnessLinks,
  },
  apologetics: {
    noun: "apologetic record",
    read: getApologeticBySlug,
    list: () => ({ label: "Apologetics", href: "/resources/apologetics.html" }),
  },
  "world-events": {
    noun: "world event",
    read: getWorldEventBySlug,
    list: () => ({ label: "World Events", href: "/resources/world-events.html" }),
  },
  // Timeline data has no list page, so its trail stops at Resources.
  "timeline-data": {
    noun: "timeline-data record",
    read: getTimelineDataBySlug,
    list: () => null,
  },
};

// Years are signed, and there is no year 0.
const yearText = (year) => (year < 0 ? `${-year} BC` : `AD ${year}`);

/** The years that a timeline-data record supports, or "". */
const yearRange = ({ year_from: from, year_to: to }) =>
  [...new Set([from, to].filter(Number.isInteger).map(yearText))].join(" to ");

/**
 * The fact rows that have a value, in page order.
 *
 * @param {object} record
 * @returns {Array<{label: string, items: Array<{text: string, href: string|null, newTab?: boolean}>}>}
 */
export function recordFacts(record) {
  const facts = [];
  const add = (label, ...items) => {
    const shown = items.filter((item) => item.text);
    if (shown.length) facts.push({ label, items: shown });
  };
  const plain = (value) => ({ text: value || "", href: null });
  add("Author", plain(record.author));
  add("Location", plain(record.location));
  add("Date", plain(record.date_label));
  add("Supports", plain(yearRange(record)));
  add("Note", plain(record.note));
  const more = safeHref(record.encyclopedia_url);
  if (more) add("Read more", { text: encyclopediaName(more), href: more, newTab: true });
  add("Original language", plain(record.original_language));
  add("Reference", plain(record.reference));
  // A witness shows its address as the "Read the full work" button instead.
  const source = record.witness_type ? "" : safeHref(record.source_url);
  if (source) add("Text online", { text: hostName(source), href: source });
  add("Unique identifier", ...(record.numbers ?? []).map(({ text, href, field, value }) => ({
    text,
    href: safeHref(href) || registryHref(field, value) || null,
  })));
  return facts;
}

const byId = (id) => document.getElementById(id);

function show(id) {
  for (const section of ["skeleton-state", "error-state", "empty-state", "record-content"]) {
    byId(section).hidden = section !== id;
  }
}

function factNodes({ label, items }) {
  const term = Object.assign(document.createElement("dt"), { textContent: label });
  return [term, ...items.map(({ text, href, newTab }) => {
    const value = document.createElement("dd");
    const node = href ? Object.assign(document.createElement("a"), { href }) : value;
    // A placeholder address would otherwise replace this page with an empty one.
    if (href === "about:blank") node.target = "_blank";
    if (newTab) Object.assign(node, { target: "_blank", rel: "noopener noreferrer" });
    node.textContent = text;
    if (node !== value) value.append(node);
    return value;
  })];
}

function renderBreadcrumbs(kind, record) {
  const list = kind.list(record);
  const crumb = ({ label, href }) => {
    const item = Object.assign(document.createElement("span"), { className: "breadcrumb-item" });
    if (href) item.append(Object.assign(document.createElement("a"), { href, textContent: label }));
    else Object.assign(item, { className: "breadcrumb-item current", textContent: label });
    return item;
  };
  const crumbs = [{ label: "Home", href: "/" }, { label: "Resources", href: "/resources/" }, list, { label: record.title }]
    .filter(Boolean)
    .map(crumb);
  const divider = () => Object.assign(document.createElement("span"), { className: "breadcrumb-separator", textContent: "/" });
  byId("breadcrumbs").replaceChildren(...crumbs.flatMap((node, i) => (i ? [divider(), node] : [node])));
}

function renderBody(record) {
  const body = bodyFromRecord(record, "description");
  if (!body.value) return;
  const element = byId("record-body");
  element.innerHTML = renderRichText(body.value, {
    mlaSources: record.mla_sources ?? [],
    identifiers: record.identifiers ?? [],
    citationStyle: "parenthetical",
  });
  hydrateRichTextVideos(element);
  renderFootnoteSection(byId("record-footnotes"), byId("record-footnotes-list"), body.value, element);
}

function renderBibliography(record) {
  const items = (record.mla_sources ?? []).flatMap((source) => {
    const citation = formatMlaCitation(source);
    if (!citation) return [];
    const item = Object.assign(document.createElement("li"), { id: `mla-${source.id}` });
    item.innerHTML = citation;
    return [item];
  });
  byId("record-bibliography-list").replaceChildren(...items);
  byId("record-bibliography").hidden = !items.length;
}

// The import is on demand, so a page without a position never fetches the
// coastline. version-assets.js stamps its address at deploy.
async function showGlobe(record) {
  const holder = Object.assign(document.createElement("div"), { className: "globe" });
  byId("record-facts").before(holder);
  try {
    const { mountGlobe } = await import("./globe/globe-view.js");
    mountGlobe(holder, {
      lat: record.map_lat,
      lng: record.map_lng,
      radiusKm: record.map_radius_km,
      label: `Globe showing where this happened${record.location ? `: ${record.location}` : ""}.`,
    });
  } catch (error) {
    console.warn(`record-detail: no globe for "${record.slug}"`, error);
    holder.remove();
  }
}

function render(kind, record) {
  renderBreadcrumbs(kind, record);
  byId("page-h1").textContent = record.title;
  if (record.image) {
    Object.assign(byId("record-picture"), { src: record.image, alt: record.image_effective_alt || "" });
    renderCredit(byId("record-credit"), record.image_credit);
    byId("record-figure").hidden = false;
  }
  byId("record-facts").replaceChildren(...recordFacts(record).flatMap(factNodes));
  if (Number.isFinite(record.map_lat) && Number.isFinite(record.map_lng)) showGlobe(record);
  renderBody(record);
  renderBibliography(record);
  if (kind.links) renderWitnessLinks(byId("record-links"), kind.links(record));
  renderCreatedEditedLine(record.created_at, record.updated_at);
}

function fail(noun) {
  byId("error-state").querySelector(".error-state__message").textContent = `Failed to load this ${noun}.`;
  show("error-state");
  showToast(`Failed to load ${noun}`, "error");
}

async function init() {
  const folder = getSegment(1);
  const slug = getSegment(2);
  if (!Object.hasOwn(KINDS, folder)) return console.warn(`record-detail: no record kind for "${folder}"`);
  const kind = KINDS[folder];
  if (!slug) return show("empty-state");
  const { data, error } = await kind.read(slug);
  if (error) return error.code === "E-PERSIST-004" ? show("empty-state") : fail(kind.noun);
  if (!data) return show("empty-state");
  try {
    render(kind, data);
    show("record-content");
  } catch (renderError) {
    console.error(`record-detail: failed to render "${slug}"`, renderError);
    fail(kind.noun);
  }
}

if (typeof document !== "undefined") init();

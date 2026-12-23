/**
 * Witness page (frontend/resources/witnesses/[slug].html). The static head
 * comes from api/services/page-generator.js; this fills the body from
 * GET /witnesses/:slug. Record fields are set as text; only renderRichText and
 * formatMlaCitation, which escape their input, give markup (JS-6).
 *
 * @module witness-detail
 */

import { getWitnessBySlug } from "./api.js";
import { getSegment } from "./utils/router.js";
import { safeHref } from "./utils/safe-url.js";
import {
  bodyFromRecord,
  getIdentifierLabel,
  hydrateRichTextVideos,
  isManuscriptIdentifier,
  manuscriptEntryHref,
  renderRichText,
} from "./utils/rich-text.js";
import { renderFootnoteSection } from "./utils/footnotes.js";
import { formatMlaCitation } from "./utils/mla.js";
import { renderCredit } from "./utils/picture-credit.js";
import { renderCreatedEditedLine } from "./utils/date-format.js";
import { showToast } from "./utils/toasts.js";

// The list pages that api/models/resource.model.js fills with witnesses.
const LISTS = {
  internal: { label: "Internal Witnesses", href: "/resources/internal-witnesses.html" },
  external: { label: "External Witnesses", href: "/resources/external-witnesses.html" },
};

/**
 * The fact rows that have a value, in page order.
 *
 * @param {object} witness
 * @returns {Array<{label: string, items: Array<{text: string, href: string|null}>}>}
 */
export function witnessFacts(witness) {
  const facts = [];
  const add = (label, ...items) => {
    const shown = items.filter((item) => item.text);
    if (shown.length) facts.push({ label, items: shown });
  };
  const plain = (value) => ({ text: value || "", href: null });
  add("Author", plain(witness.author));
  add("Date", plain(witness.date_label));
  add("Original language", plain(witness.original_language));
  add("Reference", plain(witness.reference));
  const source = safeHref(witness.source_url);
  if (source) add("Text online", { text: new URL(source, "https://thejesuswebsite.org").hostname.replace(/^www\./, ""), href: source });
  add("Identifiers", ...(witness.identifiers ?? []).map((identifier) => ({
    text: getIdentifierLabel(identifier),
    href: (isManuscriptIdentifier(identifier)
      ? manuscriptEntryHref(identifier)
      : safeHref(identifier.external_url)) || null,
  })));
  return facts;
}

const byId = (id) => document.getElementById(id);

function show(id) {
  for (const section of ["skeleton-state", "error-state", "empty-state", "witness-content"]) {
    byId(section).hidden = section !== id;
  }
}

function factNodes({ label, items }) {
  const term = Object.assign(document.createElement("dt"), { textContent: label });
  return [term, ...items.map(({ text, href }) => {
    const value = document.createElement("dd");
    const node = href ? Object.assign(document.createElement("a"), { href }) : value;
    node.textContent = text;
    if (node !== value) value.append(node);
    return value;
  })];
}

function renderBreadcrumbs(witness) {
  const list = LISTS[witness.witness_type];
  const crumb = ({ label, href }) => {
    const item = Object.assign(document.createElement("span"), { className: "breadcrumb-item" });
    if (href) item.append(Object.assign(document.createElement("a"), { href, textContent: label }));
    else Object.assign(item, { className: "breadcrumb-item current", textContent: label });
    return item;
  };
  const crumbs = [{ label: "Home", href: "/" }, { label: "Resources", href: "/resources/" }, list, { label: witness.title }]
    .filter(Boolean)
    .map(crumb);
  const divider = () => Object.assign(document.createElement("span"), { className: "breadcrumb-separator", textContent: "/" });
  byId("breadcrumbs").replaceChildren(...crumbs.flatMap((node, i) => (i ? [divider(), node] : [node])));
}

function renderBody(witness) {
  const body = bodyFromRecord(witness, "description");
  if (!body.value) return;
  const element = byId("witness-body");
  element.innerHTML = renderRichText(body.value, {
    mlaSources: witness.mla_sources ?? [],
    identifiers: witness.identifiers ?? [],
    citationStyle: "parenthetical",
  });
  hydrateRichTextVideos(element);
  renderFootnoteSection(byId("witness-footnotes"), byId("witness-footnotes-list"), body.value, element);
}

function renderBibliography(witness) {
  const items = (witness.mla_sources ?? []).flatMap((source) => {
    const citation = formatMlaCitation(source);
    if (!citation) return [];
    const item = Object.assign(document.createElement("li"), { id: `mla-${source.id}` });
    item.innerHTML = citation;
    return [item];
  });
  byId("witness-bibliography-list").replaceChildren(...items);
  byId("witness-bibliography").hidden = !items.length;
}

function render(witness) {
  renderBreadcrumbs(witness);
  byId("witness-code").textContent = witness.witness_code;
  byId("page-h1").textContent = witness.title;
  if (witness.image) {
    Object.assign(byId("witness-picture"), { src: witness.image, alt: witness.image_effective_alt || "" });
    renderCredit(byId("witness-credit"), witness.image_credit);
    byId("witness-figure").hidden = false;
  }
  byId("witness-facts").replaceChildren(...witnessFacts(witness).flatMap(factNodes));
  renderBody(witness);
  renderBibliography(witness);
  renderCreatedEditedLine(witness.created_at, witness.updated_at);
}

function fail() {
  byId("error-state").querySelector(".error-state__message").textContent = "Failed to load this witness.";
  show("error-state");
  showToast("Failed to load witness", "error");
}

async function init() {
  const slug = getSegment(2);
  if (!slug) return show("empty-state");
  const { data, error } = await getWitnessBySlug(slug);
  if (error) return error.code === "E-PERSIST-004" ? show("empty-state") : fail();
  if (!data) return show("empty-state");
  try {
    render(data);
    show("witness-content");
  } catch (renderError) {
    console.error(`witness-detail: failed to render "${slug}"`, renderError);
    fail();
  }
}

if (typeof document !== "undefined") init();

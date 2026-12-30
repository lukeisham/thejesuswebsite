/**
 * frontend/resources/witness-text.html: one hosted text of a witness, at
 * ?slug=<witness>&text=passage|full. witness-links.js builds that address. The
 * body is stored as a rich-text document; only renderRichText, which escapes
 * its input, gives markup (JS-6).
 *
 * @module witness-text
 */

import { getWitnessBySlug, getWitnessText } from "./api.js";
import { getParams } from "./utils/router.js";
import { renderRichText } from "./utils/rich-text.js";
import { showToast } from "./utils/toasts.js";
import { WITNESS_LISTS, renderWitnessLinks, witnessHref, witnessLinks } from "./witness-links.js";

// The kinds of api/models/witness-text.model.js TEXT_KINDS, as the heading says them.
const KIND_NAMES = { passage: "passage", full: "full work" };

const byId = (id) => document.getElementById(id);

function show(id) {
  for (const section of ["skeleton-state", "error-state", "empty-state", "text-content"]) {
    byId(section).hidden = section !== id;
  }
}

/**
 * Fill the page from a witness and one of its texts.
 *
 * @param {object} record
 * @param {{kind: string, body: string, source_note: string, format_note: string}} text
 * @returns {void}
 */
export function renderText(record, text) {
  const heading = `${record.title}: ${KIND_NAMES[text.kind]}`;
  document.title = `${heading} | The Jesus Website`;
  byId("page-h1").textContent = heading;

  const list = WITNESS_LISTS[record.witness_type];
  Object.assign(byId("crumb-list"), { textContent: list.label, href: list.href });
  Object.assign(byId("crumb-record"), { textContent: record.title, href: witnessHref(record.slug) });

  byId("text-source").textContent = text.source_note;
  byId("text-format").textContent = text.format_note;
  renderWitnessLinks(byId("record-links"), witnessLinks(record, text.kind));

  const body = byId("text-body");
  body.innerHTML = renderRichText(text.body);
  const marked = Boolean(body.querySelector(".text-highlight"));
  byId("highlight-term").hidden = !marked;
  byId("highlight-note").hidden = !marked;
}

function fail() {
  show("error-state");
  showToast("Failed to load the text", "error");
}

async function init() {
  const params = getParams();
  const slug = params.get("slug");
  const kind = params.get("text");
  if (!slug || !Object.hasOwn(KIND_NAMES, kind)) return show("empty-state");

  const [record, text] = await Promise.all([getWitnessBySlug(slug), getWitnessText(slug, kind)]);
  const error = record.error ?? text.error;
  if (error) return error.code === "E-PERSIST-004" ? show("empty-state") : fail();
  try {
    renderText(record.data, text.data);
    show("text-content");
  } catch (renderError) {
    console.error(`witness-text: failed to render "${slug}"`, renderError);
    fail();
  }
}

if (typeof document !== "undefined" && typeof location !== "undefined") init();

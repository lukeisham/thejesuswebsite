/**
 * Renders a version-1 structured body document to safe HTML, and derives
 * its plain text and footnote list. The document is the storage contract
 * between the admin editor and this public renderer: no editor library,
 * library HTML or library model reaches the frontend. The detail pages
 * call it for their bodies, footnotes.js reads its footnote list,
 * verse-links.js links the verses in each text node, ID numbers written with
 * their register's name link to that register, and the names of the
 * published manuscripts a caller passes in link to their Manuscripts page
 * entries.
 *
 * Every text run, caption, alt text and attribute is escaped here (JS-6).
 * Atomic MLA, identifier and footnote nodes resolve against the linked
 * rows the caller passes in; an id with no linked row renders nothing.
 * An unknown block, inline node or mark renders nothing for that node
 * (a mark is dropped, its text kept) and warns, never raw.
 *
 * @module utils/rich-text
 */

import { escapeHTML } from "./escape-html.js";
import { safeHref } from "./safe-url.js";
import { figureCaptionHTML, figureTagSize } from "./figures.js";
import { linkVerseReferences } from "./verse-links.js";
import { aiAttribute } from "./ai-highlight.js";

// Also used by the identifiers panel in evidence-detail.js.
export const EXTERNAL_LINK_ICON =
  '<svg viewBox="0 0 24 24" width="10" height="10" aria-hidden="true" class="identifier-link__icon"><use href="/assets/images/feather-sprite.svg#icon-external-link"/></svg>';

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Read a stored document value: the parsed object, or its JSON text form.
 * Returns null for anything that is not a version-1 document.
 *
 * @param {*} value
 * @returns {{version: 1, blocks: Array<object>}|null}
 */
export function parseRichTextDocument(value) {
  let doc = value;
  if (typeof value === "string") {
    if (!value.trim()) return null;
    try {
      doc = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return null;
  if (doc.version !== 1 || !Array.isArray(doc.blocks)) return null;
  return doc;
}

/**
 * The document value and plain-text shadow of one record field, e.g.
 * bodyFromRecord(essay, "essay_content", ["body"]) reads essay_content /
 * essay_content_plain and falls back to the normalised `body` alias the
 * API also serves.
 *
 * @param {object} record
 * @param {string} field - Stored body field name.
 * @param {string[]} [aliases] - Normalised field names for the same body.
 * @returns {{value: *, plain: (string|null)}}
 */
export function bodyFromRecord(record, field, aliases = []) {
  const source = record && typeof record === "object" ? record : {};
  let value = source[field];
  if (value === undefined || value === null) {
    for (const alias of aliases) {
      if (source[alias] !== undefined && source[alias] !== null) {
        value = source[alias];
        break;
      }
    }
  }
  let plain = source[`${field}_plain`];
  for (const alias of aliases) {
    if (plain === undefined || plain === null) plain = source[`${alias}_plain`];
  }
  return {
    value: value ?? null,
    plain: typeof plain === "string" ? plain : null,
  };
}

function warn(message, detail) {
  console.warn(`rich-text: ${message}`, detail ?? "");
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function textOf(value) {
  return typeof value === "string" ? value : "";
}

/**
 * Render a document to HTML.
 *
 * @param {*} document - Parsed document or its JSON text.
 * @param {object} [options]
 * @param {Array<object>} [options.mlaSources] - Linked MLA rows.
 * @param {Array<object>} [options.identifiers] - Linked identifier rows.
 * @param {'superscript'|'parenthetical'} [options.citationStyle]
 * @param {boolean} [options.standardFigures] - Evidence figure box class.
 * @param {number} [options.figureNumberStart] - First Fig. number, so a
 *   hero picture and body figures can share one sequence.
 * @param {boolean} [options.numberFigures] - Set false where the caller
 *   numbers figures itself (the evidence Pictures section).
 * @param {Object<string, string>} [options.pictureAiUses] - The record's
 *   picture_ai_uses: figure src to the keys marked on that picture.
 * @param {Array<object>} [options.manuscripts] - Published manuscripts as
 *   `GET /api/manuscripts` serves them; each common or technical name that
 *   text runs contain links to its Manuscripts page entry.
 * @returns {string} Safe HTML string.
 */
export function renderRichText(document, options = {}) {
  const doc = parseRichTextDocument(document);
  if (!doc) {
    if (document) warn("not a version-1 document, body not rendered");
    return "";
  }
  const context = {
    mlaMap: rowMap(options.mlaSources),
    idMap: rowMap(options.identifiers),
    citationStyle: options.citationStyle || "superscript",
    standardFigures: Boolean(options.standardFigures),
    figureNumber: Number.isInteger(options.figureNumberStart)
      ? options.figureNumberStart
      : 1,
    numberFigures: options.numberFigures !== false,
    footnoteNumber: 0,
    pictureAiUses: options.pictureAiUses || {},
    manuscriptNames: manuscriptNameMatcher(options.manuscripts),
  };
  return doc.blocks.map((block) => renderBlock(block, context)).join("");
}

function rowMap(rows) {
  const map = new Map();
  for (const row of asArray(rows)) {
    if (row && typeof row.id === "number") map.set(row.id, row);
  }
  return map;
}

function renderBlocks(blocks, context) {
  return asArray(blocks).map((block) => renderBlock(block, context)).join("");
}

function renderBlock(block, context) {
  if (!block || typeof block !== "object") {
    warn("unknown block", block);
    return "";
  }
  switch (block.type) {
    case "paragraph":
      return paragraphHTML(block, context);
    case "heading": {
      const tag = block.level === 2 ? "h3" : "h2";
      return `<${tag}>${renderInline(block.content, context)}</${tag}>`;
    }
    case "pullQuote":
    case "pull-quote":
      return `<aside class="pull-quote">${renderInline(block.content, context)}</aside>`;
    case "blockquote":
      return `<blockquote>${renderBlocks(block.content, context)}</blockquote>`;
    case "bulletList":
    case "bullet-list":
      return renderList(block, context, "ul");
    case "orderedList":
    case "ordered-list":
      return renderList(block, context, "ol");
    case "figure":
      return renderFigure(block, context);
    case "video":
      return renderVideo(block);
    case "table":
      return renderTable(block, context);
    default:
      warn("unknown block type, rendered nothing", block.type);
      return "";
  }
}

// A paragraph whose only words are bold is a subheading line. The print
// sheet drops its first-line indent. CSS cannot select it: :has() with
// :only-child ignores text nodes, so "text <strong>x</strong> text" would match.
const isBreak = (node) => node?.type === "hardBreak" || node?.type === "hard-break";

// A break at either end of a paragraph draws a blank line on top of the
// paragraph gap, so only the breaks between text are drawn.
function trimBreaks(nodes) {
  const start = nodes.findIndex((node) => !isBreak(node));
  if (start === -1) return [];
  return nodes.slice(start, nodes.findLastIndex((node) => !isBreak(node)) + 1);
}

function paragraphHTML(block, context) {
  const content = trimBreaks(asArray(block.content));
  const html = renderInline(content, context);
  return isAllBold(content) ? `<p class="bold-line">${html}</p>` : `<p>${html}</p>`;
}

// A Shift+Enter or a space between bold runs must not count as a
// plain run, or the subheading keeps the print indent.
function isAllBold(nodes) {
  const runs = nodes.filter(
    (node) =>
      !(node?.type === "text" && textOf(node.text).trim() === "") &&
      !isBreak(node),
  );
  return (
    runs.length > 0 &&
    runs.every(
      (node) =>
        node.type === "text" &&
        normaliseMarks(node).some((mark) => mark.type === "bold"),
    )
  );
}

function renderList(block, context, tag) {
  const start =
    tag === "ol" && Number.isInteger(block.start) && block.start !== 1
      ? ` start="${block.start}"`
      : "";
  const items = asArray(block.items)
    .map((item) => `<li>${renderListItem(item, context)}</li>`)
    .join("");
  return `<${tag}${start}>${items}</${tag}>`;
}

// An item is an inline array; a {content} wrapper and a block array are
// accepted so a stored item never loses its text to a shape slip.
function renderListItem(item, context) {
  if (Array.isArray(item)) {
    if (item.length && isBlockNode(item[0])) return renderBlocks(item, context);
    return renderInline(item, context);
  }
  if (item && Array.isArray(item.content)) {
    if (item.content.length && isBlockNode(item.content[0])) {
      return renderBlocks(item.content, context);
    }
    return renderInline(item.content, context);
  }
  warn("unknown list item, rendered nothing", item);
  return "";
}

const BLOCK_TYPES = new Set([
  "paragraph", "heading", "pullQuote", "pull-quote", "blockquote",
  "bulletList", "bullet-list", "orderedList", "ordered-list",
  "figure", "video", "table",
]);

function isBlockNode(node) {
  return Boolean(node && BLOCK_TYPES.has(node.type));
}

function renderInline(nodes, context) {
  return asArray(nodes).map((node) => renderInlineNode(node, context)).join("");
}

function renderInlineNode(node, context) {
  if (!node || typeof node !== "object") {
    warn("unknown inline node", node);
    return "";
  }
  switch (node.type) {
    case "text":
      return renderTextNode(node, context);
    case "hardBreak":
    case "hard-break":
      return "<br>";
    case "mla":
      return renderMlaNode(node, context);
    case "identifier":
      return renderIdentifierNode(node, context);
    case "footnote":
      context.footnoteNumber += 1;
      return footnoteLinkHTML(context.footnoteNumber);
    default:
      warn("unknown inline type, rendered nothing", node.type);
      return "";
  }
}

function footnoteLinkHTML(n) {
  return (
    `<span class="sr-only">&hairsp;</span>` +
    `<sup class="inline-citation"><a href="#fn-${n}" id="fnref-${n}">${n}</a></sup>` +
    `<span class="sr-only">&hairsp;</span>`
  );
}

// Marks arrive as an array of {type} objects (a link mark carries href),
// or as a {bold: true, link: {href}} map; both read the same here.
function normaliseMarks(node) {
  const marks = [];
  if (Array.isArray(node.marks)) {
    for (const mark of node.marks) {
      if (typeof mark === "string") marks.push({ type: mark });
      else if (mark && typeof mark.type === "string") marks.push(mark);
      else warn("unknown mark, dropped", mark);
    }
  } else if (node.marks && typeof node.marks === "object") {
    for (const [type, value] of Object.entries(node.marks)) {
      if (!value) continue;
      marks.push(
        type === "link"
          ? { type, href: typeof value === "string" ? value : value.href }
          : { type },
      );
    }
  }
  for (const type of ["bold", "italic", "highlight"]) {
    if (node[type] === true) marks.push({ type });
  }
  return marks;
}

// The ID numbers that article text writes out, each after the name of its
// register. The name is required, so a bare number is never read as an ID.
const TEXT_IDS = [
  ["wikidata_id", "Wikidata (?:item )?Q\\d+"],
  ["pleiades_number", "Pleiades \\d+"],
  ["lccn", "(?:Library of Congress|LCCN) [a-z]{0,3}\\d{8,10}"],
  ["manuscript_ga_number", "GA (?:[PL]\\d+|\\d+)"],
];
const TEXT_ID_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${TEXT_IDS.map(([, pattern]) => `(${pattern})`).join("|")})(?![\\p{L}\\p{N}])`,
  "gu",
);

// The links already in the text are left alone: a link inside a link is invalid HTML.
function linkTextIds(html) {
  return html
    .split(/(<a\b[^>]*>.*?<\/a>)/s)
    .map((part, index) => (index % 2 ? part : part.replace(TEXT_ID_PATTERN, textIdLink)))
    .join("");
}

function textIdLink(match, ...groups) {
  const [field] = TEXT_IDS[groups.findIndex(Boolean)];
  const href = registryHref(field, match.slice(match.lastIndexOf(" ") + 1));
  if (!href) return match;
  return `<a href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">${match}</a>`;
}

function renderTextNode(node, context) {
  let html = escapeHTML(textOf(node.text));
  // Wrap inside-out in a fixed order so output is stable whatever order
  // the marks were stored in: link outermost, then highlight, bold, italic.
  const marks = normaliseMarks(node);
  const has = (type) => marks.find((mark) => mark.type === type);
  // A link mark already wraps this text, and a link inside a link is invalid HTML.
  // A reference or name split across two text nodes stays plain: each node is
  // linked alone. Manuscript names link first, so verse-links.js leaves the
  // text inside those links alone.
  if (!has("link")) {
    html = linkTextIds(linkVerseReferences(linkManuscriptNames(html, context.manuscriptNames)));
  }
  for (const mark of marks) {
    if (!["bold", "italic", "highlight", "link", "ai"].includes(mark.type)) {
      warn("unknown mark, dropped", mark.type);
    }
  }
  if (has("italic")) html = `<em>${html}</em>`;
  if (has("bold")) html = `<strong>${html}</strong>`;
  if (has("highlight")) html = `<span class="text-highlight">${html}</span>`;
  const link = has("link");
  if (link) {
    const href = safeHref(link.href);
    if (href) {
      const external = /^https?:/i.test(href)
        ? ' rel="noopener noreferrer"'
        : "";
      html = `<a href="${escapeHTML(href)}"${external}>${html}</a>`;
    } else {
      warn("link href not allowed, rendered unlinked", link.href);
    }
  }
  // Outermost, so that the colour also covers a link inside the run.
  const ai = aiAttribute(has("ai")?.uses);
  if (ai) html = `<span${ai}>${html}</span>`;
  return html;
}

function formatMlaAuthor(source) {
  return (
    source.mla_book_author ||
    source.mla_journal_article_author ||
    source.mla_website_author ||
    ""
  );
}

function renderMlaNode(node, context) {
  const id = node.sourceId ?? node.id;
  const source = context.mlaMap.get(id);
  if (!source) {
    warn("MLA node with no linked source, rendered nothing", id);
    return "";
  }
  const author = formatMlaAuthor(source);
  if (context.citationStyle === "parenthetical") {
    const label = author || `Source ${id}`;
    return `<span class="inline-citation inline-citation--parenthetical">(${escapeHTML(label)})</span>`;
  }
  const label = author ? escapeHTML(author) : String(id);
  return (
    `<span class="sr-only">&hairsp;</span>` +
    `<sup class="inline-citation"><a href="#mla-${escapeHTML(id)}">${label}</a></sup>` +
    `<span class="sr-only">&hairsp;</span>`
  );
}

function identifierText(value) {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * A manuscript identifier carries a common name (`manuscript_title`), a
 * technical name (`manuscript_number`), or both.
 *
 * @param {object} identifier
 * @returns {boolean}
 */
export function isManuscriptIdentifier(identifier) {
  return Boolean(
    identifier &&
      (identifierText(identifier.manuscript_title) ||
        identifierText(identifier.manuscript_number)),
  );
}

/**
 * The Manuscripts page anchor for a published manuscript. A draft
 * (`published_draft` is not 1) has no public entry yet, so it returns ""
 * and the mention renders unlinked. Shared with the evidence-detail.js
 * identifiers panel, so the two renderers cannot drift.
 *
 * @param {object} identifier
 * @returns {string}
 */
export function manuscriptEntryHref(identifier) {
  if (!isManuscriptIdentifier(identifier)) return "";
  if (identifier.published_draft !== 1) return "";
  return manuscriptPageHref(identifier.id);
}

// The anchor format is the public contract with manuscriptEntryId in
// manuscripts.js, which writes the id each entry carries.
function manuscriptPageHref(id) {
  if (!Number.isInteger(id)) return "";
  return `/resources/manuscripts.html#manuscript-${id}`;
}

// The names to find, longest first so "Codex Sinaiticus" wins over a
// shorter name inside it. Names are matched in their escaped form because
// the text they are found in is already escaped. A name counts only where
// no letter or digit touches either end, so "4Q11" stays plain in "4Q110".
function manuscriptNameMatcher(manuscripts) {
  const hrefByName = new Map();
  for (const manuscript of asArray(manuscripts)) {
    const href = manuscriptPageHref(manuscript?.id);
    if (!href) continue;
    for (const name of [manuscript.common_name, manuscript.technical_name]) {
      const escaped = escapeHTML(identifierText(name));
      if (escaped && !hrefByName.has(escaped)) hrefByName.set(escaped, href);
    }
  }
  if (!hrefByName.size) return null;
  const alternation = [...hrefByName.keys()]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return {
    pattern: new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternation})(?![\\p{L}\\p{N}])`, "gu"),
    hrefByName,
  };
}

// Same-tab, like a manuscript badge: the entry is on this site.
function linkManuscriptNames(html, matcher) {
  if (!matcher) return html;
  return html.replace(
    matcher.pattern,
    (name) => `<a href="${escapeHTML(matcher.hrefByName.get(name))}">${name}</a>`,
  );
}

// Where each kind of number is looked up: the value it must look like, and its
// address. A value that does not match gets no link, so a typing slip never
// sends a reader to a wrong record. about:blank holds the place of a register
// whose record addresses are not known. The order is the preference when a row
// is labelled by its title or name and holds several numbers.
const PLACEHOLDER = [/\S/, () => "about:blank"];
const REGISTRIES = {
  pleiades_number: [/^\d+$/, (v) => `https://pleiades.stoa.org/places/${v}`],
  viaf_number: [/^\d+$/, (v) => `https://viaf.org/viaf/${v}`],
  orcid_id: [/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/, (v) => `https://orcid.org/${v}`],
  wikidata_id: [/^Q\d+$/, (v) => `https://www.wikidata.org/wiki/${v}`],
  trismegistos_number: [/^\d+$/, (v) => `https://www.trismegistos.org/text/${v}`],
  trismegistos_person_number: [/^\d+$/, (v) => `https://www.trismegistos.org/person/${v}`],
  isbn: [/^(?:[\d -]{9,}[\dXx])$/, (v) => `https://search.worldcat.org/isbn/${v.replace(/[ -]/g, "")}`],
  // The DOI field is free citation text, so only a bare DOI, a "doi:" form or a
  // doi.org address is read as one.
  doi: [
    /^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)?10\.\d{4,9}\/\S+$/i,
    (v) => `https://doi.org/${v.slice(v.indexOf("10.")).split("/").map(encodeURIComponent).join("/")}`,
  ],
  // Manuscript library records, linked by the Manuscripts page. The API refuses
  // any other shape (LIBRARY_ID_SHAPES in api/routes/manuscripts.js).
  csntm_id: [/^MNTGRC[A-Z0-9]+(?:_\d+)?$/, (v) => `https://collections.csntm.org/manuscripts/${v}`],
  dss_id: [
    /^[A-Za-z0-9][A-Za-z0-9 ._]*-\d+$/,
    (v) => `https://www.deadseascrolls.org.il/explore-the-archive/manuscript/${encodeURIComponent(v)}`,
  ],
  // The INTF document ID is a digit for the class (1 papyrus, 2 majuscule,
  // 3 minuscule, 4 lectionary) and the number in four digits.
  manuscript_ga_number: [
    /^(?:P[1-9]\d{0,2}|0[1-9]\d{0,3}|[1-9]\d{0,3}|L[1-9]\d{0,3})$/,
    (v) => {
      const group = v.startsWith("P") ? 1 : v.startsWith("L") ? 4 : v.startsWith("0") ? 2 : 3;
      return `https://ntvmr.uni-muenster.de/manuscript-workspace?docID=${group}${String(Number(v.replace(/^[PL]/, ""))).padStart(4, "0")}`;
    },
  ],
  // Library of Congress control numbers, of a name or a book.
  lccn: [/^(?:[a-z]{1,3})?(?:\d{8}|\d{10})$/, (v) => `https://lccn.loc.gov/${v}`],
  edh_id: [/^HD\d{6}$/, (v) => `https://edh.ub.uni-heidelberg.de/edh/inschrift/${v}`],
  phi_number: [/^\d+$/, (v) => `https://inscriptions.packhum.org/text/${v}`],
  edr_id: [/^EDR\d{6}$/, (v) => `http://www.edr-edr.it/edr_programmi/res_complex_comune.php?do=book&id_nr=${v}`],
  edb_number: [/^\d+$/, (v) => `https://www.edb.uniba.it/epigraph/${v}`],
  hgv_number: [/^\d+[a-z]?$/, (v) => `https://papyri.info/hgv/${v}`],
  ddbdp_id: [/^[a-z0-9.]+;[a-z0-9]*;[A-Za-z0-9._-]+$/, (v) => `https://papyri.info/ddbdp/${v}`],
  rpc_number: [/^\d+\/\d+$/, (v) => `https://rpc.ashmus.ox.ac.uk/coins/${v}`],
  diktyon_id: [/^\d+$/, (v) => `https://pinakes.irht.cnrs.fr/notices/cote/${v}/`],
  iaa_number: PLACEHOLDER,
  mega_jordan_number: PLACEHOLDER,
  chinese_historical_number: PLACEHOLDER,
};

/**
 * The registry page of one number, or "" when the kind has none or the value
 * is not a number of that kind. The result is safe as an href: it is built
 * here, so it does not pass safeHref(), which refuses about:blank.
 *
 * @param {string} field - An identifiers column name, or "doi".
 * @param {*} value
 * @returns {string}
 */
export function registryHref(field, value) {
  const text = String(value ?? "").trim();
  const [shape, address] = REGISTRIES[field] ?? [];
  return shape?.test(text) ? address(text) : "";
}

// Numbers that can label a badge and have no registry page yet. A badge that
// shows one must not link to another number's registry.
const UNLINKED_NUMBERS = [
  "eamena_number", "lgpn_id", "pir_reference",
  "edcs_id", "cil_reference", "ig_reference", "seg_reference", "ae_reference", "ldab_number", "ric_reference",
];

/**
 * Where an identifier links: the webpage the admin typed, else the registry of
 * the number it shows, else (for a title or name) of the first number it holds.
 * Manuscripts use manuscriptEntryHref instead.
 *
 * @param {object} identifier
 * @returns {string} "" when there is nowhere to link.
 */
export function identifierHref(identifier) {
  const typed = safeHref(identifier?.external_url);
  if (typed) return typed;
  const label = getIdentifierLabel(identifier);
  const fields = Object.keys(REGISTRIES);
  const shown = [...fields, ...UNLINKED_NUMBERS].find((f) => identifier?.[f] && String(identifier[f]) === label);
  if (shown) return registryHref(shown, label);
  for (const field of fields) {
    const href = registryHref(field, identifier?.[field]);
    if (href) return href;
  }
  return "";
}

/**
 * Fill a detail page's DOI line, linked to doi.org when the text is a DOI.
 *
 * @param {HTMLElement} element
 * @param {string|null} doi
 * @returns {void}
 */
export function showDoi(element, doi) {
  element.hidden = !doi;
  if (!doi) return;
  const href = registryHref("doi", doi);
  if (!href) {
    element.textContent = `DOI: ${doi}`;
    return;
  }
  const link = Object.assign(document.createElement("a"), { href, target: "_blank", rel: "noopener noreferrer", textContent: doi });
  element.replaceChildren("DOI: ", link);
}

/**
 * The label of an identifier. A manuscript reads by its common name, else
 * its technical name; the generic `title` never overrides either, so
 * renaming a manuscript corrects every mention. Any other identifier reads
 * by the admin's title, else a type-specific field. Shared with the
 * evidence-detail.js identifiers panel, so both read the same.
 *
 * @param {object} identifier
 * @returns {string}
 */
export function getIdentifierLabel(identifier) {
  if (!identifier) return "";
  if (isManuscriptIdentifier(identifier)) {
    return (
      identifierText(identifier.manuscript_title) ||
      identifierText(identifier.manuscript_number)
    );
  }
  return (
    identifier.title ||
    identifier.iaa_number ||
    identifier.pleiades_name ||
    identifier.pleiades_number ||
    identifier.mega_jordan_number ||
    identifier.eamena_number ||
    identifier.viaf_number ||
    identifier.chinese_historical_number ||
    identifier.trismegistos_number ||
    identifier.orcid_id ||
    identifier.wikidata_id ||
    identifier.trismegistos_person_number ||
    identifier.lgpn_id ||
    identifier.pir_reference ||
    identifier.edh_id ||
    identifier.edcs_id ||
    identifier.phi_number ||
    identifier.edr_id ||
    identifier.edb_number ||
    identifier.cil_reference ||
    identifier.ig_reference ||
    identifier.seg_reference ||
    identifier.ae_reference ||
    identifier.ldab_number ||
    identifier.hgv_number ||
    identifier.ddbdp_id ||
    identifier.rpc_number ||
    identifier.ric_reference ||
    identifier.diktyon_id ||
    identifier.doi ||
    identifier.source_title ||
    identifier.event_name ||
    identifier.individual ||
    identifier.isbn_book_title ||
    identifier.isbn ||
    identifier.label ||
    ""
  );
}

function renderIdentifierNode(node, context) {
  const id = node.identifierId ?? node.id;
  const identifier = context.idMap.get(id);
  if (!identifier) {
    warn("identifier node with no linked row, rendered nothing", id);
    return "";
  }
  const label = getIdentifierLabel(identifier);
  if (!label) return "";
  const badge = `<span class="inline-identifier">${escapeHTML(label)}</span>`;
  let content = badge;
  if (isManuscriptIdentifier(identifier)) {
    const entryHref = manuscriptEntryHref(identifier);
    if (entryHref) {
      content = `<a href="${escapeHTML(entryHref)}" class="identifier-link" aria-label="${escapeHTML(`${label} — manuscript entry on the Manuscripts page`)}">${badge}</a>`;
    }
  } else {
    const href = identifierHref(identifier);
    if (href) {
      content = `<a href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer" class="identifier-link">${badge}${EXTERNAL_LINK_ICON}</a>`;
    }
  }
  return (
    `<span class="sr-only">&hairsp;</span>` +
    content +
    `<span class="sr-only">&hairsp;</span>`
  );
}

// A figure src is a stored path, never a URL or an SVG (the picture
// contract). Anything else renders nothing rather than hot-linking.
function isStoredPicturePath(src) {
  return (
    typeof src === "string" &&
    src.length > 0 &&
    !/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(src) &&
    !/^[a-z][a-z0-9+.-]*:/i.test(src) &&
    !/\.svg(?:[?#]|$)/i.test(src)
  );
}

function figureSize(size) {
  if (typeof size === "string") {
    const match = /^([1-9]\d*)x([1-9]\d*)$/.exec(size.trim());
    if (match) return { width: Number(match[1]), height: Number(match[2]) };
  }
  if (size && typeof size === "object") {
    const width = Number(size.width);
    const height = Number(size.height);
    if (width > 0 && height > 0) return { width, height };
  }
  return { width: null, height: null };
}

/**
 * Render one figure node. Exported for the evidence Pictures section,
 * which extracts figures from the description and numbers them itself.
 *
 * @param {object} node - Figure node.
 * @param {object} [options]
 * @param {number|null} [options.number] - Fig. number, or null for none.
 * @param {boolean} [options.standardFigures]
 * @returns {string} Safe HTML string.
 */
export function renderRichTextFigure(node, options = {}) {
  if (!node || !isStoredPicturePath(node.src)) {
    warn("figure with no stored picture path, rendered nothing", node?.src);
    return "";
  }
  const caption = textOf(node.caption);
  const credit = textOf(node.credit);
  // An absent alt and an explicitly blank alt both render no alt text: the
  // insert flow copies the registry alt into the node, and the caption
  // never stands in for it here (the two have different jobs).
  const alt = textOf(node.alt);
  let figureClass = "";
  if (node.align === "left") figureClass = ' class="figure-align-left"';
  else if (node.align === "right") figureClass = ' class="figure-align-right"';
  else if (options.standardFigures) figureClass = ' class="figure-standard"';

  const stored = figureSize(node.size);
  const size = figureTagSize(
    stored.width,
    stored.height,
    figureClass === ' class="figure-standard"',
  );
  const storedAttr = size.stored ? " data-stored-size" : "";

  const figcaption = figureCaptionHTML({
    caption,
    credit,
    number: options.number,
  });

  const ai = aiAttribute(node.aiUses, options.pictureAiUses?.[node.src]);
  return `<figure${figureClass}${ai}><img src="${escapeHTML(node.src)}" alt="${escapeHTML(alt)}" loading="lazy"${storedAttr} width="${size.width}" height="${size.height}">${figcaption}</figure>`;
}

function renderFigure(block, context) {
  const number = context.numberFigures ? context.figureNumber : null;
  const html = renderRichTextFigure(block, {
    number,
    standardFigures: context.standardFigures,
    pictureAiUses: context.pictureAiUses,
  });
  if (html && context.numberFigures) context.figureNumber += 1;
  return html;
}

// Click-to-play: nothing is requested from YouTube until the visitor
// presses the button. hydrateRichTextVideos() wires the press after the
// HTML is in the page.
function renderVideo(block) {
  const id = block.videoId ?? block.id;
  const title = textOf(block.title);
  if (!VIDEO_ID.test(id || "")) {
    warn("video with no valid id, rendered nothing", id);
    return "";
  }
  return (
    `<div class="video-embed"${aiAttribute(block.aiUses)}><button type="button" class="video-embed__play" ` +
    `data-video-id="${escapeHTML(id)}" data-video-title="${escapeHTML(title)}">` +
    `<span class="video-embed__title">Play video: ${escapeHTML(title)}</span>` +
    `<span class="video-embed__note">Loads the player from YouTube</span>` +
    `</button></div>`
  );
}

/**
 * Wire the click-to-play buttons renderRichText() emitted inside a
 * container. Call after the body HTML is in the page.
 *
 * @param {Element|null} container
 * @returns {void}
 */
export function hydrateRichTextVideos(container) {
  if (!container || typeof container.querySelectorAll !== "function") return;
  for (const button of container.querySelectorAll(
    ".video-embed__play[data-video-id]",
  )) {
    if (button.dataset.richTextWired) continue;
    button.dataset.richTextWired = "1";
    button.addEventListener("click", () => {
      const box = button.closest(".video-embed") || button.parentElement;
      const player = document.createElement("iframe");
      player.src =
        `https://www.youtube-nocookie.com/embed/${button.dataset.videoId}` +
        "?autoplay=1";
      player.title = button.dataset.videoTitle || "";
      player.allow = "autoplay; encrypted-media; picture-in-picture";
      player.allowFullscreen = true;
      // YouTube refuses to play when it receives no referrer.
      player.referrerPolicy = "strict-origin-when-cross-origin";
      box.replaceChildren(player);
      player.focus();
    });
  }
}

function tableRows(block) {
  return asArray(block.rows).map((row) =>
    Array.isArray(row) ? row : asArray(row?.cells),
  );
}

// A stored colwidth is one width per spanned column: percentages (a
// spanned subset sums to at most 100) or pixels. The cell renders the
// sum of its columns, as a percentage when that sum is at most 100 —
// the scalar rule below — and in pixels otherwise. A bare number or a
// "N%"/"Npx" string is read the same way.
function cellWidth(colwidth) {
  if (Array.isArray(colwidth)) {
    if (!colwidth.length || colwidth.some(
      (width) => typeof width !== "number" || !Number.isFinite(width) || width <= 0,
    )) {
      return "";
    }
    const sum = colwidth.reduce((total, width) => total + width, 0);
    return sum <= 100
      ? `${Number(sum.toFixed(2))}%`
      : `${Math.round(sum)}px`;
  }
  if (typeof colwidth === "number" && Number.isFinite(colwidth) && colwidth > 0) {
    return colwidth <= 100 ? `${colwidth}%` : `${Math.round(colwidth)}px`;
  }
  if (typeof colwidth === "string" && /^\d+(?:\.\d+)?(?:%|px)$/.test(colwidth.trim())) {
    return colwidth.trim();
  }
  return "";
}

function renderTable(block, context) {
  const rows = tableRows(block);
  if (!rows.length) return "";
  const hasWidths = rows.some((row) =>
    row.some((cell) => cell && cellWidth(cell.colwidth)),
  );
  const tableClass = hasWidths
    ? "content-table content-table--fixed"
    : "content-table";

  const renderCell = (cell) => {
    if (!cell || typeof cell !== "object") {
      warn("unknown table cell, rendered empty", cell);
      return "<td></td>";
    }
    const tag = cell.header ? "th" : "td";
    const attrs = [];
    const colspan = Number(cell.colspan);
    const rowspan = Number(cell.rowspan);
    if (Number.isInteger(colspan) && colspan > 1) attrs.push(`colspan="${colspan}"`);
    if (Number.isInteger(rowspan) && rowspan > 1) attrs.push(`rowspan="${rowspan}"`);
    const styles = [];
    if (["center", "right"].includes(cell.align)) {
      styles.push(`text-align:${cell.align}`);
    }
    const width = cellWidth(cell.colwidth);
    if (width) styles.push(`width:${width}`);
    if (styles.length) attrs.push(`style="${styles.join(";")}"`);
    const content = asArray(cell.content);
    // A lone paragraph renders as its inline content; richer cell blocks
    // keep their tags.
    const inner =
      content.length === 1 && content[0]?.type === "paragraph"
        ? renderInline(content[0].content, context)
        : content.length && !isBlockNode(content[0])
          ? renderInline(content, context)
          : renderBlocks(content, context);
    return `<${tag}${attrs.length ? ` ${attrs.join(" ")}` : ""}>${inner}</${tag}>`;
  };

  const firstRowIsHeader =
    rows[0].length > 0 && rows[0].every((cell) => cell && cell.header);
  const head = firstRowIsHeader
    ? `<thead><tr>${rows[0].map(renderCell).join("")}</tr></thead>`
    : "";
  const bodyRows = firstRowIsHeader ? rows.slice(1) : rows;
  const body = `<tbody>${bodyRows
    .map((row) => `<tr>${row.map(renderCell).join("")}</tr>`)
    .join("")}</tbody>`;
  return `<table class="${tableClass}"${aiAttribute(block.aiUses)}>${head}${body}</table>`;
}

/**
 * The footnote nodes of a document in body order, as the {content} list
 * utils/footnotes.js renders. Each node is its own note: two nodes with
 * the same text are two notes, numbered where they stand. The numbering
 * here is the numbering renderRichText() links to (fn-N / fnref-N).
 *
 * @param {*} document
 * @returns {Array<{content: string}>}
 */
export function collectRichTextFootnotes(document) {
  const doc = parseRichTextDocument(document);
  if (!doc) return [];
  const notes = [];
  walkBlocks(doc.blocks, (node) => {
    if (node.type === "footnote") {
      notes.push({ content: footnoteText(node) });
    }
  });
  return notes;
}

function footnoteText(node) {
  if (typeof node.text === "string") return node.text;
  if (typeof node.content === "string") return node.content;
  return inlinePlainText(node.content);
}

// Depth-first in document order, visiting inline nodes inside every
// block kind, so footnote numbering matches the rendered body.
function walkBlocks(blocks, visitInline) {
  for (const block of asArray(blocks)) {
    if (!block || typeof block !== "object") continue;
    switch (block.type) {
      case "paragraph":
      case "heading":
      case "pullQuote":
      case "pull-quote":
        asArray(block.content).forEach(visitInline);
        break;
      case "blockquote":
        walkBlocks(block.content, visitInline);
        break;
      case "bulletList":
      case "bullet-list":
      case "orderedList":
      case "ordered-list":
        for (const item of asArray(block.items)) {
          const content = Array.isArray(item) ? item : item?.content;
          if (Array.isArray(content) && content.length && isBlockNode(content[0])) {
            walkBlocks(content, visitInline);
          } else {
            asArray(content).forEach(visitInline);
          }
        }
        break;
      case "table":
        for (const row of tableRows(block)) {
          for (const cell of row) walkBlocks(cell?.content, visitInline);
        }
        break;
      default:
        break;
    }
  }
}

/**
 * Split the figure blocks out of a document, for the evidence Pictures
 * section: the figures in document order, and a copy of the document
 * with those blocks removed so the description does not draw them twice.
 * Figures nested in a blockquote or table cell stay where they are.
 *
 * @param {*} document
 * @returns {{figures: Array<object>, document: object|null}}
 */
export function extractRichTextFigures(document) {
  const doc = parseRichTextDocument(document);
  if (!doc) return { figures: [], document: null };
  const figures = [];
  const blocks = [];
  for (const block of doc.blocks) {
    if (block?.type === "figure") figures.push(block);
    else blocks.push(block);
  }
  return { figures, document: { version: 1, blocks } };
}

// `footnotes` is false for a teaser, which must not show footnote text inline.
function inlinePlainText(nodes, footnotes) {
  return asArray(nodes)
    .map((node) => {
      if (!node || typeof node !== "object") return "";
      if (node.type === "text") return textOf(node.text);
      if (node.type === "hardBreak" || node.type === "hard-break") return "\n";
      if (node.type === "footnote") return footnotes ? footnoteText(node) : "";
      return "";
    })
    .join("");
}

function blockPlainText(block, footnotes) {
  if (!block || typeof block !== "object") return "";
  switch (block.type) {
    case "paragraph":
    case "heading":
    case "pullQuote":
    case "pull-quote":
      return inlinePlainText(block.content, footnotes);
    case "blockquote":
      return asArray(block.content)
        .map((child) => blockPlainText(child, footnotes))
        .filter(Boolean)
        .join("\n\n");
    case "bulletList":
    case "bullet-list":
    case "orderedList":
    case "ordered-list":
      return asArray(block.items)
        .map((item) => {
          const content = Array.isArray(item) ? item : item?.content;
          if (Array.isArray(content) && content.length && isBlockNode(content[0])) {
            return content
              .map((child) => blockPlainText(child, footnotes))
              .filter(Boolean)
              .join("\n");
          }
          return inlinePlainText(content, footnotes);
        })
        .filter(Boolean)
        .join("\n");
    case "figure":
      // Plain text drops the italic marks and link addresses that figures.js draws.
      return [textOf(block.caption), textOf(block.credit)]
        .filter(Boolean)
        .join(" — ")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/ https:\/\/\S+/g, "");
    case "video":
      return textOf(block.title);
    case "table":
      return tableRows(block)
        .map((row) =>
          row
            .map((cell) =>
              asArray(cell?.content)
                .map((child) => blockPlainText(child, footnotes))
                .filter(Boolean)
                .join(" "),
            )
            .join(" | "),
        )
        .filter(Boolean)
        .join("\n");
    default:
      warn("unknown block type, no plain text", block.type);
      return "";
  }
}

/**
 * The plain-text form of a document: paragraphs, headings, list items,
 * table cells, captions and footnote text, with no markup or syntax.
 * This is the text the plain-text shadow column carries; excerpts and
 * meta descriptions read that shadow, and this export covers a document
 * that arrives without one. A teaser passes `{footnotes: false}`: the
 * shadow holds footnote text inline, so a teaser must come from the document.
 *
 * @param {*} document
 * @param {{footnotes?: boolean}} [options]
 * @returns {string}
 */
export function richTextPlainText(document, { footnotes = true } = {}) {
  const doc = parseRichTextDocument(document);
  if (!doc) return "";
  return doc.blocks
    .map((block) => blockPlainText(block, footnotes))
    .filter(Boolean)
    .join("\n\n");
}

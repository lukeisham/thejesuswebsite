/**
 * The body renderer of the public detail pages (essay, response,
 * historiography, blog, challenge and evidence scripts). A document body goes
 * to rich-text.js and verse links come from verse-links.js. The rules shared
 * with other files are in setup/ARCHITECTURE/public-text-helpers.md.
 *
 * @module utils/content-markers
 */

import {
  FIGURE_SHORTCODE_PATTERN,
  decodeFigureAttribute,
  figureTagSize,
} from "./figure-shortcodes.js";
import { figureAltText, figureCaptionHTML } from "./figures.js";
import { renderMarkdown } from "./markdown.js";
import { escapeHTML } from "./escape-html.js";
import { safeHref } from "./safe-url.js";
import { linkVerseReferences } from "./verse-links.js";
import {
  renderRichText,
  getIdentifierLabel,
  isManuscriptIdentifier,
  manuscriptEntryHref,
  EXTERNAL_LINK_ICON,
} from "./rich-text.js";

// The identifier label, manuscript rule and external-link icon live in
// rich-text.js, which both renderers share; re-exported here so existing
// callers (evidence-detail.js) keep their import path.
export {
  getIdentifierLabel,
  isManuscriptIdentifier,
  manuscriptEntryHref,
  EXTERNAL_LINK_ICON,
};

/**
 * Turns body text into HTML for essays, responses, historiography, blog,
 * challenge and evidence pages: [figure], [pullquote] and the inline markers
 * (grammar: setup/STYLE_GUIDE/content_shortcodes.md).
 *
 * Takes raw text, or runs it through renderMarkdown() first (`useMarkdown`).
 * Raw text is escaped here. Markdown output is already escaped and must not be
 * escaped again. A marker whose id is not in the linked arrays renders nothing.
 *
 * [fn:N] is the 1-based position in the footnote list, not a row id, because
 * saving re-inserts footnote rows. markdown.js and excerpt.js list the marker
 * too and must stay in step.
 *
 * @param {string|object} text - Raw body text, markdown-rendered HTML with
 *   shortcode markers preserved, or a version-1 document (object or JSON
 *   text) when options.format is "document".
 * @param {object} options
 * @param {Array<{id: number, citation?: string, author?: string, title?: string, ...}>} [options.mlaSources]
 * @param {Array<{id: number, label?: string, ...}>} [options.identifiers]
 * @param {Array<{content: string}>} [options.footnotes] - The item's footnotes in
 *   list order. A [fn:N] marker outside 1..footnotes.length renders nothing.
 * @param {'superscript'|'parenthetical'} [options.citationStyle='superscript']
 * @param {boolean} [options.pullQuotes=false] - Enable [pullquote] shortcode (blog only).
 *   Without it a [pullquote] stays literal text (escaped by renderMarkdown or Step 4).
 * @param {boolean} [options.useMarkdown=false] - Run text through renderMarkdown()
 *   first, gaining bold/italic/headings/lists/tables/blockquotes. Shortcode
 *   markers survive the round-trip (renderMarkdown preserves them via
 *   escapePreservingMarkers), so [figure]/[mla:N]/[id:N] resolution below is
 *   unaffected.
 * @param {boolean} [options.standardFigures=false] - Give non-aligned figures
 *   class="figure-standard" (Style Guide §8). Only evidence pages set it.
 * @param {string} [options.format] - The record's declared body format:
 *   "document" renders through rich-text.js, "markdown" through the
 *   marker/markdown path below. The format comes from the record, never
 *   guessed from content; absent means a legacy caller, whose
 *   useMarkdown flag decides as before. A document body resolves its
 *   atomic nodes in every block kind; the markers-in-headings/lists/
 *   tables limitation is markdown-only.
 * @param {number} [options.figureNumberStart] - First Fig. number for a
 *   document body sharing a sequence with a hero picture.
 * @returns {string} Safe HTML string
 */
export function parseContentBody(text, options = {}) {
  if (options.format === "document") {
    return renderRichText(text, options);
  }
  if (typeof text !== "string") return "";

  const {
    mlaSources = [],
    identifiers = [],
    footnotes = [],
    citationStyle = "superscript",
    pullQuotes = false,
    useMarkdown = false,
    standardFigures = false,
  } = options;

  const mlaMap = new Map();
  for (const src of mlaSources) {
    if (src && typeof src.id === "number") mlaMap.set(src.id, src);
  }
  const idMap = new Map();
  for (const id of identifiers) {
    if (id && typeof id.id === "number") idMap.set(id.id, id);
  }

  // First-use tracker so only the first [fn:N] per N gets an id (ids must be unique).
  const seenFootnotes = new Set();

  let processed = useMarkdown ? renderMarkdown(text) : text;

  // With useMarkdown the text inside the markers was already escaped by
  // renderMarkdown() (markdown.js escapePreservingMarkers); escaping it again
  // would show `&amp;lt;`. Without useMarkdown the text is raw and is escaped
  // here. If either side stops escaping, a pull quote carries raw HTML (JS-6).
  if (pullQuotes) {
    processed = processed.replace(
      /\[pullquote\]([\s\S]*?)\[\/pullquote\]/g,
      (_, content) => {
        const text = content.trim();
        return `<aside class="pull-quote">${useMarkdown ? text : escapeHTML(text)}</aside>`;
      },
    );
  }

  processed = processed.replace(
    FIGURE_SHORTCODE_PATTERN(),
    (_, src, rawCaption, rawAlt, rawCredit, align, width, height) => {
      // An absent attribute is null (inherit the registry value, snapshotted
      // into the shortcode at insert); an empty one is explicitly blank.
      // Only an absent alt falls back to the caption: a shortcode with no alt
      // attribute has no other text for a screen reader.
      const caption =
        rawCaption === undefined ? null : decodeFigureAttribute(rawCaption);
      const alt = figureAltText({
        alt: rawAlt === undefined ? null : decodeFigureAttribute(rawAlt),
        caption,
      });
      const cap = figureCaptionHTML({
        caption,
        credit:
          rawCredit === undefined ? null : decodeFigureAttribute(rawCredit),
      });

      let figureClass = "";
      if (align === "left") figureClass = ' class="figure-align-left"';
      else if (align === "right") figureClass = ' class="figure-align-right"';
      else if (standardFigures) figureClass = ' class="figure-standard"';

      const size = figureTagSize(
        Number(width),
        Number(height),
        figureClass === ' class="figure-standard"',
      );
      const stored = size.stored ? " data-stored-size" : "";

      return `<figure${figureClass}><img src="${escapeHTML(src)}" alt="${escapeHTML(alt)}" loading="lazy"${stored} width="${size.width}" height="${size.height}">${cap}</figure>`;
    },
  );

  const paragraphs = processed.split(/\n\n+/).filter((p) => p.trim());

  // renderMarkdown() blocks start with one of these and are already escaped.
  const MARKDOWN_TAGS = /^<(p|h[1-3]|ul|ol|table|blockquote)\b/;

  // Verse links run last, on the finished HTML, so the figures, citations and
  // pull quotes built above are already tags that the linker skips (ESV guide row 10).
  return linkVerseReferences(paragraphs
    .map((p) => {
      const trimmed = p.trim();
      if (
        trimmed.startsWith("<figure") ||
        trimmed.startsWith("<aside")
      ) {
        return trimmed;
      }

      const mdMatch = trimmed.match(MARKDOWN_TAGS);
      if (mdMatch) {
        const tag = mdMatch[1];
        if (tag === "p") {
          const inner = trimmed.slice(3, -4);
          const resolved = resolveInlineMarkers(
            inner,
            mlaMap,
            idMap,
            citationStyle,
            footnotes,
            seenFootnotes,
          );
          // A [figure] on the same line as prose lands inside this <p>, and
          // a browser closes a <p> at a <figure>, so it becomes a sibling.
          if (resolved.includes("<figure")) {
            return splitParagraphAroundFigures(resolved);
          }
          return `<p>${resolved}</p>`;
        }
        return trimmed;
      }

      const innerHTML = resolveInlineMarkers(
        escapeHTML(trimmed),
        mlaMap,
        idMap,
        citationStyle,
        footnotes,
        seenFootnotes,
      ).replace(/\n/g, "<br>");

      return `<p>${innerHTML}</p>`;
    })
    .join(""));
}

/**
 * Split a `<p>` block's inner HTML around its figures and re-wrap the text
 * pieces. A lone figure with no text around it stays inside its `<p>`.
 *
 * @param {string} resolved - Inner HTML of a `<p>` block, markers already
 *   resolved, containing at least one `<figure>` tag.
 * @returns {string} Concatenated HTML blocks.
 */
function splitParagraphAroundFigures(resolved) {
  const FIGURE_RE = /<figure[^>]*>[\s\S]*?<\/figure>/g;
  const segments = [];
  let lastIndex = 0;
  let match;

  while ((match = FIGURE_RE.exec(resolved)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", content: resolved.slice(lastIndex, match.index) });
    }
    segments.push({ type: "figure", content: match[0] });
    lastIndex = FIGURE_RE.lastIndex;
  }
  if (lastIndex < resolved.length) {
    segments.push({ type: "text", content: resolved.slice(lastIndex) });
  }

  const hasSurroundingText = segments.some(
    (seg) => seg.type === "text" && seg.content.trim(),
  );
  if (!hasSurroundingText) {
    return `<p>${resolved}</p>`;
  }

  return segments
    .map((seg) => {
      if (seg.type === "figure") return seg.content;
      if (!seg.content.trim()) return "";
      return `<p>${seg.content}</p>`;
    })
    .join("");
}

/**
 * Replace the inline markers in already-escaped text. The hair-space `.sr-only`
 * spans keep a marker apart from the word before it when footer.js
 * `getStrippedBodyText` copies the page ("inscription 12", not "inscription12").
 *
 * @param {string} escapedText - Already HTML-escaped prose
 * @param {Map<number, object>} mlaMap
 * @param {Map<number, object>} idMap
 * @param {'superscript'|'parenthetical'} citationStyle
 * @param {Array<{content: string}>} footnotes
 * @param {Set<number>} seenFootnotes - Footnote numbers already linked in this body.
 * @returns {string} HTML with markers resolved
 */
function resolveInlineMarkers(
  escapedText,
  mlaMap,
  idMap,
  citationStyle,
  footnotes,
  seenFootnotes,
) {
  return escapedText.replace(
    /\[(mla|id|fn):(\d+)\]/g,
    (match, type, numStr) => {
      const n = parseInt(numStr, 10);

      if (type === "mla") {
        return resolveMlaMarker(n, mlaMap, citationStyle);
      }
      if (type === "id") {
        return resolveIdMarker(n, idMap);
      }
      if (type === "fn") {
        return resolveFootnoteMarker(n, footnotes, seenFootnotes);
      }

      return "";
    },
  );
}

function resolveMlaMarker(n, mlaMap, citationStyle) {
  const source = mlaMap.get(n);
  if (!source) return "";

  const author = formatMlaAuthor(source);

  if (citationStyle === "parenthetical") {
    const label = author || `Source ${n}`;
    return `<span class="inline-citation inline-citation--parenthetical">(${escapeHTML(label)})</span>`;
  }

  const label = author
    ? escapeHTML(author)
    : String(n);
  return (
    `<span class="sr-only">&hairsp;</span>` +
    `<sup class="inline-citation"><a href="#mla-${n}">${label}</a></sup>` +
    `<span class="sr-only">&hairsp;</span>`
  );
}

/**
 * Resolve an [fn:N] marker to a superscript link to the footnote list item
 * `fn-N` (built by utils/footnotes.js). Reuses the .inline-citation style.
 * Only the first marker for each N carries id="fnref-N", which is the target of
 * the footnote's return link. A number with no footnote renders nothing.
 */
function resolveFootnoteMarker(n, footnotes, seenFootnotes) {
  if (n < 1 || n > footnotes.length) return "";

  const idAttr = seenFootnotes.has(n) ? "" : ` id="fnref-${n}"`;
  seenFootnotes.add(n);
  return (
    `<span class="sr-only">&hairsp;</span>` +
    `<sup class="inline-citation"><a href="#fn-${n}"${idAttr}>${n}</a></sup>` +
    `<span class="sr-only">&hairsp;</span>`
  );
}

/**
 * A manuscript [id:N] badge links same-tab to its entry on the Manuscripts
 * page. Any other badge links out only when the identifier has a safe
 * `external_url`.
 */
function resolveIdMarker(n, idMap) {
  const identifier = idMap.get(n);
  if (!identifier) return "";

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
    const href = safeHref(identifier.external_url);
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

/**
 * The author of an MLA source row. Each source type has its own column.
 *
 * @param {object} source - Resolved mla_sources row
 * @returns {string}
 */
function formatMlaAuthor(source) {
  return (
    source.mla_book_author ||
    source.mla_journal_article_author ||
    source.mla_website_author ||
    ""
  );
}


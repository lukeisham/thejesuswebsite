import { html, raw } from "./templates.js";
import { escapeHTML } from "./escape-html.js";
import { linkVerseReferences } from "./verse-links.js";
import {
  collectRichTextFootnotes,
  parseRichTextDocument,
} from "./rich-text.js";

/**
 * Build the <li> markup for an article's footnote list.
 *
 * Each item is <li id="fn-N"> where N is the footnote's 1-based list position,
 * the target of the footnote links rich-text.js builds. The return link
 * points at id="fnref-N", which rich-text.js puts on the link for each N.
 * A footnote that no rendered link cites gets no return link, so a reader
 * never meets a dead link. Called by essay-detail.js,
 * response-detail.js and historiography-detail.js after the body renders; the
 * lookup runs against the rendered body, so call it after `$body.innerHTML` is
 * set.
 *
 * @param {Array<{content: string}>|object|string} footnotes - Footnotes in
 *   list order, or a version-1 document (object or JSON text) whose
 *   footnote nodes are the list, in body order. Repeat text is repeat
 *   notes, never merged.
 * @param {{querySelector: function(string): ?object}} root - The rendered body element.
 * @returns {string} Safe HTML for the inside of an <ol>.
 */
export function footnoteListHTML(footnotes, root) {
  const list = Array.isArray(footnotes)
    ? footnotes
    : collectRichTextFootnotes(parseRichTextDocument(footnotes));
  return list
    .map((footnote, i) => {
      const n = i + 1;
      const cited = root && root.querySelector(`#fnref-${n}`);
      const backLink = cited
        ? html` <a class="footnote-backref" href="#fnref-${n}" aria-label="Back to text">↩</a>`
        : "";
      // Footnote text is plain: escape it, then link its verse references.
      const content = raw(linkVerseReferences(escapeHTML(footnote.content)));
      return html`<li id="fn-${n}">${content}${backLink}</li>`;
    })
    .join("");
}

/**
 * Fill a page's notes section from a body document, and hide the section
 * when the body has no footnote. Called by blog-detail.js,
 * challenge-detail.js and evidence-detail.js; call it after `body.innerHTML`
 * is set, because footnoteListHTML() looks for the rendered links there.
 *
 * @param {?object} section - The notes section element, hidden in the template.
 * @param {?object} list - The <ol> inside that section.
 * @param {object|string|null} document - The version-1 body document.
 * @param {?object} body - The rendered body element.
 * @returns {void}
 */
export function renderFootnoteSection(section, list, document, body) {
  if (!section || !list) return;
  const items = footnoteListHTML(collectRichTextFootnotes(parseRichTextDocument(document)), body);
  section.hidden = !items;
  list.innerHTML = items;
}

/**
 * Excerpt builder for body text.
 *
 * An excerpt reads a version-1 document (object or JSON text), whose
 * bold/italic marks become <strong>/<em> on the card, or the body's
 * plain-text shadow (`options.plain`), which is escaped and truncated
 * as it stands.
 *
 * Safety contract: the return value is safe to assign to `innerHTML`
 * because author text is HTML-escaped *before* any `<strong>`/`<em>` tags
 * are added — those two tags are the only markup this function can ever
 * emit. Callers must not concatenate anything else onto the result (JS-6).
 *
 * @module utils/excerpt
 */

import { escapeHTML } from "./escape-html.js";
import { parseRichTextDocument, richTextPlainText } from "./rich-text.js";

/**
 * Truncate plain text to `maxLength` characters at a word boundary.
 *
 * @param {string} text
 * @param {number} maxLength
 * @returns {string}
 */
function truncatePlain(text, maxLength) {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength).replace(/\s+\S*$/, "") + "…";
}

/**
 * Build a formatted excerpt from a document or its plain-text shadow.
 *
 * @param {string|object} body - Document (object or JSON text), or the
 *   plain-text shadow when options.plain is set.
 * @param {number} maxLength - Maximum plain-text character count.
 * @param {object} [options]
 * @param {boolean} [options.plain] - The string is a plain-text shadow.
 * @returns {string} Safe HTML string containing only text plus <strong>/<em>.
 */
export function renderExcerpt(body, maxLength, options = {}) {
  if (options.plain) {
    if (typeof body !== "string" || body.length === 0) return "";
    const plain = body.replace(/\s+/g, " ").trim();
    return plain ? escapeHTML(truncatePlain(plain, maxLength)) : "";
  }
  const doc = parseRichTextDocument(body);
  return doc ? documentExcerpt(doc, maxLength) : "";
}

// Flatten a document to styled text runs (bold/italic only, the card
// behaviour), truncate by visible characters at a word boundary, then
// escape each run before wrapping it.
function documentExcerpt(doc, maxLength) {
  const runs = [];
  const walkInline = (nodes) => {
    for (const node of Array.isArray(nodes) ? nodes : []) {
      if (node?.type === "text" && typeof node.text === "string") {
        const marks = Array.isArray(node.marks) ? node.marks : [];
        const types = marks.map((mark) =>
          typeof mark === "string" ? mark : mark?.type,
        );
        runs.push({
          text: node.text,
          bold: types.includes("bold") || node.bold === true,
          italic: types.includes("italic") || node.italic === true,
        });
      } else if (node?.type === "hardBreak") {
        runs.push({ text: " ", bold: false, italic: false });
      }
    }
  };
  const walkBlocks = (blocks) => {
    for (const block of Array.isArray(blocks) ? blocks : []) {
      if (!block || typeof block !== "object") continue;
      if (["paragraph", "heading", "pullQuote"].includes(block.type)) {
        walkInline(block.content);
        runs.push({ text: " ", bold: false, italic: false });
      } else if (block.type === "blockquote") {
        walkBlocks(block.content);
      } else if (block.type === "bulletList" || block.type === "orderedList") {
        for (const item of Array.isArray(block.items) ? block.items : []) {
          const content = Array.isArray(item) ? item : item?.content;
          if (content?.[0] && content[0].type !== "text" &&
              ["paragraph", "heading", "pullQuote", "blockquote"].includes(content[0].type)) {
            walkBlocks(content);
          } else {
            walkInline(content);
          }
          runs.push({ text: " ", bold: false, italic: false });
        }
      }
      // Figures, videos and tables contribute no card text.
    }
  };
  walkBlocks(doc.blocks);
  if (!runs.some((run) => run.text.trim())) {
    const plain = richTextPlainText(doc, { footnotes: false }).replace(/\s+/g, " ").trim();
    return plain ? escapeHTML(truncatePlain(plain, maxLength)) : "";
  }

  const full = runs.map((run) => run.text).join("").replace(/\s+/g, " ").trim();
  const truncated = truncatePlain(full, maxLength);
  const limit = truncated.replace(/…$/, "").length;

  let used = 0;
  let out = "";
  for (const run of runs) {
    if (used >= limit) break;
    let text = run.text.replace(/\s+/g, " ");
    if (used === 0) text = text.replace(/^\s+/, "");
    if (used + text.length > limit) text = text.slice(0, limit - used);
    used += text.length;
    if (!text) continue;
    let html = escapeHTML(text);
    if (run.italic) html = `<em>${html}</em>`;
    if (run.bold) html = `<strong>${html}</strong>`;
    out += html;
  }
  return truncated.endsWith("…") ? `${out.trimEnd()}…` : out.trimEnd();
}

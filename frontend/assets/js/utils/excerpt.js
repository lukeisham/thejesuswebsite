/**
 * Plain-text-first excerpt builder for body text.
 *
 * blog_content is markdown, not HTML — stripping tags alone leaves raw
 * `##`, `**`, `|` table pipes and `[mla:N]` / `[fn:N]` markers visible in summary
 * cards. renderExcerpt() removes shortcodes/block syntax, truncates the
 * remaining plain text at a word boundary, then applies **bold** / *italic*
 * formatting to what's left.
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
 * Strip block-level shortcodes/markers and markdown block syntax, leaving
 * plain text.
 *
 * @param {string} markdown
 * @returns {string}
 */
function stripToPlainText(markdown) {
  let text = markdown;

  // Shortcode markers
  text = text.replace(/\[figure[^\]]*\]/g, "");
  // Same marker as VIDEO_SHORTCODE in video-embed.js.
  text = text.replace(/\[video [^\]]*\]/g, "");
  text = text.replace(/\[(?:mla|id|fn):\d+\]/g, "");
  text = text.replace(/\[pullquote\]([\s\S]*?)\[\/pullquote\]/g, "$1");

  const lines = text.split("\n").filter((line) => {
    const trimmed = line.trim();
    // Drop table rows and separator/horizontal-rule lines
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) return false;
    if (/^\|?[\s\-:|]+\|?$/.test(trimmed) && trimmed.includes("-")) return false;
    return true;
  });

  text = lines
    .map((line) => {
      let l = line.trim();
      l = l.replace(/^#{1,3}\s+/, "");
      l = l.replace(/^[\-\*]\s+/, "");
      l = l.replace(/^\d+\.\s+/, "");
      return l;
    })
    .join(" ");

  // Collapse the paragraph-break token to a space, then all whitespace runs
  text = text.replace(/\\\\/g, " ");
  text = text.replace(/\s+/g, " ").trim();

  return text;
}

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
 * Apply **bold** / *italic* inline formatting to already-escaped text.
 *
 * @param {string} escaped
 * @returns {string}
 */
function formatInline(escaped) {
  let result = escaped.replace(/\*\*(.+?)\*\*/g, (_, t) => `<strong>${t}</strong>`);
  result = result.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, (_, t) => `<em>${t}</em>`);
  // Any *  / ** left unmatched by truncation is a stray marker, not a tag —
  // drop it rather than showing raw asterisks in the excerpt.
  result = result.replace(/\*/g, "");
  return result;
}

/**
 * Build a formatted excerpt from a body in any of its stated forms.
 *
 * A document (object, or JSON text with options.format "document") and a
 * plain-text shadow (options.plain, or options.format "plain") need no
 * syntax stripping: the document model and the shadow already know what
 * is text, so nothing is removed by regex. Bold/italic card behaviour is
 * kept for a document, whose marks are read directly. A markdown string
 * with no stated format is the legacy form and is stripped as before;
 * the format is never guessed from content.
 *
 * @param {string|object} body - Document, plain-text shadow, or markdown.
 * @param {number} maxLength - Maximum plain-text character count.
 * @param {object} [options]
 * @param {string} [options.format] - "document", "plain" or "markdown",
 *   as declared on the record.
 * @param {boolean} [options.plain] - The string is a plain-text shadow.
 * @returns {string} Safe HTML string containing only text plus <strong>/<em>.
 */
export function renderExcerpt(body, maxLength, options = {}) {
  if (body && typeof body === "object") {
    return documentExcerpt(body, maxLength);
  }
  if (typeof body !== "string" || body.length === 0) return "";
  if (options.format === "document") {
    const doc = parseRichTextDocument(body);
    return doc ? documentExcerpt(doc, maxLength) : "";
  }
  if (options.plain || options.format === "plain") {
    const plain = body.replace(/\s+/g, " ").trim();
    return plain ? escapeHTML(truncatePlain(plain, maxLength)) : "";
  }

  const plain = stripToPlainText(body);
  if (plain.length === 0) return "";

  const truncated = truncatePlain(plain, maxLength);
  const escaped = escapeHTML(truncated);
  return formatInline(escaped);
}

// Flatten a document to styled text runs (bold/italic only, the card
// behaviour), truncate by visible characters at a word boundary, then
// escape each run before wrapping it, as the markdown path does.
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
      // Figures, videos and tables contribute no card text, as the
      // markdown stripper dropped their shortcodes and rows.
    }
  };
  walkBlocks(doc.blocks);
  if (!runs.some((run) => run.text.trim())) {
    const plain = richTextPlainText(doc).replace(/\s+/g, " ").trim();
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

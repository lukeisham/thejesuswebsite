// The stored rich-text document contract: a versioned JSON document held as
// JSON text in the body column, with a derived `<field>_plain` shadow
// beside it. A body is always a document; there is no other body format.
//
// This module is the server side of that contract. The admin editor wrapper
// and the public renderer hold the same block, inline and mark lists on
// their sides of the boundary; a name added here must be added there, or a
// body one side writes is a body another side refuses or drops. Models call
// applyRichTextFields() on every save so the plain shadow is maintained
// here and never trusted from the client.

const { isAiUseList } = require("./ai-uses");
const ERRORS = require("./error-codes");

const DOCUMENT_VERSION = 1;

// Bounded by the 1 MB JSON request cap in server.js: a document that fits
// the request must fit the column, and one that does not is refused by name
// rather than by the body parser.
const MAX_DOCUMENT_BYTES = 1000000;
const MAX_BLOCKS = 10000;
const MAX_INLINE_PER_BLOCK = 5000;
const MAX_TEXT_CHARS = 500000;
const MAX_FOOTNOTES = 100;
const MAX_FOOTNOTE_CHARS = 1000;
const MAX_NESTING_DEPTH = 4;
const MAX_TABLE_ROWS = 500;
const MAX_TABLE_CELLS = 2500;
const MAX_TABLE_COLUMNS = 50;
const MAX_SPAN = 50;
const MAX_URL_CHARS = 2048;
const MAX_CAPTION_CHARS = 2000;

const BLOCK_TYPES = [
  "paragraph",
  "heading",
  "pullQuote",
  "blockquote",
  "bulletList",
  "orderedList",
  "figure",
  "video",
  "table",
];
const INLINE_TYPES = ["text", "mla", "footnote", "identifier", "hardBreak"];
// An `ai` mark carries `uses`; figure, table and video blocks carry `aiUses`.
const MARK_TYPES = ["bold", "italic", "highlight", "link", "ai"];

const FIGURE_FIELDS = ["pictureId", "src", "caption", "alt", "credit", "align", "size", "aiUses"];
const CELL_FIELDS = ["header", "align", "colspan", "rowspan", "colwidth", "content"];
const CELL_ALIGNS = ["left", "center", "right"];
const FIGURE_ALIGNS = ["left", "right"];
// A summary has no notes list on any page, so a footnote node there would
// link to nothing (content_shortcodes §14.2.2). Every other body field's
// page builds its list with frontend/assets/js/utils/footnotes.js.
const FOOTNOTE_FREE_FIELDS = new Set(["challenge_summary"]);
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const FIGURE_SIZE = /^[1-9]\d*x[1-9]\d*$/;

/** An empty body is one empty paragraph, never an empty block list. */
function emptyDocument() {
  return { version: DOCUMENT_VERSION, blocks: [{ type: "paragraph", content: [] }] };
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function problem(field, path, reason, errorDef = ERRORS.INVALID_RICH_TEXT_DOCUMENT) {
  return { ok: false, field, path, reason, errorDef, code: errorDef.code };
}

/**
 * The link rule: http, https, mailto or a relative reference, matching the public
 * safeHref() check, with whitespace and control characters refused outright
 * because a browser strips some of them inside a scheme. A bare host
 * (`example.com/x`) is refused, as safeHref() refuses it.
 *
 * @param {*} value
 * @returns {boolean}
 */
function isSafeLinkHref(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed !== value || trimmed.length > MAX_URL_CHARS) return false;
  if (/[\s\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (/^mailto:[^/?#]+@[^/?#]+$/i.test(trimmed)) return true;
  if (/^(?![/#?]|\.{1,2}\/)[^/?#]*\./.test(trimmed)) return false;
  try {
    const { protocol } = new URL(trimmed, "https://relative.invalid");
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

// A figure src is a stored path, never a URL and never an SVG: the picture
// contract registers raster uploads by path, and an SVG in an <img> is a
// script surface the renderer does not sanitise.
function isFigureSrc(value) {
  if (typeof value !== "string" || !value || value.length > MAX_URL_CHARS) return false;
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  if (/[\s\u0000-\u001f\u007f"<>]/.test(value)) return false;
  const pathOnly = value.split(/[?#]/)[0];
  return !/\.svg$/i.test(pathOnly);
}

function unknownKeys(object, allowed) {
  return Object.keys(object).filter((key) => !allowed.includes(key));
}

class Validator {
  constructor(field) {
    this.field = field;
    this.blocks = 0;
    this.textChars = 0;
    this.footnotes = 0;
    this.footnotesAllowed = !FOOTNOTE_FREE_FIELDS.has(field);
  }

  fail(path, reason, errorDef) {
    return problem(this.field, path, reason, errorDef);
  }

  /** @returns {object} A problem, or the normalised inline array. */
  inlineList(items, path) {
    if (!Array.isArray(items)) return this.fail(path, "inline content must be an array");
    if (items.length > MAX_INLINE_PER_BLOCK) {
      return this.fail(path, `inline content exceeds ${MAX_INLINE_PER_BLOCK} nodes`);
    }
    const out = [];
    for (let i = 0; i < items.length; i++) {
      const node = this.inline(items[i], `${path}[${i}]`);
      if (node && node.ok === false) return node;
      out.push(node);
    }
    return out;
  }

  inline(node, path) {
    if (!isPlainObject(node)) return this.fail(path, "inline node must be an object");
    if (!INLINE_TYPES.includes(node.type)) {
      return this.fail(`${path}.type`, `unknown inline node "${node.type}"`);
    }
    switch (node.type) {
      case "text": {
        const extra = unknownKeys(node, ["type", "text", "marks"]);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        if (typeof node.text !== "string" || node.text === "") {
          return this.fail(`${path}.text`, "text must be a non-empty string");
        }
        this.textChars += node.text.length;
        if (this.textChars > MAX_TEXT_CHARS) {
          return this.fail(path, `document text exceeds ${MAX_TEXT_CHARS} characters`);
        }
        const out = { type: "text", text: node.text };
        if (node.marks !== undefined) {
          const marks = this.marks(node.marks, `${path}.marks`);
          if (marks && marks.ok === false) return marks;
          if (marks.length) out.marks = marks;
        }
        return out;
      }
      case "mla":
      case "identifier": {
        const idField = node.type === "mla" ? "sourceId" : "identifierId";
        const extra = unknownKeys(node, ["type", idField]);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        if (!Number.isInteger(node[idField]) || node[idField] < 1) {
          return this.fail(`${path}.${idField}`, `${idField} must be a positive integer`);
        }
        return { type: node.type, [idField]: node[idField] };
      }
      case "footnote": {
        const extra = unknownKeys(node, ["type", "text", "noteId"]);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        if (node.noteId !== undefined && (!Number.isInteger(node.noteId) || node.noteId < 1)) {
          return this.fail(`${path}.noteId`, "noteId must be a positive integer");
        }
        if (!this.footnotesAllowed) {
          return this.fail(path, `footnote is not allowed in ${this.field}`);
        }
        if (typeof node.text !== "string" || node.text.trim() === "") {
          return this.fail(`${path}.text`, "footnote text must be a non-empty string");
        }
        if (node.text.length > MAX_FOOTNOTE_CHARS) {
          return this.fail(`${path}.text`, `footnote text exceeds ${MAX_FOOTNOTE_CHARS} characters`);
        }
        this.footnotes++;
        if (this.footnotes > MAX_FOOTNOTES) {
          return this.fail(path, `document holds more than ${MAX_FOOTNOTES} footnotes`);
        }
        const out = { type: "footnote", text: node.text };
        if (node.noteId !== undefined) out.noteId = node.noteId;
        return out;
      }
      case "hardBreak": {
        const extra = unknownKeys(node, ["type"]);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        return { type: "hardBreak" };
      }
      default:
        return this.fail(`${path}.type`, `unknown inline node "${node.type}"`);
    }
  }

  marks(marks, path) {
    if (!Array.isArray(marks)) return this.fail(path, "marks must be an array");
    const seen = new Set();
    const out = [];
    for (let i = 0; i < marks.length; i++) {
      const mark = marks[i];
      const markPath = `${path}[${i}]`;
      if (!isPlainObject(mark) || !MARK_TYPES.includes(mark.type)) {
        return this.fail(`${markPath}.type`, `unknown mark "${mark && mark.type}"`);
      }
      if (seen.has(mark.type)) return this.fail(markPath, `duplicate ${mark.type} mark`);
      seen.add(mark.type);
      if (mark.type === "link") {
        const extra = unknownKeys(mark, ["type", "href"]);
        if (extra.length) return this.fail(`${markPath}.${extra[0]}`, "unknown attribute");
        if (!isSafeLinkHref(mark.href)) {
          return this.fail(`${markPath}.href`, "link href must be http, https, mailto or relative");
        }
        out.push({ type: "link", href: mark.href });
      } else if (mark.type === "ai") {
        const extra = unknownKeys(mark, ["type", "uses"]);
        if (extra.length) return this.fail(`${markPath}.${extra[0]}`, "unknown attribute");
        if (!isAiUseList(mark.uses)) return this.fail(`${markPath}.uses`, "uses must be a list of AI-use keys");
        out.push({ type: "ai", uses: [...mark.uses] });
      } else {
        const extra = unknownKeys(mark, ["type"]);
        if (extra.length) return this.fail(`${markPath}.${extra[0]}`, "unknown attribute");
        out.push({ type: mark.type });
      }
    }
    return out;
  }

  /** @returns {object} A problem, or the normalised block array. */
  blockList(blocks, path, depth, insideTable) {
    if (!Array.isArray(blocks)) return this.fail(path, "blocks must be an array");
    const out = [];
    for (let i = 0; i < blocks.length; i++) {
      const block = this.block(blocks[i], `${path}[${i}]`, depth, insideTable);
      if (block && block.ok === false) return block;
      out.push(block);
    }
    return out;
  }

  // The one attribute that figure, table and video share. It is stored only
  // when set, so an unmarked document round-trips unchanged.
  withAiUses(out, block, path) {
    if (out.ok === false || block.aiUses === undefined || block.aiUses === null) return out;
    if (!isAiUseList(block.aiUses)) return this.fail(`${path}.aiUses`, "aiUses must be a list of AI-use keys");
    return { ...out, aiUses: [...block.aiUses] };
  }

  block(block, path, depth, insideTable) {
    this.blocks++;
    if (this.blocks > MAX_BLOCKS) return this.fail(path, `document exceeds ${MAX_BLOCKS} blocks`);
    if (!isPlainObject(block)) return this.fail(path, "block must be an object");
    if (!BLOCK_TYPES.includes(block.type)) {
      return this.fail(`${path}.type`, `unknown block "${block.type}"`);
    }

    switch (block.type) {
      case "paragraph":
      case "pullQuote": {
        const extra = unknownKeys(block, ["type", "content"]);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        const content = this.inlineList(block.content, `${path}.content`);
        if (content.ok === false) return content;
        return { type: block.type, content };
      }
      case "heading": {
        const extra = unknownKeys(block, ["type", "level", "content"]);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        if (block.level !== 1 && block.level !== 2) {
          return this.fail(`${path}.level`, "heading level must be 1 or 2");
        }
        const content = this.inlineList(block.content, `${path}.content`);
        if (content.ok === false) return content;
        return { type: "heading", level: block.level, content };
      }
      case "blockquote": {
        const extra = unknownKeys(block, ["type", "content"]);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        if (depth >= MAX_NESTING_DEPTH) {
          return this.fail(path, `blocks nest deeper than ${MAX_NESTING_DEPTH}`);
        }
        if (!Array.isArray(block.content) || block.content.length === 0) {
          return this.fail(`${path}.content`, "blockquote must hold at least one block");
        }
        const content = this.blockList(block.content, `${path}.content`, depth + 1, insideTable);
        if (content.ok === false) return content;
        return { type: "blockquote", content };
      }
      case "bulletList":
      case "orderedList": {
        const allowed = block.type === "orderedList" ? ["type", "start", "items"] : ["type", "items"];
        const extra = unknownKeys(block, allowed);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        if (
          block.type === "orderedList" &&
          block.start !== undefined &&
          (!Number.isInteger(block.start) || block.start < 1)
        ) {
          return this.fail(`${path}.start`, "ordered list start must be a positive integer");
        }
        if (!Array.isArray(block.items) || block.items.length === 0) {
          return this.fail(`${path}.items`, "a list must hold at least one item");
        }
        const items = [];
        for (let i = 0; i < block.items.length; i++) {
          const item = this.inlineList(block.items[i], `${path}.items[${i}]`);
          if (item.ok === false) return item;
          items.push(item);
        }
        const out = { type: block.type };
        // Start 1 is the default and is not stored, so a document the
        // editor round-trips does not grow an attribute it did not have.
        if (block.type === "orderedList" && block.start > 1) out.start = block.start;
        out.items = items;
        return out;
      }
      case "figure": {
        const extra = unknownKeys(block, ["type", ...FIGURE_FIELDS]);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        if (!isFigureSrc(block.src)) {
          return this.fail(`${path}.src`, "figure src must be a stored raster path, not a URL or SVG");
        }
        const pictureId = block.pictureId ?? null;
        if (pictureId !== null && (!Number.isInteger(pictureId) || pictureId < 1)) {
          return this.fail(`${path}.pictureId`, "pictureId must be null or a positive integer");
        }
        const out = { type: "figure", pictureId, src: block.src };
        // Absent caption/alt/credit are stored null: the figure holds no value of
        // its own. An empty string is explicitly blank.
        for (const name of ["caption", "alt", "credit"]) {
          const value = block[name] ?? null;
          if (value !== null && (typeof value !== "string" || value.length > MAX_CAPTION_CHARS)) {
            return this.fail(`${path}.${name}`, `${name} must be null or a string`);
          }
          out[name] = value;
        }
        const align = block.align ?? null;
        if (align !== null && !FIGURE_ALIGNS.includes(align)) {
          return this.fail(`${path}.align`, "figure align must be null, left or right");
        }
        out.align = align;
        const size = block.size ?? null;
        if (size !== null && (typeof size !== "string" || !FIGURE_SIZE.test(size))) {
          return this.fail(`${path}.size`, 'figure size must be null or "WxH"');
        }
        out.size = size;
        return this.withAiUses(out, block, path);
      }
      case "video": {
        const extra = unknownKeys(block, ["type", "videoId", "title", "aiUses"]);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        if (typeof block.videoId !== "string" || !VIDEO_ID.test(block.videoId)) {
          return this.fail(`${path}.videoId`, "videoId must be the 11-character YouTube id");
        }
        const title = block.title ?? null;
        if (title !== null && (typeof title !== "string" || title.length > MAX_CAPTION_CHARS)) {
          return this.fail(`${path}.title`, "video title must be null or a string");
        }
        return this.withAiUses({ type: "video", videoId: block.videoId, title }, block, path);
      }
      case "table": {
        const extra = unknownKeys(block, ["type", "rows", "aiUses"]);
        if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
        if (insideTable) return this.fail(path, "a table cannot hold a table");
        if (depth >= MAX_NESTING_DEPTH) {
          return this.fail(path, `blocks nest deeper than ${MAX_NESTING_DEPTH}`);
        }
        if (!Array.isArray(block.rows) || block.rows.length === 0) {
          return this.fail(`${path}.rows`, "a table must hold at least one row");
        }
        if (block.rows.length > MAX_TABLE_ROWS) {
          return this.fail(`${path}.rows`, `a table holds at most ${MAX_TABLE_ROWS} rows`);
        }
        let cells = 0;
        const rows = [];
        for (let r = 0; r < block.rows.length; r++) {
          const row = block.rows[r];
          const rowPath = `${path}.rows[${r}]`;
          if (!isPlainObject(row)) return this.fail(rowPath, "table row must be an object");
          const rowExtra = unknownKeys(row, ["cells"]);
          if (rowExtra.length) return this.fail(`${rowPath}.${rowExtra[0]}`, "unknown attribute");
          if (!Array.isArray(row.cells) || row.cells.length === 0) {
            return this.fail(`${rowPath}.cells`, "a table row must hold at least one cell");
          }
          if (row.cells.length > MAX_TABLE_COLUMNS) {
            return this.fail(`${rowPath}.cells`, `a table row holds at most ${MAX_TABLE_COLUMNS} cells`);
          }
          cells += row.cells.length;
          if (cells > MAX_TABLE_CELLS) {
            return this.fail(path, `a table holds at most ${MAX_TABLE_CELLS} cells`);
          }
          const outCells = [];
          for (let c = 0; c < row.cells.length; c++) {
            const cell = this.cell(row.cells[c], `${rowPath}.cells[${c}]`, depth);
            if (cell.ok === false) return cell;
            outCells.push(cell);
          }
          rows.push({ cells: outCells });
        }
        return this.withAiUses({ type: "table", rows }, block, path);
      }
      default:
        return this.fail(`${path}.type`, `unknown block "${block.type}"`);
    }
  }

  cell(cell, path, depth) {
    if (!isPlainObject(cell)) return this.fail(path, "table cell must be an object");
    const extra = unknownKeys(cell, CELL_FIELDS);
    if (extra.length) return this.fail(`${path}.${extra[0]}`, "unknown attribute");
    const header = cell.header ?? false;
    if (typeof header !== "boolean") return this.fail(`${path}.header`, "header must be a boolean");
    const align = cell.align ?? null;
    if (align !== null && !CELL_ALIGNS.includes(align)) {
      return this.fail(`${path}.align`, "cell align must be null, left, center or right");
    }
    const colspan = cell.colspan ?? 1;
    const rowspan = cell.rowspan ?? 1;
    for (const [name, value] of [["colspan", colspan], ["rowspan", rowspan]]) {
      if (!Number.isInteger(value) || value < 1 || value > MAX_SPAN) {
        return this.fail(`${path}.${name}`, `${name} must be an integer from 1 to ${MAX_SPAN}`);
      }
    }
    const colwidth = cell.colwidth ?? null;
    if (colwidth !== null) {
      const bad =
        !Array.isArray(colwidth) ||
        colwidth.length !== colspan ||
        colwidth.some((w) => typeof w !== "number" || !Number.isFinite(w) || w <= 0 || w > 10000);
      if (bad) {
        return this.fail(`${path}.colwidth`, "colwidth must be null or one positive width per spanned column");
      }
    }
    if (!Array.isArray(cell.content) || cell.content.length === 0) {
      return this.fail(`${path}.content`, "a table cell must hold at least one block");
    }
    const content = this.blockList(cell.content, `${path}.content`, depth + 1, true);
    if (content.ok === false) return content;
    return { header, align, colspan, rowspan, colwidth, content };
  }
}

/**
 * Validate a document value (object, or the JSON text it is stored as) and
 * return its normalised form: defaults filled, an empty block list read as
 * the one empty paragraph an empty body is. Nothing is guessed — an unknown
 * block, mark or attribute is refused naming the field and the path.
 *
 * @param {*} value - The document object or its stored JSON text.
 * @param {string} [field] - The body field name, carried into any problem.
 * @returns {{ok: true, document: object} | {ok: false, field: string,
 *   path: string, reason: string, errorDef: object, code: string}}
 */
function validateDocument(value, field = "body") {
  let document = value;
  if (typeof value === "string") {
    if (Buffer.byteLength(value, "utf8") > MAX_DOCUMENT_BYTES) {
      return problem(field, "", `document exceeds ${MAX_DOCUMENT_BYTES} bytes`);
    }
    try {
      document = JSON.parse(value);
    } catch {
      return problem(field, "", "document is not valid JSON");
    }
  }
  if (!isPlainObject(document)) return problem(field, "", "document must be an object");
  const extra = unknownKeys(document, ["version", "blocks"]);
  if (extra.length) return problem(field, extra[0], "unknown attribute");
  if (!Number.isInteger(document.version)) {
    return problem(field, "version", "document version must be an integer");
  }
  if (document.version !== DOCUMENT_VERSION) {
    return problem(
      field,
      "version",
      `document version ${document.version} is not supported`,
      ERRORS.UNSUPPORTED_RICH_TEXT_VERSION,
    );
  }
  if (!Array.isArray(document.blocks)) return problem(field, "blocks", "blocks must be an array");
  if (document.blocks.length === 0) return { ok: true, document: emptyDocument() };

  const validator = new Validator(field);
  const blocks = validator.blockList(document.blocks, "blocks", 0, false);
  if (blocks.ok === false) return blocks;
  const normalised = { version: DOCUMENT_VERSION, blocks };
  if (Buffer.byteLength(JSON.stringify(normalised), "utf8") > MAX_DOCUMENT_BYTES) {
    return problem(field, "", `document exceeds ${MAX_DOCUMENT_BYTES} bytes`);
  }
  return { ok: true, document: normalised };
}

function richTextError(found) {
  const where = found.path ? `${found.field}.${found.path}` : found.field;
  const error = new Error(`${where}: ${found.reason}`);
  error.code = found.code;
  error.errorDef = found.errorDef;
  error.field = found.field;
  error.path = found.path;
  return error;
}

/**
 * Parse and validate a stored document, throwing a coded error naming the
 * field and path when it is not one.
 *
 * @param {*} value - The document object or its stored JSON text.
 * @param {string} [field]
 * @returns {object} The normalised document.
 */
function parseDocument(value, field = "body") {
  const result = validateDocument(value, field);
  if (!result.ok) throw richTextError(result);
  return result.document;
}

/**
 * Serialise a document to the JSON text the body column stores, after
 * validation, so what is stored is always the normalised shape.
 *
 * @param {*} value - The document object or its stored JSON text.
 * @param {string} [field]
 * @returns {string}
 */
function serialiseDocument(value, field = "body") {
  return JSON.stringify(parseDocument(value, field));
}

// `footnotes` is false for a teaser: the shadow keeps footnote text for search,
// but a teaser must not show it inline in the sentence it hangs off.
function inlinePlainText(items, footnotes) {
  let out = "";
  for (const item of items) {
    if (item.type === "text") out += item.text;
    else if (item.type === "hardBreak") out += "\n";
    // Footnote text is part of the plain shadow so search finds it; the
    // brackets keep it apart from the sentence it hangs off. MLA and
    // identifier nodes hold only an id, so they add no text here.
    else if (item.type === "footnote" && footnotes) out += ` [${item.text}]`;
  }
  return out;
}

function blockPlainText(block, footnotes) {
  switch (block.type) {
    case "paragraph":
    case "heading":
    case "pullQuote":
      return inlinePlainText(block.content, footnotes);
    case "blockquote":
      return block.content
        .map((child) => blockPlainText(child, footnotes))
        .filter(Boolean)
        .join("\n\n");
    case "bulletList":
    case "orderedList":
      return block.items.map((item) => inlinePlainText(item, footnotes)).join("\n");
    case "figure": {
      // lib/picture-details.js writes *title* for figures.js to draw in italics;
      // search and excerpts read this shadow, so only the words stay.
      const caption = block.caption?.replace(/\*([^*]+)\*/g, "$1");
      const parts = [caption, block.alt, block.credit].filter(
        (part, index, all) => part && all.indexOf(part) === index,
      );
      return parts.join("\n");
    }
    case "video":
      return block.title || "";
    case "table":
      return block.rows
        .map((row) =>
          row.cells
            .map((cell) =>
              cell.content
                .map((child) => blockPlainText(child, footnotes))
                .filter(Boolean)
                .join(" "),
            )
            .join(" ")
            .replace(/ {2,}/g, " ")
            .trim(),
        )
        .join("\n");
    default:
      return "";
  }
}

/**
 * The plain-text shadow of a document: paragraphs, headings, list items,
 * table cells, figure captions and footnote text, for search, excerpts and
 * meta descriptions. Blocks are separated by a blank line. A teaser passes
 * `{footnotes: false}` to leave footnote text out; the stored shadow never does.
 *
 * @param {*} value - The document object or its stored JSON text.
 * @param {string} [field]
 * @param {{footnotes?: boolean}} [options]
 * @returns {string}
 */
function plainText(value, field = "body", { footnotes = true } = {}) {
  const document = parseDocument(value, field);
  return document.blocks
    .map((block) => blockPlainText(block, footnotes))
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Atomic MLA and identifier nodes whose row is missing or unlinked. A save
 * is not refused for one — detaching a cited source must stay possible —
 * so this feeds the linter and the broken-citation state, and a caller that
 * must refuse uses ERRORS.BROKEN_RICH_TEXT_REFERENCE.
 *
 * @param {*} value - The document object or its stored JSON text.
 * @param {{mlaIds?: Set<number>, identifierIds?: Set<number>}} linked
 * @param {string} [field]
 * @returns {Array<{field: string, path: string, type: string, id: number}>}
 */
function findBrokenAtomics(value, linked = {}, field = "body") {
  const document = parseDocument(value, field);
  const broken = [];
  const walkInline = (items, path) => {
    items.forEach((item, i) => {
      if (item.type === "mla" && linked.mlaIds && !linked.mlaIds.has(item.sourceId)) {
        broken.push({ field, path: `${path}[${i}]`, type: "mla", id: item.sourceId });
      }
      if (
        item.type === "identifier" &&
        linked.identifierIds &&
        !linked.identifierIds.has(item.identifierId)
      ) {
        broken.push({ field, path: `${path}[${i}]`, type: "identifier", id: item.identifierId });
      }
    });
  };
  const walkBlocks = (blocks, path) => {
    blocks.forEach((block, i) => {
      const blockPath = `${path}[${i}]`;
      if (block.content && block.type !== "blockquote") walkInline(block.content, `${blockPath}.content`);
      else if (block.type === "blockquote") walkBlocks(block.content, `${blockPath}.content`);
      else if (block.items) block.items.forEach((item, j) => walkInline(item, `${blockPath}.items[${j}]`));
      else if (block.rows) {
        block.rows.forEach((row, r) =>
          row.cells.forEach((cell, c) =>
            walkBlocks(cell.content, `${blockPath}.rows[${r}].cells[${c}].content`),
          ),
        );
      }
    });
  };
  walkBlocks(document.blocks, "blocks");
  return broken;
}

/**
 * Check one body field in a request body, for the route validators.
 * Absent, null and empty fields pass, so a partial update stays valid
 * and a body can be cleared. A document object, or the JSON text of
 * one, is validated; any other string is refused naming the field. A
 * `<field>_format` key is refused naming that key: bodies carry no
 * format marker.
 *
 * @param {object} data - The request body.
 * @param {string} field - The body column name.
 * @returns {object|null} A problem ({field, errorDef, extra}) or null.
 */
function validateBodyField(data, field) {
  const formatField = `${field}_format`;
  if (data && data[formatField] !== undefined) {
    return {
      field: formatField,
      errorDef: ERRORS.INVALID_RICH_TEXT_DOCUMENT,
      extra: { path: "", reason: `${formatField} is not accepted; ${field} is a document` },
    };
  }
  const value = data ? data[field] : undefined;
  if (value === undefined || value === null || value === "") return null;
  if (!isPlainObject(value) && typeof value !== "string") {
    return { field, errorDef: ERRORS.INVALID_BODY_FIELD, extra: {} };
  }
  const result = validateDocument(value, field);
  if (!result.ok) {
    return {
      field: result.path ? `${field}.${result.path}` : field,
      errorDef: result.errorDef,
      extra: { path: result.path, reason: result.reason },
    };
  }
  return null;
}

/**
 * Maintain the body JSON and plain shadow for each rich-text field a
 * save touches, writing them into `row` beside each other. The
 * client's `<field>_plain` is never read, and a `<field>_format` key
 * is refused naming that key. A field the save does not mention keeps
 * its stored body and shadow. A null or empty body clears to the
 * empty document, so a touched body is always a document.
 *
 * @param {object} row - The writable row being built for insert or update.
 * @param {object} data - The request body the row came from.
 * @param {string[]} fields - Body column names.
 * @param {object|null} [existing] - The stored row on update, null on
 *   create. Kept for the callers that pass it; the document-only save
 *   does not read it.
 * @returns {object} `row`, mutated.
 * @throws {Error} Coded (E-INPUT-051/052) on a non-document body or a
 *   format key.
 */
function applyRichTextFields(row, data, fields, existing = null) {
  void existing;
  for (const field of fields) {
    const formatField = `${field}_format`;
    const plainField = `${field}_plain`;
    if (data && data[formatField] !== undefined) {
      throw richTextError(
        problem(
          formatField,
          "",
          `${formatField} is not accepted; ${field} is a document`,
        ),
      );
    }
    const sentValue = data ? data[field] : undefined;
    if (sentValue === undefined) continue;
    const document =
      sentValue === null || sentValue === ""
        ? emptyDocument()
        : parseDocument(sentValue, field);
    row[field] = JSON.stringify(document);
    row[plainField] = plainText(document, field);
  }
  return row;
}

module.exports = {
  DOCUMENT_VERSION,
  BLOCK_TYPES,
  INLINE_TYPES,
  MARK_TYPES,
  MAX_DOCUMENT_BYTES,
  MAX_FOOTNOTE_CHARS,
  emptyDocument,
  isSafeLinkHref,
  validateDocument,
  parseDocument,
  serialiseDocument,
  plainText,
  findBrokenAtomics,
  validateBodyField,
  applyRichTextFields,
};

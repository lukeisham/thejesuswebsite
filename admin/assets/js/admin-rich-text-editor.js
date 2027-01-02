// The rich-text editor wrapper: mounts the vendored editor library with the
// house toolbar and maps between the stored document ({version: 1, blocks})
// and the library model. This is the only house file that touches the
// vendored global (window.ProseMirrorVendor); panels and pages use the
// handle mount() returns, so a library update or replacement changes this
// file and the vendored files, nothing else. Stored content is the document
// shape only — library HTML and library model JSON are never stored (JS-6).
//
// Load order on an editor page: the vendored library, then
// admin-rich-text-table.js and admin-rich-text-paste.js, then this file.
// A missing or version-mismatched library, a missing table/paste helper, or
// a value that does not map shows a visible error in the field, never a
// silent dead field or a plain-text fallback.
//
// Tested by: admin/tests/admin-rich-text-editor.test.js

var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminRichTextEditor = {};

var AdminRichTextEditor = globalScope.AdminRichTextEditor;

// The exact vendored bundle this wrapper was written against. A mismatch
// means the vendored file and this wrapper were not updated together.
AdminRichTextEditor.VENDOR_VERSION =
  "prosemirror-model@1.25.13+state@1.4.4+view@1.44.4+transform@1.13.0+" +
  "commands@1.7.2+keymap@1.2.3+history@1.5.3+schema-list@1.6.1+" +
  "inputrules@1.7.0+tables@1.8.5+gapcursor@1.4.1+dropcursor@1.8.4";

// The stored document contract. The public renderer and the API validator
// hold the same lists; the three must agree.
AdminRichTextEditor.BLOCK_TYPES = [
  "paragraph", "heading", "blockquote", "bulletList", "orderedList",
  "pullQuote", "figure", "video", "table",
];
AdminRichTextEditor.INLINE_TYPES = [
  "text", "mla", "footnote", "identifier", "hardBreak",
];
// `ai` marks text that had AI help; figure, table and video blocks hold the
// same keys in `aiUses`. api/lib/rich-text-document.js validates both.
AdminRichTextEditor.MARK_TYPES = ["bold", "italic", "highlight", "link", "ai"];

// Toolbar in display order. `feature` names the switch in mount's features
// option that removes the button; labels are the author's words (SR-7).
// Titles hold {mod} for the modifier key; shortcutText fills it in per platform.
AdminRichTextEditor.TOOLBAR = [
  { id: "bold", label: "Bold", title: "Bold ({mod}+B)", feature: "bold" },
  { id: "italic", label: "Italic", title: "Italic ({mod}+I)", feature: "italic" },
  { id: "highlight", label: "Highlight", title: "Highlight", feature: "highlight" },
  { id: "heading", label: "Heading", title: "Heading", feature: "heading" },
  { id: "subheading", label: "Subheading", title: "Subheading", feature: "heading" },
  { id: "bulletList", label: "• List", title: "Bulleted list", feature: "lists" },
  { id: "orderedList", label: "1. List", title: "Numbered list", feature: "lists" },
  { id: "quote", label: "Quote", title: "Block quote", feature: "quote" },
  { id: "link", label: "Link", title: "Link ({mod}+K)", feature: "link" },
  { id: "table", label: "Table", title: "Insert table", feature: "table" },
  { id: "picture", label: "Picture", title: "Insert picture", feature: "picture" },
  { id: "pullQuote", label: "Pull quote", title: "Pull quote", feature: "pullQuote" },
  { id: "cite", label: "Cite", title: "Insert citation", feature: "cite" },
  { id: "footnote", label: "Footnote", title: "Insert footnote", feature: "footnote" },
  { id: "undo", label: "Undo", title: "Undo ({mod}+Z)", feature: "history" },
  { id: "redo", label: "Redo", title: "Redo ({mod}+Shift+Z)", feature: "history" },
];

// Mac and iPad read Cmd here: ProseMirror's Mod binds Cmd on Apple devices
// and Ctrl elsewhere, and the save shortcut accepts both keys. Read at call
// time, and without navigator (node tests) the answer is Ctrl.
AdminRichTextEditor.modifierKeyName = function () {
  var nav = typeof navigator !== "undefined" ? navigator : null;
  var source = nav ? (nav.platform || "") + " " + (nav.userAgent || "") : "";
  return /Mac|iPhone|iPad|iPod/.test(source) ? "Cmd" : "Ctrl";
};

/**
 * Replace each {mod} in a text with the platform's modifier key name.
 *
 * @param {string} text - text that may hold {mod}
 * @returns {string} the same text with Cmd or Ctrl in place of {mod}
 */
AdminRichTextEditor.shortcutText = function (text) {
  return text.split("{mod}").join(AdminRichTextEditor.modifierKeyName());
};

/**
 * Fill every [data-shortcut-text] element under root with the platform's
 * key names. Pages mark hint text this way so the static HTML stays in one place.
 *
 * @param {ParentNode} root - document or an element to search
 */
AdminRichTextEditor.applyShortcutText = function (root) {
  root.querySelectorAll("[data-shortcut-text]").forEach(function (el) {
    el.textContent = AdminRichTextEditor.shortcutText(el.textContent);
  });
};

// Every page that loads this file defers it, so the hints are filled once the
// page has parsed. Node tests have no document and skip the listener.
if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", function () {
    AdminRichTextEditor.applyShortcutText(document);
  });
}

var DEFAULT_FEATURES = {
  bold: true, italic: true, heading: true, lists: true, quote: true,
  link: true, table: true, picture: true, pullQuote: true, cite: true,
  footnote: true, identifier: true, video: true, history: true,
  // Off unless a caller asks: admin-witness-texts.js is the one that marks key quotes.
  highlight: false,
};

function normaliseFeatures(features) {
  var out = Object.assign({}, DEFAULT_FEATURES);
  if (Array.isArray(features)) {
    Object.keys(out).forEach(function (key) { out[key] = features.indexOf(key) !== -1; });
  } else if (features && typeof features === "object") {
    Object.keys(features).forEach(function (key) { out[key] = features[key] !== false; });
  }
  return out;
}

AdminRichTextEditor.normaliseFeatures = normaliseFeatures;

// Must equal the rule in frontend/assets/js/utils/safe-url.js and in
// admin-rich-text-paste.js: relative paths and http/https only.
function isSafeHref(value) {
  if (typeof value !== "string") return false;
  var trimmed = value.trim();
  if (!trimmed) return false;
  if (/^mailto:[^/?#]+@[^/?#]+$/i.test(trimmed)) return true;
  if (/^(?![/#?]|\.{1,2}\/)[^/?#]*\./.test(trimmed)) return false;
  try {
    var protocol = new URL(trimmed, "https://relative.invalid").protocol;
    return protocol === "http:" || protocol === "https:";
  } catch (err) {
    return false;
  }
}

AdminRichTextEditor.isSafeHref = isSafeHref;

/**
 * The empty document: one empty paragraph.
 *
 * @returns {{version: number, blocks: Array<object>}}
 */
AdminRichTextEditor.emptyDocument = function () {
  return { version: 1, blocks: [{ type: "paragraph", content: [] }] };
};

// ── Stored document <-> library model mapping ───────────────────────────────
// Pure functions over JSON, exported so tests can round-trip them against
// the real schema without a browser. Unknown blocks, inline nodes or marks
// throw naming the path; nothing unknown is silently dropped or stored.

function fail(path, message) {
  throw new Error("Rich text document " + path + ": " + message);
}

// A footnote's noteId links it to a shared note (api/routes/footnote-notes.js).
// Absent or null means the footnote has its own text only.
function isOptionalNoteId(value) {
  return value === undefined || value === null || (Number.isInteger(value) && value > 0);
}

/**
 * The attrs a footnote takes when its text is set to `text`. A changed text is
 * now the footnote's own, so it drops the link; an unchanged text keeps it, so a
 * save that only re-presses Save does not unshare the note.
 *
 * @param {{text: string, noteId: (number|null)}} current - The node's attrs.
 * @param {string} text - The new text, already trimmed.
 * @returns {{text: string, noteId: (number|null)}}
 */
AdminRichTextEditor.footnoteAttrsAfterEdit = function (current, text) {
  var unchanged = current.text === text;
  return { text: text, noteId: unchanged ? (current.noteId ?? null) : null };
};

function inlineToPm(items, path) {
  if (!Array.isArray(items)) fail(path, "content must be a list");
  var out = [];
  items.forEach(function (item, index) {
    var here = path + "[" + index + "]";
    if (!item || typeof item !== "object") fail(here, "not an object");
    if (item.type === "text") {
      if (typeof item.text !== "string") fail(here, "text must be a string");
      if (!item.text) return;
      var node = { type: "text", text: item.text };
      if (item.marks !== undefined) {
        if (!Array.isArray(item.marks)) fail(here + ".marks", "must be a list");
        var marks = item.marks.map(function (mark, markIndex) {
          if (!mark || AdminRichTextEditor.MARK_TYPES.indexOf(mark.type) === -1) {
            fail(here + ".marks[" + markIndex + "]", "unknown mark " + (mark && mark.type));
          }
          if (mark.type === "link") {
            if (!isSafeHref(mark.href)) fail(here + ".marks[" + markIndex + "]", "unsafe link address");
            return { type: "link", attrs: { href: mark.href.trim() } };
          }
          if (mark.type === "ai") {
            if (!Array.isArray(mark.uses) || !mark.uses.length) fail(here + ".marks[" + markIndex + "]", "uses must be a list");
            return { type: "ai", attrs: { uses: mark.uses } };
          }
          return { type: mark.type };
        });
        // Canonical mark order, duplicates removed.
        marks.sort(function (a, b) {
          return AdminRichTextEditor.MARK_TYPES.indexOf(a.type) -
            AdminRichTextEditor.MARK_TYPES.indexOf(b.type);
        });
        marks = marks.filter(function (mark, i) {
          return i === 0 || mark.type !== marks[i - 1].type;
        });
        if (marks.length) node.marks = marks;
      }
      out.push(node);
    } else if (item.type === "mla") {
      if (!Number.isInteger(item.sourceId)) fail(here, "sourceId must be an integer");
      out.push({ type: "mla", attrs: { sourceId: item.sourceId } });
    } else if (item.type === "footnote") {
      if (typeof item.text !== "string") fail(here, "footnote text must be a string");
      if (!isOptionalNoteId(item.noteId)) fail(here, "noteId must be a positive integer");
      out.push({ type: "footnote", attrs: { text: item.text, noteId: item.noteId ?? null } });
    } else if (item.type === "identifier") {
      if (!Number.isInteger(item.identifierId)) fail(here, "identifierId must be an integer");
      out.push({ type: "identifier", attrs: { identifierId: item.identifierId } });
    } else if (item.type === "hardBreak") {
      out.push({ type: "hardBreak" });
    } else {
      fail(here, "unknown inline type " + item.type);
    }
  });
  return out;
}

function figureAttrs(block, path) {
  if (typeof block.src !== "string" || !block.src) fail(path, "figure src is required");
  if (/^https?:\/\//i.test(block.src) || /\.svg($|\?)/i.test(block.src)) {
    fail(path, "figure src must be a stored path, never a URL or SVG");
  }
  if (block.pictureId !== null && block.pictureId !== undefined &&
      !Number.isInteger(block.pictureId)) {
    fail(path, "pictureId must be an integer or null");
  }
  ["caption", "alt", "credit", "size"].forEach(function (key) {
    if (block[key] !== null && block[key] !== undefined && typeof block[key] !== "string") {
      fail(path + "." + key, "must be a string or null");
    }
  });
  if (block.align !== null && block.align !== undefined &&
      block.align !== "left" && block.align !== "right") {
    fail(path + ".align", "must be left, right or null");
  }
  return withAiUses({
    pictureId: block.pictureId === undefined ? null : block.pictureId,
    src: block.src,
    caption: block.caption === undefined ? null : block.caption,
    alt: block.alt === undefined ? null : block.alt,
    credit: block.credit === undefined ? null : block.credit,
    align: block.align === undefined ? null : block.align,
    size: block.size === undefined ? null : block.size,
  }, block);
}

// Stored only when set, so an unmarked document round-trips unchanged.
function withAiUses(target, source) {
  if (source.aiUses && source.aiUses.length) target.aiUses = source.aiUses;
  return target;
}

function blockToPm(block, path) {
  if (!block || typeof block !== "object") fail(path, "not an object");
  switch (block.type) {
    case "paragraph":
    case "pullQuote":
      return { type: block.type, content: inlineToPm(block.content || [], path + ".content") };
    case "heading":
      if (block.level !== 1 && block.level !== 2) fail(path, "heading level must be 1 or 2");
      return {
        type: "heading", attrs: { level: block.level },
        content: inlineToPm(block.content || [], path + ".content"),
      };
    case "blockquote":
      if (!Array.isArray(block.content) || !block.content.length) {
        fail(path, "blockquote content must be a non-empty list of blocks");
      }
      return {
        type: "blockquote",
        content: block.content.map(function (child, i) {
          return blockToPm(child, path + ".content[" + i + "]");
        }),
      };
    case "bulletList":
    case "orderedList": {
      if (!Array.isArray(block.items) || !block.items.length) {
        fail(path, "list items must be a non-empty list");
      }
      var list = {
        type: block.type,
        content: block.items.map(function (item, i) {
          return {
            type: "listItem",
            content: [{ type: "paragraph", content: inlineToPm(item, path + ".items[" + i + "]") }],
          };
        }),
      };
      if (block.type === "orderedList" && block.start !== undefined) {
        if (!Number.isInteger(block.start) || block.start < 1) {
          fail(path + ".start", "must be a positive integer");
        }
        if (block.start > 1) list.attrs = { start: block.start };
      }
      return list;
    }
    case "figure":
      return { type: "figure", attrs: figureAttrs(block, path) };
    case "video":
      if (typeof block.videoId !== "string" || !block.videoId) {
        fail(path, "videoId is required");
      }
      return {
        type: "video",
        attrs: withAiUses({
          videoId: block.videoId,
          title: block.title === undefined ? null : block.title,
        }, block),
      };
    case "table": {
      if (!Array.isArray(block.rows) || !block.rows.length) fail(path, "table rows are required");
      return {
        type: "table",
        attrs: { aiUses: block.aiUses || null },
        content: block.rows.map(function (row, r) {
          if (!row || !Array.isArray(row.cells) || !row.cells.length) {
            fail(path + ".rows[" + r + "]", "cells are required");
          }
          return {
            type: "table_row",
            content: row.cells.map(function (cell, c) {
              var here = path + ".rows[" + r + "].cells[" + c + "]";
              if (!Array.isArray(cell.content) || !cell.content.length) {
                fail(here, "cell content must be a non-empty list of blocks");
              }
              return {
                type: cell.header ? "table_header" : "table_cell",
                attrs: {
                  colspan: cell.colspan || 1,
                  rowspan: cell.rowspan || 1,
                  colwidth: cell.colwidth || null,
                  align: cell.align || null,
                },
                content: cell.content.map(function (child, i) {
                  return blockToPm(child, here + ".content[" + i + "]");
                }),
              };
            }),
          };
        }),
      };
    }
    default:
      fail(path, "unknown block type " + block.type);
  }
}

function inlineFromPm(items, path) {
  var out = [];
  (items || []).forEach(function (item, index) {
    var here = path + "[" + index + "]";
    if (item.type === "text") {
      var node = { type: "text", text: item.text };
      if (item.marks && item.marks.length) {
        node.marks = item.marks.map(function (mark) {
          if (AdminRichTextEditor.MARK_TYPES.indexOf(mark.type) === -1) {
            fail(here, "unknown mark " + mark.type);
          }
          if (mark.type === "ai") return { type: "ai", uses: mark.attrs.uses };
          return mark.type === "link"
            ? { type: "link", href: mark.attrs.href }
            : { type: mark.type };
        });
      }
      var last = out[out.length - 1];
      if (last && last.type === "text" &&
          JSON.stringify(last.marks || null) === JSON.stringify(node.marks || null)) {
        last.text += node.text;
      } else {
        out.push(node);
      }
    } else if (item.type === "mla") {
      out.push({ type: "mla", sourceId: item.attrs.sourceId });
    } else if (item.type === "footnote") {
      // A plain footnote stores no noteId key, so an unshared body round-trips unchanged.
      var note = { type: "footnote", text: item.attrs.text };
      if (item.attrs.noteId != null) note.noteId = item.attrs.noteId;
      out.push(note);
    } else if (item.type === "identifier") {
      out.push({ type: "identifier", identifierId: item.attrs.identifierId });
    } else if (item.type === "hardBreak") {
      out.push({ type: "hardBreak" });
    } else {
      fail(here, "unknown inline type " + item.type);
    }
  });
  return out;
}

function blockFromPm(block, path) {
  switch (block.type) {
    case "paragraph":
    case "pullQuote":
      return { type: block.type, content: inlineFromPm(block.content, path + ".content") };
    case "heading":
      return {
        type: "heading", level: block.attrs.level,
        content: inlineFromPm(block.content, path + ".content"),
      };
    case "blockquote":
      return {
        type: "blockquote",
        content: (block.content || []).map(function (child, i) {
          return blockFromPm(child, path + ".content[" + i + "]");
        }),
      };
    case "bulletList":
    case "orderedList": {
      var list = { type: block.type };
      if (block.type === "orderedList" && block.attrs && block.attrs.start > 1) {
        list.start = block.attrs.start;
      }
      list.items = (block.content || []).map(function (item, i) {
        var paragraph = (item.content || [])[0] || { content: [] };
        return inlineFromPm(paragraph.content, path + ".items[" + i + "]");
      });
      return list;
    }
    case "figure":
      return Object.assign({ type: "figure" }, figureAttrs(block.attrs, path));
    case "video":
      return withAiUses({
        type: "video", videoId: block.attrs.videoId,
        title: block.attrs.title === undefined ? null : block.attrs.title,
      }, block.attrs);
    case "table":
      return withAiUses({
        type: "table",
        rows: (block.content || []).map(function (row, r) {
          return {
            cells: (row.content || []).map(function (cell, c) {
              return {
                header: cell.type === "table_header",
                align: cell.attrs.align || null,
                colspan: cell.attrs.colspan || 1,
                rowspan: cell.attrs.rowspan || 1,
                colwidth: cell.attrs.colwidth || null,
                content: (cell.content || []).map(function (child, i) {
                  return blockFromPm(child, path + ".rows[" + r + "].cells[" + c + "].content[" + i + "]");
                }),
              };
            }),
          };
        }),
      }, block.attrs || {});
    default:
      fail(path, "unknown block type " + block.type);
  }
}

/**
 * Accept a stored value in any form the editors hand over: a document
 * object, its JSON string, or nothing for an empty document.
 *
 * @param {*} value
 * @returns {{version: number, blocks: Array<object>}}
 */
AdminRichTextEditor.normaliseDocument = function (value) {
  if (value === null || value === undefined || value === "") {
    return AdminRichTextEditor.emptyDocument();
  }
  var doc = value;
  if (typeof value === "string") {
    try { doc = JSON.parse(value); } catch (err) {
      fail("value", "not a document (expected {version: 1, blocks: [...]})");
    }
  }
  if (!doc || typeof doc !== "object" || !Array.isArray(doc.blocks)) {
    fail("value", "not a document (expected {version: 1, blocks: [...]})");
  }
  if (doc.version !== 1) fail("value.version", "unsupported version " + doc.version);
  if (!doc.blocks.length) return AdminRichTextEditor.emptyDocument();
  return doc;
};

/**
 * Stored document to library-model JSON.
 *
 * @param {*} value  document, JSON string, or empty
 * @returns {object} library model JSON with type "doc"
 */
AdminRichTextEditor.documentToPmJson = function (value) {
  var doc = AdminRichTextEditor.normaliseDocument(value);
  return {
    type: "doc",
    content: doc.blocks.map(function (block, i) {
      return blockToPm(block, "blocks[" + i + "]");
    }),
  };
};

/**
 * Library-model JSON to the stored document.
 *
 * @param {object} pmJson
 * @returns {{version: number, blocks: Array<object>}}
 */
AdminRichTextEditor.pmJsonToDocument = function (pmJson) {
  if (!pmJson || pmJson.type !== "doc" || !Array.isArray(pmJson.content)) {
    fail("value", "not a library document");
  }
  var blocks = pmJson.content.map(function (block, i) {
    return blockFromPm(block, "blocks[" + i + "]");
  });
  if (!blocks.length) return AdminRichTextEditor.emptyDocument();
  return { version: 1, blocks: blocks };
};

/**
 * Problems with a stored value, empty when it maps cleanly.
 *
 * @param {*} value
 * @returns {string[]}
 */
AdminRichTextEditor.validateDocument = function (value) {
  try {
    AdminRichTextEditor.documentToPmJson(value);
    return [];
  } catch (err) {
    return [err.message];
  }
};

/**
 * The figure block for an upload/picker picture reference. Accepts the
 * picture contract reference and the older upload response behind the same
 * shape; per-use overrides win, an absent field stays null so the registry
 * value is inherited, and an empty string is kept as explicitly blank.
 *
 * @param {object} reference  {id?, image_path, width, height, alt?, caption?, credit?}
 * @param {{caption?: string|null, alt?: string|null, credit?: string|null,
 *   align?: string|null, size?: string|null}} [overrides]
 * @returns {object} figure block
 */
AdminRichTextEditor.figureFromUpload = function (reference, overrides) {
  reference = reference || {};
  overrides = overrides || {};
  function pick(key) {
    if (overrides[key] !== undefined) return overrides[key];
    return reference[key] === undefined ? null : reference[key];
  }
  var size = pick("size");
  if (!size && reference.width && reference.height) {
    size = reference.width + "x" + reference.height;
  }
  return Object.assign({ type: "figure" }, figureAttrs({
    pictureId: reference.id === undefined ? null : reference.id,
    src: reference.image_path || reference.src || "",
    caption: pick("caption"),
    alt: pick("alt"),
    credit: pick("credit"),
    align: overrides.align === undefined ? null : overrides.align,
    size: size || null,
  }, "figure"));
};

// ── Schema ──────────────────────────────────────────────────────────────────
// Only the basic set exists in the schema, so out-of-set formatting is
// unreachable rather than merely unbound: no underline, strikethrough, code,
// colours, fonts, alignment or deeper headings can enter the document.
// Lists are flat (a list item holds one paragraph; no sink command is
// bound). The data-rich-* attributes are the clipboard form of the atomic
// nodes, read back by admin-rich-text-paste.js on paste.

function dataAttrs(attrs, names) {
  var out = {};
  names.forEach(function (name) {
    if (attrs[name] !== null && attrs[name] !== undefined) {
      out["data-rich-" + name.replace(/[A-Z]/g, function (c) {
        return "-" + c.toLowerCase();
      })] = String(attrs[name]);
    }
  });
  return out;
}

/**
 * Build the editor schema from the vendored library.
 *
 * @param {object} vendor  window.ProseMirrorVendor
 * @returns {object} library Schema
 */
AdminRichTextEditor.createSchema = function (vendor) {
  return new vendor.Schema({
    nodes: {
      doc: { content: "block+" },
      paragraph: {
        group: "block", content: "inline*",
        parseDOM: [{ tag: "p" }],
        toDOM: function () { return ["p", 0]; },
      },
      heading: {
        group: "block", content: "inline*", defining: true,
        attrs: { level: { default: 1 } },
        parseDOM: [
          { tag: "h1", attrs: { level: 1 } },
          { tag: "h2", attrs: { level: 1 } },
          { tag: "h3", attrs: { level: 2 } },
        ],
        toDOM: function (node) { return [node.attrs.level === 1 ? "h2" : "h3", 0]; },
      },
      blockquote: {
        group: "block", content: "block+", defining: true,
        parseDOM: [{ tag: "blockquote" }],
        toDOM: function () { return ["blockquote", 0]; },
      },
      bulletList: {
        group: "block", content: "listItem+",
        parseDOM: [{ tag: "ul" }],
        toDOM: function () { return ["ul", 0]; },
      },
      orderedList: {
        group: "block", content: "listItem+",
        attrs: { start: { default: 1 } },
        parseDOM: [{
          tag: "ol",
          getAttrs: function (dom) {
            return { start: parseInt(dom.getAttribute("start"), 10) || 1 };
          },
        }],
        toDOM: function (node) {
          return node.attrs.start > 1 ? ["ol", { start: node.attrs.start }, 0] : ["ol", 0];
        },
      },
      listItem: {
        content: "paragraph", defining: true,
        parseDOM: [{ tag: "li" }],
        toDOM: function () { return ["li", 0]; },
      },
      pullQuote: {
        group: "block", content: "inline*", defining: true,
        parseDOM: [{ tag: "div[data-rich-pull-quote]" }, { tag: "aside[data-rich-pull-quote]" }],
        toDOM: function () {
          return ["aside", { "data-rich-pull-quote": "", "class": "rich-text-pull-quote" }, 0];
        },
      },
      figure: {
        group: "block", atom: true, selectable: true, draggable: true,
        attrs: {
          pictureId: { default: null }, src: {}, caption: { default: null },
          alt: { default: null }, credit: { default: null },
          align: { default: null }, size: { default: null }, aiUses: { default: null },
        },
        parseDOM: [{
          tag: "figure[data-rich-figure], div[data-rich-figure]",
          getAttrs: function (dom) {
            function read(name) {
              var value = dom.getAttribute("data-rich-" + name);
              return value === null ? null : value;
            }
            var pictureId = parseInt(read("picture-id"), 10);
            return {
              pictureId: isNaN(pictureId) ? null : pictureId,
              src: read("figure") || "",
              caption: read("caption"), alt: read("alt"), credit: read("credit"),
              align: read("align"), size: read("size"),
            };
          },
        }],
        toDOM: function (node) {
          var attrs = dataAttrs(node.attrs, ["pictureId", "caption", "alt", "credit", "align", "size"]);
          attrs["data-rich-figure"] = node.attrs.src;
          return ["figure", attrs,
            ["img", { src: node.attrs.src, alt: node.attrs.alt || "" }]];
        },
      },
      video: {
        group: "block", atom: true, selectable: true,
        attrs: { videoId: {}, title: { default: null }, aiUses: { default: null } },
        parseDOM: [{
          tag: "div[data-rich-video]",
          getAttrs: function (dom) {
            return {
              videoId: dom.getAttribute("data-rich-video"),
              title: dom.getAttribute("data-rich-video-title"),
            };
          },
        }],
        toDOM: function (node) {
          var attrs = { "data-rich-video": node.attrs.videoId };
          if (node.attrs.title) attrs["data-rich-video-title"] = node.attrs.title;
          return ["div", attrs, node.attrs.title || "Video"];
        },
      },
      text: { group: "inline" },
      hardBreak: {
        group: "inline", inline: true, atom: true, selectable: false,
        parseDOM: [{ tag: "br" }],
        toDOM: function () { return ["br"]; },
      },
      mla: {
        group: "inline", inline: true, atom: true, selectable: true,
        attrs: { sourceId: {} },
        parseDOM: [{
          tag: "span[data-rich-mla]",
          getAttrs: function (dom) {
            return { sourceId: parseInt(dom.getAttribute("data-rich-mla"), 10) };
          },
        }],
        toDOM: function (node) {
          return ["span", { "data-rich-mla": String(node.attrs.sourceId) }, "Citation"];
        },
      },
      footnote: {
        group: "inline", inline: true, atom: true, selectable: true,
        attrs: { text: {}, noteId: { default: null } },
        parseDOM: [{
          tag: "span[data-rich-footnote]",
          getAttrs: function (dom) {
            var noteId = Number(dom.getAttribute("data-rich-footnote-note-id"));
            return {
              text: dom.getAttribute("data-rich-footnote") || "",
              noteId: Number.isInteger(noteId) && noteId > 0 ? noteId : null,
            };
          },
        }],
        toDOM: function (node) {
          var attrs = { "data-rich-footnote": node.attrs.text };
          if (node.attrs.noteId != null) attrs["data-rich-footnote-note-id"] = String(node.attrs.noteId);
          return ["span", attrs, "Footnote"];
        },
      },
      identifier: {
        group: "inline", inline: true, atom: true, selectable: true,
        attrs: { identifierId: {} },
        parseDOM: [{
          tag: "span[data-rich-identifier]",
          getAttrs: function (dom) {
            return { identifierId: parseInt(dom.getAttribute("data-rich-identifier"), 10) };
          },
        }],
        toDOM: function (node) {
          return ["span", { "data-rich-identifier": String(node.attrs.identifierId) }, "Identifier"];
        },
      },
    },
    marks: {
      bold: {
        parseDOM: [{ tag: "strong" }, { tag: "b" }],
        toDOM: function () { return ["strong", 0]; },
      },
      italic: {
        parseDOM: [{ tag: "em" }, { tag: "i" }],
        toDOM: function () { return ["em", 0]; },
      },
      highlight: {
        parseDOM: [{ tag: "mark" }],
        toDOM: function () { return ["mark", 0]; },
      },
      ai: {
        attrs: { uses: {} }, inclusive: false,
        parseDOM: [{
          tag: "span[data-ai]",
          getAttrs: function (dom) {
            return { uses: dom.getAttribute("data-ai").split(" ") };
          },
        }],
        toDOM: function (node) {
          return ["span", aiDomAttrs(node.attrs.uses), 0];
        },
      },
      link: {
        attrs: { href: {} }, inclusive: false,
        parseDOM: [{
          tag: "a[href]",
          getAttrs: function (dom) {
            var href = dom.getAttribute("href");
            return isSafeHref(href) ? { href: href.trim() } : false;
          },
        }],
        toDOM: function (node) {
          return ["a", { href: node.attrs.href }, 0];
        },
      },
    },
  });
};

// Table nodes join the schema through the library's table module, with the
// house align cell attribute. Widths and spans are the library's native
// colwidth/colspan/rowspan, mapped exactly to the stored shape.
function schemaWithTables(vendor) {
  var base = AdminRichTextEditor.createSchema(vendor);
  var nodes = base.spec.nodes.append(vendor.tableNodes({
    tableGroup: "block",
    cellContent: "block+",
    cellAttributes: {
      align: {
        default: null,
        getFromDOM: function (dom) { return dom.style.textAlign || null; },
        setDOMAttr: function (value, attrs) {
          if (value) attrs.style = "text-align:" + value;
        },
      },
    },
  }));
  nodes = nodes.update("table", Object.assign({}, nodes.get("table"), { attrs: { aiUses: { default: null } } }));
  return new vendor.Schema({ nodes: nodes, marks: base.spec.marks });
}

AdminRichTextEditor.createSchemaWithTables = schemaWithTables;

// One equal band for each use, so that overlapping uses all show. Sorted, so
// that the same uses look the same whatever order they were added in.
// admin-components/ai-highlight.css draws --ai-bands.
function aiDomAttrs(uses) {
  var sorted = uses.slice().sort();
  var bands = sorted.map(function (key, index) {
    return "var(--ai-" + key + ") " + (index * 100 / sorted.length) + "% " +
      ((index + 1) * 100 / sorted.length) + "%";
  });
  return { "data-ai": uses.join(" "), style: "--ai-bands: linear-gradient(to bottom, " + bands.join(", ") + ")" };
}

// The figure or video that is selected, or the table that holds the cursor.
function aiBlockAt(selection) {
  if (selection.node && selection.node.type.spec.attrs && "aiUses" in selection.node.type.spec.attrs) {
    return { node: selection.node, pos: selection.from };
  }
  if (!selection.empty) return null;
  var $from = selection.$from;
  for (var depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === "table") return { node: $from.node(depth), pos: $from.before(depth) };
  }
  return null;
}

/**
 * Enter beside a line break (Shift+Enter or a plain-text paste) turns that
 * break into the paragraph break. A plain split would keep it and the page
 * would show a blank line as well. Only for paragraphs of the body itself.
 *
 * @param {object} state - ProseMirror EditorState.
 * @returns {object|null} The transaction, or null when no break is beside the cursor.
 */
AdminRichTextEditor.breakToParagraphTransaction = function (state) {
  var $from = state.selection.$from;
  if (!state.selection.empty || $from.depth !== 1 || $from.parent.type.name !== "paragraph") return null;
  var isBreak = function (node) { return Boolean(node) && node.type.name === "hardBreak"; };
  var from = $from.pos;
  var to = $from.pos;
  while (isBreak(state.doc.resolve(from).nodeBefore)) from -= 1;
  while (isBreak(state.doc.resolve(to).nodeAfter)) to += 1;
  if (from === to) return null;
  return state.tr.delete(from, to).split(from).scrollIntoView();
};

// The selected text, one run for each text node, with the uses that it holds.
function aiRuns(state, from, to) {
  var runs = [];
  state.doc.nodesBetween(from, to, function (node, pos) {
    if (!node.isText) return true;
    var start = Math.max(from, pos);
    var end = Math.min(to, pos + node.nodeSize);
    if (end > start) runs.push({ from: start, to: end, uses: aiUsesOf(state, node) });
    return false;
  });
  return runs;
}

function aiUsesOf(state, node) {
  var mark = node && state.schema.marks.ai.isInSet(node.marks);
  return mark ? mark.attrs.uses : [];
}

// The unbroken marked text round the cursor that holds the use, or any use for
// null. Neighbouring text nodes differ in other marks, so one node is too few.
function aiStretchAt(state, use) {
  var $from = state.selection.$from;
  var stretches = [];
  var open = null;
  $from.parent.forEach(function (child, offset) {
    var uses = aiUsesOf(state, child);
    if (use === null ? !uses.length : uses.indexOf(use) === -1) {
      open = null;
      return;
    }
    if (!open) stretches.push(open = { from: $from.start() + offset });
    open.to = $from.start() + offset + child.nodeSize;
  });
  return stretches.filter(function (stretch) {
    return stretch.from <= $from.pos && stretch.to >= $from.pos;
  })[0] || null;
}

/**
 * The uses that the highlighter shows as switched on: those of the selected
 * figure, video or table, of the text at the cursor, or of all the selected
 * text.
 *
 * @param {object} state  editor state
 * @returns {string[]}
 */
AdminRichTextEditor.aiUsesAt = function (state) {
  var block = aiBlockAt(state.selection);
  if (block) return block.node.attrs.aiUses || [];
  var selection = state.selection;
  if (selection.empty) {
    return aiUsesOf(state, selection.$from.nodeBefore).concat(aiUsesOf(state, selection.$from.nodeAfter))
      .filter(function (use, index, all) { return all.indexOf(use) === index; });
  }
  var runs = aiRuns(state, selection.from, selection.to);
  if (!runs.length) return [];
  return runs[0].uses.filter(function (use) {
    return runs.every(function (run) { return run.uses.indexOf(use) !== -1; });
  });
};

/**
 * The change that the highlighter makes to the selection: the selected figure,
 * video or table, or else the selected text. A use that the whole selection
 * already has is removed, otherwise it is added. A cursor inside marked text
 * stands for the whole marked stretch, so it can only remove.
 *
 * @param {object} state  editor state
 * @param {?string} use  an AI-use key, or null to remove every mark
 * @returns {?object} a transaction, or null when there is nothing to change
 */
AdminRichTextEditor.aiTransaction = function (state, use) {
  var toggle = function (uses, add) {
    var rest = uses.filter(function (key) { return key !== use; });
    return add ? rest.concat(use) : rest;
  };
  var block = aiBlockAt(state.selection);
  if (block) {
    var held = block.node.attrs.aiUses || [];
    var next = use === null ? [] : toggle(held, held.indexOf(use) === -1);
    return state.tr.setNodeMarkup(block.pos, null,
      Object.assign({}, block.node.attrs, { aiUses: next.length ? next : null }));
  }
  var range = state.selection.empty ? aiStretchAt(state, use) : state.selection;
  if (!range) return null;
  var type = state.schema.marks.ai;
  var runs = aiRuns(state, range.from, range.to);
  if (!runs.length) return null;
  var add = use !== null && !runs.every(function (run) { return run.uses.indexOf(use) !== -1; });
  return runs.reduce(function (tr, run) {
    var uses = use === null ? [] : toggle(run.uses, add);
    tr.removeMark(run.from, run.to, type);
    return uses.length ? tr.addMark(run.from, run.to, type.create({ uses: uses })) : tr;
  }, state.tr);
};

// Marked blocks take no mark in the DOM, so a decoration gives them the
// attributes of aiDomAttrs() for admin-components/ai-highlight.css to colour.
function aiBlockDecorations(vendor) {
  return new vendor.Plugin({
    props: {
      decorations: function (state) {
        var found = [];
        state.doc.descendants(function (node, pos) {
          if (node.attrs.aiUses) {
            found.push(vendor.Decoration.node(pos, pos + node.nodeSize, aiDomAttrs(node.attrs.aiUses)));
          }
        });
        return vendor.DecorationSet.create(state.doc, found);
      },
    },
  });
}

// ── Block formats ───────────────────────────────────────────────────────────
// Shift+Enter and paste leave several lines inside one paragraph, so a block
// format first gives each selected line its own block. Without that split the
// format spreads to text the author did not select.

var LINE_BLOCKS = ["paragraph", "heading", "pullQuote"];

// An empty stretch counts when the selection covers it, so a cursor or a
// select-all still finds blank lines.
function selectionTouches(from, to, start, end) {
  if (from === to || start === end) return from <= end && to >= start;
  return from < end && to > start;
}

function selectedTextblocks(doc, from, to) {
  var found = [];
  doc.descendants(function (node, pos) {
    if (!node.isTextblock) return true;
    var start = pos + 1;
    if (LINE_BLOCKS.indexOf(node.type.name) !== -1 &&
        selectionTouches(from, to, start, start + node.content.size)) {
      found.push({ node: node, start: start });
    }
    return false;
  });
  return found;
}

// The hard breaks to turn into block boundaries: the ones around and between
// the selected lines, and the ones beside a blank line in a touched block.
function lineSplits(doc, from, to) {
  var splits = [];
  selectedTextblocks(doc, from, to).forEach(function (block) {
    var breaks = [];
    block.node.forEach(function (child, offset) {
      if (child.type.name === "hardBreak") breaks.push(block.start + offset);
    });
    var starts = [block.start].concat(breaks.map(function (pos) { return pos + 1; }));
    var ends = breaks.concat(block.start + block.node.content.size);
    var selected = starts.map(function (start, i) {
      return selectionTouches(from, to, start, ends[i]);
    });
    var depth = doc.resolve(block.start).node(-1).type.name === "listItem" ? 2 : 1;
    breaks.forEach(function (pos, i) {
      var blank = starts[i] === ends[i] || starts[i + 1] === ends[i + 1];
      if (blank || selected[i] || selected[i + 1]) splits.push({ pos: pos, depth: depth });
    });
  });
  return splits;
}

// Library commands act on a state, so run one on a scratch state and copy its
// steps into the single transaction that one undo reverses.
function runWithin(vendor, tr, from, to, command) {
  var state = vendor.EditorState.create({
    doc: tr.doc, selection: vendor.TextSelection.create(tr.doc, from, to),
  });
  command(state, function (next) {
    next.steps.forEach(function (step) { tr.step(step); });
  });
}

function insideNode($pos, typeName) {
  for (var depth = $pos.depth; depth > 0; depth--) {
    if ($pos.node(depth).type.name === typeName) return true;
  }
  return false;
}

function liftFromLists(vendor, tr, starts, listItem) {
  var mapped = starts.slice();
  for (var i = 0; i < mapped.length; i++) {
    if (tr.doc.resolve(mapped[i]).node(-1).type !== listItem) continue;
    var before = tr.steps.length;
    runWithin(vendor, tr, mapped[i], mapped[i], vendor.liftListItem(listItem));
    var moved = tr.mapping.slice(before);
    mapped = mapped.map(function (pos) { return moved.map(pos); });
  }
  return mapped;
}

// One list for each run of neighbouring paragraphs; a blank line or another
// block between two runs keeps their lists apart. A list item holds one
// paragraph, so the library's wrapInList refuses several paragraphs at once:
// each is wrapped alone and then joined to the list after it. Working from the
// last paragraph back keeps the earlier positions true.
function wrapRunsInList(tr, starts, listType, listItem) {
  var laterStart = null;
  starts.slice().reverse().forEach(function (start) {
    var $start = tr.doc.resolve(start);
    var size = $start.parent.nodeSize;
    var joins = laterStart === start + size;
    var range = tr.doc.resolve(start - 1).blockRange(tr.doc.resolve(start - 1 + size));
    tr.wrap(range, [{ type: listType }, { type: listItem }]);
    if (joins) tr.join(start - 1 + size + 4);
    laterStart = start;
  });
}

/**
 * The change one block format makes to the selection. Each selected line gets
 * the format; when every one already has it, the format is removed. Blank
 * lines are left plain unless the selection holds nothing else.
 *
 * @param {object} vendor  window.ProseMirrorVendor
 * @param {object} state  editor state
 * @param {{type: string, level?: number}} format  "paragraph", "heading",
 *   "pullQuote", "bulletList", "orderedList" or "blockquote"
 * @returns {?object} a transaction, or null when no text block is selected
 */
AdminRichTextEditor.formatTransaction = function (vendor, state, format) {
  var nodes = state.schema.nodes;
  var tr = state.tr;
  var from = state.selection.from;
  var to = state.selection.to;
  lineSplits(state.doc, from, to).reverse().forEach(function (split) {
    tr.delete(split.pos, split.pos + 1).split(split.pos, split.depth);
  });
  from = tr.mapping.map(from, 1);
  to = Math.max(from, tr.mapping.map(to, -1));
  var blocks = selectedTextblocks(tr.doc, from, to);
  var filled = blocks.filter(function (block) { return block.node.content.size; });
  if (filled.length) blocks = filled;
  if (!blocks.length) return null;
  var starts = blocks.map(function (block) { return block.start; });
  var before = tr.steps.length;
  var finish = function () {
    var moved = tr.mapping.slice(before);
    if (!(state.selection instanceof vendor.TextSelection)) return tr.scrollIntoView();
    return tr.setSelection(vendor.TextSelection.between(
      tr.doc.resolve(moved.map(from, 1)), tr.doc.resolve(moved.map(to, -1))))
      .scrollIntoView();
  };

  if (format.type === "blockquote") {
    var quoted = starts.every(function (start) {
      return insideNode(tr.doc.resolve(start), "blockquote");
    });
    var last = blocks[blocks.length - 1];
    runWithin(vendor, tr, starts[0], last.start + last.node.content.size,
      quoted ? vendor.lift : vendor.wrapIn(nodes.blockquote));
    return finish();
  }

  var isList = format.type === "bulletList" || format.type === "orderedList";
  var already = blocks.every(function (block) {
    var $start = tr.doc.resolve(block.start);
    if (isList) return $start.depth > 1 && $start.node(-2).type === nodes[format.type];
    return block.node.type === nodes[format.type] &&
      (!format.level || block.node.attrs.level === format.level);
  });
  starts = liftFromLists(vendor, tr, starts, nodes.listItem);
  if (already && isList) return finish();
  var type = isList || already ? nodes.paragraph : nodes[format.type];
  starts.forEach(function (start) {
    tr.setNodeMarkup(start - 1, type,
      type === nodes.heading ? { level: format.level } : null);
  });
  if (isList) wrapRunsInList(tr, starts, nodes[format.type], nodes.listItem);
  return finish();
};

// Bold or italic goes on the whole selection, and comes off only when all of
// it already has the mark.
function toggleWholeMark(vendor, markType) {
  return vendor.toggleMark(markType, null, { removeWhenPresent: false });
}

// ── Mount ───────────────────────────────────────────────────────────────────

var editorCounter = 0;

function visibleError(container, message) {
  var box = document.createElement("div");
  box.className = "rich-text-editor__error";
  box.setAttribute("role", "alert");
  box.textContent = message;
  container.appendChild(box);
  return box;
}

function errorHandle(message) {
  return {
    error: message,
    getValue: function () { throw new Error(message); },
    setValue: function () { throw new Error(message); },
    isDirty: function () { return false; },
    isEmpty: function () { return true; },
    destroy: function () {},
  };
}

/**
 * Mount an editor into a container.
 *
 * @param {Element} container
 * @param {{value?: object|string|null,
 *   onChange?: function(object, object): void,
 *   features?: object|string[], label?: string, placeholder?: string,
 *   citationLabel?: function(number): string|null,
 *   sources?: Array<number|{id: number, label?: string}>,
 *   brokenSourceIds?: number[],
 *   onCite?: function(object): void,
 *   onCitationClick?: function(number, object): void,
 *   onFigureClick?: function(object, object): void,
 *   onInsertPicture?: function(object): void,
 *   uploadPicture?: function(object): Promise<object>,
 *   onToast?: function(string, string): void}} [opts]
 *   `sources` names the attached sources; a citation whose source is not
 *   among them (or is in brokenSourceIds) shows the broken-citation state.
 * @returns {object} handle with getValue/setValue/isDirty/markClean/destroy,
 *   insert commands, figure/footnote/citation access for the panels, and
 *   selection save/restore. On a load or mapping failure the handle carries
 *   `error` and the container shows the message.
 */
AdminRichTextEditor.mount = function (container, opts) {
  opts = opts || {};
  if (!container || typeof container.appendChild !== "function") {
    console.warn("AdminRichTextEditor.mount: container is required.");
    return errorHandle("The editor could not start: no container was given.");
  }
  var vendor = globalScope.ProseMirrorVendor;
  if (!vendor) {
    var missing = "The editor could not load. Reload the page; if this keeps " +
      "happening, the editor script is missing from the page.";
    visibleError(container, missing);
    console.error("AdminRichTextEditor.mount: ProseMirrorVendor global is missing.");
    return errorHandle(missing);
  }
  if (vendor.version !== AdminRichTextEditor.VENDOR_VERSION) {
    var mismatch = "The editor could not load: the editor library on this page " +
      "does not match the version this form expects. Reload the page.";
    visibleError(container, mismatch);
    console.error("AdminRichTextEditor.mount: vendor version " + vendor.version +
      " does not match " + AdminRichTextEditor.VENDOR_VERSION);
    return errorHandle(mismatch);
  }
  var tableHelper = globalScope.AdminRichTextTable;
  var pasteHelper = globalScope.AdminRichTextPaste;
  if (!tableHelper || !pasteHelper) {
    var helperMissing = "The editor could not load: a supporting editor script " +
      "is missing from the page. Reload the page.";
    visibleError(container, helperMissing);
    console.error("AdminRichTextEditor.mount: AdminRichTextTable/AdminRichTextPaste not loaded.");
    return errorHandle(helperMissing);
  }

  var features = normaliseFeatures(opts.features);
  var schema;
  var docNode;
  try {
    schema = schemaWithTables(vendor);
    docNode = schema.nodeFromJSON(AdminRichTextEditor.documentToPmJson(opts.value));
    docNode.check();
  } catch (err) {
    var mapping = "This text could not be opened in the editor: " + err.message +
      " Nothing has been changed; do not save this record until it is looked at.";
    visibleError(container, mapping);
    console.error("AdminRichTextEditor.mount: mapping failed.", err);
    return errorHandle(mapping);
  }

  editorCounter++;
  var uid = "rich-text-" + editorCounter;
  var root = document.createElement("div");
  root.className = "rich-text-editor";
  container.appendChild(root);

  var toolbar = document.createElement("div");
  toolbar.className = "rich-text-editor__toolbar";
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", (opts.label || "Text") + " formatting");
  root.appendChild(toolbar);

  var tableBar = document.createElement("div");
  tableBar.className = "rich-text-editor__table-bar";
  tableBar.setAttribute("role", "toolbar");
  tableBar.setAttribute("aria-label", "Table");
  tableBar.hidden = true;
  root.appendChild(tableBar);

  var popover = document.createElement("div");
  popover.className = "rich-text-editor__popover";
  popover.hidden = true;
  root.appendChild(popover);

  var surfaceHost = document.createElement("div");
  surfaceHost.className = "rich-text-editor__surface-host";
  root.appendChild(surfaceHost);

  var status = document.createElement("div");
  status.className = "rich-text-editor__status";
  status.setAttribute("aria-live", "polite");
  root.appendChild(status);

  var citationState = {
    sources: opts.sources || null,
    brokenSourceIds: opts.brokenSourceIds || [],
    citationLabel: opts.citationLabel || null,
  };
  var changeListeners = [];
  var selectionListeners = [];
  if (opts.onChange) changeListeners.push(opts.onChange);
  var savedSelection = null;
  var pastePlainArmed = false;
  var cleanSnapshot = null;
  var view = null;
  var destroyed = false;

  function toast(message, kind) {
    if (!message) return;
    if (opts.onToast) { opts.onToast(message, kind || "info"); return; }
    if (typeof globalScope.showToast === "function") {
      globalScope.showToast(message, kind === "error" ? "error" : "info");
      return;
    }
    status.textContent = message;
    status.className = "rich-text-editor__status" +
      (kind === "error" ? " rich-text-editor__status--error" : "");
  }

  function isBrokenCitation(sourceId) {
    if (citationState.brokenSourceIds.indexOf(sourceId) !== -1) return true;
    if (!citationState.sources) return false;
    return !citationState.sources.some(function (source) {
      return (typeof source === "object" ? source.id : source) === sourceId;
    });
  }

  function citationText(sourceId) {
    if (isBrokenCitation(sourceId)) return "Broken citation — source removed";
    if (citationState.citationLabel) {
      var labelled = citationState.citationLabel(sourceId);
      if (labelled) return labelled;
    }
    if (citationState.sources) {
      for (var i = 0; i < citationState.sources.length; i++) {
        var source = citationState.sources[i];
        if (typeof source === "object" && source.id === sourceId && source.label) {
          return source.label;
        }
      }
    }
    return "Citation";
  }

  // Atomic chips: one selectable unit each, labelled in the author's words.
  function chipView(kind, label, extraClass) {
    return function (node) {
      var dom = document.createElement(kind === "figure" || kind === "video" ? "div" : "span");
      dom.className = "rich-text-chip rich-text-chip--" + kind + (extraClass || "");
      dom.setAttribute("data-rich-chip", kind);
      if (kind === "mla") dom.setAttribute("data-source-id", String(node.attrs.sourceId));
      var labelEl = document.createElement("span");
      labelEl.className = "rich-text-chip__label";
      labelEl.textContent = label(node);
      dom.appendChild(labelEl);
      if (kind === "figure" && node.attrs.src) {
        var img = document.createElement("img");
        img.className = "rich-text-chip__image";
        img.src = node.attrs.src;
        img.alt = node.attrs.alt || "";
        img.loading = "lazy";
        dom.insertBefore(img, labelEl);
        if (node.attrs.align) dom.classList.add("rich-text-chip--align-" + node.attrs.align);
      }
      dom.addEventListener("click", function () {
        if (kind === "footnote") openFootnotePopover(node, true);
        if (kind === "mla" && opts.onCitationClick) opts.onCitationClick(node.attrs.sourceId, handle);
        if (kind === "figure" && opts.onFigureClick) opts.onFigureClick(node.attrs, handle);
      });
      return {
        dom: dom,
        ignoreMutation: function () { return true; },
        update: function (updated) {
          if (updated.type.name !== kind) return false;
          labelEl.textContent = label(updated);
          return true;
        },
      };
    };
  }

  // Footnote numbers and broken-citation styling follow document order and
  // the attached-source state, refreshed after every transaction.
  function refreshChips() {
    if (!view || !view.dom || typeof view.dom.querySelectorAll !== "function") return;
    var footnoteChips = view.dom.querySelectorAll('[data-rich-chip="footnote"] .rich-text-chip__label');
    footnoteChips.forEach(function (el, index) {
      el.textContent = "Footnote " + (index + 1);
    });
    var mlaChips = view.dom.querySelectorAll('[data-rich-chip="mla"]');
    mlaChips.forEach(function (el) {
      var sourceId = parseInt(el.getAttribute("data-source-id"), 10);
      var broken = isBrokenCitation(sourceId);
      el.classList.toggle("rich-text-chip--broken", broken);
      var labelEl = el.querySelector(".rich-text-chip__label");
      if (labelEl) labelEl.textContent = citationText(sourceId);
      el.setAttribute("title", broken
        ? "This citation's source is no longer attached. Reattach it or remove the citation."
        : "Citation");
    });
  }

  var placeholderKey = new vendor.PluginKey("richTextPicturePlaceholders");
  var placeholderPlugin = new vendor.Plugin({
    key: placeholderKey,
    state: {
      init: function () { return vendor.DecorationSet.empty; },
      apply: function (tr, set) {
        set = set.map(tr.mapping, tr.doc);
        var meta = tr.getMeta(placeholderKey);
        if (meta && meta.add) {
          var widget = document.createElement("div");
          widget.className = "rich-text-editor__picture-placeholder";
          widget.textContent = "Uploading picture…";
          set = set.add(tr.doc, [
            vendor.Decoration.widget(meta.add.pos, widget, { id: meta.add.id }),
          ]);
        }
        if (meta && meta.remove) {
          set = set.remove(set.find(null, null, function (spec) {
            return spec.id === meta.remove;
          }));
        }
        return set;
      },
    },
    props: {
      decorations: function (state) { return placeholderKey.getState(state); },
    },
  });

  function findPlaceholder(id) {
    var set = placeholderKey.getState(view.state);
    var found = set.find(null, null, function (spec) { return spec.id === id; });
    return found.length ? found[0].from : null;
  }

  var handle = null;

  function run(command) {
    if (!view || destroyed) return false;
    var done = command(view.state, view.dispatch, view);
    view.focus();
    return !!done;
  }

  function currentBlock() {
    var $from = view.state.selection.$from;
    for (var depth = $from.depth; depth > 0; depth--) {
      var node = $from.node(depth);
      if (node.isBlock) return node;
    }
    return null;
  }

  function inList(typeName) {
    var $from = view.state.selection.$from;
    for (var depth = $from.depth; depth > 0; depth--) {
      if ($from.node(depth).type.name === typeName) return true;
    }
    return false;
  }

  function inTable() {
    var $from = view.state.selection.$from;
    for (var depth = $from.depth; depth > 0; depth--) {
      if ($from.node(depth).type.name === "table") return true;
    }
    return false;
  }

  // Bold and italic light only when all the selected text has them, which is
  // when toggleWholeMark removes them. A link lights if any text has one.
  function markActive(markType) {
    var state = view.state;
    var range = state.selection;
    if (range.empty) {
      return !!markType.isInSet(state.storedMarks || range.$from.marks());
    }
    var marked = 0;
    var plain = 0;
    state.doc.nodesBetween(range.from, range.to, function (node) {
      if (!node.isText) return;
      if (markType.isInSet(node.marks)) marked++;
      else plain++;
    });
    return marked > 0 && (markType === schema.marks.link || plain === 0);
  }

  function insertInlineNode(node) {
    return run(function (state, dispatch) {
      var tr = state.tr.replaceSelectionWith(node, false);
      tr.setSelection(vendor.TextSelection.near(tr.doc.resolve(tr.selection.to)));
      dispatch(tr.scrollIntoView());
      return true;
    });
  }

  function insertBlockNode(node) {
    return run(function (state, dispatch) {
      var tr = state.tr.replaceSelectionWith(node);
      // A paragraph after a trailing atom block gives the cursor somewhere
      // to land and type.
      var after = tr.selection.to;
      if (after >= tr.doc.content.size - 1) {
        tr.insert(tr.doc.content.size, schema.nodes.paragraph.create());
      }
      tr.setSelection(vendor.TextSelection.near(
        tr.doc.resolve(Math.min(after + 1, tr.doc.content.size))));
      dispatch(tr.scrollIntoView());
      return true;
    });
  }

  function insertBlocks(blocks) {
    if (!blocks.length) return false;
    var fragment;
    try {
      var doc = schema.nodeFromJSON({
        type: "doc",
        content: blocks.map(function (block, i) { return blockToPm(block, "paste[" + i + "]"); }),
      });
      doc.check();
      fragment = doc.content;
    } catch (err) {
      toast("That paste could not be inserted: " + err.message, "error");
      console.error("AdminRichTextEditor: paste mapping failed.", err);
      return false;
    }
    var first = blocks[0];
    var last = blocks[blocks.length - 1];
    var openStart = first.type === "paragraph" || first.type === "heading" ||
      first.type === "pullQuote" ? 1 : 0;
    var openEnd = last.type === "paragraph" || last.type === "heading" ||
      last.type === "pullQuote" ? 1 : 0;
    return run(function (state, dispatch) {
      dispatch(state.tr.replaceSelection(
        new vendor.Slice(fragment, openStart, openEnd)).scrollIntoView());
      return true;
    });
  }

  function uploadPicture(file) {
    // The page passes the upload call in: this foundation editor must not
    // call the Pictures module above its layer.
    if (opts.uploadPicture) return opts.uploadPicture(file);
    return Promise.reject(new Error(
      "Picture upload is not available on this page: no upload call was " +
        "passed to the editor. Reload the page.",
    ));
  }

  function insertPictureFiles(files) {
    if (!features.picture) {
      toast("Pictures are not part of this field.", "error");
      return Promise.resolve({ inserted: 0, failed: files.length });
    }
    return pasteHelper.handlePastedFiles(files, {
      upload: uploadPicture,
      figureFromUpload: function (reference) {
        return AdminRichTextEditor.figureFromUpload(reference);
      },
      insertPlaceholder: function (id) {
        var pos = view.state.selection.from;
        view.dispatch(view.state.tr.setMeta(placeholderKey, { add: { id: id, pos: pos } }));
      },
      replacePlaceholder: function (id, figure) {
        var pos = findPlaceholder(id);
        var tr = view.state.tr.setMeta(placeholderKey, { remove: id });
        if (pos !== null) {
          tr.insert(pos, schema.nodeFromJSON(blockToPm(figure, "figure")));
        }
        view.dispatch(tr.scrollIntoView());
      },
      removePlaceholder: function (id) {
        view.dispatch(view.state.tr.setMeta(placeholderKey, { remove: id }));
      },
      onError: function (err) {
        toast("Picture upload failed: " + (err.message || "unknown error"), "error");
      },
    });
  }

  // ── Popovers (link, table size, footnote) ────────────────────────────────

  function closePopover() {
    popover.hidden = true;
    popover.textContent = "";
  }

  function openPopover(build) {
    closePopover();
    popover.hidden = false;
    build(popover);
    var first = popover.querySelector("input, textarea, select, button");
    if (first) first.focus();
  }

  function popoverField(labelText, input) {
    var wrap = document.createElement("label");
    wrap.className = "rich-text-editor__popover-field";
    var label = document.createElement("span");
    label.textContent = labelText;
    wrap.appendChild(label);
    wrap.appendChild(input);
    return wrap;
  }

  function popoverActions(buttons) {
    var row = document.createElement("div");
    row.className = "rich-text-editor__popover-actions";
    buttons.forEach(function (button) { row.appendChild(button); });
    return row;
  }

  function makeButton(label, className, onClick) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = className || "admin-btn admin-btn--secondary admin-btn--sm";
    button.textContent = label;
    button.addEventListener("mousedown", function (event) { event.preventDefault(); });
    button.addEventListener("click", onClick);
    return button;
  }

  function openLinkPopover() {
    saveSelection();
    var existing = "";
    var state = view.state;
    state.doc.nodesBetween(state.selection.from, state.selection.to, function (node) {
      var mark = schema.marks.link.isInSet(node.marks);
      if (mark) existing = mark.attrs.href;
    });
    openPopover(function (host) {
      var input = document.createElement("input");
      input.type = "url";
      input.className = "admin-input";
      input.spellcheck = false;
      input.placeholder = "https://… or /path";
      input.value = existing;
      host.appendChild(popoverField("Link address", input));
      var apply = makeButton("Apply link", "admin-btn admin-btn--primary admin-btn--sm", function () {
        var href = input.value.trim();
        if (!isSafeHref(href)) {
          toast("That link address cannot be used. Use an https:// address or a site path starting with /.", "error");
          input.focus();
          return;
        }
        closePopover();
        restoreSelection();
        applyLink(href);
      });
      var remove = makeButton("Remove link", null, function () {
        closePopover();
        restoreSelection();
        run(function (state2, dispatch) {
          dispatch(state2.tr.removeMark(
            state2.selection.from, state2.selection.to, schema.marks.link));
          return true;
        });
      });
      var cancel = makeButton("Cancel", null, function () {
        closePopover();
        restoreSelection();
        view.focus();
      });
      host.appendChild(popoverActions([apply, remove, cancel]));
      input.addEventListener("keydown", function (event) {
        if (event.key === "Enter") { event.preventDefault(); apply.click(); }
        if (event.key === "Escape") cancel.click();
      });
    });
  }

  function applyLink(href) {
    return run(function (state, dispatch) {
      var mark = schema.marks.link.create({ href: href });
      if (state.selection.empty) {
        var textNode = schema.text(href, [mark]);
        dispatch(state.tr.replaceSelectionWith(textNode, false).scrollIntoView());
      } else {
        dispatch(state.tr.addMark(state.selection.from, state.selection.to, mark)
          .scrollIntoView());
      }
      return true;
    });
  }

  function openTablePopover() {
    saveSelection();
    openPopover(function (host) {
      var rows = document.createElement("input");
      rows.type = "number"; rows.min = "1"; rows.max = "50"; rows.value = "3";
      rows.className = "admin-input";
      var columns = document.createElement("input");
      columns.type = "number"; columns.min = "1"; columns.max = "20"; columns.value = "3";
      columns.className = "admin-input";
      host.appendChild(popoverField("Rows", rows));
      host.appendChild(popoverField("Columns", columns));
      var insert = makeButton("Insert table", "admin-btn admin-btn--primary admin-btn--sm", function () {
        closePopover();
        restoreSelection();
        handle.insertTable(parseInt(rows.value, 10) || 1, parseInt(columns.value, 10) || 1);
      });
      var cancel = makeButton("Cancel", null, function () {
        closePopover();
        restoreSelection();
        view.focus();
      });
      host.appendChild(popoverActions([insert, cancel]));
    });
  }

  function openFootnotePopover(existingNode, fromChip) {
    saveSelection();
    openPopover(function (host) {
      var input = document.createElement("textarea");
      input.className = "admin-textarea";
      input.rows = 3;
      input.spellcheck = true;
      input.setAttribute("lang", "en-AU");
      input.value = existingNode ? existingNode.attrs.text : "";
      host.appendChild(popoverField("Footnote text", input));
      var save = makeButton(
        existingNode ? "Save footnote" : "Insert footnote",
        "admin-btn admin-btn--primary admin-btn--sm",
        function () {
          var text = input.value.trim();
          if (!text) {
            toast("Write the footnote text first.", "error");
            input.focus();
            return;
          }
          closePopover();
          restoreSelection();
          if (existingNode && fromChip) {
            var index = footnoteIndexOfNode(existingNode);
            if (index !== -1) handle.updateFootnote(index, text);
          } else {
            handle.insertFootnote(text);
          }
        });
      var buttons = [save];
      if (existingNode && fromChip) {
        buttons.push(makeButton("Remove footnote",
          "admin-btn admin-btn--danger admin-btn--sm", function () {
            closePopover();
            restoreSelection();
            var index = footnoteIndexOfNode(existingNode);
            if (index !== -1) handle.removeFootnote(index);
          }));
      }
      buttons.push(makeButton("Cancel", null, function () {
        closePopover();
        restoreSelection();
        view.focus();
      }));
      host.appendChild(popoverActions(buttons));
    });
  }

  function collectNodes(typeName) {
    var found = [];
    view.state.doc.descendants(function (node, pos) {
      if (node.type.name === typeName) found.push({ node: node, pos: pos });
      return true;
    });
    return found;
  }

  function footnoteIndexOfNode(target) {
    var notes = collectNodes("footnote");
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].node === target || notes[i].node.attrs.text === target.attrs.text) return i;
    }
    return notes.length ? 0 : -1;
  }

  // ── Commands ─────────────────────────────────────────────────────────────

  function formatBlocks(type, level) {
    return run(function (state, dispatch) {
      var tr = AdminRichTextEditor.formatTransaction(vendor, state, { type: type, level: level });
      if (!tr) return false;
      dispatch(tr);
      return true;
    });
  }

  function alignTableColumn(align) {
    return run(function (state, dispatch) {
      var $from = state.selection.$from;
      var tablePos = null;
      var tableNode = null;
      for (var depth = $from.depth; depth > 0; depth--) {
        if ($from.node(depth).type.name === "table") {
          tableNode = $from.node(depth);
          tablePos = $from.before(depth);
          break;
        }
      }
      if (!tableNode) return false;
      var map = vendor.TableMap.get(tableNode);
      var cellOffset = null;
      for (var d = $from.depth; d > 0; d--) {
        var name = $from.node(d).type.name;
        if (name === "table_cell" || name === "table_header") {
          cellOffset = $from.before(d) - tablePos - 1;
          break;
        }
      }
      if (cellOffset === null) return false;
      var column = map.colCount(cellOffset);
      var tr = state.tr;
      var seen = {};
      for (var row = 0; row < map.height; row++) {
        var offset = map.map[row * map.width + column];
        if (seen[offset]) continue;
        seen[offset] = true;
        var cell = tableNode.nodeAt(offset);
        if (cell) {
          tr.setNodeMarkup(tablePos + 1 + offset, null,
            Object.assign({}, cell.attrs, { align: align }));
        }
      }
      dispatch(tr);
      return true;
    });
  }

  var tableCommands = {
    addRowBefore: function () { return run(vendor.addRowBefore); },
    addRowAfter: function () { return run(vendor.addRowAfter); },
    deleteRow: function () { return run(vendor.deleteRow); },
    addColumnBefore: function () { return run(vendor.addColumnBefore); },
    addColumnAfter: function () { return run(vendor.addColumnAfter); },
    deleteColumn: function () { return run(vendor.deleteColumn); },
    toggleHeaderRow: function () { return run(vendor.toggleHeaderRow); },
    alignLeft: function () { return alignTableColumn("left"); },
    alignCenter: function () { return alignTableColumn("center"); },
    alignRight: function () { return alignTableColumn("right"); },
    deleteTable: function () { return run(vendor.deleteTable); },
  };

  function execCommand(id) {
    switch (id) {
      case "bold": return features.bold && run(toggleWholeMark(vendor, schema.marks.bold));
      case "italic": return features.italic && run(toggleWholeMark(vendor, schema.marks.italic));
      case "highlight": return features.highlight && run(toggleWholeMark(vendor, schema.marks.highlight));
      case "heading": return features.heading && formatBlocks("heading", 1);
      case "subheading": return features.heading && formatBlocks("heading", 2);
      case "bulletList": return features.lists && formatBlocks("bulletList");
      case "orderedList": return features.lists && formatBlocks("orderedList");
      case "quote": return features.quote && formatBlocks("blockquote");
      case "link":
        if (!features.link) return false;
        openLinkPopover();
        return true;
      case "table":
        if (!features.table) return false;
        openTablePopover();
        return true;
      case "picture": {
        if (!features.picture) return false;
        if (opts.onInsertPicture) { opts.onInsertPicture(handle); return true; }
        pickPictureFile();
        return true;
      }
      case "pullQuote": return features.pullQuote && formatBlocks("pullQuote");
      case "cite": {
        if (!features.cite) return false;
        if (opts.onCite) { opts.onCite(handle); return true; }
        toast("Attach a source in the Bibliography panel, then use Insert citation beside it.");
        return true;
      }
      case "footnote":
        if (!features.footnote) return false;
        openFootnotePopover(null, false);
        return true;
      case "undo": return features.history && run(vendor.undo);
      case "redo": return features.history && run(vendor.redo);
      default:
        if (tableCommands[id]) return features.table && tableCommands[id]();
        return false;
    }
  }

  function pickPictureFile() {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/gif,image/webp";
    input.style.display = "none";
    root.appendChild(input);
    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      input.remove();
      if (file) insertPictureFiles([file]);
    });
    input.click();
  }

  // ── Toolbar ──────────────────────────────────────────────────────────────

  var toolbarButtons = {};
  AdminRichTextEditor.TOOLBAR.forEach(function (item) {
    if (!features[item.feature]) return;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "rich-text-editor__tool";
    button.textContent = item.label;
    var title = AdminRichTextEditor.shortcutText(item.title);
    button.title = title;
    button.setAttribute("aria-label", title);
    button.dataset.command = item.id;
    // Keeping focus in the surface keeps the selection the command acts on.
    button.addEventListener("mousedown", function (event) { event.preventDefault(); });
    button.addEventListener("click", function () { execCommand(item.id); });
    toolbar.appendChild(button);
    toolbarButtons[item.id] = button;
  });

  tableHelper.controls().forEach(function (control) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "rich-text-editor__tool";
    button.textContent = control.label;
    button.dataset.command = control.id;
    button.addEventListener("mousedown", function (event) { event.preventDefault(); });
    button.addEventListener("click", function () { execCommand(control.id); });
    tableBar.appendChild(button);
  });

  function updateToolbar() {
    if (!view) return;
    var block = currentBlock();
    var active = {
      bold: markActive(schema.marks.bold),
      italic: markActive(schema.marks.italic),
      highlight: markActive(schema.marks.highlight),
      heading: !!block && block.type.name === "heading" && block.attrs.level === 1,
      subheading: !!block && block.type.name === "heading" && block.attrs.level === 2,
      bulletList: inList("bulletList"),
      orderedList: inList("orderedList"),
      pullQuote: !!block && block.type.name === "pullQuote",
      link: markActive(schema.marks.link),
    };
    Object.keys(toolbarButtons).forEach(function (id) {
      if (id in active) {
        toolbarButtons[id].classList.toggle("rich-text-editor__tool--active", !!active[id]);
        toolbarButtons[id].setAttribute("aria-pressed", String(!!active[id]));
      }
    });
    tableBar.hidden = !(features.table && inTable());
  }

  function saveSelection() {
    if (!view) return null;
    savedSelection = {
      from: view.state.selection.from,
      to: view.state.selection.to,
    };
    return savedSelection;
  }

  function restoreSelection() {
    if (!view || !savedSelection) return false;
    var size = view.state.doc.content.size;
    var from = Math.max(0, Math.min(savedSelection.from, size));
    var to = Math.max(from, Math.min(savedSelection.to, size));
    try {
      view.dispatch(view.state.tr.setSelection(
        vendor.TextSelection.create(view.state.doc, from, to)));
    } catch (err) {
      view.dispatch(view.state.tr.setSelection(
        vendor.TextSelection.near(view.state.doc.resolve(from))));
    }
    return true;
  }

  // ── Keys and input rules: the basic set only ─────────────────────────────

  function enterCommand(state, dispatch) {
    var $from = state.selection.$from;
    var parent = $from.parent;
    if (parent.type.name === "pullQuote" || parent.type.name === "heading") {
      return vendor.splitBlockAs(function () {
        return [{ type: schema.nodes.paragraph }];
      })(state, dispatch);
    }
    var tr = AdminRichTextEditor.breakToParagraphTransaction(state);
    if (tr) {
      if (dispatch) dispatch(tr);
      return true;
    }
    return false;
  }

  var keyBindings = {
    "Shift-Enter": function (state, dispatch) {
      dispatch(state.tr.replaceSelectionWith(schema.nodes.hardBreak.create()).scrollIntoView());
      return true;
    },
    "Mod-Shift-v": function () {
      pastePlainArmed = true;
      toast("Next paste will be plain text.");
      return true;
    },
    "Escape": function () {
      if (!popover.hidden) { closePopover(); return true; }
      return false;
    },
  };
  if (features.bold) keyBindings["Mod-b"] = toggleWholeMark(vendor, schema.marks.bold);
  if (features.italic) keyBindings["Mod-i"] = toggleWholeMark(vendor, schema.marks.italic);
  if (features.history) {
    keyBindings["Mod-z"] = vendor.undo;
    keyBindings["Mod-Shift-z"] = vendor.redo;
    keyBindings["Mod-y"] = vendor.redo;
  }
  if (features.link) {
    keyBindings["Mod-k"] = function () { openLinkPopover(); return true; };
  }
  if (features.heading) {
    keyBindings["Mod-Alt-1"] = function () { return formatBlocks("heading", 1); };
    keyBindings["Mod-Alt-2"] = function () { return formatBlocks("heading", 2); };
    keyBindings["Mod-Alt-0"] = function () {
      return formatBlocks("paragraph");
    };
  }
  if (features.lists) {
    keyBindings["Enter"] = vendor.chainCommands(
      enterCommand, vendor.splitListItem(schema.nodes.listItem));
    // Flat lists: Tab never nests an item.
    keyBindings["Tab"] = function (state, dispatch) {
      if (features.table && vendor.goToNextCell(1)(state, dispatch)) return true;
      return inList("bulletList") || inList("orderedList");
    };
    keyBindings["Shift-Tab"] = function (state, dispatch) {
      if (features.table && vendor.goToNextCell(-1)(state, dispatch)) return true;
      return inList("bulletList") || inList("orderedList");
    };
  } else {
    keyBindings["Enter"] = enterCommand;
    if (features.table) {
      keyBindings["Tab"] = vendor.goToNextCell(1);
      keyBindings["Shift-Tab"] = vendor.goToNextCell(-1);
    }
  }

  // No input rules: typed characters stay as typed, so a line that starts
  // with "- " or "1. " is never turned into a block the author did not ask for.
  var plugins = [
    vendor.keymap(keyBindings),
    vendor.keymap(vendor.baseKeymap),
    placeholderPlugin,
    vendor.gapCursor(),
    vendor.dropCursor(),
  ];
  plugins.push(aiBlockDecorations(vendor));
  if (features.history) plugins.push(vendor.history());
  if (features.table) plugins.push(vendor.tableEditing());

  function handlePaste(viewArg, event) {
    var clipboard = event.clipboardData;
    if (!clipboard) return false;
    var files = pasteHelper.extractFiles(clipboard);
    if (files.length) {
      event.preventDefault();
      insertPictureFiles(files);
      return true;
    }
    var html = clipboard.getData ? clipboard.getData("text/html") : "";
    var text = clipboard.getData ? clipboard.getData("text/plain") : "";
    if (!html && !text) return false;
    event.preventDefault();
    var cleaned = pastePlainArmed
      ? { blocks: pasteHelper.plainTextToBlocks(text), dropped: [], source: "text" }
      : pasteHelper.cleanPaste({ html: html, text: text });
    pastePlainArmed = false;
    if (!cleaned.blocks.length) {
      toast("Nothing from that paste could be used in this field.", "error");
      return true;
    }
    insertBlocks(cleaned.blocks);
    var summary = pasteHelper.droppedSummary(cleaned.dropped);
    if (summary) toast(summary);
    return true;
  }

  function handleDrop(viewArg, event) {
    var files = event.dataTransfer ? pasteHelper.extractFiles(event.dataTransfer) : [];
    if (!files.length) return false;
    event.preventDefault();
    var coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
    if (coords) {
      view.dispatch(view.state.tr.setSelection(
        vendor.TextSelection.near(view.state.doc.resolve(coords.pos))));
    }
    insertPictureFiles(files);
    return true;
  }

  var state = vendor.EditorState.create({ doc: docNode, plugins: plugins });
  view = new vendor.EditorView(surfaceHost, {
    state: state,
    // Browser spellcheck on the editable surface itself, in Australian
    // English; the library must not strip either attribute.
    attributes: {
      "class": "rich-text-surface",
      spellcheck: "true",
      lang: "en-AU",
      "aria-label": opts.label || "Text",
      "aria-multiline": "true",
    },
    nodeViews: {
      mla: chipView("mla", function (node) { return citationText(node.attrs.sourceId); }),
      footnote: chipView("footnote", function () { return "Footnote"; }),
      identifier: chipView("identifier", function (node) {
        return "Identifier " + node.attrs.identifierId;
      }),
      figure: chipView("figure", function (node) {
        var parts = [];
        if (node.attrs.caption) parts.push(node.attrs.caption);
        if (node.attrs.credit) parts.push("Credit: " + node.attrs.credit);
        if (!node.attrs.alt && !node.attrs.caption) parts.push("Picture (no alt text yet)");
        else if (!parts.length) parts.push(node.attrs.alt);
        return parts.join(" · ");
      }),
      video: chipView("video", function (node) {
        return "Video: " + (node.attrs.title || node.attrs.videoId);
      }),
    },
    handlePaste: handlePaste,
    handleDrop: handleDrop,
    handleDOMEvents: {
      blur: function () { saveSelection(); return false; },
    },
    dispatchTransaction: function (tr) {
      var next = view.state.apply(tr);
      view.updateState(next);
      if (tr.docChanged) {
        var value = handle.getValue();
        changeListeners.slice().forEach(function (listener) {
          listener(value, handle);
        });
        if (typeof Event !== "undefined") {
          root.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
      updateToolbar();
      refreshChips();
      selectionListeners.forEach(function (listener) { listener(); });
    },
  });
  view.dom.id = uid + "-surface";
  if (opts.placeholder) view.dom.setAttribute("data-placeholder", opts.placeholder);

  // ── Handle ───────────────────────────────────────────────────────────────

  handle = {
    error: null,
    features: features,

    /** @returns {object} the stored document {version: 1, blocks} */
    getValue: function () {
      return AdminRichTextEditor.pmJsonToDocument(view.state.doc.toJSON());
    },

    /**
     * Replace the whole value; the new value becomes the clean snapshot.
     * @param {object|string|null} value
     * @returns {boolean}
     */
    setValue: function (value) {
      var node;
      try {
        node = schema.nodeFromJSON(AdminRichTextEditor.documentToPmJson(value));
        node.check();
      } catch (err) {
        toast("That text could not be opened in the editor: " + err.message, "error");
        console.error("AdminRichTextEditor.setValue: mapping failed.", err);
        return false;
      }
      view.updateState(vendor.EditorState.create({ doc: node, plugins: plugins }));
      cleanSnapshot = JSON.stringify(handle.getValue());
      updateToolbar();
      refreshChips();
      return true;
    },

    /** @returns {boolean} value differs from the loaded/last-saved snapshot */
    isDirty: function () {
      return JSON.stringify(handle.getValue()) !== cleanSnapshot;
    },

    /** @returns {boolean} no text and no atomic/block content */
    isEmpty: function () {
      var empty = true;
      view.state.doc.descendants(function (node) {
        if ((node.isText && node.text.trim()) ||
            ["figure", "video", "table", "mla", "footnote", "identifier"]
              .indexOf(node.type.name) !== -1) {
          empty = false;
        }
        return empty;
      });
      return empty;
    },

    /** Mark the current value saved, so isDirty starts again from here. */
    markClean: function () {
      cleanSnapshot = JSON.stringify(handle.getValue());
    },

    /**
     * Hear about edits. Returns an unsubscribe function.
     * @param {function(object, object): void} listener
     * @returns {function(): void}
     */
    addChangeListener: function (listener) {
      changeListeners.push(listener);
      return function () {
        changeListeners = changeListeners.filter(function (entry) {
          return entry !== listener;
        });
      };
    },

    /**
     * Add or remove an AI use on the selection; null removes every mark.
     * admin-ai-highlight.js calls this, aiUses, addSelectionListener and showAi.
     * @param {?string} use @returns {boolean} false when there is nothing to change
     */
    markAi: function (use) {
      var tr = AdminRichTextEditor.aiTransaction(view.state, use);
      if (!tr) return false;
      view.dispatch(tr);
      return true;
    },

    /** @returns {string[]} the uses of the selection or of the text at the cursor */
    aiUses: function () { return AdminRichTextEditor.aiUsesAt(view.state); },

    /** @param {function(): void} listener  called after each edit or cursor move */
    addSelectionListener: function (listener) { selectionListeners.push(listener); },

    /** @param {boolean} on  show or hide the washes in the editor */
    showAi: function (on) { root.classList.toggle("rich-text-editor--ai", Boolean(on)); },

    focus: function () { view.focus(); },
    saveSelection: saveSelection,
    restoreSelection: restoreSelection,

    /** Run a toolbar/table command by id. @param {string} id @returns {boolean} */
    exec: execCommand,

    /** @param {string} href @returns {boolean} */
    applyLink: function (href) {
      if (!features.link || !isSafeHref(href)) return false;
      restoreSelection();
      return applyLink(href.trim());
    },

    /**
     * Insert a citation at the cursor (restoring the saved selection first,
     * so panel interaction does not lose the place).
     * @param {number} sourceId @returns {boolean}
     */
    insertMla: function (sourceId) {
      if (!features.cite || !Number.isInteger(sourceId)) return false;
      restoreSelection();
      return insertInlineNode(schema.nodes.mla.create({ sourceId: sourceId }));
    },

    /**
     * @param {string} text
     * @param {number|null} [noteId] - Shared note the new footnote is linked to.
     * @returns {boolean}
     */
    insertFootnote: function (text, noteId) {
      if (!features.footnote || !String(text || "").trim()) return false;
      if (!isOptionalNoteId(noteId)) return false;
      restoreSelection();
      return insertInlineNode(schema.nodes.footnote.create({
        text: String(text).trim(),
        noteId: noteId ?? null,
      }));
    },

    /** @param {number} identifierId @returns {boolean} */
    insertIdentifier: function (identifierId) {
      if (!features.identifier || !Number.isInteger(identifierId)) return false;
      restoreSelection();
      return insertInlineNode(schema.nodes.identifier.create({ identifierId: identifierId }));
    },

    /**
     * Insert a figure block at the cursor.
     * @param {object} figure  figure block fields (see figureFromUpload)
     * @returns {boolean}
     */
    insertFigure: function (figure) {
      if (!features.picture) return false;
      restoreSelection();
      try {
        return insertBlockNode(schema.nodeFromJSON(blockToPm(
          Object.assign({ type: "figure" }, figure), "figure")));
      } catch (err) {
        toast("That picture could not be inserted: " + err.message, "error");
        return false;
      }
    },

    /** Turn the selected lines into pull quotes, or back to paragraphs. */
    insertPullQuote: function () {
      return features.pullQuote && formatBlocks("pullQuote");
    },

    /** @param {string} videoId @param {string|null} [title] @returns {boolean} */
    insertVideo: function (videoId, title) {
      if (!features.video || !videoId) return false;
      restoreSelection();
      return insertBlockNode(schema.nodes.video.create({
        videoId: String(videoId), title: title || null,
      }));
    },

    /** @param {number} rows @param {number} columns @returns {boolean} */
    insertTable: function (rows, columns) {
      if (!features.table) return false;
      restoreSelection();
      var block = tableHelper.createTableBlock(rows, columns);
      return insertBlockNode(schema.nodeFromJSON(blockToPm(block, "table")));
    },

    /** Insert cleaned blocks at the cursor. @param {Array<object>} blocks */
    insertBlocks: insertBlocks,

    /** Upload and insert picture files. @param {Array<object>} files */
    insertPictureFiles: insertPictureFiles,

    /** Arm plain-text paste for the next paste. */
    pasteAsPlainTextNext: function () {
      pastePlainArmed = true;
      toast("Next paste will be plain text.");
    },

    /**
     * Update which sources are attached, so broken citations show at once.
     * @param {{sources?: Array, brokenSourceIds?: number[],
     *   citationLabel?: function}} next
     */
    setCitationState: function (next) {
      next = next || {};
      if (next.sources !== undefined) citationState.sources = next.sources;
      if (next.brokenSourceIds !== undefined) {
        citationState.brokenSourceIds = next.brokenSourceIds;
      }
      if (next.citationLabel !== undefined) {
        citationState.citationLabel = next.citationLabel;
      }
      refreshChips();
    },

    /** @param {number} sourceId @returns {number} citations of that source */
    countCitations: function (sourceId) {
      return collectNodes("mla").filter(function (entry) {
        return entry.node.attrs.sourceId === sourceId;
      }).length;
    },

    /** @returns {number[]} source ids cited but not attached */
    brokenCitationIds: function () {
      var seen = {};
      collectNodes("mla").forEach(function (entry) {
        if (isBrokenCitation(entry.node.attrs.sourceId)) {
          seen[entry.node.attrs.sourceId] = true;
        }
      });
      return Object.keys(seen).map(Number);
    },

    /** @returns {Array<object>} figure fields in document order, with index */
    listFigures: function () {
      return collectNodes("figure").map(function (entry, index) {
        return Object.assign({ index: index }, entry.node.attrs);
      });
    },

    /**
     * Edit one figure's contract fields through the wrapper.
     * @param {number} index @param {object} updates @returns {boolean}
     */
    updateFigure: function (index, updates) {
      var entry = collectNodes("figure")[index];
      if (!entry) return false;
      var attrs;
      try {
        attrs = figureAttrs(Object.assign({}, entry.node.attrs, updates), "figure");
      } catch (err) {
        toast("That picture change could not be made: " + err.message, "error");
        return false;
      }
      view.dispatch(view.state.tr.setNodeMarkup(entry.pos, null, attrs));
      return true;
    },

    /** @param {number} index @returns {boolean} */
    removeFigure: function (index) {
      var entry = collectNodes("figure")[index];
      if (!entry) return false;
      var tr = view.state.tr;
      if (view.state.doc.childCount === 1) {
        tr.replaceWith(entry.pos, entry.pos + entry.node.nodeSize,
          schema.nodes.paragraph.create());
      } else {
        tr.delete(entry.pos, entry.pos + entry.node.nodeSize);
      }
      view.dispatch(tr);
      return true;
    },

    /** @returns {Array<{index: number, text: string, noteId: (number|null)}>} in document order */
    listFootnotes: function () {
      return collectNodes("footnote").map(function (entry, index) {
        return { index: index, text: entry.node.attrs.text, noteId: entry.node.attrs.noteId ?? null };
      });
    },

    /**
     * Set a footnote's text. A changed text makes the footnote its own, so it
     * loses its noteId (see footnoteAttrsAfterEdit).
     * @param {number} index @param {string} text @returns {boolean}
     */
    updateFootnote: function (index, text) {
      var entry = collectNodes("footnote")[index];
      if (!entry || !String(text || "").trim()) return false;
      var attrs = AdminRichTextEditor.footnoteAttrsAfterEdit(entry.node.attrs, String(text).trim());
      view.dispatch(view.state.tr.setNodeMarkup(entry.pos, null, attrs));
      return true;
    },

    /**
     * Link a footnote to a shared note after it was saved as one. Refuses when
     * the footnote's text is no longer the text that was shared, so a link never
     * attaches to text the note does not hold.
     * @param {number} index @param {number} noteId @param {string} sharedText
     * @returns {boolean}
     */
    linkFootnote: function (index, noteId, sharedText) {
      var entry = collectNodes("footnote")[index];
      if (!entry || !Number.isInteger(noteId) || noteId < 1) return false;
      if (entry.node.attrs.text !== String(sharedText || "").trim()) return false;
      view.dispatch(view.state.tr.setNodeMarkup(entry.pos, null,
        { text: entry.node.attrs.text, noteId: noteId }));
      return true;
    },

    /**
     * Give every footnote linked to a shared note the note's new text, in one
     * transaction. Positions do not move because only attrs change.
     * @param {number} noteId @param {string} text @returns {number} footnotes changed
     */
    setSharedFootnoteText: function (noteId, text) {
      var clean = String(text || "").trim();
      var linked = collectNodes("footnote").filter(function (entry) {
        return entry.node.attrs.noteId === noteId;
      });
      if (!linked.length || !clean) return 0;
      var tr = view.state.tr;
      linked.forEach(function (entry) {
        tr.setNodeMarkup(entry.pos, null, { text: clean, noteId: noteId });
      });
      view.dispatch(tr);
      return linked.length;
    },

    /** @param {number} index @returns {boolean} */
    removeFootnote: function (index) {
      var entry = collectNodes("footnote")[index];
      if (!entry) return false;
      view.dispatch(view.state.tr.delete(entry.pos, entry.pos + entry.node.nodeSize));
      return true;
    },

    /** Remove the editor and its DOM. The container is left empty. */
    destroy: function () {
      if (destroyed) return;
      destroyed = true;
      view.destroy();
      root.remove();
      changeListeners = [];
      selectionListeners = [];
    },
  };

  cleanSnapshot = JSON.stringify(handle.getValue());
  updateToolbar();
  refreshChips();
  return handle;
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = AdminRichTextEditor;
}

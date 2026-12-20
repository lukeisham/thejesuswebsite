// Paste cleaning for the rich-text editor: clipboard HTML or plain text in,
// basic-set document blocks out, with every dropped meaning named. Clipboard
// HTML is untrusted (JS-6), so it is parsed here into plain data and never
// inserted as markup; admin-rich-text-editor.js inserts the blocks through
// the editor model. Pasted picture files go through the caller's upload
// hook (the picture contract upload) with a placeholder the caller shows
// while the upload runs and removes if it fails.
//
// Tested by: admin/tests/admin-rich-text-paste.test.js

var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminRichTextPaste = {};

var AdminRichTextPaste = globalScope.AdminRichTextPaste;

// Must equal the rule in frontend/assets/js/utils/safe-url.js: a link href is
// a relative path or an http/https URL, never another scheme or a bare host.
// Classic admin scripts cannot import that ES module, so the rule is restated
// here and in admin-rich-text-editor.js; all three must agree.
function isSafeHref(value) {
  if (typeof value !== "string") return false;
  var trimmed = value.trim();
  if (!trimmed) return false;
  if (/^(?![/#?]|\.{1,2}\/)[^/?#]*\./.test(trimmed)) return false;
  try {
    var protocol = new URL(trimmed, "https://relative.invalid").protocol;
    return protocol === "http:" || protocol === "https:";
  } catch (err) {
    return false;
  }
}

AdminRichTextPaste.isSafeHref = isSafeHref;

// ── HTML parsing ────────────────────────────────────────────────────────────
// A small tolerant parser: enough for Word, Google Docs and web clipboard
// HTML. It builds plain data only; nothing here touches the live DOM.

var VOID_TAGS = {
  area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1,
  link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1,
};
var RAW_TEXT_TAGS = { script: 1, style: 1, title: 1, textarea: 1 };
// Opening one of these closes an open element of the listed kinds first,
// which is how browsers read the omitted end tags Word and Docs emit.
var AUTO_CLOSE = {
  p: ["p"], div: ["p"], h1: ["p"], h2: ["p"], h3: ["p"], h4: ["p"],
  h5: ["p"], h6: ["p"], ul: ["p"], ol: ["p"], table: ["p"],
  blockquote: ["p"], pre: ["p"], figure: ["p"], hr: ["p"],
  li: ["li", "p"], tr: ["tr", "td", "th"], td: ["td", "th"], th: ["td", "th"],
};

var NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»",
  deg: "°", middot: "·", bull: "•", dagger: "†", Dagger: "‡",
  eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", ntilde: "ñ",
  ouml: "ö", uuml: "ü", auml: "ä", szlig: "ß", alpha: "α", beta: "β",
  gamma: "γ", omega: "ω", Omega: "Ω", infin: "∞", ne: "≠", le: "≤",
  ge: "≥", times: "×", divide: "÷", plusmn: "±", frac12: "½",
};

function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/g, function (whole, body) {
    if (body.charAt(0) === "#") {
      var code = body.charAt(1) === "x" || body.charAt(1) === "X"
        ? parseInt(body.slice(2), 16)
        : parseInt(body.slice(1), 10);
      if (!isNaN(code) && code > 0 && code <= 0x10ffff) {
        try { return String.fromCodePoint(code); } catch (err) { return whole; }
      }
      return whole;
    }
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, body)
      ? NAMED_ENTITIES[body]
      : whole;
  });
}

function parseAttributes(source) {
  var attrs = {};
  var pattern = /([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  var match;
  while ((match = pattern.exec(source)) !== null) {
    var name = match[1].toLowerCase();
    var value = match[2] !== undefined ? match[2]
      : match[3] !== undefined ? match[3]
      : match[4] !== undefined ? match[4] : "";
    attrs[name] = decodeEntities(value);
  }
  return attrs;
}

/**
 * Parse clipboard HTML into a plain node tree.
 *
 * @param {string} html
 * @returns {{tag: string, attrs: object, children: Array<object>}} root node
 *   with tag "#root"; text children are {text: string}.
 */
function parseHtmlTree(html) {
  var root = { tag: "#root", attrs: {}, children: [] };
  var stack = [root];
  var source = String(html == null ? "" : html)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  var tokenPattern = /<(\/?)([a-zA-Z][a-zA-Z0-9:_-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)|</g;
  var match;
  var rawTag = null;

  function top() { return stack[stack.length - 1]; }

  while ((match = tokenPattern.exec(source)) !== null) {
    if (match[5] !== undefined || match[0] === "<") {
      if (!rawTag) {
        top().children.push({ text: decodeEntities(match[5] !== undefined ? match[5] : "<") });
      }
      continue;
    }
    var closing = match[1] === "/";
    var tag = match[2].toLowerCase();
    var selfClosing = match[4] === "/" || VOID_TAGS[tag];

    if (rawTag) {
      if (closing && tag === rawTag) rawTag = null;
      continue;
    }
    if (closing) {
      for (var i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) { stack.length = i; break; }
      }
      continue;
    }
    var closes = AUTO_CLOSE[tag];
    if (closes) {
      while (stack.length > 1 && closes.indexOf(top().tag) !== -1) stack.pop();
    }
    var node = { tag: tag, attrs: parseAttributes(match[3] || ""), children: [] };
    top().children.push(node);
    if (!selfClosing) {
      stack.push(node);
      if (RAW_TEXT_TAGS[tag]) rawTag = tag;
    }
  }
  return root;
}

AdminRichTextPaste.parseHtmlTree = parseHtmlTree;

// ── Tree to document blocks ─────────────────────────────────────────────────

function styleValue(attrs, property) {
  var style = attrs.style || "";
  var match = new RegExp("(?:^|;)\\s*" + property + "\\s*:\\s*([^;]+)", "i").exec(style);
  return match ? match[1].trim().toLowerCase() : "";
}

function makeDropped() {
  var seen = {};
  var list = [];
  return {
    add: function (what) {
      if (!seen[what]) { seen[what] = true; list.push(what); }
    },
    list: list,
  };
}

function collapseWhitespace(text) {
  return text.replace(/[\s ]+/g, " ");
}

// Trim the edges of an inline run and merge neighbouring text with the same
// marks, so the result is the canonical document shape.
function tidyInline(items) {
  var out = [];
  items.forEach(function (item) {
    if (item.type === "text") {
      if (!item.text) return;
      var last = out[out.length - 1];
      if (last && last.type === "text" &&
          JSON.stringify(last.marks || null) === JSON.stringify(item.marks || null)) {
        last.text += item.text;
        return;
      }
      out.push(item.marks ? { type: "text", text: item.text, marks: item.marks }
                          : { type: "text", text: item.text });
    } else {
      out.push(item);
    }
  });
  if (out.length && out[0].type === "text") {
    out[0] = Object.assign({}, out[0], { text: out[0].text.replace(/^\s+/, "") });
    if (!out[0].text) out.shift();
  }
  if (out.length && out[out.length - 1].type === "text") {
    var lastItem = out[out.length - 1];
    lastItem.text = lastItem.text.replace(/\s+$/, "");
    if (!lastItem.text) out.pop();
  }
  return out;
}

function marksArray(marks) {
  var order = ["bold", "italic", "highlight", "link"];
  var out = [];
  order.forEach(function (name) {
    if (name === "link") {
      if (marks.link) out.push({ type: "link", href: marks.link });
    } else if (marks[name]) {
      out.push({ type: name });
    }
  });
  return out.length ? out : undefined;
}

var SKIP_TAGS = {
  head: 1, meta: 1, link: 1, script: 1, style: 1, title: 1, xml: 1,
  "o:p": 1, "w:smarttagtype": 1, noscript: 1, button: 1, input: 1,
  select: 1, textarea: 1, label: 1,
};

// Inline content of a node. Block children found here are flattened to their
// inline content; the caller that wants blocks uses blocksFromChildren.
function inlineFromChildren(node, marks, dropped) {
  var items = [];
  (node.children || []).forEach(function (child) {
    items = items.concat(inlineFromNode(child, marks, dropped));
  });
  return items;
}

function inlineFromNode(node, marks, dropped) {
  if (node.text !== undefined) {
    var text = collapseWhitespace(node.text);
    if (!text) return [];
    var item = { type: "text", text: text };
    var list = marksArray(marks);
    if (list) item.marks = list;
    return [item];
  }
  var tag = node.tag;
  var attrs = node.attrs || {};
  if (SKIP_TAGS[tag]) {
    if (tag === "input" || tag === "select" || tag === "textarea" || tag === "button") {
      dropped.add("form controls");
    }
    return [];
  }
  // The editor's own atomic chips, copied from another editor field.
  if (attrs["data-rich-mla"] !== undefined) {
    var sourceId = parseInt(attrs["data-rich-mla"], 10);
    return isNaN(sourceId) ? [] : [{ type: "mla", sourceId: sourceId }];
  }
  if (attrs["data-rich-footnote"] !== undefined) {
    return [{ type: "footnote", text: attrs["data-rich-footnote"] }];
  }
  if (attrs["data-rich-identifier"] !== undefined) {
    var identifierId = parseInt(attrs["data-rich-identifier"], 10);
    return isNaN(identifierId) ? [] : [{ type: "identifier", identifierId: identifierId }];
  }
  if (tag === "br") return [{ type: "hardBreak" }];
  if (tag === "wbr") return [];
  if (tag === "img") {
    dropped.add("a picture that was not uploaded");
    return [];
  }
  if (tag === "iframe" || tag === "video" || tag === "embed" || tag === "object" || tag === "audio") {
    dropped.add("embedded media");
    return [];
  }

  var next = Object.assign({}, marks);
  if (tag === "strong" || tag === "b") {
    // Google Docs wraps the whole paste in <b style="font-weight:normal">.
    if (styleValue(attrs, "font-weight") !== "normal" &&
        styleValue(attrs, "font-weight") !== "400") next.bold = true;
  } else if (tag === "em" || tag === "i") {
    next.italic = true;
  } else if (tag === "mark") {
    next.highlight = true;
  } else if (tag === "a") {
    if (isSafeHref(attrs.href)) next.link = attrs.href.trim();
    else if (attrs.href) dropped.add("a link with an unsafe address");
  } else if (tag === "u" || tag === "ins") {
    dropped.add("underline");
  } else if (tag === "s" || tag === "strike" || tag === "del") {
    dropped.add("strikethrough");
  } else if (tag === "code" || tag === "kbd" || tag === "samp" || tag === "tt") {
    dropped.add("code formatting");
  } else if (tag === "sup") {
    dropped.add("superscript");
  } else if (tag === "sub") {
    dropped.add("subscript");
  } else if (tag === "font" || tag === "small" || tag === "big") {
    dropped.add("font size");
  }
  if (styleValue(attrs, "font-weight") === "bold" ||
      parseInt(styleValue(attrs, "font-weight"), 10) >= 600) next.bold = true;
  if (styleValue(attrs, "font-style") === "italic") next.italic = true;
  if (styleValue(attrs, "background-color") || styleValue(attrs, "background")) {
    next.highlight = true;
  }
  if (styleValue(attrs, "color")) dropped.add("text colour");
  if (styleValue(attrs, "font-family")) dropped.add("font");
  if (styleValue(attrs, "font-size")) dropped.add("font size");
  if ((styleValue(attrs, "text-decoration") || "").indexOf("underline") !== -1) {
    dropped.add("underline");
  }
  if ((styleValue(attrs, "text-decoration") || "").indexOf("line-through") !== -1) {
    dropped.add("strikethrough");
  }
  return inlineFromChildren(node, next, dropped);
}

function figureFromAttrs(attrs) {
  function orNull(value) { return value === undefined ? null : value; }
  var pictureId = parseInt(attrs["data-rich-picture-id"], 10);
  return {
    type: "figure",
    pictureId: isNaN(pictureId) ? null : pictureId,
    src: attrs["data-rich-figure"] || attrs.src || "",
    caption: orNull(attrs["data-rich-caption"]),
    alt: orNull(attrs["data-rich-alt"]),
    credit: orNull(attrs["data-rich-credit"]),
    align: attrs["data-rich-align"] === "left" || attrs["data-rich-align"] === "right"
      ? attrs["data-rich-align"] : null,
    size: orNull(attrs["data-rich-size"]),
  };
}

function listItems(node, dropped) {
  var items = [];
  (node.children || []).forEach(function (child) {
    if (child.tag !== "li") return;
    var inline = [];
    var nested = [];
    (child.children || []).forEach(function (part) {
      if (part.tag === "ul" || part.tag === "ol") nested.push(part);
      else inline = inline.concat(inlineFromNode(part, {}, dropped));
    });
    items.push(tidyInline(inline));
    nested.forEach(function (sub) {
      dropped.add("nested list levels (items kept, flattened)");
      items = items.concat(listItems(sub, dropped));
    });
  });
  return items;
}

function tableBlock(node, dropped) {
  var rows = [];
  function readRow(tr) {
    var cells = [];
    (tr.children || []).forEach(function (cell) {
      if (cell.tag !== "td" && cell.tag !== "th") return;
      var colspan = Math.max(1, parseInt(cell.attrs.colspan, 10) || 1);
      var rowspan = Math.max(1, parseInt(cell.attrs.rowspan, 10) || 1);
      var align = styleValue(cell.attrs, "text-align") || (cell.attrs.align || "").toLowerCase();
      var width = parseInt(cell.attrs.width, 10) ||
        parseInt(styleValue(cell.attrs, "width"), 10);
      var content = blocksFromChildren(cell, dropped);
      if (!content.length) content = [{ type: "paragraph", content: [] }];
      cells.push({
        header: cell.tag === "th",
        align: align === "left" || align === "center" || align === "right" ? align : null,
        colspan: colspan,
        rowspan: rowspan,
        colwidth: width > 0 ? new Array(colspan).fill(Math.round(width / colspan)) : null,
        content: content,
      });
    });
    if (cells.length) rows.push({ cells: cells });
  }
  (function walk(parent) {
    (parent.children || []).forEach(function (child) {
      if (child.tag === "tr") readRow(child);
      else if (child.tag === "thead" || child.tag === "tbody" || child.tag === "tfoot") walk(child);
      else if (child.tag === "caption") {
        var caption = tidyInline(inlineFromChildren(child, {}, dropped));
        if (caption.length) rows.caption = caption;
      } else if (child.tag === "colgroup" || child.tag === "col") {
        // Column widths from <col> are not read; cell widths above are kept.
      }
    });
  })(node);
  if (!rows.length) return [];
  var blocks = [];
  if (rows.caption) blocks.push({ type: "paragraph", content: rows.caption });
  blocks.push({ type: "table", rows: rows.map(function (row) { return { cells: row.cells }; }) });
  return blocks;
}

var CONTAINER_TAGS = {
  div: 1, section: 1, article: 1, main: 1, header: 1, footer: 1, center: 1,
  form: 1, fieldset: 1, details: 1, summary: 1, address: 1, nav: 1, aside: 1,
  html: 1, body: 1, "#root": 1,
};

var BLOCK_TAGS = {
  p: 1, div: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, ul: 1, ol: 1,
  table: 1, blockquote: 1, pre: 1, figure: 1, hr: 1, section: 1,
  article: 1, aside: 1,
};

function hasBlockChild(node) {
  return (node.children || []).some(function (child) {
    return BLOCK_TAGS[child.tag] === 1;
  });
}

function blocksFromChildren(node, dropped) {
  var blocks = [];
  var pendingInline = [];
  function flushInline() {
    var content = tidyInline(pendingInline);
    pendingInline = [];
    if (content.length) blocks.push({ type: "paragraph", content: content });
  }
  (node.children || []).forEach(function (child) {
    if (child.text !== undefined) {
      pendingInline = pendingInline.concat(inlineFromNode(child, {}, dropped));
      return;
    }
    var tag = child.tag;
    var attrs = child.attrs || {};
    if (SKIP_TAGS[tag]) {
      if (tag === "input" || tag === "select" || tag === "textarea" || tag === "button") {
        dropped.add("form controls");
      }
      return;
    }
    if (attrs["data-rich-figure"] !== undefined || (tag === "figure" && attrs["data-rich-figure"] !== undefined)) {
      flushInline();
      blocks.push(figureFromAttrs(attrs));
      return;
    }
    if (attrs["data-rich-pull-quote"] !== undefined) {
      flushInline();
      blocks.push({ type: "pullQuote", content: tidyInline(inlineFromChildren(child, {}, dropped)) });
      return;
    }
    if (attrs["data-rich-video"] !== undefined) {
      flushInline();
      blocks.push({
        type: "video",
        videoId: attrs["data-rich-video"],
        title: attrs["data-rich-video-title"] === undefined ? null : attrs["data-rich-video-title"],
      });
      return;
    }
    if (/^h[1-6]$/.test(tag)) {
      flushInline();
      var level = tag === "h1" || tag === "h2" ? 1 : 2;
      if (tag === "h4" || tag === "h5" || tag === "h6") {
        dropped.add("deeper heading levels (kept as Subheading)");
      }
      blocks.push({ type: "heading", level: level, content: tidyInline(inlineFromChildren(child, {}, dropped)) });
      return;
    }
    if (tag === "p") {
      flushInline();
      var align = styleValue(attrs, "text-align") || (attrs.align || "").toLowerCase();
      if (align === "center" || align === "right" || align === "justify") {
        dropped.add("paragraph alignment");
      }
      var content = tidyInline(inlineFromChildren(child, {}, dropped));
      if (content.length) blocks.push({ type: "paragraph", content: content });
      return;
    }
    if (tag === "blockquote") {
      flushInline();
      var inner = blocksFromChildren(child, dropped);
      if (!inner.length) inner = [{ type: "paragraph", content: [] }];
      blocks.push({ type: "blockquote", content: inner });
      return;
    }
    if (tag === "ul" || tag === "ol") {
      flushInline();
      var items = listItems(child, dropped);
      if (items.length) {
        var list = { type: tag === "ul" ? "bulletList" : "orderedList" };
        var start = parseInt(attrs.start, 10);
        if (tag === "ol" && start > 1) list.start = start;
        list.items = items;
        blocks.push(list);
      }
      return;
    }
    if (tag === "table") {
      flushInline();
      blocks = blocks.concat(tableBlock(child, dropped));
      return;
    }
    if (tag === "figure") {
      flushInline();
      var img = null;
      var captionText = null;
      (child.children || []).forEach(function (part) {
        if (part.tag === "img") img = part;
        if (part.tag === "figcaption") {
          captionText = tidyInline(inlineFromChildren(part, {}, dropped))
            .map(function (item) { return item.text || ""; }).join("");
        }
      });
      if (img && img.attrs["data-rich-figure"] !== undefined) {
        blocks.push(figureFromAttrs(img.attrs));
      } else if (img) {
        dropped.add("a picture that was not uploaded");
        if (captionText) blocks.push({ type: "paragraph", content: [{ type: "text", text: captionText }] });
      } else {
        blocks = blocks.concat(blocksFromChildren(child, dropped));
      }
      return;
    }
    if (tag === "img") {
      flushInline();
      dropped.add("a picture that was not uploaded");
      return;
    }
    if (tag === "hr") {
      flushInline();
      dropped.add("horizontal rule");
      return;
    }
    if (tag === "pre") {
      flushInline();
      dropped.add("code formatting");
      var preText = tidyInline(inlineFromChildren(child, {}, dropped));
      if (preText.length) blocks.push({ type: "paragraph", content: preText });
      return;
    }
    if (tag === "iframe" || tag === "video" || tag === "embed" || tag === "object" || tag === "audio") {
      flushInline();
      dropped.add("embedded media");
      return;
    }
    if (CONTAINER_TAGS[tag] || hasBlockChild(child)) {
      // Google Docs wraps the whole paste in a <b> element; an inline
      // wrapper around blocks is a container here, not a mark.
      flushInline();
      blocks = blocks.concat(blocksFromChildren(child, dropped));
      return;
    }
    // Anything else is inline in this context.
    pendingInline = pendingInline.concat(inlineFromNode(child, {}, dropped));
  });
  flushInline();
  return blocks;
}

/**
 * Clean clipboard HTML to basic-set document blocks.
 *
 * @param {string} html
 * @returns {{blocks: Array<object>, dropped: string[]}} dropped names each
 *   kind of meaning that was removed, once, in the order first met.
 */
AdminRichTextPaste.cleanHtml = function (html) {
  var dropped = makeDropped();
  var blocks = blocksFromChildren(parseHtmlTree(html), dropped);
  return { blocks: blocks, dropped: dropped.list };
};

/**
 * Plain text to blocks: a blank line starts a paragraph, a single line
 * break is a forced break.
 *
 * @param {string} text
 * @returns {Array<object>}
 */
AdminRichTextPaste.plainTextToBlocks = function (text) {
  var normalised = String(text == null ? "" : text).replace(/\r\n?/g, "\n");
  return normalised.split(/\n{2,}/).map(function (chunk) {
    var lines = chunk.split("\n").map(function (line) { return line.trim(); })
      .filter(function (line, index, all) { return line || (index > 0 && index < all.length - 1); });
    var content = [];
    lines.forEach(function (line, index) {
      if (index > 0) content.push({ type: "hardBreak" });
      if (line) content.push({ type: "text", text: line });
    });
    return { type: "paragraph", content: content };
  }).filter(function (block) { return block.content.length; });
};

/**
 * Clean a paste payload, preferring HTML when present.
 *
 * @param {{html?: string, text?: string}} payload
 * @returns {{blocks: Array<object>, dropped: string[], source: string}}
 */
AdminRichTextPaste.cleanPaste = function (payload) {
  payload = payload || {};
  if (payload.html && payload.html.trim()) {
    var cleaned = AdminRichTextPaste.cleanHtml(payload.html);
    if (cleaned.blocks.length) {
      return { blocks: cleaned.blocks, dropped: cleaned.dropped, source: "html" };
    }
  }
  return {
    blocks: AdminRichTextPaste.plainTextToBlocks(payload.text || ""),
    dropped: [],
    source: "text",
  };
};

/**
 * The toast wording for a dropped list, or "" when nothing was dropped.
 *
 * @param {string[]} dropped
 * @returns {string}
 */
AdminRichTextPaste.droppedSummary = function (dropped) {
  if (!dropped || !dropped.length) return "";
  return "Paste cleaned to the basic set. Dropped: " + dropped.join(", ") + ".";
};

/**
 * Picture files carried by a clipboard payload.
 *
 * @param {object} clipboardData  a DataTransfer, or a test stand-in
 * @returns {Array<object>} File objects with an image type
 */
AdminRichTextPaste.extractFiles = function (clipboardData) {
  if (!clipboardData) return [];
  var files = [];
  if (clipboardData.files && clipboardData.files.length) {
    for (var i = 0; i < clipboardData.files.length; i++) {
      var file = clipboardData.files[i];
      if (file && /^image\//.test(file.type || "")) files.push(file);
    }
    if (files.length) return files;
  }
  if (clipboardData.items) {
    for (var j = 0; j < clipboardData.items.length; j++) {
      var item = clipboardData.items[j];
      if (item && item.kind === "file" && /^image\//.test(item.type || "") &&
          typeof item.getAsFile === "function") {
        var got = item.getAsFile();
        if (got) files.push(got);
      }
    }
  }
  return files;
};

/**
 * Upload pasted picture files one at a time through the picture contract.
 * The caller shows a placeholder for each file while its upload runs;
 * success replaces the placeholder with the figure, failure removes it, so
 * a failed upload never leaves a half-inserted picture or a hot-linked or
 * base64-stored one.
 *
 * @param {Array<object>} files
 * @param {{upload: function(object): Promise<object>,
 *   figureFromUpload: function(object): object,
 *   insertPlaceholder: function(string): void,
 *   replacePlaceholder: function(string, object): void,
 *   removePlaceholder: function(string): void,
 *   onError?: function(Error, object): void}} hooks
 * @returns {Promise<{inserted: number, failed: number}>}
 */
AdminRichTextPaste.handlePastedFiles = async function (files, hooks) {
  var inserted = 0;
  var failed = 0;
  var list = files || [];
  for (var i = 0; i < list.length; i++) {
    var placeholderId = "paste-picture-" + Date.now() + "-" + i;
    hooks.insertPlaceholder(placeholderId);
    try {
      var reference = await hooks.upload(list[i]);
      hooks.replacePlaceholder(placeholderId, hooks.figureFromUpload(reference));
      inserted++;
    } catch (err) {
      hooks.removePlaceholder(placeholderId);
      failed++;
      if (hooks.onError) hooks.onError(err, list[i]);
    }
  }
  return { inserted: inserted, failed: failed };
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = AdminRichTextPaste;
}

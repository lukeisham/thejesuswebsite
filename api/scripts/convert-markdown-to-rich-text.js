#!/usr/bin/env node
// convert-markdown-to-rich-text.js — convert stored markdown bodies to the
// versioned JSON document, one field at a time, guessing nothing.
//
// The dialect parsed here is the one that decides what stored text means
// today: frontend/assets/js/utils/markdown.js (headings, flat lists,
// blockquotes, pipe tables with alignment/{w:N} widths/{colspan:N}/
// {rowspan:N}/{continue} spans, **bold**, *italic*, `highlight`, \\
// forced breaks) plus the markers in setup/STYLE_GUIDE/
// content_shortcodes.md §14 ([figure] in both the legacy grammar and the
// extended alt/credit grammar, [pullquote], [video], [mla:N], [id:N],
// [fn:N]). Heading mapping: `#` and `##` become document level 1 and
// `###` level 2, because level 1 renders as the page's first body
// heading (<h2>) and level 2 as <h3>; that keeps every heading at the
// level it renders at today. Table {w:N} weights become colwidth
// percentage widths, the same proportions the markdown renderer emits.
// A legacy figure's caption was also its alt text, so alt is stamped
// from the caption where no alt attribute exists.
//
// Anything the converter would have to guess at is listed by record and
// field and the field is left untouched: markers inside headings, lists
// and tables (literal text today), unknown or unlinked marker ids, a
// footnote marker with no footnote at that position, raw HTML, `####`
// and other hash lines, stray shortcodes, and pull quotes or videos
// outside blog posts (literal text there today).
//
// --dry-run is the default and writes nothing. --apply writes only with
// --approved beside it, after the dry-run report has been approved; it
// retains each original body in rich_text_originals with its SHA-256
// hash, stamps format 'document' and the plain shadow, and skips rows
// already converted, so a second apply changes nothing. Migration 060
// must have run first.
//
// Run:  node api/scripts/convert-markdown-to-rich-text.js [--dry-run] [--db <path>]
//       node api/scripts/convert-markdown-to-rich-text.js --apply --approved [--db <path>]

const crypto = require("crypto");
const path = require("path");
const {
  validateDocument,
  plainText,
  emptyDocument,
} = require("../lib/rich-text-document");

// One entry per converted field. Junction and child-table names come from
// database/schema.sql; a marker resolves only against rows linked to the
// same item, so conversion checks the same junctions the renderer does.
const FIELDS = [
  {
    type: "essay", table: "context_essays", field: "essay_content", markdown: true,
    mlaJunction: "context_essay_mla_sources", mlaColumn: "context_essay_id",
    idJunction: "context_essay_identifiers", idColumn: "context_essay_id",
    footnoteTable: "essay_footnotes", footnoteColumn: "context_essay_id",
  },
  {
    type: "response", table: "responses", field: "response_content", markdown: true,
    mlaJunction: "response_mla_sources", mlaColumn: "response_id",
    idJunction: "response_identifiers", idColumn: "response_id",
    footnoteTable: "response_footnotes", footnoteColumn: "response_id",
  },
  {
    type: "historiography", table: "historiography", field: "essay_content", markdown: true,
    mlaJunction: "historiography_mla_sources", mlaColumn: "historiography_id",
    idJunction: "historiography_identifiers", idColumn: "historiography_id",
    footnoteTable: "historiography_footnotes", footnoteColumn: "historiography_id",
  },
  {
    type: "blog", table: "blog_posts", field: "blog_content", markdown: true,
    pullQuotes: true, videos: true,
    mlaJunction: "blog_post_mla_sources", mlaColumn: "blog_post_id",
    idJunction: "blog_post_identifiers", idColumn: "blog_post_id",
    footnoteTable: null, footnoteColumn: null,
  },
  {
    type: "challenge", table: "challenges", field: "challenge_body", markdown: true,
    mlaJunction: "challenge_mla_sources", mlaColumn: "challenge_id",
    idJunction: "challenge_identifiers", idColumn: "challenge_id",
    footnoteTable: null, footnoteColumn: null,
  },
  {
    type: "challenge", table: "challenges", field: "challenge_summary", markdown: true,
    mlaJunction: "challenge_mla_sources", mlaColumn: "challenge_id",
    idJunction: "challenge_identifiers", idColumn: "challenge_id",
    footnoteTable: null, footnoteColumn: null,
  },
  {
    // Evidence descriptions are plain-with-markers today, not markdown:
    // no markdown syntax is read, and a single line break is a break.
    type: "evidence", table: "evidence", field: "description", markdown: false,
    mlaJunction: "evidence_mla_sources", mlaColumn: "evidence_id",
    idJunction: "evidence_identifiers", idColumn: "evidence_id",
    footnoteTable: null, footnoteColumn: null,
  },
];

const INLINE_MARKER = /^\[(mla|id|fn):(\d+)\]/;
const ANY_MARKER = /\[(?:mla|id|fn):\d+\]|\[figure\s[^\]]*\]|\[video\s[^\]]*\]|\[\/?pullquote\]/;
const RAW_HTML = /<\/?[A-Za-z][^>\n]*>/;
const MARK_ORDER = ["bold", "italic", "highlight"];

function hashBody(body) {
  return crypto.createHash("sha256").update(body ?? "", "utf8").digest("hex");
}

// ── Inline parsing ───────────────────────────────────────────────────────────

function textNode(text, marks) {
  const node = { type: "text", text };
  const ordered = MARK_ORDER.filter((mark) => marks.has(mark));
  if (ordered.length) node.marks = ordered.map((type) => ({ type }));
  return node;
}

function mergeText(nodes) {
  const out = [];
  for (const node of nodes) {
    const last = out[out.length - 1];
    if (
      last &&
      last.type === "text" &&
      node.type === "text" &&
      JSON.stringify(last.marks || []) === JSON.stringify(node.marks || [])
    ) {
      last.text += node.text;
    } else if (node.type !== "text" || node.text !== "") {
      out.push(node);
    }
  }
  return out;
}

/**
 * Parse inline text into document inline nodes. Markers become atomic
 * nodes; an id that does not resolve is a problem, never a dropped node.
 * `context.where` names the construct the text sits in, for problems.
 */
function parseInline(text, context, marks = new Set()) {
  const problems = [];
  const nodes = [];
  let rest = text;

  const fail = (construct, detail) => problems.push({ construct, detail });

  while (rest.length > 0) {
    const marker = rest.match(INLINE_MARKER);
    if (marker) {
      const [, kind, digits] = marker;
      const n = Number(digits);
      if (context.markersForbidden) {
        fail(`marker-in-${context.where}`, `[${kind}:${n}] inside ${context.where} renders as literal text today`);
      } else if (kind === "mla") {
        if (context.mlaLinked && !context.mlaLinked.has(n)) {
          fail(
            context.mlaKnown && !context.mlaKnown.has(n) ? "unknown-mla" : "unlinked-mla",
            `[mla:${n}] does not resolve to a linked source`,
          );
        } else nodes.push({ type: "mla", sourceId: n });
      } else if (kind === "id") {
        if (context.idLinked && !context.idLinked.has(n)) {
          fail(
            context.idKnown && !context.idKnown.has(n) ? "unknown-id" : "unlinked-id",
            `[id:${n}] does not resolve to a linked identifier`,
          );
        } else nodes.push({ type: "identifier", identifierId: n });
      } else {
        const note = (context.footnotes || [])[n - 1];
        const noteText = typeof note === "string" ? note : note && note.content;
        if (!noteText) {
          fail("unknown-footnote", `[fn:${n}] has no footnote at that position`);
        } else nodes.push({ type: "footnote", text: noteText });
      }
      rest = rest.slice(marker[0].length);
      continue;
    }

    if (/^\[(?:mla|id|fn):/.test(rest) || /^\[(?:figure|video|pullquote)\b/.test(rest) || rest.startsWith("[/pullquote]")) {
      const stray = rest.match(/^\[[^\]]*\]?/)[0];
      fail("stray-shortcode", `${stray} matches no marker grammar here`);
      rest = rest.slice(stray.length);
      continue;
    }

    if (rest.startsWith("\\\\")) {
      nodes.push({ type: "hardBreak" });
      rest = rest.slice(2);
      continue;
    }

    if (context.markdown && rest.startsWith("**")) {
      let close = rest.indexOf("**", 2);
      // **bold *italic*** closes italic and bold together: the first
      // ** of the closing run belongs to the italic, not the bold.
      if (
        close > 2 &&
        rest[close + 2] === "*" &&
        /(?<!\*)\*(?!\*)/.test(rest.slice(2, close))
      ) {
        close += 1;
      }
      if (close > 2) {
        const inner = parseInline(rest.slice(2, close), context, new Set([...marks, "bold"]));
        nodes.push(...inner.nodes);
        problems.push(...inner.problems);
        rest = rest.slice(close + 2);
        continue;
      }
    }
    if (context.markdown && rest.startsWith("*") && !rest.startsWith("**")) {
      // A closing single asterisk: not part of a ** pair.
      let close = -1;
      for (let i = 1; i < rest.length; i++) {
        if (rest[i] === "*" && rest[i - 1] !== "*" && rest[i + 1] !== "*") {
          close = i;
          break;
        }
      }
      if (close > 1) {
        const inner = parseInline(rest.slice(1, close), context, new Set([...marks, "italic"]));
        nodes.push(...inner.nodes);
        problems.push(...inner.problems);
        rest = rest.slice(close + 1);
        continue;
      }
    }
    if (context.markdown && rest.startsWith("`")) {
      const close = rest.indexOf("`", 1);
      if (close > 1) {
        const inner = parseInline(rest.slice(1, close), context, new Set([...marks, "highlight"]));
        nodes.push(...inner.nodes);
        problems.push(...inner.problems);
        rest = rest.slice(close + 1);
        continue;
      }
    }

    // Plain run up to the next construct start.
    let end = rest.length;
    const specials = ["[mla:", "[id:", "[fn:", "[figure", "[video", "[pullquote]", "[/pullquote]", "\\\\"];
    if (context.markdown) specials.push("**", "*", "`");
    for (const special of specials) {
      const at = rest.indexOf(special, 1);
      if (at !== -1 && at < end) end = at;
    }
    const chunk = rest.slice(0, end);
    if (RAW_HTML.test(chunk)) {
      fail("raw-html", `raw HTML typed as text: ${chunk.match(RAW_HTML)[0]}`);
    }
    nodes.push(textNode(chunk, marks));
    rest = rest.slice(end);
  }

  return { nodes: mergeText(nodes), problems };
}

// ── Block markers: figure, video, pull quote ─────────────────────────────────

const FIGURE_TOKEN = /\[figure\s+[^\]]*\]/;
const VIDEO_TOKEN = /\[video\s+[^\]]*\]/;
const PULLQUOTE_TOKEN = /\[pullquote\][\s\S]*?\[\/pullquote\]/;
const BLOCK_TOKEN = new RegExp(
  `(${FIGURE_TOKEN.source}|${VIDEO_TOKEN.source}|${PULLQUOTE_TOKEN.source})`,
);

function parseFigure(token, context) {
  const inner = token.slice("[figure".length, -1).trim();
  const attrs = {};
  let rest = inner;
  while (rest.length > 0) {
    const match = rest.match(/^(\w+)="([^"]*)"(?:\s+|$)/);
    if (!match) {
      return { problem: { construct: "stray-shortcode", detail: `${token} matches no figure grammar` } };
    }
    const [, name, value] = match;
    if (!["src", "caption", "alt", "credit", "align", "size"].includes(name)) {
      return { problem: { construct: "stray-shortcode", detail: `figure attribute "${name}" is not in the grammar` } };
    }
    if (attrs[name] !== undefined) {
      return { problem: { construct: "stray-shortcode", detail: `figure attribute "${name}" is repeated` } };
    }
    attrs[name] = value;
    rest = rest.slice(match[0].length);
  }
  if (!attrs.src) {
    return { problem: { construct: "stray-shortcode", detail: "figure has no src" } };
  }
  if (attrs.align !== undefined && !["left", "right"].includes(attrs.align)) {
    return { problem: { construct: "stray-shortcode", detail: `figure align "${attrs.align}" is not left or right` } };
  }
  if (attrs.size !== undefined && !/^[1-9]\d*x[1-9]\d*$/.test(attrs.size)) {
    return { problem: { construct: "stray-shortcode", detail: `figure size "${attrs.size}" is not WxH` } };
  }
  const pictureId =
    context.pictureIdBySrc && context.pictureIdBySrc.has(attrs.src)
      ? context.pictureIdBySrc.get(attrs.src)
      : null;
  return {
    block: {
      type: "figure",
      pictureId,
      src: attrs.src,
      caption: attrs.caption ?? null,
      // Legacy grammar: the caption doubled as the alt text. Stamp it, so
      // the document needs no legacy fallback rule. An explicit alt —
      // including an explicitly blank one — wins.
      alt: attrs.alt ?? attrs.caption ?? "",
      credit: attrs.credit ?? null,
      align: attrs.align ?? null,
      size: attrs.size ?? null,
    },
  };
}

function parseVideo(token, context) {
  const match = token.match(/^\[video id="([A-Za-z0-9_-]{11})" title="([^"]+)"\]$/);
  if (!match) {
    return { problem: { construct: "stray-shortcode", detail: `${token} matches no video grammar` } };
  }
  if (!context.videos) {
    return { problem: { construct: "video-outside-blog", detail: "a video outside a blog post stays literal text today" } };
  }
  return { block: { type: "video", videoId: match[1], title: match[2] } };
}

function parsePullQuote(token, context) {
  if (!context.pullQuotes) {
    return { problem: { construct: "pullquote-outside-blog", detail: "a pull quote outside a blog post stays literal text today" } };
  }
  const inner = token.slice("[pullquote]".length, -"[/pullquote]".length).trim();
  const parsed = parseInline(inner, { ...context, markersForbidden: true, where: "pullquote" });
  return {
    block: { type: "pullQuote", content: parsed.nodes },
    problems: parsed.problems,
  };
}

/**
 * Split paragraph text around figure, video and pull-quote tokens, the
 * way the public renderer lifts a figure out of its paragraph. Text
 * segments become paragraphs; each token becomes its block.
 */
function paragraphBlocks(text, context) {
  const blocks = [];
  const problems = [];
  const segments = text.split(BLOCK_TOKEN).filter((part) => part !== undefined);
  for (const segment of segments) {
    if (FIGURE_TOKEN.test(segment) && segment.startsWith("[figure")) {
      const parsed = parseFigure(segment, context);
      if (parsed.problem) problems.push(parsed.problem);
      else blocks.push(parsed.block);
    } else if (VIDEO_TOKEN.test(segment) && segment.startsWith("[video")) {
      const parsed = parseVideo(segment, context);
      if (parsed.problem) problems.push(parsed.problem);
      else blocks.push(parsed.block);
    } else if (PULLQUOTE_TOKEN.test(segment) && segment.startsWith("[pullquote]")) {
      const parsed = parsePullQuote(segment, context);
      if (parsed.problem) problems.push(parsed.problem);
      if (parsed.problems) problems.push(...parsed.problems);
      if (parsed.block) blocks.push(parsed.block);
    } else if (segment.trim() !== "") {
      const parsed = parseInline(segment.trim(), context);
      problems.push(...parsed.problems);
      blocks.push({ type: "paragraph", content: parsed.nodes });
    }
  }
  return { blocks, problems };
}

// ── Tables ───────────────────────────────────────────────────────────────────
// The span and width rules mirror markdown.js parseSeparatorCell(),
// parseCellSpanTokens(), buildRowSlots() and resolveTableGrid(), because
// those decide what a stored table means today.

function parseSeparatorCell(cellText) {
  const cell = cellText.trim();
  let weight = null;
  const weightMatch = cell.match(/\{w:(\d+(?:\.\d+)?)\}/);
  if (weightMatch) {
    const parsed = parseFloat(weightMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0) weight = parsed;
  }
  const withoutWeight = cell.replace(/\{w:[^}]*\}/, "").trim();
  let align = "left";
  if (withoutWeight.startsWith(":") && withoutWeight.endsWith(":")) align = "center";
  else if (withoutWeight.endsWith(":")) align = "right";
  return { align, weight };
}

function columnWidths(weights) {
  if (!weights.some((w) => w !== null)) return null;
  const effective = weights.map((w) => (w === null ? 1 : w));
  const sum = effective.reduce((a, b) => a + b, 0);
  return effective.map((w) => Math.round((w / sum) * 10000) / 100);
}

function parseCellSpanTokens(cellText) {
  const cell = cellText.trim();
  const isContinuation = cell === "{continue}";
  let colspan = 1;
  const colspanMatch = cell.match(/\{colspan:(\d+)\}/);
  if (colspanMatch && Number(colspanMatch[1]) > 1) colspan = Number(colspanMatch[1]);
  let rowspan = 1;
  const rowspanMatch = cell.match(/\{rowspan:(\d+)\}/);
  if (rowspanMatch && Number(rowspanMatch[1]) > 1) rowspan = Number(rowspanMatch[1]);
  const text = cell
    .replace(/\{colspan:[^}]*\}/, "")
    .replace(/\{rowspan:[^}]*\}/, "")
    .replace(/\{continue\}/, "")
    .trim();
  return { text, colspan, rowspan, isContinuation };
}

function buildRowSlots(rawCells, columnCount) {
  const parsed = Array.from({ length: columnCount }, (_, ci) =>
    parseCellSpanTokens(rawCells[ci] || ""),
  );
  const slots = new Array(columnCount);
  let ci = 0;
  while (ci < columnCount) {
    const cell = parsed[ci];
    if (cell.isContinuation) {
      slots[ci] = { kind: "continuation", colIndex: ci };
      ci++;
      continue;
    }
    let span = 1;
    while (span < cell.colspan && ci + span < columnCount && parsed[ci + span].isContinuation) {
      span++;
    }
    // Colspan wins over rowspan when a cell declares both, as rendered.
    const rowspanIntent = cell.colspan > 1 && cell.rowspan > 1 ? 1 : cell.rowspan;
    slots[ci] = { kind: "owner", colIndex: ci, colspan: span, rowspanIntent, text: cell.text };
    for (let k = 1; k < span; k++) slots[ci + k] = { kind: "absorbed-colspan", colIndex: ci + k };
    ci += span;
  }
  return slots;
}

function convertTable(headerLine, separatorLine, bodyLines, context) {
  const problems = [];
  const headerCells = headerLine.split("|").slice(1, -1).map((c) => c.trim());
  const separatorCells = separatorLine.split("|").slice(1, -1).map(parseSeparatorCell);
  if (separatorCells.length !== headerCells.length) {
    problems.push({
      construct: "table-shape",
      detail: `separator row holds ${separatorCells.length} cells for ${headerCells.length} header cells`,
    });
    return { block: null, problems };
  }
  const bodyRows = bodyLines.map((line) => line.split("|").slice(1, -1).map((c) => c.trim()));
  for (const row of bodyRows) {
    if (row.length > headerCells.length) {
      problems.push({
        construct: "table-shape",
        detail: `a body row holds ${row.length} cells for ${headerCells.length} columns; the extra cells render nowhere today`,
      });
      return { block: null, problems };
    }
  }
  const alignments = separatorCells.map((c) => c.align);
  const widths = columnWidths(separatorCells.map((c) => c.weight));
  const columnCount = headerCells.length;
  const headerSlots = buildRowSlots(headerCells, columnCount);
  const bodyRowSlots = bodyRows.map((row) => buildRowSlots(row, columnCount));

  for (let colIndex = 0; colIndex < columnCount; colIndex++) {
    for (let ri = 0; ri < bodyRowSlots.length; ri++) {
      const slot = bodyRowSlots[ri][colIndex];
      if (slot.kind !== "owner") continue;
      let span = 1;
      while (
        span < slot.rowspanIntent &&
        ri + span < bodyRowSlots.length &&
        bodyRowSlots[ri + span][colIndex].kind === "continuation"
      ) {
        bodyRowSlots[ri + span][colIndex].kind = "absorbed-rowspan";
        span++;
      }
      slot.rowspan = span;
    }
  }

  const cellContext = { ...context, markersForbidden: true, where: "table" };
  const toCell = (slot, header) => {
    const text = slot.kind === "owner" ? slot.text : "";
    const parsed = parseInline(text, cellContext);
    problems.push(...parsed.problems);
    const colspan = slot.kind === "owner" ? slot.colspan : 1;
    return {
      header,
      align: alignments[slot.colIndex] || "left",
      colspan,
      rowspan: header ? 1 : slot.kind === "owner" ? slot.rowspan || 1 : 1,
      colwidth: widths ? widths.slice(slot.colIndex, slot.colIndex + colspan) : null,
      content: [{ type: "paragraph", content: parsed.nodes }],
    };
  };
  const rows = [
    {
      cells: headerSlots
        .filter((slot) => slot.kind === "owner" || slot.kind === "continuation")
        .map((slot) => toCell(slot, true)),
    },
    ...bodyRowSlots.map((slots) => ({
      cells: slots
        .filter((slot) => slot.kind === "owner" || slot.kind === "continuation")
        .map((slot) => toCell(slot, false)),
    })),
  ];
  return { block: { type: "table", rows }, problems };
}

// ── Block parsing ────────────────────────────────────────────────────────────

function isTableLine(line) {
  return line.startsWith("|") && line.endsWith("|") && (line.match(/\|/g) || []).length >= 2;
}
function isSeparatorLine(line) {
  return line.startsWith("|") && /^\|[\s\-:|{}.\w]+\|$/.test(line);
}
function isSpecialStart(line) {
  return (
    line.startsWith("#") ||
    /^[-*]\s/.test(line) ||
    /^\d+\.\s/.test(line) ||
    line.startsWith(">") ||
    isTableLine(line)
  );
}

function convertMarkdownBody(text, context) {
  const blocks = [];
  const problems = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (line === "") {
      i++;
      continue;
    }

    // A pull quote may span lines; collect to its closing marker.
    if (line.startsWith("[pullquote]") && !line.includes("[/pullquote]")) {
      const collected = [line];
      i++;
      while (i < lines.length && !lines[i].includes("[/pullquote]")) {
        collected.push(lines[i].trim());
        i++;
      }
      if (i < lines.length) {
        collected.push(lines[i].trim());
        i++;
      }
      const parsed = paragraphBlocks(collected.join(" "), context);
      blocks.push(...parsed.blocks);
      problems.push(...parsed.problems);
      continue;
    }

    if (isTableLine(line) && i + 1 < lines.length && isSeparatorLine(lines[i + 1].trim())) {
      const headerLine = line;
      const separatorLine = lines[i + 1].trim();
      i += 2;
      const bodyLines = [];
      while (i < lines.length && isTableLine(lines[i].trim())) {
        bodyLines.push(lines[i].trim());
        i++;
      }
      const converted = convertTable(headerLine, separatorLine, bodyLines, context);
      problems.push(...converted.problems);
      if (converted.block) blocks.push(converted.block);
      continue;
    }

    const heading = line.match(/^(#{1,3}) (.*)$/);
    if (heading) {
      const level = heading[1].length === 3 ? 2 : 1;
      const parsed = parseInline(heading[2].trim(), {
        ...context,
        markersForbidden: true,
        where: "heading",
      });
      problems.push(...parsed.problems);
      blocks.push({ type: "heading", level, content: parsed.nodes });
      i++;
      continue;
    }
    if (line.startsWith("#")) {
      problems.push({
        construct: "hash-line",
        detail: `"${line.slice(0, 40)}" is a hash line no heading rule matches`,
      });
      i++;
      continue;
    }

    if (/^[-*]\s/.test(line) || /^\d+\.\s/.test(line)) {
      const ordered = /^\d+\.\s/.test(line);
      const start = ordered ? Number(line.match(/^(\d+)\./)[1]) : null;
      const items = [];
      while (i < lines.length) {
        const itemLine = lines[i].trim();
        const matches = ordered ? /^\d+\.\s/.test(itemLine) : /^[-*]\s/.test(itemLine);
        if (!matches) break;
        const itemText = itemLine.replace(/^(?:[-*]|\d+\.)\s+/, "");
        const parsed = parseInline(itemText, {
          ...context,
          markersForbidden: true,
          where: "list",
        });
        problems.push(...parsed.problems);
        items.push(parsed.nodes);
        i++;
      }
      const block = { type: ordered ? "orderedList" : "bulletList" };
      if (ordered && start > 1) block.start = start;
      block.items = items;
      blocks.push(block);
      continue;
    }

    if (line.startsWith(">")) {
      const quoted = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        const quoteText = lines[i].trim().replace(/^>\s?/, "");
        const parsed = parseInline(quoteText, { ...context, where: "blockquote" });
        problems.push(...parsed.problems);
        quoted.push({ type: "paragraph", content: parsed.nodes });
        i++;
      }
      blocks.push({ type: "blockquote", content: quoted });
      continue;
    }

    const paragraphLines = [];
    while (i < lines.length && lines[i].trim() !== "") {
      const paraLine = lines[i].trim();
      if (paragraphLines.length > 0 && isSpecialStart(paraLine)) break;
      if (paragraphLines.length === 0 && isTableLine(paraLine)) {
        // A pipe line with no separator row is paragraph text today.
        paragraphLines.push(paraLine);
        i++;
        continue;
      }
      paragraphLines.push(paraLine);
      i++;
    }
    const parsed = paragraphBlocks(paragraphLines.join(" "), context);
    blocks.push(...parsed.blocks);
    problems.push(...parsed.problems);
  }

  return { blocks, problems };
}

function convertPlainBody(text, context) {
  const blocks = [];
  const problems = [];
  for (const chunk of text.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    if (chunk.trim() === "") continue;
    // Figure tokens lift out of the paragraph as they do today; the text
    // either side keeps its single line breaks as hard breaks.
    const segments = chunk.split(BLOCK_TOKEN).filter((part) => part !== undefined);
    for (const segment of segments) {
      if (segment.startsWith("[figure") && FIGURE_TOKEN.test(segment)) {
        const parsed = parseFigure(segment, context);
        if (parsed.problem) problems.push(parsed.problem);
        else blocks.push(parsed.block);
      } else if (segment.startsWith("[video") && VIDEO_TOKEN.test(segment)) {
        const parsed = parseVideo(segment, context);
        if (parsed.problem) problems.push(parsed.problem);
        else blocks.push(parsed.block);
      } else if (segment.startsWith("[pullquote]") && PULLQUOTE_TOKEN.test(segment)) {
        const parsed = parsePullQuote(segment, context);
        if (parsed.problem) problems.push(parsed.problem);
        if (parsed.problems) problems.push(...parsed.problems);
        if (parsed.block) blocks.push(parsed.block);
      } else if (segment.trim() !== "") {
        const nodes = [];
        segment
          .trim()
          .split("\n")
          .forEach((line, index) => {
            if (index > 0) nodes.push({ type: "hardBreak" });
            const parsed = parseInline(line.trim(), context);
            problems.push(...parsed.problems);
            nodes.push(...parsed.nodes);
          });
        blocks.push({ type: "paragraph", content: mergeText(nodes) });
      }
    }
  }
  return { blocks, problems };
}

/**
 * Convert one stored body to a document. Returns the document and its
 * plain shadow, or every problem that makes the field unconvertible —
 * never a guessed document.
 *
 * @param {string|null} text - The stored body.
 * @param {object} [options]
 * @param {boolean} [options.markdown] - False for a plain-with-markers body.
 * @param {boolean} [options.pullQuotes] - Blog bodies only.
 * @param {boolean} [options.videos] - Blog bodies only.
 * @param {Array<{content: string}|string>} [options.footnotes] - Child rows in order.
 * @param {Set<number>} [options.mlaLinked] - Source ids linked to the record.
 * @param {Set<number>} [options.mlaKnown] - Every source id, to name unknown vs unlinked.
 * @param {Set<number>} [options.idLinked] - Identifier ids linked to the record.
 * @param {Set<number>} [options.idKnown] - Every identifier id.
 * @param {Map<string, number>} [options.pictureIdBySrc] - Registry backfill by path.
 * @returns {{document: object|null, plain: string|null,
 *   problems: Array<{construct: string, detail: string}>}}
 */
function convertMarkdown(text, options = {}) {
  const context = {
    markdown: options.markdown !== false,
    pullQuotes: Boolean(options.pullQuotes),
    videos: Boolean(options.videos),
    footnotes: options.footnotes || [],
    mlaLinked: options.mlaLinked || null,
    mlaKnown: options.mlaKnown || null,
    idLinked: options.idLinked || null,
    idKnown: options.idKnown || null,
    pictureIdBySrc: options.pictureIdBySrc || null,
    markersForbidden: false,
    where: "paragraph",
  };
  if (text === null || text === undefined || String(text).trim() === "") {
    const document = emptyDocument();
    return { document, plain: "", problems: [] };
  }
  const converted = context.markdown
    ? convertMarkdownBody(String(text), context)
    : convertPlainBody(String(text), context);
  if (converted.problems.length > 0) {
    return { document: null, plain: null, problems: converted.problems };
  }
  const blocks = converted.blocks.length ? converted.blocks : emptyDocument().blocks;
  const validated = validateDocument({ version: 1, blocks });
  if (!validated.ok) {
    return {
      document: null,
      plain: null,
      problems: [
        {
          construct: "invalid-document",
          detail: `${validated.path}: ${validated.reason}`,
        },
      ],
    };
  }
  return {
    document: validated.document,
    plain: plainText(validated.document),
    problems: [],
  };
}

// ── Database conversion ──────────────────────────────────────────────────────

function tableColumns(db, table) {
  return new Set(
    db.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name),
  );
}

function linkedIds(db, junction, column, targetColumn) {
  const map = new Map();
  for (const row of db
    .prepare(`SELECT ${column} AS source_id, ${targetColumn} AS target_id FROM ${junction}`)
    .all()) {
    if (!map.has(row.source_id)) map.set(row.source_id, new Set());
    map.get(row.source_id).add(row.target_id);
  }
  return map;
}

/**
 * Convert every in-scope field in a database, or report what would
 * convert. Dry-run writes nothing. Apply requires `approved`, retains
 * each original in rich_text_originals, and skips rows already holding
 * a document, so a second apply changes nothing.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {{apply?: boolean, approved?: boolean}} [options]
 * @returns {object} The report: per-field counts and every problem.
 */
function convertDatabase(db, options = {}) {
  const apply = Boolean(options.apply);
  if (apply && !options.approved) {
    throw new Error(
      "Refusing to apply without the approval flag: run the dry-run report first, then --apply --approved.",
    );
  }
  for (const entry of FIELDS) {
    const columns = tableColumns(db, entry.table);
    if (!columns.has(`${entry.field}_format`) || !columns.has(`${entry.field}_plain`)) {
      throw new Error(
        `${entry.table} has no ${entry.field}_format/${entry.field}_plain columns; run migration 061 first.`,
      );
    }
  }
  const hasOriginals = tableColumns(db, "rich_text_originals").size > 0;
  if (apply && !hasOriginals) {
    throw new Error("rich_text_originals is missing; run migration 061 first.");
  }

  const mlaKnown = new Set(db.prepare("SELECT id FROM mla_sources").all().map((r) => r.id));
  const idKnown = new Set(db.prepare("SELECT id FROM identifiers").all().map((r) => r.id));

  // Picture registry backfill by path, when the registry exists. The
  // column names are read from the table, never from input.
  let pictureIdBySrc = null;
  const pictureColumns = tableColumns(db, "pictures");
  if (pictureColumns.has("id") && pictureColumns.has("image_path")) {
    pictureIdBySrc = new Map(
      db
        .prepare("SELECT id, image_path FROM pictures WHERE image_path IS NOT NULL")
        .all()
        .map((row) => [row.image_path, row.id]),
    );
  }

  const report = { apply, fields: [], problems: [], totals: { converted: 0, skippedDocument: 0, unconvertible: 0 } };
  const writes = [];

  for (const entry of FIELDS) {
    const mlaLinked = linkedIds(db, entry.mlaJunction, entry.mlaColumn, "mla_source_id");
    const idLinked = linkedIds(db, entry.idJunction, entry.idColumn, "identifier_id");
    const footnotesByRecord = new Map();
    if (entry.footnoteTable) {
      for (const row of db
        .prepare(
          `SELECT ${entry.footnoteColumn} AS source_id, content FROM ${entry.footnoteTable}
           ORDER BY ${entry.footnoteColumn}, sort_order, id`,
        )
        .all()) {
        if (!footnotesByRecord.has(row.source_id)) footnotesByRecord.set(row.source_id, []);
        footnotesByRecord.get(row.source_id).push({ content: row.content });
      }
    }

    const counts = {
      type: entry.type, table: entry.table, field: entry.field,
      rows: 0, converted: 0, skippedDocument: 0, unconvertible: 0,
    };
    const rows = db
      .prepare(
        `SELECT id, ${entry.field} AS body, ${entry.field}_format AS format
         FROM ${entry.table} ORDER BY id`,
      )
      .all();
    counts.rows = rows.length;

    for (const row of rows) {
      if (row.format === "document") {
        counts.skippedDocument++;
        continue;
      }
      if (row.format !== "markdown") {
        counts.unconvertible++;
        report.problems.push({
          type: entry.type, table: entry.table, recordId: row.id, field: entry.field,
          construct: "unknown-format", detail: `format marker "${row.format}" is not markdown or document`,
        });
        continue;
      }
      const converted = convertMarkdown(row.body, {
        markdown: entry.markdown,
        pullQuotes: entry.pullQuotes,
        videos: entry.videos,
        footnotes: footnotesByRecord.get(row.id) || [],
        mlaLinked: mlaLinked.get(row.id) || new Set(),
        mlaKnown,
        idLinked: idLinked.get(row.id) || new Set(),
        idKnown,
        pictureIdBySrc,
      });
      if (converted.problems.length > 0) {
        counts.unconvertible++;
        for (const found of converted.problems) {
          report.problems.push({
            type: entry.type, table: entry.table, recordId: row.id,
            field: entry.field, ...found,
          });
        }
        continue;
      }
      counts.converted++;
      writes.push({ entry, row, converted });
    }
    report.fields.push(counts);
    report.totals.converted += counts.converted;
    report.totals.skippedDocument += counts.skippedDocument;
    report.totals.unconvertible += counts.unconvertible;
  }

  if (apply && writes.length > 0) {
    const applyAll = db.transaction(() => {
      for (const { entry, row, converted } of writes) {
        const hash = hashBody(row.body);
        const existing = db
          .prepare(
            `SELECT original_hash FROM rich_text_originals
             WHERE table_name = ? AND record_id = ? AND field_name = ?`,
          )
          .get(entry.table, row.id, entry.field);
        if (existing && existing.original_hash !== hash) {
          throw new Error(
            `Retained original for ${entry.table} ${row.id} ${entry.field} does not match the stored body; refusing to overwrite it.`,
          );
        }
        if (!existing) {
          db.prepare(
            `INSERT INTO rich_text_originals
               (table_name, record_id, field_name, original_format, original_body, original_hash)
             VALUES (?, ?, ?, 'markdown', ?, ?)`,
          ).run(entry.table, row.id, entry.field, row.body, hash);
        }
        db.prepare(
          `UPDATE ${entry.table}
           SET ${entry.field} = ?, ${entry.field}_format = 'document', ${entry.field}_plain = ?
           WHERE id = ?`,
        ).run(JSON.stringify(converted.document), converted.plain, row.id);
      }
    });
    applyAll();
  }

  return report;
}

function formatReport(report) {
  const lines = [
    report.apply
      ? "Rich-text conversion (apply):"
      : "Rich-text conversion dry run (nothing written):",
  ];
  for (const field of report.fields) {
    lines.push(
      `${field.type} ${field.table}.${field.field}: ${field.rows} row(s), ` +
        `${field.converted} converted, ${field.skippedDocument} already document, ` +
        `${field.unconvertible} unconvertible`,
    );
  }
  lines.push(
    `Totals: ${report.totals.converted} converted, ` +
      `${report.totals.skippedDocument} already document, ` +
      `${report.totals.unconvertible} unconvertible`,
  );
  for (const found of report.problems) {
    lines.push(
      `  UNCONVERTIBLE ${found.type} ${found.recordId} ${found.field}: ` +
        `${found.construct} — ${found.detail}`,
    );
  }
  return lines.join("\n");
}

/**
 * Parse the command line. --dry-run is the default; --apply also needs
 * --approved, and the pair is refused here as well as in convertDatabase.
 */
function parseArgs(argv) {
  let apply = false;
  let approved = false;
  let dbPath = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dry-run") apply = false;
    else if (argv[i] === "--apply") apply = true;
    else if (argv[i] === "--approved") approved = true;
    else if (argv[i] === "--db" && i + 1 < argv.length && !dbPath) dbPath = argv[++i];
    else return null;
  }
  return { apply, approved, dbPath };
}

/** Run one mode against a database. Returns the exit code. */
function run(argv, db, log = console.log) {
  const parsed = parseArgs(argv);
  if (!parsed) {
    log("Usage: node api/scripts/convert-markdown-to-rich-text.js [--dry-run | --apply --approved] [--db <path>]");
    return 2;
  }
  if (parsed.apply && !parsed.approved) {
    log("Refusing to apply without --approved: run the dry-run report first and get it approved.");
    return 2;
  }
  const report = convertDatabase(db, parsed);
  log(formatReport(report));
  return report.totals.unconvertible > 0 ? 1 : 0;
}

function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (!parsed) {
    console.log("Usage: node api/scripts/convert-markdown-to-rich-text.js [--dry-run | --apply --approved] [--db <path>]");
    process.exitCode = 2;
    return;
  }
  if (parsed.apply && !parsed.approved) {
    console.log("Refusing to apply without --approved: run the dry-run report first and get it approved.");
    process.exitCode = 2;
    return;
  }
  const Database = require("better-sqlite3");
  const dbPath =
    parsed.dbPath ||
    (process.env.DB_PATH && process.env.DB_PATH !== ":memory:"
      ? process.env.DB_PATH
      : path.join(__dirname, "..", "..", "database", "thejesuswebsite.db"));
  // A dry run opens the database read-only, so the report cannot write
  // even if a query is wrong.
  const db = new Database(dbPath, {
    readonly: !parsed.apply,
    fileMustExist: true,
  });
  try {
    process.exitCode = run(process.argv.slice(2), db);
  } finally {
    db.close();
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error("convert-markdown-to-rich-text failed:", error);
    process.exit(1);
  }
}

module.exports = {
  FIELDS,
  convertMarkdown,
  convertDatabase,
  formatReport,
  parseArgs,
  run,
  hashBody,
};

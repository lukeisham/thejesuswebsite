// Adds and removes AI marks in a rich-text body document, for the `ai-*`
// commands of api/scripts/agent.js. The stored shape is the one
// lib/rich-text-document.js validates: an `ai` mark on text nodes, and `aiUses`
// on figure, table and video blocks. Nothing here reads the database, and the
// server validates the result again on save.

const SNIPPET_CHARS = 60;
const OBJECT_BLOCKS = ["figure", "table", "video"];

/** Every inline array under a block: its own, list items, quotes and cells. */
function inlineLists(block) {
  if (block.type === "bulletList" || block.type === "orderedList") return block.items;
  if (block.type === "blockquote") return block.content.flatMap(inlineLists);
  if (block.type === "table") return block.rows.flatMap((row) => row.cells.flatMap((cell) => cell.content.flatMap(inlineLists)));
  return Array.isArray(block.content) ? [block.content] : [];
}

const usesOfNode = (node) => node.marks?.find((mark) => mark.type === "ai")?.uses ?? [];

const withUse = (uses, use, on) => (on ? [...new Set([...uses, use])] : uses.filter((key) => key !== use));

function setNodeUse(node, use, on) {
  const uses = withUse(usesOfNode(node), use, on);
  const marks = (node.marks ?? []).filter((mark) => mark.type !== "ai");
  if (uses.length) marks.push({ type: "ai", uses });
  if (marks.length) node.marks = marks;
  else delete node.marks;
}

/**
 * The top-level blocks of a document, numbered from 1 for `block:<n>`.
 *
 * @param {object} document - A version-1 body document.
 * @returns {Array<{block: number, type: string, text: string, uses: string[]}>}
 */
function listBlocks(document) {
  return document.blocks.map((block, index) => {
    const nodes = inlineLists(block).flat();
    const text = nodes.map((node) => node.text ?? "").join("").trim();
    return {
      block: index + 1,
      type: block.type,
      text: (text || block.caption || block.title || block.src || "").slice(0, SNIPPET_CHARS),
      uses: [...new Set([...(block.aiUses ?? []), ...nodes.flatMap(usesOfNode)])],
    };
  });
}

/**
 * @param {object} document
 * @param {number} number - As listBlocks() numbers it.
 * @param {string} use - An AI-use key.
 * @param {boolean} on - Add the mark, or remove it.
 * @returns {object} A changed copy.
 */
function markBlock(document, number, use, on) {
  const copy = structuredClone(document);
  const block = copy.blocks[number - 1];
  if (!block) throw new Error(`there is no block ${number}; the body has ${copy.blocks.length}`);
  if (OBJECT_BLOCKS.includes(block.type)) {
    const uses = withUse(block.aiUses ?? [], use, on);
    if (uses.length) block.aiUses = uses;
    else delete block.aiUses;
  }
  // A table's cells are marked above as one object, not run by run.
  if (block.type !== "table") {
    for (const node of inlineLists(block).flat()) if (node.type === "text") setNodeUse(node, use, on);
  }
  return copy;
}

// A node with no text (a footnote, a line break) stands as one NUL, so words
// never match across it.
const listText = (list) => list.map((node) => (node.type === "text" ? node.text : "\0")).join("");

function positionsOf(text, words) {
  const found = [];
  for (let at = text.indexOf(words); at !== -1; at = text.indexOf(words, at + 1)) found.push(at);
  return found;
}

function markRange(list, start, end, use, on) {
  const out = [];
  let offset = 0;
  for (const node of list) {
    const length = node.type === "text" ? node.text.length : 1;
    const from = Math.max(start - offset, 0);
    const to = Math.min(end - offset, length);
    offset += length;
    if (node.type !== "text" || from >= to) {
      out.push(node);
      continue;
    }
    for (const [a, b, inside] of [[0, from, false], [from, to, true], [to, length, false]]) {
      if (a === b) continue;
      const part = { ...structuredClone(node), text: node.text.slice(a, b) };
      if (inside) setNodeUse(part, use, on);
      out.push(part);
    }
  }
  list.splice(0, list.length, ...out);
}

/**
 * Mark exact words. They must occur once in the whole body, so that an agent
 * cannot mark the wrong sentence.
 *
 * @param {object} document
 * @param {string} words
 * @param {string} use
 * @param {boolean} on
 * @returns {object} A changed copy.
 */
function markWords(document, words, use, on) {
  if (!words) throw new Error("words: needs the words to mark");
  const copy = structuredClone(document);
  const hits = copy.blocks
    .flatMap(inlineLists)
    .flatMap((list) => positionsOf(listText(list), words).map((start) => ({ list, start })));
  if (hits.length !== 1) {
    throw new Error(`"${words}" occurs ${hits.length} times in the body; give words that occur once`);
  }
  markRange(hits[0].list, hits[0].start, hits[0].start + words.length, use, on);
  return copy;
}

module.exports = { listBlocks, markBlock, markWords };

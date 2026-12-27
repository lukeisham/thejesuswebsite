const { test } = require("node:test");
const assert = require("node:assert/strict");
const { listBlocks, markBlock, markWords } = require("../lib/ai-marks");
const { validateDocument } = require("../lib/rich-text-document");

const body = () => ({
  version: 1,
  blocks: [
    { type: "paragraph", content: [{ type: "text", text: "Alpha beta " }, { type: "text", text: "gamma delta", marks: [{ type: "bold" }] }] },
    { type: "table", rows: [{ cells: [{ content: [{ type: "paragraph", content: [{ type: "text", text: "cell" }] }] }] }] },
    { type: "paragraph", content: [{ type: "text", text: "echo echo" }] },
  ],
});

test("marks a block, and a table as one object, in a document the server accepts", () => {
  const marked = markBlock(markBlock(body(), 1, "generation", true), 2, "analysis", true);
  assert.deepEqual(marked.blocks[1].aiUses, ["analysis"]);
  assert.deepEqual(listBlocks(marked).map((block) => block.uses), [["generation"], ["analysis"], []]);
  assert.equal(validateDocument(marked).ok, true);
  assert.equal("aiUses" in markBlock(marked, 2, "analysis", false).blocks[1], false);
});

test("marks words across two text runs and keeps their other marks", () => {
  const [paragraph] = markWords(body(), "beta gamma", "search", true).blocks;
  assert.deepEqual(paragraph.content.map((node) => [node.text, (node.marks ?? []).map((mark) => mark.type)]), [
    ["Alpha ", []],
    ["beta ", ["ai"]],
    ["gamma", ["bold", "ai"]],
    [" delta", ["bold"]],
  ]);
});

test("refuses words that occur twice or not at all", () => {
  assert.throws(() => markWords(body(), "echo", "search", true), /occurs 2 times/);
  assert.throws(() => markWords(body(), "zulu", "search", true), /occurs 0 times/);
});

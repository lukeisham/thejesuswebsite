// The converter of lib/plain-text-document.js, checked against the validator
// that every save runs.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { documentFromPlainText, isPlainDocument } = require("../lib/plain-text-document");
const { validateDocument } = require("../lib/rich-text-document");

test("paragraphs and headings make a valid plain document", () => {
  const document = documentFromPlainText("## Invented heading\nFirst line\nsame paragraph.\n\nSecond.\n");
  assert.deepEqual(document.blocks.map((block) => block.type), ["heading", "paragraph", "paragraph"]);
  assert.equal(document.blocks[1].content[0].text, "First line same paragraph.");
  assert.ok(validateDocument(document, "description").ok);
  assert.ok(validateDocument(documentFromPlainText(""), "description").ok);
  assert.ok(isPlainDocument(JSON.stringify(document)));
});

test("a mark, a footnote or a figure is not plain", () => {
  const paragraph = (node) => ({ version: 1, blocks: [{ type: "paragraph", content: [node] }] });
  assert.equal(isPlainDocument(paragraph({ type: "text", text: "a", marks: [{ type: "bold" }] })), false);
  assert.equal(isPlainDocument(paragraph({ type: "footnote", text: "a" })), false);
  assert.equal(isPlainDocument({ version: 1, blocks: [{ type: "figure", src: "/uploads/a.png" }] }), false);
});

// Excerpt builder tests — verifies renderExcerpt() reads a document
// body (or its plain-text shadow), truncates on a word boundary, and
// applies bold/italic marks as <strong>/<em>.
// Uses node:test + node:assert.
//
// The real renderExcerpt lives in a frontend ES module and is loaded
// via dynamic import() so tests always run against the live implementation.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

// A document fixture from blocks, and a paragraph from inline nodes.
const doc = (...blocks) => ({ version: 1, blocks });
const para = (...content) => ({ type: "paragraph", content });
const text = (value, marks) =>
  marks ? { type: "text", text: value, marks } : { type: "text", text: value };

describe("renderExcerpt", () => {
  test("headings read as plain text", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(
        { type: "heading", level: 1, content: [text("Section Heading")] },
        para(text("Body text follows.")),
      ),
      150,
    );
    assert.ok(result.includes("Section Heading"));
    assert.ok(result.includes("Body text follows."));
  });

  test("a bold mark becomes <strong>", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(para(text("This is "), text("bold", [{ type: "bold" }]), text(" text."))),
      150,
    );
    assert.ok(result.includes("<strong>bold</strong>"));
  });

  test("an italic mark becomes <em>", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(para(text("This is "), text("italic", [{ type: "italic" }]), text(" text."))),
      150,
    );
    assert.ok(result.includes("<em>italic</em>"));
  });

  test("footnote nodes are removed", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(para(text("A claim"), { type: "footnote", text: "A note." }, text(" with a note."))),
      150,
    );
    assert.ok(!result.includes("A note."));
    assert.ok(result.includes("A claim with a note."));
  });

  test("mla and identifier nodes are removed", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(para(
        text("As Meyers notes"),
        { type: "mla", sourceId: 7 },
        text(", the inscription"),
        { type: "identifier", identifierId: 12 },
        text(" dates early."),
      )),
      150,
    );
    assert.ok(result.includes("Meyers notes"));
    assert.ok(result.includes("the inscription dates early."));
  });

  test("a figure block contributes no card text", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(
        para(text("Before.")),
        {
          type: "figure",
          pictureId: null,
          src: "/img.webp",
          caption: "A caption",
          alt: null,
          credit: null,
          align: null,
          size: null,
        },
        para(text("After.")),
      ),
      150,
    );
    assert.ok(!result.includes("A caption"));
    assert.ok(result.includes("Before."));
    assert.ok(result.includes("After."));
  });

  test("a pullQuote reads as its inner text", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(
        { type: "pullQuote", content: [text("A memorable passage.")] },
        para(text("trailing text.")),
      ),
      150,
    );
    assert.ok(result.includes("A memorable passage."));
    assert.ok(result.includes("trailing text."));
  });

  test("table blocks are dropped", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const cell = (value) => ({
      header: false,
      align: null,
      colspan: 1,
      rowspan: 1,
      colwidth: null,
      content: [para(text(value))],
    });
    const result = renderExcerpt(
      doc(
        { type: "table", rows: [{ cells: [cell("Alice"), cell("30")] }] },
        para(text("After the table.")),
      ),
      150,
    );
    assert.ok(!result.includes("Alice"));
    assert.ok(result.includes("After the table."));
  });

  test("list items read as plain text", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(
        { type: "bulletList", items: [[text("First item")], [text("Second item")]] },
        { type: "orderedList", items: [[text("Ordered item")]] },
      ),
      150,
    );
    assert.ok(result.includes("First item"));
    assert.ok(result.includes("Second item"));
    assert.ok(result.includes("Ordered item"));
  });

  test("< and & in author text are escaped", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(para(text("Use <div> tags and & entities carefully."))),
      150,
    );
    assert.ok(result.includes("&lt;div&gt;"));
    assert.ok(result.includes("&amp;"));
    assert.ok(!result.includes("<div>"));
  });

  test("truncation lands on a word boundary with an ellipsis", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(doc(para(text("word ".repeat(60).trim()))), 30);
    assert.ok(result.endsWith("…"));
    assert.ok(result.length <= 31);
  });

  test("truncation never cuts inside a generated tag", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(para(
        text("Normal text then "),
        text("bold words that keep going and going", [{ type: "bold" }]),
      )),
      30,
    );
    assert.ok(!/<strong>[^<]*$/.test(result) || result.includes("</strong>"));
    assert.ok(result.endsWith("…"));
  });

  test("a non-document string returns empty string", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    assert.equal(renderExcerpt("## Heading\n\n**Bold** words.", 150), "");
    assert.equal(renderExcerpt("", 150), "");
  });

  test("null and non-string input return empty string", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    assert.equal(renderExcerpt(null, 150), "");
    assert.equal(renderExcerpt(undefined, 150), "");
    assert.equal(renderExcerpt(42, 150), "");
  });

  test("a body holding only a figure excerpts its caption", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc({
        type: "figure",
        pictureId: null,
        src: "/img.webp",
        caption: "Only a figure",
        alt: null,
        credit: null,
        align: null,
        size: null,
      }),
      150,
    );
    assert.equal(result, "Only a figure");
  });

  test("a hardBreak collapses to a space", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const result = renderExcerpt(
      doc(para(text("First line"), { type: "hardBreak" }, text("second line"))),
      150,
    );
    assert.ok(result.includes("First line second line"));
  });
});

// Excerpts also read the plain-text shadow: plain text in, clean
// excerpt out, with no document syntax.
describe("renderExcerpt from plain text", () => {
  test("plain shadow text excerpts without syntax", async () => {
    const { renderExcerpt } = await import("../../frontend/assets/js/utils/excerpt.js");
    const { plainText } = require("../lib/rich-text-document");
    const shadow = plainText({
      version: 1,
      blocks: [
        { type: "heading", level: 1, content: [{ type: "text", text: "Head" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Bold words", marks: [{ type: "bold" }] },
            { type: "mla", sourceId: 7 },
            { type: "text", text: " follow." },
          ],
        },
      ],
    });
    const result = renderExcerpt(shadow, 150, { plain: true });
    assert.ok(result.includes("Head"), result);
    assert.ok(result.includes("Bold words follow."), result);
    assert.ok(!result.includes("{"), result);
  });
});

// Smoke tests for utils/excerpt.js — node:test + node:assert.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const MODULE = "../excerpt.js";

describe("utils/excerpt", () => {
  test("strips the video shortcode and keeps the prose", async () => {
    const { renderExcerpt } = await import(MODULE);
    const body = 'Before.\n\n[video id="abc_DEF-123" title="An invented talk"]\n\nAfter **this**.';
    assert.equal(renderExcerpt(body, 100), "Before. After <strong>this</strong>.");
  });

  test("returns an empty string for a missing body", async () => {
    const { renderExcerpt } = await import(MODULE);
    assert.equal(renderExcerpt(null, 100), "");
  });
});

describe("utils/excerpt: stated body forms", () => {
  test("a plain-text shadow is escaped and truncated with no syntax stripping", async () => {
    const { renderExcerpt } = await import(MODULE);
    assert.equal(
      renderExcerpt("Words **not bold** <here> and more words follow", 24, {
        plain: true,
      }),
      "Words **not bold**…",
    );
  });

  test("a document excerpt keeps bold/italic and drops figure and table text", async () => {
    const { renderExcerpt } = await import(MODULE);
    const document = {
      version: 1,
      blocks: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "A " },
            { type: "text", text: "bold", marks: [{ type: "bold" }] },
            { type: "text", text: " claim." },
          ],
        },
        { type: "figure", src: "/a.jpg", caption: "Caption words" },
      ],
    };
    assert.equal(
      renderExcerpt(document, 100),
      "A <strong>bold</strong> claim.",
    );
    assert.equal(
      renderExcerpt(JSON.stringify(document), 100, { format: "document" }),
      "A <strong>bold</strong> claim.",
    );
  });
});

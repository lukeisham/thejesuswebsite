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

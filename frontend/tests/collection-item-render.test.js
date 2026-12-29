// Smoke tests for assets/js/collection-item-render.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { liveListHtml, pictureSlideHtml, recordListHtml } from "../assets/js/collection-item-render.js";

const row = {
  id: 1,
  item_type: "item",
  resource_title: "Invented title",
  resource_url: "/evidence/invented",
  resource_description: "Invented <fact>",
  primary_verse: "Micah 1:1",
  secondary_verse: "Mark 1:1",
};

test("the prophecy table escapes the information and links both verses", () => {
  const table = liveListHtml("ot-predictions", [row]);
  assert.match(table, /<a href="\/evidence\/invented">Invented &lt;fact&gt;<\/a>/);
  assert.match(table, /Micah\+1:1\/"[^>]*>Micah 1:1<\/a>/);
  assert.match(table, /Mark\+1:1\/"[^>]*>Mark 1:1<\/a>/);
  assert.ok(!table.includes("Invented title"));
});

test("another list shows titles, and an empty list gives nothing", () => {
  assert.match(liveListHtml("parables", [row]), /<li><a href="\/evidence\/invented">Invented title<\/a><\/li>/);
  assert.equal(liveListHtml("parables", []), "");
});

test("a slide without a record keeps its words and has no link", () => {
  const slide = pictureSlideHtml({ image: "/assets/a.jpg", alt: "a", width: 1, height: 2, title: "<b>" });
  assert.match(slide, /&lt;b&gt;/);
  assert.ok(!slide.includes("slide__link"));
});

test("a record line escapes its title", () => {
  const list = recordListHtml([{ record: { title: "<x>", url: "/evidence/x" } }]);
  assert.match(list, /<a href="\/evidence\/x">&lt;x&gt;<\/a>/);
});

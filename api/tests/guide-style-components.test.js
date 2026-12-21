// Guide test for setup/STYLE_GUIDE/components.md §8.3 (pictures and figures).
//
// This file does not test behaviour. It reads the style guide, stylesheets
// and markup as text; the "is rejected" tests feed each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
const lineOf = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msg = (file, text, needle, rule) =>
  `${file}:${lineOf(text, needle)} lacks "${needle}". Rule: ${rule}.`;

const GUIDE = "setup/STYLE_GUIDE/components.md";
const FIGURES_CSS = "frontend/assets/css/components/figures.css";
const CARDS_CSS = "frontend/assets/css/components/cards.css";
const NEWS_CSS = "frontend/assets/css/pages/news-and-blog.css";

const section83 = (guide) => guide.split("### §8.3")[1]?.split("### §8.4")[0] ?? "";

const placementHolds = (guide, css) =>
  ["figure-align-left", "figure-align-right", "figure-standard", "fig-number",
   "figure-caption", "figure-credit"]
    .every((name) => section83(guide).includes(name) && css.includes("." + name)) &&
  section83(guide).includes('alt=""');

const thumbSizesHold = (guide, cards, news) =>
  section83(guide).includes("List thumbnail") &&
  cards.includes(".card-thumbnail") && /width:\s*80px/.test(cards) &&
  news.includes(".news-blog-row-thumb") && /width:\s*80px/.test(news);

describe(`${GUIDE} §8.3: pictures and figures`, () => {
  test("the placement, caption, credit and number classes agree with the CSS", () => {
    const guide = read(GUIDE);
    assert.ok(section83(guide).length > 0, msg(GUIDE, guide, "§8.3", `${GUIDE} §8.3`));
    assert.ok(placementHolds(guide, read(FIGURES_CSS)),
      msg(GUIDE, guide, "figure-credit", `${GUIDE} §8.3`));
  });
  test("a placement class missing from the CSS is rejected", () => {
    assert.ok(!placementHolds(read(GUIDE),
      read(FIGURES_CSS).replaceAll(".figure-credit", ".figure-byline")));
  });
  test("the list-thumbnail boxes agree with the markup sizes", () => {
    const guide = read(GUIDE);
    assert.ok(thumbSizesHold(guide, read(CARDS_CSS), read(NEWS_CSS)),
      msg(GUIDE, guide, "List thumbnail", `${GUIDE} §8.3`));
  });
  test("a thumbnail box at the wrong size is rejected", () => {
    assert.ok(!thumbSizesHold(read(GUIDE),
      read(CARDS_CSS).replaceAll("width: 80px", "width: 64px"), read(NEWS_CSS)));
  });
});

// Guide test for setup/STYLE_GUIDE/components.md §8.3 (pictures and figures),
// §8.15 (breadcrumbs) and §8.23 (view switch).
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

const section831 = (guide) => guide.split("#### §8.3.1")[1]?.split("### §8.4")[0] ?? "";

// The height cap belongs on the picture. A max-height or overflow on the
// figure clips the figcaption, so the guide row and the two CSS rules must
// agree.
const standardBoxHolds = (guide, cssText) => {
  const css = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
  const imageRule = css.match(/\.figure-standard img\s*\{([^}]*)\}/)?.[1] ?? "";
  const figureRule = css.match(/figure\.figure-standard\s*\{([^}]*)\}/)?.[1] ?? "";
  return section831(guide).includes("height cap applies to the picture") &&
    section831(guide).includes("never clipped") &&
    /(^|[\s;])max-height\s*:/.test(imageRule) &&
    !/(^|[\s;])(max-height|overflow)\s*:/.test(figureRule);
};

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
  test("the standard box caps the picture, not the figure, so the caption shows", () => {
    const guide = read(GUIDE);
    assert.ok(standardBoxHolds(guide, read(FIGURES_CSS)),
      msg(GUIDE, guide, "height cap applies to the picture", `${GUIDE} §8.3.1`));
  });
  test("a standard box that clips its caption is rejected", () => {
    const broken = read(FIGURES_CSS).replace(
      /(figure\.figure-standard\s*\{[^}]*)\}/,
      "$1\n  max-height: var(--figure-standard-height);\n  overflow: hidden;\n}",
    );
    assert.ok(!standardBoxHolds(read(GUIDE), broken));
  });
});

// §8.15: a page added to one of these folders must carry the trail too.
const TRAIL_DIRS = ["frontend/evidence", "frontend/resources"];
const TRAIL_LISTS = ["frontend/contextual-essays/index.html",
  "frontend/debate/responses/index.html", "frontend/debate/historiography/index.html"];

const trailPages = () => [
  ...TRAIL_DIRS.flatMap((dir) =>
    fs.readdirSync(path.join(REPO, dir), { recursive: true })
      .filter((name) => name.endsWith(".html"))
      .map((name) => `${dir}/${name}`)),
  ...TRAIL_LISTS,
];

const hasTrail = (html) =>
  html.includes('id="breadcrumbs"') && html.includes("components/breadcrumbs.css");

describe(`${GUIDE} §8.15: breadcrumbs`, () => {
  test("every Evidence, Resources, essay-list and response-list page has a trail", () => {
    const pages = trailPages();
    assert.ok(pages.length > TRAIL_LISTS.length, "no pages found to check");
    for (const page of pages) {
      assert.ok(hasTrail(read(page)), `${page} lacks breadcrumbs. Rule: ${GUIDE} §8.15.`);
    }
  });
  test("a page without a trail is rejected", () => {
    assert.equal(hasTrail("<main></main>"), false);
  });
});

// §8.23: each view of a section marks itself and loads the shared style.
const switchPages = () =>
  fs.readdirSync(path.join(REPO, "frontend"), { recursive: true })
    .filter((name) => name.endsWith(".html"))
    .map((name) => [`frontend/${name}`, read(`frontend/${name}`)])
    .filter(([, html]) => html.includes('class="view-switch"'));

const switchHolds = (html) => {
  const blocks = html.match(/<nav class="view-switch"[\s\S]*?<\/nav>/g) ?? [];
  return html.includes("components/view-switch.css") &&
    blocks.length === 1 &&
    blocks[0].split('aria-current="page"').length === 2;
};

describe(`${GUIDE} §8.23: view switch`, () => {
  test("every page with a switch links its stylesheet and marks one view", () => {
    const pages = switchPages();
    assert.ok(pages.length > 0, "no page with a view switch found");
    for (const [page, html] of pages) {
      assert.ok(switchHolds(html), `${page} breaks the view switch. Rule: ${GUIDE} §8.23.`);
    }
  });
  test("a switch with no current view, or no stylesheet, is rejected", () => {
    const [, html] = switchPages()[0];
    assert.ok(!switchHolds(html.replace(/(class="view-switch__item"[^>]*) aria-current="page"/, "$1")));
    assert.ok(!switchHolds(html.replace("components/view-switch.css", "")));
  });
});

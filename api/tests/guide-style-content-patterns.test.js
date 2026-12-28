// Guide test for setup/STYLE_GUIDE/content-patterns.md §9.15 and §9.16.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the style guide states. The "is rejected"
// tests feed each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/STYLE_GUIDE/content-patterns.md";
const SCRIPT = "frontend/assets/js/manuscripts.js";
const CSS = "frontend/assets/css/pages/resources.css";

const readMs = (rel) => {
  const full = path.join(REPO, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE} §9.15 manuscript entry variant.`;

/** The manuscript variant text, so only its named classes are checked. */
const section915 = (guide) => guide.split("**Manuscript entry variant**")[1]?.split("### §9.16")[0] ?? "";

/** Class names the variant names in backticks, such as `.resource-item`. */
const namedClasses = (guide) =>
  [...new Set([...section915(guide).matchAll(/`\.([a-z][a-z0-9-]*)`/g)].map((m) => m[1]))];

const entryHolds = (guide, js, css) =>
  namedClasses(guide).length > 0 &&
  namedClasses(guide).every((name) => js.includes(name) || css.includes(`.${name}`)) &&
  js.includes("manuscript-") &&
  js.includes('target="_blank"') &&
  js.includes("noopener noreferrer") &&
  css.includes(":target") &&
  css.includes("scroll-margin-top") &&
  css.includes("var(--border)");

describe(`${GUIDE} §9.15: manuscript entry variant`, () => {
  test("the named classes, anchor id, external links and :target highlight hold", () => {
    const guide = readMs(GUIDE);
    const js = readMs(SCRIPT);
    const css = readMs(CSS);
    assert.ok(namedClasses(guide).length > 0, msgMs(GUIDE, guide, "Manuscript entry variant"));
    assert.ok(entryHolds(guide, js, css), msgMs(SCRIPT, js, "manuscript-"));
    assert.ok(css.includes(":target"), msgMs(CSS, css, ":target"));
  });

  test("a missing anchor id, link rel or :target rule is rejected", () => {
    const guide = readMs(GUIDE);
    const js = readMs(SCRIPT);
    const css = readMs(CSS);
    assert.ok(!entryHolds(guide, js.replaceAll("manuscript-", "entry-"), css));
    assert.ok(!entryHolds(guide, js.replaceAll("noopener noreferrer", ""), css));
    assert.ok(!entryHolds(guide, js, css.replaceAll(":target", ":focus")));
  });
});

/** The guide says three text lines, and the script builds no separate technical-name line. */
const threeLinesHold = (guide, js, css) =>
  section915(guide).includes("three text lines") &&
  js.includes('class="resource-title manuscript-name"') &&
  js.includes('class="manuscript-meta"') &&
  js.includes('class="resource-description manuscript-description"') &&
  !js.includes("manuscript-technical") &&
  !css.includes(".manuscript-technical");

describe(`${GUIDE} §9.15: the manuscript entry has three text lines`, () => {
  test("the guide says three lines and the script has no separate technical-name line", () => {
    const guide = readMs(GUIDE);
    const js = readMs(SCRIPT);
    const css = readMs(CSS);
    assert.ok(threeLinesHold(guide, js, css), msgMs(SCRIPT, js, "manuscript-meta"));
  });

  test("a separate technical line or a four-line guide is rejected", () => {
    const guide = readMs(GUIDE);
    const js = readMs(SCRIPT);
    const css = readMs(CSS);
    assert.ok(!threeLinesHold(guide.replace("three text lines", "four text lines"), js, css));
    assert.ok(!threeLinesHold(guide, `${js}\nhtml\`<div class="manuscript-technical">x</div>\`;`, css));
    assert.ok(!threeLinesHold(guide, js, `${css}\n.manuscript-technical { color: red; }`));
  });
});

// ── Resources verse arrow (§9.15) ─────────────────────────────────────────────

const RESOURCE_SCRIPT = "frontend/assets/js/resources.js";
const arrowRule = (cssText) => cssText.match(/\.resource-verse-arrow \{([\s\S]*?)\}/)?.[1] ?? "";
const verseArrowHolds = (guideText, jsText, cssText) =>
  /\| Verse \|/.test(guideText) &&
  guideText.includes("Only on the OT predictions list") &&
  jsText.includes("secondary_verse") &&
  jsText.includes('listKey !== "ot-predictions"') &&
  jsText.includes("resource-verse-arrow") &&
  arrowRule(cssText).includes("var(--text-muted)") &&
  arrowRule(cssText).includes("var(--text-small)");

describe(`${GUIDE} §9.15: the resource verse arrow`, () => {
  test("the guide row and the script and CSS it names agree", () => {
    const holds = verseArrowHolds(readMs(GUIDE), readMs(RESOURCE_SCRIPT), readMs(CSS));
    assert.ok(holds, `${GUIDE}:1 breaks the resource verse row. Rule: ${GUIDE} §9.15 resources verse.`);
  });

  test("a missing gate, arrow class or token is rejected", () => {
    const guide = readMs(GUIDE);
    const js = readMs(RESOURCE_SCRIPT);
    const css = readMs(CSS);
    assert.ok(!verseArrowHolds(guide.replace(/\| Verse \|/, "| Line |"), js, css));
    assert.ok(!verseArrowHolds(guide, js.replace('listKey !== "ot-predictions"', "false"), css));
    assert.ok(!verseArrowHolds(guide, js, css.replace(
      arrowRule(css),
      arrowRule(css).replace("var(--text-muted)", "#7a7066"),
    )));
  });
});

// ── Pictures guide rows (plan §2.10) ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/STYLE_GUIDE/content-patterns.md";
  const FILES_PIC = {"guide": "setup/STYLE_GUIDE/content-patterns.md", "card": "frontend/assets/js/utils/templates.js"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.guide.includes("§9.19") && t.guide.includes("card-thumbnail--empty") &&
    t.guide.includes("80 by 80") && t.guide.includes("64 by 64") &&
    t.guide.includes("registered width and height") && t.card.includes("card-thumbnail--empty"));
  describe(`${GUIDE_PIC} §9.19: image kinds, sizes and placeholder empty state`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, §9.19: image kinds, sizes and placeholder empty state.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, §9.19: image kinds, sizes and placeholder empty state.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["guide", "64 by 64", "80 by 80"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, §9.19: image kinds, sizes and placeholder empty state.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, §9.19: image kinds, sizes and placeholder empty state.`);
      }
    });
  });
}

const ABOUT = "frontend/about.html";

/** Every prose section with an h2 has an id, and the contents list links those ids in page order. */
const contentsHold = (html) => {
  const headed = [...html.matchAll(/<section class="about-section"([^>]*)>\s*<h2>/g)].map(
    (m) => m[1].match(/id="([^"]+)"/)?.[1],
  );
  const list = html.match(/<nav class="about-contents"[\s\S]*?<\/nav>/)?.[0] ?? "";
  const linked = [...list.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  return headed.length > 0 && headed.join() === linked.join();
};

describe(`${GUIDE} §9.16: the About page contents list`, () => {
  test("each headed section has one link, in page order", () => {
    const html = readMs(ABOUT);
    assert.ok(
      contentsHold(html),
      `${ABOUT}:${lineMs(html, "about-contents")} the list and the sections differ. Rule: ${GUIDE} §9.16.`,
    );
  });

  test("a missing link or a section without an id is rejected", () => {
    const html = readMs(ABOUT);
    assert.ok(!contentsHold(html.replace(/<li><a href="#tech-stack">.*<\/li>/, "")));
    assert.ok(!contentsHold(html.replace(' id="privacy"', "")));
  });
});

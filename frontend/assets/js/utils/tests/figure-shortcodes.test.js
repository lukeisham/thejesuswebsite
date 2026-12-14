// Smoke tests for utils/figure-shortcodes.js. Loads the real ES module with
// dynamic import() (TEST-9).

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");

let parseFigureShortcodes;
let FIGURE_SHORTCODE_PATTERN;
let figureTagSize;

before(async () => {
  ({ parseFigureShortcodes, FIGURE_SHORTCODE_PATTERN, figureTagSize } = await import(
    "../figure-shortcodes.js"
  ));
});

// ── parseFigureShortcodes ─────────────────────────────────────────────────────

describe("parseFigureShortcodes", () => {
  test("zero figures", () => {
    assert.deepEqual(parseFigureShortcodes("just some prose"), []);
  });

  test("one figure, no caption or align", () => {
    const figures = parseFigureShortcodes('[figure src="/a.webp"]');
    assert.deepEqual(figures, [
      { src: "/a.webp", caption: "", align: null, width: null, height: null },
    ]);
  });

  test("many figures, in document order", () => {
    const text =
      '[figure src="/a.webp" caption="One"]\n\n[figure src="/b.webp" caption="Two"]';
    const figures = parseFigureShortcodes(text);
    assert.equal(figures.length, 2);
    assert.equal(figures[0].caption, "One");
    assert.equal(figures[1].caption, "Two");
  });

  test("align variants: left, right, and absent", () => {
    assert.equal(
      parseFigureShortcodes('[figure src="/a.webp" align="left"]')[0].align,
      "left",
    );
    assert.equal(
      parseFigureShortcodes('[figure src="/a.webp" align="right"]')[0].align,
      "right",
    );
    assert.equal(
      parseFigureShortcodes('[figure src="/a.webp"]')[0].align,
      null,
    );
  });

  test("captions containing escaped quotes are preserved verbatim (caller decodes)", () => {
    const figures = parseFigureShortcodes(
      '[figure src="/a.webp" caption="He said &quot;hi&quot;"]',
    );
    assert.equal(figures[0].caption, "He said &quot;hi&quot;");
  });

  test("size gives the width and height", () => {
    const [figure] = parseFigureShortcodes('[figure src="/a.webp" align="left" size="640x960"]');
    assert.equal(figure.width, 640);
    assert.equal(figure.height, 960);
  });

  test("non-string input returns an empty array", () => {
    assert.deepEqual(parseFigureShortcodes(null), []);
    assert.deepEqual(parseFigureShortcodes(undefined), []);
  });
});

// ── FIGURE_SHORTCODE_PATTERN (a new regex per call) ─────────────────────

describe("FIGURE_SHORTCODE_PATTERN", () => {
  test("two consecutive calls return independent regexes with the same result", () => {
    const text = '[figure src="/a.webp"]\n\n[figure src="/b.webp"]';

    const re1 = FIGURE_SHORTCODE_PATTERN();
    const firstRun = [];
    let m;
    while ((m = re1.exec(text)) !== null) firstRun.push(m[1]);

    // A shared module-level /g literal would have lastIndex stuck at the
    // end of the string here, causing this second run to find nothing.
    const re2 = FIGURE_SHORTCODE_PATTERN();
    const secondRun = [];
    while ((m = re2.exec(text)) !== null) secondRun.push(m[1]);

    assert.deepEqual(firstRun, ["/a.webp", "/b.webp"]);
    assert.deepEqual(secondRun, ["/a.webp", "/b.webp"]);
  });
});

describe("figureTagSize", () => {
  test("a standard figure takes the stored size", () => {
    assert.deepEqual(figureTagSize(1440, 810, true), { width: 1440, height: 810, stored: true });
  });

  test("another figure keeps the 720px width and the picture's shape", () => {
    assert.deepEqual(figureTagSize(640, 960, false), { width: 720, height: 1080, stored: false });
  });

  test("no size gives 720x480", () => {
    assert.deepEqual(figureTagSize(null, null, true), { width: 720, height: 480, stored: false });
  });
});

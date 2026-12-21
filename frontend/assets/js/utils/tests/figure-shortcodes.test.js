// Smoke tests for utils/figure-shortcodes.js. Loads the real ES module with
// dynamic import() (TEST-9).

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");

let parseFigureShortcodes;
let FIGURE_SHORTCODE_PATTERN;
let figureTagSize;
let decodeFigureAttribute;

before(async () => {
  ({
    parseFigureShortcodes,
    FIGURE_SHORTCODE_PATTERN,
    figureTagSize,
    decodeFigureAttribute,
  } = await import("../figure-shortcodes.js"));
});

// ── parseFigureShortcodes ─────────────────────────────────────────────────────

describe("parseFigureShortcodes", () => {
  test("zero figures", () => {
    assert.deepEqual(parseFigureShortcodes("just some prose"), []);
  });

  test("one figure, no caption or align: absent attributes are null", () => {
    const figures = parseFigureShortcodes('[figure src="/a.webp"]');
    assert.deepEqual(figures, [
      {
        src: "/a.webp",
        caption: null,
        alt: null,
        credit: null,
        align: null,
        width: null,
        height: null,
      },
    ]);
  });

  test("caption, alt and credit in the fixed order", () => {
    const [figure] = parseFigureShortcodes(
      '[figure src="/a.webp" caption="Cap" alt="Alt text" credit="Photo: X" align="right" size="640x480"]',
    );
    assert.equal(figure.caption, "Cap");
    assert.equal(figure.alt, "Alt text");
    assert.equal(figure.credit, "Photo: X");
    assert.equal(figure.align, "right");
    assert.equal(figure.width, 640);
    assert.equal(figure.height, 480);
  });

  test("an empty attribute is explicitly blank, not absent", () => {
    const [figure] = parseFigureShortcodes(
      '[figure src="/a.webp" caption="" alt="" credit=""]',
    );
    assert.equal(figure.caption, "");
    assert.equal(figure.alt, "");
    assert.equal(figure.credit, "");
  });

  test("an old shortcode without alt or credit parses unchanged", () => {
    const [figure] = parseFigureShortcodes(
      '[figure src="/a.webp" caption="Old" align="left" size="320x240"]',
    );
    assert.equal(figure.caption, "Old");
    assert.equal(figure.alt, null);
    assert.equal(figure.credit, null);
    assert.equal(figure.align, "left");
  });

  test("attributes out of the fixed order do not parse as a figure", () => {
    assert.deepEqual(
      parseFigureShortcodes('[figure src="/a.webp" alt="Alt" caption="Cap"]'),
      [],
    );
    assert.deepEqual(
      parseFigureShortcodes('[figure src="/a.webp" align="center"]'),
      [],
    );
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

  test("escaped quotes decode, as the admin parser decodes them", () => {
    const figures = parseFigureShortcodes(
      '[figure src="/a.webp" caption="He said &quot;hi&quot;" alt="A &quot;stone&quot;" credit="B &quot;C&quot;"]',
    );
    assert.equal(figures[0].caption, 'He said "hi"');
    assert.equal(figures[0].alt, 'A "stone"');
    assert.equal(figures[0].credit, 'B "C"');
    assert.equal(decodeFigureAttribute(""), "");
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

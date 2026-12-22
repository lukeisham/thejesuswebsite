// Guide test for setup/ARCHITECTURE/public-figures.md ("Cross-module behaviour", rows 1 and 2).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-figures.md";
const FIGURES = "frontend/assets/js/utils/figures.js";
const FIGURES_CSS = "frontend/assets/css/components/figures.css";
const SIZING_CALLERS = [
  "frontend/assets/js/utils/rich-text.js",
  "frontend/assets/js/challenge-detail.js",
];

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Row 1: figureTagSize is defined once, in figures.js, and callers import it. */
function rowOneHolds(figuresText, callerTexts) {
  return figuresText.includes("export function figureTagSize(") &&
    callerTexts.every((text) =>
      /import \{[^}]*\bfigureTagSize\b[^}]*\} from "[^"]*figures\.js"/.test(text) &&
      !/function figureTagSize\s*\(/.test(text));
}

describe(`${GUIDE} cross-module behaviour: one figure sizing rule`, () => {
  test("row 1: figureTagSize lives in figures.js and callers import it", () => {
    assert.ok(
      rowOneHolds(read(FIGURES), SIZING_CALLERS.map(read)),
      `${GUIDE} row 1: a figure path sizes its tag without figureTagSize from ${FIGURES}.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a caller with its own sizing rule is rejected", () => {
    const callers = SIZING_CALLERS.map(read);
    const broken = [...callers];
    broken[0] = callers[0].replace("figureTagSize(", "ownFigureSize(") +
      "\nfunction figureTagSize(w, h) { return { width: w, height: h }; }";
    assert.ok(rowOneHolds(read(FIGURES), callers));
    assert.ok(!rowOneHolds(read(FIGURES), broken), "The check accepted a second sizing rule.");
  });
});

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { JS_DIR, imgTags } = require("./helpers/images");

  // ── Row 1: the tag's size reserves the evidence picture's box ────────────────

  // Row 3: the height cap sits on the picture, not the figure. A capped figure
  // clips the figcaption beneath the picture.
  const rowThreeHolds = (guideText, cssText) => {
    const css = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
    const imageRule = css.match(/\.figure-standard img\s*\{([^}]*)\}/)?.[1] ?? "";
    const figureRule = css.match(/figure\.figure-standard\s*\{([^}]*)\}/)?.[1] ?? "";
    return guideText.includes("caps that image's height on the image rather than on the figure") &&
      /(^|[\s;])max-height\s*:/.test(imageRule) &&
      !/(^|[\s;])(max-height|overflow)\s*:/.test(figureRule);
  };

  describe(`setup/ARCHITECTURE/public-figures.md row 3: figures.css leaves the box to the tag`, () => {
    test(".figure-standard img sets no width and no aspect-ratio", () => {
      const css = read(FIGURES_CSS).replace(/\/\*[\s\S]*?\*\//g, "");
      const rule = css.match(/\.figure-standard img\s*\{([^}]*)\}/);
      assert.ok(rule, `frontend/assets/css/components/figures.css has no ".figure-standard img" rule. Rule: setup/ARCHITECTURE/public-figures.md, row 3.`);
      const banned = rule[1].match(/(^|[\s;])(width|aspect-ratio)\s*:/);
      assert.equal(
        banned,
        null,
        `frontend/assets/css/components/figures.css sets ${banned && banned[2]} on ".figure-standard img". It beats the tag size and the unloaded picture collapses. Rule: setup/ARCHITECTURE/public-figures.md, row 3.`
      );
    });

    test("the height cap sits on the image so the caption is not clipped", () => {
      assert.ok(
        rowThreeHolds(read(GUIDE), read(FIGURES_CSS)),
        `${FIGURES_CSS} must cap the image's height and leave the figure uncapped, so its figcaption shows. Rule: ${GUIDE}, row 3.`
      );
    });

    test("a figure that clips its caption is rejected", () => {
      const broken = read(FIGURES_CSS).replace(
        /(figure\.figure-standard\s*\{[^}]*)\}/,
        "$1\n  max-height: var(--figure-standard-height);\n  overflow: hidden;\n}",
      );
      assert.ok(rowThreeHolds(read(GUIDE), read(FIGURES_CSS)));
      assert.ok(!rowThreeHolds(read(GUIDE), broken));
    });

    test("every orientation class frees the tag width, so the height cap cannot stretch", () => {
      const css = read(FIGURES_CSS).replace(/\/\*[\s\S]*?\*\//g, "");
      const freed = css.match(/([^{}]*)\{\s*width:\s*auto;\s*\}/)?.[1] ?? "";
      for (const orientation of ["portrait", "square", "landscape"]) {
        assert.ok(
          freed.includes(`.figure-standard.figure--${orientation} img`),
          `${FIGURES_CSS} keeps the tag width on a ${orientation} picture, so the height cap stretches it. Rule: ${GUIDE}, row 3.`
        );
      }
    });

    test("evidence-detail.js marks a stored size and figure-orientation.js keeps it", () => {
      assert.match(
        read(`${JS_DIR}/evidence-detail.js`),
        /data-stored-size/,
        `${JS_DIR}/evidence-detail.js does not write data-stored-size on the primary picture. Rule: setup/ARCHITECTURE/public-figures.md, row 3.`
      );
      assert.match(
        read(`${JS_DIR}/utils/figure-orientation.js`),
        /hasAttribute\(\s*["']data-stored-size["']\s*\)/,
        `${JS_DIR}/utils/figure-orientation.js does not skip a picture with data-stored-size, so it overwrites the stored size. Rule: setup/ARCHITECTURE/public-figures.md, row 3.`
      );
    });

    test("the evidence primary picture writes no fixed 720 by 480 on its tag", () => {
      const file = `${JS_DIR}/evidence-detail.js`;
      const primary = imgTags(file).filter(({ tag }) => tag.includes('fetchpriority="high"'));
      assert.equal(
        primary.length,
        1,
        `${file} needs one primary <img> with fetchpriority="high". Rule: setup/ARCHITECTURE/public-figures.md, row 3.`
      );
      assert.doesNotMatch(
        primary[0].tag,
        /\s(width="720"|height="480")/,
        `${file}:${primary[0].line} writes a fixed size on the primary picture, not the stored one. Rule: setup/ARCHITECTURE/public-figures.md, row 3.`
      );
    });
  });
}

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { JS_DIR, sourceFiles } = require("./helpers/images");

  // ── Row 6: dynamic figures are numbered ──────────────────────────────────────

  describe(`setup/ARCHITECTURE/public-figures.md row 2: pages that number figures call numberFigures()`, () => {
    // A top-level script that imports numberFigures numbers a figure sequence
    // the document renderer did not number itself.
    const figureRenderers = sourceFiles.filter(
      (file) =>
        path.posix.dirname(file) === JS_DIR && file.endsWith(".js") &&
        /import \{[^}]*\bnumberFigures\b[^}]*\} from/.test(read(file))
    );

    test("finds the scripts that number figures", () => {
      assert.ok(figureRenderers.length > 0, `No script under ${JS_DIR}/ imports numberFigures.`);
    });

    for (const file of figureRenderers) {
      test(`${file} imports and calls numberFigures()`, () => {
        const text = read(file);
        assert.ok(
          /import \{[^}]*\bnumberFigures\b[^}]*\} from/.test(text) && /\bnumberFigures\(/.test(text),
          `${file} renders figures but does not import and call numberFigures(). Figures get no number. Rule: setup/ARCHITECTURE/public-figures.md, row 2.`
        );
      });
    }
  });
}

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/public-figures.md";
  const FILES_PIC = {"rich": "frontend/assets/js/utils/rich-text.js", "guide": "setup/ARCHITECTURE/public-figures.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.rich.includes("const caption = textOf(node.caption);") &&
    t.rich.includes("const credit = textOf(node.credit);") &&
    t.rich.includes("const alt = textOf(node.alt);") &&
    t.guide.includes("the caption is never the alt fallback"));
  describe(`${GUIDE_PIC} rows 4 and 5: figure fields render, caption never the alt fallback`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, rows 4 and 5: figure fields render, caption never the alt fallback.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, rows 4 and 5: figure fields render, caption never the alt fallback.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["rich", "const alt = textOf(node.alt);", "const alt = textOf(node.caption);"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, rows 4 and 5: figure fields render, caption never the alt fallback.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, rows 4 and 5: figure fields render, caption never the alt fallback.`);
      }
    });
  });
}

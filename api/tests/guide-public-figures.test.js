// Guide test for setup/ARCHITECTURE/public-figures.md ("Cross-module behaviour", row 1).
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
const PUBLIC_GRAMMAR = "frontend/assets/js/utils/figure-shortcodes.js";
const ADMIN_PARSER = "admin/assets/js/admin-figure-shortcodes.js";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** The regex source that the public module writes as a string literal, unescaped. */
function publicGrammarSource(text) {
  const m = /const FIGURE_SHORTCODE_SOURCE =\s*'((?:[^'\\]|\\.)*)'/.exec(text);
  return m ? Function(`return '${m[1]}';`)() : null;
}

/** The regex source of the admin's `var FIGURE_RE = /.../g;` literal. */
function adminGrammarSource(text) {
  const m = /var FIGURE_RE = \/(.*)\/g;/.exec(text);
  return m ? m[1] : null;
}

/** Row 1: the admin parser reads the same grammar as the public module. */
function rowOneHolds(publicText, adminText) {
  const pub = publicGrammarSource(publicText);
  const adm = adminGrammarSource(adminText);
  return pub !== null && adm !== null && pub === adm;
}

describe(`${GUIDE} cross-module behaviour: the admin and public [figure] grammars match`, () => {
  test("row 1: admin-figure-shortcodes.js reads the public grammar", () => {
    assert.ok(
      rowOneHolds(read(PUBLIC_GRAMMAR), read(ADMIN_PARSER)),
      `${GUIDE} row 1: ${ADMIN_PARSER} has a [figure] grammar that differs from ${PUBLIC_GRAMMAR}. A picture inserted in the editor is read differently on the public page.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: an admin grammar with one more alignment is rejected", () => {
    const publicText = read(PUBLIC_GRAMMAR);
    const adminText = read(ADMIN_PARSER);
    const broken = adminText.replace("(left|right)", "(left|right|center)");
    assert.ok(rowOneHolds(publicText, adminText));
    assert.ok(!rowOneHolds(publicText, broken), "The check accepted an admin grammar that differs.");
  });
});

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { JS_DIR, imgTags } = require("./helpers/images");

  // ── Row 1: the tag's size reserves the evidence picture's box ────────────────

  describe(`setup/ARCHITECTURE/public-figures.md row 3: figures.css leaves the box to the tag`, () => {
    test(".figure-standard img sets no width and no aspect-ratio", () => {
      const css = read("frontend/assets/css/components/figures.css").replace(/\/\*[\s\S]*?\*\//g, "");
      const rule = css.match(/\.figure-standard img\s*\{([^}]*)\}/);
      assert.ok(rule, `frontend/assets/css/components/figures.css has no ".figure-standard img" rule. Rule: setup/ARCHITECTURE/public-figures.md, row 3.`);
      const banned = rule[1].match(/(^|[\s;])(width|aspect-ratio)\s*:/);
      assert.equal(
        banned,
        null,
        `frontend/assets/css/components/figures.css sets ${banned && banned[2]} on ".figure-standard img". It beats the tag size and the unloaded picture collapses. Rule: setup/ARCHITECTURE/public-figures.md, row 3.`
      );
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

  describe(`setup/ARCHITECTURE/public-figures.md row 2: pages that render figures call numberFigures()`, () => {
    // A top-level script that imports content-markers.js renders [figure] markers.
    const figureRenderers = sourceFiles.filter(
      (file) =>
        path.posix.dirname(file) === JS_DIR && file.endsWith(".js") && /content-markers/.test(read(file))
    );

    test("finds the scripts that render figures", () => {
      assert.ok(figureRenderers.length > 0, `No script under ${JS_DIR}/ imports content-markers.`);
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

// ── Pictures guide rows (plan §2.10) ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/public-figures.md";
  const FILES_PIC = {"pub": "frontend/assets/js/utils/figure-shortcodes.js", "adm": "admin/assets/js/admin-figure-shortcodes.js", "guide": "setup/ARCHITECTURE/public-figures.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.pub.includes('caption="') && /(?<![-\w])alt="/.test(t.pub) && t.pub.includes('credit="') &&
    t.pub.indexOf('caption=') < t.pub.indexOf('alt=') && t.pub.indexOf('alt=') < t.pub.indexOf('credit=') &&
    t.adm.includes('alt') && t.adm.includes('credit') &&
    t.guide.includes("old shortcode without `alt` or `credit` still parses"));
  describe(`${GUIDE_PIC} rows 4 and 5: grammar equality with alt and credit, old shortcodes parse`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, rows 4 and 5: grammar equality with alt and credit, old shortcodes parse.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, rows 4 and 5: grammar equality with alt and credit, old shortcodes parse.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["pub", "alt=\"", "data-alt=\""]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, rows 4 and 5: grammar equality with alt and credit, old shortcodes parse.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, rows 4 and 5: grammar equality with alt and credit, old shortcodes parse.`);
      }
    });
  });
}

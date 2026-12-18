// Guide test for setup/ARCHITECTURE/diagram-gestures.md rows 1 to 3.
//
// This file does not test behaviour. It reads source files as text and
// fails when code breaks a rule that the guide states, in both directions:
// the shared controller must be the one the diagrams call, and no diagram
// may keep a gesture path of its own. Each failure message names the rule,
// the file and line, and the guide.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/diagram-gestures.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Every file below `relDir` whose name ends with `suffix`, as repo-relative paths. */
function filesUnder(relDir, suffix) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tests" || entry.name === "node_modules") continue;
      out.push(...filesUnder(rel, suffix));
    } else if (entry.name.endsWith(suffix)) {
      out.push(rel);
    }
  }
  return out;
}

/** Replace comments with spaces, so line and column positions stay the same. */
function blankComments(text) {
  const blank = (m) => m.replace(/[^\n]/g, " ");
  return text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/\/\/[^\n]*/g, blank);
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// ── Row 1: one gesture path ──────────────────────────────────────────────────

describe(`${GUIDE} row 1: diagrams move only through mountPanZoom`, () => {
  const CALLERS = [
    "frontend/assets/js/timeline/timeline-zoom.js",
    "frontend/assets/js/arbor/arbor-interactions.js",
    "frontend/assets/js/maps/maps-interactions.js",
  ];
  const DIAGRAM_DIRS = [
    "frontend/assets/js/timeline",
    "frontend/assets/js/arbor",
    "frontend/assets/js/maps",
    "frontend/assets/js/cluster-logic",
  ];
  // A drag or wheel listener of a diagram's own, however it is registered.
  const OWN_LISTENER =
    /\b(?:addEventListener|delegate)\s*\([^)]*?["'](mousedown|mouseup|touchstart|touchmove|touchend|wheel)["']/;

  for (const rel of CALLERS) {
    test(`${rel} calls mountPanZoom from diagram-gestures`, () => {
      const code = blankComments(read(rel));
      assert.match(
        code,
        /from\s+["']\.\.\/diagram-gestures\/pan-zoom\.js["']/,
        `${GUIDE} row 1: ${rel} does not import from diagram-gestures/pan-zoom.js.`,
      );
      assert.match(
        code,
        /\bmountPanZoom\s*\(/,
        `${GUIDE} row 1: ${rel} does not call mountPanZoom().`,
      );
    });
  }

  for (const dir of DIAGRAM_DIRS) {
    for (const rel of filesUnder(dir, ".js")) {
      test(`${rel} adds no drag or wheel listener of its own`, () => {
        const code = blankComments(read(rel));
        const m = OWN_LISTENER.exec(code);
        assert.equal(
          m,
          null,
          `${GUIDE} row 1: ${rel}:${m ? lineOf(code, m.index) : 0} registers a "${m ? m[1] : ""}" listener. ` +
            `Drag, pinch and wheel belong to diagram-gestures/pan-zoom.js.`,
        );
        assert.doesNotMatch(
          code,
          /from\s+["'][^"']*diagram-gestures\/pan-zoom-math\.js["']/,
          `${GUIDE} row 1: ${rel} imports the gesture maths directly. Call mountPanZoom instead.`,
        );
      });
    }
  }
});

// ── Row 2: the viewport box takes the gesture ────────────────────────────────

describe(`${GUIDE} row 2: .diagram-viewport keeps touch-action and overflow`, () => {
  const CSS = "frontend/assets/css/components/diagram-viewport.css";

  test("the .diagram-viewport rule sets touch-action: none and overflow: clip", () => {
    const css = blankComments(read(CSS));
    const block = /\.diagram-viewport\s*\{([^}]*)\}/.exec(css);
    assert.ok(block, `${GUIDE} row 2: ${CSS} has no .diagram-viewport rule.`);
    assert.match(
      block[1],
      /touch-action:\s*none\s*;/,
      `${GUIDE} row 2: .diagram-viewport in ${CSS} does not set touch-action: none. The browser would take the gesture.`,
    );
    assert.match(
      block[1],
      /overflow:\s*clip\s*;/,
      `${GUIDE} row 2: .diagram-viewport in ${CSS} does not set overflow: clip. The browser would scroll the box to a focused item.`,
    );
  });

  test("no diagram stylesheet takes the gesture back", () => {
    const sheets = [
      ...filesUnder("frontend/assets/css/pages/timeline", ".css"),
      "frontend/assets/css/pages/timeline.css",
      "frontend/assets/css/pages/arbor.css",
      ...filesUnder("frontend/assets/css/pages/maps", ".css"),
      "frontend/assets/css/pages/maps.css",
    ];
    for (const rel of sheets) {
      const css = blankComments(read(rel));
      assert.doesNotMatch(
        css,
        /touch-action\s*:/,
        `${GUIDE} row 2: ${rel} sets touch-action. It belongs to diagram-viewport.css alone.`,
      );
    }
  });
});

// ── Row 3: every diagram page links the sheet and carries the class ─────────

describe(`${GUIDE} row 3: diagram pages link diagram-viewport.css`, () => {
  const PAGES = [
    ...filesUnder("frontend/evidence/timeline", ".html").map((rel) => ({
      rel,
      box: /class="timeline-container diagram-viewport" id="timeline-container"/,
    })),
    {
      rel: "frontend/evidence/arbor.html",
      box: /class="arbor-canvas diagram-viewport" id="arbor-canvas"/,
    },
    ...filesUnder("frontend/evidence/maps", ".html")
      .filter((rel) => read(rel).includes('id="map-viewport"'))
      .map((rel) => ({
        rel,
        box: /class="map-viewport diagram-viewport" id="map-viewport"/,
      })),
  ];

  test("there are 9 timeline pages, the arbor page and 11 map detail pages", () => {
    assert.equal(
      PAGES.length,
      21,
      `${GUIDE} row 3: found ${PAGES.length} diagram pages, not 21. Update this test and the guide together.`,
    );
  });

  for (const { rel, box } of PAGES) {
    test(`${rel} links the sheet and carries the class`, () => {
      const html = read(rel);
      assert.match(
        html,
        /<link rel="stylesheet" href="\/assets\/css\/components\/diagram-viewport\.css" \/>/,
        `${GUIDE} row 3: ${rel} does not link diagram-viewport.css.`,
      );
      assert.match(
        html,
        box,
        `${GUIDE} row 3: ${rel} does not carry the diagram-viewport class on its diagram box.`,
      );
    });
  }

  test("no other page links the sheet", () => {
    const linked = filesUnder("frontend/evidence", ".html").filter((rel) =>
      read(rel).includes("diagram-viewport.css"),
    );
    assert.deepEqual(
      linked.sort(),
      PAGES.map(({ rel }) => rel).sort(),
      `${GUIDE} row 3: the pages linking diagram-viewport.css are not the 21 diagram pages.`,
    );
  });
});

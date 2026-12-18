// Guide test for setup/ARCHITECTURE/timeline.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names
// the rule, the file and line, and the guide. Each exception has a one-line
// reason, and a stale exception fails the test.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/timeline.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

function exists(relPath) {
  return fs.existsSync(path.join(REPO, relPath));
}

/** Every file below `relDir` whose name ends with `.js`, as repo-relative paths. */
function jsFilesUnder(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tests" || entry.name === "node_modules") continue;
      out.push(...jsFilesUnder(rel));
    } else if (entry.name.endsWith(".js")) {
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

/** Replace the inside of string literals with spaces, so text in a message is not read as code. */
function blankStrings(text) {
  const blank = (m) => m.replace(/[^\n]/g, " ");
  return text.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, blank);
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// ── Row 1: both timelines place labels with one module ───────────────────────

describe(`${GUIDE} row 1: labels are placed by cluster-label-layout.js`, () => {
  const LAYOUT = "frontend/assets/js/cluster-logic/cluster-label-layout.js";
  const CALLERS = [
    "frontend/assets/js/timeline/timeline-render.js",
    "admin/assets/js/admin-timeline/timeline-events.js",
  ];

  for (const rel of CALLERS) {
    test(`${rel} calls layoutLabelsBesideNodes and computeLeaderLine`, () => {
      const code = blankComments(read(rel));
      for (const name of ["layoutLabelsBesideNodes", "computeLeaderLine"]) {
        // A call site, not a bare name: an import or a mention would pass a name search.
        assert.match(
          code,
          new RegExp(`\\b${name}\\s*\\(`),
          `${GUIDE} row 1: ${rel} does not call ${name}() from ${LAYOUT}. Both timelines must place labels with it.`,
        );
      }
    });
  }

  test("the layout module is pure: it uses no document or window", () => {
    const code = blankStrings(blankComments(read(LAYOUT)));
    const m = /\b(document|window)\b/.exec(code);
    assert.equal(
      m,
      null,
      `${GUIDE} row 1: ${LAYOUT}:${m ? lineOf(code, m.index) : 0} uses ${m && m[1]}. The layout takes numbers in and returns numbers.`,
    );
  });
});

// ── Row 2: the admin shim equals the frontend geometry ───────────────────────

describe(`${GUIDE} row 2: admin geometry equals frontend geometry`, () => {
  const FRONTEND = "frontend/assets/js/timeline/timeline-geometry.js";
  const ADMIN = "admin/assets/js/admin-timeline/timeline-geometry.js";

  function numberAfter(relPath, pattern) {
    const m = pattern.exec(blankComments(read(relPath)));
    assert.ok(m, `${GUIDE} row 2: ${relPath} has no value matching ${pattern}.`);
    return Number(m[1]);
  }

  test("BASE_PX_PER_PERIOD agrees", () => {
    assert.equal(
      numberAfter(ADMIN, /BASE_PX_PER_PERIOD:\s*(\d+)/),
      numberAfter(FRONTEND, /export const BASE_PX_PER_PERIOD\s*=\s*(\d+)/),
      `${GUIDE} row 2: ${ADMIN} BASE_PX_PER_PERIOD differs from ${FRONTEND}.`,
    );
  });

  test("no other timeline file declares its own BASE_PX_PER_PERIOD", () => {
    const COPY = /\b(?:const|let|var)\s+\w*BASE_PX\w*\s*=\s*\d/;
    const files = [
      ...jsFilesUnder("frontend/assets/js/timeline"),
      ...jsFilesUnder("frontend/assets/js/cluster-logic"),
    ].filter((rel) => rel !== FRONTEND);
    for (const rel of files) {
      const code = blankComments(read(rel));
      const m = COPY.exec(code);
      assert.equal(
        m,
        null,
        `${GUIDE} row 2: ${rel}:${m ? lineOf(code, m.index) : 0} declares its own pixel copy of BASE_PX_PER_PERIOD. ` +
          `Import it from ${FRONTEND}.`,
      );
    }
  });

  test("the API clamps stored offsets to the canonical limits", () => {
    const OFFSETS = "frontend/assets/js/cluster-logic/timeline-offsets.js";
    const model = blankComments(read("api/models/evidence.model.js"));
    for (const axis of ["x", "y"]) {
      const upper = axis.toUpperCase();
      const m = new RegExp(
        `Math\\.max\\(\\s*(-?[\\d.]+)\\s*,\\s*Math\\.min\\(\\s*([\\d.]+)\\s*,\\s*row\\.timeline_offset_${axis}`,
      ).exec(model);
      assert.ok(m, `${GUIDE} row 2: api/models/evidence.model.js has no clamp for timeline_offset_${axis}.`);
      const limit = numberAfter(OFFSETS, new RegExp(`export const OFFSET_LIMIT_${upper}\\s*=\\s*([\\d.]+)`));
      assert.equal(
        [Number(m[1]), Number(m[2])].join(","),
        [-limit, limit].join(","),
        `${GUIDE} row 2: the API clamp for timeline_offset_${axis} differs from OFFSET_LIMIT_${upper} in ${OFFSETS}.`,
      );
    }
  });

  test("the admin axis is as tall as the public dot field", () => {
    const axis = blankComments(read("admin/assets/js/admin-timeline/timeline-axis.js"));
    assert.match(
      axis,
      /style\.minHeight\s*=\s*CANVAS_HEIGHT_PX/,
      `${GUIDE} row 2: admin/assets/js/admin-timeline/timeline-axis.js must size the axis with CANVAS_HEIGHT_PX, ` +
        "so a dot at a given percentage sits at the same pixel height as on the public page.",
    );
  });

  test("CANVAS_HEIGHT_PX equals TIMELINE_CANVAS_HEIGHT_PX", () => {
    assert.equal(
      numberAfter(ADMIN, /CANVAS_HEIGHT_PX:\s*(\d+)/),
      numberAfter(FRONTEND, /export const TIMELINE_CANVAS_HEIGHT_PX\s*=\s*(\d+)/),
      `${GUIDE} row 2: ${ADMIN} CANVAS_HEIGHT_PX differs from ${FRONTEND}.`,
    );
  });
});

// ── Row 3: no bare canvas-height literal ─────────────────────────────────────

// Files that convert offsets. They must read the geometry constant.
const OFFSET_FILES = [
  "frontend/assets/js/timeline/timeline-render.js",
  "admin/assets/js/admin-timeline/timeline-events.js",
  "admin/assets/js/admin-timeline/timeline-node-drag.js",
];

// File -> reason, for a file that may hold a bare 280.
const BARE_280_EXCEPTIONS = {};

describe(`${GUIDE} row 3: offset code uses the geometry constants`, () => {
  test("every exception names a file that exists", () => {
    for (const rel of Object.keys(BARE_280_EXCEPTIONS)) {
      assert.ok(exists(rel), `BARE_280_EXCEPTIONS lists ${rel}, but it does not exist. Remove it.`);
    }
  });

  for (const rel of OFFSET_FILES) {
    test(`${rel} does not repeat the top-percentage formula`, () => {
      const code = blankComments(read(rel));
      const m = /\b50\s*\+\s*[\w.]+\s*\/\s*2\b/.exec(code);
      assert.equal(
        m,
        null,
        `${GUIDE} row 3: ${rel}:${m ? lineOf(code, m.index) : 0} repeats "50 + y / 2". ` +
          `Call crossAxisToTopPercent() from frontend/assets/js/cluster-logic/timeline-offsets.js.`,
      );
    });

    test(`${rel} does not repeat the inverse top-percentage formula`, () => {
      const code = blankComments(read(rel));
      const m = /\(\s*[\w.]+\s*-\s*50\s*\)\s*\*\s*2\b/.exec(code);
      assert.equal(
        m,
        null,
        `${GUIDE} row 3: ${rel}:${m ? lineOf(code, m.index) : 0} repeats "(top - 50) * 2". ` +
          `Call topPercentToCrossAxis() from frontend/assets/js/cluster-logic/timeline-offsets.js.`,
      );
    });

    test(`${rel} does not repeat the vertical left formula`, () => {
      const code = blankComments(read(rel));
      const m = /calc\(\s*50%\s*\+\s*\$\{[^}]*\/\s*2\s*\}\s*px/.exec(code);
      assert.equal(
        m,
        null,
        `${GUIDE} row 3: ${rel}:${m ? lineOf(code, m.index) : 0} halves an offset inline inside calc(50% + ...px). ` +
          `Call crossAxisToVerticalLeftPx() from frontend/assets/js/cluster-logic/timeline-offsets.js.`,
      );
    });

    test(`${rel} has no bare 280`, () => {
      assert.ok(exists(rel), `${GUIDE} row 3: ${rel} does not exist. Update OFFSET_FILES.`);
      if (BARE_280_EXCEPTIONS[rel]) return;
      const code = blankComments(read(rel));
      const m = /(?<![\w.])280(?![\w.])/.exec(code);
      assert.equal(
        m,
        null,
        `${GUIDE} row 3: ${rel}:${m ? lineOf(code, m.index) : 0} holds a bare 280. ` +
          `Use TIMELINE_CANVAS_HEIGHT_PX (frontend) or AdminTimelineGeometry.CANVAS_HEIGHT_PX (admin).`,
      );
    });
  }
});

// ── Row 4: the era heading band matches in the editor and on the public page ──

describe(`${GUIDE} row 4: era heading band tokens and lanes agree`, () => {
  const FRONTEND_TOKENS = "frontend/assets/css/base/variables.css";
  const ADMIN_TOKENS = "admin/assets/css/admin-diagrams/timeline-tokens.css";
  const TOKENS = [
    "--timeline-heading-font-size",
    "--timeline-heading-lane-height",
    "--timeline-heading-bar-height",
    "--timeline-heading-band-height",
  ];

  function tokenValue(relPath, token) {
    const m = new RegExp(`${token}:\\s*([^;]+);`).exec(blankComments(read(relPath)));
    assert.ok(m, `${GUIDE} row 4: ${relPath} does not define ${token}.`);
    return m[1].trim();
  }

  for (const token of TOKENS) {
    test(`${token} is the same in both token files`, () => {
      assert.equal(
        tokenValue(ADMIN_TOKENS, token),
        tokenValue(FRONTEND_TOKENS, token),
        `${GUIDE} row 4: ${token} differs between ${FRONTEND_TOKENS} and ${ADMIN_TOKENS}.`,
      );
    });
  }

  test("both heading stylesheets stack as many lanes as ERA_BAND_LANES", () => {
    const placement = blankComments(
      read("frontend/assets/js/timeline/timeline-era-heading-placement.js"),
    );
    const lanes = Number(/export const ERA_BAND_LANES\s*=\s*(\d+)/.exec(placement)[1]);
    for (const rel of [
      "frontend/assets/css/components/timeline-era-headings.css",
      "admin/assets/css/admin-diagrams/timeline-era-headings.css",
    ]) {
      const css = blankComments(read(rel));
      const m = /(\d+)\s*\*\s*var\(--timeline-heading-lane-height\)/.exec(css);
      assert.ok(m, `${GUIDE} row 4: ${rel} has no "N * var(--timeline-heading-lane-height)" lane count.`);
      assert.equal(
        Number(m[1]),
        lanes,
        `${GUIDE} row 4: ${rel} stacks ${m[1]} lanes, but ERA_BAND_LANES is ${lanes}.`,
      );
    }
  });
});

// ── Row 5: zoom stacks are public only, and the spacing matches the CSS ──────

describe(`${GUIDE} row 5: zoom stacks`, () => {
  const STACKS = "frontend/assets/js/cluster-logic/timeline-zoom-stacks.js";

  test("the stacks module is pure: it uses no document or window", () => {
    const code = blankStrings(blankComments(read(STACKS)));
    const m = /\b(document|window)\b/.exec(code);
    assert.equal(
      m,
      null,
      `${GUIDE} row 5: ${STACKS}:${m ? lineOf(code, m.index) : 0} uses ${m && m[1]}. The module takes numbers in and returns numbers.`,
    );
  });

  test("no admin file uses the stacks: the editor always shows exact positions", () => {
    for (const rel of jsFilesUnder("admin/assets/js")) {
      const code = blankComments(read(rel));
      assert.doesNotMatch(
        code,
        /timeline-zoom-stacks|computeZoomStacks/,
        `${GUIDE} row 5: ${rel} uses the zoom stacks. An admin must drag exact dots, so only the public timeline stacks.`,
      );
    }
  });

  test("STACK_SPACING_PX equals --timeline-stack-spacing", () => {
    const px = Number(
      /export const STACK_SPACING_PX\s*=\s*(\d+)/.exec(blankComments(read(STACKS)))[1],
    );
    const css = /--timeline-stack-spacing:\s*([\d.]+)rem/.exec(
      blankComments(read("frontend/assets/css/base/variables.css")),
    );
    assert.ok(css, `${GUIDE} row 5: --timeline-stack-spacing is missing in variables.css.`);
    assert.equal(
      Number(css[1]) * 16,
      px,
      `${GUIDE} row 5: --timeline-stack-spacing (${css[1]}rem) differs from STACK_SPACING_PX (${px}px) in ${STACKS}.`,
    );
  });
});

// ── Row 6: the era-page snapshot carries both offsets ───────────────────────

describe(`${GUIDE} row 6: the era-page snapshot carries the offsets`, () => {
  const MODEL = "api/models/timeline.model.js";
  const EMBED = "api/scripts/embed-initial-data.js";

  test("queryTimelineForEra takes its rows from getTimelineNodes, which selects both offset columns", () => {
    const code = read(EMBED);
    const at = code.indexOf("function queryTimelineForEra");
    assert.ok(at >= 0, `${GUIDE} row 6: ${EMBED} has no queryTimelineForEra.`);
    assert.match(
      code.slice(at, at + 200),
      /return getTimelineNodes\(/,
      `${GUIDE} row 6: ${EMBED}:${lineOf(code, at)} does not return getTimelineNodes.`,
    );
    const model = blankComments(read(MODEL));
    const node = /const NODE_COLUMNS\s*=\s*"([^"]+)"/.exec(model);
    assert.ok(node, `${GUIDE} row 6: ${MODEL} has no NODE_COLUMNS string.`);
    for (const col of ["timeline_offset_x", "timeline_offset_y"]) {
      assert.match(
        node[1],
        new RegExp(`\\b${col}\\b`),
        `${GUIDE} row 6: ${MODEL}:${lineOf(model, node.index)} leaves ${col} out of NODE_COLUMNS.`,
      );
    }
  });
});

// ── Row 17: the lean route and the era snapshot select the same columns ──────

describe(`${GUIDE} row 17: one column list for the lean route and the snapshot`, () => {
  const MODEL = "api/models/timeline.model.js";
  const EMBED = "api/scripts/embed-initial-data.js";
  const ROUTE = "api/routes/timeline.js";
  const RENDER = "frontend/assets/js/timeline/timeline-render.js";

  const columns =(list) => list.split(",").map((col) => col.trim()).filter(Boolean);

  function nodeColumns() {
    const code = blankComments(read(MODEL));
    const m = /const NODE_COLUMNS\s*=\s*"([^"]+)"/.exec(code);
    assert.ok(m, `${GUIDE} row 17: ${MODEL} has no NODE_COLUMNS string.`);
    return { line: lineOf(code, m.index), list: columns(m[1]) };
  }

  test("queryTimelineForEra and GET /timeline/nodes both call getTimelineNodes", () => {
    const embed = read(EMBED);
    const at = embed.indexOf("function queryTimelineForEra");
    assert.ok(at >= 0, `${GUIDE} row 17: ${EMBED} has no queryTimelineForEra.`);
    assert.match(
      embed,
      /const \{ getTimelineNodes \} = require\("\.\.\/models\/timeline\.model"\)/,
      `${GUIDE} row 17: ${EMBED} does not take getTimelineNodes from ${MODEL}.`,
    );
    assert.match(
      embed.slice(at, at + 200),
      /return getTimelineNodes\(/,
      `${GUIDE} row 17: ${EMBED}:${lineOf(embed, at)} does not return getTimelineNodes.`,
    );
    assert.match(
      read(ROUTE),
      /getTimelineNodes\(\{ timeline_era: req\.query\.timeline_era \}\)/,
      `${GUIDE} row 17: ${ROUTE} does not serve GET /timeline/nodes through getTimelineNodes.`,
    );
  });

  test("the renderer reads only fields that both lists send", () => {
    const code = blankComments(read(RENDER));
    const reads = [...code.matchAll(/\bevent\.(\w+)/g)];
    assert.ok(reads.length > 0, `${GUIDE} row 17: found no event field read in ${RENDER}.`);
    const sent = new Set(nodeColumns().list);
    for (const m of reads) {
      assert.ok(
        sent.has(m[1]),
        `${GUIDE} row 17: ${RENDER}:${lineOf(code, m.index)} reads event.${m[1]}, which NODE_COLUMNS does not send.`,
      );
    }
  });
});

// ── Row 18: the public page reads only the lean route ────────────────────────

describe(`${GUIDE} row 18: the public page reads only the lean route`, () => {
  const DIR = "frontend/assets/js";
  const API = "frontend/assets/js/api.js";

  test("api.js requests the lean route and a timeline script imports it", () => {
    assert.match(
      blankComments(read(API)),
      /export async function getTimelineNodes[\s\S]*?request\(`\/timeline\/nodes/,
      `${GUIDE} row 18: ${API} has no getTimelineNodes that requests /timeline/nodes.`,
    );
    assert.match(
      blankComments(read("frontend/assets/js/timeline/timeline-data.js")),
      /import\s*\{[^}]*\bgetTimelineNodes\b[^}]*\}/,
      `${GUIDE} row 18: frontend/assets/js/timeline/timeline-data.js does not import getTimelineNodes.`,
    );
  });

  test("no frontend script imports getTimeline or requests the full route", () => {
    const files = jsFilesUnder(DIR);
    assert.ok(files.includes(API), `${GUIDE} row 18: the scan of ${DIR} did not reach ${API}.`);
    const BANNED = /\bgetTimeline\b|["'`](?:\/api)?\/timeline(?!\/nodes)(?=["'`/?$])/;
    for (const rel of files) {
      const code = blankComments(read(rel));
      const m = BANNED.exec(code);
      assert.equal(
        m,
        null,
        `${GUIDE} row 18: ${rel}:${m ? lineOf(code, m.index) : 0} uses ${m && m[0]}. ` +
          "The public page gets events only through getTimelineNodes.",
      );
    }
  });
});

// ── Row 7: admin era dividers sit at slot edges, and the spine is in the world ──

describe(`${GUIDE} row 7: era dividers and spine in the editor`, () => {
  const AXIS = "admin/assets/js/admin-timeline/timeline-axis.js";
  const CANVAS_CSS = "admin/assets/css/admin-diagrams/timeline-canvas.css";

  test("eraStartX returns a slot edge, not a slot centre", () => {
    const code = blankComments(read(AXIS));
    const m = /Axis\.eraStartX\s*=\s*function[\s\S]*?\n\};/.exec(code);
    assert.ok(m, `${GUIDE} row 7: ${AXIS} has no Axis.eraStartX.`);
    assert.doesNotMatch(
      m[0],
      /periodToX/,
      `${GUIDE} row 7: ${AXIS}:${lineOf(code, m.index)} eraStartX calls periodToX, which returns the slot centre. A divider must sit at the slot edge, like the era bars and the public era markers.`,
    );
  });

  test("the editor canvas draws no spine of its own", () => {
    const css = blankComments(read(CANVAS_CSS));
    const m = /\.admin-timeline-canvas\s*::after/.exec(css);
    assert.equal(
      m,
      null,
      `${GUIDE} row 7: ${CANVAS_CSS}:${m ? lineOf(css, m.index) : 0} draws a spine on the canvas. It does not move with the zoom. The axis line inside .admin-timeline-world is the only spine.`,
    );
  });
});

// ── Row 8: script and stylesheet agree on the mobile breakpoint ──────────────

describe(`${GUIDE} row 8: the mobile breakpoint is one value`, () => {
  const QUERY_FILES = [
    "frontend/assets/js/timeline/timeline-render.js",
    "frontend/assets/js/timeline/timeline-zoom.js",
    "frontend/assets/js/timeline/timeline-nav.js",
  ];
  const CSS_FILES = [
    "frontend/assets/css/pages/timeline.css",
    "frontend/assets/css/pages/timeline/timeline-dots.css",
    "frontend/assets/css/pages/timeline/timeline-labels.css",
    "frontend/assets/css/pages/timeline/timeline-detail-panel.css",
  ];

  function mobileQuery(rel) {
    const m = /const MOBILE_QUERY\s*=\s*"([^"]+)"/.exec(blankComments(read(rel)));
    assert.ok(m, `${GUIDE} row 8: ${rel} has no MOBILE_QUERY constant.`);
    return m[1];
  }

  function mobileMaxWidth(rel) {
    const m = /^\(max-width:\s*(\d+)px\)$/.exec(mobileQuery(rel));
    assert.ok(m, `${GUIDE} row 8: MOBILE_QUERY in ${rel} is not a "(max-width: Npx)" query.`);
    return Number(m[1]);
  }

  test("every MOBILE_QUERY is the same string", () => {
    const first = mobileQuery(QUERY_FILES[0]);
    for (const rel of QUERY_FILES.slice(1)) {
      assert.equal(
        mobileQuery(rel),
        first,
        `${GUIDE} row 8: MOBILE_QUERY in ${rel} differs from the one in ${QUERY_FILES[0]}. The page would build one layout in one module and another in the next.`,
      );
    }
  });

  for (const rel of CSS_FILES) {
    test(`${rel} uses the breakpoint of MOBILE_QUERY`, () => {
      const breakpoint = mobileMaxWidth(QUERY_FILES[0]);
      const css = blankComments(read(rel));
      const queries = [...css.matchAll(/@media\s*\(\s*(max|min)-width:\s*(\d+)px\s*\)/g)];
      assert.ok(
        queries.some((m) => m[1] === "max"),
        `${GUIDE} row 8: ${rel} has no max-width media query, so it no longer styles the layout that MOBILE_QUERY selects.`,
      );
      for (const m of queries) {
        const expected = m[1] === "max" ? breakpoint : breakpoint + 1;
        assert.equal(
          Number(m[2]),
          expected,
          `${GUIDE} row 8: ${rel}:${lineOf(css, m.index)} has a ${m[1]}-width media query of ${m[2]}px, but MOBILE_QUERY in ${QUERY_FILES[0]} needs ${expected}px.`,
        );
      }
    });
  }
});

// ── Row 9: every copy of the period list is the same list ────────────────────

describe(`${GUIDE} row 9: the period list is identical everywhere`, () => {
  const quoted = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);

  /** The text from the first match of `start` up to the first `end` after it. */
  function sliceBetween(rel, start, end) {
    const text = blankComments(read(rel));
    const m = start.exec(text);
    assert.ok(m, `${GUIDE} row 9: ${rel} has no match for ${start}.`);
    const stop = text.indexOf(end, m.index);
    assert.ok(stop > m.index, `${GUIDE} row 9: ${rel} has no "${end}" after ${start}.`);
    return text.slice(m.index, stop);
  }

  const SCHEMA = "database/schema.sql";
  const LISTS = {
    [SCHEMA]: () =>
      quoted(sliceBetween(SCHEMA, /timeline_period\s+TEXT CHECK/, "))"), /'([A-Za-z]+)'/g),
    "frontend/assets/js/timeline/timeline-data.js": () =>
      quoted(
        sliceBetween("frontend/assets/js/timeline/timeline-data.js", /export const TIMELINE_PERIODS\s*=\s*\[/, "]"),
        /"([A-Za-z]+)"/g,
      ),
    "admin/assets/js/admin-timeline/timeline-geometry.js": () =>
      quoted(
        sliceBetween("admin/assets/js/admin-timeline/timeline-geometry.js", /TIMELINE_PERIODS:\s*\[/, "]"),
        /"([A-Za-z]+)"/g,
      ),
    "api/models/timeline.model.js": () =>
      quoted(
        sliceBetween("api/models/timeline.model.js", /const PERIOD_ORDER\s*=\s*\[/, "]"),
        /"([A-Za-z]+)"/g,
      ),
    "admin/assets/js/admin-timeline-taxonomy.js": () =>
      quoted(
        sliceBetween("admin/assets/js/admin-timeline-taxonomy.js", /var PERIODS_BY_ERA\s*=\s*\{/, "};"),
        /value:\s*"([A-Za-z]+)"/g,
      ),
  };

  for (const rel of Object.keys(LISTS)) {
    test(`${rel} holds the schema period list, in the same order`, () => {
      const expected = LISTS[SCHEMA]();
      assert.ok(expected.length > 0, `${GUIDE} row 9: found no periods in the CHECK list of ${SCHEMA}.`);
      const actual = LISTS[rel]();
      assert.deepEqual(
        actual,
        expected,
        `${GUIDE} row 9: the period list in ${rel} differs from the timeline_period CHECK in ${SCHEMA}. ` +
          "Every list must hold the same periods in the same order.",
      );
    });
  }
});

// ── Row 10: the era pages share one markup ───────────────────────────────────

describe(`${GUIDE} row 10: the pages in frontend/evidence/timeline/ share identical markup`, () => {
  const DIR = "frontend/evidence/timeline";

  /**
   * The page with its per-era parts removed and whitespace normalised. The
   * snapshot script is written at deploy time by embed-initial-data.js.
   */
  function sharedMarkup(html) {
    return html
      .replace(/<title>[\s\S]*?<\/title>/, "")
      .replace(/<meta\s+name="description"[^>]*>/, "")
      .replace(/<link\s+rel="canonical"[^>]*>/, "")
      .replace(/<body[^>]*>/, "<body>")
      .replace(/<h1>[\s\S]*?<\/h1>/, "<h1></h1>")
      .replace(/<h2>[\s\S]*?<\/h2>/, "<h2></h2>")
      .replace(/<p class="timeline-description">[\s\S]*?<\/p>/, '<p class="timeline-description"></p>')
      .replace(/<script type="application\/json" id="timeline-data">[\s\S]*?<\/script>/, "")
      .replace(/<button class="filter-chip active"/, '<button class="filter-chip"')
      .replace(/\s+/g, " ")
      .replace(/> /g, ">")
      .replace(/ </g, "<");
  }

  const pages = fs
    .readdirSync(path.join(REPO, DIR))
    .filter((name) => name.endsWith(".html"))
    .map((name) => `${DIR}/${name}`);

  test("the folder holds the index and the eight era pages", () => {
    assert.equal(pages.length, 9, `${GUIDE} row 10: expected 9 pages in ${DIR}, found ${pages.length}.`);
  });

  const reference = `${DIR}/index.html`;
  for (const rel of pages.filter((p) => p !== reference)) {
    test(`${rel} matches ${reference} outside its per-era parts`, () => {
      const expected = sharedMarkup(read(reference));
      const actual = sharedMarkup(read(rel));
      let i = 0;
      while (i < expected.length && expected[i] === actual[i]) i++;
      assert.equal(
        actual,
        expected,
        `${GUIDE} row 10: ${rel} differs from ${reference} near "${actual.slice(Math.max(0, i - 40), i + 60)}". ` +
          "Change shared markup in every page. Only the title, description, data-initial-era, h1, h2, intro and snapshot differ.",
      );
    });
  }
});

// ── Row 11: the admin timeline stylesheet styles only its own page ───────────

describe(`${GUIDE} row 11: timeline-canvas.css has no bare html, body or main selector`, () => {
  const CSS = "admin/assets/css/admin-diagrams/timeline-canvas.css";
  const PAGE_CLASS = ".admin-diagram-page";

  test("every html, body or main selector is scoped to the page class", () => {
    const css = blankComments(read(CSS));
    const rules = [...css.matchAll(/([^{}]+)\{/g)];
    assert.ok(rules.length > 0, `${GUIDE} row 11: found no rules in ${CSS}.`);
    for (const rule of rules) {
      for (const selector of rule[1].split(",").map((s) => s.trim())) {
        const hasElement = /(^|[\s>+~(])(html|body|main)(?![\w-])/.test(selector);
        if (!hasElement) continue;
        assert.ok(
          selector.includes(PAGE_CLASS),
          `${GUIDE} row 11: ${CSS} line ${lineOf(css, rule.index)} has the selector "${selector}", which styles every admin page ` +
            `(admin.css imports this file on all of them). Scope it to ${PAGE_CLASS}.`,
        );
      }
    }
  });

  for (const page of ["admin/diagrams/timeline.html", "admin/diagrams/maps.html", "admin/diagrams/arbor.html"]) {
    test(`${page} sets the page class on <body>`, () => {
      assert.match(
        read(page),
        /<body[^>]*class="[^"]*\badmin-diagram-page\b/,
        `${GUIDE} row 11: ${page} has no ${PAGE_CLASS} on <body>, so it loses the full-height flex shell.`,
      );
    });
  }
});

// ── Row 12: the admin editors convert an era key in one place ────────────────

describe(`${GUIDE} row 12: the era-to-class conversion is only in admin-era-utils.js`, () => {
  const UTILS = "admin/assets/js/admin-era-utils.js";
  const USERS = [
    "admin/assets/js/admin-timeline/timeline-events.js",
    "admin/assets/js/admin-timeline/timeline-era-filter.js",
    "admin/assets/js/admin-maps/maps-pins.js",
    "admin/assets/js/admin-maps/maps-holding-pen.js",
  ];

  for (const rel of USERS) {
    test(`${rel} calls AdminEraUtils.eraToKebab and holds no copy of the conversion`, () => {
      const code = blankComments(read(rel));
      const copy = /replace\(\s*\/\(\[a-z\]\)\(\[A-Z\]\)\/g,\s*"\$1-\$2"/.exec(code);
      assert.ok(
        !copy,
        `${GUIDE} row 12: ${rel} line ${copy ? lineOf(code, copy.index) : 0} converts an era key itself. Call AdminEraUtils.eraToKebab from ${UTILS}.`,
      );
      assert.match(
        code,
        /AdminEraUtils\.eraToKebab\(/,
        `${GUIDE} row 12: ${rel} does not call AdminEraUtils.eraToKebab from ${UTILS}.`,
      );
    });
  }

  for (const page of ["admin/diagrams/timeline.html", "admin/diagrams/maps.html"]) {
    test(`${page} loads admin-era-utils.js before the scripts that use it`, () => {
      const html = read(page);
      const utilsAt = html.indexOf("admin-era-utils.js");
      assert.ok(utilsAt >= 0, `${GUIDE} row 12: ${page} does not load ${UTILS}.`);
      for (const user of USERS.filter((rel) => html.includes(path.posix.basename(rel)))) {
        const userAt = html.indexOf(path.posix.basename(user));
        assert.ok(utilsAt < userAt, `${GUIDE} row 12: ${page} loads ${user} before ${UTILS}.`);
      }
    });
  }
});

// ── Row 13: sizes that CSS and JS both hold ──────────────────────────────────

describe(`${GUIDE} row 13: timeline size tokens equal their JS constants`, () => {
  const FRONTEND_TOKENS = "frontend/assets/css/base/variables.css";
  const PAIRS = [
    { token: "--timeline-dot-size", file: "frontend/assets/js/timeline/timeline-render.js", constant: "DOT_BOX_PX" },
    { token: "--timeline-dot-size", file: "frontend/assets/js/timeline/timeline-era-heading-placement.js", constant: "DOT_SIZE" },
    { token: "--timeline-canvas-height", file: "frontend/assets/js/timeline/timeline-geometry.js", constant: "TIMELINE_CANVAS_HEIGHT_PX" },
    { token: "--timeline-container-min-height", file: "frontend/assets/js/timeline/timeline-render.js", constant: "CONTAINER_MIN_HEIGHT" },
  ];

  for (const { token, file, constant } of PAIRS) {
    test(`${token} equals ${constant} in ${file}`, () => {
      const css = new RegExp(`${token}:\\s*(\\d+)px;`).exec(blankComments(read(FRONTEND_TOKENS)));
      assert.ok(css, `${GUIDE} row 13: ${FRONTEND_TOKENS} has no pixel value for ${token}.`);
      const js = new RegExp(`const ${constant}\\s*=\\s*(\\d+)`).exec(blankComments(read(file)));
      assert.ok(js, `${GUIDE} row 13: ${file} has no numeric const ${constant}.`);
      assert.equal(
        Number(css[1]),
        Number(js[1]),
        `${GUIDE} row 13: ${token} is ${css[1]}px but ${constant} in ${file} is ${js[1]}.`,
      );
    });
  }
});

// ── Row 14: tokens that both token files hold ────────────────────────────────

describe(`${GUIDE} row 14: shared timeline tokens are equal on both pages`, () => {
  const FRONTEND_TOKENS = "frontend/assets/css/base/variables.css";
  const ADMIN_TOKENS = "admin/assets/css/admin-diagrams/timeline-tokens.css";
  const TOKENS = [
    "--timeline-dot-size",
    "--timeline-label-max-width",
    "--timeline-grid-size",
    "--timeline-rule-width",
    "--tracking-caps",
    "--opacity-muted",
  ];

  function tokenValue(relPath, token) {
    const m = new RegExp(`${token}:\\s*([^;]+);`).exec(blankComments(read(relPath)));
    assert.ok(m, `${GUIDE} row 14: ${relPath} does not define ${token}.`);
    return m[1].trim();
  }

  for (const token of TOKENS) {
    test(`${token} is the same in both token files`, () => {
      assert.equal(
        tokenValue(ADMIN_TOKENS, token),
        tokenValue(FRONTEND_TOKENS, token),
        `${GUIDE} row 14: ${token} differs between ${FRONTEND_TOKENS} and ${ADMIN_TOKENS}.`,
      );
    });
  }
});

// ── Row 15: no design literals in the timeline stylesheets ───────────────────

describe(`${GUIDE} row 15: timeline stylesheets hold no weight, layer, opacity or size literals`, () => {
  const STYLESHEETS = [
    "frontend/assets/css/pages/timeline.css",
    "frontend/assets/css/pages/timeline/timeline-dots.css",
    "frontend/assets/css/pages/timeline/timeline-stacks.css",
    "frontend/assets/css/pages/timeline/timeline-labels.css",
    "frontend/assets/css/pages/timeline/timeline-detail-panel.css",
    "frontend/assets/css/components/timeline-era-headings.css",
    ...fs
      .readdirSync(path.join(REPO, "admin/assets/css/admin-diagrams"))
      .filter((n) => /^timeline-.*\.css$/.test(n) && n !== "timeline-tokens.css")
      .map((n) => `admin/assets/css/admin-diagrams/${n}`),
  ];
  // timeline-line-stability.css and timeline-tokens.css are not scanned: the first holds only the
  // max(1px, calc(Npx / scale)) forms, the second is where the tokens are defined.

  /** CSS with comments, @media conditions and the line-stability max() forms blanked. */
  function scannable(rel) {
    const blank = (m) => m.replace(/[^\n]/g, " ");
    return blankComments(read(rel))
      .replace(/@media[^{]*/g, blank)
      .replace(/max\(1px,\s*calc\([^)]*\)\)/g, blank);
  }

  const BANNED = [
    { name: "font-weight number", re: /font-weight:\s*\d+/g },
    { name: "z-index number", re: /z-index:\s*-?\d+/g },
    { name: "opacity number", re: /opacity:\s*0?\.\d+/g },
    { name: "px, rem or em size", re: /(?<![\w.-])(?!0?\.?0*(?:px|rem|em)\b)(?!1px\b)\d*\.?\d+(?:px|rem|em)\b/g },
  ];

  for (const rel of STYLESHEETS) {
    test(`${rel} holds no banned literal`, () => {
      const code = scannable(rel);
      for (const { name, re } of BANNED) {
        for (const m of code.matchAll(re)) {
          assert.fail(
            `${GUIDE} row 15: ${rel}:${lineOf(code, m.index)} has a ${name} ("${m[0]}"). Use a token from variables.css.`,
          );
        }
      }
    });
  }
});

// ── Row 19: only period-layout.js turns a period index into a position ───────

describe(`${GUIDE} row 19: only period-layout.js turns a period index into a position`, () => {
  const LAYOUT = "frontend/assets/js/cluster-logic/period-layout.js";
  const FOLDERS = [
    "frontend/assets/js/timeline",
    "frontend/assets/js/cluster-logic",
    "admin/assets/js/admin-timeline",
  ];
  // A product with the base width: an offset conversion or a zoomed size, and a
  // position when the other factor is a period index.
  const PRODUCT = /\*\s*(?:\w+\.)*BASE_PX\w*|\bBASE_PX\w*\s*\*/g;
  const EXCEPTIONS = [
    {
      file: "frontend/assets/js/cluster-logic/timeline-offsets.js",
      code: "offsetX * BASE_PX_PER_PERIOD",
      reason: "converts a stored offset to pixels from the period centre",
    },
    {
      file: "frontend/assets/js/cluster-logic/timeline-offsets.js",
      code: "2 * BASE_PX_PER_PERIOD",
      reason: "converts half a period width to offset units",
    },
    {
      file: "frontend/assets/js/timeline/timeline-render.js",
      code: "BASE_PX_PER_PERIOD * getScale()",
      reason: "the zoomed base width that sets the density tier",
    },
    {
      file: "admin/assets/js/admin-timeline/timeline-zoom.js",
      code: "BASE_PX_PER_PERIOD * Zoom.getScale()",
      reason: "the zoomed base width that sets the density tier",
    },
  ];

  test("no other product with BASE_PX_PER_PERIOD, and every exception is in use", () => {
    const files = FOLDERS.flatMap(jsFilesUnder).filter((rel) => rel !== LAYOUT);
    assert.ok(files.length > 0, `${GUIDE} row 19: found no timeline scripts.`);
    for (const rel of files) {
      let code = blankComments(read(rel));
      for (const exception of EXCEPTIONS.filter((e) => e.file === rel)) {
        assert.ok(
          code.includes(exception.code),
          `EXCEPTIONS lists "${exception.code}" in ${rel}, but it is gone. Remove it.`,
        );
        code = code.replace(exception.code, "");
      }
      PRODUCT.lastIndex = 0;
      const m = PRODUCT.exec(code);
      assert.equal(
        m,
        null,
        `${GUIDE} row 19: ${rel}:${m ? lineOf(code, m.index) : 0} multiplies by the base period width. ` +
          `Periods differ in width: take positions from ${LAYOUT}.`,
      );
    }
    for (const { file } of EXCEPTIONS) {
      assert.ok(files.includes(file), `EXCEPTIONS names ${file}, which is not scanned. Remove it.`);
    }
  });
});

// ── Row 20: both renderers keep each node inside its period ──────────────────

describe(`${GUIDE} row 20: both renderers clamp each drawn x to its period`, () => {
  for (const rel of [
    "frontend/assets/js/timeline/timeline-render.js",
    "admin/assets/js/admin-timeline/timeline-events.js",
  ]) {
    test(`${rel} calls clampToPeriod`, () => {
      assert.match(
        blankComments(read(rel)),
        /\bclampToPeriod\s*\(/,
        `${GUIDE} row 20: ${rel} does not call clampToPeriod(). A stored offset can point past a period that narrowed.`,
      );
    });
  }
});

// ── Row 16: one era list for the API, the MCP tool and the snapshots ─────────

describe(`${GUIDE} row 16: the era list is the same outside the timeline`, () => {
  const model = "api/models/timeline.model.js";
  const tool = "mcp-server/tools/getTimelineEvents.js";
  const embed = "api/scripts/embed-initial-data.js";
  const quoted = (text) => [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

  function listIn(rel, pattern) {
    const m = read(rel).match(pattern);
    assert.ok(m, `${GUIDE} row 16: ${rel} has no match for ${pattern}.`);
    return quoted(m[1]).sort();
  }

  const eras = () => listIn(model, /const ERA_ORDER = \[([\s\S]*?)\]/);

  test("the MCP tool accepts each era and no other", () => {
    assert.ok(eras().length > 0, `${GUIDE} row 16: ${model} lists no era.`);
    assert.deepEqual(
      listIn(tool, /const validEras = new Set\(\[([\s\S]*?)\]\)/),
      eras(),
      `${GUIDE} row 16: the era list in ${tool} differs from ERA_ORDER in ${model}.`,
    );
  });

  test("each era has a first-paint snapshot", () => {
    const snapshots = [...read(embed).matchAll(/queryTimelineForEra\("([^"]+)"\)/g)].map((m) => m[1]).sort();
    assert.deepEqual(
      snapshots,
      eras(),
      `${GUIDE} row 16: the queryTimelineForEra calls in ${embed} differ from ERA_ORDER in ${model}.`,
    );
  });
});

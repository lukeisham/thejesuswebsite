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
const vm = require("vm");
const { ERA_ORDER, PERIOD_ORDER, isPeriodInEra } = require("../lib/timeline-periods");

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

// ── Row 1: both timelines place nodes with one function ─────────────────────

describe(`${GUIDE} row 1: nodes are placed by manual-placement.js`, () => {
  const PLACEMENT = "frontend/assets/js/cluster-logic/manual-placement.js";
  const CALLERS = [
    "frontend/assets/js/timeline/timeline-render.js",
    "admin/assets/js/admin-timeline/timeline-events.js",
  ];

  for (const rel of CALLERS) {
    test(`${rel} calls placeNode`, () => {
      assert.match(
        blankComments(read(rel)),
        /\bplaceNode\s*\(/,
        `${GUIDE} row 1: ${rel} does not call placeNode() from ${PLACEMENT}. Both timelines must place nodes with it.`,
      );
    });
  }

  test("the placement module is pure: it uses no document or window", () => {
    const code = blankStrings(blankComments(read(PLACEMENT)));
    const m = /\b(document|window)\b/.exec(code);
    assert.equal(
      m,
      null,
      `${GUIDE} row 1: ${PLACEMENT}:${m ? lineOf(code, m.index) : 0} uses ${m && m[1]}. The module takes numbers in and returns numbers.`,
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
  "frontend/assets/js/cluster-logic/manual-placement.js",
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

// ── Row 5: a dot has no label, leader line or stack ─────────────────────────

describe(`${GUIDE} row 5: the timeline draws dots only`, () => {
  const CALLERS = [
    "frontend/assets/js/timeline/timeline-render.js",
    "admin/assets/js/admin-timeline/timeline-events.js",
  ];
  for (const rel of CALLERS) {
    test(`${rel} draws no label, leader line or stack for a dot`, () => {
      const code = blankComments(read(rel));
      const m = /timeline-(?:event-label|label|leader(?:s)?|stack)\b/.exec(code);
      assert.equal(m, null, `${GUIDE} row 5: ${rel}:${m ? lineOf(code, m.index) : 0} draws ${m && m[0]}. A dot's name shows only in its tooltip.`);
    });
  }
});

// ── Row 6: the era-page snapshot carries both offsets ───────────────────────

describe(`${GUIDE} row 6: the era-page snapshot carries the offsets`, () => {
  const MODEL = "api/models/timeline.model.js";
  const EMBED = "api/scripts/embed-initial-data.js";

  test("queryTimelineSnapshot takes its rows from getTimelineNodes, which selects both offset columns", () => {
    const code = read(EMBED);
    const at = code.indexOf("function queryTimelineSnapshot");
    assert.ok(at >= 0, `${GUIDE} row 6: ${EMBED} has no queryTimelineSnapshot.`);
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

  test("queryTimelineSnapshot and GET /timeline/nodes both call getTimelineNodes", () => {
    const embed = read(EMBED);
    const at = embed.indexOf("function queryTimelineSnapshot");
    assert.ok(at >= 0, `${GUIDE} row 17: ${EMBED} has no queryTimelineSnapshot.`);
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

// ── Row 8: no second layout by width ─────────────────────────────────────────

describe(`${GUIDE} row 8: no second layout by width`, () => {
  const SCRIPT_DIRS = [
    "frontend/assets/js/timeline",
    "frontend/assets/js/cluster-logic",
  ];
  const CSS_FILES = [
    "frontend/assets/css/pages/timeline.css",
    "frontend/assets/css/pages/timeline/timeline-dots.css",
    "frontend/assets/css/pages/timeline/timeline-detail-panel.css",
    "frontend/assets/css/components/timeline-era-headings.css",
  ];

  for (const dir of SCRIPT_DIRS) {
    for (const rel of jsFilesUnder(dir)) {
      test(`${rel} has no MOBILE_QUERY`, () => {
        const code = blankComments(read(rel));
        const m = /\bMOBILE_QUERY\b/.exec(code);
        assert.equal(
          m,
          null,
          `${GUIDE} row 8: ${rel}:${m ? lineOf(code, m.index) : 0} names MOBILE_QUERY. ` +
            `The timeline is one layout at every width; a phone drags the same diagram.`,
        );
      });
    }
  }

  for (const rel of CSS_FILES) {
    test(`${rel} has no --vertical layout class`, () => {
      const css = blankComments(read(rel));
      const m = /--vertical\b/.exec(css);
      assert.equal(
        m,
        null,
        `${GUIDE} row 8: ${rel}:${m ? lineOf(css, m.index) : 0} styles a --vertical layout. ` +
          `The timeline is one layout at every width.`,
      );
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
    "api/lib/timeline-periods.js": () =>
      quoted(
        sliceBetween("api/lib/timeline-periods.js", /const PERIODS_BY_ERA\s*=\s*\{/, "};"),
        /"([A-Za-z]+)"/g,
      ),
    "admin/assets/js/admin-timeline-taxonomy.js": () =>
      quoted(
        sliceBetween("admin/assets/js/admin-timeline-taxonomy.js", /var PERIODS_BY_ERA\s*=\s*\{/, "};"),
        /value:\s*"([A-Za-z]+)"/g,
      ),
  };

  const ORDERED = "frontend/assets/js/timeline/timeline-data.js";

  test(`${SCHEMA} holds the periods of ${ORDERED}, in any order`, () => {
    const expected = LISTS[ORDERED]();
    assert.ok(expected.length > 0, `${GUIDE} row 9: found no periods in ${ORDERED}.`);
    assert.deepEqual(
      LISTS[SCHEMA]().sort(),
      expected.sort(),
      `${GUIDE} row 9: the timeline_period CHECK in ${SCHEMA} and ${ORDERED} hold different periods.`,
    );
  });

  for (const rel of Object.keys(LISTS).filter((r) => r !== SCHEMA && r !== ORDERED)) {
    test(`${rel} holds the periods of ${ORDERED}, in the same order`, () => {
      assert.deepEqual(
        LISTS[rel](),
        LISTS[ORDERED](),
        `${GUIDE} row 9: the period list in ${rel} differs from ${ORDERED}. ` +
          "Every code list must hold the same periods in the same order.",
      );
    });
  }
});

describe(`${GUIDE} row 9: the API and the admin forms put each period in the same era`, () => {
  /** Periods that the two sides put in different eras. */
  const misplaced = (eraOf) =>
    PERIOD_ORDER.filter((period) => !isPeriodInEra({ timeline_era: eraOf(period), timeline_period: period }));

  const adminEraOf = () => {
    const window = {};
    vm.runInNewContext(read("admin/assets/js/admin-timeline-taxonomy.js"), { window });
    return window.Admin.timelineTaxonomy.getEraForPeriod;
  };

  test("no period is in another era", () => {
    const eraOf = adminEraOf();
    assert.ok(PERIOD_ORDER.every((period) => eraOf(period)), `${GUIDE} row 9: the admin list lacks a period.`);
    assert.deepEqual(
      misplaced(eraOf),
      [],
      `${GUIDE} row 9: admin/assets/js/admin-timeline-taxonomy.js offers these periods under an era that api/lib/timeline-periods.js refuses.`,
    );
  });

  test("a moved period is reported", () => {
    const eraOf = adminEraOf();
    assert.deepEqual(misplaced((period) => (period === "Ascension" ? "Life" : eraOf(period))), ["Ascension"]);
  });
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
      // Only the steps after "Evidence" name the era; the rest of the trail is shared.
      .replace(/(<span class="breadcrumb-item"><a href="\/evidence\/">Evidence<\/a><\/span>)[\s\S]*?<\/nav>/, "$1</nav>")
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
          "Change shared markup in every page. Only the title, description, data-initial-era, breadcrumb ending, h1, h2, intro and snapshot differ.",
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
    "--timeline-grid-size",
    "--timeline-grid-dot-radius",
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

describe(`${GUIDE} row 20: the shared placement keeps each node inside its period`, () => {
  const PLACEMENT = "frontend/assets/js/cluster-logic/manual-placement.js";
  test(`${PLACEMENT} calls clampToPeriod`, () => {
    assert.match(
      blankComments(read(PLACEMENT)),
      /\bclampToPeriod\s*\(/,
      `${GUIDE} row 20: ${PLACEMENT} does not call clampToPeriod(). A stored offset can point past a period that narrowed.`,
    );
  });
});

// ── Row 16: one era list for the API, the MCP tool and the snapshots ─────────

describe(`${GUIDE} row 16: the era list is the same outside the timeline`, () => {
  const model = "api/lib/timeline-periods.js";
  const tool = "mcp-server/tools/getTimelineEvents.js";
  const embed = "api/scripts/embed-initial-data.js";
  const quoted = (text) => [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

  function listIn(rel, pattern) {
    const m = read(rel).match(pattern);
    assert.ok(m, `${GUIDE} row 16: ${rel} has no match for ${pattern}.`);
    return quoted(m[1]).sort();
  }

  const eras = () => [...ERA_ORDER].sort();

  test("the MCP tool accepts each era and no other", () => {
    assert.ok(eras().length > 0, `${GUIDE} row 16: ${model} lists no era.`);
    assert.deepEqual(
      listIn(tool, /const validEras = new Set\(\[([\s\S]*?)\]\)/),
      eras(),
      `${GUIDE} row 16: the era list in ${tool} differs from ERA_ORDER in ${model}.`,
    );
  });

  test("each era has a page with a first-paint snapshot", () => {
    const pages = [
      ...read(embed).matchAll(/file: "evidence\/timeline\/([a-z-]+)\.html",\s*scriptId: "timeline-data",\s*query: queryTimelineSnapshot,/g),
    ].map((m) => m[1]);
    const kebab = (era) => era.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();
    assert.deepEqual(
      pages.sort(),
      eras().map(kebab).sort(),
      `${GUIDE} row 16: the timeline pages in ${embed} differ from ERA_ORDER in ${model}.`,
    );
  });
});

// ── Row 21: both tooltips show the same fields ──────────────────────────────

describe(`${GUIDE} row 21: both tooltips name a dot with the same fields`, () => {
  const TOOLTIPS = [
    ["frontend/assets/js/timeline/timeline-interactions.js", ["dataset.title", "dataset.location", "dataset.category", "dataset.verse"]],
    ["admin/assets/js/admin-timeline/timeline-tooltip.js", ["ev.title", "ev.map_location", "ev.gospel_category", "ev.primary_verse"]],
  ];
  for (const [file, fields] of TOOLTIPS) {
    test(`${file} shows title, location, category and verse in that order`, () => {
      const code = blankComments(read(file));
      const body = code.slice(code.search(/function (?:showTooltip|show)\(/));
      const at = fields.map((field) => body.indexOf(field));
      assert.ok(at.every((i) => i >= 0), `${GUIDE} row 21: ${file} leaves out one of ${fields.join(", ")}.`);
      assert.deepEqual(at, [...at].sort((x, y) => x - y), `${GUIDE} row 21: ${file} shows the fields in another order.`);
    });
  }
});

// ── Row 22: both pages draw the period captions from one module ──────────────

describe(`${GUIDE} row 22: one period caption module for both pages`, () => {
  const CAPTIONS = "frontend/assets/js/timeline/timeline-period-captions.js";
  const PUBLIC = "frontend/assets/js/timeline/timeline-render.js";
  const ADMIN = "admin/assets/js/admin-timeline/timeline-events.js";
  const BRIDGE = "admin/assets/js/cluster-logic-bridge/timeline-bridge.js";
  const FRONTEND_TOKENS = "frontend/assets/css/base/variables.css";
  const ADMIN_TOKENS = "admin/assets/css/admin-diagrams/timeline-tokens.css";
  const ADMIN_BASE_TOKENS = "admin/assets/css/admin-base/variables.css";
  const STRIPS = [
    ["frontend/assets/css/components/timeline-era-headings.css", ".timeline-period-band"],
    ["admin/assets/css/admin-diagrams/timeline-era-headings.css", ".admin-timeline-period-band"],
  ];

  test("the caption module uses no document or window", () => {
    const code = blankStrings(blankComments(read(CAPTIONS)));
    const m = /\b(document|window)\b/.exec(code);
    assert.equal(m, null, `${GUIDE} row 22: ${CAPTIONS}:${m && lineOf(code, m.index)} uses ${m && m[1]}.`);
  });

  test("the public page imports the layout and the names from the caption module", () => {
    const code = blankComments(read(PUBLIC));
    assert.match(
      code,
      /import\s*\{[^}]*\bcomputePeriodCaptionLayout\b[^}]*\bPERIOD_LABELS\b[^}]*\}\s*from\s*"\.\/timeline-period-captions\.js"/,
      `${GUIDE} row 22: ${PUBLIC} does not import computePeriodCaptionLayout and PERIOD_LABELS from timeline-period-captions.js.`,
    );
  });

  test("the editor reads both through the bridge", () => {
    const bridge = blankComments(read(BRIDGE));
    assert.match(
      bridge,
      /window\.AdminTimelinePeriodCaptions\s*=\s*\{\s*computePeriodCaptionLayout,\s*PERIOD_LABELS\s*\}/,
      `${GUIDE} row 22: ${BRIDGE} does not publish window.AdminTimelinePeriodCaptions.`,
    );
    const code = blankComments(read(ADMIN));
    assert.match(code, /AdminTimelinePeriodCaptions\.computePeriodCaptionLayout\(/,
      `${GUIDE} row 22: ${ADMIN} does not lay the captions out with computePeriodCaptionLayout.`);
    assert.match(code, /AdminTimelinePeriodCaptions\.PERIOD_LABELS/,
      `${GUIDE} row 22: ${ADMIN} does not take the names from PERIOD_LABELS.`);
  });

  test("no other script declares PERIOD_LABELS", () => {
    const files = [
      ...jsFilesUnder("frontend/assets/js"),
      ...jsFilesUnder("admin/assets/js"),
    ].filter((rel) => rel !== CAPTIONS);
    for (const rel of files) {
      const code = blankComments(read(rel));
      const m = /\b(?:const|let|var)\s+PERIOD_LABELS\b|\bPERIOD_LABELS\s*:/.exec(code);
      assert.equal(m, null, `${GUIDE} row 22: ${rel}:${m && lineOf(code, m.index)} declares PERIOD_LABELS.`);
    }
  });

  /** A token's value in px, from a px or rem value (16px to the rem). */
  function tokenPx(relPath, token) {
    const m = new RegExp(`${token}:\\s*([\\d.]+)(px|rem);`).exec(blankComments(read(relPath)));
    assert.ok(m, `${GUIDE} row 22: ${relPath} does not define ${token} in px or rem.`);
    return Number(m[1]) * (m[2] === "rem" ? 16 : 1);
  }

  test("the two-line strip is equal on both pages and its name line fits in the gap above the dots", () => {
    for (const token of ["--timeline-period-band-height", "--timeline-period-date-height"]) {
      assert.equal(tokenPx(ADMIN_TOKENS, token), tokenPx(FRONTEND_TOKENS, token),
        `${GUIDE} row 22: ${token} differs between ${FRONTEND_TOKENS} and ${ADMIN_TOKENS}.`);
    }
    const nameLine = tokenPx(FRONTEND_TOKENS, "--timeline-period-band-height") -
      tokenPx(FRONTEND_TOKENS, "--timeline-period-date-height");
    for (const rel of [FRONTEND_TOKENS, ADMIN_BASE_TOKENS]) {
      assert.ok(nameLine < tokenPx(rel, "--space-xl"),
        `${GUIDE} row 22: the name line of the strip is not shorter than --space-xl in ${rel}.`);
    }
  });

  test("only timeline-dates.js declares the dates", () => {
    const files = [...jsFilesUnder("frontend/assets/js"), ...jsFilesUnder("admin/assets/js")];
    const declaring = files.filter((rel) =>
      /\b(?:const|let|var)\s+(?:ERA_DATES|PERIOD_DATES)\b/.test(blankComments(read(rel))));
    assert.deepEqual(declaring, ["frontend/assets/js/timeline/timeline-dates.js"],
      `${GUIDE} row 22: the dates are declared outside timeline-dates.js, or not there.`);
  });

  for (const [rel, selector] of STRIPS) {
    test(`${rel} puts the strip under the era band`, () => {
      const css = blankComments(read(rel));
      const escaped = selector.replace(/[.]/g, "\\.");
      const m = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(css);
      assert.ok(m, `${GUIDE} row 22: ${rel} has no ${selector} rule.`);
      assert.match(m[1], /top:\s*var\(--timeline-heading-band-height\);/,
        `${GUIDE} row 22: ${rel} does not put ${selector} at top: var(--timeline-heading-band-height).`);
      assert.match(m[1], /height:\s*var\(--timeline-period-band-height\);/,
        `${GUIDE} row 22: ${rel} does not size ${selector} with --timeline-period-band-height.`);
    });
  }
});

// ── Row 23: a hovered dot lights its period on both pages ───────────────────

describe(`${GUIDE} row 23: hover lights a period on both pages`, () => {
  const SIDES = [
    ["timeline-dot--cluster-glow", "frontend/assets/js/timeline/timeline-interactions.js", "frontend/assets/css/pages/timeline/timeline-dots.css"],
    ["admin-timeline-event--cluster-glow", "admin/assets/js/admin-timeline/timeline-events.js", "admin/assets/css/admin-diagrams/timeline-dots.css"],
  ];

  for (const [name, script, sheet] of SIDES) {
    test(`${name} is set by the script and drawn by the stylesheet`, () => {
      assert.ok(blankComments(read(script)).includes(`"${name}"`), `${GUIDE} row 23: ${script} does not set ${name}.`);
      assert.ok(blankComments(read(sheet)).includes(`.${name}`), `${GUIDE} row 23: ${sheet} does not draw ${name}.`);
    });
  }
});

// ── Row 24: one function gives the dot its shape ─────────────────────────────

describe(`${GUIDE} row 24: both pages take the dot shape from dotCategoryClass`, () => {
  const SHARED = "frontend/assets/js/timeline/timeline-dot-category.js";

  for (const rel of [
    "frontend/assets/js/timeline/timeline-render.js",
    "admin/assets/js/admin-timeline/timeline-events.js",
  ]) {
    test(`${rel} calls dotCategoryClass`, () => {
      assert.match(blankComments(read(rel)), /\bdotCategoryClass\s*\(/, `${GUIDE} row 24: ${rel} does not call dotCategoryClass().`);
    });
  }

  test("no other script names a dot-cat-- class", () => {
    const naming = [...jsFilesUnder("frontend/assets/js/timeline"), ...jsFilesUnder("admin/assets/js/admin-timeline")]
      .filter((rel) => blankComments(read(rel)).includes("dot-cat--"));
    assert.deepEqual(naming, [SHARED], `${GUIDE} row 24: a dot-cat-- class is named outside ${SHARED}.`);
  });
});

// ── Row 26: the panel sends the era with its period ──────────────────────────

describe(`${GUIDE} row 26: the editor saves the era and the period together`, () => {
  test("onSaveEvent sends both", () => {
    const code = blankComments(read("admin/assets/js/admin-timeline/timeline-events.js"));
    assert.match(code, /timeline_period: period/, `${GUIDE} row 26: the panel save sends no timeline_period.`);
    assert.match(code, /payload\.timeline_era = era/, `${GUIDE} row 26: the panel save sends no timeline_era.`);
  });
});

// ── Row 27: both pages size event squares with one function ──────────────────

describe(`${GUIDE} row 27: both pages size event squares with sizeEventSquares`, () => {
  for (const rel of [
    "frontend/assets/js/timeline/timeline-render.js",
    "admin/assets/js/admin-timeline/timeline-events.js",
  ]) {
    test(`${rel} calls sizeEventSquares`, () => {
      assert.match(blankComments(read(rel)), /\bsizeEventSquares\s*\(/, `${GUIDE} row 27: ${rel} does not call sizeEventSquares().`);
    });
  }
});

// ── Row 28: a period caption lights its period ───────────────────────────────

describe(`${GUIDE} row 28: the public captions name their period`, () => {
  test("the renderer sets data-period and mounts the highlight", () => {
    const code = blankComments(read("frontend/assets/js/timeline/timeline-render.js"));
    assert.match(code, /caption\.dataset\.period = period/, `${GUIDE} row 28: a caption has no data-period.`);
    assert.match(code, /\bmountPeriodHighlight\s*\(/, `${GUIDE} row 28: the highlight is not mounted.`);
  });
});

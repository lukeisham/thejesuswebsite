// Guide test for setup/ARCHITECTURE/wikipedia-quality-grid.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names
// the rule, the file and line, and the guide.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/wikipedia-quality-grid.md";

const SCRIPT = "frontend/assets/js/wikipedia.js";
const DICTIONARY = "frontend/assets/js/utils/wikipedia-signals.js";
const ALGORITHM = "Wikipedia algorithm/ALGORITHM_GUIDE_the_what.md";
const GRID_CSS = "frontend/assets/css/pages/wikipedia-quality-grid.css";
const MOTION_CSS = "frontend/assets/css/base/animations.css";
const PAGE = "frontend/debate/wikipedia.html";
const STYLE = "setup/STYLE_GUIDE/content-patterns.md";
const ROUTE = "api/routes/wikipedia.js";
const MODEL = "api/models/wikipedia.model.js";
const FAMILIES = "Wikipedia algorithm/vector-sidecar/family_registry.py";
const SIDECAR = "api/lib/vector-sidecar-client.js";
const ERROR_CODES = "api/lib/error-codes.js";
const PUBLISH = "api/routes/publish.js";
const ADMIN_PAGE = "admin/wikipedia/index.html";
const ADMIN_CSS = "admin/assets/css/wikipedia.css";
const RANKING = "admin/assets/js/admin-ranking.js";
const IMPORT = "api/scripts/import-wikipedia-scoring.js";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

// Comments become blank lines, so line numbers stay true. An opener counts only
// after a space or at line start, so URLs survive.
function code(relPath) {
  const blank = (match) => match.replace(/[^\n]/g, " ");
  return read(relPath)
    .replace(/(?<=^|\s)\/\*[\s\S]*?\*\//g, blank)
    .replace(/(?<=^|\s)\/\/[^\n]*/g, blank)
    .replace(/<!--[\s\S]*?-->/g, blank);
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

/** The first match of `pattern` in `text`. A miss fails the test, so no scan can be empty. */
function find(file, text, pattern, row, what) {
  const match = text.match(pattern);
  assert.ok(match, `${file}:1 has no ${what}. Rule: ${GUIDE}, Cross-module behaviour row ${row}.`);
  return match;
}

/** `file:line` of a match that find() returned. */
const at = (file, text, match) => `${file}:${lineOf(text, match.index)}`;

const rule = (row) => `Rule: ${GUIDE}, Cross-module behaviour row ${row}.`;

// ── Row 1: dictionary order equals the weights table ──────────────────────────

// The words that identify each signal in the Signal column of the weights table,
// which has no keys.
const TABLE_PHRASE = {
  manuscripts: /manuscript/i,
  bible_verses: /specific Bible verse/i,
  data_interp_split: /Data\/interpretation split/i,
  commentaries: /commentary/i,
  balanced_debate: /balanced debate/i,
  ante_nicene: /ante-Nicene/i,
  arch_site: /archaeological/i,
  jewish_context: /Jewish context/i,
  ancient_historians: /non-Christian ancient/i,
  literary_analysis: /Literary analysis/i,
  primary_quotes: /primary source directly/i,
  journal_or_book: /journal article/i,
  maps_diagrams: /Maps and diagrams/i,
  wiki_quality: /Good Article/i,
  religious_art: /Religious art/i,
  gnostic_over_emphasis: /Gnostic/i,
  confessional_balance: /Confessional balance/i,
  other_religion: /other-religion/i,
  jesus_seminar: /Jesus seminar/i,
  ot_nt_criticism: /OT.NT/i,
  mythicist: /Mythicist/i,
  supernatural_criticism: /supernatural/i,
  secular_materialist: /Secular-materialist/i,
  referencing_quality: /Wikipedia referencing/i,
  no_bible_verse: /Cites no Bible verse/i,
};

describe(`${GUIDE} row 1: the dictionary keeps the weights-table order`, () => {
  const dictionary = code(DICTIONARY);
  const keys = [...dictionary.matchAll(/\{\s*key:\s*'(\w+)'/g)];

  const guide = read(ALGORITHM);
  const header = guide.search(/^\| # \| Signal \| Weight \|/m);
  const table = header === -1 ? "" : guide.slice(header).split("\n\n")[0];
  const tableRows = [...table.matchAll(/^\| *\d+ *\| *([^|]+?) *\|/gm)].map((m) => ({
    name: m[1],
    line: lineOf(guide, header + m.index),
  }));

  test("finds the dictionary and the table", () => {
    assert.ok(keys.length > 0, `${DICTIONARY}:1 has no SIGNAL_DICTIONARY keys. ${rule(1)}`);
    assert.ok(tableRows.length > 0, `${ALGORITHM}:1 has no weights table. ${rule(1)}`);
    assert.equal(keys.length, tableRows.length, `${DICTIONARY}:1 and ${ALGORITHM}:1 differ in length. ${rule(1)}`);
  });

  test("every phrase names a dictionary key", () => {
    const names = keys.map((m) => m[1]);
    assert.deepEqual(
      Object.keys(TABLE_PHRASE).filter((k) => !names.includes(k)),
      [],
      `${DICTIONARY}:1 lacks a key that TABLE_PHRASE lists. ${rule(1)}`,
    );
  });

  test("each dictionary entry sits at its table row", () => {
    const wrong = keys.flatMap((m, i) =>
      TABLE_PHRASE[m[1]]?.test(tableRows[i]?.name ?? "")
        ? []
        : [`${at(DICTIONARY, dictionary, m)} "${m[1]}" against ${ALGORITHM}:${tableRows[i]?.line}`],
    );
    assert.deepEqual(wrong, [], `Signal order differs. ${rule(1)}`);
  });
});

// ── Row 2: every built class has a style ──────────────────────────────────────

describe(`${GUIDE} row 2: built cell and score classes are styled`, () => {
  const script = code(SCRIPT);
  const css = code(GRID_CSS);
  // The values that complete a class name which the script builds from a variable.
  const suffixes = (fn, pattern) =>
    [...(script.match(new RegExp(`function ${fn}\\b[\\s\\S]*?\\n\\}`))?.[0] ?? "").matchAll(pattern)].map((m) => m[1]);
  const variants = {
    "wikipedia-cell--blue-": suffixes("blueIntensityTier", /return (\d+)/g),
    "wikipedia-score--": suffixes("scoreBand", /return '(\w+)'/g),
  };
  const built = [...script.matchAll(/(wikipedia-(?:cell|score)--[a-z0-9-]*)(\$\{)?/g)].flatMap((m) => {
    if (!m[2]) return [{ name: m[1], match: m }];
    const values = variants[m[1]] ?? [];
    return values.length ? values.map((v) => ({ name: m[1] + v, match: m })) : [{ name: `${m[1]}?`, match: m }];
  });

  test("finds built classes", () => {
    assert.ok(built.some((b) => b.name.startsWith("wikipedia-cell--")), `${SCRIPT}:1 builds no cell class. ${rule(2)}`);
    assert.ok(built.some((b) => b.name.startsWith("wikipedia-score--")), `${SCRIPT}:1 builds no score class. ${rule(2)}`);
  });

  test("each built class exists in the grid style sheet", () => {
    const missing = built
      .filter((b) => !new RegExp(`\\.${b.name.replace("?", "\\?")}(?![\\w-])`).test(css))
      .map((b) => `${at(SCRIPT, script, b.match)} .${b.name}`);
    assert.deepEqual(missing, [], `Class with no style in ${GRID_CSS}. ${rule(2)}`);
  });
});

// ── Row 3: column count ───────────────────────────────────────────────────────

describe(`${GUIDE} row 3: one column count`, () => {
  const script = code(SCRIPT);
  const css = code(GRID_CSS);

  test("every grid template equals GRID_COLUMNS", () => {
    const columns = find(SCRIPT, script, /const GRID_COLUMNS = (\d+)/, 3, "GRID_COLUMNS")[1];
    const templates = [...css.matchAll(/grid-template-columns:\s*([^;]+);/g)];
    assert.ok(templates.length > 0, `${GRID_CSS}:1 sets no grid-template-columns. ${rule(3)}`);
    const wrong = templates
      .filter((m) => m[1].match(/^repeat\((\d+),/)?.[1] !== columns)
      .map((m) => at(GRID_CSS, css, m));
    assert.deepEqual(wrong, [], `Column count is not GRID_COLUMNS (${columns}) of ${SCRIPT}. ${rule(3)}`);
  });

  test("the up and down arrow steps come from GRID_COLUMNS", () => {
    const steps = find(SCRIPT, script, /const ARROW_STEP = \{[^}]*\}/, 3, "ARROW_STEP");
    for (const wanted of [/ArrowDown:\s*GRID_COLUMNS\b/, /ArrowUp:\s*-GRID_COLUMNS\b/]) {
      assert.match(steps[0], wanted, `${at(SCRIPT, script, steps)} writes a step as its own number. ${rule(3)}`);
    }
  });
});

// ── Row 4: reduced motion ─────────────────────────────────────────────────────

describe(`${GUIDE} row 4: the global reduced-motion rule covers the tooltip`, () => {
  test("the page links animations.css", () => {
    assert.match(
      code(PAGE),
      /<link\b[^>]*href="\/assets\/css\/base\/animations\.css"/,
      `${PAGE}:1 does not link ${MOTION_CSS}. ${rule(4)}`,
    );
  });

  test("animations.css holds the rule, and the grid sheet adds none", () => {
    assert.match(code(MOTION_CSS), /prefers-reduced-motion:\s*reduce/, `${MOTION_CSS}:1 has no reduced-motion rule. ${rule(4)}`);
    const css = code(GRID_CSS);
    const own = css.indexOf("prefers-reduced-motion");
    assert.equal(own, -1, `${GRID_CSS}:${lineOf(css, own)} adds its own reduced-motion rule. ${rule(4)}`);
  });
});

// ── Row 5: thresholds equal the style guide ───────────────────────────────────

describe(`${GUIDE} row 5: thresholds equal §9.14`, () => {
  const script = code(SCRIPT);
  const style = read(STYLE);
  const constant = (name) => {
    const match = find(SCRIPT, script, new RegExp(`const ${name} = ([\\d.]+);`), 5, name);
    return { value: Number(match[1]), where: at(SCRIPT, script, match) };
  };
  const documented = (pattern, what) => {
    const match = find(STYLE, style, pattern, 5, what);
    return match.slice(1).map(Number);
  };
  const same = (name, expected) => {
    const { value, where } = constant(name);
    assert.equal(value, expected, `${where} ${name} differs from ${STYLE} §9.14. ${rule(5)}`);
  };

  test("tier thresholds", () => {
    const [below] = documented(/\| 1 \| `--grid-blue-1` \| below ([\d.]+) \|/, "tier 1 row");
    const [low2] = documented(/\| 2 \| `--grid-blue-2` \| ([\d.]+) to [\d.]+ \|/, "tier 2 row");
    const [low3] = documented(/\| 3 \| `--grid-blue-3` \| ([\d.]+) to [\d.]+ \|/, "tier 3 row");
    const [low4] = documented(/\| 4 \| `--grid-blue-4`[^|]*\| ([\d.]+) and above \|/, "tier 4 row");
    same("TIER_2_MIN", below);
    same("TIER_2_MIN", low2);
    same("TIER_3_MIN", low3);
    same("TIER_4_MIN", low4);
  });

  test("score band thresholds", () => {
    const [green] = documented(/\| (\d+) and above \| `--success` \|/, "green band row");
    const [yellow] = documented(/\| (\d+) to \d+ \| `--warning` \|/, "yellow band row");
    same("SCORE_GREEN_MIN", green);
    same("SCORE_YELLOW_MIN", yellow);
  });
});

// ── Row 6: signal families ────────────────────────────────────────────────────

describe(`${GUIDE} row 6: the route and the sidecar name the same families`, () => {
  test("whitelist equals FAMILY_STORE_MAP keys", () => {
    const route = code(ROUTE);
    const list = find(ROUTE, route, /SIGNAL_FAMILY_WHITELIST = new Set\(\[([\s\S]*?)\]\)/, 6, "SIGNAL_FAMILY_WHITELIST");
    const python = read(FAMILIES);
    const map = find(FAMILIES, python, /^FAMILY_STORE_MAP\b[^{]*\{([\s\S]*?)^\}/m, 6, "FAMILY_STORE_MAP");
    const allowed = [...list[1].matchAll(/["']([\w-]+)["']/g)].map((m) => m[1]).sort();
    const known = [...map[1].matchAll(/^\s*["']([\w-]+)["']\s*:/gm)].map((m) => m[1]).sort();
    assert.ok(allowed.length > 0 && known.length > 0, `${at(ROUTE, route, list)} a family list is empty. ${rule(6)}`);
    assert.deepEqual(allowed, known, `${at(ROUTE, route, list)} differs from ${at(FAMILIES, python, map)}. ${rule(6)}`);
  });
});

// ── Row 7: sidecar error codes ────────────────────────────────────────────────

describe(`${GUIDE} row 7: each sidecar error code is registered`, () => {
  const client = code(SIDECAR);
  const registry = code(ERROR_CODES);
  const thrown = [...client.matchAll(/new VectorSidecarError\(\s*["'](\w+)["']/g)];

  test("finds thrown codes", () => {
    assert.ok(thrown.length > 0, `${SIDECAR}:1 throws no VectorSidecarError. ${rule(7)}`);
  });

  test("every thrown code has a registry entry", () => {
    const missing = thrown
      .filter((m) => !new RegExp(`^ {2}${m[1]}: \\{`, "m").test(registry))
      .map((m) => `${at(SIDECAR, client, m)} ${m[1]}`);
    assert.deepEqual(missing, [], `No entry in ${ERROR_CODES}. ${rule(7)}`);
  });
});

// ── Row 8: publishing ─────────────────────────────────────────────────────────

describe(`${GUIDE} row 8: publishing goes through the model's update`, () => {
  test("publish.js maps wikipedia to the model and calls update with published_draft", () => {
    const publish = code(PUBLISH);
    find(PUBLISH, publish, /\bwikipedia:\s*wikipediaModel\b/, 8, "wikipedia entry in MODELS");
    find(PUBLISH, publish, /\bmodel\.update\(\s*id,\s*\{\s*published_draft\b/, 8, "model.update() call with published_draft");
  });

  test("published_draft is writable", () => {
    const model = code(MODEL);
    const writable = find(MODEL, model, /const WRITABLE_COLUMNS = \[([\s\S]*?)\]/, 8, "WRITABLE_COLUMNS");
    assert.match(
      writable[1],
      /["']published_draft["']/,
      `${at(MODEL, model, writable)} WRITABLE_COLUMNS lacks published_draft. ${rule(8)}`,
    );
  });
});

// ── Row 9: admin drag ranking ─────────────────────────────────────────────────

describe(`${GUIDE} row 9: the admin rank list and AdminRanking share class names`, () => {
  const page = code(ADMIN_PAGE);
  const css = code(ADMIN_CSS);
  const ranking = code(RANKING);

  test("rows and handles carry the classes that the page passes to AdminRanking", () => {
    find(ADMIN_PAGE, page, /className = "[^"]*\bdraggable-row\b[^"]*"/, 9, "element with class draggable-row");
    find(ADMIN_PAGE, page, /className = "[^"]*\bdrag-handle\b[^"]*"/, 9, "element with class drag-handle");
    find(ADMIN_PAGE, page, /itemSelector:\s*"\.draggable-row"/, 9, "itemSelector .draggable-row");
    find(ADMIN_PAGE, page, /handleSelector:\s*"\.drag-handle"/, 9, "handleSelector .drag-handle");
    find(ADMIN_PAGE, page, /<script\b[^>]*src="\.\.\/assets\/js\/admin-ranking\.js"/, 9, "admin-ranking.js script");
    find(ADMIN_PAGE, page, /<link\b[^>]*href="\.\.\/assets\/css\/wikipedia\.css"/, 9, "wikipedia.css link");
  });

  test("each class that AdminRanking sets is styled", () => {
    const set = [...ranking.matchAll(/classList\.add\(\s*['"]([\w-]+)['"]/g)];
    assert.ok(set.length > 0, `${RANKING}:1 sets no class. ${rule(9)}`);
    const missing = set
      .filter((m) => !new RegExp(`\\.${m[1]}(?![\\w-])`).test(css))
      .map((m) => `${at(RANKING, ranking, m)} .${m[1]}`);
    assert.deepEqual(missing, [], `No style in ${ADMIN_CSS}. ${rule(9)}`);
  });
});

// ── Row 10: last-updated date ─────────────────────────────────────────────────

describe(`${GUIDE} row 10: scored_at reaches the page`, () => {
  test("the import writes it on update and on insert", () => {
    const script = code(IMPORT);
    find(IMPORT, script, /UPDATE wikipedia_articles\s+SET[^`]*\bscored_at = CURRENT_TIMESTAMP/, 10, "scored_at in the update");
    find(IMPORT, script, /INSERT INTO wikipedia_articles \([^)]*\bscored_at\b/, 10, "scored_at in the insert");
  });

  test("the model returns it and the page reads it", () => {
    find(MODEL, code(MODEL), /const ALL_COLUMNS = '[^']*\bscored_at\b/, 10, "scored_at in ALL_COLUMNS");
    find(SCRIPT, code(SCRIPT), /\.scored_at\b/, 10, "read of scored_at");
  });
});

// ── Row 11: one number in the admin and on the public page ────────────────────

describe(`${GUIDE} row 11: admin and public lists share one order`, () => {
  test("both model lists order by rank, then id", () => {
    const model = code(MODEL);
    const orders = [...model.matchAll(/ORDER BY ([^']+)'/g)];
    assert.equal(orders.length, 2, `${MODEL}:1 should have two ordered lists. ${rule(11)}`);
    const wrong = orders
      .filter((m) => m[1] !== "wikipedia_article_rank_number ASC, id ASC")
      .map((m) => at(MODEL, model, m));
    assert.deepEqual(wrong, [], `A list has another order. ${rule(11)}`);
  });

  test("the admin page sorts by rank then id, and numbers published rows", () => {
    const page = code(ADMIN_PAGE);
    find(ADMIN_PAGE, page, /function byStoredRank\b[\s\S]*?a\.id - b\.id/, 11, "rank then id sort");
    find(ADMIN_PAGE, page, /if \(article\.published_draft\) \{\s*publicPosition \+= 1;/, 11, "published-only count");
  });
});

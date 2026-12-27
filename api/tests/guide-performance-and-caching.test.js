// Guide test for setup/ARCHITECTURE/performance-and-caching.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states, so the budget, the run count
// and the preload page list cannot drift from the guide in silence. Each
// failure message names the rule, the file and line, and the guide.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/performance-and-caching.md";
const BUDGET = "api/scripts/performance-budget.json";
const LIGHTHOUSE = "api/scripts/run-lighthouse.js";
const PRELOAD = "api/scripts/preload-modules.js";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** The 1-based line of the first match of `pattern` in `text`, or 0. */
function lineOf(text, pattern) {
  const at = text.search(pattern);
  return at === -1 ? 0 : text.slice(0, at).split("\n").length;
}

/** One numbered behaviour row of the guide, as its table cells. */
function guideRow(number) {
  const line = read(GUIDE).split("\n").find((l) => l.startsWith(`| ${number} |`));
  assert.ok(line, `${GUIDE} has no behaviour row ${number}. The scan must find the row, or it checks nothing.`);
  return line.split("|").slice(1, -1).map((cell) => cell.trim());
}

// ── Row 1: the LCP budget ────────────────────────────────────────────────────

describe(`${GUIDE} row 1: the LCP budget`, () => {
  test("the budget file holds the LCP limit the guide states", () => {
    const stated = guideRow(1)[1].match(/under (\d+) ms/);
    assert.ok(stated, `${GUIDE}:${lineOf(read(GUIDE), /^\| 1 \|/m)} row 1 states no LCP limit in ms.`);
    const budget = JSON.parse(read(BUDGET));
    assert.equal(
      budget.lcp?.bound,
      "max",
      `${BUDGET}:${lineOf(read(BUDGET), /"lcp"/)} the lcp bound is not "max", so a slow page passes. Rule: ${GUIDE} row 1.`,
    );
    assert.equal(
      budget.lcp?.limit,
      Number(stated[1]),
      `${BUDGET}:${lineOf(read(BUDGET), /"limit"/)} the lcp limit is ${budget.lcp?.limit}, and ${GUIDE} row 1 states ${stated[1]} ms. One of the two is wrong.`,
    );
  });
});

// ── Row 2: three measured runs ───────────────────────────────────────────────

describe(`${GUIDE} row 2: three measured runs`, () => {
  test("MEASURED_RUNS is the run count the guide states", () => {
    const stated = guideRow(2)[1].match(/`MEASURED_RUNS` is (\d+)/);
    assert.ok(stated, `${GUIDE}:${lineOf(read(GUIDE), /^\| 2 \|/m)} row 2 states no MEASURED_RUNS value.`);
    const code = read(LIGHTHOUSE);
    const found = code.match(/const MEASURED_RUNS = (\d+);/);
    assert.ok(found, `${LIGHTHOUSE} holds no MEASURED_RUNS constant. Rule: ${GUIDE} row 2.`);
    assert.equal(
      Number(found[1]),
      Number(stated[1]),
      `${LIGHTHOUSE}:${lineOf(code, /const MEASURED_RUNS/)} MEASURED_RUNS is ${found[1]}, and ${GUIDE} row 2 states ${stated[1]}. A variant is judged on at least three runs, never on one run.`,
    );
    assert.ok(
      Number(found[1]) >= 3,
      `${LIGHTHOUSE}:${lineOf(code, /const MEASURED_RUNS/)} MEASURED_RUNS is ${found[1]}. One noisy run must not decide a result. Rule: ${GUIDE} row 2.`,
    );
  });
});

// ── Row 3: the pages PRELOAD_PAGES names ─────────────────────────────────────

/** The page-name segments in the PRELOAD_PAGES patterns of preload-modules.js. */
function preloadSegments() {
  const code = read(PRELOAD);
  const block = code.match(/const PRELOAD_PAGES = \[([\s\S]*?)\n\];/);
  assert.ok(block, `${PRELOAD} holds no PRELOAD_PAGES list. Rule: ${GUIDE} row 3.`);
  const patterns = [...block[1].matchAll(/test: \/(.+)\/,/g)].map((m) => m[1]);
  assert.ok(patterns.length > 0, `${PRELOAD} PRELOAD_PAGES holds no pattern. Rule: ${GUIDE} row 3.`);
  return [...new Set(patterns.flatMap((p) => p.split(/[^a-z-]+/).filter((s) => s.length > 2 && s !== "html" && s !== "frontend")))];
}

describe(`${GUIDE} row 3: the pages PRELOAD_PAGES names`, () => {
  test("every page name in PRELOAD_PAGES is named in the guide", () => {
    const segments = preloadSegments();
    assert.ok(segments.length > 0, `${PRELOAD} PRELOAD_PAGES names no page. The scan must find a name, or it checks nothing.`);
    const guide = read(GUIDE);
    const missing = segments.filter((s) => !guide.includes(`\`${s}\``));
    assert.deepEqual(
      missing,
      [],
      `${PRELOAD}:${lineOf(read(PRELOAD), /const PRELOAD_PAGES/)} PRELOAD_PAGES names ${missing.join(", ")}, and ${GUIDE} row 3 does not. The guide and the preload list have drifted.`,
    );
  });

  test("every page name in guide row 3 is in PRELOAD_PAGES", () => {
    const named = [...guideRow(3)[1].matchAll(/`([a-z][a-z-]*)`/g)].map((m) => m[1]);
    assert.ok(named.length > 0, `${GUIDE} row 3 names no page. The scan must find a name, or it checks nothing.`);
    const segments = preloadSegments();
    const stale = named.filter((s) => !segments.includes(s));
    assert.deepEqual(
      stale,
      [],
      `${GUIDE}:${lineOf(read(GUIDE), /^\| 3 \|/m)} row 3 names ${stale.join(", ")}, and ${PRELOAD} PRELOAD_PAGES does not. The guide and the preload list have drifted.`,
    );
  });
});

// ── Row 5: the news and blog lists revalidate ────────────────────────────────

const SECURITY_HEADERS = "api/middleware/security-headers.js";

describe(`${GUIDE} row 5: the news and blog list routes`, () => {
  test("row 5 names both list routes and no-cache", () => {
    const cells = guideRow(5).join(" ");
    assert.ok(/news list route/.test(cells), `${GUIDE} row 5 names no news list route.`);
    assert.ok(/blog list route/.test(cells), `${GUIDE} row 5 names no blog list route.`);
    assert.ok(/no-cache/.test(cells), `${GUIDE} row 5 states no no-cache value.`);
  });

  test("the list-route pattern in the middleware matches both list routes and no detail route", () => {
    const code = read(SECURITY_HEADERS);
    const found = code.match(/const PUBLIC_LIST_PATH = (\/.*\/);/);
    assert.ok(found, `${SECURITY_HEADERS} holds no PUBLIC_LIST_PATH pattern. Rule: ${GUIDE} row 5.`);
    const pattern = new RegExp(found[1].slice(1, -1));
    assert.ok(pattern.test("/news-articles"), `${SECURITY_HEADERS}:${lineOf(code, /PUBLIC_LIST_PATH =/)} misses /news-articles. Rule: ${GUIDE} row 5.`);
    assert.ok(pattern.test("/blog-posts"), `${SECURITY_HEADERS}:${lineOf(code, /PUBLIC_LIST_PATH =/)} misses /blog-posts. Rule: ${GUIDE} row 5.`);
    assert.ok(!pattern.test("/blog-posts/some-slug"), `${SECURITY_HEADERS}:${lineOf(code, /PUBLIC_LIST_PATH =/)} matches a detail route. Rule: ${GUIDE} row 5.`);
  });
});

// ── Row 7: the check measures over HTTP/2 ────────────────────────────────────

describe(`${GUIDE} row 7: the check measures over HTTP/2`, () => {
  test("CHROME_FLAGS holds the flag the guide states", () => {
    assert.ok(guideRow(7)[1].includes("`--disable-quic`"), `${GUIDE} row 7 names no --disable-quic flag.`);
    const code = read(LIGHTHOUSE);
    const found = code.match(/const CHROME_FLAGS = "([^"]*)";/);
    assert.ok(found, `${LIGHTHOUSE} holds no CHROME_FLAGS constant. Rule: ${GUIDE} row 7.`);
    assert.ok(
      found[1].split(" ").includes("--disable-quic"),
      `${LIGHTHOUSE}:${lineOf(code, /const CHROME_FLAGS/)} CHROME_FLAGS lets Chrome use HTTP/3, which the simulation overstates. Rule: ${GUIDE} row 7.`,
    );
  });
});

describe(`${GUIDE} row 8: the check keeps its reports`, () => {
  test("the workflow uploads api/perf-results/ even when the budget fails", () => {
    const code = read(".github/workflows/performance-check.yml");
    assert.match(
      code,
      /if: always\(\)\s+uses: actions\/upload-artifact@v\d+\s+with:[\s\S]*?path: api\/perf-results\//,
      `.github/workflows/performance-check.yml does not save the reports. Rule: ${GUIDE} row 8.`,
    );
  });
});

// ── Row 9: the field report takes its limits from the budget files ────────────

describe(`${GUIDE} row 9: routes/performance.js holds no limit of its own`, () => {
  const ROUTE = "api/routes/performance.js";

  test(`reads ${BUDGET} and writes no limit number`, () => {
    const text = read(ROUTE);
    assert.ok(text.includes("performance-budget.json"), `${ROUTE}:1 does not read ${BUDGET}. Rule: ${GUIDE}, row 9.`);
    const hit = /limit:\s*[\d.]/.exec(text);
    assert.equal(hit, null, `${ROUTE} writes a limit number. Take it from a budget file. Rule: ${GUIDE}, row 9.`);
  });
});

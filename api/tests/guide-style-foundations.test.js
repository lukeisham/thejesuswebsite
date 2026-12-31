// Guide test for setup/STYLE_GUIDE/foundations.md.
//
// This file does not test behaviour. It reads every house stylesheet under
// frontend/ and admin/ as text (admin/assets/vendor/ is the vendored editor
// library stylesheet: exempt from the house rules and never edited, style
// guide components.md §13.3) and fails when a stylesheet breaks a rule that
// the style guide states. Each failure message names the rule, the file and
// line, and the style guide section. Each exception has a one-line reason, and
// a stale exception fails the test. The §2.5 block also compares the admin text
// sizes written in foundations.md and components.md with the admin token file,
// checks that no admin rule sets the rem base, and holds each admin font-size
// literal to the known-gap list SIZE_BASELINE (a size with no admin token). The
// §2.6 block catches a literal font-weight, including bold and 100-900 in the
// font shorthand, because a literal weight bypasses the weight tokens.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/STYLE_GUIDE/foundations.md";

const VENDOR_CSS_DIR = "admin/assets/vendor";

/** Every house .css file below `relDir`, as repo-relative paths. */
function cssFilesUnder(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "tests") continue;
      // Vendored library CSS is exempt from the house rules and never edited.
      if (rel === VENDOR_CSS_DIR) continue;
      out.push(...cssFilesUnder(rel));
    } else if (entry.name.endsWith(".css")) {
      out.push(rel);
    }
  }
  return out;
}

const ALL_CSS = [...cssFilesUnder("frontend"), ...cssFilesUnder("admin")];

describe(`${GUIDE}: the stylesheet scan`, () => {
  test("house stylesheets are scanned and the vendored stylesheet is not", () => {
    assert.ok(fs.existsSync(path.join(REPO, VENDOR_CSS_DIR, "prosemirror/prosemirror.css")), "The vendored editor stylesheet is missing, so the vendor exemption is stale.");
    assert.ok(ALL_CSS.includes("admin/assets/css/admin.css"), "A house admin stylesheet is missing from the scan.");
    assert.ok(ALL_CSS.includes("frontend/assets/css/base/variables.css"), "A house frontend stylesheet is missing from the scan.");
    assert.deepEqual(ALL_CSS.filter((rel) => rel.startsWith(`${VENDOR_CSS_DIR}/`)), [], "Vendored CSS must stay out of the house scan.");
  });
});

/** CSS text with comments blanked, so positions and line numbers stay the same. */
function stripped(rel) {
  return fs.readFileSync(path.join(REPO, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}

/**
 * `css` with each @font-face block blanked, lines kept. Its descriptors name a
 * family and its weight range, and CSS allows no var() there (§2.1).
 */
function outsideFontFaces(css) {
  return css.replace(/@font-face\s*\{[^}]*\}/g, (m) => m.replace(/[^\n]/g, " "));
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

/**
 * Each value of the `prop` declaration in `css`, as { value, index }. A var( name
 * is removed, so a literal fallback such as var(--x, 14px) stays visible, while
 * `--timeline-label-font-size` never matches `font-size` (the lookbehind).
 */
function declaredValues(css, prop) {
  const declaration = new RegExp(`(?<![\\w-])${prop}\\s*:\\s*([^;}]+)`, "g");
  return [...css.matchAll(declaration)].map((m) => ({ value: m[1].replace(/var\(\s*--[\w-]+/g, ""), index: m.index }));
}

/** Each literal px, rem or em font size in font-size or the font shorthand, as { value, index }. */
function sizeLiteralsIn(css) {
  const SIZE = /(?<![\w.])\d*\.?\d+(?:px|rem|em)\b/g;
  const hits = [];
  for (const decl of [...declaredValues(css, "font-size"), ...declaredValues(css, "font")]) {
    for (const m of decl.value.matchAll(SIZE)) hits.push({ value: m[0], index: decl.index });
  }
  return hits.sort((a, b) => a.index - b.index);
}

/** Each literal weight (bold or 100-900) in font-weight or the font shorthand, as { value, index }. */
function weightLiteralsIn(css) {
  const WEIGHT = /(?<![\w.-])(?:bold|[1-9]00)(?![\w.%-])/g;
  const hits = [];
  for (const decl of [...declaredValues(css, "font-weight"), ...declaredValues(css, "font")]) {
    for (const m of decl.value.matchAll(WEIGHT)) hits.push({ value: m[0], index: decl.index });
  }
  return hits.sort((a, b) => a.index - b.index);
}

// Files that may hold a colour literal, with the reason (D-057, D-080).
const COLOUR_FILES = {
  "frontend/assets/css/base/variables.css": "The public colour tokens are defined here.",
  "admin/assets/css/admin-base/variables.css": "The admin colour tokens are defined here.",
  "admin/assets/css/admin-diagrams/timeline-tokens.css": "Frontend-named tokens for the timeline editor (D-057).",
  "admin/assets/css/admin-diagrams/maps-tokens.css": "Frontend-named tokens for the maps editor (D-057).",
  "admin/assets/css/admin-diagrams/arbor-tokens.css": "Frontend-named tokens for the arbor editor (D-080).",
  "admin/assets/css/admin-diagrams/mmdd-tokens.css": "Frontend-named tokens for the MMDD editor (D-306).",
};

// Breakpoints that variables.css documents (px).
const MIN_WIDTHS = new Set([480, 768, 1024, 1280, 1536]);
const MAX_WIDTHS = new Set([480, 600, 767, 1023]);

// ── §1: colour literals only in the token files ──────────────────────────────

describe(`${GUIDE} §1: colour literals live only in the token files`, () => {
  const COLOUR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g;

  test("every colour file named here exists", () => {
    for (const rel of Object.keys(COLOUR_FILES)) {
      assert.ok(fs.existsSync(path.join(REPO, rel)), `Rule: ${GUIDE} §1. The colour list names ${rel}, which no longer exists.`);
    }
  });

  for (const rel of ALL_CSS.filter((f) => !(f in COLOUR_FILES))) {
    test(`${rel} holds no colour literal`, () => {
      const css = stripped(rel);
      for (const m of css.matchAll(COLOUR)) {
        assert.fail(`${rel}:${lineOf(css, m.index)} has the colour literal "${m[0]}". Use a token from variables.css. Rule: ${GUIDE} §1.6.`);
      }
    });
  }
});

// ── §2.1: every font-family is a token ───────────────────────────────────────

describe(`${GUIDE} §2.1: font-family is a token`, () => {
  const FAMILY = /font-family:\s*([^;}]+)/g;

  test("only the @font-face block is skipped", () => {
    const css = outsideFontFaces('@font-face {\n  font-family: "A";\n}\np { font-family: serif; }');
    assert.deepEqual([...css.matchAll(FAMILY)].map((m) => [m[1].trim(), lineOf(css, m.index)]), [["serif", 4]]);
  });

  for (const rel of ALL_CSS.filter((f) => !f.endsWith("variables.css") && !/-tokens\.css$/.test(f))) {
    test(`${rel} sets font-family from a token`, () => {
      const css = outsideFontFaces(stripped(rel));
      for (const m of css.matchAll(FAMILY)) {
        const value = m[1].trim();
        const ok = value === "inherit" || /^var\(--[\w-]+\)$/.test(value);
        assert.ok(ok, `${rel}:${lineOf(css, m.index)} sets font-family: ${value}. Use a var(--…) token or inherit. Rule: ${GUIDE} §2.1.`);
      }
    });
  }
});

describe(`${GUIDE} §2.1: a late web font never moves the text`, () => {
  test("every @font-face sets font-display: optional", () => {
    const rel = "frontend/assets/css/base/typography.css";
    const blocks = [...stripped(rel).matchAll(/@font-face\s*\{[^}]*\}/g)];
    assert.ok(blocks.length > 0, `${rel} has no @font-face block, so this scan found nothing.`);
    for (const block of blocks) {
      assert.match(block[0], /font-display:\s*optional;/, `${rel} has an @font-face without font-display: optional. Rule: ${GUIDE} §2.1.`);
    }
  });
});

// ── §2.5: a shared token name has one value, and the admin sizes match ────────

describe(`${GUIDE} §2.5: a name shared by both token files resolves to one value`, () => {
  const DECLARATION = /(--[\w-]+)\s*:\s*([^;]+);/g;
  const FRONTEND_TOKENS = "frontend/assets/css/base/variables.css";
  const ADMIN_TOKENS = "admin/assets/css/admin-base/variables.css";
  const COMPONENTS = "setup/STYLE_GUIDE/components.md";

  /** A rem length as px (1rem = 16px); any other value as its text, spaces removed. */
  function comparable(value) {
    const compact = value.replace(/\s+/g, "");
    const rem = /^(-?[\d.]+)rem$/.exec(compact);
    return rem ? `${Number(rem[1]) * 16}px` : compact;
  }

  /**
   * Custom properties of one token file: `tokens` maps name -> { value, line }.
   * `conflicts` lists each name declared again with another value, because the
   * map keeps one value only and would hide the other from every check below.
   */
  function declarations(css) {
    const tokens = new Map();
    const conflicts = [];
    for (const m of css.matchAll(DECLARATION)) {
      const [name, value, line] = [m[1], m[2].trim(), lineOf(css, m.index)];
      const first = tokens.get(name);
      if (first && comparable(first.value) !== comparable(value)) conflicts.push(`${name} (lines ${first.line} and ${line})`);
      tokens.set(name, { value, line });
    }
    return { tokens, conflicts };
  }

  const frontendFile = declarations(stripped(FRONTEND_TOKENS));
  const adminFile = declarations(stripped(ADMIN_TOKENS));
  const frontend = frontendFile.tokens;
  const admin = adminFile.tokens;
  const shared = [...admin.keys()].filter((name) => frontend.has(name));

  test("no token file declares a name with two values", () => {
    assert.deepEqual(frontendFile.conflicts, [], `${FRONTEND_TOKENS} declares a name twice with different values. Rule: ${GUIDE} §2.5.`);
    assert.deepEqual(adminFile.conflicts, [], `${ADMIN_TOKENS} declares a name twice with different values. Rule: ${GUIDE} §2.5.`);
  });

  test("a second value for one name is rejected", () => {
    assert.deepEqual(declarations("--a: 1px;\n--a: 2px;").conflicts, ["--a (lines 1 and 2)"]);
    assert.deepEqual(declarations("--a: 1rem;\n--a: 16px;").conflicts, []);
  });

  test("the shared-name scan finds names defined in both token files", () => {
    assert.ok(shared.length > 0, `No custom property is defined in both token files. Rule: ${GUIDE} §2.5.`);
  });

  for (const name of shared) {
    test(`${name} resolves to the same value in both token files`, () => {
      const a = admin.get(name);
      const f = frontend.get(name);
      assert.equal(
        comparable(a.value),
        comparable(f.value),
        `${ADMIN_TOKENS}:${a.line} sets ${name} to ${a.value}, but ${FRONTEND_TOKENS}:${f.line} sets it to ${f.value}. Rename the admin token with an --admin- prefix, or make the values equal. Rule: ${GUIDE} §2.5.`,
      );
    });
  }

  // The admin px sizes are written out in two guide files.
  const foundationsText = fs.readFileSync(path.join(REPO, GUIDE), "utf8");
  const componentsText = fs.readFileSync(path.join(REPO, COMPONENTS), "utf8");

  /** [name, value] pairs of the `--admin-text-*` px rows in the §2.5 table. */
  function tableSizes(guideText) {
    const section = guideText.split("### §2.5")[1]?.split("### §2.6")[0] ?? "";
    return [...section.matchAll(/^\| `(--admin-text-[\w-]+)` \| ([\d.]+px) \|/gm)].map((m) => [m[1], m[2]]);
  }

  /** [name, value] pairs of each "`--admin-text-x` is `Npx`" statement. */
  function sentenceSizes(guideText) {
    return [...guideText.matchAll(/`(--admin-text-[\w-]+)` is `([\d.]+px)`/g)].map((m) => [m[1], m[2]]);
  }

  /** The guide pairs whose value differs from the token file. */
  function wrongSizes(pairs) {
    return pairs.filter(([name, value]) => admin.get(name)?.value !== value);
  }

  test(`the §2.5 rows and ${ADMIN_TOKENS} list the same px text sizes`, () => {
    const rows = tableSizes(foundationsText);
    const pxTokens = [...admin].filter(([name, t]) => name.startsWith("--admin-text-") && t.value.endsWith("px")).map(([name]) => name);
    assert.ok(rows.length > 0, `No --admin-text-* px row was found. Rule: ${GUIDE} §2.5.`);
    assert.deepEqual(wrongSizes(rows), [], `A row differs from ${ADMIN_TOKENS}. Rule: ${GUIDE} §2.5.`);
    assert.deepEqual(rows.map(([name]) => name).sort(), pxTokens.sort(), `A px text token has no row, or a row has no token. Rule: ${GUIDE} §2.5.`);
  });

  test(`the sizes that ${COMPONENTS} states match ${ADMIN_TOKENS}`, () => {
    const stated = sentenceSizes(componentsText);
    assert.ok(stated.length > 0, `No --admin-text-* size was found in ${COMPONENTS}. Rule: ${GUIDE} §2.5.`);
    assert.deepEqual(wrongSizes(stated), [], `${COMPONENTS} differs from ${ADMIN_TOKENS}. Rule: ${GUIDE} §2.5.`);
  });

  test("a wrong size in either guide file is rejected", () => {
    const row = foundationsText.replace("| `--admin-text-xs` | 11px |", "| `--admin-text-xs` | 10px |");
    assert.deepEqual(wrongSizes(tableSizes(row)), [["--admin-text-xs", "10px"]]);
    const sentence = componentsText.replace("`--admin-text-small` is `12px`", "`--admin-text-small` is `13px`");
    assert.deepEqual(wrongSizes(sentenceSizes(sentence)), [["--admin-text-small", "13px"]]);
  });
});

// ── §2.5: admin font sizes use tokens, except the listed known gaps ──────────

describe(`${GUIDE} §2.5: admin font sizes use tokens, except the known gaps`, () => {
  const ADMIN_TOKENS = "admin/assets/css/admin-base/variables.css";

  // Admin sizes that no --admin-text-* token holds. Per file: each literal and
  // its count, with a reason. A new literal fails, and so does a count that is
  // no longer true. Remove an entry when its size gets a token.
  const SIZE_BASELINE = {
    "admin/auth/login.css": { sizes: { "1.75rem": 1 }, reason: "Sign-in card h1." },
    "admin/auth/register.css": { sizes: { "1.75rem": 1, "0.875em": 1 }, reason: "Sign-up card h1, and inline code that follows the text around it." },
    "admin/assets/css/wikipedia.css": { sizes: { "18px": 1 }, reason: "Drag handle glyph." },
    "admin/assets/css/analytics.css": { sizes: { "1.1rem": 1, "0.95rem": 1 }, reason: "Analytics section title and bot statistics line." },
    "admin/assets/css/admin-components/resources-list.css": { sizes: { "18px": 1, "15px": 1 }, reason: "Drag handle glyph and holding pen heading." },
    "admin/assets/css/admin-components/cards.css": { sizes: { "2rem": 1 }, reason: "Stat card figure." },
    "admin/assets/css/admin-components/tables.css": { sizes: { "10px": 1 }, reason: "Type badge." },
    "admin/assets/css/admin-base/typography.css": { sizes: { "1.5rem": 1, "1.1rem": 1 }, reason: "h1 and h3 sizes from the §2.5 table." },
    "admin/assets/css/admin-layout/sidebar.css": { sizes: { "1.1rem": 1 }, reason: "Sidebar brand." },
    "admin/assets/css/admin-layout/grid.css": { sizes: { "1.1rem": 1 }, reason: "Top bar page title (pages-and-admin.md §13.1)." },
    "admin/assets/css/admin-diagrams/arbor-panel-form.css": { sizes: { "0.75rem": 1 }, reason: "Arbor panel info line." },
    "admin/assets/css/admin-diagrams/maps-panel-form.css": { sizes: { "0.75rem": 1 }, reason: "Pin panel hint." },
    "admin/assets/css/admin-diagrams/maps-holding-pen-base.css": { sizes: { "0.75rem": 1 }, reason: "Toolbar button count." },
  };

  const SIZE_FILES = ALL_CSS.filter((rel) => rel.startsWith("admin/") && rel !== ADMIN_TOKENS);

  test("the size scan finds admin stylesheets, and every baseline entry is one of them", () => {
    assert.ok(SIZE_FILES.length > 0, `No admin stylesheet was scanned for font-size. Rule: ${GUIDE} §2.5.`);
    for (const [rel, entry] of Object.entries(SIZE_BASELINE)) {
      assert.ok(SIZE_FILES.includes(rel), `SIZE_BASELINE names ${rel}, which is not an admin stylesheet. Remove the entry. Rule: ${GUIDE} §2.5.`);
      assert.ok(entry.reason.trim().length > 0, `SIZE_BASELINE entry ${rel} has no reason. Rule: ${GUIDE} §2.5.`);
    }
  });

  for (const rel of SIZE_FILES) {
    test(`${rel} sets font sizes from a token, or is a listed gap`, () => {
      const css = stripped(rel);
      const left = { ...(SIZE_BASELINE[rel]?.sizes ?? {}) };
      for (const hit of sizeLiteralsIn(css)) {
        if (left[hit.value] > 0) {
          left[hit.value] -= 1;
          continue;
        }
        assert.fail(`${rel}:${lineOf(css, hit.index)} sets a font size of "${hit.value}", which no admin token holds. Use a --admin-text-* token from ${ADMIN_TOKENS}, or list the gap in SIZE_BASELINE with a reason. Rule: ${GUIDE} §2.5.`);
      }
      for (const [value, count] of Object.entries(left)) {
        assert.ok(count === 0, `SIZE_BASELINE lists ${value} in ${rel}, but the file no longer has ${count} of it. Update the entry. Rule: ${GUIDE} §2.5.`);
      }
    });
  }

  test("a literal size is caught, and a token or custom property is not", () => {
    const sizes = (css) => sizeLiteralsIn(css).map((h) => h.value);
    assert.deepEqual(sizes("a {\n  font-size: 14px;\n}"), ["14px"]);
    assert.deepEqual(sizes("a { font: 600 0.875rem/1.4 serif; }"), ["0.875rem"]);
    assert.deepEqual(sizes("a { font-size: var(--x, 14px); }"), ["14px"]);
    assert.deepEqual(sizes("a { font-size: var(--admin-text-small); }"), []);
    assert.deepEqual(sizes("a { font: var(--admin-font-weight-semibold) var(--admin-text-small) serif; }"), []);
    assert.deepEqual(sizes(":root { --timeline-label-font-size: 0.75rem; }"), []);
  });
});

// ── §2.5: the admin root keeps the browser font size ─────────────────────────

describe(`${GUIDE} §2.5: the admin 14px text size sits on body, not on the root`, () => {
  const ADMIN_CSS = ALL_CSS.filter((rel) => rel.startsWith("admin/"));
  const ROOT_SELECTOR = /^(html|:root|\.admin-app|html\.admin-app)$/;

  /** Index of each rule whose selector is the root and that sets a font size. */
  function rootFontSizes(css) {
    return [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)]
      .filter((m) => m[1].split(",").some((s) => ROOT_SELECTOR.test(s.trim())))
      .filter((m) => /(^|;)\s*font(-size)?\s*:/.test(m[2]))
      .map((m) => m.index + m[1].length - m[1].trimStart().length);
  }

  test("no admin rule sets a font size on the root", () => {
    assert.ok(ADMIN_CSS.length > 0, `No admin stylesheet was scanned. Rule: ${GUIDE} §2.5.`);
    for (const rel of ADMIN_CSS) {
      const css = stripped(rel);
      for (const index of rootFontSizes(css)) {
        assert.fail(`${rel}:${lineOf(css, index)} sets a font size on the admin root, which shrinks every rem size. Set it on .admin-app body. Rule: ${GUIDE} §2.5.`);
      }
    }
  });

  test(".admin-app body sets the body text size", () => {
    assert.match(
      stripped("admin/assets/css/admin-base/typography.css"),
      /\.admin-app body\s*\{\s*font-size:\s*var\(--admin-text-body\);/,
      `typography.css must set the admin text size on .admin-app body. Rule: ${GUIDE} §2.5.`,
    );
  });

  test("a font size on the root is caught, and one on body is not", () => {
    assert.equal(rootFontSizes(".admin-app {\n    font-size: 14px;\n}").length, 1);
    assert.equal(rootFontSizes("a {}\nhtml { font: 14px serif; }").length, 1);
    assert.equal(rootFontSizes(".admin-app body { font-size: 14px; }").length, 0);
  });
});

// ── §2.5: admin base rules never outrank a component class ───────────────────

describe(`${GUIDE} §2.5: admin base element rules lose to a component class`, () => {
  const BASE_FILES = ["reset.css", "typography.css"].map((f) => `admin/assets/css/admin-base/${f}`);
  // `.admin-app button` outranks `.admin-btn--primary`. `body` is exempt: it
  // sets the text size, and no component class sits on it.
  const HEAVY = /(^|[,}]\s*)\.admin-app\s+(?!body\b)[a-z][a-z0-9]*\b/g;
  const heavyIn = (css) => [...css.matchAll(HEAVY)].map((m) => m.index + m[1].length);

  for (const rel of BASE_FILES) {
    test(`${rel} wraps the root class in :where() for element rules`, () => {
      const css = stripped(rel);
      for (const index of heavyIn(css)) {
        assert.fail(`${rel}:${lineOf(css, index)} outranks component classes. Write :where(.admin-app) before the element. Rule: ${GUIDE} §2.5.`);
      }
    });
  }

  test("every admin page that loads admin.css has the admin-app class", () => {
    const pages = fs.readdirSync(path.join(REPO, "admin"), { recursive: true })
      .filter((f) => f.endsWith(".html"))
      .filter((f) => /href="[^"]*css\/admin\.css"/.test(fs.readFileSync(path.join(REPO, "admin", f), "utf8")));
    assert.ok(pages.length > 0, `No admin page loads admin.css. Rule: ${GUIDE} §2.5.`);
    for (const f of pages) {
      assert.match(fs.readFileSync(path.join(REPO, "admin", f), "utf8"), /<html[^>]*class="[^"]*\badmin-app\b/,
        `admin/${f}:1 loads admin.css without class="admin-app" on <html>, so the base styles do not apply. Rule: ${GUIDE} §2.5.`);
    }
  });

  test("a heavy element rule is caught, and a :where or class rule is not", () => {
    assert.equal(heavyIn(".admin-app h1,\n.admin-app ul { }").length, 2);
    assert.equal(heavyIn(":where(.admin-app) h1, .admin-app .admin-h1, .admin-app body { }").length, 0);
  });
});

// ── §2.6: font-weight is a token, never a literal 500, 600 or 700 (CSS-2) ────

describe(`${GUIDE} §2.6: font-weight is a token (CSS-2)`, () => {
  // The token files define the weights, so they hold the numbers.
  const WEIGHT_FILES = ALL_CSS.filter((rel) => !rel.endsWith("variables.css"));

  test("the weight scan finds stylesheets", () => {
    assert.ok(WEIGHT_FILES.length > 0, `No stylesheets were scanned for font-weight. Rule: ${GUIDE} §2.6 (CSS-2).`);
  });

  for (const rel of WEIGHT_FILES) {
    test(`${rel} uses weight tokens, not literals`, () => {
      const css = outsideFontFaces(stripped(rel));
      for (const hit of weightLiteralsIn(css)) {
        assert.fail(`${rel}:${lineOf(css, hit.index)} has the literal "${hit.value}". Use var(--font-weight-…) or var(--admin-font-weight-…) from variables.css, or inherit. Rule: ${GUIDE} §2.6, CSS-2.`);
      }
    });
  }

  test("a literal weight is caught, and a token or inherit is not", () => {
    const weights = (css) => weightLiteralsIn(css).map((h) => h.value);
    assert.deepEqual(weights("a { font-weight: bold; }"), ["bold"]);
    assert.deepEqual(weights("a { font-weight: 400; }"), ["400"]);
    assert.deepEqual(weights("a { font: 600 1rem serif; }"), ["600"]);
    assert.deepEqual(weights("a { font-weight: var(--admin-font-weight-semibold); }"), []);
    assert.deepEqual(weights("a { font-weight: inherit; }"), []);
    assert.deepEqual(weights("a { font: var(--admin-font-weight-bold) 1rem serif; }"), []);
    assert.deepEqual(weights("a { font-size: 1000px; }"), []);
  });
});

// ── §2.5, §2.6: admin HTML and JS use the admin font tokens (CSS-2) ──────────

describe(`${GUIDE} §2.5, §2.6: admin HTML and JS hold no literal weight or px size`, () => {
  // Covers CSS text (font-weight: 600) and JS style assignments (style.fontWeight = '600').
  // rem sizes are not matched: §2.5 keeps them out of the px scan.
  const LITERAL_FONT = /font-weight\s*:\s*(500|600|700)\b|fontWeight\s*=\s*["']?(500|600|700)\b|font-size\s*:\s*[\d.]+px|fontSize\s*=\s*["'][\d.]+px/g;

  /** Every .html and .js file below `relDir`, skipping tests, as repo-relative paths. */
  function sourceFilesUnder(relDir) {
    const out = [];
    for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
      const rel = path.posix.join(relDir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === "tests") continue;
        out.push(...sourceFilesUnder(rel));
      } else if (/\.(html|js)$/.test(entry.name)) {
        out.push(rel);
      }
    }
    return out;
  }

  /** The literal weight or px size in a piece of text, in order. */
  function literalsIn(text) {
    return [...text.matchAll(LITERAL_FONT)].map((m) => m[0]);
  }

  const ADMIN_SOURCE = sourceFilesUnder("admin");

  test("the admin scan finds HTML and JS files", () => {
    assert.ok(ADMIN_SOURCE.length > 0, `No admin HTML or JS file was scanned. Rule: ${GUIDE} §2.6 (CSS-2).`);
  });

  for (const rel of ADMIN_SOURCE) {
    test(`${rel} uses admin font tokens, not literals`, () => {
      const text = fs.readFileSync(path.join(REPO, rel), "utf8");
      for (const m of text.matchAll(LITERAL_FONT)) {
        assert.fail(`${rel}:${lineOf(text, m.index)} has the literal "${m[0]}". Use var(--admin-font-weight-…) or a --admin-text-… size from admin/assets/css/admin-base/variables.css. Rule: ${GUIDE} §2.5, §2.6 (CSS-2).`);
      }
    });
  }

  test("a literal weight or px size is caught, and a token is not", () => {
    assert.deepEqual(literalsIn("s.style.cssText = 'font-size:13px;font-weight:600;';"), ["font-size:13px", "font-weight:600"]);
    assert.deepEqual(literalsIn("t.style.fontWeight = '500'; u.style.fontSize = \"12px\";"), ["fontWeight = '500", 'fontSize = "12px']);
    assert.deepEqual(literalsIn("font-weight:var(--admin-font-weight-medium);font-size:var(--admin-text-small);"), []);
  });
});

// ── §4.1: media widths are the documented set ────────────────────────────────

describe(`${GUIDE} §4.1: @media widths are the documented breakpoints`, () => {
  const WIDTH = /\((min|max)-width:\s*([\d.]+)px\)/g;

  for (const rel of ALL_CSS) {
    test(`${rel} uses documented breakpoints`, () => {
      const css = stripped(rel);
      for (const m of css.matchAll(/@media[^{]*/g)) {
        for (const w of m[0].matchAll(WIDTH)) {
          const allowed = w[1] === "min" ? MIN_WIDTHS : MAX_WIDTHS;
          assert.ok(
            allowed.has(Number(w[2])),
            `${rel}:${lineOf(css, m.index)} has @media (${w[1]}-width: ${w[2]}px), which variables.css does not document. Rule: ${GUIDE} §4.1.`,
          );
        }
      }
    });
  }
});

// ── §1.7: the public site never reads an admin token (D-017) ─────────────────

describe(`${GUIDE} §1.7: frontend stylesheets hold no --admin- token`, () => {
  for (const rel of ALL_CSS.filter((f) => f.startsWith("frontend/"))) {
    test(`${rel} has no --admin-`, () => {
      const css = stripped(rel);
      const at = css.indexOf("--admin-");
      assert.ok(at === -1, `${rel}:${lineOf(css, at)} contains --admin-. Rule: ${GUIDE} §1.7 (D-017).`);
    });
  }
});

describe(`${GUIDE} §5.2: every page with a sidebar has the footer`, () => {
    const pages = fs
        .readdirSync(path.join(REPO, "frontend"), { recursive: true })
        .filter((file) => file.endsWith(".html"))
        .map((file) => `frontend/${file}`)
        .filter((file) => fs.readFileSync(path.join(REPO, file), "utf8").includes('id="sidebar"'));
    const hasFooter = (html) =>
        /<footer[\s>]/.test(html) && html.includes("/css/layout/footer.css") && html.includes("Published by");

    test("the scan finds the pages", () => {
        assert.ok(pages.includes("frontend/index.html"));
        assert.ok(!hasFooter(fs.readFileSync(path.join(REPO, "frontend/index.html"), "utf8").replace("<footer>", "<div>")));
    });

    for (const file of pages) {
        test(`${file} has the footer`, () => {
            const html = fs.readFileSync(path.join(REPO, file), "utf8");
            assert.ok(hasFooter(html), `§5.2: ${file} needs the footer, footer.css and the publisher line (${GUIDE})`);
        });
    }
});

describe(`${GUIDE} §5.2: the footer does not print`, () => {
    // Each file sets `display` on its own element and loads after
    // navigation.css, so it needs its own print rule.
    for (const [file, selector] of [
        ["frontend/assets/css/layout/footer.css", "body > footer:has(.footer__center)"],
        ["frontend/assets/css/components/sidebar.css", ".sidebar__toggle"],
    ]) {
        test(`${file} hides ${selector} in print`, () => {
            const [, ...printBlocks] = stripped(file).split("@media print");
            const rule = `${selector} {`;
            const after = printBlocks.join("").split(rule)[1] ?? "";
            assert.match(
                after.split("}")[0],
                /display:\s*none/,
                `§5.2: ${file} must hide ${selector} in print (${GUIDE})`,
            );
        });
    }
});

describe(`${GUIDE} §5.2: created and edited dates lines are italic`, () => {
    const isItalic = (css, selector) =>
        /font-style:\s*italic/.test((css.split(`\n${selector} {`)[1] ?? "").split("}")[0]);

    for (const [file, selector] of [
        ["frontend/assets/css/layout/footer.css", ".created-edited-line"],
        ["frontend/assets/css/pages/evidence.css", ".evidence-dates"],
        ["frontend/assets/css/pages/evidence.css", ".evidence-record"],
    ]) {
        test(`${file} sets ${selector} in italic`, () => {
            const css = stripped(file);
            assert.ok(isItalic(css, selector), `§5.2: ${file} must set ${selector} in italic (${GUIDE})`);
            assert.ok(!isItalic(css.replaceAll("italic", "normal"), selector));
        });
    }
});

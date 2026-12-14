// Guide test for setup/STYLE_GUIDE/foundations.md.
//
// This file does not test behaviour. It reads every stylesheet under
// frontend/ and admin/ as text and fails when a stylesheet breaks a rule that
// the style guide states. Each failure message names the rule, the file and
// line, and the style guide section. Each exception has a one-line reason, and
// a stale exception fails the test. The §2.5 block also compares the admin text
// sizes written in foundations.md and components.md with the admin token file,
// and checks that no admin rule sets the rem base.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/STYLE_GUIDE/foundations.md";

/** Every .css file below `relDir`, as repo-relative paths. */
function cssFilesUnder(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "tests") continue;
      out.push(...cssFilesUnder(rel));
    } else if (entry.name.endsWith(".css")) {
      out.push(rel);
    }
  }
  return out;
}

const ALL_CSS = [...cssFilesUnder("frontend"), ...cssFilesUnder("admin")];

/** CSS text with comments blanked, so positions and line numbers stay the same. */
function stripped(rel) {
  return fs.readFileSync(path.join(REPO, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// Files that may hold a colour literal, with the reason (D-057, D-080).
const COLOUR_FILES = {
  "frontend/assets/css/base/variables.css": "The public colour tokens are defined here.",
  "admin/assets/css/admin-base/variables.css": "The admin colour tokens are defined here.",
  "admin/assets/css/admin-diagrams/timeline-tokens.css": "Frontend-named tokens for the timeline editor (D-057).",
  "admin/assets/css/admin-diagrams/maps-tokens.css": "Frontend-named tokens for the maps editor (D-057).",
  "admin/assets/css/admin-diagrams/arbor-tokens.css": "Frontend-named tokens for the arbor editor (D-080).",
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

  for (const rel of ALL_CSS.filter((f) => !f.endsWith("variables.css") && !/-tokens\.css$/.test(f))) {
    test(`${rel} sets font-family from a token`, () => {
      const css = stripped(rel);
      for (const m of css.matchAll(FAMILY)) {
        const value = m[1].trim();
        const ok = value === "inherit" || /^var\(--[\w-]+\)$/.test(value);
        assert.ok(ok, `${rel}:${lineOf(css, m.index)} sets font-family: ${value}. Use a var(--…) token or inherit. Rule: ${GUIDE} §2.1.`);
      }
    });
  }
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

// ── §2.6: font-weight is a token, never a literal 500, 600 or 700 (CSS-2) ────

describe(`${GUIDE} §2.6: font-weight is a token (CSS-2)`, () => {
  const LITERAL_WEIGHT = /font-weight:\s*(500|600|700)\b/g;

  // The token files define the weights, so they hold the numbers.
  const WEIGHT_FILES = ALL_CSS.filter((rel) => !rel.endsWith("variables.css"));

  test("the weight scan finds stylesheets", () => {
    assert.ok(WEIGHT_FILES.length > 0, `No stylesheets were scanned for font-weight. Rule: ${GUIDE} §2.6 (CSS-2).`);
  });

  for (const rel of WEIGHT_FILES) {
    test(`${rel} uses weight tokens, not literals`, () => {
      const css = stripped(rel);
      for (const m of css.matchAll(LITERAL_WEIGHT)) {
        assert.fail(`${rel}:${lineOf(css, m.index)} has the literal "${m[0]}". Use var(--font-weight-…) or var(--admin-font-weight-…) from variables.css. Rule: ${GUIDE} §2.6, CSS-2.`);
      }
    });
  }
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

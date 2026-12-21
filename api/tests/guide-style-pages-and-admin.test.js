// Guide test for setup/STYLE_GUIDE/pages-and-admin.md.
//
// This file does not test behaviour. It reads every stylesheet under
// frontend/ and admin/ as text and fails when a stylesheet breaks a rule that
// the style guide states. Each failure message names the rule, the file and
// line, and the style guide section.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/STYLE_GUIDE/pages-and-admin.md";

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

// ── §11.5: stylesheets select by class, never by ID ──────────────────────────

describe(`${GUIDE} §11.5: no ID selectors`, () => {
  // The text before a `{`. A declaration value such as `#fff` ends in `;` or
  // `}`, never `{`, so the selector scan skips it. At-rule lines are skipped.
  const SELECTOR = /(?:^|[;{}])\s*([^;{}@]+)\{/g;

  for (const rel of ALL_CSS) {
    test(`${rel} has no ID selector`, () => {
      const css = stripped(rel);
      for (const m of css.matchAll(SELECTOR)) {
        const hit = m[1].match(/#[A-Za-z_-]/);
        if (!hit) continue;
        assert.fail(`${rel}:${lineOf(css, m.index + m[0].indexOf(m[1]) + hit.index)} selects by ID "${m[1].trim()}". Select by class. Rule: ${GUIDE} §11.5 (CSS-5).`);
      }
    });
  }
});

// ── §13.1: the page title in the admin top bar ───────────────────────────────

describe(`${GUIDE} §13.1: admin page title`, () => {
  const TITLE_SELECTOR = ".admin-topbar__title";
  const TITLE_DECLARATIONS = ["font-size: 1.1rem", "font-weight: var(--admin-font-weight-semibold)"];
  const RULE = /([^{}]+)\{([^{}]*)\}/g;

  /** Every rule in `css` (comments stripped) as { selectors, body, line }. */
  function rulesIn(css) {
    return [...css.matchAll(RULE)].map((m) => {
      const selector = m[1].split(";").pop().trim();
      return {
        selectors: selector.split(",").map((s) => s.trim()),
        body: m[2],
        line: lineOf(css, css.indexOf(selector, m.index)),
      };
    });
  }

  /** Rules that select the title as `.admin-topbar h1`. The title is a class, so this selector is banned. */
  function topbarH1Rules(css) {
    return rulesIn(css).filter((r) => r.selectors.some((s) => /^\.admin-topbar\s+h1\b/.test(s)));
  }

  /** The TITLE_DECLARATIONS that a rule body does not contain. */
  function missingTitleDeclarations(body) {
    const flat = body.replace(/\s+/g, " ");
    return TITLE_DECLARATIONS.filter((d) => !flat.includes(d));
  }

  test("the scan finds the admin stylesheets", () => {
    const adminCss = cssFilesUnder("admin");
    assert.ok(adminCss.length > 0, `No admin stylesheets found. Rule: ${GUIDE} §13.1.`);
    assert.ok(adminCss.includes("admin/assets/css/admin-layout/grid.css"), `grid.css is missing from the scan. Rule: ${GUIDE} §13.1.`);
  });

  test(`grid.css sets "${TITLE_SELECTOR}" to 1.1rem, weight 600`, () => {
    const rel = "admin/assets/css/admin-layout/grid.css";
    const rule = rulesIn(stripped(rel)).find((r) => r.selectors.includes(TITLE_SELECTOR));
    assert.ok(rule, `${rel} has no rule for "${TITLE_SELECTOR}". Rule: ${GUIDE} §13.1 (page title).`);
    const missing = missingTitleDeclarations(rule.body);
    assert.equal(
      missing.length,
      0,
      `${rel}:${rule.line} "${TITLE_SELECTOR}" lacks ${missing.join(", ")}. Rule: ${GUIDE} §13.1 (page title is 1.1rem, weight 600).`,
    );
  });

  for (const rel of cssFilesUnder("admin")) {
    test(`${rel} has no .admin-topbar h1 rule`, () => {
      const [hit] = topbarH1Rules(stripped(rel));
      if (hit) {
        assert.fail(`${rel}:${hit.line} styles the page title as "${hit.selectors.join(", ")}". The title is "${TITLE_SELECTOR}". Rule: ${GUIDE} §13.1 (page title).`);
      }
    });
  }

  test("self-test: the h1 scan flags a `.admin-topbar h1` rule", () => {
    const hits = topbarH1Rules(".admin-topbar h1 {\n  font-size: 1.25rem;\n}\n");
    assert.equal(hits.length, 1);
    assert.equal(hits[0].line, 1);
  });

  test("self-test: the title check flags a rule without weight 600", () => {
    assert.deepEqual(missingTitleDeclarations("font-size: 1.1rem;"), [TITLE_DECLARATIONS[1]]);
  });
});

// ── Manuscripts (plan §2.9) ──────────────────────────────────────────────────
const fsMs = require("fs");
const pathMs = require("path");
const readMs = (rel) => {
  const full = pathMs.resolve(__dirname, "..", "..", rel);
  return fsMs.existsSync(full) ? fsMs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (rule, file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE}, ${rule}.`;

const MS_ADMIN_PAGE = "admin/manuscripts/index.html";
const MS_ADMIN_CSS = "admin/assets/css/manuscripts.css";
const manuscriptsAdminHolds = (html, css, js) =>
  html.includes("admin-layout.js") &&
  !/class="[^"]*admin-sidebar/.test(html) &&
  (html.includes("Manuscripts") || js.includes("Manuscripts")) &&
  css.length > 0 &&
  !/(?:^|[;{}])\s*#[A-Za-z_-][^{]*\{/.test(css.replace(/\/\*[\s\S]*?\*\//g, ""));

describe(`${GUIDE} §13.2: Manuscripts backend page`, () => {
  test("the page takes the admin shell, holds no sidebar markup, and its CSS selects by class", () => {
    const html = readMs(MS_ADMIN_PAGE);
    const css = readMs(MS_ADMIN_CSS);
    const js = readMs("admin/assets/js/admin-manuscripts.js");
    assert.ok(manuscriptsAdminHolds(html, css, js), msgMs("§13.2", MS_ADMIN_PAGE, html, "admin-layout.js"));
  });
  test("copied sidebar markup or an ID selector is rejected", () => {
    const html = readMs(MS_ADMIN_PAGE);
    const css = readMs(MS_ADMIN_CSS);
    const js = readMs("admin/assets/js/admin-manuscripts.js");
    assert.ok(!manuscriptsAdminHolds(`${html}\n<nav class="admin-sidebar"></nav>`, css, js));
    assert.ok(!manuscriptsAdminHolds(html, `${css}\n#manuscripts-table { color: red; }`, js));
  });
});

// ── Pictures guide rows (plan §2.10) ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/STYLE_GUIDE/pages-and-admin.md";
  const FILES_PIC = {"guide": "setup/STYLE_GUIDE/pages-and-admin.md", "page": "admin/pictures/index.html"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.guide.includes("`pictures/index.html`") && t.guide.includes("thumbnail grid") &&
    t.page.includes("pictures"));
  describe(`${GUIDE_PIC} §13.2: Pictures page layout row`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, §13.2: Pictures page layout row.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, §13.2: Pictures page layout row.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["guide", "thumbnail grid", "thumbnail table"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, §13.2: Pictures page layout row.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, §13.2: Pictures page layout row.`);
      }
    });
  });
}

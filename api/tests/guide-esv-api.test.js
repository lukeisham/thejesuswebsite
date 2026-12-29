// Guide test for setup/ARCHITECTURE/esv-api.md, plus the page stylesheet row of
// setup/ARCHITECTURE/public-components.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that a guide states. Each failure message names the
// rule, the file and line, and the guide. Each exception has a one-line reason.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/esv-api.md";
const PUBLIC_COMPONENTS = "setup/ARCHITECTURE/public-components.md";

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

// Repo-relative paths of every file under `dir` with one of `exts`.
function listFiles(dir, exts) {
  const found = [];
  for (const entry of fs.readdirSync(path.join(REPO, dir), { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) found.push(...listFiles(rel, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) found.push(rel);
  }
  return found;
}

const BROWSER_FILES = [
  ...listFiles("frontend", [".js", ".html"]),
  ...listFiles("admin", [".js", ".html"]),
];
const FRONTEND_HTML = listFiles("frontend", [".html"]);
// Shipped files only: a test that names retired markup builds no page.
const SHIPPED_FILES = [
  ...listFiles("frontend", [".js", ".html"]),
  ...listFiles("admin", [".js", ".html"]),
].filter((f) => !f.includes("/tests/"));
// Shipped scripts only: a test that names the guide rules builds no page.
const FRONTEND_JS = listFiles("frontend", [".js"]).filter((f) => !f.includes("/tests/"));

// ── Row 1: the browser reaches ESV only through getEsvPassage() ───────────────

// The one browser file that may name the ESV proxy path.
const ESV_CLIENT = "frontend/assets/js/api.js";
const ESV_DIRECT = /api\.esv\.org|\/esv(?![\w-])/g;
const ESV_KEY = /ESV_API_KEY/g;

describe(`${GUIDE} row 1: browser reaches ESV only through api.js`, () => {
  test("finds browser files to scan", () => {
    assert.ok(BROWSER_FILES.length > 0, `frontend/:1 holds no .js or .html file. Rule: ${GUIDE}, Cross-module behaviour row 1.`);
    assert.ok(BROWSER_FILES.includes(ESV_CLIENT), `${ESV_CLIENT}:1 not found. Rule: ${GUIDE}, Cross-module behaviour row 1.`);
  });

  test("only api.js names api.esv.org or /esv/", () => {
    const hits = [];
    for (const file of BROWSER_FILES) {
      if (file === ESV_CLIENT) continue;
      const text = read(file);
      for (const m of text.matchAll(ESV_DIRECT)) hits.push(`${file}:${lineOf(text, m.index)}`);
    }
    assert.deepEqual(
      hits,
      [],
      `ESV API call outside getEsvPassage() at ${hits.join(", ")}. ` +
        `Call getEsvPassage() from ${ESV_CLIENT} instead. Rule: ${GUIDE}, Cross-module behaviour row 1.`
    );
  });

  test("ESV_API_KEY appears in no browser file", () => {
    const hits = [];
    for (const file of BROWSER_FILES) {
      const text = read(file);
      for (const m of text.matchAll(ESV_KEY)) hits.push(`${file}:${lineOf(text, m.index)}`);
    }
    assert.deepEqual(
      hits,
      [],
      `ESV_API_KEY found at ${hits.join(", ")}. The key stays on the server. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 1.`
    );
  });
});

// ── Row 2: each reference is one link, with no retired verse markup ───────────

const RETIRED_MARKUP = /\bdata-esv-ref\b|\besv_verse\.js\b/g;
const retiredHits = (text) => [...text.matchAll(new RegExp(RETIRED_MARKUP.source, "g"))];

describe(`${GUIDE} row 2: no retired data-esv-ref markup or verse script`, () => {
  test("finds shipped files to scan", () => {
    assert.ok(SHIPPED_FILES.length > 0, `frontend/:1 holds no shipped file. Rule: ${GUIDE}, Cross-module behaviour row 2.`);
    assert.ok(SHIPPED_FILES.includes("frontend/assets/js/utils/esv-link-guard.js"), `${GUIDE}:1 has no shipped scan of the guard. Rule: ${GUIDE}, row 2.`);
  });

  test("the retired-markup scan finds both retired names", () => {
    assert.equal(retiredHits('<p data-esv-ref="John 3:16">John 3:16</p>').length, 1);
    assert.equal(retiredHits('<script src="/assets/js/esv_verse.js"></script>').length, 1);
  });

  test("no shipped file carries data-esv-ref or loads esv_verse.js", () => {
    const hits = [];
    for (const file of SHIPPED_FILES) {
      const text = code(file);
      for (const m of retiredHits(text)) hits.push(`${file}:${lineOf(text, m.index)}`);
    }
    assert.deepEqual(
      hits,
      [],
      `Retired verse markup at ${hits.join(", ")}. A verse shows once, as an esv.org link. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 2.`
    );
    assert.equal(fs.existsSync(path.join(REPO, "frontend/assets/js/esv_verse.js")), false,
      `frontend/assets/js/esv_verse.js is present. Rule: ${GUIDE}, Cross-module behaviour row 2.`);
  });
});

// ── Row 3: main.js wires the guard and tooltip ────────────────────────────────

const MAIN = "frontend/assets/js/main.js";
const GUARD_IMPORT = /import\s*\{[^}]*\binitEsvLinkGuard\b[^}]*\}\s*from\s*["'][^"']*esv-link-guard\.js["']/;
const TOOLTIP_IMPORT = /import\s*\{[^}]*\binitEsvVerseTooltip\b[^}]*\}\s*from\s*["'][^"']*esv-verse-tooltip\.js["']/;

describe(`${GUIDE} row 3: main.js imports and calls the guard and tooltip`, () => {
  test("main.js imports and calls initEsvLinkGuard", () => {
    const text = code(MAIN);
    assert.ok(GUARD_IMPORT.test(text) && /\binitEsvLinkGuard\(/.test(text),
      `${MAIN}:1 does not import and call initEsvLinkGuard. No page has the unreachable notice. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 3.`);
  });

  test("main.js imports and calls initEsvVerseTooltip", () => {
    const text = code(MAIN);
    assert.ok(TOOLTIP_IMPORT.test(text) && /\binitEsvVerseTooltip\(/.test(text),
      `${MAIN}:1 does not import and call initEsvVerseTooltip. No page shows the ESV text. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 3.`);
  });
});

// ── Row 6: both policies allow the browser probe of esv.org ──────────────────

const NGINX_HTTP = "deploy/nginx-http.conf";
const SECURITY_HEADERS = "api/middleware/security-headers.js";
const PROBE_HOST = "https://www.esv.org";

/** True when a policy names the probe host in its connect-src directive. */
function policyAllowsProbe(text) {
  return /connect-src[^;]*https:\/\/www\.esv\.org[^;]*/.test(text);
}

describe(`${GUIDE} row 6: both page policies allow the esv.org probe`, () => {
  test("the policy check finds a missing host", () => {
    assert.equal(policyAllowsProbe("connect-src 'self';"), false);
    assert.equal(policyAllowsProbe(`connect-src 'self' ${PROBE_HOST};`), true);
  });

  test("deploy/nginx-http.conf allows the probe", () => {
    assert.ok(policyAllowsProbe(read(NGINX_HTTP)),
      `${NGINX_HTTP}:1 blocks the browser probe. Rule: ${GUIDE}, Cross-module behaviour row 6.`);
  });

  test("api/middleware/security-headers.js allows the probe", () => {
    assert.ok(policyAllowsProbe(read(SECURITY_HEADERS)),
      `${SECURITY_HEADERS}:1 blocks the browser probe. Rule: ${GUIDE}, Cross-module behaviour row 6.`);
  });
});

// ── Rows 7 and 8: the path and the response shape ─────────────────────────────

const SERVER = "api/server.js";
const ROUTE = "api/routes/esv.js";
const HELPER = "api/lib/passage-reference.js";
const EVIDENCE_CHECKS = "api/lib/evidence-update-checks.js";
const TOOLTIP = "frontend/assets/js/utils/esv-verse-tooltip.js";

/** The first match of `pattern` in the code of `file`. A miss fails with the rule. */
function required(file, pattern, row, what) {
  const text = code(file);
  const match = text.match(pattern);
  assert.ok(match, `${file}:1 has no ${what}. Rule: ${GUIDE}, Cross-module behaviour row ${row}.`);
  return { match, where: `${file}:${lineOf(text, match.index)}` };
}

describe(`${GUIDE} row 7: the browser path reaches the route`, () => {
  test("getEsvPassage requests /esv/passage", () => {
    required(ESV_CLIENT, /function getEsvPassage\([^)]*\) \{(?:(?!\n\})[\s\S])*?request\(`\/esv\/passage\?q=/, 7, "request of /esv/passage in getEsvPassage()");
  });

  test("server.js mounts /esv behind publicReadLimit", () => {
    required(SERVER, /app\.use\(\s*["']\/esv["'],\s*publicReadLimit,\s*require\(["']\.\/routes\/esv["']\)\)/, 7, "/esv mount with publicReadLimit");
  });

  test("the route answers /passage", () => {
    required(ROUTE, /router\.get\(\s*["']\/passage["']/, 7, "GET /passage");
  });
});

describe(`${GUIDE} row 8: the response reaches the tooltip`, () => {
  test("the route body has a text field", () => {
    required(ROUTE, /const result = \{[^}]*\btext\b[^}]*\};/, 8, "result object with text");
    required(ROUTE, /res\.json\(result\)/, 8, "res.json(result)");
  });

  test("api.js passes the body on as data", () => {
    required(ESV_CLIENT, /const data = await res\.json\(\);[\s\S]*?return \{ data, error: null \};/, 8, "body returned as data");
    required(ESV_CLIENT, /function getEsvPassage\([^)]*\) \{(?:(?!\n\})[\s\S])*?return request\(/, 8, "unchanged return of request()");
  });

  test("the tooltip calls getEsvPassage and reads data.text", () => {
    required(TOOLTIP, /getEsvPassage\(/, 8, "getEsvPassage call");
    required(TOOLTIP, /\.then\(\(\{ data, error \}\) =>/, 8, "read of data and error");
    required(TOOLTIP, /data\??\.text/, 8, "read of data.text");
  });
});

// ── Row 9: static references pass the route allowlist ─────────────────────────

describe(`${GUIDE} row 9: static references pass the route allowlist`, () => {
  test("every static esv.org link reference passes", () => {
    const limit = Number(required(HELPER, /MAX_PASSAGE_REFERENCE_LENGTH = (\d+);/, 9, "reference length limit").match[1]);
    const allow = new RegExp(required(HELPER, /PASSAGE_REFERENCE_PATTERN = \/(\^.*?\$)\/;/, 9, "reference allowlist").match[1]);
    let checked = 0;
    const hits = [];
    for (const file of FRONTEND_HTML) {
      const text = code(file);
      for (const m of text.matchAll(/href="https:\/\/www\.esv\.org\/([^"]*)"/g)) {
        checked++;
        const reference = decodeURIComponent(m[1]).replace(/\+/g, " ").replace(/\/+$/, "").trim();
        if (!reference || reference.length > limit || !allow.test(reference)) {
          hits.push(`${file}:${lineOf(text, m.index)} "${m[1]}"`);
        }
      }
    }
    assert.ok(checked > 0, `frontend/about.html:1 no static esv.org link found. Rule: ${GUIDE}, Cross-module behaviour row 9.`);
    assert.deepEqual(hits, [], `${HELPER} refuses these references. Rule: ${GUIDE}, Cross-module behaviour row 9.`);
  });
});

// The route and the evidence save must both use the one check in the helper.
// A copy of the pattern in either file would let the two drift apart.
describe(`${GUIDE} row 9: one passage check for the route and the evidence save`, () => {
  test("esv.js and the evidence checks import the helper", () => {
    required(ROUTE, /const \{[^}]*\bisPassageReference\b[^}]*\} = require\(["']\.\.\/lib\/passage-reference["']\)/, 9, "import of isPassageReference from the helper");
    required(EVIDENCE_CHECKS, /const \{[^}]*\bfindBadPassageField\b[^}]*\} = require\(["']\.\/passage-reference["']\)/, 9, "import of findBadPassageField from the helper");
  });

  test("the pattern text exists only in the helper", () => {
    const pattern = /\\w\\s\.:,/;
    const sources = listFiles("api", [".js"]).filter((f) => !f.includes("/tests/"));
    const hits = sources.filter((f) => pattern.test(code(f)));
    assert.ok(hits.includes(HELPER), `${HELPER}:1 does not hold the passage pattern. Rule: ${GUIDE}, Cross-module behaviour row 9.`);
    assert.deepEqual(
      hits,
      [HELPER],
      `The passage pattern is copied outside ${HELPER} in ${hits.filter((f) => f !== HELPER).join(", ")}. ` +
        `Use the helper instead. Rule: ${GUIDE}, Cross-module behaviour row 9.`
    );
  });
});

// ── Row 10: each text surface calls the shared verse-link builder ─────────────

const VERSE_LINKS = "frontend/assets/js/utils/verse-links.js";
const GUARD = "frontend/assets/js/utils/esv-link-guard.js";
const ESV_HOST = /www\.esv\.org/;

// Each file that turns body or plain text into links must import and call linkVerseReferences.
const LINK_CALLERS = [
  "frontend/assets/js/utils/rich-text.js",
  "frontend/assets/js/utils/footnotes.js",
  "frontend/assets/js/essay-detail.js",
  "frontend/assets/js/response-detail.js",
  "frontend/assets/js/historiography-detail.js",
  "frontend/assets/js/collection-item-render.js",
  "frontend/assets/js/manuscripts.js",
];

// Each file that builds a passage address must import and call esvPassageUrl.
const ADDRESS_CALLERS = [
  "frontend/assets/js/evidence-detail.js",
  "frontend/assets/js/evidence-list.js",
  "frontend/assets/js/timeline/timeline-interactions.js",
  "frontend/assets/js/resources.js",
];

/** True when `text` imports `name` from a verse-links.js path and calls it. */
function importsAndCalls(text, name) {
  const imported = new RegExp(
    `import\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*["'][^"']*verse-links\\.js["']`
  );
  return imported.test(text) && new RegExp(`\\b${name}\\(`).test(text);
}

const ORIGIN_IMPORT = /import\s*\{[^}]*\bESV_ORIGIN\b[^}]*\}\s*from\s*["'][^"']*verse-links\.js["']/;

describe(`${GUIDE} row 10: text surfaces call the verse-link builder`, () => {
  test("finds the callers in the guide's list", () => {
    for (const file of [...LINK_CALLERS, ...ADDRESS_CALLERS, VERSE_LINKS]) {
      assert.ok(fs.existsSync(path.join(REPO, file)), `${file}:1 not found. Rule: ${GUIDE}, Cross-module behaviour row 10.`);
    }
  });

  for (const file of LINK_CALLERS) {
    test(`${file} imports and calls linkVerseReferences`, () => {
      assert.ok(
        importsAndCalls(code(file), "linkVerseReferences"),
        `${file}:1 has no import and call of linkVerseReferences from verse-links.js. ` +
          `Verse references stay plain on this page. Rule: ${GUIDE}, Cross-module behaviour row 10.`
      );
    });
  }

  for (const file of ADDRESS_CALLERS) {
    test(`${file} imports and calls esvPassageUrl`, () => {
      assert.ok(
        importsAndCalls(code(file), "esvPassageUrl"),
        `${file}:1 has no import and call of esvPassageUrl from verse-links.js. ` +
          `Its esv.org address is not built by the shared builder. Rule: ${GUIDE}, Cross-module behaviour row 10.`
      );
    });
  }

  test("only verse-links.js holds the www.esv.org address in shipped scripts", () => {
    const scripts = [
      ...listFiles("frontend/assets/js", [".js"]),
      ...listFiles("admin/assets/js", [".js"]),
    ].filter((f) => !f.includes("/tests/"));
    const holders = scripts.filter((f) => ESV_HOST.test(code(f)));
    assert.ok(holders.includes(VERSE_LINKS), `${VERSE_LINKS}:1 does not hold the esv.org address. Rule: ${GUIDE}, Cross-module behaviour row 10.`);
    const others = holders.filter((f) => f !== VERSE_LINKS);
    assert.deepEqual(
      others,
      [],
      `A second esv.org address builder in ${others.join(", ")}. ` +
        `Use esvPassageUrl from ${VERSE_LINKS}. Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
  });

  test("verse-links.js exports ESV_ORIGIN for the guard and tooltip", () => {
    required(VERSE_LINKS, /export const ESV_ORIGIN = "https:\/\/www\.esv\.org";/, 10, "ESV_ORIGIN export");
    for (const file of [GUARD, TOOLTIP]) {
      assert.ok(ORIGIN_IMPORT.test(code(file)),
        `${file}:1 does not import ESV_ORIGIN from verse-links.js. It holds its own host copy. ` +
          `Rule: ${GUIDE}, Cross-module behaviour row 10.`);
    }
  });
});

// ── public-components row 3: each page that loads main.js links both sheets ───

const TOASTS_CSS = "/assets/css/components/toasts.css";
const TOOLTIP_CSS = "/assets/css/components/verse-tooltip.css";
const MAIN_PAGES = FRONTEND_HTML.filter((file) => read(file).includes("/assets/js/main.js"));

describe(`${PUBLIC_COMPONENTS} row 3: page stylesheets`, () => {
  test("finds the pages that load main.js", () => {
    assert.ok(MAIN_PAGES.length > 0, `frontend/:1 has no page that loads main.js. Rule: ${PUBLIC_COMPONENTS}, Cross-module behaviour row 3.`);
    assert.ok(MAIN_PAGES.includes("frontend/about.html"), `frontend/about.html:1 does not load main.js. Rule: ${PUBLIC_COMPONENTS}, row 3.`);
  });

  for (const file of MAIN_PAGES) {
    test(`${file} links toasts.css and verse-tooltip.css`, () => {
      const text = read(file);
      const missing = [TOASTS_CSS, TOOLTIP_CSS].filter((href) => !text.includes(`href="${href}"`));
      assert.deepEqual(
        missing,
        [],
        `${file}:1 is missing ${missing.join(" and ")}. Rule: ${PUBLIC_COMPONENTS}, Cross-module behaviour row 3. Test: ${GUIDE}.`
      );
    });
  }
});

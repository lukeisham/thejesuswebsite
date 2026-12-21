// Guide test for setup/ARCHITECTURE/esv-api.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names
// the rule, the file and line, and the guide. Each exception has a one-line
// reason.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/esv-api.md";
const ESV_SCRIPT = "/assets/js/esv_verse.js";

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
// Shipped scripts only: a test that names data-esv-ref builds no page markup.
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

// ── Rows 2 and 4: fallback text and an esv.org href in static HTML ────────────

// An opening tag that carries data-esv-ref. Group 1 is the tag name.
const ESV_OPEN_TAG = /<([a-z][a-z0-9-]*)\b[^>]*\bdata-esv-ref\b[^>]*>/gi;

// Tags and character references such as &nbsp; show the reader no verse.
function visibleText(markup) {
  return markup.replace(/<[^>]*>/g, "").replace(/&(?:#x?[0-9a-f]+|[a-z]+\d*);/gi, "").trim();
}

describe(`${GUIDE} rows 2 and 4: static data-esv-ref elements`, () => {
  test("tags and character references are not fallback text", () => {
    assert.equal(visibleText(" <br> &nbsp;&#8212;&#x2014; "), "");
    assert.equal(visibleText("<em>In the&nbsp;beginning</em>"), "In thebeginning");
  });

  test("finds frontend HTML to scan", () => {
    assert.ok(FRONTEND_HTML.length > 0, `frontend/:1 holds no .html file. Rule: ${GUIDE}, Cross-module behaviour row 2.`);
    const withRef = FRONTEND_HTML.filter((f) => read(f).includes("data-esv-ref"));
    assert.ok(withRef.length > 0, `frontend/:1 has no data-esv-ref page, so the scan is empty. Rule: ${GUIDE}, Cross-module behaviour row 2.`);
  });

  test("every data-esv-ref element has fallback text", () => {
    const hits = [];
    for (const file of FRONTEND_HTML) {
      const text = read(file);
      for (const m of text.matchAll(ESV_OPEN_TAG)) {
        const rest = text.slice(m.index + m[0].length);
        const close = rest.search(new RegExp(`</${m[1]}\\s*>`, "i"));
        if (!visibleText(close === -1 ? "" : rest.slice(0, close))) hits.push(`${file}:${lineOf(text, m.index)}`);
      }
    }
    assert.deepEqual(
      hits,
      [],
      `Empty data-esv-ref element at ${hits.join(", ")}. An ESV outage leaves a blank gap. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 2.`
    );
  });

  test("every citation <a data-esv-ref> has an href to https://www.esv.org/", () => {
    const hits = [];
    for (const file of FRONTEND_HTML) {
      const text = read(file);
      for (const m of text.matchAll(ESV_OPEN_TAG)) {
        if (m[1].toLowerCase() !== "a") continue;
        if (!/\bhref\s*=\s*["']https:\/\/www\.esv\.org\//i.test(m[0])) {
          hits.push(`${file}:${lineOf(text, m.index)}`);
        }
      }
    }
    assert.deepEqual(
      hits,
      [],
      `Citation link without an https://www.esv.org/ href at ${hits.join(", ")}. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 4.`
    );
  });
});

// ── Rows 2 and 4: what the verse script may write ─────────────────────────────

const ESV_MODULE = "frontend/assets/js/esv_verse.js";
const MARKUP_WRITE = /\.(?:inner|outer)HTML\s*=|\binsertAdjacentHTML\b|\breplaceChildren\b/g;
const HREF_WRITE = /\.href\s*=(?!=)|\b(?:set|remove)Attribute\(\s*["']href["']/g;

describe(`${GUIDE} rows 2 and 4: writes in ${ESV_MODULE}`, () => {
  const text = code(ESV_MODULE);
  const hits = (pattern) => [...text.matchAll(pattern)].map((m) => `${ESV_MODULE}:${lineOf(text, m.index)}`);

  test("the one text write follows the error return", () => {
    const writes = [...text.matchAll(/\.textContent\s*=(?!=)/g)];
    assert.equal(writes.length, 1, `${ESV_MODULE}:1 has ${writes.length} textContent writes. Rule: ${GUIDE}, Cross-module behaviour row 2.`);
    const guard = text.search(/if \(error\) return;/);
    assert.ok(
      guard !== -1 && guard < writes[0].index,
      `${ESV_MODULE}:${lineOf(text, writes[0].index)} writes text before the error return. Rule: ${GUIDE}, Cross-module behaviour row 2.`
    );
    assert.deepEqual(hits(MARKUP_WRITE), [], `Markup write replaces the fallback. Rule: ${GUIDE}, Cross-module behaviour row 2.`);
  });

  test("it writes no href", () => {
    assert.deepEqual(hits(HREF_WRITE), [], `href write. Rule: ${GUIDE}, Cross-module behaviour row 4.`);
  });
});

// ── Row 3: script-built markup calls enhanceEsvVerses(root) ───────────────────

const ESV_IMPORT = /import\s*\{[^}]*\benhanceEsvVerses\b[^}]*\}\s*from\s*["']\.\/esv_verse\.js["']/;

describe(`${GUIDE} row 3: scripts that build data-esv-ref markup call enhanceEsvVerses()`, () => {
  const builders = FRONTEND_JS.filter((f) => f !== ESV_MODULE && read(f).includes("data-esv-ref"));

  test("finds scripts to scan", () => {
    assert.ok(FRONTEND_JS.includes(ESV_MODULE), `${ESV_MODULE}:1 not found. Rule: ${GUIDE}, Cross-module behaviour row 3.`);
    assert.ok(builders.length > 0, `frontend/assets/js/:1 has no data-esv-ref builder, so the scan is empty. Rule: ${GUIDE}, Cross-module behaviour row 3.`);
  });

  for (const file of builders) {
    test(`${file} imports and calls enhanceEsvVerses`, () => {
      const text = code(file);
      assert.ok(
        ESV_IMPORT.test(text) && /\benhanceEsvVerses\(/.test(text),
        `${file}:${lineOf(read(file), read(file).indexOf("data-esv-ref"))} builds data-esv-ref markup but does not both import enhanceEsvVerses ` +
          `from "./esv_verse.js" and call enhanceEsvVerses(root). The verse stays as fallback text. ` +
          `Rule: ${GUIDE}, Cross-module behaviour row 3.`
      );
    });
  }
});

// ── Row 6: pages with data-esv-ref load esv_verse.js ──────────────────────────

const SCRIPT_SRC = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi;

// A dynamic import() is not followed.
// Static `import ... from "x"`, `export ... from "x"` and `import "x"` specifiers.
const IMPORT_SPEC = /(?:\bimport|\bexport)\s*(?:[^"';]*?\bfrom\s*)?["']([^"']+)["']/g;

// The frontend .js files that a page loads through <script src>.
function loadedScripts(html) {
  const scripts = [];
  for (const m of html.matchAll(SCRIPT_SRC)) {
    const rel = `frontend${m[1].split("?")[0]}`;
    if (m[1].startsWith("/") && fs.existsSync(path.join(REPO, rel))) scripts.push(rel);
  }
  return scripts;
}

// loadedScripts() plus every module they reach through relative ES imports,
// each visited once. Only used to find pages that need esv_verse.js: the page
// itself must still load it with <script>, because the builders import it too
// and following imports would make that check pass for every page.
function reachableScripts(html) {
  const seen = new Set();
  const visit = (rel) => {
    if (seen.has(rel)) return;
    seen.add(rel);
    for (const m of read(rel).matchAll(IMPORT_SPEC)) {
      if (!m[1].startsWith(".")) continue;
      const target = path.posix.join(path.posix.dirname(rel), m[1].split("?")[0]);
      if (fs.existsSync(path.join(REPO, target))) visit(target);
    }
  };
  for (const rel of loadedScripts(html)) visit(rel);
  return [...seen];
}

describe(`${GUIDE} row 6: the import scan`, () => {
  test("IMPORT_SPEC finds import, export-from and bare import specifiers", () => {
    const sample = `import { a } from "./x.js";\nexport * from './y.js';\nimport "./z.js";`;
    assert.deepEqual([...sample.matchAll(IMPORT_SPEC)].map((m) => m[1]), ["./x.js", "./y.js", "./z.js"]);
  });
});

describe(`${GUIDE} row 6: pages with data-esv-ref load esv_verse.js`, () => {
  const needsScript = FRONTEND_HTML.filter((file) => {
    const html = read(file);
    return html.includes("data-esv-ref") || reachableScripts(html).some((js) => read(js).includes("data-esv-ref"));
  });

  test("finds pages to scan", () => {
    assert.ok(needsScript.length > 0, `frontend/:1 has no page that needs the script, so the scan is empty. Rule: ${GUIDE}, Cross-module behaviour row 6.`);
  });

  for (const file of needsScript) {
    test(`${file} loads ${ESV_SCRIPT}`, () => {
      assert.ok(
        loadedScripts(read(file)).includes(`frontend${ESV_SCRIPT}`),
        `${file}:${lineOf(read(file), Math.max(read(file).indexOf("<script"), 0))} carries data-esv-ref, directly or through a script it loads, ` +
          `but has no <script> for ${ESV_SCRIPT}. The fallback text stays forever. ` +
          `Rule: ${GUIDE}, Cross-module behaviour row 6.`
      );
    });
  }
});

// ── Rows 7 and 8: the path and the response shape ─────────────────────────────

const SERVER = "api/server.js";
const ROUTE = "api/routes/esv.js";
const HELPER = "api/lib/passage-reference.js";
const EVIDENCE_ROUTE = "api/routes/evidence.js";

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

describe(`${GUIDE} row 8: the response reaches the verse script`, () => {
  test("the route body has a text field", () => {
    required(ROUTE, /const result = \{[^}]*\btext\b[^}]*\};/, 8, "result object with text");
    required(ROUTE, /res\.json\(result\)/, 8, "res.json(result)");
  });

  test("api.js passes the body on as data", () => {
    required(ESV_CLIENT, /const data = await res\.json\(\);[\s\S]*?return \{ data, error: null \};/, 8, "body returned as data");
    required(ESV_CLIENT, /function getEsvPassage\([^)]*\) \{(?:(?!\n\})[\s\S])*?return request\(/, 8, "unchanged return of request()");
  });

  test("the verse script reads data.text", () => {
    required(ESV_MODULE, /const \{ data, error \} = await getEsvPassage\(/, 8, "read of data from getEsvPassage()");
    required(ESV_MODULE, /textContent = data\.text\b/, 8, "write of data.text");
  });
});

// ── Row 9: static references pass the route allowlist ─────────────────────────

describe(`${GUIDE} row 9: static references pass the route allowlist`, () => {
  test("every data-esv-ref value in frontend HTML passes", () => {
    const limit = Number(required(HELPER, /MAX_PASSAGE_REFERENCE_LENGTH = (\d+);/, 9, "reference length limit").match[1]);
    const allow = new RegExp(required(HELPER, /PASSAGE_REFERENCE_PATTERN = \/(\^.*?\$)\/;/, 9, "reference allowlist").match[1]);
    let checked = 0;
    const hits = [];
    for (const file of FRONTEND_HTML) {
      const text = code(file);
      // A value that holds a template expression exists only at run time.
      for (const m of text.matchAll(/\bdata-esv-ref\s*=\s*"([^"]*)"/g)) {
        if (m[1].includes("${")) continue;
        checked++;
        const reference = m[1].trim().replace(/\s+/g, " ");
        if (!reference || reference.length > limit || !allow.test(reference)) {
          hits.push(`${file}:${lineOf(text, m.index)} "${m[1]}"`);
        }
      }
    }
    assert.ok(checked > 0, `frontend/about.html:1 no static data-esv-ref value found. Rule: ${GUIDE}, Cross-module behaviour row 9.`);
    assert.deepEqual(hits, [], `${HELPER} refuses these references. Rule: ${GUIDE}, Cross-module behaviour row 9.`);
  });
});

// The route and the evidence save must both use the one check in the helper.
// A copy of the pattern in either file would let the two drift apart.
describe(`${GUIDE} row 9: one passage check for the route and the evidence save`, () => {
  test("esv.js and evidence.js import the helper", () => {
    required(ROUTE, /const \{[^}]*\bisPassageReference\b[^}]*\} = require\(["']\.\.\/lib\/passage-reference["']\)/, 9, "import of isPassageReference from the helper");
    required(EVIDENCE_ROUTE, /const \{[^}]*\bvalidatePassageFields\b[^}]*\} = require\(["']\.\.\/lib\/passage-reference["']\)/, 9, "import of validatePassageFields from the helper");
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
const ESV_HOST = /www\.esv\.org/;

// Each file that turns body or plain text into links must import and call linkVerseReferences.
const LINK_CALLERS = [
  "frontend/assets/js/utils/content-markers.js",
  "frontend/assets/js/utils/rich-text.js",
  "frontend/assets/js/utils/footnotes.js",
  "frontend/assets/js/essay-detail.js",
  "frontend/assets/js/response-detail.js",
  "frontend/assets/js/historiography-detail.js",
  "frontend/assets/js/collection-detail.js",
  "frontend/assets/js/manuscripts.js",
];

// Each file that builds a passage address must import and call esvPassageUrl.
const ADDRESS_CALLERS = [
  "frontend/assets/js/evidence-detail.js",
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
});

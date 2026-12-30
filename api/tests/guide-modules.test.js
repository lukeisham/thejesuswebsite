// Guide test for the module guides, the shape of the app guide and
// setup/ARCHITECTURE/modules.json (TEST-10). guide-website-guide.test.js checks
// what the app guide says inside that shape.
//
// This file does not test behaviour. It reads the guide tables, modules.json and
// the source files as text. A check applies to a guide only when the part it
// reads exists, so a guide that progressive review (MOD-7) has not reached passes.
// BASELINE holds known breaks. A new break fails, and so does a fixed break that
// is still listed. Do not add an entry to make a red test pass (AG-4).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const { execFileSync } = require("child_process");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const RULES = "setup/Vibe_coding_rules.md";
const GUIDE_DIR = "setup/ARCHITECTURE";
const MODULES_FILE = `${GUIDE_DIR}/modules.json`;
const PARTS = ["1. Receives", "2. Exposes", "3. Uses", "4. Cross-module behaviour"];

// Module guides that progressive review has not converted. The list only shrinks.
const NOT_YET_CONVERTED = [];

// Coverage (MOD-6) scans every tracked source file of these types, outside test folders.
const COVERAGE_TYPES = /\.(js|mjs|html|css|py|sh|sql|conf|yml)$/;
const COVERAGE_TEST_DIR = /(^|\/)(tests?|__tests__)\//;
// setup/ holds notes, guides and skills, not site code. Its owned parts are listed in modules.json.
const COVERAGE_EXCLUDED_ROOTS = ["setup/"];
// Files that no module owns yet. Each entry needs an owner in modules.json. The list only shrinks (AG-4).
const UNOWNED_KNOWN = [];

const APP_GUIDE = "Website_guide.md";
const APP_PARTS = [
  "1. Receives", "2. Exposes", "3. Uses", "4. Cross-app behaviour", "5. Layers", "6. App laws",
];
// The issue log is local-only, so a clone on GitHub or the VPS does not have it.
const ISSUE_DIR = "setup/ISSUES";
const INTENT_CAP = { app: 50, other: 40 };
const INTENT_EXCEPTIONS = {
};

const BASELINE = {};
// Names that a module uses and its guide does not list yet.
const FOOTPRINT_BASELINE = {};

const SCAN_ROOTS = ["api", "frontend/assets/js", "admin", "mcp-server", "scripts"];
// The Python folders hold installed packages and caches, in which almost any name
// is found, so an anchor check that reads them cannot fail.
const SKIPPED_DIRS = new Set([
  "node_modules", "tests", ".git", ".venv", ".venv-classifier", "__pycache__", ".pytest_cache",
]);

const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(REPO, rel));
const unique = (list) => [...new Set(list)];
const wordIn = (text, name) =>
  new RegExp(`(?<![\\w$])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w$])`).test(text);

/** Comment openers count only after a space or at line start, so URLs and "image/*" survive. */
function code(rel) {
  return read(rel)
    .replace(/(^|\s)\/\*[\s\S]*?\*\//g, "$1")
    .replace(/(^|\s)\/\/[^\n]*/g, "$1")
    .replace(/<!--[\s\S]*?-->/g, "");
}

function filesUnder(rel) {
  if (!rel.endsWith("/")) return [rel];
  return fs.readdirSync(path.join(REPO, rel), { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      return SKIPPED_DIRS.has(entry.name) ? [] : filesUnder(`${rel}${entry.name}/`);
    }
    return entry.name.endsWith(".test.js") ? [] : [`${rel}${entry.name}`];
  });
}

// Vendored third-party files are owned in modules.json (MOD-6) but exempt
// from house-code treatment: no global, link or footprint scan reads them.
const VENDOR_DIR = "admin/assets/vendor/";
const isVendoredFile = (file) => file.startsWith(VENDOR_DIR);

const registry = JSON.parse(read(MODULES_FILE));
const modules = registry.modules.map((m) => ({ ...m, all: m.files.filter(exists).flatMap(filesUnder) }));
const byName = new Map(modules.map((m) => [m.name, m]));
const ownerOf = new Map(modules.flatMap((m) => m.all.map((file) => [file, m])));
const sourceFiles = SCAN_ROOTS.flatMap((root) => filesUnder(`${root}/`))
  .filter((f) => /\.(js|html)$/.test(f) && !isVendoredFile(f));
/** Every tracked source file that MOD-6 requires an owner for. */
const coverageFiles = execFileSync("git", ["ls-files"], { cwd: REPO, encoding: "utf8" })
  .split("\n")
  .filter((f) => COVERAGE_TYPES.test(f) && !COVERAGE_TEST_DIR.test(f) && !f.endsWith(".test.js"))
  .filter((f) => !COVERAGE_EXCLUDED_ROOTS.some((root) => f.startsWith(root)));
const schema = read("database/schema.sql");
const tables = [...schema.matchAll(/CREATE (?:VIRTUAL )?TABLE (?:IF NOT EXISTS )?(\w+)/g)].map((m) => m[1]);

function section(guide, heading) {
  const body = read(guide).split(`\n## ${heading}\n`)[1];
  return body === undefined ? null : body.split("\n## ")[0];
}

/** Table rows of one guide part, as arrays of cells, without the header and rule lines. */
function rows(guide, heading) {
  return (section(guide, heading) ?? "")
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .map((line) => line.split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim()));
}

const ticked = (cell) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
const converted = modules.filter((m) => m.guide && section(m.guide, "2. Exposes") !== null);
const exposedNames = (m) => rows(m.guide, "2. Exposes").flatMap((row) => ticked(row[0]));
const usedNames = (m) => rows(m.guide, "3. Uses").flatMap((row) => ticked(row[0]));

// Shell scripts call Node scripts by path. Each path below is a process boundary, so the
// scan reads it as a name, the way it reads an import. `$API_DIR` and `$PROJECT_DIR`
// are the variables deploy.sh and sync-vector-sidecar.sh set to the two roots.
const SHELL_PATH = /\$\{?API_DIR\}?\/([\w./-]+\.(?:js|sh))|\$\{?PROJECT_DIR\}?\/([\w./-]+\.(?:js|sh))|\b((?:api|scripts)\/[\w./-]+\.(?:js|sh))/g;
const SHELL_FILES = ["deploy.sh", ...filesUnder("scripts/").filter((f) => f.endsWith(".sh"))];

/** Paths of the existing `.js` or `.sh` files that one shell file calls. */
function shellCalls(file) {
  if (!file.endsWith(".sh")) return [];
  // A comment names a path for the reader, and runs nothing.
  const commandText = code(file).split("\n").filter((line) => !line.trimStart().startsWith("#")).join("\n");
  const found = [...commandText.matchAll(SHELL_PATH)].map((m) => {
    if (m[1]) return `api/${m[1]}`;
    return m[2] ?? m[3];
  });
  return unique(found).filter((p) => !p.endsWith(".test.js") && exists(p) && fs.statSync(path.join(REPO, p)).isFile());
}

/** Relative imports and requires of one file, each with the names it takes from the target. */
function imports(file) {
  if (!file.endsWith(".js")) return [];
  const text = code(file);
  const found = [];
  const add = (spec, names) => {
    const base = path.posix.join(path.posix.dirname(file), spec);
    const target = [base, `${base}.js`, `${base}/index.js`].find(
      (c) => exists(c) && fs.statSync(path.join(REPO, c)).isFile(),
    );
    if (target) found.push({ target, names });
  };
  const listed = (list) => list.split(",").map((n) => n.trim().split(/\s+as\s+|\s*:\s*/)[0]).filter(Boolean);
  const members = (binding) =>
    unique([...text.matchAll(new RegExp(`(?<![\\w$."'/])${binding}\\.(\\w+)`, "g"))].map((m) => m[1]));

  // An absolute `/assets/` import reaches the copy that exists (assetTarget), as the layer check reads it.
  const addAsset = (spec, names) => {
    const target = assetTarget(file, spec);
    if (target) found.push({ target, names });
  };
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](\.[^"']+)["']/g)) add(m[2], listed(m[1]));
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](\/assets\/[^"']+)["']/g)) addAsset(m[2], listed(m[1]));
  for (const m of text.matchAll(/(?:const|let|var)\s*\{([^}]*)\}\s*=\s*require\(\s*["'](\.[^"']+)["']\s*\)/g)) {
    add(m[2], listed(m[1]));
  }
  for (const m of text.matchAll(/(?:const|let|var)\s+(\w+)\s*=\s*require\(\s*["'](\.[^"']+)["']\s*\)(?!\.)/g)) {
    add(m[2], [{ binding: m[1], members: members(m[1]) }]);
  }
  for (const m of text.matchAll(/(?<![=\w]\s*)require\(\s*["'](\.[^"']+)["']\s*\)\.(\w+)/g)) add(m[1], [m[2]]);
  for (const m of text.matchAll(/app\.use\([^;]*?require\(\s*["'](\.[^"']+)["']\s*\)\s*\)/g)) add(m[1], []);
  return found;
}

/** A whole-module binding is declared by its own name, or by each member read from it. */
function isDeclared(name, declared) {
  if (typeof name === "string") return declared.includes(name);
  return declared.includes(name.binding) || (name.members.length > 0 && name.members.every((n) => declared.includes(n)));
}
const label = (name) => (typeof name === "string" ? name : name.binding);

// "window.X = window.X || {}" reuses a namespace, so it does not define X.
const globalDefiners = new Map();
for (const file of sourceFiles.filter((f) => f.startsWith("admin/") && f.endsWith(".js"))) {
  for (const m of code(file).matchAll(/(?:window|globalScope)\.([A-Za-z]\w*)\s*=(?!=|\s*(?:window|globalScope)\.\1\b)/g)) {
    if (/^(Admin|UpdateRecord|showToast|noteFailedRequest)/.test(m[1]) && !globalDefiners.has(m[1])) globalDefiners.set(m[1], file);
  }
}

/** The script of a page: its inline script blocks and its event attributes. */
function pageScript(html) {
  const blocks = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
  const handlers = [...html.matchAll(/\son\w+=(?:"([^"]*)"|'([^']*)')/g)];
  return [...blocks.map((m) => m[1]), ...handlers.map((m) => m[1] ?? m[2])].join("\n");
}

// Screen text can hold a global's name as an ordinary word, so a global scan reads only script.
const scriptCode = (file) => (file.endsWith(".html") ? pageScript(code(file)) : code(file));

/** Admin globals that the files of `m` read and another module defines. */
function outsideGlobals(m) {
  const own = m.all.filter((f) => f.startsWith("admin/"));
  return [...globalDefiners].filter(
    ([name, definer]) => ownerOf.get(definer) !== m && own.some((f) => wordIn(scriptCode(f), name)),
  );
}

function mountedRoutes(m) {
  const server = code("api/server.js");
  return m.all.filter((f) => f.startsWith("api/routes/")).flatMap((file) => {
    const name = path.basename(file, ".js");
    const mount = server.match(new RegExp(`app\\.use\\(\\s*["'](/[^"']*)["'][^;]*routes/${name}["']`))?.[1];
    if (!mount) return [];
    // The record types register their routes through one factory, so a route
    // file that calls it has the factory's routes under its own mount.
    const text = code(file);
    // Such a file can add routes of its own to the router it gets back.
    const source = text.includes('require("./record-router")') ? `${code("api/routes/record-router.js")}\n${text}` : text;
    return [...source.matchAll(/router\.(get|post|put|patch|delete)\(\s*["']([^"']*)["']/g)].map((r) => ({
      method: r[1].toUpperCase(),
      route: (mount + r[2]).replace(/\/$/, ""),
      mount,
    }));
  });
}

const matches = (route, called) =>
  new RegExp(`^${route.replace(/:\w+/g, "[^/]+")}$`).test(called);

/**
 * The routes that a route name in one row can point to. A Uses row names a route
 * of its owner module, and every other part names a route of the guide's module.
 */
function anchorRoutes(m, part, named) {
  const owners = part === "3. Uses" ? named : [m];
  return owners.flatMap(mountedRoutes).map((r) => `${r.method} ${r.route}`);
}

/** Routes of other modules that the files of `m` call. */
function outsideRoutes(m) {
  const routes = modules.filter((o) => o !== m).flatMap(mountedRoutes);
  return unique(m.all.flatMap((file) => calledRoutes(code(file), routes)));
}

/** Routes that one source text calls, through request(), apiRequest() or Admin.api. */
function calledRoutes(text, routes) {
  const calls = [...text.matchAll(/(?:\.(get|post|put|del|delete)|\brequest|\bapiRequest)\(\s*[`"'](\/[^`"']*)[`"']/g)];
  return calls.flatMap(([, verb, raw]) => {
    const method = { undefined: "GET", del: "DELETE" }[verb] ?? verb.toUpperCase();
    // The templates go first, because "?." inside one is not the start of a query.
    let called = raw
      .replace(/(?<!\/)\$\{[^}]*\}$/, "")
      .replace(/\$\{[^}]*\}/g, "x")
      .replace(/\?.*$/, "");
    if (called.endsWith("/")) called += "x";
    // Literal paths are tried first, so "/admin" is not read as "/:id".
    const candidates = routes.filter((r) => r.method === method && matches(r.route, called));
    const hit = candidates.find((r) => r.route === called) ?? candidates[0];
    return hit ? [`${hit.method} ${hit.route}`] : [];
  });
}

/** A BASELINE key starts with the page that has the break. */
function compareBaseline(found, pages, baseline = BASELINE) {
  const known = Object.keys(baseline).filter((key) => pages.includes(key.split(" ")[0]));
  return {
    added: found.filter((b) => !baseline[b]),
    fixed: known.filter((key) => !found.includes(key)),
  };
}

function assertBaseline(found, pages) {
  const { added, fixed } = compareBaseline(found, pages);
  assert.deepEqual(added, [], `New break. Rule: ${RULES} TEST-10.`);
  assert.deepEqual(fixed, [], "A BASELINE entry is fixed. Remove it from this test.");
}

// CORE-3 lets Uses hold an outside service, which no module owns.
const OUTSIDE = "Outside";

/** Whether the Used by or Owner cell of one Exposes or Uses row is valid. */
function namesOwner([, kind, cell], part) {
  if (part === "3. Uses" && kind === "`service`" && cell.startsWith(OUTSIDE)) return true;
  return modules.some((o) => cell.startsWith(o.name));
}

/**
 * The one module that an owner cell names: the longest module name it starts with, at a word end.
 * "Database access" names Database access, not Database, so a link is never made to the wrong module.
 */
function moduleForCell(cell) {
  const starts = modules.filter((o) => cell.startsWith(o.name) && !/^[A-Za-z]/.test(cell.slice(o.name.length)));
  return starts.sort((a, b) => b.name.length - a.name.length)[0];
}

/** Every module that a cell lists, without the notes in brackets. */
function cellModules(cell) {
  const names = cell.split(",").map((part) => part.replace(/ \(.*/, "").trim());
  return modules.filter((o) => names.includes(o.name));
}

const isTableRow = ([, kind]) => ticked(kind).includes("table");
const tablesIn = (m, part) => rows(m.guide, part).filter(isTableRow).flatMap((row) => ticked(row[0]));

/** Tables that no guide exposes, or that two do, as "table: guide, guide". */
function badlyOwned(names, exposedBy) {
  return names
    .map((name) => [name, exposedBy.filter(([, exposed]) => exposed.includes(name)).map(([owner]) => owner)])
    .filter(([, owners]) => owners.length !== 1)
    .map(([name, owners]) => `${name}: ${owners.join(", ") || "none"}`);
}

/**
 * Names that a Uses row takes from one owner whose Used by cell leaves the module out.
 * A name that two of the listed owners expose is skipped, because the row does not say which one it means.
 */
function unlistedUses(m, usesRows, exposesOf) {
  return usesRows.flatMap((row) =>
    ticked(row[0]).flatMap((name) => {
      const hits = cellModules(row[2])
        .filter((o) => o !== m)
        .flatMap((o) => exposesOf(o).filter((e) => ticked(e[0]).includes(name)).map((e) => ({ o, usedBy: e[2] })));
      if (hits.length !== 1 || cellModules(hits[0].usedBy).includes(m)) return [];
      return [`${hits[0].o.guide}: \`${name}\` is used by ${m.name}`];
    }),
  );
}

// ── Coverage (MOD-6) ─────────────────────────────────────────────────────────

describe(`${MODULES_FILE}: coverage (MOD-6)`, () => {
  test("the list has modules and files", () => {
    assert.ok(modules.length > 0 && ownerOf.size > 0, `${MODULES_FILE} names no files.`);
  });

  test("every path exists", () => {
    const paths = registry.modules.flatMap((m) => [...m.files, m.guide].filter(Boolean));
    assert.deepEqual(paths.filter((p) => !exists(p)), [], `${MODULES_FILE} names a path that does not exist.`);
  });

  test("no file has two owners", () => {
    const all = modules.flatMap((m) => m.all);
    assert.deepEqual(all.filter((f, i) => all.indexOf(f) !== i), [], `MOD-6: a file is in two modules.`);
  });

  test("every public script has an owner", () => {
    const scripts = sourceFiles.filter((f) => f.startsWith("frontend/assets/js/") && f.endsWith(".js"));
    assert.ok(scripts.length > 0, "No public scripts found.");
    assert.deepEqual(scripts.filter((f) => !ownerOf.has(f)), [], `MOD-6: add each script to ${MODULES_FILE}.`);
  });

  test("the coverage scan finds the tracked source files", () => {
    assert.ok(coverageFiles.length > 0, "MOD-6: the coverage scan found no files.");
  });

  test("every source file without an owner is on the known list", () => {
    const unowned = coverageFiles.filter((f) => !ownerOf.has(f));
    assert.deepEqual(
      unowned.filter((f) => !UNOWNED_KNOWN.includes(f)),
      [],
      `MOD-6: these files have no owner. Add each one to ${MODULES_FILE}.`,
    );
  });

  test("the known unowned list only holds files that are still unowned", () => {
    const stale = UNOWNED_KNOWN.filter((f) => ownerOf.has(f) || !exists(f));
    assert.deepEqual(stale, [], `D-087: remove these from UNOWNED_KNOWN in this test. They have an owner or no longer exist.`);
  });

  test("when complete is true, every source file has an owner", () => {
    if (!registry.complete) return;
    assert.deepEqual(coverageFiles.filter((f) => !ownerOf.has(f)), [], `MOD-6: unowned files.`);
  });
});

// ── Intent (CORE-6) ──────────────────────────────────────────────────────────

describe(`${GUIDE_DIR}: intent cap (CORE-6)`, () => {
  const guides = fs.readdirSync(path.join(REPO, GUIDE_DIR)).filter((f) => f.endsWith(".md") && f !== "INDEX.md");

  test("every exception names a guide that exists", () => {
    assert.deepEqual(Object.keys(INTENT_EXCEPTIONS).filter((g) => !guides.includes(g)), []);
  });

  for (const guide of guides) {
    test(`${guide} intent is in its cap`, () => {
      const intent = read(`${GUIDE_DIR}/${guide}`).split("\n").slice(1).join("\n").trim().split("\n\n")[0];
      const cap = INTENT_EXCEPTIONS[guide]?.cap ?? (guide === APP_GUIDE ? INTENT_CAP.app : INTENT_CAP.other);
      const words = intent.split(/\s+/).filter(Boolean).length;
      assert.ok(words > 0 && !intent.startsWith("#"), `CORE-6: ${GUIDE_DIR}/${guide} has no intent paragraph.`);
      assert.ok(words <= cap, `CORE-6: ${GUIDE_DIR}/${guide} intent has ${words} words. The cap is ${cap}.`);
    });
  }
});

// ── Shape (CORE-3) ───────────────────────────────────────────────────────────

describe(`module guides: shape (CORE-3)`, () => {
  const guides = modules.filter((m) => m.guide).map((m) => m.guide);
  const headings = (guide) => [...read(guide).matchAll(/^## (.+)$/gm)].map((m) => m[1]);

  test("each unconverted entry names a module guide", () => {
    assert.deepEqual(NOT_YET_CONVERTED.filter((g) => !guides.includes(`${GUIDE_DIR}/${g}`)), []);
  });

  for (const guide of guides) {
    const waiting = NOT_YET_CONVERTED.includes(path.basename(guide));
    test(`${guide} ${waiting ? "is still unconverted" : "has the four parts in order"}`, () => {
      if (waiting) {
        assert.notDeepEqual(headings(guide), PARTS, `${guide} is converted. Remove it from NOT_YET_CONVERTED.`);
      } else {
        assert.deepEqual(headings(guide), PARTS, `CORE-3: ${guide} must have these parts only: ${PARTS.join(", ")}.`);
      }
    });
  }
});

// ── App guide shape and complete module list (CORE-3) ───────────────────────

const headingsOf = (text) => [...text.matchAll(/^## (.+)$/gm)].map((h) => h[1]);

describe("app guide and module list: complete", () => {
  test("the app guide has the six parts in order", () => {
    const guide = `${GUIDE_DIR}/${APP_GUIDE}`;
    assert.deepEqual(headingsOf(read(guide)), APP_PARTS, `CORE-3: ${guide} must have these parts only: ${APP_PARTS.join(", ")}.`);
  });

  test("the heading scan reports a missing part", () => {
    assert.deepEqual(headingsOf("# T\n\n## 1. Receives\n\n### 1.1 Sub\n"), ["1. Receives"]);
  });

  test("every module has a guide", () => {
    const bare = registry.modules.filter((m) => !m.guide).map((m) => m.name);
    assert.deepEqual(bare, [], `MOD-6: ${MODULES_FILE} gives these modules no guide.`);
  });
});

// ── The scans themselves ─────────────────────────────────────────────────────

describe("guide-modules: each scan can fail", () => {
  const routes = [
    { method: "GET", route: "/x" },
    { method: "GET", route: "/x/top" },
  ];

  test("a call with a query string matches its route", () => {
    const sample = 'api.get("/x?days=" + d); api.get("/x/top?since=" + s); request(`/x?q=${a?.b}`); request(`/x${qs}`)';
    assert.deepEqual(calledRoutes(sample, routes), ["GET /x", "GET /x/top", "GET /x", "GET /x"]);
    assert.deepEqual(calledRoutes('api.get("/y?days=1")', routes), []);
  });

  test("an apiRequest call matches its route", () => {
    assert.deepEqual(calledRoutes('apiRequest(`/x?q=${a}`); apiRequest("/x/top")', routes), ["GET /x", "GET /x/top"]);
  });

  test("a Uses row takes route names from its owner, and other parts from their own module", () => {
    const search = byName.get("Search");
    const server = byName.get("API wiring");
    assert.ok(anchorRoutes(server, "3. Uses", [search]).includes("GET /search"));
    assert.ok(!anchorRoutes(server, "2. Exposes", [search]).includes("GET /search"));
    assert.ok(!anchorRoutes(search, "3. Uses", [server]).includes("GET /search"));
  });

  test("only a service row in Uses can name an outside owner", () => {
    assert.ok(namesOwner(["`u`", "`service`", "Outside (a service)"], "3. Uses"));
    assert.ok(!namesOwner(["`u`", "`export`", "Outside"], "3. Uses"));
    assert.ok(!namesOwner(["`u`", "`service`", "Outside"], "2. Exposes"));
    assert.ok(!namesOwner(["`u`", "`service`", "Nobody"], "3. Uses"));
  });

  test("a baseline reports a new break and a fixed break of any admin page", () => {
    const baseline = { "admin/a.html loads no definition of X": "sample" };
    const pages = ["admin/a.html", "admin/b/index.html"];
    assert.deepEqual(compareBaseline(["admin/b/index.html loads no definition of Y"], pages, baseline), {
      added: ["admin/b/index.html loads no definition of Y"],
      fixed: ["admin/a.html loads no definition of X"],
    });
  });
});

// ── Converted guides: anchors, interface, dependencies, load order ───────────

describe(`converted module guides (TEST-10)`, () => {
  test("finds a converted guide", () => {
    assert.ok(converted.length > 0, "No module guide has an Exposes part.");
  });

  for (const m of converted) {
    test(`${m.guide} anchors: each name is in the code it points to`, () => {
      const missing = PARTS.flatMap((part) => rows(m.guide, part).map((row) => ({ part, row }))).flatMap(({ part, row }) => {
        const named = unique(row.map(moduleForCell).filter(Boolean));
        const routes = anchorRoutes(m, part, named);
        const corpus = unique([m, ...named].flatMap((o) => o.all)).map(code).join("\n") + schema;
        return row.flatMap(ticked).filter((token, _, tokens) => {
          if (["export", "global", "route", "table", "snapshot", "class", "element", "service", "user action"].includes(token)) {
            return false;
          }
          if (/^(GET|POST|PUT|PATCH|DELETE) /.test(token)) return !routes.includes(token);
          return !exists(token) && !wordIn(corpus, token.replace(/\(\)$/, "").replace(/^\./, ""));
        });
      });
      assert.deepEqual(missing, [], `${m.guide}: a name is not in the code.`);
    });

    test(`${m.guide} rows name real modules`, () => {
      const found = ["2. Exposes", "3. Uses"].flatMap((part) => rows(m.guide, part).map((row) => ({ row, part })));
      assert.ok(found.length > 0, `${m.guide} has empty Exposes and Uses tables.`);
      const bad = found.filter(({ row, part }) => !namesOwner(row, part)).map(({ row, part }) => `${part}: ${row[2]}`);
      assert.deepEqual(bad, [], `${m.guide}: not a module in ${MODULES_FILE}.`);
    });

    test(`${m.guide} numbered rows: each number is used once per table`, () => {
      const repeated = headingsOf(read(m.guide)).flatMap((heading) => {
        const numbers = rows(m.guide, heading).map((row) => row[0]).filter((cell) => /^\d+$/.test(cell));
        return numbers.filter((n, i) => numbers.indexOf(n) !== i).map((n) => `${heading}: row ${n}`);
      });
      assert.deepEqual(repeated, [], `${m.guide}: a row number repeats within one table.`);
    });

    test(`${m.guide} receives: each listed input is read by the module`, () => {
      const corpus = m.all.map(code).join("\n");
      const unread = rows(m.guide, "1. Receives")
        .flatMap((row) => ticked(row[0]))
        .filter((token) => !wordIn(corpus, token));
      assert.deepEqual(unread, [], `${m.guide} Receives: the module does not read this input.`);
    });

    test(`${m.guide} exposes: outside code uses only listed names`, () => {
      const exposed = exposedNames(m);
      const routes = mountedRoutes(m);
      const own = m.all.map(code).join("\n");
      // A migration or an import writes tables of other modules. Each table has one owner, checked below.
      const ownedElsewhere = converted.filter((o) => o !== m).flatMap((o) => tablesIn(o, "2. Exposes"));
      const ownTables = tables
        .filter((t) => !ownedElsewhere.includes(t))
        .filter((t) => new RegExp(`(INSERT INTO|UPDATE|DELETE FROM)\\s+${t}\\b`).test(own));
      const ownGlobals = [...globalDefiners].filter(([, f]) => ownerOf.get(f) === m).map(([name]) => name);
      const breaks = sourceFiles.filter((f) => ownerOf.get(f) !== m).flatMap((file) => {
        const text = code(file);
        const byImport = imports(file)
          .filter((i) => ownerOf.get(i.target) === m && !exposed.includes(i.target))
          // An import that takes no name relies on the file itself.
          .flatMap((i) => (i.names.length ? i.names.filter((n) => !isDeclared(n, exposed)).map(label) : [i.target]));
        const byTable = ownTables.filter(
          (t) => new RegExp(`(FROM|JOIN|INTO|UPDATE)\\s+${t}\\b`).test(text) && !exposed.includes(t),
        );
        const byRoute = calledRoutes(text, routes).filter((r) => !exposed.includes(r));
        const byGlobal = ownGlobals.filter((g) => wordIn(text, g) && !exposed.includes(g));
        return [...byImport, ...byTable, ...byRoute, ...byGlobal].map((name) => `${file}: ${name}`);
      });
      const byShell = SHELL_FILES.filter((f) => ownerOf.get(f) !== m).flatMap((file) =>
        shellCalls(file).filter((t) => ownerOf.get(t) === m && !exposed.includes(t)).map((t) => `${file}: ${t}`),
      );
      breaks.push(...byShell);
      assert.deepEqual(breaks, [], `MOD-2: ${m.guide} Exposes does not list these names.`);
    });

    test(`${m.guide} uses: each outside name is listed and exposed`, () => {
      const used = usedNames(m);
      const taken = m.all.flatMap((file) => [
        ...imports(file)
          .filter((i) => ownerOf.get(i.target) !== m)
          .flatMap((i) => i.names.map((name) => ({ file, name, owner: ownerOf.get(i.target) }))),
        ...shellCalls(file)
          .filter((target) => ownerOf.get(target) !== m)
          .map((target) => ({ file, name: target, owner: ownerOf.get(target) })),
      ]);
      const globals = outsideGlobals(m).map(([name, definer]) => ({ file: definer, name, owner: ownerOf.get(definer) }));
      const breaks = [...taken, ...globals].flatMap(({ file, name, owner }) => {
        if (!owner) return [`${file}: ${label(name)} has no owner in ${MODULES_FILE}`];
        if (!isDeclared(name, used)) return [`${file}: ${label(name)} (${owner.name}) is not in Uses`];
        if (converted.includes(owner) && !isDeclared(name, exposedNames(owner))) {
          return [`${file}: ${owner.name} does not expose ${label(name)}`];
        }
        return [];
      });
      // A module that takes no outside name writes "None." in Uses. Then the scan must find none,
      // so a module with no dependency is not forced to name one. A module whose Uses rows all name
      // outside services takes no module name either. Any other module must show one.
      // Globals count as outside names too: a module that uses only globals has no import.
      const outside = taken.length + outsideGlobals(m).length;
      const claimsNone = /^None\.$/m.test(section(m.guide, "3. Uses") ?? "");
      if (claimsNone) {
        assert.equal(outside, 0, `${m.guide} Uses says None, but the code takes an outside name.`);
      } else if (!rows(m.guide, "3. Uses").every((r) => r[2].startsWith("Outside"))) {
        // A module that reaches others only over HTTP shows its route calls here.
        assert.ok(outside + outsideRoutes(m).length > 0, `${m.name}: the scan found no outside name.`);
      }
      assert.deepEqual(breaks, [], `MOD-2: ${m.guide} Uses does not match the code.`);
    });

    test(`${m.guide} uses: each owner names this module in Used by`, () => {
      const unlisted = unlistedUses(m, rows(m.guide, "3. Uses"), (o) => rows(o.guide, "2. Exposes"));
      assert.deepEqual(unlisted, [], "CORE-3: add the module to the Used by cell of these rows.");
    });

    test(`${m.guide} uses: each table row names the owner of the table`, () => {
      const wrong = rows(m.guide, "3. Uses")
        .filter(isTableRow)
        .flatMap((row) => ticked(row[0]).filter((t) => !cellModules(row[2]).some((o) => tablesIn(o, "2. Exposes").includes(t))));
      assert.deepEqual(wrong, [], `CORE-3: ${m.guide} names an owner that does not expose these tables.`);
    });

    test(`${m.guide} uses: each page loads the definition of each global`, () => {
      const breaks = m.all.filter((f) => f.startsWith("admin/") && f.endsWith(".html")).flatMap((page) => {
        const html = code(page);
        const loaded = [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((s) =>
          path.posix.join(path.posix.dirname(page), s[1]),
        );
        const inPage = [page, ...loaded.filter((f) => ownerOf.get(f) === m)].map(scriptCode).join("\n");
        return [...globalDefiners]
          .filter(([name, definer]) => ownerOf.get(definer) !== m && wordIn(inPage, name) && !loaded.includes(definer))
          .map(([name]) => `${page} loads no definition of ${name}`);
      });
      assertBaseline(breaks, m.all);
    });
  }

  test("exactly one guide exposes each table of the schema", () => {
    assert.ok(tables.length > 0, "No table found in database/schema.sql.");
    const exposedBy = converted.map((m) => [m.guide, tablesIn(m, "2. Exposes")]);
    assert.deepEqual(badlyOwned(tables, exposedBy), [], "CORE-3: a table has one owner. Other modules list it in Uses.");
  });

  test("a table with two owners or none, and a missing user, are reported", () => {
    const exposedBy = [["a.md", ["one", "two"]], ["b.md", ["two"]]];
    assert.deepEqual(badlyOwned(["one", "two", "three"], exposedBy), ["two: a.md, b.md", "three: none"]);

    const [timeline, evidence] = [byName.get("Timeline"), byName.get("Evidence records")];
    const uses = [["`x`, `y`", "`export`", "Evidence records"]];
    const exposes = (cell) => (o) => (o === evidence ? [["`x`", "`export`", cell]] : []);
    assert.deepEqual(unlistedUses(timeline, uses, exposes("Maps")), [`${evidence.guide}: \`x\` is used by Timeline`]);
    assert.deepEqual(unlistedUses(timeline, uses, exposes("Maps, Timeline (the model)")), []);
  });

  test("every BASELINE page exists and is in a converted module", () => {
    // A page outside these modules is never scanned, so its entry could not fail.
    const scanned = converted.flatMap((m) => m.all);
    assert.deepEqual(Object.keys(BASELINE).filter((key) => !scanned.includes(key.split(" ")[0])), []);
  });

  test("Uses makes no cycle between converted modules, except the known ones (MOD-5)", () => {
    // Route and table rows are no code link, the same as the layer check.
    const edges = (m) =>
      rows(m.guide, "3. Uses")
        .filter(countsForLayers)
        .map((row) => moduleForCell(row[2]))
        .filter((o) => o && converted.includes(o));
    assert.deepEqual(unknownCycles(converted, edges, CYCLE_BASELINE), [], "MOD-5: modules depend on each other.");
  });
});

/**
 * Each loop that the edges make and the known list does not name, as "A -> B -> A".
 * A known entry covers only a loop of exactly its modules, so a longer loop through them still fails.
 */
function unknownCycles(nodes, edges, known) {
  const cycles = [];
  const walk = (node, trail) => {
    if (!trail.includes(node)) return edges(node).forEach((next) => walk(next, [...trail, node]));
    const loop = trail.slice(trail.indexOf(node));
    const key = loop.map((x) => x.name).sort().join(" + ");
    if (!Object.hasOwn(known, key)) cycles.push([...loop, node].map((x) => x.name).join(" -> "));
  };
  nodes.forEach((node) => walk(node, []));
  return unique(cycles);
}

// ── Layers and cycles over every module (MOD-5, MOD-8) ───────────────────────

// Known breaks of the layer and cycle checks. Each entry names its issue in
// setup/ISSUES/issues.md. A new break fails, and so does a fixed break still listed.
const UPWARD_BASELINE = {
};
const CYCLE_BASELINE = {
  // The server mounts the deploy routes, and the deploy starts and health-checks the server.
  "API wiring + Deploy and server": "issue 605",
};

const LAYER_LINK_ROOTS = unique([...SCAN_ROOTS, "frontend"]);
const linkFiles = unique([
  ...LAYER_LINK_ROOTS.flatMap((root) => filesUnder(`${root}/`)),
  ...SHELL_FILES,
]).filter((f) => /\.(js|html|sh)$/.test(f) && !isVendoredFile(f));
const layerByName = new Map(modules.map((m) => [m.name, m.layer]));

/** The copy of a /assets/ path that exists. The file's own app is searched first, because each app has its own /assets/. */
function assetTarget(fromFile, spec) {
  const roots = fromFile.startsWith("admin/") ? ["admin", "frontend"] : ["frontend", "admin"];
  return roots.map((root) => `${root}${spec}`).find((c) => exists(c) && fs.statSync(path.join(REPO, c)).isFile());
}

/** Files that one file links to: an import, a script tag or a shell call. */
function linkTargets(file) {
  if (file.endsWith(".sh")) return shellCalls(file);
  const text = code(file);
  const specs = [
    ...text.matchAll(/\bfrom\s*["']([^"']+\.js)["']/g),
    ...text.matchAll(/\bimport\(\s*["']([^"']+\.js)["']\s*\)/g),
    ...(file.endsWith(".html") ? text.matchAll(/<script[^>]*\bsrc="([^"]+\.js)"/g) : []),
  ].map((m) => m[1]);
  const found = imports(file).map((i) => i.target);
  for (const spec of specs) {
    const target = spec.startsWith("/assets/")
      ? assetTarget(file, spec)
      : path.posix.join(path.posix.dirname(file), spec);
    if (target && exists(target) && fs.statSync(path.join(REPO, target)).isFile()) found.push(target);
  }
  return unique(found);
}

// A route or a table is not an import or a global, so its Uses row is no code link.
const NON_CODE_KINDS = new Set(["route", "table"]);

/** Whether one Uses row, as `[name, kind, owner]`, is a code link for the layer and cycle checks. */
function countsForLayers([, kind]) {
  const names = ticked(kind);
  return !(names.length === 1 && NON_CODE_KINDS.has(names[0]));
}

/** The links from one module to the owners named in its Uses rows that count as code links. */
function usesLinks(m, usesRows) {
  return usesRows.filter(countsForLayers).flatMap((row) => {
    const o = moduleForCell(row[2]);
    return o && o !== m ? [{ from: m.name, to: o.name, file: m.guide, target: o.name }] : [];
  });
}

/** Every link between two different modules: from the code, and from the Uses rows of converted guides. */
const MODULE_LINKS = [
  ...linkFiles.flatMap((file) => {
    const from = ownerOf.get(file);
    if (!from) return [];
    return linkTargets(file)
      .map((target) => ({ from: from.name, to: ownerOf.get(target)?.name, file, target }))
      .filter((link) => link.to && link.to !== from.name);
  }),
  ...converted.flatMap((m) => usesLinks(m, rows(m.guide, "3. Uses"))),
];

/** Keys "file uses target" of each link that points to a higher layer (MOD-8). */
function upwardLinks(links, layers) {
  return unique(links.filter((l) => layers.get(l.to) > layers.get(l.from)).map((l) => `${l.file} uses ${l.target}`));
}

/** Each group of modules that reach each other through the links, as "A + B" with names sorted (MOD-5). */
function cycleGroups(names, links) {
  const reachable = (start) => {
    const seen = new Set();
    const stack = [start];
    while (stack.length) {
      const node = stack.pop();
      for (const l of links) {
        if (l.from === node && !seen.has(l.to)) {
          seen.add(l.to);
          stack.push(l.to);
        }
      }
    }
    return seen;
  };
  const reach = new Map(names.map((n) => [n, reachable(n)]));
  const groups = new Set();
  for (const a of names) {
    const group = names.filter((b) => b !== a && reach.get(a).has(b) && reach.get(b).has(a));
    if (group.length) groups.add([a, ...group].sort().join(" + "));
  }
  return [...groups];
}

/** Keys found that the known list does not hold, and keys known that were not found. */
function compareKnown(found, known) {
  return {
    added: found.filter((key) => !Object.hasOwn(known, key)),
    fixed: Object.keys(known).filter((key) => !found.includes(key)),
  };
}

describe("modules: layers (MOD-8)", () => {
  test("every module has a layer from 1 to 4", () => {
    const bad = registry.modules.filter((m) => ![1, 2, 3, 4].includes(m.layer)).map((m) => m.name);
    assert.deepEqual(bad, [], `MOD-8: ${MODULES_FILE} gives these modules no layer from 1 to 4.`);
  });

  test("the scan finds links that it must find", () => {
    const has = (from, to) => MODULE_LINKS.some((l) => l.from === from && l.to === to);
    assert.ok(has("Arbor", "Visual placement"), "The scan missed a bridge import (Arbor to Visual placement).");
    assert.ok(has("Timeline", "Evidence records"), "The scan missed a model require (Timeline to Evidence records).");
  });

  test("D-107: a route or table Uses row is not a layer link; an export row is", () => {
    const from = { name: "Public data access", guide: "setup/ARCHITECTURE/public-data-access.md" };
    const usesRows = [
      ["`GET /evidence`", "`route`", "Evidence records"],
      ["`wikipedia_article_signals`", "`table`", "Deploy and server"],
      ["`getEvidence`", "`export`", "Evidence records"],
    ];
    const targets = usesLinks(from, usesRows).map((l) => l.target);
    assert.deepEqual(
      targets,
      ["Evidence records"],
      "D-107: a route or table row made a layer link, or an export row was dropped.",
    );
  });

  test("no module uses a module in a higher layer, except the known breaks", () => {
    const found = upwardLinks(MODULE_LINKS, layerByName);
    const { added, fixed } = compareKnown(found, UPWARD_BASELINE);
    assert.deepEqual(added, [], `MOD-8: a link points up a layer. Rule: ${RULES} MOD-8.`);
    assert.deepEqual(fixed, [], "An UPWARD_BASELINE entry is fixed. Remove it from this test.");
  });

  test("no cycle between modules, except the known ones (MOD-5)", () => {
    const found = cycleGroups(modules.map((m) => m.name), MODULE_LINKS);
    const { added, fixed } = compareKnown(found, CYCLE_BASELINE);
    assert.deepEqual(added, [], `MOD-5: modules depend on each other. Rule: ${RULES} MOD-5.`);
    assert.deepEqual(fixed, [], "A CYCLE_BASELINE entry is fixed. Remove it from this test.");
  });
});

// ── Footprint (TEST-10) ──────────────────────────────────────────────────────

// HTML and CSS are not read: a link in a page is content, not a connection that the code makes.
const FOOTPRINT_TYPES = /\.(js|mjs|py|sh|conf|yml)$/;
// Names in these hosts are XML namespaces, vocabularies, samples or the site itself.
const NOT_OUTSIDE_HOSTS = /(^|\.)(w3\.org|schema\.org|sitemaps\.org|example\.(com|org)|thejesuswebsite\.(com|org))$/;
// Hits that are not a store, file or connection. Each key is "<file> <kind> <name>".
const FOOTPRINT_EXCEPTIONS = {
  "frontend/assets/js/utils/safe-url.js host relative.invalid": "a placeholder base that is never requested",
  "admin/assets/js/admin-rich-text-editor.js host relative.invalid": "a placeholder base that is never requested",
  "admin/assets/js/admin-rich-text-paste.js host relative.invalid": "a placeholder base that is never requested",
  "api/lib/rich-text-document.js host relative.invalid": "a placeholder base that is never requested",
  "frontend/assets/js/cookies.js host eur-lex.europa.eu": "a link shown to the reader",
  "frontend/assets/js/cookies.js host www.legislation.gov.uk": "a link shown to the reader",
  "api/scripts/map-places/map-places.js host pleiades.stoa.org": "a gazetteer link kept with each place, never requested",
  "api/scripts/map-places/map-areas.js host pleiades.stoa.org": "a gazetteer link kept with each area, never requested",
  "frontend/assets/js/utils/storage.js storage __storage_test__": "a probe key, removed as soon as it is written",
  "api/scripts/run-lighthouse.js file warm-up.json": "a report in a temporary folder that the same run removes",
  "api/services/page-generator.js host github.com": "a profile address in the publisher's structured data, never requested",
  "api/services/page-generator.js host twitter.com": "a profile address in the publisher's structured data, never requested",
  "api/services/page-generator.js host www.balaclavapc.org": "the publisher's church in his structured data, never requested",
};

/** The text of one file without its comments, so that a name in a comment is not a use. */
function footprintText(file) {
  if (/\.(js|mjs)$/.test(file)) return code(file);
  return read(file).replace(/"""[\s\S]*?"""/g, "").replace(/(^|\s)#[^\n]*/g, "$1");
}

/** Each table, environment value, browser store key, data file and outside host in one source text. */
function footprint(text) {
  const found = [];
  const add = (kind, pattern) => {
    for (const m of text.matchAll(pattern)) found.push(`${kind} ${m.slice(1).find(Boolean)}`);
  };
  for (const table of tables) {
    const use = new RegExp(`\\b(?:FROM|JOIN|INTO|UPDATE)\\s+${table}\\b`);
    if (use.test(text)) found.push(`table ${table}`);
  }
  add("env", /process\.env\.(\w+)|os\.environ(?:\.get\(|\[)\s*["'](\w+)/g);
  add("file", /["'`/]([\w.-]+\.(?:db|json|jsonl|xml|csv|mmdb|txt|svg))["'`]/g);
  add("host", /https?:\/\/((?:[a-zA-Z0-9-]+\.)+[a-z]{2,}|localhost:\d+|127\.0\.0\.1:\d+)/g);
  for (const m of text.matchAll(/(?:local|session)Storage\.(?:get|set|remove)Item\(\s*(?:["']([^"']+)["']|(\w+))/g)) {
    const key = m[1] ?? text.match(new RegExp(`\\b${m[2]}\\s*=\\s*["']([^"']+)["']`))?.[1];
    if (key) found.push(`storage ${key}`);
  }
  return unique(found).filter((hit) => !(hit.startsWith("host ") && NOT_OUTSIDE_HOSTS.test(hit.slice(5))));
}

/** The hits whose name is in no backticked span of the guide. */
function unrecorded(hits, guideText) {
  const spans = [...guideText.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
  return hits.filter((hit) => !spans.some((span) => wordIn(span, hit.slice(hit.indexOf(" ") + 1))));
}

const footprintOf = (m) =>
  m.all
    .filter((file) => FOOTPRINT_TYPES.test(file) && !file.startsWith("database/") && !isVendoredFile(file))
    .flatMap((file) => footprint(footprintText(file)).map((hit) => ({ file, hit })));

describe("module guides: footprint (TEST-10)", () => {
  const seen = modules.filter((m) => m.guide).map((m) => ({ m, uses: footprintOf(m) }));

  test("the scan finds each kind", () => {
    const kinds = unique(seen.flatMap(({ uses }) => uses.map(({ hit }) => hit.split(" ")[0])));
    assert.deepEqual(kinds.sort(), ["env", "file", "host", "storage", "table"]);
  });

  test("a hit that the guide does not name is reported", () => {
    const hits = footprint('db.prepare("SELECT id FROM evidence"); process.env.SAMPLE_KEY; const K = "seen"; localStorage.getItem(K)');
    assert.deepEqual(hits, ["table evidence", "env SAMPLE_KEY", "storage seen"]);
    assert.deepEqual(unrecorded(hits, "| `evidence` | `SAMPLE_KEY` |"), ["storage seen"]);
  });

  test("every exception still matches a use", () => {
    const all = seen.flatMap(({ uses }) => uses.map(({ file, hit }) => `${file} ${hit}`));
    assert.deepEqual(Object.keys(FOOTPRINT_EXCEPTIONS).filter((key) => !all.includes(key)), []);
  });

  for (const { m, uses } of seen) {
    test(`${m.guide} footprint: each store, file and connection is in the guide`, () => {
      const wanted = uses.filter(({ file, hit }) => !FOOTPRINT_EXCEPTIONS[`${file} ${hit}`]).map(({ hit }) => hit);
      const found = unrecorded(unique(wanted), read(m.guide)).map((hit) => `${m.guide} ${hit}`);
      const { added, fixed } = compareBaseline(found, [m.guide], FOOTPRINT_BASELINE);
      assert.deepEqual(added, [], `TEST-10 Footprint: ${m.guide} does not name these. Add each one to the guide.`);
      assert.deepEqual(fixed, [], "A FOOTPRINT_BASELINE entry is fixed. Remove it from this test.");
    });
  }
});

/** Known-break entries that name no issue, or an issue that has no row in the log. */
function unloggedBreaks(lists, log) {
  return lists.flatMap((list) => Object.entries(list)).filter(([, reason]) => {
    const number = reason.match(/^issue (\d+)$/)?.[1];
    return !number || (log !== null && !new RegExp(`^\\| ${number} \\|`, "m").test(log));
  }).map(([key, reason]) => `${key}: ${reason}`);
}

describe("modules: known breaks are logged (D-087)", () => {
  const log = exists(ISSUE_DIR)
    ? fs.readdirSync(path.join(REPO, ISSUE_DIR)).filter((f) => f.endsWith(".md")).map((f) => read(`${ISSUE_DIR}/${f}`)).join("\n")
    : null;

  test("each known-break entry names an issue, and the local log holds it", () => {
    assert.deepEqual(unloggedBreaks([BASELINE, FOOTPRINT_BASELINE, UPWARD_BASELINE, CYCLE_BASELINE], log), [], `D-087: log each known break in ${ISSUE_DIR}.`);
  });

  test("an entry with no issue, or with an unlogged one, is reported", () => {
    const sample = [{ a: "later", b: "issue 2", c: "issue 3" }];
    assert.deepEqual(unloggedBreaks(sample, "| 2 | x |\n"), ["a: later", "c: issue 3"]);
    assert.deepEqual(unloggedBreaks(sample, null), ["a: later"]);
  });
});

describe("modules: layer and cycle scans can fail", () => {
  test("an upward link is reported, and a downward link is not", () => {
    const layers = new Map([["A", 1], ["B", 2]]);
    const up = { from: "A", to: "B", file: "a.js", target: "b.js" };
    const down = { from: "B", to: "A", file: "b.js", target: "a.js" };
    assert.deepEqual(upwardLinks([up, down], layers), ["a.js uses b.js"]);
  });

  test("a cycle is reported, and a one-way chain is not", () => {
    const names = ["A", "B", "C"];
    assert.deepEqual(cycleGroups(names, [{ from: "A", to: "B" }, { from: "B", to: "A" }, { from: "B", to: "C" }]), ["A + B"]);
    assert.deepEqual(cycleGroups(names, [{ from: "A", to: "B" }, { from: "B", to: "C" }]), []);
  });

  test("a global scan reads the script of a page and not its screen text", () => {
    const page = '<title>Admin Sign In</title><script src="a.js"></script><button onclick="Other.go()">Admin</button>';
    assert.ok(!wordIn(pageScript(page), "Admin"));
    assert.ok(wordIn(pageScript(page), "Other"));
    assert.ok(wordIn(pageScript(`${page}<script>\n  Admin.api.get("/x");\n</script>`), "Admin"));
  });

  test("a known cycle is accepted, and any other loop is reported", () => {
    const [a, b, c] = ["A", "B", "C"].map((name) => ({ name }));
    const next = new Map([[a, [b]], [b, [a, c]], [c, [a]]]);
    const found = unknownCycles([a, b, c], (n) => next.get(n), { "A + B": "issue 1" });
    assert.ok(found.length > 0 && found.every((loop) => loop.includes("C")), `Got: ${found.join("; ")}`);
    next.set(b, [a]);
    assert.deepEqual(unknownCycles([a, b], (n) => next.get(n), { "A + B": "issue 1" }), []);
    assert.deepEqual(unknownCycles([a, b], (n) => next.get(n), {}), ["A -> B -> A", "B -> A -> B"]);
  });

  test("a known list reports a new break and a fixed break", () => {
    assert.deepEqual(compareKnown(["x"], { y: "issue 1" }), { added: ["x"], fixed: ["y"] });
  });
});

// ── Rich-text files: ownership and the vendored exemption ────────────────────
describe("modules: rich-text created files (MOD-6)", () => {
  const CREATED = {
    "admin/assets/js/admin-rich-text-editor.js": "Admin editor parts",
    "admin/assets/js/admin-rich-text-table.js": "Admin editor parts",
    "admin/assets/js/admin-rich-text-paste.js": "Admin editor parts",
    "admin/assets/css/admin-components/rich-text-editor.css": "Admin editor parts",
    "admin/assets/vendor/prosemirror/prosemirror.js": "Admin editor parts",
    "admin/assets/vendor/prosemirror/prosemirror.css": "Admin editor parts",
    "admin/assets/vendor/prosemirror/LICENSE": "Admin editor parts",
    "frontend/assets/js/utils/rich-text.js": "Public text helpers",
    "api/lib/rich-text-document.js": "Essay records",
    "frontend/assets/css/pages/journal-print.css": "Essay records",
    "api/scripts/check-rich-text.js": "Database",
    "database/migrations/061_rich_text_body_format.sql": "Database",
    "database/migrations/067_drop_markdown_format_and_originals.sql": "Database",
  };

  test("each created file is owned exactly once, by the named module", () => {
    const all = modules.flatMap((m) => m.all);
    for (const [file, owner] of Object.entries(CREATED)) {
      assert.ok(exists(file), `MOD-6: ${file} does not exist.`);
      assert.equal(all.filter((f) => f === file).length, 1,
        `MOD-6: ${file} must have exactly one owner in ${MODULES_FILE}.`);
      assert.equal(ownerOf.get(file)?.name, owner,
        `MOD-6: ${file} is owned by ${ownerOf.get(file)?.name}, not ${owner}.`);
    }
    assert.equal(registry.complete, true, `MOD-6: ${MODULES_FILE} complete must stay true.`);
  });

  test("the vendored exemption covers vendor files and no house file", () => {
    assert.ok(isVendoredFile("admin/assets/vendor/prosemirror/prosemirror.js"));
    assert.ok(!isVendoredFile("admin/assets/js/admin-rich-text-editor.js"));
    assert.ok(!sourceFiles.some(isVendoredFile),
      "A vendored file reached the house-code global scan.");
    assert.ok(!linkFiles.some(isVendoredFile),
      "A vendored file reached the layer link scan.");
  });
});

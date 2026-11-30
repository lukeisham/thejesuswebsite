// Guide test for the module guides and setup/ARCHITECTURE/modules.json (TEST-10).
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
const UNOWNED_KNOWN = [
  "admin/assets/css/admin-base/reset.css",
  "admin/assets/css/admin-base/typography.css",
  "admin/assets/css/admin-base/variables.css",
  "admin/assets/css/admin-components/admin-editor-new-forms.css",
  "admin/assets/css/admin-components/admin-editor-shared-forms.css",
  "admin/assets/css/admin-components/admin-filter-bar.css",
  "admin/assets/css/admin-components/admin-list-page.css",
  "admin/assets/css/admin-components/buttons.css",
  "admin/assets/css/admin-components/cards.css",
  "admin/assets/css/admin-components/credential-list.css",
  "admin/assets/css/admin-components/evidence-editor-relations.css",
  "admin/assets/css/admin-components/figure-captions.css",
  "admin/assets/css/admin-components/footnotes-panel.css",
  "admin/assets/css/admin-components/forms.css",
  "admin/assets/css/admin-components/image-picker.css",
  "admin/assets/css/admin-components/insert-image.css",
  "admin/assets/css/admin-components/mla-sources.css",
  "admin/assets/css/admin-components/modals.css",
  "admin/assets/css/admin-components/resources-list.css",
  "admin/assets/css/admin-components/tables.css",
  "admin/assets/css/admin-components/toasts.css",
  "admin/assets/css/admin-diagrams/arbor-canvas.css",
  "admin/assets/css/admin-diagrams/arbor-connect-menu.css",
  "admin/assets/css/admin-diagrams/arbor-edge-menu.css",
  "admin/assets/css/admin-diagrams/arbor-edge-reroute.css",
  "admin/assets/css/admin-diagrams/arbor-panel-form.css",
  "admin/assets/css/admin-diagrams/arbor-panel.css",
  "admin/assets/css/admin-diagrams/arbor-pen-badges.css",
  "admin/assets/css/admin-diagrams/arbor-pen-base.css",
  "admin/assets/css/admin-diagrams/arbor-pen-chips.css",
  "admin/assets/css/admin-diagrams/arbor-tokens.css",
  "admin/assets/css/admin-diagrams/arbor-toolbar.css",
  "admin/assets/css/admin-diagrams/arbor-zoom.css",
  "admin/assets/css/admin-diagrams/arbor.css",
  "admin/assets/css/admin-diagrams/holding-pen-panel.css",
  "admin/assets/css/admin-layout/grid.css",
  "admin/assets/css/admin-layout/sidebar.css",
  "admin/assets/css/admin-layout/topbar-actions.css",
  "admin/assets/css/admin.css",
  "admin/assets/css/analytics.css",
  "admin/assets/css/evidence-bulk.css",
  "admin/assets/css/evidence.css",
  "admin/assets/css/identifiers.css",
  "admin/assets/css/news.css",
  "admin/assets/css/settings.css",
  "admin/assets/js/admin-credentials.js",
  "admin/assets/js/admin-editor-scaffold.js",
  "admin/assets/js/admin-figure-captions.js",
  "admin/assets/js/admin-figure-shortcodes.js",
  "admin/assets/js/admin-footnotes-panel.js",
  "admin/assets/js/admin-form-builder.js",
  "admin/assets/js/admin-identifiers.js",
  "admin/assets/js/admin-image-picker.js",
  "admin/assets/js/admin-insert-image.js",
  "admin/assets/js/admin-mla-sources.js",
  "admin/assets/js/admin-resources-pen.js",
  "admin/assets/js/admin-resources-topic.js",
  "admin/assets/js/admin-shortcode-help.js",
  "admin/assets/js/dashboard.js",
  "admin/assets/js/passkey.js",
  "admin/auth/login.css",
  "admin/auth/login.html",
  "admin/auth/register.css",
  "admin/auth/register.html",
  "admin/collections/index.html",
  "admin/index.html",
  "admin/settings/index.html",
  "api/lib/image-display-copy.js",
  "api/lib/image-standardize.js",
  "api/lib/journal-field-validation.js",
  "api/models/collection.model.js",
  "api/models/content.model.js",
  "api/models/credential.model.js",
  "api/models/drafts.model.js",
  "api/models/mla-source.model.js",
  "api/models/search.model.js",
  "api/models/site-settings.model.js",
  "api/routes/auth.js",
  "api/routes/collections.js",
  "api/routes/content.js",
  "api/routes/dev-bypass.js",
  "api/routes/drafts.js",
  "api/routes/passkey.js",
  "api/routes/search.js",
  "api/routes/site-settings.js",
  "api/routes/sources.js",
  "api/routes/uploads.js",
  "api/scripts/backfill-evidence-images.js",
  "api/scripts/cleanup-credentials.js",
  "api/scripts/run-lighthouse.js",
  "api/scripts/stamp-about-dates.js",
  "api/scripts/standardize-existing-uploads.js",
  "api/scripts/strip-void-closing-tags.js",
  "frontend/404.html",
  "frontend/about.html",
  "frontend/assets/css/base/animations.css",
  "frontend/assets/css/base/invisible-header.css",
  "frontend/assets/css/base/reset.css",
  "frontend/assets/css/base/typography.css",
  "frontend/assets/css/base/variables.css",
  "frontend/assets/css/components/badges.css",
  "frontend/assets/css/components/breadcrumbs.css",
  "frontend/assets/css/components/breakout.css",
  "frontend/assets/css/components/buttons.css",
  "frontend/assets/css/components/cards.css",
  "frontend/assets/css/components/content-table.css",
  "frontend/assets/css/components/cookie-consent.css",
  "frontend/assets/css/components/empty-states.css",
  "frontend/assets/css/components/figures.css",
  "frontend/assets/css/components/filters.css",
  "frontend/assets/css/components/filters/filter-chips.css",
  "frontend/assets/css/components/icons.css",
  "frontend/assets/css/components/infinite-scroll.css",
  "frontend/assets/css/components/inline-citation.css",
  "frontend/assets/css/components/loading.css",
  "frontend/assets/css/components/search.css",
  "frontend/assets/css/components/search/search-results.css",
  "frontend/assets/css/components/sidebar.css",
  "frontend/assets/css/components/tables.css",
  "frontend/assets/css/components/toasts.css",
  "frontend/assets/css/components/verse-blocks.css",
  "frontend/assets/css/layout/footer.css",
  "frontend/assets/css/layout/grid.css",
  "frontend/assets/css/layout/navigation.css",
  "frontend/assets/css/layout/navigation/navigation-responsive.css",
  "frontend/assets/css/pages/about.css",
  "frontend/assets/css/pages/arbor.css",
  "frontend/assets/css/pages/arbor/arbor-nodes.css",
  "frontend/assets/css/pages/blog.css",
  "frontend/assets/css/pages/challenge-detail.css",
  "frontend/assets/css/pages/challenge-list.css",
  "frontend/assets/css/pages/debate.css",
  "frontend/assets/css/pages/donation.css",
  "frontend/assets/css/pages/essays-list.css",
  "frontend/assets/css/pages/evidence.css",
  "frontend/assets/css/pages/evidence/evidence-list.css",
  "frontend/assets/css/pages/home.css",
  "frontend/assets/css/pages/journal-body.css",
  "frontend/assets/css/pages/journal-footer.css",
  "frontend/assets/css/pages/journal-header.css",
  "frontend/assets/css/pages/journal-responses.css",
  "frontend/assets/css/pages/journal-two-column.css",
  "frontend/assets/css/pages/news-and-blog.css",
  "frontend/assets/css/pages/news.css",
  "frontend/assets/css/pages/resources-index.css",
  "frontend/assets/css/pages/resources.css",
  "frontend/contextual-essays/[slug].html",
  "frontend/contextual-essays/index.html",
  "frontend/debate/academic-challenges.html",
  "frontend/debate/academic-challenges/[slug].html",
  "frontend/debate/historiography/[slug].html",
  "frontend/debate/historiography/index.html",
  "frontend/debate/index.html",
  "frontend/debate/popular-challenges.html",
  "frontend/debate/popular-challenges/[slug].html",
  "frontend/debate/responses/[slug].html",
  "frontend/debate/responses/index.html",
  "frontend/evidence/[slug].html",
  "frontend/evidence/index.html",
  "frontend/evidence/search.html",
  "frontend/index.html",
  "frontend/news-and-blog/blog/[slug].html",
  "frontend/news-and-blog/blog/index.html",
  "frontend/news-and-blog/index.html",
  "frontend/news-and-blog/news/[slug].html",
  "frontend/news-and-blog/news/index.html",
  "frontend/resources/apologetics.html",
  "frontend/resources/events.html",
  "frontend/resources/external-witnesses.html",
  "frontend/resources/index.html",
  "frontend/resources/internal-witnesses.html",
  "frontend/resources/manuscripts.html",
  "frontend/resources/miracles.html",
  "frontend/resources/objects.html",
  "frontend/resources/ot-verses.html",
  "frontend/resources/parables.html",
  "frontend/resources/people.html",
  "frontend/resources/places.html",
  "frontend/resources/sermons-and-sayings.html",
  "frontend/resources/sites.html",
  "frontend/resources/sources.html",
  "frontend/resources/world-events.html",
  "scratchpad/append_issue_149.py",
  "scratchpad/append_issue_150.py",
  "scratchpad/append_issues.py",
  "scratchpad/fix_v2_path_refs.py",
  "tools/setup.sh",
];

const APP_GUIDE = "Website_guide.md";
const INTENT_CAP = { app: 50, other: 40 };
const INTENT_EXCEPTIONS = {
  "performance-and-caching.md": { cap: 50, reason: "D-076" },
};

const BASELINE = {};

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

const registry = JSON.parse(read(MODULES_FILE));
const modules = registry.modules.map((m) => ({ ...m, all: m.files.filter(exists).flatMap(filesUnder) }));
const byName = new Map(modules.map((m) => [m.name, m]));
const ownerOf = new Map(modules.flatMap((m) => m.all.map((file) => [file, m])));
const sourceFiles = SCAN_ROOTS.flatMap((root) => filesUnder(`${root}/`)).filter((f) => /\.(js|html)$/.test(f));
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

  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](\.[^"']+)["']/g)) add(m[2], listed(m[1]));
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
    if (/^(Admin|UpdateRecord|showToast)/.test(m[1]) && !globalDefiners.has(m[1])) globalDefiners.set(m[1], file);
  }
}

/** Admin globals that the files of `m` read and another module defines. */
function outsideGlobals(m) {
  const own = m.all.filter((f) => f.startsWith("admin/"));
  return [...globalDefiners].filter(
    ([name, definer]) => ownerOf.get(definer) !== m && own.some((f) => wordIn(code(f), name)),
  );
}

function mountedRoutes(m) {
  const server = code("api/server.js");
  return m.all.filter((f) => f.startsWith("api/routes/")).flatMap((file) => {
    const name = path.basename(file, ".js");
    const mount = server.match(new RegExp(`app\\.use\\(\\s*["'](/[^"']*)["'][^;]*routes/${name}["']`))?.[1];
    if (!mount) return [];
    return [...code(file).matchAll(/router\.(get|post|put|patch|delete)\(\s*["']([^"']*)["']/g)].map((r) => ({
      method: r[1].toUpperCase(),
      route: (mount + r[2]).replace(/\/$/, ""),
      mount,
    }));
  });
}

const matches = (route, called) =>
  new RegExp(`^${route.replace(/:\w+/g, "[^/]+")}$`).test(called);

/** Routes that one source text calls, through request() or Admin.api. */
function calledRoutes(text, routes) {
  const calls = [...text.matchAll(/(?:\.(get|post|put|del|delete)|request)\(\s*[`"'](\/[^`"']*)[`"']/g)];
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

// ── Coverage (MOD-6) ─────────────────────────────────────────────────────────

describe(`${MODULES_FILE}: coverage (MOD-6)`, () => {
  test("the list has modules and files", () => {
    assert.ok(modules.length > 0 && ownerOf.size > 0, `${MODULES_FILE} names no files.`);
  });

  test("every path exists", () => {
    const paths = registry.modules.flatMap((m) => [...m.files, m.guide, ...m.topic_guides].filter(Boolean));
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
      const routes = mountedRoutes(m).map((r) => `${r.method} ${r.route}`);
      const missing = PARTS.flatMap((part) => rows(m.guide, part)).flatMap((row) => {
        const named = modules.filter((o) => row.some((cell) => cell.startsWith(o.name)));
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
      const ownTables = tables.filter((t) => new RegExp(`(INSERT INTO|UPDATE|DELETE FROM)\\s+${t}\\b`).test(own));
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
      assert.ok(taken.length > 0, `${m.name}: the scan found no outside name.`);
      assert.deepEqual(breaks, [], `MOD-2: ${m.guide} Uses does not match the code.`);
    });

    test(`${m.guide} uses: each page loads the definition of each global`, () => {
      const breaks = m.all.filter((f) => f.startsWith("admin/") && f.endsWith(".html")).flatMap((page) => {
        const html = code(page);
        const loaded = [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((s) =>
          path.posix.join(path.posix.dirname(page), s[1]),
        );
        const inPage = [page, ...loaded.filter((f) => ownerOf.get(f) === m)].map(code).join("\n");
        return [...globalDefiners]
          .filter(([name, definer]) => ownerOf.get(definer) !== m && wordIn(inPage, name) && !loaded.includes(definer))
          .map(([name]) => `${page} loads no definition of ${name}`);
      });
      assertBaseline(breaks, m.all);
    });
  }

  test("every BASELINE page exists and is in a converted module", () => {
    // A page outside these modules is never scanned, so its entry could not fail.
    const scanned = converted.flatMap((m) => m.all);
    assert.deepEqual(Object.keys(BASELINE).filter((key) => !scanned.includes(key.split(" ")[0])), []);
  });

  test("Uses makes no cycle between converted modules (MOD-5)", () => {
    const edges = (m) =>
      rows(m.guide, "3. Uses").flatMap((row) => converted.filter((o) => row[2].startsWith(o.name)));
    const cycles = [];
    const walk = (m, trail) => {
      if (trail.includes(m)) return cycles.push([...trail, m].map((x) => x.name).join(" -> "));
      edges(m).forEach((next) => walk(next, [...trail, m]));
    };
    converted.forEach((m) => walk(m, []));
    assert.deepEqual(unique(cycles), [], "MOD-5: modules depend on each other.");
  });
});

// ── Layers and cycles over every module (MOD-5, MOD-8) ───────────────────────

// Known breaks of the layer and cycle checks. Each entry names its issue in
// setup/ISSUES/issues.md. A new break fails, and so does a fixed break still listed.
const UPWARD_BASELINE = {
  "frontend/assets/js/evidence-detail.js uses frontend/assets/js/esv_verse.js": "issue 454",
  "scripts/sync-vector-sidecar.sh uses scripts/pm2-apply.js": "issue 457",
  "setup/ARCHITECTURE/wikipedia-ranking-pipeline.md uses Deploy and server": "issue 457",
  "setup/ARCHITECTURE/wikipedia-quality-grid.md uses Deploy and server": "issue 458",
};
const CYCLE_BASELINE = {
  "ESV verses + Public page scripts": "issue 455",
  "Content records + Timeline": "issue 456",
};

const LAYER_LINK_ROOTS = unique([...SCAN_ROOTS, "frontend"]);
const linkFiles = unique([
  ...LAYER_LINK_ROOTS.flatMap((root) => filesUnder(`${root}/`)),
  ...SHELL_FILES,
]).filter((f) => /\.(js|html|sh)$/.test(f));
const layerByName = new Map(modules.map((m) => [m.name, m.layer]));

/** The copy of a /assets/ path that exists. The file's own app is searched first (D-017). */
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

/** Every link between two different modules: from the code, and from the Uses rows of converted guides. */
const MODULE_LINKS = [
  ...linkFiles.flatMap((file) => {
    const from = ownerOf.get(file);
    if (!from) return [];
    return linkTargets(file)
      .map((target) => ({ from: from.name, to: ownerOf.get(target)?.name, file, target }))
      .filter((link) => link.to && link.to !== from.name);
  }),
  ...converted.flatMap((m) =>
    rows(m.guide, "3. Uses").flatMap((row) =>
      modules
        .filter((o) => o !== m && row[2].startsWith(o.name))
        .map((o) => ({ from: m.name, to: o.name, file: m.guide, target: o.name })),
    ),
  ),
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
    assert.ok(has("Timeline", "Content records"), "The scan missed a model require (Timeline to Content records).");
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

  test("a known list reports a new break and a fixed break", () => {
    assert.deepEqual(compareKnown(["x"], { y: "issue 1" }), { added: ["x"], fixed: ["y"] });
  });
});

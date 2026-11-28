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
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const RULES = "setup/Vibe_coding_rules.md";
const GUIDE_DIR = "setup/ARCHITECTURE";
const MODULES_FILE = `${GUIDE_DIR}/modules.json`;
const PARTS = ["1. Receives", "2. Exposes", "3. Uses", "4. Cross-module behaviour"];

// Module guides that progressive review has not converted. The list only shrinks.
const NOT_YET_CONVERTED = [
  "analytics.md",
  "deployment.md",
  "esv-api.md",
  "maps.md",
  "timeline.md",
  "wikipedia-quality-grid.md",
  "wikipedia-ranking-pipeline.md",
];

const APP_GUIDE = "Website_guide.md";
const INTENT_CAP = { app: 50, other: 40 };
const INTENT_EXCEPTIONS = {
  "performance-and-caching.md": { cap: 50, reason: "D-076" },
};

const BASELINE = {
  "admin/diagrams/arbor.html loads no definition of showToast":
    "The page lacks the admin-toasts.js script, so arbor messages never show.",
};

const SCAN_ROOTS = ["api", "frontend/assets/js", "admin", "mcp-server", "scripts"];
const SKIPPED_DIRS = new Set(["node_modules", "tests", ".git"]);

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

/** Routes of `m` that one outside file calls, through request() or Admin.api. */
function calledRoutes(file, routes) {
  const calls = [...code(file).matchAll(/(?:\.(get|post|put|del|delete)|request)\(\s*[`"'](\/[^`"']*)[`"']/g)];
  return calls.flatMap(([, verb, raw]) => {
    const method = { undefined: "GET", del: "DELETE" }[verb] ?? verb.toUpperCase();
    let called = raw.replace(/(?<!\/)\$\{[^}]*\}$/, "").replace(/\$\{[^}]*\}/g, "x");
    if (called.endsWith("/")) called += "x";
    // Literal paths are tried first, so "/admin" is not read as "/:id".
    const candidates = routes.filter((r) => r.method === method && matches(r.route, called));
    const hit = candidates.find((r) => r.route === called) ?? candidates[0];
    return hit ? [`${hit.method} ${hit.route}`] : [];
  });
}

function assertBaseline(found, prefix) {
  const known = Object.keys(BASELINE).filter((key) => key.startsWith(prefix));
  assert.deepEqual(found.filter((b) => !BASELINE[b]), [], `New break. Rule: ${RULES} TEST-10.`);
  assert.deepEqual(
    known.filter((key) => !found.includes(key)),
    [],
    "A BASELINE entry is fixed. Remove it from this test.",
  );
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

  test("when complete is true, every source file has an owner", () => {
    if (!registry.complete) return;
    assert.deepEqual(sourceFiles.filter((f) => !ownerOf.has(f)), [], `MOD-6: unowned files.`);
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
          if (["export", "global", "route", "table", "snapshot", "class", "service", "user action"].includes(token)) {
            return false;
          }
          if (/^(GET|POST|PUT|PATCH|DELETE) /.test(token)) return !routes.includes(token);
          return !exists(token) && !wordIn(corpus, token.replace(/\(\)$/, "").replace(/^\./, ""));
        });
      });
      assert.deepEqual(missing, [], `${m.guide}: a name is not in the code.`);
    });

    test(`${m.guide} rows name real modules`, () => {
      const cells = [...rows(m.guide, "2. Exposes"), ...rows(m.guide, "3. Uses")].map((row) => row[2]);
      assert.ok(cells.length > 0, `${m.guide} has empty Exposes and Uses tables.`);
      const bad = cells.filter((cell) => !modules.some((o) => cell.startsWith(o.name)));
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
        const byRoute = calledRoutes(file, routes).filter((r) => !exposed.includes(r));
        const byGlobal = ownGlobals.filter((g) => wordIn(text, g) && !exposed.includes(g));
        return [...byImport, ...byTable, ...byRoute, ...byGlobal].map((name) => `${file}: ${name}`);
      });
      assert.deepEqual(breaks, [], `MOD-2: ${m.guide} Exposes does not list these names.`);
    });

    test(`${m.guide} uses: each outside name is listed and exposed`, () => {
      const used = usedNames(m);
      const taken = m.all.flatMap((file) =>
        imports(file)
          .filter((i) => ownerOf.get(i.target) !== m)
          .flatMap((i) => i.names.map((name) => ({ file, name, owner: ownerOf.get(i.target) }))),
      );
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
      assertBaseline(breaks, `admin/diagrams/${m.name.toLowerCase()}.html`);
    });
  }

  test("every BASELINE page exists", () => {
    assert.deepEqual(Object.keys(BASELINE).filter((key) => !exists(key.split(" ")[0])), []);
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

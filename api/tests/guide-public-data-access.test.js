// Guide test for setup/ARCHITECTURE/public-data-access.md ("Cross-module behaviour", rows 1 to 3).
// It also checks section 3 (Uses) both ways: every route that api.js calls is listed,
// and every listed route is still called by api.js.
//
// This file does not test behaviour. It reads source files as text. The known
// exception list (BASELINE) only gets shorter: an entry that is fixed fails the test.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-data-access.md";
const CLIENT = "frontend/assets/js/api.js";
const BASELINE = [];

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Every frontend .js file outside test folders, as repo-relative paths. */
function frontendJs(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tests" || entry.name === "node_modules") continue;
      out.push(...frontendJs(rel));
    } else if (entry.name.endsWith(".js")) {
      out.push(rel);
    }
  }
  return out;
}

/** Replace comments and string contents with spaces, so only code is searched. */
function codeOnly(text) {
  const blank = (m) => m.replace(/[^\n]/g, " ");
  return text
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, pre) => pre + m.slice(pre.length).replace(/[^\n]/g, " "))
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g, blank);
}

const callsFetch = (text) => /\bfetch\s*\(/.test(codeOnly(text));
const throws = (text) => /\bthrow\b/.test(codeOnly(text));
const unique = (list) => [...new Set(list)];

/** A route as "METHOD /path": a query string is dropped, and each ${...} or :name is written as :x. */
function shape(route) {
  return route
    .replace(/\?.*$/, "")
    .replace(/\$\{qs\}/, "")
    .replace(/\$\{[^}]*\}/g, ":x")
    .replace(/\/:\w+/g, "/:x");
}

/** Each route that api.js calls, as shape(). request() is GET; the analytics POST is a direct fetch(). */
function routesCalled(text) {
  // search() builds its path in a `let url` variable and then passes it to request(url).
  const requested = [
    ...text.matchAll(/\brequest(?:All)?\(\s*([`"])([^`"]+)\1/g),
    ...text.matchAll(/\blet\s+url\s*=\s*([`"])([^`"]+)\1/g),
  ].map((m) => `GET ${m[2]}`);
  const posted = [...text.matchAll(/\bfetch\(\s*BASE\s*\+\s*"([^"]+)"\s*,\s*\{\s*method:\s*"(\w+)"/g)].map(
    (m) => `${m[2]} ${m[1]}`,
  );
  return [...requested, ...posted].map(shape);
}

/** Each route named in the Name cells of section 3 (Uses), as shape(). */
function routesListed(guideText) {
  const body = guideText.split("\n## 3. Uses\n")[1]?.split("\n## ")[0] ?? "";
  return body
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .flatMap((line) => [...(line.split("|")[1] ?? "").matchAll(/`([^`]+)`/g)].map((m) => m[1]))
    .filter((name) => /^(GET|POST|PUT|PATCH|DELETE) /.test(name))
    .map(shape);
}

const WHOLE_LISTS = ["getCollections", "getPopularChallenges", "getAcademicChallenges", "getResponses", "getSites", "getResources"];

/** The whole-list helpers that do not return through requestAll(). */
function stopsAtOnePage(text) {
  return WHOLE_LISTS.filter((name) => {
    const body = text.match(new RegExp(`export async function ${name}\\([\\s\\S]*?\\n}`))?.[0] ?? "";
    return !body.includes("return requestAll(");
  });
}

describe(`${GUIDE} cross-module behaviour: data calls go through api.js`, () => {
  test("row 1: only api.js, and the known exceptions, call fetch()", () => {
    const callers = frontendJs("frontend/assets/js")
      .filter((f) => f !== CLIENT)
      .filter((f) => callsFetch(read(f)));
    assert.deepEqual(
      callers.sort(),
      [...BASELINE].sort(),
      `${GUIDE} row 1: the set of files that call fetch() outside ${CLIENT} differs from the known list. A new caller must go through ${CLIENT}; a fixed one must leave the list.`,
    );
  });

  test("row 3: each whole-list helper fetches every page", () => {
    assert.ok(WHOLE_LISTS.length > 0);
    assert.deepEqual(stopsAtOnePage(read(CLIENT)), [], `${GUIDE} row 3: these helpers of ${CLIENT} must return through requestAll().`);
    const rowText = read(GUIDE).split("\n").find((line) => line.startsWith("| 3 |")) ?? "";
    assert.deepEqual(WHOLE_LISTS.filter((name) => !rowText.includes(`\`${name}\``)), [], `${GUIDE} row 3 must name each helper.`);
  });

  test("row 2: api.js never throws", () => {
    assert.ok(!throws(read(CLIENT)), `${GUIDE} row 2: ${CLIENT} throws. Its helpers return { data, error }.`);
  });
});

describe(`${GUIDE} section 3 (Uses): every route api.js calls is listed`, () => {
  test("every route that api.js calls has a route name in Uses", () => {
    const listed = routesListed(read(GUIDE));
    const called = unique(routesCalled(read(CLIENT)));
    assert.ok(called.includes("POST /analytics"), "The route scan missed POST /analytics.");
    const missing = called.filter((route) => !listed.includes(route));
    assert.deepEqual(
      missing,
      [],
      `${GUIDE} section 3 (Uses) does not list these routes that ${CLIENT} calls. Add each one to its owner module's row.`,
    );
  });

  test("every route that Uses lists is still called by api.js", () => {
    const listed = unique(routesListed(read(GUIDE)));
    const called = routesCalled(read(CLIENT));
    const stale = listed.filter((route) => !called.includes(route));
    assert.deepEqual(
      stale,
      [],
      `${GUIDE} section 3 (Uses) lists these routes that ${CLIENT} no longer calls. Remove each row, or restore the call.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("section 3: a called route that Uses lacks is found missing", () => {
    assert.deepEqual(routesCalled("request(`/evidence/${encodeURIComponent(slug)}`)"), ["GET /evidence/:x"]);
    assert.deepEqual(routesCalled('fetch(BASE + "/analytics", {\n  method: "POST",\n})'), ["POST /analytics"]);
    assert.ok(!routesListed("## 3. Uses\n\nNone.\n\n## 4. x").includes("GET /evidence/:x"));
  });

  test("section 3: a listed route that api.js no longer calls is found stale", () => {
    const listed = routesListed("\n## 3. Uses\n\n| Name | Kind | Owner |\n| :-- | :-- | :-- |\n| `GET /gone` | `route` | X |\n\n## 4. x");
    assert.deepEqual(listed, ["GET /gone"]);
    assert.ok(!routesCalled("request(`/evidence${qs}`)").includes("GET /gone"));
  });

  test("section 3: the search route built in a let url variable is found", () => {
    assert.deepEqual(routesCalled("let url = `/search?q=${encodeURIComponent(query)}`;\nreturn request(url);"), [
      "GET /search",
    ]);
  });

  test("row 1: a new fetch caller would differ from the known list", () => {
    assert.ok(callsFetch("export async function x() { return fetch('/a'); }"));
    assert.ok(!callsFetch("// fetch('/a') is only a comment\nexport const x = 1;"));
  });

  test("row 3: a helper that asks for one page is found", () => {
    const broken = read(CLIENT).replace('return requestAll("/resources"', 'return request("/resources"');
    assert.deepEqual(stopsAtOnePage(broken), ["getResources"]);
  });

  test("row 2: a throw in api.js is found; a word in a comment is not", () => {
    assert.ok(throws("export function f() { throw new Error('x'); }"));
    assert.ok(!throws("// Helpers return an ApiResult and never throw.\nexport const x = 1;"));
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

const manuscriptsGetter = (client) =>
  /export (?:async )?function getManuscripts\b|export const getManuscripts\b/.test(client) &&
  /["'`]\/manuscripts/.test(client);
const fetchesManuscripts = (text) => /["'`]\/manuscripts(?:["'`/?]|$)/.test(text);

describe(`${GUIDE} rows 1 and 2: getManuscripts`, () => {
  test("api.js exposes getManuscripts and no other frontend file calls the route", () => {
    const client = readMs(CLIENT);
    assert.ok(manuscriptsGetter(client), msgMs("rows 1 and 2", CLIENT, client, "getManuscripts"));
    const others = frontendJs("frontend/assets/js").filter((f) => f !== CLIENT && fetchesManuscripts(read(f)));
    assert.deepEqual(others, [], `${GUIDE} row 1: only ${CLIENT} calls GET /manuscripts.`);
  });
  test("a missing getter or a second caller is rejected", () => {
    assert.ok(!manuscriptsGetter(readMs(CLIENT).replaceAll("getManuscripts", "getManualList")));
    assert.ok(fetchesManuscripts('fetch("/manuscripts")'));
  });
});

// Guide test for setup/ARCHITECTURE/Website_guide.md: sections 2 to 6.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check takes text, so a
// test can feed it a broken copy. guide-modules.test.js checks the section
// order and the intent of the same guide.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/Website_guide.md";
const MODULES_FILE = "setup/ARCHITECTURE/modules.json";

// Routes that the agent files list and no module mounts.
const UNMOUNTED_ROUTES = {};

// Law 1: the only public script that the admin loads. A folder key ends with "/".
const ADMIN_SHARED_SCRIPT = {
  "admin/assets/js/cluster-logic-bridge/": "the visual bridges (D-017)",
  "admin/assets/js/admin-toasts.js": "the toast module (D-094)",
};

// Law 2: the public visuals, and the three jobs that each keeps in its own script.
const VISUALS = ["arbor", "timeline", "maps"];
const VISUAL_JOBS = ["data", "render", "interactions"];

const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(REPO, rel));
const tracked = (...roots) =>
  execFileSync("git", ["ls-files", ...roots], { cwd: REPO, encoding: "utf8" })
    .split("\n")
    .filter((f) => f && exists(f) && !/(^|\/)tests?\//.test(f));

/** Comment openers count only after a space or at line start, so URLs survive. */
const stripComments = (text) =>
  text
    .replace(/(^|\s)\/\*[\s\S]*?\*\//g, "$1")
    .replace(/(^|\s)\/\/[^\n]*/g, "$1")
    .replace(/<!--[\s\S]*?-->/g, "");

const modules = JSON.parse(read(MODULES_FILE)).modules;
const ownerOf = (file) =>
  modules.find((m) => m.files.some((f) => (f.endsWith("/") ? file.startsWith(f) : f === file)));

function rows(heading, text = read(GUIDE)) {
  const body = text.split(`\n## ${heading}\n`)[1]?.split("\n## ")[0] ?? "";
  return body
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .map((line) => line.split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim()));
}
const ticked = (cell) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
const sameParams = (route) => route.replace(/:\w+/g, ":x");

// ── Cross-app behaviour ──────────────────────────────────────────────────────

/** Row numbers of section 4 that are missing, repeated, out of order or not a four-cell row. */
const badRows = (behaviourRows) =>
  behaviourRows.map((cells, i) => (cells.length === 4 && cells[0] === String(i + 1) ? null : cells.join(" | "))).filter(Boolean);

describe("section 4: table", () => {
  test("each row has four cells and the next number", () => {
    const behaviour = rows("4. Cross-app behaviour");
    assert.ok(behaviour.length > 0, `${GUIDE} section 4 has no rows.`);
    assert.deepEqual(badRows(behaviour), [], `CORE-3: ${GUIDE} section 4 holds a row that is not one of its rows.`);
  });

  test("a row from another table is reported", () => {
    assert.equal(badRows([["4", "Wiring", "Assembles the app"]]).length, 1);
  });
});

// Rows 2, 5 and 9 of section 4. Each check reads the config or code that the
// row names, so a change to either one fails the test.
describe("cross-app behaviour rows", () => {
  test("row 2: nginx strips /api before Express", () => {
    const nginx = read("deploy/nginx.conf");
    assert.match(
      nginx,
      /location \/api\/ \{[\s\S]*?proxy_pass http:\/\/127\.0\.0\.1:3000\/;/,
      `${GUIDE} cross-app row 2: deploy/nginx.conf location /api/ must proxy to :3000/ with the trailing slash, which strips the prefix.`,
    );
  });

  test("row 5: the MCP server listens on 127.0.0.1 only", () => {
    assert.match(
      read("mcp-server/server.js"),
      /const HOST = "127\.0\.0\.1";/,
      `${GUIDE} cross-app row 5: mcp-server/server.js must bind HOST to 127.0.0.1.`,
    );
    assert.match(
      read("deploy/nginx.conf"),
      /proxy_pass http:\/\/127\.0\.0\.1:3100;/,
      `${GUIDE} cross-app row 5: deploy/nginx.conf must be the only public path to port 3100.`,
    );
  });

  test("row 11: robots.txt and llms.txt allow AI answers and training, with no crawl delay", () => {
    const robots = read("frontend/robots.txt");
    assert.match(
      robots,
      /^Content-Signal: ai-train=yes, search=yes, ai-input=yes$/m,
      `${GUIDE} cross-app row 11: frontend/robots.txt must send Content-Signal: ai-train=yes, search=yes, ai-input=yes.`,
    );
    for (const file of ["frontend/llms.txt", "frontend/.well-known/llms.txt"]) {
      assert.ok(
        read(file).includes("Content-Signal: ai-train=yes, search=yes, ai-input=yes"),
        `${GUIDE} cross-app row 11: ${file} must state the Content-Signal of frontend/robots.txt.`,
      );
    }
    assert.doesNotMatch(
      robots,
      /^\s*Crawl-delay\s*:/im,
      `${GUIDE} cross-app row 11: frontend/robots.txt must send no Crawl-delay.`,
    );
  });

  test("row 9: the dev-login route refuses production", () => {
    assert.match(
      read("api/routes/dev-bypass.js"),
      /if \(process\.env\.NODE_ENV === "production"\)/,
      `${GUIDE} cross-app row 9: api/routes/dev-bypass.js must refuse when NODE_ENV is production.`,
    );
  });
});

// ── Exposes ──────────────────────────────────────────────────────────────────

/** Each "METHOD /path" that api/server.js mounts from a router file with an owner. */
// The record types register their routes through one factory, so a route file
// that calls it has the factory's routes under its own mount.
function routeSource(file) {
  const text = stripComments(read(file));
  return text.includes('require("./record-router")') ? stripComments(read("api/routes/record-router.js")) : text;
}

function mountedRoutes() {
  const server = stripComments(read("api/server.js"));
  return tracked("api/routes").filter(ownerOf).flatMap((file) => {
    const name = path.basename(file, ".js");
    const mount = server.match(new RegExp(`app\\.use\\(\\s*["'](/[^"']*)["'][^;]*routes/${name}["']`))?.[1];
    if (!mount) return [];
    return [...routeSource(file).matchAll(/router\.(get|post|put|patch|delete)\(\s*["']([^"']*)["']/g)].map(
      (r) => `${r[1].toUpperCase()} ${(mount + r[2]).replace(/\/$/, "")}`,
    );
  });
}

/** Names of app Exposes rows that no module owns. */
function unownedNames(exposesRows, routes) {
  return exposesRows
    .flatMap(([name]) => ticked(name))
    .filter((name) => (/^(GET|POST|PUT|PATCH|DELETE) /.test(name) ? !routes.includes(name) : !ownerOf(name)));
}

/** The public GET routes that one agent file offers as list items, without the /api prefix. Example lines are not items. */
const agentRoutes = (text) =>
  [...new Set([...text.matchAll(/^- `GET \/api(\/[^`?]*)[^`]*`/gm)].map((m) => `GET ${m[1]}`))];

describe("section 2: Exposes", () => {
  const exposed = rows("2. Exposes");
  const listed = exposed.flatMap(([name]) => ticked(name)).map(sameParams);

  test("each name belongs to a module", () => {
    assert.ok(exposed.length > 0, `${GUIDE} section 2 has no rows.`);
    assert.deepEqual(unownedNames(exposed, mountedRoutes()), [], `${GUIDE} section 2: no module in ${MODULES_FILE} owns these names.`);
  });

  for (const file of ["frontend/llms.txt", "frontend/.well-known/llms.txt"]) {
    test(`each route that ${file} names is listed`, () => {
      const named = agentRoutes(read(file));
      assert.ok(named.length > 0, `${file}: the scan found no route.`);
      const missing = named.filter((r) => !listed.includes(sameParams(r)) && !UNMOUNTED_ROUTES[r]);
      assert.deepEqual(missing, [], `${GUIDE} section 2 does not list routes that ${file} offers to agents.`);
    });
  }

  test("each unmounted route exception is still unmounted and still named", () => {
    const named = agentRoutes(read("frontend/llms.txt"));
    const routes = mountedRoutes();
    assert.deepEqual(Object.keys(UNMOUNTED_ROUTES).filter((r) => routes.includes(r) || !named.includes(r)), []);
  });

  test("an unowned name and an unmounted route are reported", () => {
    const sample = [["`nowhere/file.js`, `GET /nowhere`, `admin/index.html`"]];
    assert.deepEqual(unownedNames(sample, []), ["nowhere/file.js", "GET /nowhere"]);
    assert.deepEqual(agentRoutes("- `GET /api/search?q=term`\n- `GET /api/maps/:key`\n  Example: `GET /api/maps/x`"), ["GET /search", "GET /maps/:key"]);
  });
});

// ── Uses ─────────────────────────────────────────────────────────────────────

// video-embed.js is the one browser file that calls an outside host (app law 3).
const OUTSIDE_CALLERS = ["frontend/assets/js/utils/video-embed.js", "api", "mcp-server", "scripts", "deploy.sh", ".github/workflows", "Wikipedia algorithm"];
const callerFiles = tracked(...OUTSIDE_CALLERS).filter((f) => /\.(js|py|sh|yml)$/.test(f));

/** The module that a Uses row says is the caller. */
const callerOf = (cell) => modules.find((m) => cell.endsWith(`called by ${m.name}`));

/** Uses rows whose caller module does not hold the name. */
function uncalled(usesRows, textOf) {
  return usesRows.flatMap(([name, , cell]) => {
    const caller = callerOf(cell);
    return ticked(name).filter((n) => !caller || !textOf(caller).includes(n)).map((n) => `${n} (${cell})`);
  });
}

/** Hosts that code stores as a service address: a URL constant, or a curl call. */
const calledHosts = (text) =>
  [...text.matchAll(/(?:(?:URL|ENDPOINT|BASE)\w*\s*=\s*(?:\(\s*)?["']|curl\b[^\n]*?\\?\n?\s*["'])https:\/\/([\w.-]+)/g)]
    .map((m) => m[1])
    .filter((host) => !host.endsWith("thejesuswebsite.org"));

describe("section 3: Uses", () => {
  const used = rows("3. Uses");
  const textOf = (m) => callerFiles.filter((f) => ownerOf(f) === m).map(read).join("\n");

  test("each caller module holds the name it calls", () => {
    assert.ok(used.length > 0, `${GUIDE} section 3 has no rows.`);
    assert.deepEqual(uncalled(used, textOf), [], `${GUIDE} section 3: the caller does not hold this name.`);
  });

  test("each outside host in the code is listed", () => {
    const hosts = [...new Set(callerFiles.flatMap((f) => calledHosts(read(f))))];
    assert.ok(hosts.includes("api.esv.org"), "The host scan missed the ESV address.");
    const names = used.flatMap(([name]) => ticked(name)).join(" ");
    assert.deepEqual(hosts.filter((h) => !names.includes(`//${h}`)), [], `${GUIDE} section 3 does not list these outside hosts.`);
  });

  test("a wrong caller and a new host are reported", () => {
    const sample = [["`https://a.test/`", "`service`", "Outside (A), called by Maps"]];
    assert.equal(uncalled(sample, () => "").length, 1);
    assert.deepEqual(calledHosts('const NEW_URL = "https://new.test/x";'), ["new.test"]);
  });
});

// ── Layers ───────────────────────────────────────────────────────────────────

/** Modules whose layer in the table differs from modules.json, in either direction. */
function layerBreaks(layerRows, list) {
  const inGuide = layerRows.flatMap(([layer, , job]) => ticked(job).map((name) => `${layer} ${name}`));
  const inFile = list.map((m) => `${m.layer} ${m.name}`);
  return [
    ...inGuide.filter((k) => !inFile.includes(k)).map((k) => `guide only: ${k}`),
    ...inFile.filter((k) => !inGuide.includes(k)).map((k) => `${MODULES_FILE} only: ${k}`),
  ];
}

describe("section 5: Layers", () => {
  test("the table matches the layer numbers in modules.json", () => {
    assert.deepEqual(layerBreaks(rows("5. Layers"), modules), [], `MOD-8: ${GUIDE} section 5 and ${MODULES_FILE} differ.`);
  });

  test("a moved module is reported from both sides", () => {
    const found = layerBreaks([["2", "Features", "`Maps`"]], [{ name: "Maps", layer: 1 }]);
    assert.deepEqual(found, ["guide only: 2 Maps", `${MODULES_FILE} only: 1 Maps`]);
  });
});

// ── App laws ─────────────────────────────────────────────────────────────────

/** Addresses that one file loads: link and script tags, imports, CSS imports and url(). */
function loadedAddresses(text) {
  const code = stripComments(text);
  return [
    ...code.matchAll(/<(?:script|img|iframe|source|video|audio)\b[^>]*?\ssrc=["']([^"']+)["']/g),
    ...code.matchAll(/<link\b(?=[^>]*\brel=["'](?:stylesheet|preload|modulepreload|preconnect)["'])[^>]*?\shref=["']([^"']+)["']/g),
    ...code.matchAll(/^\s*import\s[^"';]*?["']([^"']+)["']/gm),
    ...code.matchAll(/^\s*\}\s*from\s*["']([^"']+)["']/gm),
    ...code.matchAll(/\bimport\(\s*["']([^"']+)["']/g),
    ...code.matchAll(/\bfetch\(\s*[`"']([^`"']+)/g),
    ...code.matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g),
    ...code.matchAll(/\burl\(\s*["']?([^"')\s]+)/g),
  ].map((m) => m[1]);
}

const browserFiles = tracked("frontend", "admin").filter((f) => /\.(js|html|css)$/.test(f));
const sharedScriptKey = (file) =>
  Object.keys(ADMIN_SHARED_SCRIPT).find((k) => (k.endsWith("/") ? file.startsWith(k) : file === k));

/** Whether an address that `file` loads belongs to the other front end. */
function crossesFrontEnds(file, address) {
  const admin = file.startsWith("admin/");
  const target = address.split(/[?#]/)[0];
  if (target.startsWith("/assets/")) return admin ? !exists(`admin${target}`) && exists(`frontend${target}`) : false;
  if (target.startsWith("/admin/")) return !admin;
  if (!target.startsWith(".")) return false;
  const resolved = path.posix.join(path.posix.dirname(file), target);
  return resolved.startsWith(admin ? "frontend/" : "admin/");
}

/** Loads that break law 1, as "file loads address". Allowed loads are left out. */
function frontEndBreaks(file, text) {
  return loadedAddresses(text)
    .filter((a) => crossesFrontEnds(file, a))
    .filter((a) => !(a.endsWith(".js") && sharedScriptKey(file)))
    .map((a) => `${file} loads ${a}`);
}

const outsideLoads = (file, text) =>
  loadedAddresses(text).filter((a) => /^(https?:)?\/\//.test(a)).map((a) => `${file} loads ${a}`);

describe("section 6: app laws", () => {
  const allLoads = browserFiles.map((file) => ({ file, loads: loadedAddresses(read(file)) }));

  test("law 1: neither front end loads the other, except through the named files", () => {
    const crossing = allLoads.flatMap(({ file, loads }) => loads.filter((a) => crossesFrontEnds(file, a)));
    assert.ok(crossing.length > 0, "Law 1: the scan found none of the known shared loads.");
    const breaks = browserFiles.flatMap((f) => frontEndBreaks(f, read(f)));
    assert.deepEqual(breaks, [], `App law 1 in ${GUIDE}: one front end loads the other.`);
  });

  test("law 1: each exception is still in use", () => {
    const used = allLoads.filter(({ file, loads }) => loads.some((a) => crossesFrontEnds(file, a)));
    const deadScripts = Object.keys(ADMIN_SHARED_SCRIPT).filter((k) => !used.some((u) => sharedScriptKey(u.file) === k));
    assert.deepEqual(deadScripts, [], "Law 1: remove these entries from the list in this test.");
  });

  test("law 1: a new shared load is reported", () => {
    const page = '<link rel="stylesheet" href="/assets/css/base/reset.css">';
    assert.equal(frontEndBreaks("admin/new.html", page).length, 1);
    assert.equal(frontEndBreaks("admin/assets/js/x.js", 'import { get } from "/assets/js/api.js";').length, 1);
    assert.equal(frontEndBreaks("frontend/assets/js/x.js", 'import "../../../admin/assets/js/admin-http.js";').length, 1);
  });

  for (const visual of VISUALS) {
    test(`law 2: ${visual} keeps data, render and interactions separate`, () => {
      const missing = VISUAL_JOBS.map((job) => `frontend/assets/js/${visual}/${visual}-${job}.js`).filter((f) => !exists(f));
      assert.deepEqual(missing, [], `App law 2 in ${GUIDE}: a visual script is missing.`);
    });
  }

  test("law 3: a browser file loads only the address of the site", () => {
    assert.ok(allLoads.some(({ loads }) => loads.length > 0), "Law 3: the scan found no load.");
    const breaks = browserFiles.flatMap((f) => outsideLoads(f, read(f)));
    assert.deepEqual(breaks, [], `App law 3 in ${GUIDE}: a browser file loads an outside address.`);
  });

  test("law 3: no browser file names a key that the API reads", () => {
    const keys = [...new Set(tracked("api").flatMap((f) => [...read(f).matchAll(/process\.env\.(\w+_(?:KEY|SECRET|TOKEN))/g)].map((m) => m[1])))];
    assert.ok(keys.includes("ESV_API_KEY"), "Law 3: the scan missed the ESV key.");
    const breaks = browserFiles.flatMap((f) => keys.filter((k) => stripComments(read(f)).includes(`process.env.${k}`) || new RegExp(`${k}\\s*[:=]\\s*["'\`]`).test(read(f))).map((k) => `${f}: ${k}`));
    assert.deepEqual(breaks, [], `App law 3 in ${GUIDE}: a key is in a browser file.`);
  });

  test("law 3: an outside script, fetch and stylesheet are reported", () => {
    const sample = '<script src="https://a.test/x.js"></script>\n<script>fetch("https://b.test")</script>\n<style>@import "//c.test/y.css";</style>';
    assert.equal(outsideLoads("frontend/x.html", sample).length, 3);
    assert.deepEqual(outsideLoads("frontend/x.html", '<a href="https://a.test">A</a>'), []);
  });
});

// ── App laws: accessibility ──────────────────────────────────────────────────

const SKIP_LINK = '<a class="skip-link" href="#main-content">';

/** Every `.html` file below `relDir`, as repo-relative paths. */
function htmlFilesUnder(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules") continue;
      out.push(...htmlFilesUnder(rel));
    } else if (entry.name.endsWith(".html")) {
      out.push(rel);
    }
  }
  return out;
}

// Pages and templates comment on the heading rule with the text "<h1>", so a
// comment is removed before the headings are counted.
function withoutHtmlComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, "");
}

const pages = htmlFilesUnder("frontend");

// ── Law 4: one <h1> per page ──────────────────────────────────────────────────

describe(`${GUIDE} law 4: each page has one h1`, () => {
  test("finds pages to scan", () => {
    assert.ok(pages.length > 0, "No .html files found in frontend/.");
  });

  for (const page of pages) {
    test(`${page} has one <h1>`, () => {
      const count = (withoutHtmlComments(read(page)).match(/<h1[\s>]/g) || []).length;
      assert.equal(
        count,
        1,
        `${page} has ${count} <h1> elements. Each page needs exactly one, in the visually hidden header. Rule: ${GUIDE}, app law 4.`
      );
    });
  }
});

// ── Law 5: the focus outline ──────────────────────────────────────────────────

describe(`${GUIDE} law 5: global focus outline`, () => {
  test("frontend/assets/css/base/reset.css styles :focus-visible", () => {
    assert.ok(
      read("frontend/assets/css/base/reset.css").includes(":focus-visible"),
      `frontend/assets/css/base/reset.css has no :focus-visible rule. Rule: ${GUIDE}, app law 5.`
    );
  });
});

// ── Law 6: the skip link ──────────────────────────────────────────────────────

describe(`${GUIDE} law 6: each page template has the skip link`, () => {
  for (const page of pages) {
    test(`${page} carries the skip link`, () => {
      assert.ok(
        read(page).includes(SKIP_LINK),
        `${page} has no ${SKIP_LINK}. Rule: ${GUIDE}, app law 6.`
      );
    });
  }

  test("frontend/assets/css/base/invisible-header.css styles .skip-link", () => {
    assert.ok(
      read("frontend/assets/css/base/invisible-header.css").includes(".skip-link"),
      `frontend/assets/css/base/invisible-header.css has no .skip-link rule. Rule: ${GUIDE}, app law 6.`
    );
  });
});

// ── Law 7: keyboard tests for each visual ─────────────────────────────────────

describe(`${GUIDE} law 7: each visual has a keyboard test`, () => {
  for (const visual of VISUALS) {
    test(`frontend/assets/js/${visual}/tests/${visual}-keyboard.test.js exists`, () => {
      const file = `frontend/assets/js/${visual}/tests/${visual}-keyboard.test.js`;
      assert.ok(exists(file), `${file} is missing. Rule: ${GUIDE}, app law 7.`);
    });
  }
});

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// ── Law 8: inline scripts only in listed pages ────────────────────────────────

// Pages whose inline script has no .js file of its own. The list only shrinks:
// move the script into a .js file and remove the page from here.
const INLINE_SCRIPT_REASON = "the inline script is not in a .js file";
const INLINE_SCRIPT_PAGES = [
  "admin/analytics.html",
  "admin/auth/login.html",
  "admin/auth/register.html",
  "admin/blog/edit-[id].html",
  "admin/blog/index.html",
  "admin/blog/new.html",
  "admin/collections/index.html",
  "admin/debate/edit-[id].html",
  "admin/debate/index.html",
  "admin/debate/new.html",
  "admin/diagrams/arbor.html",
  "admin/diagrams/maps.html",
  "admin/diagrams/timeline.html",
  "admin/essays/edit-[id].html",
  "admin/essays/index.html",
  "admin/essays/new.html",
  "admin/evidence/bulk.html",
  "admin/evidence/edit-[id].html",
  "admin/evidence/index.html",
  "admin/evidence/new.html",
  "admin/historiography/edit-[id].html",
  "admin/historiography/index.html",
  "admin/historiography/new.html",
  "admin/news/index.html",
  "admin/resources/index.html",
  "admin/settings/index.html",
  "admin/wikipedia/index.html",
  "frontend/evidence/maps/[map_key].html",
  "frontend/evidence/maps/galilee.html",
  "frontend/evidence/maps/galilee/zoom-galilee.html",
  "frontend/evidence/maps/index.html",
  "frontend/evidence/maps/jerusalem.html",
  "frontend/evidence/maps/jerusalem/zoom-jerusalem.html",
  "frontend/evidence/maps/judea.html",
  "frontend/evidence/maps/judea/zoom-judea.html",
  "frontend/evidence/maps/levant.html",
  "frontend/evidence/maps/levant/zoom-levant.html",
  "frontend/evidence/maps/roman-empire.html",
  "frontend/evidence/maps/roman-empire/zoom-roman-empire.html",
];

const SCRIPT_TAG = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const RUNNABLE_TYPES = ["module", "text/javascript", "application/javascript"];

// Line numbers of the executable inline scripts in `html`. A script with `src`,
// an empty body, or a data type (application/ld+json, application/json) never runs.
function inlineScriptLines(html) {
  const lines = [];
  for (const match of html.matchAll(SCRIPT_TAG)) {
    const [, attrs, body] = match;
    if (/\bsrc\s*=/i.test(attrs) || !body.trim()) continue;
    const type = attrs.match(/\btype\s*=\s*"([^"]*)"/i)?.[1].trim().toLowerCase();
    if (type !== undefined && !RUNNABLE_TYPES.includes(type)) continue;
    lines.push(lineOf(html, match.index));
  }
  return lines;
}

const HTML_PAGES = [...htmlFilesUnder("frontend"), ...htmlFilesUnder("admin")];

describe(`${GUIDE} law 8: inline scripts only in listed pages`, () => {
  test("finds pages to scan", () => {
    assert.ok(HTML_PAGES.length > 0, "No .html files found under frontend/ or admin/.");
  });

  test("no page outside INLINE_SCRIPT_PAGES has an executable inline script", () => {
    const hits = [];
    for (const file of HTML_PAGES) {
      if (INLINE_SCRIPT_PAGES.includes(file)) continue;
      for (const line of inlineScriptLines(read(file))) hits.push(`${file}:${line}`);
    }
    assert.deepEqual(
      hits,
      [],
      `Inline script in a page that is not on INLINE_SCRIPT_PAGES: ${hits.join(", ")}. ` +
        `Move it into a .js file and load it with <script src>. Rule: ${GUIDE}, app law 8.`,
    );
  });

  test(`every listed page exists (${INLINE_SCRIPT_REASON})`, () => {
    const missing = INLINE_SCRIPT_PAGES.filter((file) => !exists(file));
    assert.deepEqual(
      missing,
      [],
      `INLINE_SCRIPT_PAGES names a file that no longer exists: ${missing.join(", ")}. Remove it. Rule: ${GUIDE}, app law 8.`,
    );
  });

  test("every listed page still has an inline script", () => {
    const stale = INLINE_SCRIPT_PAGES.filter(
      (file) => exists(file) && inlineScriptLines(read(file)).length === 0,
    );
    assert.deepEqual(
      stale,
      [],
      `These pages no longer have an inline script. Remove them from INLINE_SCRIPT_PAGES so the list shrinks: ${stale.join(", ")}. Rule: ${GUIDE}, app law 8.`,
    );
  });
});

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { JS_DIR, DOM_ROW_BUILDERS, TEMPLATE_ROW_BUILDERS, imgTags, sourceFiles, filesWithImages } = require("./helpers/images");

  // Row 1: files whose image has no size on the tag. The challenge picture comes
  // from an upload, so its size is not known when the script builds the tag.
  const NO_SIZE_EXCEPTIONS = {
    "frontend/assets/js/challenge-detail.js": "Challenge picture: size comes from the uploaded file (style guide §9.19).",
  };

  // Row 1: the map background. One template serves every map, the maps differ in
  // shape, and the database stores no size (Maps guide row 5).
  const MAP_IMAGE = /\sid="map-image"/;

  // ── Row 1: every content <img> has width and height ──────────────────────────

  describe(`setup/ARCHITECTURE/Website_guide.md law 10: images carry width and height`, () => {
    test("finds files with images to scan", () => {
      assert.ok(filesWithImages.length > 0, "No <img> tags found in frontend/.");
    });

    for (const file of filesWithImages) {
      test(`${file}: each <img> has width and height`, () => {
        if (file in NO_SIZE_EXCEPTIONS) return;
        for (const { tag, line } of imgTags(file)) {
          if (MAP_IMAGE.test(tag)) continue;
          assert.ok(
            /\swidth=/.test(tag) && /\sheight=/.test(tag),
            `${file}:${line} has an <img> without width and height. The browser cannot reserve the space. Rule: setup/ARCHITECTURE/Website_guide.md, app law 10.`
          );
        }
      });
    }
  });

  describe(`setup/ARCHITECTURE/Website_guide.md law 10: size exceptions are current`, () => {
    test("every no-size exception names a file that still exists", () => {
      for (const [file, reason] of Object.entries(NO_SIZE_EXCEPTIONS)) {
        assert.ok(exists(file), `NO_SIZE_EXCEPTIONS names ${file} (${reason}) but it is missing. Remove the exception.`);
      }
    });
  });

  // Row 2: images that may load without `loading="lazy"` or `data-src`.
  const EAGER_IMAGE_EXCEPTIONS = {
    "frontend/index.html": "Above-fold hero image on the home page (app law 9).",
  };

  // Row 2: the site mark in the page header and footer is chrome, not content.
  const SITE_MARK = /favicon-64\.png/;

  // ── Row 2: lazy loading, and data-src needs main.js ──────────────────────────

  describe(`setup/ARCHITECTURE/Website_guide.md law 9: images load lazily`, () => {
    for (const file of filesWithImages) {
      test(`${file}: each <img> has loading="lazy", data-src or fetchpriority="high"`, () => {
        if (file in EAGER_IMAGE_EXCEPTIONS) return;
        for (const { tag, line } of imgTags(file)) {
          if (SITE_MARK.test(tag)) continue;
          assert.ok(
            /loading="lazy"|\sdata-src=|\sfetchpriority="high"/.test(tag),
            `${file}:${line} has an <img> without loading="lazy", data-src or fetchpriority="high". Rule: setup/ARCHITECTURE/Website_guide.md, app law 9.`
          );
        }
      });
    }

    test("every eager-image exception names a file that still exists", () => {
      for (const [file, reason] of Object.entries(EAGER_IMAGE_EXCEPTIONS)) {
        assert.ok(exists(file), `EAGER_IMAGE_EXCEPTIONS names ${file} (${reason}) but it is missing. Remove the exception.`);
      }
    });

    const dataSrcScripts = sourceFiles.filter(
      (file) => file.startsWith(`${JS_DIR}/`) && !file.endsWith("utils/lazy-load.js") && /\sdata-src=/.test(read(file))
    );
    const pages = sourceFiles.filter((file) => file.endsWith(".html"));

    test("finds the scripts that write data-src", () => {
      assert.ok(dataSrcScripts.length > 0, `No script under ${JS_DIR}/ writes data-src.`);
    });

    for (const script of dataSrcScripts) {
      const scriptUrl = `/${script.replace(/^frontend\//, "")}`;
      for (const page of pages.filter((file) => read(file).includes(scriptUrl))) {
        test(`${page} loads main.js beside ${path.posix.basename(script)}`, () => {
          assert.ok(
            read(page).includes("/assets/js/main.js"),
            `${page} loads ${scriptUrl}, which writes data-src, but not /assets/js/main.js. The images never load. Rule: setup/ARCHITECTURE/Website_guide.md, app law 9.`
          );
        });
      }
    }

    test("main.js imports and calls initLazyLoad()", () => {
      const main = read(`${JS_DIR}/main.js`);
      assert.ok(
        main.includes("import { initLazyLoad }") && main.includes("initLazyLoad();"),
        `${JS_DIR}/main.js does not import and call initLazyLoad(). Rule: setup/ARCHITECTURE/Website_guide.md, app law 9.`
      );
    });
  });

  // ── Row 3: a row with no thumbnail renders a placeholder ─────────────────────

  describe(`setup/ARCHITECTURE/Website_guide.md law 11: no thumbnail renders a placeholder`, () => {
    for (const file of DOM_ROW_BUILDERS) {
      test(`${file} has the placeholder branch`, () => {
        assert.ok(
          read(file).includes("news-blog-row-thumb--empty"),
          `${file} never writes news-blog-row-thumb--empty. A row with no thumbnail needs a placeholder <div>. Rule: setup/ARCHITECTURE/Website_guide.md, app law 11.`
        );
      });
    }

    for (const file of TEMPLATE_ROW_BUILDERS) {
      test(`${file} has the placeholder branch and no empty src`, () => {
        assert.ok(
          read(file).includes("thumb-placeholder"),
          `${file} never writes a thumb-placeholder. A row with no thumbnail needs a placeholder <div>. Rule: setup/ARCHITECTURE/Website_guide.md, app law 11.`
        );
        for (const { tag, line } of imgTags(file)) {
          if (!/\ssrc=""/.test(tag)) continue;
          assert.ok(
            /\sdata-src=/.test(tag),
            `${file}:${line} has an <img> with an empty src and no data-src. It fires a request and shows the broken-image glyph. Rule: setup/ARCHITECTURE/Website_guide.md, app law 11.`
          );
        }
      });
    }
  });

  // ── Row 5: row thumbnails have an empty alt ──────────────────────────────────

  describe(`setup/ARCHITECTURE/Website_guide.md law 11: row thumbnails use alt=""`, () => {
    for (const file of DOM_ROW_BUILDERS) {
      test(`${file} sets img.alt to an empty string`, () => {
        assert.ok(
          /img\.alt\s*=\s*(''|"")/.test(read(file)),
          `${file} does not set the row thumbnail alt to an empty string. Rule: setup/ARCHITECTURE/Website_guide.md, app law 11.`
        );
      });
    }

    for (const file of TEMPLATE_ROW_BUILDERS) {
      test(`${file}: each <img> has alt=""`, () => {
        for (const { tag, line } of imgTags(file)) {
          assert.ok(
            /\salt=""/.test(tag),
            `${file}:${line} has a row thumbnail whose alt is not empty. Rule: setup/ARCHITECTURE/Website_guide.md, app law 11.`
          );
        }
      });
    }
  });
}

// ── Manuscripts ──────────────────────────────────────────────────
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

const manuscriptsContract = (guide, server, llms) =>
  guide.includes("`GET /manuscripts`") &&
  /require\("\.\/routes\/manuscripts"\)/.test(server) &&
  llms.includes("GET /api/manuscripts");

describe(`${GUIDE} row 10: manuscripts public contract`, () => {
  test("the guide row matches the mounted route and llms.txt", () => {
    const guide = readMs(GUIDE);
    const server = readMs("api/server.js");
    const llms = readMs("frontend/llms.txt");
    assert.ok(manuscriptsContract(guide, server, llms), msgMs("row 10", "api/server.js", server, "manuscripts"));
  });
  test("a guide row with no mounted route is rejected", () => {
    assert.ok(!manuscriptsContract(readMs(GUIDE), readMs("api/server.js").replaceAll("manuscripts", "manual-list"), readMs("frontend/llms.txt")));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/Website_guide.md";
  const FILES_PIC = {"guide": "setup/ARCHITECTURE/Website_guide.md", "card": "frontend/assets/js/utils/templates.js", "search": "frontend/assets/js/search.js"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.guide.includes("`Pictures`") && t.guide.includes("Essay and response pages, Evidence and challenge pages, Historiography pages, Public search page") &&
    !t.guide.includes("challenge picture are the two exceptions") &&
    t.card.includes("card-thumbnail--empty") && t.search.includes("search-result-row__thumb-placeholder"));
  describe(`${GUIDE_PIC} section 5 and laws 10 and 11: Pictures layer, thumbnail placeholder on every list`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, section 5 and laws 10 and 11: Pictures layer, thumbnail placeholder on every list.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, section 5 and laws 10 and 11: Pictures layer, thumbnail placeholder on every list.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["guide", "Historiography pages, Public search page", "Public search page"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, section 5 and laws 10 and 11: Pictures layer, thumbnail placeholder on every list.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, section 5 and laws 10 and 11: Pictures layer, thumbnail placeholder on every list.`);
      }
    });
  });
}

// ── Law 12: each hand-written page names its canonical address ───────────────

const SITE_ORIGIN = "https://thejesuswebsite.org";

/** The public address of a hand-written page: a folder address for index.html. */
function canonicalAddressOf(rel) {
  const servedPath = rel.replace(/^frontend/, "").replace(/(^|\/)index\.html$/, "$1");
  return `${SITE_ORIGIN}${servedPath}`;
}

/** The law 12 breach in one page's text, or null. */
function canonicalBreak(rel, text) {
  const links = text.match(/<link\s+rel="canonical"[^>]*>/g) || [];
  const expected = `<link rel="canonical" href="${canonicalAddressOf(rel)}"`;
  if (links.length === 1 && links[0].startsWith(expected)) return null;
  return `${rel} needs exactly one ${expected} />, found ${links.length}. Rule: ${GUIDE}, app law 12.`;
}

// Git-ignored pages are generated by the page generator, which writes their
// canonical link, so only tracked and not-yet-ignored pages hand-written here are scanned.
const gitVisibleHtml = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", "frontend"], {
  cwd: REPO,
  encoding: "utf8",
})
  .split("\n")
  .filter((f) => f.endsWith(".html") && exists(f));

// 404.html answers every unknown address, and a [name].html file is a template
// whose canonical link the page generator writes.
const canonicalPages = gitVisibleHtml.filter(
  (rel) => !/(^|\/)tests?\//.test(rel) && !/\/404\.html$/.test(rel) && !/\/\[[^\]]+\]\.html$/.test(rel),
);

describe(`${GUIDE} law 12: each hand-written page names its canonical address`, () => {
  test("finds pages to scan", () => {
    assert.ok(canonicalPages.length > 40, `Found only ${canonicalPages.length} hand-written pages under frontend/.`);
  });

  for (const rel of canonicalPages) {
    test(`${rel} has its canonical link`, () => {
      assert.equal(canonicalBreak(rel, read(rel)), null);
    });
  }

  test("a missing or wrong canonical link is reported", () => {
    assert.match(canonicalBreak("frontend/debate/index.html", "<head></head>"), /found 0/);
    assert.match(
      canonicalBreak("frontend/debate/index.html", '<link rel="canonical" href="https://thejesuswebsite.org/debate/index.html" />'),
      /debate\/"/,
    );
    assert.equal(canonicalBreak("frontend/about.html", '<link rel="canonical" href="https://thejesuswebsite.org/about.html" />'), null);
  });
});

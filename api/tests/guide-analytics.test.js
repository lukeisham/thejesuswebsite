// Guide test for setup/ARCHITECTURE/analytics.md.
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
const GUIDE = "setup/ARCHITECTURE/analytics.md";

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

// ── Row 1: the frontend records a view only through api.js ────────────────────

// The one frontend file that may name the analytics path.
const ANALYTICS_CLIENT = "frontend/assets/js/api.js";
const FRONTEND_JS = listFiles("frontend", [".js"]).filter((f) => !f.includes("/tests/"));
const ANALYTICS_PATH = /["'`]\/analytics\b/g;

describe(`${GUIDE} row 1: the frontend names /analytics only in api.js`, () => {
  test("finds frontend scripts to scan", () => {
    assert.ok(FRONTEND_JS.includes(ANALYTICS_CLIENT), `${ANALYTICS_CLIENT}:1 not found. Rule: ${GUIDE}, Cross-module behaviour row 1.`);
    assert.ok(
      read(ANALYTICS_CLIENT).includes("/analytics"),
      `${ANALYTICS_CLIENT}:1 no longer names /analytics, so the scan is empty. Rule: ${GUIDE}, Cross-module behaviour row 1.`
    );
  });

  test("no other frontend script names the analytics path", () => {
    const hits = [];
    for (const file of FRONTEND_JS) {
      if (file === ANALYTICS_CLIENT) continue;
      const text = read(file);
      for (const m of text.matchAll(ANALYTICS_PATH)) hits.push(`${file}:${lineOf(text, m.index)}`);
    }
    assert.deepEqual(
      hits,
      [],
      `Analytics endpoint named outside recordPageView() at ${hits.join(", ")}. ` +
        `Call recordPageView() from ${ANALYTICS_CLIENT} instead. Rule: ${GUIDE}, Cross-module behaviour row 1.`
    );
  });
});

// ── Rows 1 and 7: main.js records a view only behind the consent check ────────

const MAIN = "frontend/assets/js/main.js";
const CONSENT_WRAPPER = "recordPageViewIfAllowed";

// Source text of a top-level `function name(...) { ... }` (ends at the first
// line that starts with `}`), or null when it is absent.
function functionBody(text, name) {
  const start = text.search(new RegExp(`^(?:export )?(?:async )?function ${name}\\b`, "m"));
  if (start === -1) return null;
  const end = text.indexOf("\n}", start);
  return text.slice(start, end === -1 ? text.length : end + 2);
}

// The check must return early on `false`; a call to getConsent() alone gates nothing.
const CONSENT_GATE = /if\s*\(\s*getConsent\(\)\s*===\s*false\s*\)\s*(?:return\s*;|\{\s*return\s*;?\s*\})/;

function gatesBeforeRecording(body) {
  const gate = body.search(CONSENT_GATE);
  const call = body.search(/\brecordPageView\(/);
  return gate !== -1 && call !== -1 && gate < call;
}

describe(`${GUIDE} row 7: a declined visitor is not recorded`, () => {
  const text = code(MAIN);

  test("the scan refuses a check that does not gate the call", () => {
    assert.ok(gatesBeforeRecording("if (getConsent() === false) return;\nrecordPageView(p);"));
    assert.ok(!gatesBeforeRecording("getConsent();\nrecordPageView(p);"));
    assert.ok(!gatesBeforeRecording("if (getConsent() === true) return;\nrecordPageView(p);"));
    assert.ok(!gatesBeforeRecording("recordPageView(p);\nif (getConsent() === false) return;"));
  });

  test("recordPageViewIfAllowed returns on false before it records", () => {
    const body = functionBody(text, CONSENT_WRAPPER);
    assert.ok(body, `${MAIN}:1 no longer defines ${CONSENT_WRAPPER}(). Rule: ${GUIDE}, Cross-module behaviour row 7.`);
    assert.ok(
      gatesBeforeRecording(body),
      `${MAIN}:${lineOf(text, text.indexOf(body))} ${CONSENT_WRAPPER}() does not return on getConsent() === false ` +
        `before recordPageView(). Declined visitors would be recorded. Rule: ${GUIDE}, Cross-module behaviour row 7.`
    );
  });

  test("every recordPageView( call in main.js is inside recordPageViewIfAllowed", () => {
    const body = functionBody(text, CONSENT_WRAPPER) ?? "";
    const bodyStart = text.indexOf(body);
    const hits = [];
    for (const m of text.matchAll(/\brecordPageView\(/g)) {
      const inside = body && m.index >= bodyStart && m.index < bodyStart + body.length;
      if (!inside) hits.push(`${MAIN}:${lineOf(text, m.index)}`);
    }
    assert.deepEqual(
      hits,
      [],
      `recordPageView() called outside ${CONSENT_WRAPPER}() at ${hits.join(", ")}. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 1.`
    );
  });

  test("no other frontend script calls recordPageView(", () => {
    const hits = [];
    for (const file of FRONTEND_JS) {
      if (file === ANALYTICS_CLIENT || file === MAIN) continue;
      const t = code(file);
      for (const m of t.matchAll(/\brecordPageView\(/g)) hits.push(`${file}:${lineOf(t, m.index)}`);
    }
    assert.deepEqual(
      hits,
      [],
      `recordPageView() called at ${hits.join(", ")}, bypassing the consent check in ${MAIN}. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 1.`
    );
  });
});

// ── Row 8: server.js starts the pruning when it listens ───────────────────────

describe(`${GUIDE} row 8: pruning starts with the server`, () => {
  const text = code("api/server.js");

  test("the app.listen callback calls startAnalyticsPruning(", () => {
    const start = text.search(/\bapp\.listen\(/);
    assert.ok(start !== -1, `api/server.js:1 has no app.listen call. Rule: ${GUIDE}, Cross-module behaviour row 8.`);
    const listen = callArguments(text, text.indexOf("(", start)).join(",");
    assert.ok(
      /\bstartAnalyticsPruning\(\)/.test(listen),
      `api/server.js:${lineOf(text, start)} app.listen does not call startAnalyticsPruning(). The analytics table ` +
        `would grow without bound. Rule: ${GUIDE}, Cross-module behaviour row 8.`
    );
  });

  test("the pruning runs once and then daily", () => {
    const lib = code("api/lib/analytics-retention.js");
    assert.ok(
      /function startAnalyticsPruning\(\) \{\s*pruneOnce\(\);\s*return setInterval\(pruneOnce, PRUNE_INTERVAL_MS\)/.test(lib) &&
        /const PRUNE_INTERVAL_MS = 24 \* 60 \* 60 \* 1000;/.test(lib) &&
        /pruneOlderThan\(RETENTION_DAYS\)/.test(lib),
      `api/lib/analytics-retention.js:1 no longer prunes at once and daily by RETENTION_DAYS. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 8.`
    );
  });
});

// ── Row 9: the model defines the one HUMAN predicate ──────────────────────────

// Model functions that read analytics rows but are not human statistics.
const HUMAN_EXEMPT = {
  percentiles: "Reads web_vitals, which holds no bot row: the route does not store one.",
  getWebVitals: "Reads web_vitals, which holds no bot row: the route does not store one.",
  getRecent: "a raw list of recent rows for the admin, bots included on purpose",
  getBotStats: "reports bot and human counts side by side, so it must read bot rows",
};
// Exports that run no SELECT, so they are not human statistics.
const NON_QUERY_HELPERS = {
  record: "inserts one view",
  pruneOlderThan: "deletes expired rows",
};
// Known limits of this smoke scan: a SELECT whose WHERE is built by a ternary
// is covered only through the variable it assigns, and a query split across a
// `.get(` inside another expression is read as one scope.
const MODEL = "api/models/analytics.model.js";
const QUERY_END = /\.(?:get|all|run)\(/g;

// Top-level `function`, `async function` and `const name = (...) =>` blocks of
// a module: name -> {text, start}.
function topLevelFunctions(text) {
  const found = {};
  const declaration = /^(?:(?:async )?function (\w+)\(|const (\w+) = (?:async )?(?:\([^)]*\)|\w+) =>)/gm;
  for (const m of text.matchAll(declaration)) {
    const name = m[1] ?? m[2];
    const end = text.indexOf("\n}", m.index);
    found[name] = { text: text.slice(m.index, end === -1 ? text.length : end + 2), start: m.index };
  }
  return found;
}

// One entry per SELECT: the text from the previous query's end (or the
// function start) up to the .get/.all/.run call that runs it, so a ${HUMAN}
// in a neighbouring query does not cover this one.
function selectScopes(fnText) {
  const ends = [...fnText.matchAll(QUERY_END)].map((m) => m.index);
  const scopes = [];
  let from = 0;
  for (const end of ends) {
    const scope = fnText.slice(from, end);
    if (/\bSELECT\b/.test(scope)) scopes.push({ scope, offset: from });
    from = end;
  }
  return scopes;
}

// A scope is covered when ${HUMAN} appears in it, or in the definition of a
// local variable (such as a shared WHERE clause) that the scope interpolates.
function scopeUsesHuman(fnText, { scope, offset }) {
  if (scope.includes("${HUMAN}")) return true;
  for (const m of scope.matchAll(/\$\{(\w+)\}/g)) {
    const definition = fnText.slice(0, offset + scope.length).match(
      new RegExp(`(?:const|let)\\s+${m[1]}\\s*=[^;]*;`),
    );
    if (definition && definition[0].includes("${HUMAN}")) return true;
  }
  return false;
}

describe(`${GUIDE} row 9: human statistics share one predicate`, () => {
  const text = read(MODEL);
  const functions = topLevelFunctions(text);

  test("analytics.model.js defines HUMAN", () => {
    assert.ok(/^const HUMAN = /m.test(text), `${MODEL}:1 does not define HUMAN. Rule: ${GUIDE}, Cross-module behaviour row 9.`);
  });

  test("every export is scanned or listed as a non-query helper", () => {
    const exported = text.match(/module\.exports\s*=\s*\{([^}]*)\}/)?.[1].split(",").map((n) => n.trim()).filter(Boolean) ?? [];
    assert.ok(exported.length > 0, `${MODEL}:1 has no module.exports, so the scan is empty. Rule: ${GUIDE}, Cross-module behaviour row 9.`);
    const unknown = exported.filter((n) => !functions[n] && !(n in NON_QUERY_HELPERS));
    assert.deepEqual(
      unknown,
      [],
      `${MODEL}:${lineOf(text, text.indexOf("module.exports"))} exports ${unknown.join(", ")}, which the scan cannot read as a function. ` +
        `Declare it as a top-level function or list it in NON_QUERY_HELPERS. Rule: ${GUIDE}, Cross-module behaviour row 9.`
    );
  });

  test("every exemption names a function that still exists", () => {
    const missing = Object.keys(HUMAN_EXEMPT).filter((name) => !functions[name]);
    assert.deepEqual(
      missing,
      [],
      `${MODEL}:1 no longer defines ${missing.join(", ")}. Remove it from HUMAN_EXEMPT. Rule: ${GUIDE}, Cross-module behaviour row 9.`
    );
  });

  test("every human-statistic query contains ${HUMAN}", () => {
    const hits = [];
    let selects = 0;
    for (const [name, fn] of Object.entries(functions)) {
      if (name in HUMAN_EXEMPT) continue;
      for (const scope of selectScopes(fn.text)) {
        selects++;
        if (!scopeUsesHuman(fn.text, scope)) {
          hits.push(`${MODEL}:${lineOf(text, fn.start + scope.offset)} (${name})`);
        }
      }
    }
    assert.ok(selects > 0, `${MODEL}:1 has no SELECT outside HUMAN_EXEMPT, so the scan is empty. Rule: ${GUIDE}, Cross-module behaviour row 9.`);
    assert.deepEqual(
      hits,
      [],
      `Query without \${HUMAN} at ${hits.join(", ")}. Bots would be counted as visitors. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 9.`
    );
  });
});

// ── Row 4: one public write route, every read route behind requireAuth ────────

const ROUTE = "api/routes/analytics.js";
const ROUTE_START = /router\.(get|post|put|patch|delete)\(/g;

// Splits the call that opens at `open` into its top-level arguments, skipping
// strings, template literals and comments, so a handler written as an arrow
// function or as `function` ends at its own closing parenthesis.
function callArguments(text, open) {
  const args = [];
  let depth = 0;
  let argStart = open + 1;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === "`") {
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === "\\") i++;
    } else if (c === "/" && text[i + 1] === "/") {
      i = text.indexOf("\n", i);
      if (i === -1) break;
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i) + 1;
    } else if ("([{".includes(c)) {
      depth++;
    } else if (")]}".includes(c)) {
      depth--;
      if (depth === 0) {
        args.push(text.slice(argStart, i));
        return args;
      }
    } else if (c === "," && depth === 1) {
      args.push(text.slice(argStart, i));
      argStart = i + 1;
    }
  }
  return args;
}

// Route declarations: method, path, the middleware arguments between the path
// and the handler (the last argument), and the line.
function parseRoutes(text) {
  return [...text.matchAll(ROUTE_START)].map((m) => {
    const [pathArg, ...rest] = callArguments(text, m.index + m[0].length - 1);
    return {
      method: m[1],
      pathName: pathArg.trim().slice(1, -1),
      middleware: rest.slice(0, -1).join(","),
      line: lineOf(text, m.index),
    };
  });
}

// A column or key whose name has "ip" as a whole word, such as ip, ip_hash or client_ip.
const IP_NAME = /(?<![A-Za-z0-9])(?:ip|ip_\w+|\w+_ip|ipAddress)(?![A-Za-z0-9_])/i;

/** Column names of one table in database/schema.sql. */
function tableColumns(table) {
  const body = read("database/schema.sql").match(new RegExp(`CREATE TABLE ${table} \\(([\\s\\S]*?)\\n\\);`))?.[1] ?? "";
  return [...body.matchAll(/^\s+([a-z_]+)\s/gm)].map((m) => m[1]);
}

/** Names in `const NAME = [...]` or `const NAME = "a, b"` in the model. */
function modelColumns(name) {
  const match = code(MODEL).match(new RegExp(`const ${name} = (\\[[\\s\\S]*?\\]|"[^"]*")`));
  return match ? match[1].match(/\w+/g) : [];
}

/** Keys of the object that the route passes to analyticsModel.record(). */
function recordedKeys() {
  const body = code(ROUTE).match(/analyticsModel\.record\(\{([\s\S]*?)\}\);/)?.[1] ?? "";
  return [...body.matchAll(/^\s*(\w+)\s*[:,]/gm)].map((m) => m[1]);
}

describe(`${GUIDE} row 5: no IP value is stored`, () => {
  test("the scan knows an IP name", () => {
    for (const name of ["ip", "ip_hash", "client_ip"]) assert.match(name, IP_NAME);
    for (const name of ["description", "zip", "referrer"]) assert.doesNotMatch(name, IP_NAME);
  });

  test("no column and no recorded key holds an IP", () => {
    const lists = {
      "database/schema.sql": tableColumns("analytics"),
      [`${MODEL} WRITABLE_COLUMNS`]: modelColumns("WRITABLE_COLUMNS"),
      [`${MODEL} ALL_COLUMNS`]: modelColumns("ALL_COLUMNS"),
      [`${ROUTE} record()`]: recordedKeys(),
    };
    for (const [where, names] of Object.entries(lists)) {
      assert.ok(names.length > 0, `${where}:1 gave no names, so the scan is empty. Rule: ${GUIDE}, Cross-module behaviour row 5.`);
      assert.deepEqual(
        names.filter((n) => IP_NAME.test(n)),
        [],
        `${where} names an IP field. Rule: ${GUIDE}, Cross-module behaviour row 5.`
      );
    }
  });

  test("the route reads req.ip only for the country lookup, and makes no hash", () => {
    const text = code(ROUTE);
    const uses = [...text.matchAll(/\breq\.ips?\b/g)];
    assert.ok(uses.length > 0, `${ROUTE}:1 no longer reads req.ip. Rule: ${GUIDE}, Cross-module behaviour row 5.`);
    const hits = uses
      .filter((m) => !text.slice(0, m.index).endsWith("geoip.lookup("))
      .map((m) => `${ROUTE}:${lineOf(text, m.index)}`);
    assert.deepEqual(hits, [], `req.ip used outside geoip.lookup(). Rule: ${GUIDE}, Cross-module behaviour row 5.`);
    for (const file of [MODEL, ROUTE]) {
      const source = code(file);
      const index = source.indexOf("createHash");
      assert.equal(index, -1, `${file}:${lineOf(source, index)} makes a hash. Rule: ${GUIDE}, Cross-module behaviour row 5.`);
    }
  });

  test("server.js sets trust proxy to 1", () => {
    assert.match(
      code("api/server.js"),
      /app\.set\(\s*["']trust proxy["'],\s*1\s*\)/,
      `api/server.js:1 does not set trust proxy to 1. Rule: ${GUIDE}, Cross-module behaviour row 5.`
    );
  });
});

describe(`${GUIDE} row 4: analytics route gates`, () => {
  const text = read(ROUTE);
  const routes = parseRoutes(text);

  test("the scan reads function handlers and single-quoted paths", () => {
    const sample = `router.get('/a', async function (req, res) { x(); });\nrouter.get("/b", requireAuth, (req, res) => {});`;
    const parsed = parseRoutes(sample);
    assert.deepEqual(
      parsed.map((r) => [r.pathName, r.middleware.includes("requireAuth")]),
      [["/a", false], ["/b", true]],
    );
  });

  test("finds routes to scan", () => {
    assert.ok(routes.some((r) => r.method === "post"), `${ROUTE}:1 has no POST route. Rule: ${GUIDE}.`);
    assert.ok(routes.some((r) => r.method === "get"), `${ROUTE}:1 has no GET route. Rule: ${GUIDE}.`);
  });

  test("the two POST routes are public, each with its own rate limit", () => {
    const writes = routes.filter((r) => r.method !== "get");
    assert.deepEqual(
      writes.map((r) => [r.method, r.pathName, r.middleware.match(/\w+PostLimit/)?.[0], r.middleware.includes("requireAuth")]),
      [["post", "/", "analyticsPostLimit", false], ["post", "/web-vitals", "vitalsPostLimit", false]],
      `${ROUTE}:${writes[0]?.line ?? 1} has other write routes or limits. Rule: ${GUIDE}, Cross-module behaviour row 4.`
    );
  });

  test("every GET route mounts requireAuth", () => {
    const hits = routes
      .filter((r) => r.method === "get" && !r.middleware.includes("requireAuth"))
      .map((r) => `${ROUTE}:${r.line} (GET ${r.pathName})`);
    assert.deepEqual(
      hits,
      [],
      `GET route without requireAuth at ${hits.join(", ")}. Visitor data would be public. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 4.`
    );
  });
});

// ── Rows 2 and 3: the body fields and their caps ──────────────────────────────

const BODY_FIELDS = ["page", "referrer", "session_id", "touch"];

describe(`${GUIDE} rows 2 and 3: what the browser sends`, () => {
  const client = code(ANALYTICS_CLIENT);
  const route = code(ROUTE);

  test("the client sends, and the route reads, the same body fields", () => {
    const body = client.match(/BASE \+ "\/analytics"[\s\S]*?JSON\.stringify\(\{([\s\S]*?)\}\)/);
    assert.ok(body, `${ANALYTICS_CLIENT}:1 has no analytics request body. Rule: ${GUIDE}, Cross-module behaviour row 2.`);
    const sent = [...body[1].matchAll(/^\s*(\w+)\s*[:,]/gm)].map((m) => m[1]);
    assert.deepEqual(
      sent.sort(),
      BODY_FIELDS,
      `${ANALYTICS_CLIENT}:${lineOf(client, body.index)} sends other fields. Rule: ${GUIDE}, Cross-module behaviour row 2.`
    );
    const reads = [...route.matchAll(/req\.body\.(\w+)/g)];
    assert.ok(reads.length > 0, `${ROUTE}:1 reads no body field. Rule: ${GUIDE}, Cross-module behaviour row 2.`);
    const unknown = reads.filter((m) => !BODY_FIELDS.includes(m[1])).map((m) => `${ROUTE}:${lineOf(route, m.index)} ${m[1]}`);
    assert.deepEqual(unknown, [], `Route reads another body field. Rule: ${GUIDE}, Cross-module behaviour row 2.`);
  });

  test("the client caps fit MAX_FIELD_LENGTHS", () => {
    const caps = route.match(/MAX_FIELD_LENGTHS = \{ page: (\d+), referrer: (\d+), session_id: (\d+) \}/);
    const cut = client.match(/ANALYTICS_MAX_FIELD_LENGTH = (\d+)/);
    const ids = [...client.matchAll(/randomUUID\(\)[^;]*?\.slice\(0, (\d+)\)/g)];
    assert.ok(caps, `${ROUTE}:1 has no MAX_FIELD_LENGTHS. Rule: ${GUIDE}, Cross-module behaviour row 3.`);
    assert.ok(cut && ids.length > 0, `${ANALYTICS_CLIENT}:1 has no client cap. Rule: ${GUIDE}, Cross-module behaviour row 3.`);
    const where = `${ANALYTICS_CLIENT}:${lineOf(client, cut.index)}`;
    for (const field of ["page", "document\\.referrer"]) {
      assert.match(
        client,
        new RegExp(`${field}[^;,]*?\\.slice\\(0, ANALYTICS_MAX_FIELD_LENGTH\\)`),
        `${where} does not cut ${field}. Rule: ${GUIDE}, Cross-module behaviour row 3.`
      );
    }
    assert.ok(
      Number(cut[1]) <= Number(caps[1]) && Number(cut[1]) <= Number(caps[2]),
      `${where} cap is above MAX_FIELD_LENGTHS in ${ROUTE}. Rule: ${GUIDE}, Cross-module behaviour row 3.`
    );
    for (const id of ids) {
      assert.ok(
        Number(id[1]) <= Number(caps[3]),
        `${ANALYTICS_CLIENT}:${lineOf(client, id.index)} session ID is above its cap. Rule: ${GUIDE}, Cross-module behaviour row 3.`
      );
    }
  });
});

// ── Row 6: the deploy fills geoip_blocks ──────────────────────────────────────

describe(`${GUIDE} row 6: deploy.sh fills geoip_blocks`, () => {
  // Shell comments start with "#" at line start or after a space.
  const deploy = read("deploy.sh").replace(/(^|\s)#[^\n]*/g, "$1");
  const importer = code("api/scripts/import-geoip.js");
  const fail = (file, what) => `${file}:1 ${what}. Rule: ${GUIDE}, Cross-module behaviour row 6.`;

  test("deploy.sh runs the import script", () => {
    assert.match(deploy, /^\s*npm run import-geoip\b/m, fail("deploy.sh", "does not run npm run import-geoip"));
    assert.equal(
      JSON.parse(read("api/package.json")).scripts["import-geoip"],
      "node scripts/import-geoip.js",
      fail("api/package.json", "import-geoip runs another script")
    );
  });

  test("deploy.sh and the import name the same files", () => {
    const names = (text) => [...new Set(text.match(/GeoLite2-[\w-]+\.csv/g) ?? [])].sort();
    assert.equal(names(importer).length, 2, fail("api/scripts/import-geoip.js", "does not name two GeoLite2 files"));
    assert.deepEqual(names(deploy), names(importer), fail("deploy.sh", "names other files than the import"));
    assert.match(deploy, /data\/geoip\//, fail("deploy.sh", "does not read data/geoip/"));
  });

  test("the import writes, and the lookup reads, only geoip_blocks", () => {
    assert.match(importer, /INSERT INTO geoip_blocks\b/, fail("api/scripts/import-geoip.js", "does not fill geoip_blocks"));
    const tables = [...code("api/services/geoip.js").matchAll(/\bFROM\s+(\w+)/g)].map((m) => m[1]);
    assert.deepEqual(tables, ["geoip_blocks"], fail("api/services/geoip.js", "reads another table"));
  });
});

// ── Row 10: the dashboard and the routes ──────────────────────────────────────

describe(`${GUIDE} row 10: the dashboard reads what the routes return`, () => {
  const PAGE_SCRIPT = "admin/assets/js/analytics.js";
  const page = code(PAGE_SCRIPT);
  const route = code(ROUTE);

  test("every path that the page requests is a route", () => {
    const declared = parseRoutes(route).map((r) => `/analytics${r.pathName}`.replace(/\/$/, ""));
    const asked = [...page.matchAll(/["'](\/analytics[^"'?]*)/g)];
    assert.ok(asked.length > 0, `${PAGE_SCRIPT}:1 requests no analytics path. Rule: ${GUIDE}, Cross-module behaviour row 10.`);
    const unknown = asked.filter((m) => !declared.includes(m[1])).map((m) => `${PAGE_SCRIPT}:${lineOf(page, m.index)} ${m[1]}`);
    assert.deepEqual(unknown, [], `No such route in ${ROUTE}. Rule: ${GUIDE}, Cross-module behaviour row 10.`);
  });

  test("every key that the page reads from /analytics is sent", () => {
    const sent = route.match(/res\.json\(\{([^}]*)\}\)/)?.[1].split(",").map((k) => k.split(":")[0].trim()) ?? [];
    const reads = [...page.matchAll(/\bdata\.(stats|pageViews|referrers)\b/g)];
    assert.ok(sent.length > 0 && reads.length > 0, `${ROUTE}:1 or ${PAGE_SCRIPT}:1 gave no key. Rule: ${GUIDE}, Cross-module behaviour row 10.`);
    const missing = reads.filter((m) => !sent.includes(m[1])).map((m) => `${PAGE_SCRIPT}:${lineOf(page, m.index)} ${m[1]}`);
    assert.deepEqual(missing, [], `${ROUTE} does not send this key. Rule: ${GUIDE}, Cross-module behaviour row 10.`);
  });

  // The keys of the sub-routes come from the model's column aliases.
  test("each row key of the sub-routes comes from the model", () => {
    const model = code(MODEL);
    const keys = { term: /\bAS term\b/, country: /SELECT country,/, device_types: /device_types:/, bot_breakdown: /bot_breakdown:/ };
    for (const [key, source] of Object.entries(keys)) {
      assert.match(page, new RegExp(`\\.${key}\\b`), `${PAGE_SCRIPT}:1 no longer reads ${key}. Rule: ${GUIDE}, Cross-module behaviour row 10.`);
      assert.match(model, source, `${MODEL}:1 no longer returns ${key}. Rule: ${GUIDE}, Cross-module behaviour row 10.`);
    }
  });
});

// ── Row 11: the real client address ───────────────────────────────────────────

describe(`${GUIDE} row 11: nginx resolves the visitor address`, () => {
  const fail = (file, what) => `${file}:1 ${what}. Rule: ${GUIDE}, Cross-module behaviour row 11.`;
  const directives = (file) => read(file).replace(/(^|\s)#[^\n]*/g, "$1");

  test("the real-IP snippet reads the Cloudflare header", () => {
    assert.match(directives("deploy/nginx-realip.conf"), /real_ip_header\s+CF-Connecting-IP;/, fail("deploy/nginx-realip.conf", "sets no CF-Connecting-IP header"));
  });

  test("nginx.conf names the symlink and forwards the address", () => {
    assert.match(
      read("deploy/nginx.conf"),
      /ln -sf \S+\/deploy\/nginx-realip\.conf \/etc\/nginx\/conf\.d\//,
      fail("deploy/nginx.conf", "does not give the symlink command")
    );
    assert.match(
      directives("deploy/nginx.conf"),
      /proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;/,
      fail("deploy/nginx.conf", "does not forward the address")
    );
  });
});

// ── Row 12: one window start for the dashboard ────────────────────────────────

describe(`${GUIDE} row 12: the dashboard shares one window start`, () => {
  const ROUTE = "api/routes/analytics.js";
  const CLIENT = "admin/assets/js/analytics.js";
  const fail = (file, what) => `${file}:1 ${what}. Rule: ${GUIDE}, Cross-module behaviour row 12.`;

  test("GET / computes the window start once and returns it as since", () => {
    const text = code(ROUTE);
    assert.match(text, /const since = analyticsModel\.windowStart\(days\);/, fail(ROUTE, "does not compute since with windowStart(days)"));
    assert.match(text, /res\.json\(\{ stats, pageViews, referrers, since \}\);/, fail(ROUTE, "does not return since"));
  });

  test("the dashboard takes since from the response, not from the browser clock", () => {
    const text = code(CLIENT);
    assert.match(text, /const since = data\.since;/, fail(CLIENT, "does not read data.since"));
    assert.doesNotMatch(text, /Date\.now\(\)/, fail(CLIENT, "computes its own window from Date.now()"));
  });
});

// ── Row 13: the stored user agent is capped ──────────────────────────────────

describe(`${GUIDE} row 13: the stored user agent is capped`, () => {
  test("record() gets a cut user agent", () => {
    const route = code("api/routes/analytics.js");
    assert.match(
      route,
      /user_agent: ua\?\.slice\(0, MAX_USER_AGENT_LENGTH\)/,
      `api/routes/analytics.js:1 stores an uncut user agent. Rule: ${GUIDE}, Cross-module behaviour row 13.`
    );
  });
});

// ── Row 14: the privacy notice states the retention period ───────────────────

// Only the period is text-searchable. The list of fields is read by hand.
describe(`${GUIDE} row 14: the privacy notice states the retention period`, () => {
  test("about.html names RETENTION_DAYS", () => {
    const days = code("api/lib/analytics-retention.js").match(/const RETENTION_DAYS = (\d+);/);
    assert.ok(days, `api/lib/analytics-retention.js:1 has no RETENTION_DAYS. Rule: ${GUIDE}, row 14.`);
    assert.match(
      code("frontend/about.html"),
      new RegExp(`delete\\s+these\\s+records\\s+after\\s+${days[1]}\\s+days`),
      `frontend/about.html:1 does not say that records are deleted after ${days[1]} days. ` +
        `Rule: ${GUIDE}, Cross-module behaviour row 14.`
    );
  });
});

// ── Rows 1 and 7: speed values are sent only behind the consent check ─────────

describe(`${GUIDE} rows 1 and 7: main.js checks consent before and at the send`, () => {
  test("watchWebVitalsIfAllowed() holds both checks and is the only caller", () => {
    const text = code(MAIN);
    const body = functionBody(text, "watchWebVitalsIfAllowed");
    assert.ok(body, `${MAIN} has no watchWebVitalsIfAllowed(). Rule: ${GUIDE}, row 7.`);
    assert.equal(body.match(/getConsent\(\)/g)?.length, 2, `${MAIN}: consent must be read before watching and before sending. Rule: ${GUIDE}, row 7.`);
    for (const name of ["watchWebVitals", "recordWebVitals"]) {
      const calls = text.match(new RegExp(`\\b${name}\\(`, "g")) ?? [];
      assert.equal(calls.length, 1, `${MAIN} must call ${name}() once, inside watchWebVitalsIfAllowed(). Rule: ${GUIDE}, row 1.`);
      assert.ok(body.includes(`${name}(`), `${MAIN} calls ${name}() outside the consent check. Rule: ${GUIDE}, row 7.`);
    }
  });
});

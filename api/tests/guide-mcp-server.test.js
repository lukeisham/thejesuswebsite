// Guide test for setup/ARCHITECTURE/mcp-server.md ("Cross-module behaviour", rows 1, 2 and 4 to 6).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");
const { execFileSync } = require("child_process");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/mcp-server.md";
const ANNOUNCERS = [
  "frontend/llms.txt",
  "frontend/.well-known/llms.txt",
  "frontend/.well-known/mcp/server-card.json",
  "mcp-server/README.md",
];
const toolFiles = () =>
  execFileSync("git", ["ls-files", "mcp-server/tools/*.js"], { cwd: REPO, encoding: "utf8" }).split("\n").filter(Boolean);

const SERVER = "mcp-server/server.js";

const toolName = (source) => source.match(/export const name = ["'](\w+)["']/)?.[1];

/** True when the fetch limit in server.js is the number of seconds that row 4 states. */
const timeoutMatches = (serverText, guideText) => {
  const ms = serverText.match(/AbortSignal\.timeout\((\d+)\)/)?.[1];
  const seconds = guideText.match(/^\| 4 \|.*?after (\d+) s\b/m)?.[1];
  return Boolean(ms && seconds) && Number(ms) === Number(seconds) * 1000;
};

/** One route shape for a requested path or a route name: parameters become ":x" and the query goes. */
const shape = (route) => route.replace(/\$\{[^}]*\}|:\w+/g, ":x").replace(/\?.*$/, "");

/** Paths that a tool requests, from each string literal that starts with a slash. */
const requestedPaths = (source) =>
  [...source.matchAll(/(?<=[(?:]\s*)(["'`])(\/[a-z][^"'`]*?)\1/g)].map((m) => shape(m[2].replace(/\?\$\{.*$/, "")));

const listedRoutes = (guideText) => [...guideText.matchAll(/`GET (\/[^`]+)`/g)].map((m) => shape(m[1]));

const unlisted = (sources, guideText) => sources.flatMap(requestedPaths).filter((p) => !listedRoutes(guideText).includes(p));

/** "file: tool" for each tool that an announcing file does not name. */
const unannounced = (names, texts) =>
  texts.flatMap(([file, text]) => names.filter((n) => !new RegExp(`\\b${n}\\b`).test(text)).map((n) => `${file}: ${n}`));

describe(`${GUIDE} cross-module behaviour`, () => {
  const sources = toolFiles().map(read);

  test("row 1: each requested path is a listed route", () => {
    assert.ok(sources.every((s) => requestedPaths(s).length > 0), "The scan found a tool with no requested path.");
    assert.deepEqual(unlisted(sources, read(GUIDE)), [], `A tool requests a path that the Uses table does not list. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: each announcing file names each tool", () => {
    const names = sources.map(toolName);
    assert.ok(names.length > 0 && names.every(Boolean), "A tool file exports no name.");
    assert.deepEqual(unannounced(names, ANNOUNCERS.map((f) => [f, read(f)])), [], `Add the tool to these files. Rule: ${GUIDE}, row 2.`);
  });

  test("row 4: apiRequest has the time limit that the guide states", () => {
    assert.ok(timeoutMatches(read(SERVER), read(GUIDE)), `${SERVER} and row 4 disagree. Rule: ${GUIDE}, row 4.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a renamed route is reported", () => {
    assert.deepEqual(unlisted(["await apiRequest(`/essay/${slug}`)"], read(GUIDE)), ["/essay/:x"]);
  });

  test("row 2: a file that omits a tool is reported", () => {
    assert.deepEqual(unannounced(["getMapData"], [["a.txt", "getMapDatum"]]), ["a.txt: getMapData"]);
  });

  test("row 4: another time limit is reported", () => {
    assert.ok(!timeoutMatches("AbortSignal.timeout(9000)", read(GUIDE)));
  });
});

const NGINX_SITE = "deploy/nginx.conf";

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// The nginx files name the directives in their comments, so a comment is blanked
// and the line numbers stay the same.
function withoutHashComments(text) {
  return text.split("\n").map((line) => line.replace(/(^|\s)#.*$/, "$1")).join("\n");
}

// ── Row 5: the MCP process is reachable only through nginx ────────────────────

// The text of `location /mcp { ... }` with comments removed, and the line where it starts.
function mcpLocation() {
  const text = withoutHashComments(read(NGINX_SITE));
  const start = text.indexOf("location /mcp {");
  if (start === -1) return null;
  const end = text.indexOf("}", start);
  return { block: text.slice(start, end), line: lineOf(text, start) };
}

describe(`${GUIDE} row 5: the MCP process is reachable only through nginx`, () => {
  test("mcp-server/server.js binds 127.0.0.1", () => {
    const text = read(SERVER);
    assert.match(text, /const HOST = "127\.0\.0\.1";/, `${SERVER} does not set HOST to 127.0.0.1. Rule: ${GUIDE}, row 5.`);
    assert.match(text, /\.listen\(PORT, HOST[,)]/, `${SERVER} calls listen() without HOST. Rule: ${GUIDE}, row 5.`);
  });

  test("location /mcp proxies to the loopback address and keeps its limits", () => {
    const location = mcpLocation();
    assert.ok(location, `${NGINX_SITE} has no "location /mcp {" block. Rule: ${GUIDE}, row 5.`);
    for (const directive of [
      "proxy_pass http://127.0.0.1:3100",
      "limit_req ",
      "limit_conn ",
      "client_max_body_size",
      "access_log",
    ]) {
      assert.ok(
        location.block.includes(directive),
        `${NGINX_SITE}:${location.line} location /mcp lacks "${directive}". Rule: ${GUIDE}, row 5.`,
      );
    }
  });
});

// ── Row 6: agents get the bare domain, and www redirects keep the method ──────

const AGENT_FACING_FILES = [
  "README.md",
  "mcp-server/README.md",
  "mcp-server/.env.example",
  "frontend/llms.txt",
  "frontend/.well-known/llms.txt",
];

describe(`${GUIDE} row 6: agents get the bare domain`, () => {
  test("no agent-facing file names the www origin", () => {
    const hits = [];
    for (const file of AGENT_FACING_FILES) {
      const text = read(file);
      for (const match of text.matchAll(/www\.thejesuswebsite\.org/g)) {
        hits.push(`${file}:${lineOf(text, match.index)}`);
      }
    }
    assert.deepEqual(
      hits,
      [],
      `These files name www.thejesuswebsite.org: ${hits.join(", ")}. Use https://thejesuswebsite.org. Rule: ${GUIDE}, row 6.`,
    );
  });

  test("the two llms.txt copies are identical", () => {
    assert.equal(
      read("frontend/llms.txt"),
      read("frontend/.well-known/llms.txt"),
      `frontend/llms.txt and frontend/.well-known/llms.txt differ. Rule: ${GUIDE}, row 6.`,
    );
  });

  test("the redirects to the bare domain use 308", () => {
    const text = withoutHashComments(read(NGINX_SITE));
    const redirects = [...text.matchAll(/return (\d{3}) https:\/\/thejesuswebsite\.org\$request_uri;/g)];
    assert.ok(redirects.length >= 2, `${NGINX_SITE} has fewer than two redirects to the bare domain. Rule: ${GUIDE}, row 6.`);
    for (const match of redirects) {
      assert.equal(
        match[1],
        "308",
        `${NGINX_SITE}:${lineOf(text, match.index)} redirects with ${match[1]}, which turns a POST into a GET. Use 308. Rule: ${GUIDE}, row 6.`,
      );
    }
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

const MS_FIELDS = [
  "manuscript_date_display", "manuscript_date_start_year",
  "manuscript_date_end_year", "manuscript_description",
];
const manuscriptsLlms = (a, b) =>
  [a, b].every((text) => text.includes("GET /api/manuscripts") && MS_FIELDS.every((f) => text.includes(f)));

describe(`${GUIDE} row 7: manuscripts in llms.txt`, () => {
  test("both llms.txt copies document the endpoint and the new fields", () => {
    const a = readMs("frontend/llms.txt");
    const b = readMs("frontend/.well-known/llms.txt");
    const missing = MS_FIELDS.find((f) => !a.includes(f) || !b.includes(f)) ?? "GET /api/manuscripts";
    assert.ok(manuscriptsLlms(a, b), msgMs("row 7", "frontend/llms.txt", a, missing));
  });
  test("a copy without the endpoint is rejected", () => {
    assert.ok(!manuscriptsLlms(readMs("frontend/llms.txt"), readMs("frontend/.well-known/llms.txt").replaceAll("GET /api/manuscripts", "GET /api/manual-list")));
  });
});

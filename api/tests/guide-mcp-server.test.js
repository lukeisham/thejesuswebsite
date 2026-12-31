// Guide test for setup/ARCHITECTURE/mcp-server.md ("Cross-module behaviour", rows 1, 2, 4 to 7 and 9 to 12).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");
const { execFileSync } = require("child_process");
const { existsSync } = require("fs");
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

// ── Row 7: manuscripts in llms.txt ──────────────────────────────────────────────────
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

// ── Row 9: the registry listing points at the live endpoint ──────────────────

const LISTING = "mcp-server/server.json";
const MCP_PACKAGE = "mcp-server/package.json";
const REGISTRY_NAME = "io.github.lukeisham/thejesuswebsite";

const SITE = "https://thejesuswebsite.org/";
const isSiteFile = (url) => url.startsWith(SITE) && existsSync(path.join(REPO, "frontend", url.slice(SITE.length)));

/** Each way the listing breaks row 9, as a message; empty when it holds. */
const listingBreaks = (listing, pkg) => [
  listing.name !== REGISTRY_NAME && `name is "${listing.name}", not "${REGISTRY_NAME}"`,
  listing.version !== pkg.version && `version ${listing.version} is not ${MCP_PACKAGE} version ${pkg.version}`,
  !(listing.description?.length <= 100) && "description is missing or over 100 characters",
  !(listing.remotes?.length === 1 && listing.remotes[0].type === "streamable-http" && listing.remotes[0].url === "https://thejesuswebsite.org/mcp") &&
    "remotes is not the one streamable-http remote https://thejesuswebsite.org/mcp",
  !listing.icons?.every((icon) => isSiteFile(icon.src)) && "icons is missing or names a URL that is not a file in frontend/",
].filter(Boolean);

describe(`${GUIDE} row 9: the registry listing`, () => {
  test(`${LISTING} names the live endpoint and the package version`, () => {
    const breaks = listingBreaks(JSON.parse(read(LISTING)), JSON.parse(read(MCP_PACKAGE)));
    assert.deepEqual(breaks, [], `${LISTING}: ${breaks.join("; ")}. Rule: ${GUIDE}, row 9.`);
  });

  test("a listing with the www endpoint is reported", () => {
    const listing = { ...JSON.parse(read(LISTING)), remotes: [{ type: "streamable-http", url: "https://www.thejesuswebsite.org/mcp" }] };
    assert.equal(listingBreaks(listing, JSON.parse(read(MCP_PACKAGE))).length, 1);
  });

  test("a listing whose icon file does not exist is reported", () => {
    const listing = { ...JSON.parse(read(LISTING)), icons: [{ src: `${SITE}assets/images/no-such-icon.png` }] };
    assert.equal(listingBreaks(listing, JSON.parse(read(MCP_PACKAGE))).length, 1);
  });
});

// ── Row 10: the collections tool holds no list of its own ───────────────────

const COLLECTIONS_TOOL = "mcp-server/tools/getCollections.js";
const namesAPage = (source) => /thejesuswebsite\.org\/collections\/[\w-]/.test(source);

describe(`${GUIDE} row 10: the collections tool`, () => {
  test(`${COLLECTIONS_TOOL} names no collection page`, () => {
    assert.ok(read(COLLECTIONS_TOOL).includes("/collections?"), "The scan found no collection read.");
    assert.ok(!namesAPage(read(COLLECTIONS_TOOL)), `${COLLECTIONS_TOOL} holds a list of its own. Rule: ${GUIDE}, row 10.`);
  });

  test("a tool with a page of its own is reported", () => {
    assert.ok(namesAPage("url: 'https://thejesuswebsite.org/collections/rembrandt'"));
  });
});

// ── Row 11: what each tool declares ──────────────────────────────────────────

/** Each way one tool file breaks row 11, as a message; empty when it holds. */
const toolBreaks = (source) =>
  [
    !/export const outputSchema =/.test(source) && "exports no outputSchema",
    !/structuredContent/.test(source) && "sends no structuredContent",
    /required: \[['"](slug|mapKey)['"]\],\n\};/.test(source) &&
      !/export const description =\s*\n.*not found for/.test(source) &&
      "does not say what a missing slug or key returns",
  ].filter(Boolean);

const listsAnnotations = (serverText) =>
  /readOnlyHint: true/.test(serverText) && /annotations = READ_ONLY/.test(serverText) && /^\s+outputSchema,$/m.test(serverText);

describe(`${GUIDE} row 11: what each tool declares`, () => {
  test("each tool file declares its result and its missing-record text", () => {
    const breaks = toolFiles().flatMap((f) => toolBreaks(read(f)).map((b) => `${f}:1 ${b}`));
    assert.deepEqual(breaks, [], `Rule: ${GUIDE}, row 11.`);
  });

  test(`${SERVER} lists annotations and output schemas`, () => {
    assert.ok(listsAnnotations(read(SERVER)), `${SERVER} does not list annotations or outputSchema. Rule: ${GUIDE}, row 11.`);
  });

  test("a tool or a server without them is reported", () => {
    const source = read("mcp-server/tools/getItemBySlug.js");
    assert.equal(toolBreaks(source.replace("const outputSchema", "const resultSchema")).length, 1);
    assert.equal(toolBreaks(source.replace("not found for", "absent for")).length, 1);
    assert.ok(!listsAnnotations(read(SERVER).replace("readOnlyHint: true", "readOnlyHint: false")));
  });
});

// ── Row 12: one set of reuse terms ────────────────────────────────────────────

const TERMS_FILES = ["api/middleware/reuse-terms.js", "mcp-server/reuse-terms.js"];
const LLMS_FILES = ["frontend/llms.txt", "frontend/.well-known/llms.txt"];

// The API file builds terms_url from BASE_URL, so the name is replaced first.
const termsOf = (source) =>
  Object.fromEntries(
    [...(source.match(/const REUSE_TERMS = \{([\s\S]*?)\n\};/)?.[1] ?? "").matchAll(/(\w+): ["`]([^"`]+)["`]/g)]
      .map(([, key, value]) => [key, value.replace("${BASE_URL}", "https://thejesuswebsite.org")]),
  );

const statesTerms = (llms, terms) => [terms.license, terms.license_url, "`reuse`"].every((text) => llms.includes(text));

describe(`${GUIDE} row 12: one set of reuse terms`, () => {
  const [apiTerms, mcpTerms] = TERMS_FILES.map((file) => termsOf(read(file)));

  test("the API and the MCP server hold equal terms", () => {
    assert.equal(Object.keys(apiTerms).length, 4, `${TERMS_FILES[0]}: the scan did not find the four terms.`);
    assert.deepEqual(mcpTerms, apiTerms, `${TERMS_FILES.join(" and ")} differ. Rule: ${GUIDE}, row 12.`);
  });

  test("both llms.txt copies state the license and explain reuse", () => {
    for (const file of LLMS_FILES) assert.ok(statesTerms(read(file), apiTerms), `${file} lacks a term. Rule: ${GUIDE}, row 12.`);
  });

  test("a changed term and a silent llms.txt are reported", () => {
    assert.notDeepEqual(termsOf(read(TERMS_FILES[1]).replace("BY-NC 4.0", "BY 4.0")), apiTerms);
    assert.ok(!statesTerms(read(LLMS_FILES[0]).replaceAll("`reuse`", ""), apiTerms));
  });
});

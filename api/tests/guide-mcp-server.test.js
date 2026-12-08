// Guide test for setup/ARCHITECTURE/mcp-server.md ("Cross-module behaviour", rows 1, 2 and 4).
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

// Syntax check (TEST-11, mark `syntax`): the parser of each language accepts
// each tracked file. No test loads every file, so a syntax error can reach
// production. CSS and HTML are not here: no installed parser rejects them.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const vm = require("vm");
const { execFile, spawnSync } = require("child_process");
const { promisify } = require("util");
const Database = require("better-sqlite3");
const { REPO, read, tracked } = require("./helpers/rule-scan");

const PARALLEL = 8;
const PYTHON_PARSE = `
import pathlib, sys
for name in sys.stdin.read().split("\\0"):
    try:
        compile(pathlib.Path(name).read_text(), name, "exec")
    except SyntaxError as error:
        print(f"{name}:{error.lineno}: {error.msg}")
`;

/** CommonJS and classic browser scripts parse here, with no new process. */
function parsesAsScript(text) {
  try {
    vm.compileFunction(text.replace(/^#!.*/, ""), ["exports", "require", "module", "__filename", "__dirname"]);
    return true;
  } catch (error) {
    if (error instanceof SyntaxError) return false;
    throw error;
  }
}

/** @returns {Promise<string>} Empty when the text parses as an ES module. */
async function moduleError(text) {
  const run = promisify(execFile)(process.execPath, ["--input-type=module", "--check"]);
  run.child.stdin.end(text);
  try {
    await run;
    return "";
  } catch (error) {
    return error.stderr.split("\n").find((line) => line.includes("SyntaxError")) ?? error.stderr;
  }
}

async function javascriptErrors(files) {
  const modules = files.filter((file) => !parsesAsScript(read(file)));
  const errors = [];
  for (let i = 0; i < modules.length; i += PARALLEL) {
    const batch = modules.slice(i, i + PARALLEL);
    const results = await Promise.all(batch.map((file) => moduleError(read(file))));
    errors.push(...batch.flatMap((file, n) => (results[n] ? [`${file}: ${results[n]}`] : [])));
  }
  return errors;
}

function pythonErrors(paths) {
  const run = spawnSync("python3", ["-I", "-c", PYTHON_PARSE], { input: paths.join("\0"), encoding: "utf8" });
  assert.equal(run.status, 0, `python3 did not run: ${run.error?.message ?? run.stderr}`);
  return run.stdout.split("\n").filter(Boolean);
}

const shellError = (file) =>
  spawnSync("bash", ["-n"], { input: read(file), encoding: "utf8" }).stderr.trim();

function jsonError(text) {
  try {
    JSON.parse(text);
    return "";
  } catch (error) {
    return error.message;
  }
}

function sqlError(sql) {
  const db = new Database(":memory:");
  try {
    db.exec(sql);
    return "";
  } catch (error) {
    return error.message;
  } finally {
    db.close();
  }
}

const failures = (files, errorOf) =>
  files.flatMap((file) => {
    const error = errorOf(read(file), file);
    return error ? [`${file}: ${error}`] : [];
  });

describe("rules: syntax", () => {
  test("JavaScript parses", async () => {
    const files = tracked(".js", ".mjs");
    assert.ok(files.length > 100, "The scan found too few JavaScript files.");
    assert.deepEqual(await javascriptErrors(files), []);
  });

  test("Python parses", () => {
    const files = tracked(".py");
    assert.ok(files.length > 10, "The scan found too few Python files.");
    assert.deepEqual(pythonErrors(files.map((file) => path.join(REPO, file))), []);
  });

  test("shell scripts parse", () => {
    const files = tracked().filter((file) => file.endsWith(".sh") || file.startsWith(".githooks/"));
    assert.ok(files.length > 2, "The scan found too few shell scripts.");
    assert.deepEqual(failures(files, (_, file) => shellError(file)), []);
  });

  test("JSON parses", () => {
    const files = tracked(".json");
    assert.ok(files.length > 5, "The scan found too few JSON files.");
    assert.deepEqual(failures(files, jsonError), []);
  });

  test("database/schema.sql builds a database", () => {
    assert.equal(sqlError(read("database/schema.sql")), "");
  });
});

describe("rules: syntax checks can fail", () => {
  test("a broken script and a broken module are rejected", async () => {
    assert.equal(parsesAsScript("const = 1;"), false);
    assert.match(await moduleError("import { from 'x';"), /SyntaxError/);
    assert.equal(await moduleError("export const a = 1;"), "");
  });

  test("broken Python, JSON and SQL are rejected", () => {
    assert.match(sqlError("CREATE TABLE ("), /syntax error/);
    assert.notEqual(jsonError("{,}"), "");
    const run = spawnSync("python3", ["-I", "-c", "compile('def (', 'x', 'exec')"]);
    assert.notEqual(run.status, 0);
  });
});

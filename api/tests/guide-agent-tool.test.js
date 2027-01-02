// setup/ARCHITECTURE/agent-tool.md, rows 1 and 4: each command of the tool
// calls a route that the agent key opens, and `preview` writes nothing.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { isAgentAllowed } = require("../middleware/agent-key");

const GUIDE = "setup/ARCHITECTURE/agent-tool.md";
const TOOL = "api/scripts/agent.js";
const read = (file) => fs.readFileSync(path.resolve(__dirname, "..", "..", file), "utf8");
const text = read(TOOL);
const model = read("api/models/evidence.model.js");
const timelineModel = read("api/models/timeline-data.model.js");

/** Each send() call as [method, path], with an example for each variable. */
const calls = (source) =>
  [...source.matchAll(/\bsend\("([A-Z]+)", [`"]([^`"]+)[`"]/g)].map(([, method, route]) => [
    method,
    route.split("?")[0].replace("${type}", "evidence").replace(/\$\{\w+\}/g, "1"),
  ]);

const refused = (source) => calls(source).filter(([method, route]) => !isAgentAllowed(method, route));

test(`${GUIDE} row 1: the key allows every call of the tool`, () => {
  assert.ok(calls(text).length >= 7, "the scan found too few calls");
  assert.deepEqual(refused(text), [], `${TOOL}:1 calls a closed route. Rule: ${GUIDE}, row 1.`);
});

test(`${GUIDE} row 1: a closed route is found`, () => {
  assert.equal(refused('send("DELETE", `/evidence/${id}`)').length, 1);
});

test(`${GUIDE} row 1: the key allows the timeline-data batch`, () => {
  assert.match(text, /sendBatch\("timeline-data"/);
  assert.ok(isAgentAllowed("POST", "/timeline-data/batch"), `Rule: ${GUIDE}, row 1.`);
});

// The flag passes through three places, and a preview saves if any one drops it.
const previewHolds = (tool, modelText, command = "preview", type = "evidence") =>
  /\{ \.\.\.readJson\(file\), dry_run: dryRun \}/.test(tool) &&
  new RegExp(`${command}"?: \\{[^}]*sendBatch\\("${type}", file, true\\)`).test(tool) &&
  /if \(dryRun\) throw rollback;/.test(modelText);

test(`${GUIDE} row 4: a preview writes nothing`, () => {
  assert.ok(previewHolds(text, model), `A preview can save. Rule: ${GUIDE}, row 4.`);
  assert.ok(previewHolds(text, timelineModel, "td-preview", "timeline-data"), `td-preview can save. Rule: ${GUIDE}, row 4.`);
});

test(`${GUIDE} row 4: a preview that can save is found`, () => {
  assert.ok(!previewHolds(text.replace('sendBatch("evidence", file, true)', 'sendBatch("evidence", file, false)'), model));
  assert.ok(!previewHolds(text.replace("...readJson(file), dry_run: dryRun", "dry_run: dryRun, ...readJson(file)"), model));
  assert.ok(!previewHolds(text, model.replace("if (dryRun) throw rollback;", "")));
});

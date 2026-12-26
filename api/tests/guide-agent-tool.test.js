// setup/ARCHITECTURE/agent-tool.md, row 1: each command of the tool calls a
// route that the agent key opens.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { isAgentAllowed } = require("../middleware/agent-key");

const GUIDE = "setup/ARCHITECTURE/agent-tool.md";
const TOOL = "api/scripts/agent.js";
const text = fs.readFileSync(path.resolve(__dirname, "..", "..", TOOL), "utf8");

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

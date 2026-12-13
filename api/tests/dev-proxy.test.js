// Smoke test for dev-proxy.js. It calls the path check directly, so no server
// starts and no request leaves the machine (TEST-4).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { resolveInside } = require("../../dev-proxy");

const ROOT = path.resolve(__dirname, "..", "..", "frontend");

describe("dev-proxy resolveInside", () => {
  test("a page inside the served folder resolves to its file", () => {
    assert.equal(resolveInside(ROOT, "/about/"), path.join(ROOT, "about", "index.html"));
  });

  test("a path that climbs out of the served folder is refused", () => {
    assert.equal(resolveInside(ROOT, "/../package.json"), null);
    assert.equal(resolveInside(ROOT, "/assets/../../../etc/passwd"), null);
  });
});

// Guide test for setup/ARCHITECTURE/Website_guide.md (cross-app rows 2, 5 and 9).
//
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/Website_guide.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}
// Cross-app behaviour rows 2, 5 and 9 of the guide's table. Each check reads the
// config or code that the row names, so a change to either one fails the test.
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

  test("row 9: the dev-login route refuses production", () => {
    assert.match(
      read("api/routes/dev-bypass.js"),
      /if \(process\.env\.NODE_ENV === "production"\)/,
      `${GUIDE} cross-app row 9: api/routes/dev-bypass.js must refuse when NODE_ENV is production.`,
    );
  });
});

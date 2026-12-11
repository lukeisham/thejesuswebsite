// Smoke tests for admin/assets/js/invite-page.js, over a hand-built fake DOM.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SOURCE = fs.readFileSync(path.resolve(__dirname, "..", "assets/js/invite-page.js"), "utf8");

function run(hash) {
  const page = { sent: [], opened: null };
  const button = { disabled: false, addEventListener: (_, fn) => (page.click = fn) };
  const status = { className: "", textContent: "" };
  vm.runInNewContext(SOURCE, {
    document: { getElementById: (id) => (id === "accept-btn" ? button : status) },
    location: { hash, replace: (url) => (page.opened = url) },
    Passkey: { acceptInvite: async (token) => page.sent.push(token) },
  });
  return Object.assign(page, { button, status });
}

describe("invite-page.js", () => {
  test("sends the token and opens the sign-in page", async () => {
    const page = run("#abc");
    await page.click();
    assert.deepEqual(page.sent, ["abc"]);
    assert.equal(page.opened, "login.html");
  });

  test("a link with no token cannot be used", () => {
    const page = run("");
    assert.equal(page.button.disabled, true);
    assert.match(page.status.textContent, /incomplete/);
  });
});

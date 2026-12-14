// Loads admin-credentials.js beside the scripts it shares the Settings page with.
// Each file runs as its own classic script in one context, because a browser
// drops a whole script that declares a top-level name a second time.
// init() does not await refresh(), so the tests wait a tick for the chain.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function readModule(relPath) {
  return fs.readFileSync(path.resolve(__dirname, "..", relPath), "utf8");
}

// The script order of admin/settings/index.html.
const SCRIPTS = [
  "assets/js/admin-http.js",
  "assets/js/auth.js",
  "assets/js/admin.js",
  "assets/js/admin-layout.js",
  "assets/js/passkey.js",
  "assets/js/admin-credentials.js",
];

function freshSandbox() {
  return {
    window: {},
    URL,
    document: {
      currentScript: { src: "http://localhost/admin/assets/js/admin-layout.js" },
      getElementById: () => null,
      addEventListener() {},
      createElement: (tag) => ({
        tagName: tag.toUpperCase(),
        className: "",
        textContent: "",
        children: [],
        appendChild(child) {
          this.children.push(child);
          return child;
        },
        setAttribute() {},
        addEventListener() {},
        removeEventListener() {},
      }),
    },
    console: { error() {} },
    navigator: { credentials: null },
  };
}

function loadModules(sb) {
  const context = vm.createContext(sb);
  for (const script of SCRIPTS) {
    // admin-http.js sets the real request function, so the fake replaces it after.
    vm.runInContext(readModule(script), context, { filename: script });
    if (script === "assets/js/admin-http.js") {
      sb.window.AdminHttp = {
        request: async () => ({ status: 200, json: async () => [] }),
      };
    }
  }
}

async function waitForRefresh() {
  await new Promise((r) => setTimeout(r, 20));
}

describe("Admin.Credentials sandbox", () => {
  test("all modules load and Credentials.init is callable", () => {
    const sb = freshSandbox();
    loadModules(sb);

    assert.ok(sb.window.AdminHttp, "AdminHttp");
    assert.ok(sb.window.Admin, "Admin");
    assert.ok(sb.window.Admin.api, "Admin.api");
    assert.ok(sb.window.Passkey, "Passkey");
    assert.ok(sb.window.Passkey.base64urlToBuffer, "Passkey helper");
    assert.ok(sb.window.Admin.Credentials, "Admin.Credentials");
    assert.equal(typeof sb.window.Admin.Credentials.init, "function");
  });

  test("Cred.init renders empty state when no credentials exist", async () => {
    const sb = freshSandbox();
    loadModules(sb);

    sb.window.Admin.api.get = async (url) => {
      assert.equal(url, "/passkey/credentials");
      return [];
    };

    const container = sb.document.createElement("section");
    sb.window.Admin.Credentials.init(container);
    await waitForRefresh();

    assert.ok(
      container.children.length >= 5,
      `got ${container.children.length} children`,
    );
    assert.equal(container.children[0].textContent, "Passkeys");
    assert.equal(container.children[2].textContent, "Add a Passkey");
    assert.equal(
      container.children[4].textContent,
      "No passkeys registered. Add one to get started.",
    );
  });

  test("Cred.init renders credential list with data", async () => {
    const sb = freshSandbox();
    loadModules(sb);

    sb.window.Admin.api.get = async () => [
      {
        id: 1,
        credential_id: "abcdef1234567890abcdef1234567890",
        last_used_at: "2026-07-10T12:00:00Z",
      },
    ];

    const container = sb.document.createElement("section");
    sb.window.Admin.Credentials.init(container);
    await waitForRefresh();

    const list = container.children.find((c) => c.tagName === "UL");
    assert.ok(list, "should render credential list");
    assert.ok(list.children.length >= 1, "should have at least one row");

    const emptyTexts = container.children
      .map((c) => c.textContent)
      .filter((t) => t.includes("No passkeys registered"));
    assert.equal(emptyTexts.length, 0);
  });

  test("Cred.init shows error when API fails", async () => {
    const sb = freshSandbox();
    loadModules(sb);

    sb.window.Admin.api.get = async () => {
      throw new Error("Network error");
    };

    const container = sb.document.createElement("section");
    sb.window.Admin.Credentials.init(container);
    await waitForRefresh();

    assert.equal(container.children[0].className, "admin-error");
    assert.ok(
      container.children[0].textContent.includes("Failed to load passkeys"),
    );
  });

  test("remove button always present on credential rows", async () => {
    const sb = freshSandbox();
    loadModules(sb);

    sb.window.Admin.api.get = async () => [
      { id: 1, credential_id: "only-one-key", last_used_at: null },
    ];

    const container = sb.document.createElement("section");
    sb.window.Admin.Credentials.init(container);
    await waitForRefresh();

    const list = container.children.find((c) => c.tagName === "UL");
    assert.ok(list, "should have list");
    const row = list.children[0];

    let found = false;
    for (const c of row.children) {
      if (c.tagName === "BUTTON" && c.textContent === "Remove") {
        found = true;
        break;
      }
    }
    assert.ok(found, "Remove button exists on credential row");
  });
});

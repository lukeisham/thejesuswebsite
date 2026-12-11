// Smoke tests for admin/assets/js/admin-editors.js, over a hand-built fake DOM.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

function fakeElement(tag) {
  return {
    tag,
    className: "",
    textContent: "",
    children: [],
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    setAttribute() {},
    addEventListener() {},
  };
}

const textOf = (el) => [el.textContent, ...el.children.map(textOf)].join(" ");

globalThis.document = { createElement: fakeElement, addEventListener() {} };
globalThis.Admin = {
  api: {
    get: async () => ({ editors: [{ handle: "sam", passkeys: 1, lastUsedAt: null }], invites: [] }),
  },
};

const load = () => import("../assets/js/admin-editors.js");

describe("admin-editors.js", () => {
  test("builds the invite link with the token after #", async () => {
    const { inviteLink } = await load();
    assert.equal(
      inviteLink("abc", "https://example.test/admin/settings/index.html"),
      "https://example.test/admin/auth/invite.html#abc",
    );
  });

  test("lists each editor", async () => {
    const { initEditors } = await load();
    const container = fakeElement("section");
    await initEditors(container);
    assert.match(textOf(container), /sam\s+Never signed in\s+Remove/);
  });

  test("shows the error when the list does not load", async () => {
    const { initEditors } = await load();
    const get = Admin.api.get;
    Admin.api.get = async () => {
      throw new Error("offline");
    };
    const container = fakeElement("section");
    await initEditors(container);
    Admin.api.get = get;
    assert.match(textOf(container), /Failed to load editors: offline/);
  });
});

import { test } from "node:test";
import assert from "node:assert/strict";

// Only what assets/js/evidence-site-map.js touches.
function fakeElement() {
  const attributes = {};
  return {
    children: [],
    parentElement: null,
    hidden: false,
    textContent: "",
    append(...nodes) {
      for (const node of nodes) node.parentElement = this;
      this.children.push(...nodes);
    },
    replaceChildren(...nodes) {
      this.children = [];
      this.append(...nodes);
    },
    setAttribute: (name, value) => (attributes[name] = String(value)),
    getAttribute: (name) => attributes[name] ?? null,
    // The rest is for the error toast.
    dataset: {},
    classList: { add() {}, remove() {} },
    addEventListener() {},
    appendChild(node) {
      this.append(node);
      return node;
    },
    querySelector: () => fakeElement(),
  };
}

const ids = new Map();
globalThis.document = {
  createElement: fakeElement,
  // The page root is absent, so the import does not start the page.
  getElementById: (id) => ids.get(id) ?? null,
  createElementNS: fakeElement,
  createTextNode: (text) => ({ textContent: text }),
  querySelector: () => null,
  addEventListener() {},
  body: fakeElement(),
  readyState: "loading",
};
globalThis.requestAnimationFrame = () => {};

const { renderBranch, toggleBranch, loadSiteMap } = await import("../assets/js/evidence-site-map.js");

const branch = { title: "People", records: ["a", "b", "c d"].map((slug) => ({ title: `<${slug}>`, slug })) };
const parts = () => {
  const list = renderBranch(branch).children[1];
  return { records: list.children.slice(0, -1), button: list.children.at(-1).children[0] };
};

test("two records show, and titles go in as text", () => {
  const { records, button } = parts();
  assert.deepEqual(records.map((item) => item.hidden), [false, false, true]);
  assert.equal(records[2].children[0].textContent, "<c d>");
  assert.equal(records[2].children[0].href, "/evidence/c%20d");
  assert.equal(button.textContent, "+ 1 more");
});

test("the button opens and closes the rest", () => {
  const { records, button } = parts();
  toggleBranch(button);
  assert.equal(records[2].hidden, false);
  assert.equal(button.getAttribute("aria-expanded"), "true");
  toggleBranch(button);
  assert.equal(records[2].hidden, true);
  assert.equal(button.textContent, "+ 1 more");
});

test("a failed read shows the error state", async () => {
  for (const id of ["loading-state", "error-state"]) ids.set(id, fakeElement());
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  await loadSiteMap();
  assert.equal(ids.get("error-state").hidden, false);
  assert.equal(ids.get("loading-state").hidden, true);
});

// Arbor tooltip smoke test. It runs the real arbor-interactions.js over a small
// fake DOM (TEST-8) and hovers one node. The tooltip text comes from database
// fields, so it must never be parsed as HTML (JS-6).
//
// Run with: node --test frontend/assets/js/arbor/tests/arbor-tooltip.test.js

const { test, mock } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

class FakeElement {
  hidden = true;
  textContent = "";
  style = {};
  dataset = {};
  children = [];
  listeners = {};
  constructor(tagName = "div") {
    this.tagName = tagName;
  }
  set innerHTML(value) {
    assert.equal(value, "", "node data must not reach innerHTML");
  }
  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }
  replaceChildren(...children) {
    this.children = children;
  }
  contains() {
    return true;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 100, height: 100 };
  }
}

test("hovering a node shows its fields as plain text", async () => {
  const diagram = new FakeElement();
  const tooltip = new FakeElement();
  const snapshot = new FakeElement("script");
  snapshot.textContent = JSON.stringify({ nodes: [{ id: 1 }], edges: [] });
  const ids = { "arbor-diagram": diagram, "arbor-tooltip": tooltip, "arbor-canvas": new FakeElement(), "arbor-data": snapshot };

  let start;
  globalThis.Element = FakeElement;
  globalThis.window = { addEventListener() {} };
  globalThis.requestAnimationFrame = () => 0; // the diagram itself is not drawn
  globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
  globalThis.document = {
    readyState: "loading",
    getElementById: (id) => ids[id] ?? null,
    createElement: (tag) => new FakeElement(tag),
    addEventListener: (type, listener) => {
      if (type === "DOMContentLoaded") start = listener;
    },
  };

  await import(path.resolve(__dirname, "..", "arbor-interactions.js"));
  await start();

  const payload = '<img src=x onerror="alert(1)">';
  const node = new FakeElement();
  node.dataset = { title: payload, verse: "matthew 3:13", description: "a < b" };
  node.closest = () => node;

  mock.timers.enable({ apis: ["setTimeout"] });
  diagram.listeners.mouseenter({ target: node, clientX: 0, clientY: 0 });
  mock.timers.tick(300);

  assert.equal(tooltip.hidden, false);
  assert.deepEqual(
    tooltip.children.map((line) => [line.tagName, line.textContent]),
    [["strong", payload], ["em", "Matthew 3:13"], ["span", "a < b"]],
  );
});

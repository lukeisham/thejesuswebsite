// Smoke test of admin/assets/js/admin-evidence-glance.js against a fake DOM.

const { test, before } = require("node:test");
const assert = require("node:assert/strict");

class FakeElement {
  children = [];
  className = "";
  textContent = "";
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
}

const text = (node) => [node.textContent, ...node.children.map(text)].join("|");
const defined = new Map();
globalThis.HTMLElement = FakeElement;
globalThis.document = { createElement: () => new FakeElement() };
globalThis.customElements = { define: (name, type) => defined.set(name, type) };

let Glance;
before(async () => {
  await import("../assets/js/admin-evidence-glance.js");
  Glance = defined.get("evidence-glance");
});

test("the strip lists a missing alt text and a missing pin", () => {
  const facts = { category: "places", era: "Life", verse: "John 3:16", image: "a.avif", alt: "", pinned: false, sources: 1 };
  const glance = new Glance();
  glance.show(() => facts, { addEventListener() {} });
  assert.match(text(glance), /alt text, map pin/);

  Object.assign(facts, { alt: "A lake", pinned: null });
  glance.update();
  assert.match(text(glance), /Not used/);
  assert.match(text(glance), /Nothing/);
});

// Smoke test of admin/assets/js/admin-event-group-field.js against a fake DOM.

const { test, before } = require("node:test");
const assert = require("node:assert/strict");

class FakeElement {
  children = [];
  style = {};
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  addEventListener() {}
}

const defined = new Map();
globalThis.HTMLElement = FakeElement;
globalThis.document = { createElement: () => new FakeElement() };
globalThis.customElements = { define: (name, type) => defined.set(name, type) };

let Field;
before(async () => {
  await import("../assets/js/admin-event-group-field.js");
  Field = defined.get("event-group-field");
});

test("an events record keeps its subcategory, and the card shows", () => {
  const field = new Field();
  field.show("in-the-shadow", { value: "events", addEventListener() {} });
  assert.equal(field.value, "in-the-shadow");
  assert.equal(field.hidden, false);
});

test("the card hides for another category, and no choice is null", () => {
  const field = new Field();
  field.show(null, { value: "miracles", addEventListener() {} });
  assert.equal(field.value, null);
  assert.equal(field.hidden, true);
});

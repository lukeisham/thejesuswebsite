// Smoke test of admin/assets/js/admin-evidence-category-field.js against a fake DOM.

const { test, before } = require("node:test");
const assert = require("node:assert/strict");

class FakeElement {
  children = [];
  listeners = [];
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  addEventListener(type, listener) {
    this.listeners.push(listener);
  }
  dispatchEvent() {
    for (const listener of this.listeners) listener();
  }
  closest() {
    return null;
  }
}

const all = (node) => [node, ...node.children.flatMap(all)];
const defined = new Map();
globalThis.HTMLElement = FakeElement;
globalThis.document = { createElement: () => new FakeElement() };
globalThis.customElements = { define: (name, type) => defined.set(name, type) };

let Field;
before(async () => {
  await import("../assets/js/admin-evidence-category-field.js");
  Field = defined.get("evidence-category-field");
});

function shown() {
  const select = new FakeElement();
  select.options = [{ value: "", textContent: "None" }, { value: "places", textContent: "Places" }];
  select.value = "";
  const field = new Field();
  field.show(select);
  return { select, radios: all(field).filter((node) => node.type === "radio") };
}

test("a choice sets the select and fires its change event", () => {
  const { select, radios } = shown();
  let changes = 0;
  select.addEventListener("change", () => changes++);
  radios[1].dispatchEvent();
  assert.equal(select.value, "places");
  assert.equal(changes, 1);
});

test("a change of the select moves the checked button", () => {
  const { select, radios } = shown();
  select.value = "places";
  select.dispatchEvent();
  assert.deepEqual(radios.map((radio) => radio.checked), [false, true]);
});

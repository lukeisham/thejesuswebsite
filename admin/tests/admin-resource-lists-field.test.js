// Smoke test of admin/assets/js/admin-resource-lists-field.js against a fake DOM.

const { test, describe, before } = require("node:test");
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
  await import("../assets/js/admin-resource-lists-field.js");
  Field = defined.get("resource-lists-field");
});

describe("admin-resource-lists-field", () => {
  test("defines the element", () => {
    assert.equal(typeof Field, "function");
  });

  test("the given lists are ticked", () => {
    const field = new Field();
    field.show(["miracles", "ot-verses"]);
    assert.deepEqual(field.selectedKeys, ["ot-verses", "miracles"]);
  });

  test("manuscripts and places are not offered; the other lists still are", () => {
    const field = new Field();
    field.show(["manuscripts", "places", "miracles"]);
    assert.deepEqual(field.selectedKeys, ["miracles"]);

    const others = [
      "sermons-and-sayings", "parables", "objects", "people",
      "ot-verses", "ot-predictions", "world-events", "miracles", "events",
      "apologetics", "sources",
    ];
    field.show(others);
    assert.deepEqual(field.selectedKeys, others);
  });

  test("the People group keeps the record's value, and none is null", () => {
    const field = new Field();
    field.show(["people"], "healed");
    assert.equal(field.peopleGroup, "healed");
    field.show();
    assert.equal(field.peopleGroup, null);
  });

  test("no list is ticked for a new record", () => {
    const field = new Field();
    field.show();
    assert.deepEqual(field.selectedKeys, []);
  });
});

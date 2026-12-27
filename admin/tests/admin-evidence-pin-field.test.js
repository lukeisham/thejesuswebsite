// Smoke test of admin/assets/js/admin-evidence-pin-field.js against a fake DOM.

const { test, before } = require("node:test");
const assert = require("node:assert/strict");

class FakeElement {
  children = [];
  style = {};
  listeners = {};
  textContent = "";
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }
  setAttribute() {}
}

const find = (node, match) =>
  match(node) ? node : node.children.map((child) => find(child, match)).find(Boolean);
const byId = (field, id) => find(field, (node) => node.id === id);

const defined = new Map();
const calls = [];
globalThis.HTMLElement = FakeElement;
globalThis.document = { createElement: () => new FakeElement() };
globalThis.window = { addEventListener() {}, showToast() {} };
globalThis.customElements = { define: (name, type) => defined.set(name, type) };

const pin = { evidence_id: 5, lat: 0, lng: 35.5, map_keys: "galilee" };
globalThis.Admin = {
  api: {
    get: async () => ({
      pin,
      maps: [{ map_key: "galilee", map_name: "Galilee" }],
      pinnable_categories: ["places"],
    }),
    put: async (url, body) => {
      calls.push({ url, body });
      return pin;
    },
  },
};

let Field;
before(async () => {
  await import("../assets/js/admin-evidence-pin-field.js");
  Field = defined.get("map-pin-field");
});

async function shown(category = "places") {
  const field = new Field();
  const control = new FakeElement();
  control.value = category;
  await field.show("5", control);
  return { field, control };
}

test("a save sends the stored pin back, with 0 kept as a coordinate", async () => {
  const { field } = await shown();
  field.listeners.input();
  assert.equal(field.dirty, true);
  assert.equal(await field.save(), true);
  assert.equal(field.dirty, false);
  assert.equal(field.pinned, true);
  assert.deepEqual(calls.at(-1), {
    url: "/maps/places/5",
    body: { lat: 0, lng: 35.5, map_keys: ["galilee"] },
  });
});

test("a blank latitude is refused and nothing is sent", async () => {
  const { field } = await shown();
  const sent = calls.length;
  byId(field, "pin-latitude").value = " ";
  assert.equal(await field.save(), false);
  assert.equal(calls.length, sent);
  assert.ok(find(field, (node) => node.textContent === "Latitude and longitude must both be numbers."));
});

test("the card shows only for a category that can have a pin", async () => {
  const { field, control } = await shown("parables");
  assert.equal(field.hidden, true);
  control.value = "places";
  control.listeners.change();
  assert.equal(field.hidden, false);
});

// Smoke test of admin/assets/js/admin-mmdd-field.js against a fake DOM.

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
  remove() {}
}

const find = (node, match) =>
  match(node) ? node : node.children.map((child) => find(child, match)).find(Boolean);

const defined = new Map();
const calls = [];
const toasts = [];
globalThis.HTMLElement = FakeElement;
globalThis.document = { createElement: () => new FakeElement() };
globalThis.window = { addEventListener() {}, showToast: (message, type) => toasts.push(type) };
globalThis.customElements = { define: (name, type) => defined.set(name, type) };

const stored = {
  nodes: [{ subfield: "miracles", x: 0, y: -4, z: 7 }],
  parents: [{ evidence_id: 3, relationship_type: "leads_to", title: "Parent" }],
  children: [],
  subfields: ["miracles"],
};
globalThis.Admin = {
  api: {
    get: async () => stored,
    put: async (url, body) => {
      calls.push({ url, body });
      return stored;
    },
  },
};

let Field;
before(async () => {
  await import("../assets/js/admin-mmdd-field.js");
  Field = defined.get("mmdd-field");
});

test("a save sends the stored rows back, with 0 kept as a coordinate", async () => {
  const field = new Field();
  await field.show("5");
  assert.equal(field.dirty, false);
  field.listeners.input();
  assert.equal(field.dirty, true);
  assert.equal(await field.save(), true);
  assert.equal(field.dirty, false);
  assert.deepEqual(calls.at(-1), {
    url: "/mmdd/5",
    body: {
      nodes: [{ subfield: "miracles", x: 0, y: -4, z: 7 }],
      parents: [{ evidence_id: 3, relationship_type: "leads_to" }],
      children: [],
    },
  });
});

test("a blank coordinate is sent as null, not 0, so that the server refuses it", async () => {
  const field = new Field();
  await field.show(5);
  find(field, (node) => node.placeholder === "x").value = "";
  assert.equal(field.value.nodes[0].x, null);
});

test("a failed load shows an error and no rows to edit", async () => {
  const get = Admin.api.get;
  Admin.api.get = async () => {
    throw new Error("offline");
  };
  const field = new Field();
  await field.show(5);
  Admin.api.get = get;
  assert.ok(find(field, (node) => node.textContent.includes("offline")));
  assert.equal(find(field, (node) => node.textContent === "Add position"), undefined);
});

test("a refused save answers false and says why", async () => {
  const put = Admin.api.put;
  Admin.api.put = async () => {
    throw new Error("offline");
  };
  const field = new Field();
  await field.show(5);
  assert.equal(await field.save(), false);
  Admin.api.put = put;
  assert.equal(toasts.at(-1), "error");
});

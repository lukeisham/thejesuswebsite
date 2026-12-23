// Smoke test of admin/assets/js/admin-map-labels.js against a fake DOM.

const { test, before } = require("node:test");
const assert = require("node:assert/strict");

function fakeElement(tag) {
  return {
    tag,
    children: [],
    listeners: {},
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener(type, handler) { this.listeners[type] = handler; },
    all() { return this.children.flatMap((child) => [child, ...child.all()]); },
  };
}

const calls = [];
const toasts = [];
let failure = null;
globalThis.document = { createElement: fakeElement, getElementById: () => null };
globalThis.window = {
  showToast: (...args) => toasts.push(args),
  Admin: {
    api: {
      put: async (url, body) => {
        calls.push({ url, body });
        if (failure) throw new Error(failure);
        return { ...body, bible_name: body.bible_name || null, first_century_name: body.first_century_name || null };
      },
    },
  },
};

let page;
before(async () => {
  page = await import("../assets/js/admin-map-labels.js");
});

const label = (id, name, extra = {}) => ({
  id, popular_name: name, bible_name: null, first_century_name: null, modern_name: "Invented modern", pleiades_number: null,
  lat: 1, lng: 2, position_certainty: "sure", map_keys: "judea,galilee", ...extra,
});

function draw() {
  const main = fakeElement("main");
  page.renderMapLabels(main, [
    label(1, "Invented town"),
    label(2, "Invented hill", { bible_name: "Old name" }),
    label(3, "Invented lake", { bible_name: "Old name", modern_name: null }),
  ]);
  const find = (tag) => main.all().filter((node) => node.tag === tag);
  return {
    main,
    rows: () => find("tbody")[0].children,
    inputs: (row) => row.all().filter((node) => node.tag === "input"),
    button: (row) => row.all().find((node) => node.tag === "button"),
    count: () => find("p")[0].textContent,
    filter: find("input")[0],
  };
}

test("shows each label with five editable fields and counts those that lack a name", () => {
  const view = draw();
  assert.equal(view.rows().length, 3);
  assert.equal(view.inputs(view.rows()[0]).length, 5);
  assert.match(view.count(), /^3 labels\. 2 with no/);
  view.filter.checked = true;
  view.filter.listeners.change();
  assert.deepEqual(view.rows().map((row) => view.inputs(row)[0].value), ["Invented town", "Invented lake"]);
});

test("Save sends only the names and the Pleiades number, and a failure says why", async () => {
  const view = draw();
  const row = view.rows()[0];
  view.inputs(row)[1].value = "Bible name";
  view.inputs(row)[1].listeners.input();
  await view.button(row).listeners.click();
  assert.deepEqual(calls.at(-1), {
    url: "/map-labels/1",
    body: { popular_name: "Invented town", bible_name: "Bible name", first_century_name: "", modern_name: "Invented modern", pleiades_number: "" },
  });
  assert.match(view.count(), /1 with no/);

  failure = "Another map label already has that name.";
  await view.button(row).listeners.click();
  assert.deepEqual(toasts.at(-1), ["Invented town was not saved.", "error", { details: failure }]);
  assert.equal(view.button(row).disabled, false);
});

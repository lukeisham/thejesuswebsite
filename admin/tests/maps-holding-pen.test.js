// maps-holding-pen.test.js — the category and title filter of the unpinned list
// in admin/assets/js/admin-maps/maps-holding-pen.js, run against a small fake DOM.

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = fs.readFileSync(
  path.resolve(__dirname, "..", "assets", "js", "admin-maps", "maps-holding-pen.js"),
  "utf8",
);

const RECORDS = [
  { id: 1, title: "Andrew", gospel_category: "people" },
  { id: 2, title: "Capernaum", gospel_category: "places" },
  { id: 3, title: "Anna", gospel_category: "people" },
];

function fakeElement() {
  const el = {
    children: [], dataset: {}, style: {}, listeners: {}, value: "", textContent: "", className: "",
    classList: { add() {}, remove() {} },
    appendChild(child) { el.children.push(child); },
    addEventListener(type, handler) { el.listeners[type] = handler; },
  };
  Object.defineProperty(el, "innerHTML", { set() { el.children = []; } });
  return el;
}

describe("AdminMapsHoldingPen filter", () => {
  let Pen;
  let elements;
  let get;

  beforeEach(async () => {
    elements = Object.fromEntries(
      ["holding-pen-list", "holding-pen-category", "holding-pen-search", "holding-pen-count"].map((id) => [id, fakeElement()]),
    );
    get = async () => RECORDS;
    const sandbox = {
      window: {},
      document: { getElementById: (id) => elements[id] ?? null, createElement: fakeElement },
      console: { error() {} },
      Admin: { api: { get: (url) => get(url) } },
    };
    vm.runInNewContext(source, sandbox);
    Pen = sandbox.window.AdminMapsHoldingPen;
    Pen.init();
    await Pen.loadForMap(1);
  });

  const shownIds = () => elements["holding-pen-list"].children.map((chip) => chip.dataset.evidenceId);

  test("no filter shows every record and counts them", () => {
    assert.deepEqual(shownIds(), ["1", "2", "3"]);
    assert.equal(elements["holding-pen-count"].textContent, "3 of 3 unpinned");
  });

  test("a category and part of a title narrow the list", () => {
    elements["holding-pen-category"].value = "people";
    elements["holding-pen-category"].listeners.change();
    assert.deepEqual(shownIds(), ["1", "3"]);
    elements["holding-pen-search"].value = " ANN ";
    elements["holding-pen-search"].listeners.input();
    assert.deepEqual(shownIds(), ["3"]);
    assert.equal(elements["holding-pen-count"].textContent, "1 of 3 unpinned");
  });

  test("a filter with no match says so", () => {
    elements["holding-pen-search"].value = "zzz";
    elements["holding-pen-search"].listeners.input();
    assert.equal(elements["holding-pen-list"].children[0].textContent, "No unpinned record matches.");
  });

  test("a failed load shows the error and no count", async () => {
    get = async () => { throw new Error("offline"); };
    await Pen.loadForMap(1);
    assert.match(elements["holding-pen-list"].children[0].textContent, /offline/);
    assert.equal(elements["holding-pen-count"].textContent, "");
  });
});

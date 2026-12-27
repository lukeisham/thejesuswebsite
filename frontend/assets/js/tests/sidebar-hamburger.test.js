// sidebar_hamburger.js against a small fake DOM (TEST-8).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const MODULE = path.resolve(__dirname, "..", "sidebar_hamburger.js");

function element() {
  const classes = new Set();
  const listeners = {};
  return {
    classes,
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
    setAttribute() {},
    focus() {},
    addEventListener: (type, fn) => { listeners[type] = fn; },
    click: () => listeners.click(),
  };
}

describe("initHamburger on a wide screen", () => {
  test("opens the menu, and marks it closed only when the reader closes it", async () => {
    const sidebar = element();
    const toggle = element();
    globalThis.window = { matchMedia: () => ({ matches: false }) };
    globalThis.document = { getElementById: (id) => (id === "sidebar" ? sidebar : toggle), addEventListener() {} };

    (await import(MODULE)).initHamburger();
    assert.deepEqual([...sidebar.classes], ["sidebar--open"]);

    toggle.click();
    assert.deepEqual([...sidebar.classes], ["sidebar--closed"]);

    toggle.click();
    assert.deepEqual([...sidebar.classes], ["sidebar--open"]);
  });
});

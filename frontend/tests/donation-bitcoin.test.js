import { test } from "node:test";
import assert from "node:assert/strict";

function fakeElement(textContent = "") {
  return {
    textContent,
    childNodes: [],
    children: [],
    attributes: {},
    listeners: {},
    classes: [],
    classList: { add(name) { this.owner.classes.push(name); } },
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(type, handler) { this.listeners[type] = handler; },
    append(...nodes) { this.children.push(...nodes); },
  };
}
function fakeParagraph(textContent) {
  const element = fakeElement(textContent);
  element.classList.owner = element;
  return element;
}

const ADDRESS = `bc1q${"x".repeat(38)}`;
const copied = [];
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { clipboard: { writeText: async (text) => { copied.push(text); throw new Error("stop before the toast"); } } },
});
const { addCopyButtons } = await import("../assets/js/donation-bitcoin.js");

test("a paragraph with an address gets a button that copies that address", () => {
  globalThis.document = {
    createElement: () => fakeElement(),
    createElementNS: () => fakeElement(),
    body: fakeElement(),
    execCommand: () => {},
  };
  const paragraph = fakeParagraph(`Send BTC to ${ADDRESS}. Thank you.`);
  addCopyButtons([paragraph]);

  assert.deepEqual(paragraph.classes, ["donate-address"]);
  const button = paragraph.children.at(-1);
  assert.equal(button.attributes["aria-label"], "Copy bitcoin address");
  let asked;
  globalThis.navigator.clipboard.writeText = async (text) => { asked = text; return new Promise(() => {}); };
  button.listeners.click();
  assert.equal(asked, ADDRESS);
});

test("a paragraph with no address is left alone", () => {
  const paragraph = fakeParagraph("Donations are welcome.");
  addCopyButtons([paragraph]);
  assert.deepEqual(paragraph.children, []);
  assert.deepEqual(paragraph.classes, []);
});

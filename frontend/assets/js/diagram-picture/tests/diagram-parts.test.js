// The saved parts of a diagram: saved words win, and a failed read changes nothing.

import { test } from "node:test";
import assert from "node:assert/strict";
import { showSavedDiagram } from "../diagram-parts.js";

const node = (attributes = {}, textContent = "") => ({
  attributes,
  textContent,
  getAttribute: (name) => attributes[name] ?? null,
  setAttribute: (name, value) => (attributes[name] = value),
  hasAttribute: (name) => name in attributes,
  querySelector: () => null,
  replaceChildren(...children) {
    this.textContent = children.map((child) => child.textContent ?? child).join("");
  },
});

function answer(status, body) {
  globalThis.fetch = async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function page() {
  const element = node({ "data-key": "fixed-1" });
  const item = node({ "data-key": "fixed-1" }, "Page words");
  const svg = node({ "data-diagram-slug": "dating-diagram" });
  svg.querySelectorAll = (selector) => (selector === "[data-key]" ? [element] : []);
  svg.querySelector = (selector) => (selector.includes('"fixed-1"') ? element : null);
  globalThis.document = { createElement: () => node() };
  return { svg, element, item, key: { querySelectorAll: () => [item] }, status: node() };
}

test("a saved label replaces the page's words", async () => {
  const { svg, element, item, key, status } = page();
  answer(200, {
    records: [],
    texts: [],
    parts: [{ element_key: "fixed-1", shape: "drawn", label_title: "Saved.", label_text: "New words", highlight: null }],
  });
  await showSavedDiagram(svg, key, status);
  assert.equal(item.textContent, "Saved. New words");
  assert.equal(element.attributes["aria-label"], "Saved. New words");
  assert.ok(svg.hasAttribute("data-diagram-ready"));
});

test("a failed read keeps the page's words and says so", async () => {
  const { svg, item, key, status } = page();
  answer(500, { error: { message: "Invented failure" } });
  await showSavedDiagram(svg, key, status);
  assert.equal(item.textContent, "Page words");
  assert.equal(status.textContent, "Record links could not load.");
});

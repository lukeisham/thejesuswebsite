// Smoke tests for admin-ai-highlight.js against a small fake DOM (TEST-8).

const test = require("node:test");
const assert = require("node:assert/strict");

function element() {
  return {
    children: [], listeners: {}, textContent: "",
    append(...nodes) { this.children.push(...nodes); },
    addEventListener(type, listener) { this.listeners[type] = listener; },
    setAttribute(name, value) { if (name === "aria-pressed") this.pressed = value; },
  };
}

const all = (node) => [node, ...node.children.flatMap(all)];

test("each word marks the selection with its key, and the source ticks become ai_parts", async () => {
  global.document = { createElement: element };
  const { mountAiHighlight } = await import("../assets/js/admin-ai-highlight.js");
  const calls = [];
  const container = element();
  const control = mountAiHighlight(container, {
    parts: '{"sources":["search"]}',
    editor: () => ({ markAi: (use) => (calls.push(use), true), showAi() {}, aiUses: () => [], addSelectionListener() {} }),
  });
  const buttons = all(container).filter((node) => node.type === "button");
  buttons.forEach((node) => node.listeners.click());
  assert.deepEqual(calls, ["brainstorming", "search", "analysis", "generation", "spelling", null]);
  assert.equal(control.getParts(), '{"sources":["search"]}');
});

test("a word is pressed while the selection holds its use", async () => {
  global.document = { createElement: element };
  const { mountAiHighlight } = await import("../assets/js/admin-ai-highlight.js");
  let held = ["search"];
  let moved;
  const editor = { markAi: () => true, showAi() {}, aiUses: () => held, addSelectionListener: (listener) => { moved = listener; } };
  const container = element();
  mountAiHighlight(container, { editor: () => editor });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const words = () => all(container).filter((node) => node.type === "button" && node.pressed === "true").map((node) => node.textContent);
  assert.deepEqual(words(), ["Search"]);
  held = [];
  moved();
  assert.deepEqual(words(), []);
});

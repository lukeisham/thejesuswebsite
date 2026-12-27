// Smoke tests for admin-ai-highlight.js against a small fake DOM (TEST-8).

const test = require("node:test");
const assert = require("node:assert/strict");

function element() {
  return {
    children: [], listeners: {}, textContent: "",
    append(...nodes) { this.children.push(...nodes); },
    addEventListener(type, listener) { this.listeners[type] = listener; },
    setAttribute() {},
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
    editor: () => ({ markAi: (use) => (calls.push(use), true), showAi() {} }),
  });
  const buttons = all(container).filter((node) => node.type === "button");
  buttons.forEach((node) => node.listeners.click());
  assert.deepEqual(calls, ["brainstorming", "search", "analysis", "generation", "spelling", null]);
  assert.equal(control.getParts(), '{"sources":["search"]}');
});

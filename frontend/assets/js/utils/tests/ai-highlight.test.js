// Smoke tests for utils/ai-highlight.js against a small fake DOM (TEST-8).

const { test } = require("node:test");
const assert = require("node:assert/strict");

const MODULE = "../ai-highlight.js";

class Element {
  constructor() {
    this.attributes = {};
    this.children = [];
    this.listeners = {};
    this.className = "";
    const names = () => new Set(this.className.split(" ").filter(Boolean));
    this.classList = {
      toggle: (name, on) => {
        const set = names();
        if (on) set.add(name);
        else set.delete(name);
        this.className = [...set].join(" ");
      },
    };
  }
  getAttribute(name) { return this.attributes[name] ?? null; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  append(...nodes) { this.children.push(...nodes); }
  insertBefore(node) { this.children.push(node); }
  querySelector() { return null; }
}

function page(marks) {
  const root = new Element();
  const marked = marks.map((keys) => {
    const element = new Element();
    element.setAttribute("data-ai", keys);
    return element;
  });
  root.querySelectorAll = () => marked;
  global.document = { createElement: () => new Element() };
  return { root, marked };
}

const wordsOf = (root) => root.children[0].children.filter((child) => child.textContent && child.title);

test("aiAttribute writes only known keys", async () => {
  const { aiAttribute } = await import(MODULE);
  assert.equal(aiAttribute('search,"><script>', ["search"]), ' data-ai="search"');
  assert.equal(aiAttribute(null), "");
});

test("bolds declared and marked uses, and a click washes and then clears", async () => {
  const { renderAiLine } = await import(MODULE);
  const { root, marked } = page(["generation"]);
  renderAiLine(root, { uses: "search", parts: null });
  const words = wordsOf(root);
  assert.deepEqual(words.map((word) => word.className.includes("--used")), [false, true, false, true, false]);
  words[3].listeners.click();
  assert.equal(marked[0].className, "ai-wash ai-wash--generation");
  assert.equal(words[3].getAttribute("aria-pressed"), "true");
  words[3].listeners.click();
  assert.equal(marked[0].className, "");
});

test("spelling with no mark washes the writing, and no declaration draws nothing", async () => {
  const { renderAiLine } = await import(MODULE);
  const { root } = page([]);
  const body = new Element();
  renderAiLine(root, { uses: "spelling", proofread: [body] });
  wordsOf(root)[4].listeners.click();
  assert.equal(body.className, "ai-wash ai-wash--spelling");

  const empty = page([]);
  renderAiLine(empty.root, { uses: null });
  assert.equal(empty.root.children.length, 0);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { renderText } from "../assets/js/witness-text.js";

const nodes = new Map();
const node = () => ({
  children: [], hidden: false, textContent: "", innerHTML: "",
  append(child) { this.children.push(child); },
  replaceChildren(...children) { this.children = children; },
  querySelector(selector) { return this.innerHTML.includes(selector.slice(1)) ? {} : null; },
});
globalThis.document = {
  title: "",
  createElement: node,
  getElementById: (id) => nodes.get(id) ?? nodes.set(id, node()).get(id),
};

const record = { slug: "invented", title: "Invented", witness_type: "external", texts: [{ kind: "passage", highlighted: true }] };
const body = (marks) => JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "Words", marks }] }] });
const text = { kind: "passage", source_note: "A book", format_note: "I added breaks." };

test("the page states the source and formatting, and explains highlights only when there are some", () => {
  renderText(record, { ...text, body: body([{ type: "highlight" }]) });
  assert.equal(nodes.get("page-h1").textContent, "Invented: passage");
  assert.equal(nodes.get("text-source").textContent, "A book");
  assert.equal(nodes.get("text-format").textContent, "I added breaks.");
  assert.equal(nodes.get("crumb-list").textContent, "External Witnesses");
  assert.equal(nodes.get("highlight-note").hidden, false);
  assert.equal(nodes.get("record-links").children[0].textContent, "Back to the record");

  renderText(record, { ...text, body: body() });
  assert.equal(nodes.get("highlight-note").hidden, true);
});

// The page runs its load on import when `location` exists, so this imports a second copy.
test("a text that does not exist shows the not-found state", async () => {
  globalThis.location = { search: "?slug=invented&text=full", href: "http://localhost/" };
  globalThis.window = { location: globalThis.location, addEventListener() {} };
  const gone = { error: { code: "E-PERSIST-004", message: "gone" } };
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify(gone), { status: 404, headers: { "content-type": "application/json" } });
  };
  await import("../assets/js/witness-text.js?missing");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 2);
  assert.equal(nodes.get("empty-state").hidden, false);
  assert.equal(nodes.get("error-state").hidden, true);
});

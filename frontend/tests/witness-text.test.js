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

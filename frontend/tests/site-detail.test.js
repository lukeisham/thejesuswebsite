import { test } from "node:test";
import assert from "node:assert/strict";
import { siteFacts } from "../assets/js/site-detail.js";
import { creditParts } from "../assets/js/utils/picture-credit.js";

const texts = (facts, label) => facts.find((fact) => fact.label === label)?.items.map((item) => item.text);

test("the IAA number has its own line and is not repeated as a bare identifier", () => {
  const facts = siteFacts({ identifiers: [{ iaa_number: "1/0" }, { title: "Invented", iaa_number: "2/0" }] });
  assert.deepEqual(texts(facts, "IAA site number"), ["1/0", "2/0"]);
  assert.deepEqual(texts(facts, "Identifiers"), ["Invented"]);
});

test("the register numbers come before Pleiades, with the registered name and the website", () => {
  const facts = siteFacts({
    pleiades_number: "1",
    website_url: "https://www.example.org/dig",
    identifiers: [{ iaa_number: "0/0", iaa_location: "Invented Old City" }, { mega_jordan_number: "7" }],
  });
  assert.deepEqual(facts.map((fact) => fact.label), ["IAA site number", "MEGA-Jordan number", "Pleiades", "Website"]);
  assert.deepEqual(texts(facts, "IAA site number"), ["0/0 (Invented Old City)"]);
  assert.deepEqual(texts(facts, "Website"), ["example.org"]);
  assert.deepEqual(siteFacts({ website_url: "javascript:alert(1)" }), []);
});

test("a site with no identifiers has neither line", () => {
  assert.deepEqual(siteFacts({}), []);
});

test("a credit part that ends in an https address is a link", () => {
  assert.deepEqual(creditParts("Photo: A. Person · Source https://example.org/x"), [
    { text: "Photo: A. Person", href: null },
    { text: "Source", href: "https://example.org/x" },
  ]);
  assert.deepEqual(creditParts(null), []);
});

// A generated page carries the site's text, marked data-prerendered by
// api/services/page-generator.js. A failed read must leave the article shown.
test("a failed read keeps a pre-rendered site on screen", async () => {
  const events = [];
  const nodes = new Map();
  const fakeNode = (id) => {
    let hidden = false;
    return {
      get hidden() { return hidden; },
      set hidden(value) { hidden = value; events.push(`${id}:${value}`); },
      dataset: id === "site-content" ? { prerendered: "" } : {},
      textContent: "",
      classList: { add() {}, remove() {}, contains: () => false },
      setAttribute() {},
      appendChild: (child) => child,
      append() {},
      replaceChildren() {},
      addEventListener() {},
      querySelector: () => fakeNode("child"),
      querySelectorAll: () => [],
    };
  };
  const node = (id) => {
    if (!nodes.has(id)) nodes.set(id, fakeNode(id));
    return nodes.get(id);
  };
  const saved = {};
  for (const name of ["document", "window", "fetch", "requestAnimationFrame", "location"]) saved[name] = globalThis[name];
  let fetched;
  const readDone = new Promise((resolve) => { fetched = resolve; });
  globalThis.requestAnimationFrame = () => 0;
  globalThis.window = { location: { pathname: "/evidence/sites/sample", href: "https://example.test/evidence/sites/sample", origin: "https://example.test" } };
  globalThis.document = {
    readyState: "complete",
    body: fakeNode("body"),
    head: fakeNode("head"),
    getElementById: node,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => fakeNode("new"),
    createElementNS: () => fakeNode("new"),
    createTextNode: (text) => ({ textContent: text }),
  };
  globalThis.fetch = async () => {
    fetched();
    return { ok: false, status: 500, json: async () => ({ error: { code: "E-SERVER-001" } }) };
  };
  try {
    await import("../assets/js/site-detail.js?prerendered");
    await readDone;
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(!events.includes("site-content:true"), events.join(", "));
    assert.ok(!events.includes("error-state:false"), events.join(", "));
  } finally {
    Object.assign(globalThis, saved);
  }
});

test("a picture the generator drew keeps its copy when the script draws the site", async () => {
  const fakeNode = (id) => ({
    hidden: false,
    src: id === "site-picture" ? "/uploads/tel.avif" : "",
    dataset: id === "site-content" ? { prerendered: "" } : {},
    textContent: "",
    classList: { add() {}, remove() {}, contains: () => false },
    setAttribute() {},
    appendChild: (child) => child,
    append() {},
    replaceChildren() {},
    addEventListener() {},
    querySelector: () => fakeNode("child"),
    querySelectorAll: () => [],
  });
  const nodes = new Map();
  const node = (id) => {
    if (!nodes.has(id)) nodes.set(id, fakeNode(id));
    return nodes.get(id);
  };
  const saved = {};
  for (const name of ["document", "window", "fetch", "requestAnimationFrame", "location"]) saved[name] = globalThis[name];
  let fetched;
  const readDone = new Promise((resolve) => { fetched = resolve; });
  globalThis.requestAnimationFrame = () => 0;
  globalThis.window = { location: { pathname: "/evidence/sites/tel", href: "https://example.test/evidence/sites/tel", origin: "https://example.test" } };
  globalThis.document = {
    readyState: "complete",
    body: fakeNode("body"),
    head: fakeNode("head"),
    title: "",
    getElementById: node,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => fakeNode("new"),
    createElementNS: () => fakeNode("new"),
    createTextNode: (text) => ({ textContent: text }),
  };
  globalThis.fetch = async () => {
    fetched();
    return { ok: true, status: 200, json: async () => ({ slug: "tel", title: "Tel", image: "/uploads/tel.jpg", description: "Walls." }) };
  };
  try {
    await import("../assets/js/site-detail.js?prerendered-picture");
    await readDone;
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(node("site-picture").src, "/uploads/tel.avif");
    assert.equal(node("site-title").textContent, "Tel");
  } finally {
    Object.assign(globalThis, saved);
  }
});

// Smoke test of assets/js/places.js against a fake DOM.

import test from "node:test";
import assert from "node:assert/strict";

const element = (tag) => ({
  tag,
  children: [],
  textContent: "",
  append(...nodes) { this.children.push(...nodes); },
  appendChild(node) { this.children.push(node); return node; },
});

// No readyState: the module's page start then waits for an event that never fires.
globalThis.document = { createElement: element, readyState: "loading", addEventListener() {} };
const { buildPlaceRow, filterRows } = await import("../places.js");

const rows = [
  {
    resource_title: "Invented place",
    record_url: "/evidence/invented-place",
    primary_verse: "Luke 2:4",
    pleiades_number: "123",
    map_keys: "judea,galilee",
  },
  { resource_title: "Bare", record_url: "/evidence/bare", pleiades_number: null, map_keys: "" },
];

test("a place row links its record, verse, number and each map of its pin", () => {
  const [name, verse, number, maps] = buildPlaceRow(rows[0]).children;
  assert.equal(name.children[0].href, "/evidence/invented-place");
  assert.match(verse.children[0].href, /Luke/);
  assert.equal(number.children[0].href, "https://pleiades.stoa.org/places/123");
  assert.deepEqual(
    maps.children[0].children.map((item) => item.children[0].href),
    ["/evidence/maps/judea.html", "/evidence/maps/galilee.html"],
  );
});

test("a record with no verse, number or pin shows dashes", () => {
  const [, verse, number, maps] = buildPlaceRow(rows[1]).children;
  assert.deepEqual([verse.textContent, number.textContent, maps.textContent], ["—", "—", "—"]);
});

test("the filters combine map and Pleiades number", () => {
  const names = (options) => filterRows(rows, options).map((row) => row.resource_title);
  assert.equal(names().length, 2);
  assert.deepEqual(names({ mapKey: "judea" }), ["Invented place"]);
  assert.deepEqual(names({ pleiades: "without" }), ["Bare"]);
  assert.deepEqual(names({ mapKey: "galilee", pleiades: "without" }), []);
});

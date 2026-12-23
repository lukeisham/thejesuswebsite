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
const { buildPlaceRow, filterRows, mergeRows } = await import("../places.js");

const rows = mergeRows(
  [{
    resource_title: "Invented place",
    record_url: "/evidence/invented-place",
    primary_verse: "Luke 2:4",
    pleiades_number: "123",
    map_keys: "judea,galilee",
  }],
  [{ popular_name: "Another name", pleiades_number: null, map_keys: "galilee" }],
);

test("places and labels merge into one list sorted by name", () => {
  assert.deepEqual(rows.map((row) => [row.name, row.kind]), [["Another name", "label"], ["Invented place", "place"]]);
});

test("a place row links its record, verse, number and each map of its pin", () => {
  const [name, type, verse, number, maps] = buildPlaceRow(rows[1]).children;
  assert.equal(name.children[0].href, "/evidence/invented-place");
  assert.equal(type.textContent, "Place");
  assert.match(verse.children[0].href, /Luke/);
  assert.equal(number.children[0].href, "https://pleiades.stoa.org/places/123");
  assert.deepEqual(
    maps.children[0].children.map((item) => item.children[0].href),
    ["/evidence/maps/judea.html", "/evidence/maps/galilee.html"],
  );
});

test("a label row has no record link, verse or number", () => {
  const [name, type, verse, number] = buildPlaceRow(rows[0]).children;
  assert.deepEqual(
    [name.textContent, type.textContent, verse.textContent, number.textContent],
    ["Another name", "Map label", "—", "—"],
  );
});

test("the filters combine kind, map and Pleiades number", () => {
  const names = (options) => filterRows(rows, options).map((row) => row.name);
  assert.equal(names().length, 2);
  assert.deepEqual(names({ kind: "label" }), ["Another name"]);
  assert.deepEqual(names({ mapKey: "judea" }), ["Invented place"]);
  assert.deepEqual(names({ mapKey: "galilee", pleiades: "without" }), ["Another name"]);
  assert.deepEqual(names({ kind: "label", pleiades: "with" }), []);
});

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
const { buildPlaceRow } = await import("../places.js");

test("a place row links its record, its verse and each map of its pin", () => {
  const [name, verse, maps] = buildPlaceRow({
    resource_title: "Invented place",
    record_url: "/evidence/invented-place",
    primary_verse: "Luke 2:4",
    map_keys: "judea,galilee",
  }).children;
  assert.equal(name.children[0].href, "/evidence/invented-place");
  assert.equal(verse.children[0].textContent, "Luke 2:4");
  assert.match(verse.children[0].href, /Luke/);
  assert.deepEqual(
    maps.children[0].children.map((item) => item.children[0].href),
    ["/evidence/maps/judea.html", "/evidence/maps/galilee.html"],
  );
});

test("a record with no verse and no pin shows dashes", () => {
  const [, verse, maps] = buildPlaceRow({ resource_title: "Bare", record_url: "/evidence/bare", map_keys: "" }).children;
  assert.deepEqual([verse.textContent, maps.textContent], ["—", "—"]);
});

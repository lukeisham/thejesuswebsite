import { test } from "node:test";
import assert from "node:assert/strict";
import { witnessLinks } from "../assets/js/witness-links.js";

const titles = (links) => links.map((link) => link.title);
const record = { slug: "invented", title: "Invented" };

test("a witness with nothing to link has no button", () => {
  assert.deepEqual(witnessLinks(record), []);
});

test("hosted texts link to the text page, and a hosted full work beats the outside one", () => {
  const links = witnessLinks({
    ...record,
    texts: [{ kind: "passage", highlighted: true }, { kind: "full", highlighted: false }],
    source_url: "https://www.example.org/work",
    original_url: "https://example.net/ms",
    original_holder: "A library",
  });
  assert.deepEqual(titles(links), ["Read this passage", "Read the full work", "See the earliest copy"]);
  assert.equal(links[0].href, "/resources/witness-text.html?slug=invented&text=passage");
  assert.equal(links[0].note, "On this site · key quotes marked");
  assert.equal(links[1].note, "On this site");
  assert.equal(links[2].note, "A library ↗");
});

test("without a hosted full work the address names its site, and an original says so", () => {
  const links = witnessLinks({ ...record, source_url: "https://www.example.org/work", original_url: "https://example.net/x", original_kind: "original" });
  assert.deepEqual(titles(links), ["Read the full work", "See the original"]);
  assert.equal(links[0].note, "example.org ↗");
});

test("the text in view leads back to the record, and an unsafe address gives no button", () => {
  const links = witnessLinks({ ...record, texts: [{ kind: "passage" }], source_url: "javascript:alert(1)" }, "passage");
  assert.deepEqual(links, [{ title: "Back to the record", note: "Invented", href: "/resources/witnesses/invented" }]);
});

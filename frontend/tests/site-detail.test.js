import { test } from "node:test";
import assert from "node:assert/strict";
import { creditParts, siteFacts } from "../assets/js/site-detail.js";

const texts = (facts, label) => facts.find((fact) => fact.label === label)?.items.map((item) => item.text);

test("the IAA number has its own line and is not repeated as a bare identifier", () => {
  const facts = siteFacts({ identifiers: [{ iaa_number: "1/0" }, { title: "Invented", iaa_number: "2/0" }] });
  assert.deepEqual(texts(facts, "IAA site number"), ["1/0", "2/0"]);
  assert.deepEqual(texts(facts, "Identifiers"), ["Invented"]);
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

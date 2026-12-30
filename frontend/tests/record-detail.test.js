import { test } from "node:test";
import assert from "node:assert/strict";
import { recordFacts } from "../assets/js/record-detail.js";

const labels = (facts) => facts.map((fact) => fact.label);

test("only the filled facts have a row, in page order", () => {
  const facts = recordFacts({ date_label: "c. AD 96", author: "Nobody", source_url: "https://www.example.org/text" });
  assert.deepEqual(labels(facts), ["Author", "Date", "Text online"]);
  assert.equal(facts[2].items[0].text, "example.org");
});

test("an unsafe address is not linked", () => {
  assert.deepEqual(recordFacts({ source_url: "javascript:alert(1)" }), []);
});

test("a book shows its identifier and an event its location", () => {
  const numbers = [{ text: "ISBN 9783161484100", href: null }];
  assert.deepEqual(labels(recordFacts({ author: "Nobody", numbers })), ["Author", "Unique identifier"]);
  assert.deepEqual(labels(recordFacts({ location: "Rome" })), ["Location"]);
});

test("a witness has no Text online fact, because a button carries that address", () => {
  assert.deepEqual(recordFacts({ witness_type: "external", source_url: "https://example.org/text" }), []);
});

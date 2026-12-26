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

test("a book shows its ISBN and an event its location", () => {
  assert.deepEqual(labels(recordFacts({ author: "Nobody", isbn: "9783161484100" })), ["Author", "ISBN"]);
  assert.deepEqual(labels(recordFacts({ location: "Rome" })), ["Location"]);
});

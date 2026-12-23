import { test } from "node:test";
import assert from "node:assert/strict";
import { witnessFacts } from "../assets/js/witness-detail.js";

const labels = (facts) => facts.map((fact) => fact.label);

test("only the filled facts have a row, in page order", () => {
  const facts = witnessFacts({ date_label: "c. AD 96", author: "Nobody", source_url: "https://www.example.org/text" });
  assert.deepEqual(labels(facts), ["Author", "Date", "Text online"]);
  assert.equal(facts[2].items[0].text, "example.org");
});

test("an unsafe address is not linked", () => {
  assert.deepEqual(witnessFacts({ source_url: "javascript:alert(1)" }), []);
});

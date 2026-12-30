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

test("the read more link is named for its encyclopedia and opens a new tab", () => {
  const more = (encyclopedia_url) => recordFacts({ date_label: "AD 1", encyclopedia_url });
  const [date, link] = more("https://www.britannica.com/topic/Nobody");
  assert.deepEqual([date.label, link.label], ["Date", "Read more"]);
  assert.deepEqual(link.items[0], { text: "Encyclopaedia Britannica", href: "https://www.britannica.com/topic/Nobody", newTab: true });
  assert.equal(more("https://www.encyclopedia.com/history/nobody")[1].items[0].text, "Encyclopedia.com");
  assert.equal(more("https://en.wikipedia.org/wiki/Nobody")[1].items[0].text, "Wikipedia");
  assert.equal(more("https://notwikipedia.org/a")[1].items[0].text, "notwikipedia.org");
  assert.deepEqual(labels(more(null)), ["Date"]);
});

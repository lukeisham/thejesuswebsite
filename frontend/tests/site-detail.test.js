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

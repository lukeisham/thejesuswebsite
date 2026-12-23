// Smoke tests for assets/js/named-in-gospels.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { namedPeople } from "../assets/js/named-in-gospels.js";

const person = (resource_title, primary_verse, resource_url = "/evidence/invented") => ({
  item_type: "item",
  resource_title,
  primary_verse,
  resource_url,
});

test("named Gospel people are grouped by Gospel in Bible order", () => {
  const page = namedPeople([person("Invented <Luke>", "Luke 1:1"), person("Invented Mark", "Mark 1:1")]);
  assert.deepEqual([...page.matchAll(/<h3>(\w+)<\/h3>/g)].map((m) => m[1]), ["Mark", "Luke"]);
  assert.match(page, /<a href="\/evidence\/invented">Invented &lt;Luke&gt;<\/a>/);
});

test("unnamed people, Acts-only people and non-contemporaries are left out", () => {
  assert.equal(
    namedPeople([
      person("Unnamed invented man", "Mark 1:1"),
      person("Invented Acts", "Acts 1:1"),
      person("The Logos", "John 1:1-2", "/evidence/the-logos"),
      person("Invented elder", "Matthew 23:35", "/evidence/zechariah-son-of-barachiah"),
    ]),
    "",
  );
});

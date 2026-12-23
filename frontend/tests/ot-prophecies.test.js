// Smoke tests for assets/js/ot-prophecies.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { prophecyTable } from "../assets/js/ot-prophecies.js";

const row = {
  id: 1,
  item_type: "item",
  resource_title: "Invented title",
  resource_url: "/evidence/invented",
  resource_description: "Invented <fact>",
  primary_verse: "Micah 1:1",
  secondary_verse: "Mark 1:1",
};

test("the escaped information links to the record, beside both verses", () => {
  const table = prophecyTable([row]);
  assert.match(table, /<a href="\/evidence\/invented">Invented &lt;fact&gt;<\/a>/);
  assert.match(table, /Micah\+1:1\/"[^>]*>Micah 1:1<\/a>/);
  assert.match(table, /Mark\+1:1\/"[^>]*>Mark 1:1<\/a>/);
  assert.ok(!table.includes("Invented title"));
});

test("a row with no description shows its title and warns", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  assert.match(prophecyTable([{ ...row, resource_description: null }]), />Invented title<\/a>/);
  assert.equal(warn.mock.callCount(), 1);
});

test("an empty list gives no table", () => {
  assert.equal(prophecyTable([]), "");
});

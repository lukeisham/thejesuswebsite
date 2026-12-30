// Record card tests — node:test + node:assert.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

let recordCardHTML;

before(async () => {
  const moduleUrl = pathToFileURL(path.join(__dirname, "..", "timeline-card.js"));
  ({ recordCardHTML } = await import(moduleUrl.href));
});

describe("recordCardHTML", () => {
  test("shows title, location, category and verse, one line each", () => {
    const card = recordCardHTML({ title: "Feeding", location: "Bethsaida", category: "miracles", verse: "luke 9:10" });
    assert.equal(card, '<strong>Feeding</strong><br>Bethsaida<br><span class="badge">miracles</span><br><em>Luke 9:10</em>');
  });

  test("leaves out empty fields and escapes text", () => {
    assert.equal(recordCardHTML({ title: "<b>", location: "" }), "<strong>&lt;b&gt;</strong>");
  });
});

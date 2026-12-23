import { test } from "node:test";
import assert from "node:assert/strict";
import { siteRowHTML } from "../assets/js/resources.js";

test("a site row links to the site page, shows its picture and escapes text", () => {
  const row = siteRowHTML({
    resource_title: "<Invented>",
    resource_url: "/evidence/sites/invented",
    resource_description: "Tel Invented",
    thumbnail: "/assets/images/invented.webp",
  });
  assert.match(row, /class="news-blog-row" href="\/evidence\/sites\/invented"/);
  assert.match(row, /src="\/assets\/images\/invented\.webp"/);
  assert.match(row, /&lt;Invented&gt;/);
});

test("a site with no picture gets the empty box", () => {
  assert.match(siteRowHTML({ resource_title: "A", resource_url: "/evidence/sites/a" }), /thumb--empty/);
});

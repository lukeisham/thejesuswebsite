import { test } from "node:test";
import assert from "node:assert/strict";
import { filterSites, siteItemHTML } from "../assets/js/sites.js";

const site = {
  slug: "invented",
  title: "<Invented>",
  location: "Tel Invented",
  country: "Israel",
  periods: "iron-age,early-roman",
  find_types: "manuscripts",
  pleiades_number: "123",
  identifiers: [{ iaa_number: "0/0", external_url: "javascript:alert(1)" }],
};

test("a site row shows the location and numbers, and escapes text", () => {
  const row = siteItemHTML(site, 1);
  assert.match(row, /&lt;Invented&gt;/);
  assert.match(row, /Tel Invented, Israel · Iron Age, Early Roman · Manuscripts/);
  assert.match(row, /<span>IAA site 0\/0<\/span>/);
  assert.match(row, /pleiades\.stoa\.org\/places\/123/);
  assert.doesNotMatch(row, /javascript:/);
});

test("the IAA number is before the Pleiades number, and the website is last", () => {
  const row = siteItemHTML({ ...site, website_url: "https://example.org/dig" }, 1);
  assert.match(row, /IAA site 0\/0[\s\S]*Pleiades 123[\s\S]*href="https:\/\/example\.org\/dig"[^>]*>Website/);
  assert.doesNotMatch(siteItemHTML({ ...site, website_url: "javascript:alert(1)" }, 1), /Website/);
});

test("every chosen filter must match", () => {
  assert.equal(filterSites([site], { country: "Israel", period: "iron-age", find: "manuscripts" }).length, 1);
  assert.equal(filterSites([site], { country: "Israel", find: "buildings" }).length, 0);
  assert.equal(filterSites([site]).length, 1);
});

test("a site with a picture has a thumbnail that links to its page", () => {
  const row = siteItemHTML({ ...site, image: "/full.jpg", image_thumb_path: "/small.jpg" }, 1);
  assert.match(row, /<a href="\/evidence\/sites\/invented"[^>]*>?\s*><img class="card-thumbnail" src="\/small.jpg"/);
  assert.doesNotMatch(siteItemHTML(site, 1), /<img/);
});

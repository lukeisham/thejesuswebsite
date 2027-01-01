import { test } from "node:test";
import assert from "node:assert/strict";
import { ancestorsFor, keepTrailInNewTab } from "../assets/js/breadcrumb-trail.js";

const origin = "https://example.test";
const home = { label: "Home", href: "/" };
const trails = {
  "/essays/an-essay": { label: "An essay", ancestors: [home, { label: "Context", href: "/essays/" }] },
};
const visit = {
  pathname: "/essays/another-essay",
  origin,
  referrer: `${origin}/essays/an-essay?q=1`,
  navigation: "navigate",
  fromMenu: false,
  trails,
};

test("a link from another page carries that page's trail", () => {
  assert.deepEqual(ancestorsFor(visit), [
    home,
    { label: "Context", href: "/essays/" },
    { label: "An essay", href: "/essays/an-essay?q=1" },
  ]);
});

test("a link from another section carries nothing over", () => {
  assert.equal(ancestorsFor({ ...visit, pathname: "/resources/manuscripts.html" }), null);
});

test("diagrams, maps, timeline and search are sections apart from evidence", () => {
  const carried = (from, to) => ancestorsFor({
    ...visit, pathname: to, referrer: `${origin}${from}`,
    trails: { [from]: { label: "From", ancestors: [home] } },
  }) !== null;
  assert.ok(carried("/evidence/birth-diagram.html", "/evidence/arbor.html"));
  assert.ok(carried("/evidence/maps/", "/evidence/maps/galilee.html"));
  for (const from of ["/evidence/dating-diagram.html", "/evidence/maps/galilee.html", "/evidence/timeline/", "/evidence/search.html"]) {
    assert.equal(carried(from, "/evidence/the-logos"), false, from);
  }
});

test("two crumbs never open the same page", () => {
  const section = { label: "Essays", href: "/essays/an-essay" };
  const doubled = { "/essays/an-essay": { label: "An essay", ancestors: [home, section] } };
  assert.deepEqual(ancestorsFor({ ...visit, referrer: `${origin}/essays/an-essay`, trails: doubled }), [home, section]);
});

test("a page already in the trail cuts the trail there", () => {
  assert.deepEqual(ancestorsFor({ ...visit, pathname: "/essays/" }), [home]);
});

test("a menu click, a direct visit and another site keep the default", () => {
  assert.equal(ancestorsFor({ ...visit, fromMenu: true }), null);
  assert.equal(ancestorsFor({ ...visit, referrer: "" }), null);
  assert.equal(ancestorsFor({ ...visit, referrer: "https://other.test/essays/an-essay" }), null);
});

test("Back shows the trail that the page had before", () => {
  const adopted = [home, { label: "Search", href: "/search" }];
  const saved = { [visit.pathname]: { label: "A record", ancestors: adopted, adopted } };
  assert.deepEqual(ancestorsFor({ ...visit, navigation: "back_forward", trails: saved }), adopted);
});

test("a reload goes back to the default, even with a saved trail", () => {
  const adopted = [home, { label: "Search", href: "/search" }];
  const saved = { [visit.pathname]: { label: "A record", ancestors: adopted, adopted } };
  assert.equal(ancestorsFor({ ...visit, navigation: "reload", trails: saved }), null);
});

test("a long path keeps Home and the latest pages", () => {
  const ancestors = [home, ..."abcdefg".split("").map((name) => ({ label: name, href: `/${name}` }))];
  const long = { "/essays/an-essay": { label: "An essay", ancestors } };
  const result = ancestorsFor({ ...visit, trails: long });
  assert.equal(result.length, 6);
  assert.deepEqual(result[0], home);
  assert.equal(result.at(-1).label, "An essay");
});

test("only a new-tab link of this site is let keep the trail", () => {
  const own = { target: "_blank", origin, rel: "noopener noreferrer" };
  const other = { target: "_blank", origin: "https://other.test", rel: "noopener noreferrer" };
  keepTrailInNewTab(own, origin);
  keepTrailInNewTab(other, origin);
  assert.equal(own.rel, "opener");
  assert.equal(other.rel, "noopener noreferrer");
});

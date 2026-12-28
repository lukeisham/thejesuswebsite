// Run with: node --test frontend/assets/js/arbor/tests/arbor-subheadings.test.js
const { test } = require("node:test");
const assert = require("node:assert/strict");

test("the six People columns sit side by side, centred on the top card", async () => {
  const { subheadingColumns } = await import("../arbor-subheadings.js");
  const columns = subheadingColumns("the-sceptre-of-judah", 6515, 230);
  assert.equal(columns.length, 6);
  assert.deepEqual(columns[0], { text: "Family and birth", x: 5890, y: 370, width: 200 });
  const last = columns.at(-1);
  assert.equal((columns[0].x + last.x + last.width) / 2, 6615);
  assert.deepEqual(subheadingColumns("protoevangelium", 790, 230), []);
});

test("the People lanes take the same names, top lane first", async () => {
  const { laneNames } = await import("../arbor-subheadings.js");
  const names = laneNames("the-sceptre-of-judah");
  assert.equal(names.length, 6);
  assert.equal(names[0], "Family and birth");
  assert.deepEqual(laneNames("protoevangelium"), []);
});

test("the Events lanes are the nine event groups, in Robertson's order", async () => {
  const { laneNames } = await import("../arbor-subheadings.js");
  const names = laneNames("the-pre-incarnation");
  assert.equal(names.length, 9);
  assert.equal(names[0], "Birth and childhood");
  assert.equal(names[8], "Resurrection and ascension");
});

test("the Teaching lanes are parables, sermons, discourses and aphorisms", async () => {
  const { laneNames } = await import("../arbor-subheadings.js");
  assert.deepEqual(laneNames("sermon-nazareth-synagogue"), ["Parables", "Sermons", "Discourses", "Aphorisms"]);
});

test("the Miracles lanes run from healings to the ascension and Pentecost", async () => {
  const { laneNames } = await import("../arbor-subheadings.js");
  const names = laneNames("jesuss-own-resurrection");
  assert.equal(names.length, 5);
  assert.equal(names[0], "Healings");
  assert.equal(names[4], "Ascension and Pentecost");
});

test("the Places lanes run from lands and regions to houses and other spots", async () => {
  const { laneNames } = await import("../arbor-subheadings.js");
  const names = laneNames("jerusalem");
  assert.equal(names.length, 8);
  assert.equal(names[0], "Lands and regions");
  assert.equal(names[7], "Houses and other spots");
});

test("the Objects lanes run from clothing and cloth to outdoors and at sea", async () => {
  const { laneNames } = await import("../arbor-subheadings.js");
  const names = laneNames("cross");
  assert.equal(names.length, 7);
  assert.equal(names[0], "Clothing and cloth");
  assert.equal(names[6], "Outdoors and at sea");
});

test("the Spiritual beings lanes are angels, Moses and Elijah, then Satan and unclean spirits", async () => {
  const { laneNames } = await import("../arbor-subheadings.js");
  assert.deepEqual(laneNames("angel-of-the-lord"), ["Angels", "Moses and Elijah", "Satan and unclean spirits"]);
});

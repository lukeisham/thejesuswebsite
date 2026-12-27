// Smoke test of the logic of admin/assets/js/admin-evidence-bulk.js.

const { test, before } = require("node:test");
const assert = require("node:assert/strict");

// The module imports the resource lists element, which needs these two.
globalThis.HTMLElement = class {};
globalThis.customElements = { define() {} };

let bulk;
before(async () => {
  bulk = await import("../assets/js/admin-evidence-bulk.js");
});

test("a gap filter finds only the records that lack the thing", () => {
  const records = [
    { id: 1, gospel_category: "places", has_pin: 0 },
    { id: 2, gospel_category: "places", has_pin: 1 },
    { id: 3, gospel_category: "parables", has_pin: 0 },
  ];
  const found = records.filter((record) => bulk.GAPS.pin.test(record, ["places"]));
  assert.deepEqual(found.map((record) => record.id), [1]);
});

test("nothing is saved before Apply, and only changed records are sent then", async () => {
  const posts = [];
  const puts = [];
  const post = async (body) => {
    posts.push(body);
    return body.dry_run
      ? { records: [{ id: 1, changes: { title: { from: "a", to: "b" } } }, { id: 2, changes: {} }] }
      : { saved: body.changes.map((change) => change.id) };
  };
  const request = bulk.parseImport('{"changes":[{"id":1},{"id":2}],"pins":[{"id":1,"lat":1,"lng":2}]}');

  const review = await bulk.preview(request, post);
  assert.deepEqual(posts.map((body) => body.dry_run), [true]);
  assert.equal(puts.length, 0);

  const done = await bulk.apply(review, post, async (path, body) => puts.push([path, body]));
  assert.deepEqual(posts.at(-1), { dry_run: false, changes: [{ id: 1 }] });
  assert.deepEqual(puts, [["/maps/places/1", { lat: 1, lng: 2 }]]);
  assert.deepEqual(done, { saved: 1, pinsSaved: 1, pinFailures: [] });
});

test("a setting of the era clears a period of another era", () => {
  const record = { id: 1, version_update: 4, timeline_period: "LifeBaptism" };
  assert.deepEqual(bulk.eraChange(record, "PassionWeek", [{ value: "PassionSunday" }]).set, { timeline_era: "PassionWeek", timeline_period: null });
  assert.deepEqual(bulk.eraChange(record, "Life", [{ value: "LifeBaptism" }]).set, { timeline_era: "Life" });
});

test("a file with no changes is refused", () => {
  assert.throws(() => bulk.parseImport("{}"), /changes/);
  assert.throws(() => bulk.parseImport("nope"), /not valid JSON/);
});

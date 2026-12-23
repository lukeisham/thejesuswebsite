const { test } = require("node:test");
const assert = require("node:assert/strict");
const { findSnapshot } = require("../lib/wayback-find");

const reply = (body, ok = true) => async () => ({ ok, status: ok ? 200 : 503, json: async () => body });

test("the newest capture becomes a copy address", async () => {
  const found = await findSnapshot("https://example.org/a", reply([["timestamp", "original"], ["20200101000000", "https://example.org/a"]]));
  assert.equal(found, "https://web.archive.org/web/20200101000000/https://example.org/a");
});

test("no capture gives null, and a failed lookup throws", async () => {
  assert.equal(await findSnapshot("https://example.org/a", reply([])), null);
  await assert.rejects(findSnapshot("https://example.org/a", reply([], false)), /503/);
});

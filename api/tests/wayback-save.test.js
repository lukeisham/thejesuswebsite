const { test } = require("node:test");
const assert = require("node:assert/strict");
const { saveSnapshot } = require("../lib/wayback-save");

const COPY = "https://web.archive.org/web/20200101000000/https://example.org/a";

const reply = (status, location) => async () => ({ status, headers: new Headers(location ? { location } : {}) });

test("the redirect address is the copy", async () => {
  assert.equal(await saveSnapshot("https://example.org/a", reply(302, COPY)), COPY);
});

test("a reply with no copy address throws with its status", async () => {
  await assert.rejects(saveSnapshot("https://example.org/a", reply(429)), { status: 429 });
});

// Smoke tests for services/edge-purge.js (TEST-2). fetch is replaced, so no
// request leaves the machine (TEST-4).

const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { purgePages } = require("../services/edge-purge");

const realFetch = global.fetch;
const URLS = ["https://thejesuswebsite.org/evidence/a"];
let calls;

function answer(body, status = 200) {
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: status < 300, status, json: async () => body };
  };
}

beforeEach(() => {
  calls = [];
  process.env.CLOUDFLARE_ZONE_ID = "test-zone";
  process.env.CLOUDFLARE_PURGE_TOKEN = "test-token";
});

afterEach(() => {
  global.fetch = realFetch;
  delete process.env.CLOUDFLARE_ZONE_ID;
  delete process.env.CLOUDFLARE_PURGE_TOKEN;
});

test("posts the addresses as files, with a timeout", async () => {
  answer({ success: true });
  assert.deepEqual(await purgePages(URLS), { ok: true });
  assert.equal(calls[0].url, "https://api.cloudflare.com/client/v4/zones/test-zone/purge_cache");
  assert.deepEqual(JSON.parse(calls[0].options.body), { files: URLS });
  assert.ok(calls[0].options.signal);
});

test("a missing value skips the call", async (t) => {
  t.mock.method(console, "warn", () => {});
  delete process.env.CLOUDFLARE_PURGE_TOKEN;
  answer({ success: true });
  assert.deepEqual(await purgePages(URLS), { ok: false });
  assert.equal(calls.length, 0);
});

test("a failed reply answers ok false and does not throw", async (t) => {
  t.mock.method(console, "error", () => {});
  answer({ success: false }, 403);
  assert.deepEqual(await purgePages(URLS), { ok: false });
});

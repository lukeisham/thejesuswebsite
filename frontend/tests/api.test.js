// api tests — smoke tests for the shared frontend fetch wrapper (TEST-2).
// Uses node:test + node:assert with a hand-built fake fetch (TEST-8). The module
// is a browser ES module, so it is loaded with dynamic import().
// request() is private and no exported helper passes custom headers, so the
// header merge is covered through its observable default: Content-Type is sent.

const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const load = () => import("../assets/js/api.js");
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("module loads and exports getEvidence", async () => {
  const { getEvidence } = await load();
  assert.equal(typeof getEvidence, "function");
});

test("sends the JSON Content-Type header and returns parsed data", async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ items: [1] }) };
  };
  const { getEvidence } = await load();

  const result = await getEvidence();

  assert.equal(calls[0].url, "/api/evidence");
  assert.equal(calls[0].init.headers["Content-Type"], "application/json");
  assert.deepEqual(result, { data: { items: [1] }, error: null });
});

test("returns the API error string for a non-ok response", async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 500,
    json: async () => ({ error: "boom" }),
  });
  const { getEvidence } = await load();

  const result = await getEvidence();

  assert.deepEqual(result, { data: null, error: "boom" });
});

test("getAboutDates returns the stamped dates on success", async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    return { ok: true, status: 200, json: async () => ({ created: "2026-01-01", edited: "2026-02-02" }) };
  };
  const { getAboutDates } = await load();

  const result = await getAboutDates();

  assert.equal(calls[0], "/assets/data/about-dates.json");
  assert.deepEqual(result, { data: { created: "2026-01-01", edited: "2026-02-02" }, error: null });
});

test("getAboutDates reports a missing file without throwing", async () => {
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
  const { getAboutDates } = await load();

  const result = await getAboutDates();

  assert.deepEqual(result, { data: null, error: "Request failed (404)" });
});

/** A fake list route that holds `total` rows and answers one page of them. */
function serveList(total, failingPage) {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    const query = new URL(url, "https://example.com").searchParams;
    const [page, limit] = [Number(query.get("page")), Number(query.get("limit"))];
    if (page === failingPage) return { ok: false, status: 500, json: async () => ({ error: "boom" }) };
    const rows = Array.from({ length: total }, (_, i) => i).slice((page - 1) * limit, page * limit);
    return { ok: true, status: 200, json: async () => ({ items: rows, total, page, limit, totalPages: Math.ceil(total / limit) }) };
  };
  return urls;
}

test("a whole-list helper joins every page in order and keeps its filter", async () => {
  const urls = serveList(250);
  const { getResources } = await load();

  const { data, error } = await getResources({ list_key: "people" });

  assert.equal(error, null);
  assert.deepEqual(data, Array.from({ length: 250 }, (_, i) => i));
  assert.equal(urls.length, 3);
  assert.ok(urls.every((url) => url.includes("list_key=people")));
});

test("a whole-list helper returns an empty list, and an error when one page fails", async () => {
  const { getSites } = await load();
  serveList(0);
  assert.deepEqual(await getSites(), { data: [], error: null });
  serveList(250, 2);
  assert.deepEqual(await getSites(), { data: null, error: "boom" });
});

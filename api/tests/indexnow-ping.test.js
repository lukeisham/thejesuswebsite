// Smoke test for api/scripts/indexnow-ping.js. It uses a hand-built fetch that
// records the request, so no request leaves the machine (TEST-4).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { sitemapEntries, changedUrls, ping, INDEXNOW_KEY, KEY_LOCATION, ENDPOINT } = require("../scripts/indexnow-ping");

/** A sitemap with one <url> per [loc, lastmod] pair. */
function sitemap(pairs) {
  const urls = pairs.map(([loc, lastmod]) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/** A fetch that records each call and answers with `status`. */
function recordingFetch(status) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return new Response("", { status });
  };
  return { calls, fetchImpl };
}

describe("indexnow-ping", () => {
  test("sitemapEntries reads each loc and its lastmod", () => {
    const entries = sitemapEntries(sitemap([["https://thejesuswebsite.org/", "2026-12-01"]]));
    assert.deepEqual([...entries], [["https://thejesuswebsite.org/", "2026-12-01"]]);
  });

  test("changedUrls lists this site's pages dated on or after the day of the last deploy", () => {
    const xml = sitemap([
      ["https://thejesuswebsite.org/", "2026-12-01"],
      ["https://thejesuswebsite.org/evidence/a", "2026-12-23"],
      ["https://thejesuswebsite.org/evidence/b", "2026-12-24"],
      ["https://example.test/elsewhere", "2026-12-24"],
    ]);
    assert.deepEqual(changedUrls(xml, "2026-12-23T22:43:10Z"), ["https://thejesuswebsite.org/evidence/a", "https://thejesuswebsite.org/evidence/b"]);
  });

  test("ping posts the host, key, key location and URL list", async () => {
    const { calls, fetchImpl } = recordingFetch(202);
    const failure = await ping(["https://thejesuswebsite.org/evidence/a"], fetchImpl);
    assert.equal(failure, null);
    assert.equal(calls[0].url, ENDPOINT);
    assert.deepEqual(JSON.parse(calls[0].options.body), {
      host: "thejesuswebsite.org",
      key: INDEXNOW_KEY,
      keyLocation: KEY_LOCATION,
      urlList: ["https://thejesuswebsite.org/evidence/a"],
    });
  });

  test("ping reports a refused key with its HTTP status", async () => {
    const { fetchImpl } = recordingFetch(403);
    const failure = await ping(["https://thejesuswebsite.org/evidence/a"], fetchImpl);
    assert.match(failure, /HTTP 403 for 1 URLs/);
  });
});

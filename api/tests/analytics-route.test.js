// The routes are mounted alone, on an in-memory database that stands in for
// api/config.js, so each new createApp() also resets the POST rate limit.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const http = require("http");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

// ── In-memory test database ─────────────────────────────────────────────────

const testDb = createTestDb();

const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

// ── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Create a minimal Express app with JSON parsing and the analytics router mounted.
 */
function createApp() {
  const app = express();
  app.use(express.json());

  // Clear route cache so the module re-evaluates with the test DB
  const routePath = require.resolve("../routes/analytics");
  delete require.cache[routePath];

  const analyticsRouter = require("../routes/analytics");
  app.use("/analytics", analyticsRouter);

  return app;
}

/**
 * Make an HTTP request and return { status, body }.
 */
async function request(app, { method, path, body, headers }) {
  const { server, port } = await createTestServer(app);
  return new Promise((resolve, reject) => {
    const bodyStr =
      typeof body === "string" ? body : JSON.stringify(body || {});
    const reqHeaders = {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(bodyStr),
      ...headers,
    };

    const req = http.request(
      { hostname: "127.0.0.1", port, path, method, headers: reqHeaders },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          closeTestServer(server).then(() => {
            try {
              resolve({ status: res.statusCode, body: JSON.parse(data) });
            } catch {
              resolve({ status: res.statusCode, body: data });
            }
          });
        });
      },
    );

    req.on("error", (err) => {
      closeTestServer(server).then(() => reject(err));
    });

    req.write(bodyStr);
    req.end();
  });
}

// ── POST /analytics input validation ─────────────────────────────────────────

describe("POST /analytics", () => {
  test("returns 400 when page is a number instead of a string", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: 12345 },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.context.field, "page");
  });

  test("returns 400 when page is an object instead of a string", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: { path: "/foo" } },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.context.field, "page");
  });

  test("returns 400 when page is an array instead of a string", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: ["/page1", "/page2"] },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.context.field, "page");
  });

  test("returns 400 when page is null", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: null },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.context.field, "page");
  });

  test("returns 400 when page is missing", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "POST",
      path: "/analytics",
      body: {},
    });

    assert.equal(result.status, 400);
  });

  test("returns 204 when page is a valid string", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: "/evidence/test-slug" },
    });

    assert.equal(result.status, 204);
  });

  test("stores device_type, browser, and os from user-agent", async () => {
    const app = createApp();

    await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: "/device-test" },
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
    });

    const row = testDb
      .prepare("SELECT device_type, browser, os FROM analytics WHERE page = ?")
      .get("/device-test");
    assert.ok(row);
    assert.equal(row.device_type, "desktop");
    assert.equal(row.browser, "Chrome");
    assert.equal(row.os, "macOS");
  });

  test("stores device info for iOS mobile Safari", async () => {
    const app = createApp();

    await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: "/ios-test" },
      headers: {
        "user-agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      },
    });

    const row = testDb
      .prepare("SELECT device_type, browser, os FROM analytics WHERE page = ?")
      .get("/ios-test");
    assert.ok(row);
    assert.equal(row.device_type, "mobile");
    assert.equal(row.browser, "Safari");
    assert.equal(row.os, "iOS");
  });
});

// ── POST /analytics — geo enrichment ──────────────────────────────────────────

describe("POST /analytics — geo enrichment", () => {
  test("stores country as null when geoip_blocks table is empty", async () => {
    const app = createApp();

    await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: "/geo-empty-test" },
    });

    const row = testDb
      .prepare("SELECT country FROM analytics WHERE page = ?")
      .get("/geo-empty-test");
    assert.ok(row);
    assert.equal(row.country, null);
  });

  test("page view still records even when geo lookup fails", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: "/geo-graceful" },
    });

    // Should still be 204 even though geoip has no data
    assert.equal(result.status, 204);
  });
});

// ── GET /analytics/top-countries ──────────────────────────────────────────────

describe("GET /analytics/top-countries", () => {
  const requireAuth = require("../middleware/auth");

  test("returns correct shape when no country data exists", async () => {
    const app = createApp();
    const cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;

    const result = await request(app, {
      method: "GET",
      path: "/analytics/top-countries",
      headers: { cookie },
    });

    assert.equal(result.status, 200);
    assert.ok(Array.isArray(result.body));
  });

  test("returns 401 without auth", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "GET",
      path: "/analytics/top-countries",
    });

    assert.equal(result.status, 401);
  });
});

// ── GET /analytics/device-breakdown ───────────────────────────────────────────

describe("GET /analytics/device-breakdown", () => {
  const requireAuth = require("../middleware/auth");

  test("returns correct shape with device_types, browsers, and os arrays", async () => {
    const app = createApp();
    const cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;

    const result = await request(app, {
      method: "GET",
      path: "/analytics/device-breakdown",
      headers: { cookie },
    });

    assert.equal(result.status, 200);
    assert.ok(result.body.device_types);
    assert.ok(Array.isArray(result.body.device_types));
    assert.ok(result.body.browsers);
    assert.ok(Array.isArray(result.body.browsers));
    assert.ok(result.body.os);
    assert.ok(Array.isArray(result.body.os));
  });

  test("returns 401 without auth", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "GET",
      path: "/analytics/device-breakdown",
    });

    assert.equal(result.status, 401);
  });
});

// ── GET /analytics/search-terms ───────────────────────────────────────────────

describe("GET /analytics/search-terms", () => {
  const requireAuth = require("../middleware/auth");

  test("returns an array", async () => {
    const app = createApp();
    const cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;

    const result = await request(app, {
      method: "GET",
      path: "/analytics/search-terms",
      headers: { cookie },
    });

    assert.equal(result.status, 200);
    assert.ok(Array.isArray(result.body));
  });

  test("returns 401 without auth", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "GET",
      path: "/analytics/search-terms",
    });

    assert.equal(result.status, 401);
  });
});

// ── GET /analytics/bot-stats ─────────────────────────────────────────────────

describe("GET /analytics/bot-stats", () => {
  const requireAuth = require("../middleware/auth");

  test("returns correct shape with human, bot, and bot_breakdown", async () => {
    const app = createApp();
    const cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;

    const result = await request(app, {
      method: "GET",
      path: "/analytics/bot-stats",
      headers: { cookie },
    });

    assert.equal(result.status, 200);
    assert.ok(typeof result.body.human === "number");
    assert.ok(typeof result.body.bot === "number");
    assert.ok(Array.isArray(result.body.bot_breakdown));
  });

  test("returns 401 without auth", async () => {
    const app = createApp();

    const result = await request(app, {
      method: "GET",
      path: "/analytics/bot-stats",
    });

    assert.equal(result.status, 401);
  });
});

// ── POST /analytics — bot detection enrichment ───────────────────────────────

describe("POST /analytics — bot detection", () => {
  test("stores is_bot=1 for a Googlebot user-agent", async () => {
    const app = createApp();

    await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: "/bot-test" },
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      },
    });

    const row = testDb
      .prepare("SELECT is_bot FROM analytics WHERE page = ?")
      .get("/bot-test");
    assert.ok(row);
    assert.equal(row.is_bot, 1);
  });

  test("stores is_bot=0 for a normal browser user-agent", async () => {
    const app = createApp();

    await request(app, {
      method: "POST",
      path: "/analytics",
      body: { page: "/human-test" },
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0",
      },
    });

    const row = testDb
      .prepare("SELECT is_bot FROM analytics WHERE page = ?")
      .get("/human-test");
    assert.ok(row);
    assert.equal(row.is_bot, 0);
  });

  test("stores search_terms from Google referrer", async () => {
    const app = createApp();

    await request(app, {
      method: "POST",
      path: "/analytics",
      body: {
        page: "/search-test",
        referrer: "https://www.google.com/search?q=jesus+historical",
      },
    });

    const row = testDb
      .prepare("SELECT search_terms FROM analytics WHERE page = ?")
      .get("/search-test");
    assert.ok(row);
    assert.equal(row.search_terms, "jesus historical");
  });
});

// ── POST /analytics — stored user agent ──────────────────────────────────────

describe("POST /analytics — stored user agent", () => {
  test("is cut to 512 characters, after the parsers read all of it", async () => {
    await request(createApp(), {
      method: "POST",
      path: "/analytics",
      body: { page: "/long-agent" },
      headers: { "user-agent": `${"x".repeat(600)} Googlebot/2.1` },
    });

    const row = testDb
      .prepare("SELECT user_agent, is_bot FROM analytics WHERE page = ?")
      .get("/long-agent");
    assert.equal(row.user_agent, "x".repeat(512));
    assert.equal(row.is_bot, 1);
  });
});

// ── Input guards ─────────────────────────────────────────────────────────────

describe("analytics input guards", () => {
  const requireAuth = require("../middleware/auth");

  for (const [field, value] of [
    ["referrer", 42],
    ["session_id", { id: "x" }],
  ]) {
    test(`POST returns 400 when ${field} is not a string`, async () => {
      const result = await request(createApp(), {
        method: "POST",
        path: "/analytics",
        body: { page: "/type-guard", [field]: value },
      });

      assert.equal(result.status, 400);
      assert.equal(result.body.error.code, "E-INPUT-038");
      assert.equal(result.body.error.context.field, field);
    });
  }

});

// ── GET /analytics — aggregate stats ─────────────────────────────────────────

describe("GET /analytics — aggregate stats", () => {
  const requireAuth = require("../middleware/auth");

  test("Top Referrer stat uses external-only referrers", async () => {
    // Clear analytics and seed one internal and one external referrer
    testDb.exec("DELETE FROM analytics");

    const analyticsModel = require("../models/analytics.model");
    analyticsModel.record({
      page: "/test",
      referrer: "https://thejesuswebsite.org/evidence/",
      user_agent: "test",
      session_id: "s1",
    });
    analyticsModel.record({
      page: "/test",
      referrer: "https://thejesuswebsite.org/evidence/",
      user_agent: "test",
      session_id: "s2",
    });
    analyticsModel.record({
      page: "/test",
      referrer: "https://google.com",
      user_agent: "test",
      session_id: "s3",
    });

    // Clear route cache so the module picks up the DB state
    const routePath = require.resolve("../routes/analytics");
    delete require.cache[routePath];

    const app = createApp();
    const cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;

    const result = await request(app, {
      method: "GET",
      path: "/analytics",
      headers: { cookie },
    });

    assert.equal(result.status, 200);
    const topReferrerStat = result.body.stats.find(
      (s) => s.label === "Top Referrer Visits",
    );
    assert.ok(topReferrerStat, "should have a Top Referrer Visits stat");
    // The external referrer (google.com) has 1 visit; the internal one
    // (thejesuswebsite.org) has 2 but should be excluded.
    assert.equal(
      topReferrerStat.value,
      1,
      "Top Referrer Visits value should match external-only count, not combined total",
    );
  });

  test("returns the window start as since, at 00:00:00 UTC", async () => {
    const app = createApp();
    const cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;

    const result = await request(app, {
      method: "GET",
      path: "/analytics?days=7",
      headers: { cookie },
    });

    assert.equal(result.status, 200);
    assert.match(result.body.since, /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/);
    const sinceMs = Date.parse(result.body.since);
    const todayMs = Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
    assert.equal(todayMs - sinceMs, 6 * 24 * 60 * 60 * 1000, "7 days include today and 6 days before it");
  });
});

// ── ?since= input guard ─────────────────────────────────────────────────────

describe("analytics ?since= input guard", () => {
  const requireAuth = require("../middleware/auth");
  const { INVALID_DATE_FORMAT } = require("../lib/error-codes");

  const SINCE_ROUTES = [
    "/analytics/top-referrers",
    "/analytics/top-countries",
    "/analytics/device-breakdown",
    "/analytics/search-terms",
    "/analytics/bot-stats",
  ];

  test("a since with no zone is read as UTC", async () => {
    testDb.exec("DELETE FROM analytics");
    testDb
      .prepare("INSERT INTO analytics (page, session_id, visited_at) VALUES ('/p', 's1', '2026-01-10 01:00:00')")
      .run();
    const app = createApp();
    const cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;
    const zone = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      const result = await request(app, {
        method: "GET",
        path: "/analytics/device-breakdown?since=2026-01-10T00:00:00",
        headers: { cookie },
      });
      assert.equal(result.body.browsers.reduce((total, row) => total + row.count, 0), 1);
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });

  for (const route of SINCE_ROUTES) {
    test(`GET ${route} returns 400 for an unreadable since`, async () => {
      const app = createApp();
      const cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;

      const result = await request(app, {
        method: "GET",
        path: `${route}?since=not-a-date`,
        headers: { cookie },
      });

      assert.equal(result.status, 400);
      assert.equal(result.body.error.code, INVALID_DATE_FORMAT.code);
      assert.equal(result.body.error.context.field, "since");
    });

    test(`GET ${route} returns 200 for a valid since`, async () => {
      const app = createApp();
      const cookie = `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;

      const result = await request(app, {
        method: "GET",
        path: `${route}?since=2026-01-01T00:00:00Z`,
        headers: { cookie },
      });

      assert.equal(result.status, 200);
    });
  }
});

describe("POST /analytics/web-vitals", () => {
  const post = (body, headers) => request(createApp(), { method: "POST", path: "/analytics/web-vitals", body, headers });
  const rows = () => testDb.prepare("SELECT page, lcp_ms, cls, inp_ms FROM web_vitals").all();

  test("stores a valid measurement with no session cookie", async () => {
    testDb.exec("DELETE FROM web_vitals");
    const result = await post({ page: "/a", lcp_ms: 1200, cls: 0.05, inp_ms: null });
    assert.equal(result.status, 204);
    assert.deepEqual(rows(), [{ page: "/a", lcp_ms: 1200, cls: 0.05, inp_ms: null }]);
  });

  test("refuses a value out of range, of the wrong type, or all missing", async () => {
    testDb.exec("DELETE FROM web_vitals");
    for (const body of [{ page: "/a", lcp_ms: -1 }, { page: "/a", cls: "0.1" }, { page: "/a", inp_ms: 600001 }, { page: "/a" }, { lcp_ms: 1 }]) {
      assert.equal((await post(body)).status, 400, JSON.stringify(body));
    }
    assert.deepEqual(rows(), []);
  });

  test("does not store a bot's measurement", async () => {
    testDb.exec("DELETE FROM web_vitals");
    const result = await post({ page: "/a", lcp_ms: 1 }, { "User-Agent": "Googlebot/2.1" });
    assert.equal(result.status, 204);
    assert.deepEqual(rows(), []);
  });
});

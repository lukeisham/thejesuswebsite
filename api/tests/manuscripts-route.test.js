// Manuscripts route tests — public shape and pagination, auth gates both
// ways, and each validation refusal naming its field.

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const http = require("http");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
const { clearAuthSessions } = require("./helpers/test-setup");
const requireAuth = require("../middleware/auth");

const testDb = createTestDb();
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

function createApp() {
  const app = express();
  app.use(express.json());
  const routePath = require.resolve("../routes/manuscripts");
  delete require.cache[routePath];
  app.use("/manuscripts", require("../routes/manuscripts"));
  return app;
}

const adminCookie = () => `sid=${requireAuth.createSession("admin")}`;

function request(app, { method, path: reqPath, headers, body }) {
  return createTestServer(app).then(
    ({ server, port }) =>
      new Promise((resolve, reject) => {
        const req = http.request(
          {
            hostname: "127.0.0.1",
            port,
            path: reqPath,
            method,
            headers: { "Content-Type": "application/json", ...headers },
          },
          (res) => {
            let data = "";
            res.on("data", (chunk) => (data += chunk));
            res.on("end", () => {
              closeTestServer(server).then(() => {
                try {
                  resolve({ status: res.statusCode, body: data ? JSON.parse(data) : null });
                } catch {
                  resolve({ status: res.statusCode, body: data });
                }
              });
            });
          },
        );
        req.on("error", (err) => closeTestServer(server).then(() => reject(err)));
        req.end(body && JSON.stringify(body));
      }),
  );
}

function seedManuscript({ published = 1, technical = "T1", start = 100 } = {}) {
  const id = testDb
    .prepare(
      `INSERT INTO identifiers
         (manuscript_title, manuscript_number, manuscript_location,
          manuscript_date_display, manuscript_date_start_year,
          manuscript_description, manuscript_number_key, published_draft)
       VALUES (?, ?, '(Library, City, Country)', ?, ?, 'A description.', ?, ?)`,
    )
    .run(`Codex ${technical}`, technical, `c. ${start} AD`, start, technical.toLowerCase(), published)
    .lastInsertRowid;
  testDb
    .prepare("INSERT INTO identifier_links (identifier_id, label, url, sort_order) VALUES (?, 'Webpage', ?, 0)")
    .run(id, `https://example.com/${technical.toLowerCase()}`);
  return id;
}

beforeEach(() => {
  clearAuthSessions();
  testDb.exec("DELETE FROM identifier_links; DELETE FROM identifiers");
});

describe("GET /manuscripts filters", () => {
  test("a filter narrows the list and a bad value names its field", async () => {
    seedManuscript({ technical: "T1", start: 100 });
    seedManuscript({ technical: "T2", start: 400 });

    const found = await request(createApp(), { method: "GET", path: "/manuscripts?from_year=301&to_year=400" });
    assert.deepEqual(found.body.items.map((item) => item.technical_name), ["T2"]);

    for (const [query, field] of [["type=vellum", "type"], ["min_citations=0", "min_citations"], ["from_year=x", "from_year"]]) {
      const refused = await request(createApp(), { method: "GET", path: `/manuscripts?${query}` });
      assert.equal(refused.status, 400, query);
      assert.ok(JSON.stringify(refused.body).includes(field), query);
    }
  });
});

describe("Gregory-Aland numbers", () => {
  const post = (body) =>
    request(createApp(), { method: "POST", path: "/manuscripts", headers: { Cookie: adminCookie() }, body });

  test("saved in one spelling and refused for a second manuscript", async () => {
    const saved = await post({ technical_name: "Invented 1", ga_number: " \u{1D513} 52 " });
    assert.equal(saved.body.ga_number, "P52");

    const second = await post({ technical_name: "Invented 2", ga_number: "GA p52" });
    assert.equal(second.status, 400);
    assert.equal(second.body.error.context.field, "ga_number");
  });

  test("a number outside the four series is refused", async () => {
    const refused = await post({ technical_name: "Invented 3", ga_number: "Sinaiticus" });
    assert.equal(refused.status, 400);
    assert.equal(refused.body.error.context.field, "ga_number");
  });
});

describe("GET /manuscripts", () => {
  test("public list shape, chronological, drafts excluded, paginated", async () => {
    seedManuscript({ technical: "LATE", start: 300 });
    seedManuscript({ technical: "EARLY", start: 50 });
    seedManuscript({ technical: "DRAFT", start: 10, published: 0 });

    const result = await request(createApp(), { method: "GET", path: "/manuscripts" });
    assert.equal(result.status, 200);
    assert.deepStrictEqual(Object.keys(result.body).sort(), [
      "items", "limit", "page", "total", "totalPages",
    ]);
    assert.deepStrictEqual(
      result.body.items.map((item) => item.technical_name),
      ["EARLY", "LATE"],
    );
    assert.deepStrictEqual(Object.keys(result.body.items[0]).sort(), [
      "common_name", "date_display", "date_end_year", "date_start_year",
      "description", "id", "links", "location", "technical_name", "type",
      "csntm_id", "dss_id", "ga_number",
    ].sort());
    assert.deepStrictEqual(result.body.items[0].links, [
      { label: "Webpage", url: "https://example.com/early" },
    ]);

    const page = await request(createApp(), {
      method: "GET",
      path: "/manuscripts?page=2&limit=1",
    });
    assert.deepStrictEqual(page.body.items.map((i) => i.technical_name), ["LATE"]);
    assert.equal(page.body.total, 2);
    assert.equal(page.body.totalPages, 2);
  });

  test("bad page returns 400 naming page", async () => {
    const result = await request(createApp(), { method: "GET", path: "/manuscripts?page=abc" });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.context.field, "page");
  });
});

describe("manuscripts auth gates", () => {
  test("admin read and every write return 401 signed out, pass signed in", async () => {
    const id = seedManuscript({});
    const calls = [
      ["GET", "/manuscripts/admin", undefined],
      ["POST", "/manuscripts", { technical_name: "NEW1" }],
      ["PUT", `/manuscripts/${id}`, { technical_name: "T1" }],
      ["DELETE", `/manuscripts/${id}`, undefined],
    ];
    for (const [method, reqPath, body] of calls) {
      const signedOut = await request(createApp(), { method, path: reqPath, body });
      assert.equal(signedOut.status, 401, `${method} ${reqPath}`);
    }
    const admin = await request(createApp(), {
      method: "GET",
      path: "/manuscripts/admin",
      headers: { Cookie: adminCookie() },
    });
    assert.equal(admin.status, 200);
    assert.equal(admin.body.items[0].mention_count, 0);
    assert.equal(admin.body.items[0].published_draft, 1);

    const created = await request(createApp(), {
      method: "POST",
      path: "/manuscripts",
      headers: { Cookie: adminCookie() },
      body: { common_name: "New Codex", technical_name: "NEW1", links: [] },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.published_draft, 0);

    const updated = await request(createApp(), {
      method: "PUT",
      path: `/manuscripts/${created.body.id}`,
      headers: { Cookie: adminCookie() },
      body: { common_name: "Renamed Codex", technical_name: "NEW1", links: [] },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.common_name, "Renamed Codex");

    const removed = await request(createApp(), {
      method: "DELETE",
      path: `/manuscripts/${created.body.id}`,
      headers: { Cookie: adminCookie() },
    });
    assert.equal(removed.status, 204);
  });

  test("unknown admin filter returns 400 naming filter", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: "/manuscripts/admin?filter=bogus",
      headers: { Cookie: adminCookie() },
    });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.context.field, "filter");
  });
});

describe("manuscripts validation", () => {
  const post = (body) =>
    request(createApp(), {
      method: "POST",
      path: "/manuscripts",
      headers: { Cookie: adminCookie() },
      body,
    });

  test("at least one name is required", async () => {
    const result = await post({ location: "(Library, City, Country)" });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.context.field, "common_name");
  });

  test("published_draft in create or update is refused", async () => {
    const id = seedManuscript({});
    const created = await post({ technical_name: "X1", published_draft: 1 });
    assert.equal(created.status, 400);
    assert.equal(created.body.error.context.field, "published_draft");

    const updated = await request(createApp(), {
      method: "PUT",
      path: `/manuscripts/${id}`,
      headers: { Cookie: adminCookie() },
      body: { technical_name: "T1", published_draft: 0 },
    });
    assert.equal(updated.status, 400);
    assert.equal(updated.body.error.context.field, "published_draft");
  });

  test("a library ID saves in its shape, and another shape names its field", async () => {
    const saved = await post({ technical_name: "L1", csntm_id: "MNTGRCP5_1", dss_id: "5_6Hev 44-1" });
    assert.equal(saved.status, 201);
    assert.equal(saved.body.csntm_id, "MNTGRCP5_1");
    assert.equal(saved.body.dss_id, "5_6Hev 44-1");
    for (const [field, value] of [["csntm_id", "GA 01"], ["dss_id", "4Q521"], ["dss_id", "../x-1"]]) {
      const result = await post({ technical_name: "L2", [field]: value });
      assert.equal(result.status, 400, value);
      assert.equal(result.body.error.context.field, field);
    }
  });

  test("date refusals name their field", async () => {
    const cases = [
      [{ technical_name: "D1", date_display: "c. 100 AD" }, "date_start_year"],
      [{ technical_name: "D1", date_start_year: 100 }, "date_display"],
      [{ technical_name: "D1", date_end_year: 100 }, "date_end_year"],
      [
        { technical_name: "D1", date_display: "c. 100 AD", date_end_year: 150 },
        "date_start_year",
      ],
      [
        { technical_name: "D1", date_display: "c. 100 AD", date_start_year: 0 },
        "date_start_year",
      ],
      [
        { technical_name: "D1", date_display: "c. 100 AD", date_start_year: 100.5 },
        "date_start_year",
      ],
      [
        {
          technical_name: "D1", date_display: "c. 100–50 AD",
          date_start_year: 100, date_end_year: 50,
        },
        "date_end_year",
      ],
      [
        { technical_name: "D1", date_display: "long ago", date_start_year: -4000 },
        "date_start_year",
      ],
    ];
    for (const [body, field] of cases) {
      const result = await post(body);
      assert.equal(result.status, 400, JSON.stringify(body));
      assert.equal(result.body.error.code, "E-INPUT-047");
      assert.equal(result.body.error.context.field, field);
    }
  });

  test("link refusals name links", async () => {
    const cases = [
      { technical_name: "L1", links: [{ label: "", url: "https://example.com" }] },
      { technical_name: "L1", links: [{ label: "Webpage", url: "javascript:alert(1)" }] },
      { technical_name: "L1", links: [{ label: "Webpage", url: "not a url" }] },
      {
        technical_name: "L1",
        links: [
          { label: "One", url: "https://example.com/same" },
          { label: "Two", url: "https://example.com/same" },
        ],
      },
      { technical_name: "L1", links: "https://example.com" },
    ];
    for (const body of cases) {
      const result = await post(body);
      assert.equal(result.status, 400, JSON.stringify(body));
      assert.equal(result.body.error.code, "E-INPUT-049");
      assert.equal(result.body.error.context.field, "links");
    }
  });

  test("duplicate technical name is refused naming technical_name", async () => {
    seedManuscript({ technical: "P. Oxy. 1" });
    const result = await post({ technical_name: " p.  oxy. 1 " });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-048");
    assert.equal(result.body.error.context.field, "technical_name");
  });

  test("deleting a mentioned manuscript is refused with counts", async () => {
    const id = seedManuscript({});
    testDb
      .prepare("INSERT INTO evidence (title, slug, description, published_draft) VALUES ('E', 'cite', ?, 1)")
      .run(`Cites [id:${id}].`);
    const result = await request(createApp(), {
      method: "DELETE",
      path: `/manuscripts/${id}`,
      headers: { Cookie: adminCookie() },
    });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-050");
    assert.equal(result.body.error.context.mention_count, 1);
    assert.equal(result.body.error.context.linked_count, 0);
    testDb.exec("DELETE FROM evidence");
  });

  test("update and delete of an unknown id return 404", async () => {
    const updated = await request(createApp(), {
      method: "PUT",
      path: "/manuscripts/999999",
      headers: { Cookie: adminCookie() },
      body: { technical_name: "X1" },
    });
    assert.equal(updated.status, 404);
    const removed = await request(createApp(), {
      method: "DELETE",
      path: "/manuscripts/999999",
      headers: { Cookie: adminCookie() },
    });
    assert.equal(removed.status, 404);
  });
});

describe("manuscript type", () => {
  const save = (type) =>
    request(createApp(), {
      method: "POST",
      path: "/manuscripts",
      headers: { Cookie: adminCookie() },
      body: { technical_name: "T9", type },
    });

  test("a listed type is stored", async () => {
    const result = await save("papyrus");
    assert.equal(result.status, 201);
    assert.equal(result.body.type, "papyrus");
  });

  test("an unlisted type returns 400 naming type", async () => {
    const result = await save("vellum");
    assert.equal(result.status, 400);
    assert.equal(result.body.error.context.field, "type");
  });
});

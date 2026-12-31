// Smoke tests of the identifier routes against an in-memory database (TEST-4).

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

  const routePath = require.resolve("../routes/identifiers");
  delete require.cache[routePath];

  app.use("/identifiers", require("../routes/identifiers"));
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

        req.end(body && JSON.stringify(body));
      }),
  );
}

beforeEach(() => {
  clearAuthSessions();
});

describe("GET /identifiers/:id", () => {
  test("returns 404 with E-PERSIST-004 for an unknown id", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: "/identifiers/999999",
      headers: { Cookie: adminCookie() },
    });

    assert.equal(result.status, 404);
    assert.equal(result.body.error.code, "E-PERSIST-004");
  });
});

describe("GET /identifiers page validation", () => {
  test("?page=abc returns 400 E-INPUT-005 naming page", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: "/identifiers?page=abc",
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-005");
    assert.equal(result.body.error.context.field, "page");
  });
});

describe("POST /identifiers body check", () => {
  test("a body with no writable field returns 400 E-INPUT-001", async () => {
    const result = await request(createApp(), {
      method: "POST",
      path: "/identifiers",
      headers: { Cookie: adminCookie() },
    });

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-001");
  });
});

describe("GET /identifiers/:id gate", () => {
  const draft = () =>
    testDb.prepare("INSERT INTO identifiers (title, published_draft) VALUES ('Draft', 0)").run()
      .lastInsertRowid;

  test("returns 401 without a session", async () => {
    const result = await request(createApp(), { method: "GET", path: `/identifiers/${draft()}` });

    assert.equal(result.status, 401);
  });

  test("returns the draft row with a valid session", async () => {
    const result = await request(createApp(), {
      method: "GET",
      path: `/identifiers/${draft()}`,
      headers: { Cookie: adminCookie() },
    });

    assert.equal(result.status, 200);
    assert.equal(result.body.title, "Draft");
  });
});

describe("identifier writes with a bad published_draft", () => {
  test("POST and PUT return 400 E-INPUT-038 and write nothing", async () => {
    const id = testDb.prepare("INSERT INTO identifiers (title, published_draft) VALUES ('Kept', 0)")
      .run().lastInsertRowid;
    const count = () => testDb.prepare("SELECT COUNT(*) AS total FROM identifiers").get().total;
    const before = count();

    for (const [method, reqPath] of [["POST", "/identifiers"], ["PUT", `/identifiers/${id}`]]) {
      for (const published_draft of [2, "1", true]) {
        const result = await request(createApp(), {
          method,
          path: reqPath,
          headers: { Cookie: adminCookie() },
          body: { title: "Changed", published_draft },
        });

        assert.equal(result.status, 400);
        assert.equal(result.body.error.code, "E-INPUT-038");
        assert.equal(result.body.error.context.field, "published_draft");
      }
    }
    assert.equal(count(), before);
    assert.equal(testDb.prepare("SELECT title FROM identifiers WHERE id = ?").get(id).title, "Kept");
  });
});

describe("manuscript identifiers on the generic route", () => {
  let seedCount = 0;
  const seedManuscript = (published = 0) => {
    seedCount += 1;
    return testDb
      .prepare(
        `INSERT INTO identifiers
           (manuscript_number, manuscript_title, manuscript_date_display,
            manuscript_date_start_year, manuscript_description,
            manuscript_number_key, published_draft)
         VALUES (?, 'Test Codex', 'c. 100 AD', 100, 'Invented.', ?, ?)`,
      )
      .run(`T${seedCount}`, `t${seedCount}`, published).lastInsertRowid;
  };

  test("date and description are carried on reads; a draft is refused signed out", async () => {
    const id = seedManuscript(0);
    const signedOut = await request(createApp(), { method: "GET", path: `/identifiers/${id}` });
    assert.equal(signedOut.status, 401);

    const result = await request(createApp(), {
      method: "GET",
      path: `/identifiers/${id}`,
      headers: { Cookie: adminCookie() },
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.manuscript_date_display, "c. 100 AD");
    assert.equal(result.body.manuscript_date_start_year, 100);
    assert.equal(result.body.manuscript_description, "Invented.");
  });

  test("creating a manuscript here is refused naming the field", async () => {
    for (const body of [
      { manuscript_number: "NEW1" },
      { manuscript_title: "New Codex" },
      { title: "A book", manuscript_date_display: "c. 100 AD", manuscript_date_start_year: 100 },
    ]) {
      const result = await request(createApp(), {
        method: "POST",
        path: "/identifiers",
        headers: { Cookie: adminCookie() },
        body,
      });
      assert.equal(result.status, 400, JSON.stringify(body));
      assert.match(result.body.error.context.field, /^manuscript_/);
    }
  });

  test("editing manuscript fields or external_url on a manuscript is refused", async () => {
    const id = seedManuscript(1);
    for (const body of [
      { manuscript_title: "Renamed" },
      { manuscript_number: null, manuscript_title: null },
      { manuscript_location: "(Library, City, Country)" },
      { manuscript_csntm_id: "MNTGRCP52" },
      { manuscript_dss_id: "4Q521-1" },
      { external_url: "https://example.com/other" },
    ]) {
      const result = await request(createApp(), {
        method: "PUT",
        path: `/identifiers/${id}`,
        headers: { Cookie: adminCookie() },
        body,
      });
      assert.equal(result.status, 400, JSON.stringify(body));
      assert.equal(result.body.error.context.field, Object.keys(body)[0]);
    }
    const stored = testDb
      .prepare("SELECT manuscript_title FROM identifiers WHERE id = ?")
      .get(id);
    assert.equal(stored.manuscript_title, "Test Codex");
  });

  test("turning a non-manuscript into a manuscript is refused", async () => {
    const id = testDb
      .prepare("INSERT INTO identifiers (title, published_draft) VALUES ('A book', 0)")
      .run().lastInsertRowid;
    const result = await request(createApp(), {
      method: "PUT",
      path: `/identifiers/${id}`,
      headers: { Cookie: adminCookie() },
      body: { manuscript_number: "NEW1" },
    });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.context.field, "manuscript_number");
  });

  test("ordinary identifier edits still work, on manuscripts and others", async () => {
    const manuscriptId = seedManuscript(1);
    const renamed = await request(createApp(), {
      method: "PUT",
      path: `/identifiers/${manuscriptId}`,
      headers: { Cookie: adminCookie() },
      body: { title: "Generic title" },
    });
    assert.equal(renamed.status, 200);

    const bookId = testDb
      .prepare("INSERT INTO identifiers (title, published_draft) VALUES ('A book', 0)")
      .run().lastInsertRowid;
    const linked = await request(createApp(), {
      method: "PUT",
      path: `/identifiers/${bookId}`,
      headers: { Cookie: adminCookie() },
      body: { external_url: "https://example.com/book" },
    });
    assert.equal(linked.status, 200);
    assert.equal(linked.body.external_url, "https://example.com/book");
  });

  test("deleting a mentioned manuscript is refused with counts", async () => {
    const id = seedManuscript(1);
    testDb
      .prepare("INSERT INTO evidence (title, slug, description, published_draft) VALUES ('E', 'cite-id', ?, 1)")
      .run(`Cites [id:${id}].`);
    const result = await request(createApp(), {
      method: "DELETE",
      path: `/identifiers/${id}`,
      headers: { Cookie: adminCookie() },
    });
    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "E-INPUT-050");
    assert.equal(result.body.error.context.mention_count, 1);
    testDb.exec("DELETE FROM evidence");
  });
});

describe("GET /identifiers/admin?has=", () => {
  test("pages the rows of one type, drafts included, and refuses an unknown column", async () => {
    testDb.exec("DELETE FROM identifiers");
    testDb.exec("INSERT INTO identifiers (viaf_number, published_draft) VALUES ('900001', 0), ('900002', 1)");
    testDb.exec("INSERT INTO identifiers (wikidata_id) VALUES ('Q999002')");
    const get = (query) =>
      request(createApp(), { method: "GET", path: `/identifiers/admin?${query}`, headers: { Cookie: adminCookie() } });

    const page = await get("has=viaf_number&limit=1&page=2");
    assert.equal(page.status, 200);
    assert.equal(page.body.total, 2);
    assert.deepEqual(page.body.items.map((row) => row.viaf_number), ["900001"]);
    assert.equal((await get("has=viaf_number&published=1")).body.total, 1);
    assert.equal((await get("has=viaf_number;DROP")).status, 400);
  });
});

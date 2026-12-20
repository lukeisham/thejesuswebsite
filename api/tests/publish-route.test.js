// Publish route tests — verifies publish/unpublish, type validation (including
// Object.prototype key rejection), and id validation. Uses node:test + node:assert
// with an in-memory SQLite database.

const { test, describe, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");
const express = require("express");
const { createTestDb } = require("./helpers/db");

// ── In-memory database setup ──────────────────────────────────────────────────

const testDb = createTestDb();

// Replace the real database with our in-memory copy.
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

// Redirect the content-pages config to a temp directory so generated HTML
// files never land in the real frontend/ tree during tests.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "publish-test-"));

const realEvidenceTemplate = path.resolve(
  __dirname,
  "..",
  "..",
  "frontend",
  "evidence",
  "[slug].html",
);
const tempEvidenceDir = path.join(tmpDir, "evidence");
fs.mkdirSync(tempEvidenceDir, { recursive: true });
fs.copyFileSync(
  realEvidenceTemplate,
  path.join(tempEvidenceDir, "[slug].html"),
);

const contentPagesPath = require.resolve(
  path.resolve(__dirname, "..", "config", "content-pages"),
);
const realContentPages = require("../config/content-pages");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
Module._cache[contentPagesPath] = {
  id: contentPagesPath,
  filename: contentPagesPath,
  loaded: true,
  exports: {
    CONTENT_PAGES: {
      evidence: {
        ...realContentPages.CONTENT_PAGES.evidence,
        templatePath: path.join(tempEvidenceDir, "[slug].html"),
        outputDir: tempEvidenceDir,
      },
    },
  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

const PUBLISHABLE = [
  "evidence", "essays", "responses", "historiography", "blog-posts", "news-articles",
  "wikipedia", "popular-challenges", "academic-challenges", "collections",
  "identifiers", "resources",
];

let server;
let baseUrl;
// Create a real session and capture its token for authenticating test requests.
let sessionToken;

function startServer() {
  return new Promise((resolve) => {
    // Clear cache so the publish router picks up fresh middleware state.
    delete require.cache[require.resolve("../routes/publish")];
    delete require.cache[require.resolve("../middleware/auth")];
    delete require.cache[require.resolve("../services/page-generator")];
    delete require.cache[require.resolve("../services/page-sync")];

    // Create a real session and capture the token before requiring the router
    // (so the in-memory session store has it ready).
    const auth = require("../middleware/auth");
    sessionToken = auth.createSession("admin");

    const publishRouter = require("../routes/publish");
    const app = express();
    app.set("trust proxy", 1);
    app.use(express.json());
    app.use(require("../services/page-sync"));
    app.use("/publish", publishRouter);
    // Every PUT route of a publishable type, for the state-change refusal below.
    for (const type of PUBLISHABLE) app.use(`/${type}`, require(`../routes/${type}`));

    createTestServer(app).then(({ server: running, port }) => {
      server = running;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
}

function stopServer() {
  return closeTestServer(server);
}

function doReq(method, urlPath, opts = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, baseUrl);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        "content-type": "application/json",
        cookie: "sid=" + sessionToken,
        ...(opts.headers || {}),
      },
    };

    const r = http.request(options, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const buf = Buffer.concat(chunks).toString();
        try {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: buf ? JSON.parse(buf) : null,
          });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, body: buf });
        }
      });
    });
    r.on("error", reject);
    if (opts.body) r.write(JSON.stringify(opts.body));
    r.end();
  });
}

function seedEvidence(opts = {}) {
  const row = testDb
    .prepare(
      "INSERT INTO evidence (title, slug, published_draft) VALUES (?, ?, ?)",
    )
    .run(
      opts.title || "Test Item",
      opts.slug || "test-item-" + Math.random().toString(36).slice(2, 8),
      opts.published_draft ?? 0,
    );
  return row.lastInsertRowid;
}

function getPublishedDraft(id) {
  return testDb
    .prepare("SELECT published_draft FROM evidence WHERE id = ?")
    .get(id).published_draft;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("POST /publish/:type/:id", () => {
  before(async () => {
    await startServer();
  });

  after(() => {
    stopServer();
    // Clean up the temp directory (rmSync is recursive, force ignores ENOENT).
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    testDb.exec("DELETE FROM resources; DELETE FROM evidence");
  });

  test("publishes a valid type (flips published_draft to 1)", async () => {
    const id = seedEvidence({
      title: "Publish Me",
      published_draft: 0,
    });
    assert.equal(getPublishedDraft(id), 0);

    const res = await doReq("POST", "/publish/evidence/" + id);
    assert.equal(res.status, 200);
    assert.equal(res.body.published_draft, 1);
    assert.equal(getPublishedDraft(id), 1);
  });

  test("unpublishes a valid type via DELETE (flips published_draft to 0)", async () => {
    const id = seedEvidence({
      title: "Unpublish Me",
      published_draft: 1,
    });
    assert.equal(getPublishedDraft(id), 1);

    const res = await doReq("DELETE", "/publish/evidence/" + id);
    assert.equal(res.status, 200);
    assert.equal(res.body.published_draft, 0);
    assert.equal(getPublishedDraft(id), 0);
  });

  test("returns 400 for an unknown type", async () => {
    const res = await doReq("POST", "/publish/not-a-real-type/1");
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-024");
  });

  test("returns 400 for a constructor prototype key (not 500)", async () => {
    const res = await doReq("POST", "/publish/constructor/1");
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-024");
  });

  test("returns 400 for a toString prototype key (not 500)", async () => {
    const res = await doReq("POST", "/publish/toString/1");
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-024");
  });

  test("returns 400 for __proto__ prototype key (not 500)", async () => {
    const res = await doReq("POST", "/publish/__proto__/1");
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-024");
  });

  test("returns 400 for a non-numeric id", async () => {
    const res = await doReq("POST", "/publish/evidence/abc");
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-005");
  });

  test("returns 400 for a negative id", async () => {
    const res = await doReq("POST", "/publish/evidence/-1");
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-005");
  });

  test("returns 400 for a zero id", async () => {
    const res = await doReq("POST", "/publish/evidence/0");
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "E-INPUT-005");
  });

  test("returns 404 for a non-existent id", async () => {
    const res = await doReq("POST", "/publish/evidence/99999");
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, "E-PERSIST-004");
  });

  test("publishing evidence generates HTML in temp dir, not in real frontend", async () => {
    const realDir = path.resolve(__dirname, "..", "..", "frontend", "evidence");
    const beforeFiles = new Set(
      fs.readdirSync(realDir).filter((f) => !f.startsWith("[slug]")),
    );

    const id = seedEvidence({ title: "Page Gen Test", published_draft: 0 });
    const res = await doReq("POST", "/publish/evidence/" + id);
    assert.equal(res.status, 200);

    // The generated file must exist under the temp output dir.
    const slug = res.body.slug;
    assert.ok(slug, "Expected a slug in the response body");
    const generatedPath = path.join(tempEvidenceDir, slug + ".html");
    assert.ok(
      fs.existsSync(generatedPath),
      "Expected generated file at " + generatedPath,
    );

    // The real frontend/evidence/ directory must have gained no new files.
    const afterFiles = new Set(
      fs.readdirSync(realDir).filter((f) => !f.startsWith("[slug]")),
    );
    const newcomers = [...afterFiles].filter((f) => !beforeFiles.has(f));
    assert.equal(
      newcomers.length,
      0,
      "No new files should appear in real frontend/evidence/: " +
        newcomers.join(", "),
    );
  });

  test("identifiers and resources publish and unpublish", async () => {
    const identifier = testDb.prepare("INSERT INTO identifiers (title, published_draft) VALUES ('I', 0)").run().lastInsertRowid;
    const resource = testDb
      .prepare("INSERT INTO resources (list_key, resource_title, published_draft) VALUES ('people', 'R', 0)")
      .run().lastInsertRowid;

    for (const path of [`/publish/identifiers/${identifier}`, `/publish/resources/${resource}`]) {
      assert.equal((await doReq("POST", path)).body.published_draft, 1);
      assert.equal((await doReq("DELETE", path)).body.published_draft, 0);
    }
  });

  test("a linked resource row is refused and keeps its state", async () => {
    const evidence = seedEvidence({ slug: "linked" });
    const id = testDb
      .prepare("INSERT INTO resources (list_key, resource_title, published_draft, evidence_id) VALUES ('people', 'L', 0, ?)")
      .run(evidence).lastInsertRowid;

    for (const method of ["POST", "DELETE"]) {
      const res = await doReq(method, `/publish/resources/${id}`);
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, "E-INPUT-045");
    }
    assert.equal(testDb.prepare("SELECT published_draft FROM resources WHERE id = ?").get(id).published_draft, 0);
  });

  test("publishing a response with no challenge returns 400 naming the field", async () => {
    const id = testDb.prepare("INSERT INTO responses (slug, published_draft) VALUES ('lone', 0)").run().lastInsertRowid;
    const res = await doReq("POST", `/publish/responses/${id}`);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.context.field, "challenge_id");
  });

  test("a PUT with published_draft is refused for every publishable type", async () => {
    for (const type of PUBLISHABLE) {
      const res = await doReq("PUT", `/${type}/1`, { body: { published_draft: 1 } });
      assert.equal(res.status, 400, type);
      assert.equal(res.body.error.context.field, "published_draft", type);
    }
  });

  test("a failed page step is logged and the publish still succeeds", async (t) => {
    const log = t.mock.method(console, "error", () => {});
    const template = path.join(tempEvidenceDir, "[slug].html");
    fs.renameSync(template, template + ".off");
    t.after(() => fs.renameSync(template + ".off", template));

    const id = seedEvidence({ slug: "no-template" });
    const res = await doReq("POST", "/publish/evidence/" + id);

    assert.equal(res.status, 200);
    assert.equal(getPublishedDraft(id), 1);
    assert.equal(res.headers["x-public-page"], "failed");
    assert.match(log.mock.calls[0].arguments.join(" "), /evidence\/no-template.*Template not found/);
  });
});

describe("publish guards for manuscripts", () => {
  before(async () => {
    await startServer();
  });

  after(() => {
    stopServer();
  });

  beforeEach(() => {
    testDb.exec("DELETE FROM resources; DELETE FROM identifiers");
  });

  test("publishing a manual manuscripts row is refused; unpublishing works", async () => {
    const id = testDb
      .prepare("INSERT INTO resources (list_key, resource_title, published_draft) VALUES ('manuscripts', 'Legacy', 0)")
      .run().lastInsertRowid;

    const refused = await doReq("POST", `/publish/resources/${id}`);
    assert.equal(refused.status, 400);
    assert.equal(refused.body.error.context.field, "list_key");
    assert.equal(
      testDb.prepare("SELECT published_draft FROM resources WHERE id = ?").get(id).published_draft,
      0,
    );

    testDb.prepare("UPDATE resources SET published_draft = 1 WHERE id = ?").run(id);
    const unpublished = await doReq("DELETE", `/publish/resources/${id}`);
    assert.equal(unpublished.status, 200);
    assert.equal(unpublished.body.published_draft, 0);
  });

  test("a manuscript without a technical name cannot be published", async () => {
    const id = testDb
      .prepare("INSERT INTO identifiers (manuscript_title, published_draft) VALUES ('Common Only', 0)")
      .run().lastInsertRowid;

    const refused = await doReq("POST", `/publish/identifiers/${id}`);
    assert.equal(refused.status, 400);
    assert.equal(refused.body.error.context.field, "manuscript_number");
    assert.equal(
      testDb.prepare("SELECT published_draft FROM identifiers WHERE id = ?").get(id).published_draft,
      0,
    );

    testDb.prepare("UPDATE identifiers SET manuscript_number = 'T1', published_draft = 1 WHERE id = ?").run(id);
    const unpublished = await doReq("DELETE", `/publish/identifiers/${id}`);
    assert.equal(unpublished.status, 200);

    const published = await doReq("POST", `/publish/identifiers/${id}`);
    assert.equal(published.status, 200);
    assert.equal(published.body.published_draft, 1);
  });

  test("an ordinary identifier and resource still publish; signed out is 401", async () => {
    const identifier = testDb
      .prepare("INSERT INTO identifiers (title, published_draft) VALUES ('A book', 0)")
      .run().lastInsertRowid;
    const resource = testDb
      .prepare("INSERT INTO resources (list_key, resource_title, published_draft) VALUES ('people', 'Person', 0)")
      .run().lastInsertRowid;
    assert.equal((await doReq("POST", `/publish/identifiers/${identifier}`)).status, 200);
    assert.equal((await doReq("POST", `/publish/resources/${resource}`)).status, 200);

    const signedOut = await fetch(`${baseUrl}/publish/identifiers/${identifier}`, {
      method: "POST",
    });
    assert.equal(signedOut.status, 401);
  });
});

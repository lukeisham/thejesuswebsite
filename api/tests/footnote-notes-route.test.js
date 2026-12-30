// Footnote note route tests: every route needs a session (401 without one),
// and a POST, PUT or DELETE rewrites the footnote nodes of every record body
// that cites the note, inside one transaction (createTestDb, never the real database).

const { test, describe, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const http = require("http");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");
const { createTestServer, closeTestServer } = require("./helpers/test-server");
const { clearAuthSessions } = require("./helpers/test-setup");

const testDb = createTestDb();

const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

const requireAuth = require("../middleware/auth");
const pageSync = require("../services/page-sync");

// Replaces the page step, so a test writes no files and reaches no CDN.
const regenerateCalls = [];
pageSync.regenerateRecordPages = (changed) => {
  regenerateCalls.push(changed);
  return true;
};

function createApp() {
  const app = express();
  app.use(express.json());
  const routePath = require.resolve("../routes/footnote-notes");
  delete require.cache[routePath];
  app.use("/footnote-notes", require("../routes/footnote-notes"));
  return app;
}

function request(app, { method, path: reqPath, body, cookie }) {
  return createTestServer(app).then(
    ({ server, port }) =>
      new Promise((resolve, reject) => {
        const bodyStr = body !== undefined ? JSON.stringify(body) : "";
        const headers = {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(bodyStr),
        };
        if (cookie) headers.Cookie = cookie;
        const req = http.request(
          { hostname: "127.0.0.1", port, path: reqPath, method, headers },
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
        req.on("error", (err) => closeTestServer(server).then(() => reject(err)));
        if (bodyStr) req.write(bodyStr);
        req.end();
      }),
  );
}

function authCookie() {
  return `sid=${encodeURIComponent(requireAuth.createSession("test"))}`;
}

// A witness whose description holds the given document value (object or raw text).
function insertWitness(code, description) {
  const { lastInsertRowid } = testDb
    .prepare(
      `INSERT INTO witnesses (witness_type, witness_code, slug, title, description, description_plain)
       VALUES ('internal', ?, ?, ?, ?, ?)`,
    )
    .run(code, code.toLowerCase(), `Witness ${code}`, description, "");
  return Number(lastInsertRowid);
}

const doc = (...nodes) => JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content: nodes }] });
const note = (text, noteId) => ({ type: "footnote", text, ...(noteId === undefined ? {} : { noteId }) });

function storedBody(id) {
  return JSON.parse(testDb.prepare("SELECT description FROM witnesses WHERE id = ?").get(id).description);
}

function footnotesOf(id) {
  return storedBody(id).blocks[0].content.filter((node) => node.type === "footnote");
}

function plainOf(id) {
  return testDb.prepare("SELECT description_plain FROM witnesses WHERE id = ?").get(id).description_plain;
}

function createNote(app, text) {
  return request(app, { method: "POST", path: "/footnote-notes", body: { text }, cookie: authCookie() });
}

beforeEach(() => {
  testDb.exec("DELETE FROM witnesses; DELETE FROM footnote_notes");
  testDb.exec("DELETE FROM sqlite_sequence WHERE name IN ('witnesses', 'footnote_notes')");
  regenerateCalls.length = 0;
  clearAuthSessions();
});

afterEach(() => clearAuthSessions());

describe("footnote note routes need a session", () => {
  const routes = [
    { method: "GET", path: "/footnote-notes" },
    { method: "POST", path: "/footnote-notes", body: { text: "A note." } },
    { method: "PUT", path: "/footnote-notes/1", body: { text: "A note." } },
    { method: "DELETE", path: "/footnote-notes/1" },
  ];

  for (const route of routes) {
    test(`${route.method} ${route.path} answers 401 without a session cookie`, async () => {
      const response = await request(createApp(), route);
      assert.equal(response.status, 401);
    });

    test(`${route.method} ${route.path} passes through with a valid session`, async () => {
      const app = createApp();
      const created = await createNote(app, "Seed note.");
      const id = created.body.note.id;
      const path = route.path.replace("/1", `/${id}`);
      const response = await request(app, { ...route, path, cookie: authCookie() });
      assert.notEqual(response.status, 401);
      assert.ok(response.status < 400, `expected success, got ${response.status}`);
    });
  }
});

describe("footnote note writes", () => {
  test("POST rejects blank text with a 400 that names text", async () => {
    const response = await request(createApp(), {
      method: "POST",
      path: "/footnote-notes",
      body: { text: "   " },
      cookie: authCookie(),
    });
    assert.equal(response.status, 400);
    assert.equal(response.body.error.context.field, "text");
  });

  test("PUT answers 404 for a note that does not exist", async () => {
    const response = await request(createApp(), {
      method: "PUT",
      path: "/footnote-notes/999",
      body: { text: "Anything." },
      cookie: authCookie(),
    });
    assert.equal(response.status, 404);
  });

  test("GET lists stored notes, newest first, from a bounded list", async () => {
    const app = createApp();
    await createNote(app, "First.");
    await createNote(app, "Second.");
    const response = await request(app, { method: "GET", path: "/footnote-notes", cookie: authCookie() });
    assert.deepEqual(
      response.body.map((row) => row.text),
      ["Second.", "First."],
    );
  });
});

describe("POST links the copies already on records", () => {
  test("a matching inline footnote gets the new noteId, a different one does not", async () => {
    const witnessId = insertWitness("IW-001", doc(note("Same text."), note("Other text.")));
    const app = createApp();
    const created = await createNote(app, "Same text.");

    assert.equal(created.status, 201);
    assert.equal(created.body.recordsChanged, 1);
    const [linked, untouched] = footnotesOf(witnessId);
    assert.equal(linked.noteId, created.body.note.id);
    assert.equal(linked.text, "Same text.");
    assert.equal("noteId" in untouched, false);
  });

  test("a footnote already linked to another note is left alone", async () => {
    const witnessId = insertWitness("IW-002", doc(note("Shared.", 77)));
    const created = await createNote(createApp(), "Shared.");
    assert.equal(created.body.recordsChanged, 0);
    assert.equal(footnotesOf(witnessId)[0].noteId, 77);
  });
});

describe("PUT gives new text to every node that cites the note", () => {
  test("each cited node gets the text, the shadow is re-derived, and the page step runs", async () => {
    const app = createApp();
    const created = await createNote(app, "Old text.");
    const id = created.body.note.id;
    const witnessId = insertWitness("IW-003", doc(note("Old text.", id), note("Keep.")));

    const response = await request(app, {
      method: "PUT",
      path: `/footnote-notes/${id}`,
      body: { text: "New text." },
      cookie: authCookie(),
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.note.text, "New text.");
    assert.equal(response.body.recordsChanged, 1);
    const [cited, other] = footnotesOf(witnessId);
    assert.deepEqual(cited, { type: "footnote", text: "New text.", noteId: id });
    assert.equal(other.text, "Keep.");
    assert.match(plainOf(witnessId), /New text\./);
    assert.deepEqual(regenerateCalls, [[{ table: "witnesses", id: witnessId }]]);
  });

  test("a stored body that does not validate is skipped and logged, never overwritten", async () => {
    const app = createApp();
    const created = await createNote(app, "Old.");
    const id = created.body.note.id;
    // A version this build does not read, holding a cited footnote, so the
    // record is found by the footnote filter and then refused.
    const brokenBody = JSON.stringify({
      version: 2,
      blocks: [{ type: "paragraph", content: [note("Old.", id)] }],
    });
    const brokenId = insertWitness("IW-004", brokenBody);
    insertWitness("IW-005", doc(note("Old.", id)));

    const logged = [];
    const originalError = console.error;
    console.error = (...args) => logged.push(args.join(" "));
    try {
      const response = await request(app, {
        method: "PUT",
        path: `/footnote-notes/${id}`,
        body: { text: "New." },
        cookie: authCookie(),
      });
      assert.equal(response.body.recordsChanged, 1);
    } finally {
      console.error = originalError;
    }

    const broken = testDb.prepare("SELECT description FROM witnesses WHERE id = ?").get(brokenId);
    assert.equal(broken.description, brokenBody);
    assert.ok(logged.some((line) => line.includes(`witnesses ${brokenId}`)));
  });
});

describe("DELETE keeps the text and drops the noteId", () => {
  test("each cited node keeps its text and loses noteId", async () => {
    const app = createApp();
    const created = await createNote(app, "Gone soon.");
    const id = created.body.note.id;
    const witnessId = insertWitness("IW-006", doc(note("Gone soon.", id)));

    const response = await request(app, {
      method: "DELETE",
      path: `/footnote-notes/${id}`,
      cookie: authCookie(),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { id, recordsChanged: 1 });
    assert.deepEqual(footnotesOf(witnessId), [{ type: "footnote", text: "Gone soon." }]);
    const gone = testDb.prepare("SELECT id FROM footnote_notes WHERE id = ?").get(id);
    assert.equal(gone, undefined);
  });
});

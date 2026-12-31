const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { format } = require("node:util");
const express = require("express");
const { createTestDb } = require("./helpers/db");

const db = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: db };

const { createTestServer, closeTestServer } = require("./helpers/test-server");

let server;
let base;

before(async () => {
  const app = express();
  app.use(require("../middleware/security-headers"));
  app.use("/redirects", require("../routes/redirects"));
  const started = await createTestServer(app);
  server = started.server;
  base = `http://127.0.0.1:${started.port}/redirects`;
});

after(async () => {
  await closeTestServer(server);
});

const ask = (path) => fetch(base + path, { redirect: "manual" });

const addEvidence = (slug, published) =>
  db.prepare("INSERT INTO evidence (title, slug, published_draft) VALUES (?, ?, ?)").run(slug, slug, published).lastInsertRowid;

const rename = (id, slug) => db.prepare("UPDATE evidence SET slug = ? WHERE id = ?").run(slug, id);

describe("/redirects", () => {
  test("an address renamed twice redirects to the current one, with or without .html", async () => {
    const id = addEvidence("first", 1);
    rename(id, "second");
    rename(id, "third");
    for (const path of ["/evidence/first", "/evidence/second.html"]) {
      const res = await ask(path);
      assert.equal(res.status, 301, path);
      assert.equal(res.headers.get("location"), "/evidence/third", path);
      assert.equal(res.headers.get("cache-control"), "public, max-age=60", path);
    }
  });

  test("an unpublished or deleted record does not redirect", async () => {
    const id = addEvidence("draft-old", 0);
    rename(id, "draft-new");
    assert.equal((await ask("/evidence/draft-old")).status, 404);

    db.prepare("UPDATE evidence SET published_draft = 1 WHERE id = ?").run(id);
    assert.equal((await ask("/evidence/draft-old")).status, 301);
    db.prepare("DELETE FROM evidence WHERE id = ?").run(id);
    assert.equal((await ask("/evidence/draft-old")).status, 404);
  });

  test("a slug changed back does not loop", async () => {
    const id = addEvidence("home", 1);
    rename(id, "away");
    rename(id, "home");
    assert.equal((await ask("/evidence/home")).status, 404);
    assert.equal((await ask("/evidence/away")).headers.get("location"), "/evidence/home");
  });

  test("an evidence PURL answers 302 to the present address, also after a rename", async () => {
    const id = addEvidence("purl-first", 1);
    assert.equal((await ask(`/id/evidence/${id}`)).headers.get("location"), "/evidence/purl-first");
    rename(id, "purl-second");
    const res = await ask(`/id/evidence/${id}`);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "/evidence/purl-second");
  });

  test("a PURL of a draft, a deleted or an impossible number answers 404", async () => {
    const draft = addEvidence("purl-draft", 0);
    const gone = addEvidence("purl-gone", 1);
    db.prepare("DELETE FROM evidence WHERE id = ?").run(gone);
    for (const number of [draft, gone, 99999999, 0, "abc", "1.5"]) {
      assert.equal((await ask(`/id/evidence/${number}`)).status, 404, String(number));
    }
  });

  test("each challenge type redirects only under its own prefix", async () => {
    const id = db.prepare("INSERT INTO challenges (challenge_title, slug, academic_popular, published_draft) VALUES ('t', 'old', 'popular', 1)").run().lastInsertRowid;
    db.prepare("UPDATE challenges SET slug = 'new' WHERE id = ?").run(id);
    assert.equal((await ask("/debate/popular-challenges/old")).headers.get("location"), "/debate/popular-challenges/new");
    assert.equal((await ask("/debate/academic-challenges/old")).status, 404);
  });

  test("a failure is logged whole when the address holds format characters", async (t) => {
    const log = t.mock.method(console, "error", () => {});
    t.mock.method(require("../models/redirect.model"), "findNewAddress", () => {
      throw new Error("disk gone");
    });
    assert.equal((await ask("/evidence/caf%c3%a9")).status, 500);
    const line = format(...log.mock.calls[0].arguments);
    assert.match(line, /^GET \/redirects\/evidence\/caf%c3%a9 failed: Error: disk gone/);
  });

  test("an unknown or malformed address answers 404", async () => {
    for (const path of ["/evidence/never-was", "/nowhere/first", "/evidence/%zz", "/"]) {
      assert.equal((await ask(path)).status, 404, path);
    }
  });
});

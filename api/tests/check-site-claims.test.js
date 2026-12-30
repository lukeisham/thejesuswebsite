// Smoke tests for api/scripts/check-site-claims.js, on invented pages and a fake fetch.

const { test } = require("node:test");
const assert = require("node:assert/strict");

const { statedCounts, headDescriptions, checkRepo, checkLive } = require("../scripts/check-site-claims");

const page = (description, body = "") =>
  `<meta name="description" content="${description}"><meta property="og:description" content="${description}">${body}`;

function repo(changes = {}) {
  const files = {
    "frontend/index.html": page("presenting 3 historical records"),
    "frontend/assets/js/utils/site-meta.js": 'const DEFAULT_DESCRIPTION =\n  "presenting 3 historical records";',
    "database/schema.sql": "INSERT INTO site_settings (id) VALUES (1, 'Name', 'presenting 3 historical records', 'x');",
    "frontend/debate/historiography/index.html": page("Eight historiography essays, one per period"),
    ...changes,
  };
  return (file) => files[file];
}

function fakeSite({ total, saved }) {
  const home = page("presenting 3 historical records");
  const essays = page("Eight essays, one per period");
  return async (url) => {
    const { pathname } = new URL(url);
    const bodies = {
      "/": home,
      "/debate/historiography/": essays,
      "/api/evidence": { total },
      "/api/historiography": { total: 8 },
      "/api/site-settings": { description: saved },
    };
    return { ok: true, text: async () => bodies[pathname], json: async () => bodies[pathname] };
  };
}

test("reads numbers written as digits and as words", () => {
  assert.deepEqual(statedCounts("It presents 12 historical points"), [12]);
  assert.deepEqual(headDescriptions('<meta name="description" content="a > b">'), { description: "a > b" });
});

test("files that agree pass", () => {
  assert.deepEqual(checkRepo(repo(), ["frontend/index.html"]), []);
});

test("a tag or a count that differs is reported", () => {
  const read = repo({
    "frontend/index.html": '<meta name="description" content="presenting 4 historical records"><meta property="og:description" content="other">',
  });
  const failures = checkRepo(read, ["frontend/index.html"]).join("\n");
  assert.match(failures, /description tags differ/);
  assert.match(failures, /different counts of evidence records/);
  assert.match(failures, /default site description differs/);
});

test("a live site that agrees passes", async () => {
  const fetchImpl = fakeSite({ total: 3, saved: "presenting 3 historical records" });
  assert.deepEqual(await checkLive({ site: "http://site.test", fetchImpl }), []);
});

test("a stale live count and a different saved description are reported", async () => {
  const failures = await checkLive({ site: "http://site.test", fetchImpl: fakeSite({ total: 4, saved: "other" }) });
  assert.equal(failures.length, 2);
  assert.match(failures[0], /states 3 for evidence records, and \/api\/evidence publishes 4/);
  assert.match(failures[1], /different descriptions/);
});

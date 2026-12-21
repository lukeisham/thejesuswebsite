// Guide test for setup/ARCHITECTURE/debate-and-historiography-records.md
// ("Cross-module behaviour", rows 1 to 4).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "is rejected" tests feed
// each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/debate-and-historiography-records.md";
const model = read("api/models/response.model.js");
const pageScript = read("frontend/assets/js/response-detail.js");
const schema = read("database/schema.sql");
const validator = read("api/lib/journal-field-validation.js");
const route = read("api/routes/responses.js");
const listPage = read("admin/historiography/index.html");
const newPage = read("admin/historiography/new.html");
const editPage = read("admin/historiography/edit-[id].html");
const challengeListHelper = read("admin/debate/challenge-list.js");
const challengeModels = ["popular", "academic"].map((kind) => read(`api/models/${kind}-challenges.model.js`));

const found = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);
const block = (text, pattern) => text.match(pattern)?.[1] ?? "";
const same = (a, b) => a.length > 0 && [...a].sort().join() === [...b].sort().join();

// ── Row 1 ────────────────────────────────────────────────────────────────────

const ALIASES = ["c.challenge_title", "c.slug AS challenge_slug", "c.academic_popular AS challenge_type"];

/** Row 1: the detail read selects the three names the page reads, from published challenges. */
function suppliesChallenge(modelText, scriptText) {
  const sql = modelText.replace(/\s+/g, " ");
  return (
    ALIASES.every((alias) => sql.includes(alias)) &&
    sql.includes("LEFT JOIN challenges c ON c.id = r.challenge_id AND c.published_draft = 1") &&
    ["challenge_title", "challenge_slug", "challenge_type"].every((name) => scriptText.includes(`response.${name}`))
  );
}

describe(`${GUIDE} row 1: the challenge of a response`, () => {
  test("the model supplies what the page reads", () => {
    assert.ok(suppliesChallenge(model, pageScript), `The challenge fields differ. Rule: ${GUIDE}, row 1.`);
  });

  test("a renamed field or an unfiltered join is rejected", () => {
    assert.ok(!suppliesChallenge(model.replace("AS challenge_type", "AS kind"), pageScript));
    assert.ok(!suppliesChallenge(model.replace(" AND c.published_draft = 1", ""), pageScript));
  });
});

// ── Row 2 ────────────────────────────────────────────────────────────────────

const checkPeriods = (text) =>
  found(block(text, /historiography_period IN \(([\s\S]*?)\)/), /'([\w-]+)'/g);

const periodLists = ({ rules, list, create, edit }) => [
  found(block(rules, /const HISTORIOGRAPHY_PERIODS = \[([\s\S]*?)\];/), /"([\w-]+)"/g),
  found(block(list, /var PERIOD_LABELS = \{([\s\S]*?)\};/), /^\s*"?([\w-]+)"?:/gm),
  found(block(create, /name="historiography_period"([\s\S]*?)<\/select>/), /<option value="([\w-]+)"/g),
  found(block(edit, /var PERIOD_OPTIONS = \[([\s\S]*?)\n\s*\];/), /\[\s*"([\w-]+)",/g),
];

const periodSources = { rules: validator, list: listPage, create: newPage, edit: editPage };
const periodsAgree = (sources) =>
  periodLists(sources).every((list) => same(list, checkPeriods(schema)));

describe(`${GUIDE} row 2: historiography periods`, () => {
  test("the validator, the admin pages and the CHECK agree", () => {
    assert.ok(periodsAgree(periodSources), `The periods differ. Rule: ${GUIDE}, row 2.`);
  });

  for (const key of Object.keys(periodSources)) {
    test(`a missing period in the ${key} source is rejected`, () => {
      const short = periodSources[key].replace(/third-quest/g, "");
      assert.ok(!periodsAgree({ ...periodSources, [key]: short }));
    });
  }
});

// ── Row 3 ────────────────────────────────────────────────────────────────────

/** Row 3: the CHECK exists, and each write route asks the same question before the model. */
function refusesUnlinkedPublish(routeText, schemaText) {
  const guards = routeText.match(/= isPublishedWithoutChallenge\(req\.body/g) ?? [];
  return schemaText.includes("CHECK (published_draft = 0 OR challenge_id IS NOT NULL)") && guards.length === 2;
}

describe(`${GUIDE} row 3: a published response has a challenge`, () => {
  test("both write routes mirror the CHECK", () => {
    assert.ok(refusesUnlinkedPublish(route, schema), `A write route lacks the check. Rule: ${GUIDE}, row 3.`);
  });

  test("a route without the check is rejected", () => {
    assert.ok(!refusesUnlinkedPublish(route.replace("= isPublishedWithoutChallenge(req.body", "= false"), schema));
  });
});

// ── Row 4 ────────────────────────────────────────────────────────────────────

/** Row 4: the helper reads both admin lists, and each list is every row of its kind. */
function offersEveryChallenge(helperText, modelTexts) {
  const body = helperText.match(/Admin\.getAllChallenges = [\s\S]*?\n};/)?.[0] ?? "";
  const reads = found(body, /Admin\.api\.get\("([^"]+)"\)/g);
  const unfiltered = modelTexts.every((text) => {
    const list = text.match(/function getAllAdmin\(\) \{[\s\S]*?\n}/)?.[0] ?? "";
    return list.includes(".all(") && !list.includes("published_draft = 1");
  });
  return same(reads, ["/popular-challenges/admin", "/academic-challenges/admin"]) && unfiltered;
}

describe(`${GUIDE} row 4: the response editors offer every challenge`, () => {
  test("the helper reads both admin lists", () => {
    assert.ok(offersEveryChallenge(challengeListHelper, challengeModels), `The challenge list is incomplete. Rule: ${GUIDE}, row 4.`);
  });

  test("a public list or a published filter is rejected", () => {
    const publicRead = challengeListHelper.replace('"/popular-challenges/admin"', '"/popular-challenges"');
    assert.ok(!offersEveryChallenge(publicRead, challengeModels));
    const filtered = challengeModels.map((text) =>
      text.replace(/(function getAllAdmin\(\) \{)/, "$1 // published_draft = 1\n"),
    );
    assert.ok(!offersEveryChallenge(challengeListHelper, filtered));
  });
});

// ── Pictures guide rows (plan §2.10) ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/debate-and-historiography-records.md";
  const FILES_PIC = {"resp": "api/models/response.model.js", "hist": "api/models/historiography.model.js", "journal": "api/lib/journal-field-validation.js", "guide": "setup/ARCHITECTURE/debate-and-historiography-records.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.resp.includes("response_thumbnail_alt") && t.resp.includes("response_thumbnail_thumb_path") &&
    t.hist.includes("historiography_thumbnail_alt") && t.hist.includes("historiography_thumbnail_thumb_path") &&
    t.journal.includes("response_thumbnail:") && t.journal.includes("historiography_thumbnail:") &&
    t.guide.includes("challenge_picture_credit"));
  describe(`${GUIDE_PIC} row 6: response and historiography thumbnails in models, journal specs and list reads`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 6: response and historiography thumbnails in models, journal specs and list reads.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 6: response and historiography thumbnails in models, journal specs and list reads.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["hist", "historiography_thumbnail_thumb_path", "historiography_thumbnail"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 6: response and historiography thumbnails in models, journal specs and list reads.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 6: response and historiography thumbnails in models, journal specs and list reads.`);
      }
    });
  });
}

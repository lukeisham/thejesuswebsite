// Guide test for setup/ARCHITECTURE/site-settings.md ("Cross-module behaviour", rows 1 to 6).
// api/tests/check-site-claims.test.js covers the linter that rows 7 and 8 name.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/site-settings.md";
const SCHEMA = "database/schema.sql";
const PATCH = "frontend/assets/js/utils/site-meta.js";
const MODEL = "api/models/site-settings.model.js";
const GENERATOR = "api/services/page-generator.js";
const PAGE = "admin/settings/index.html";
const FIELDS = ["title", "description", "og_image"];

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** The title, description and image that the schema seeds, or [] when no seed is found. */
function seedValues(schemaText) {
  const seed = schemaText.match(/INSERT INTO site_settings[^;]*?VALUES\s*\(\s*1,\s*'([^']*)',\s*'([^']*)',\s*'([^']*)'/);
  return seed ? seed.slice(1) : [];
}

function patchDefaults(patchText) {
  return ["TITLE", "DESCRIPTION", "OG_IMAGE"].map(
    (name) => patchText.match(new RegExp(`const DEFAULT_${name} =\\s*"([^"]*)"`))?.[1],
  );
}

function rowOneHolds(schemaText, patchText) {
  const seeded = seedValues(schemaText);
  return seeded.length === 3 && JSON.stringify(seeded) === JSON.stringify(patchDefaults(patchText));
}

function columnList(text, constant) {
  const list = text.match(new RegExp(`const ${constant} = ["']([^"']+)["']`))?.[1] ?? "";
  return list.split(",").map((c) => c.trim());
}

function rowTwoHolds(modelText, generatorText, patchText) {
  const read = patchText.match(/const \{([^}]*)\} = settings;/)?.[1] ?? "";
  return FIELDS.every(
    (field) =>
      columnList(modelText, "ALL_COLUMNS").includes(field) &&
      columnList(generatorText, "SETTINGS_COLUMNS").includes(field) &&
      new RegExp(`\\b${field}\\b`).test(read),
  );
}

function rowThreeHolds(pageText) {
  const passkey = pageText.indexOf('src="../assets/js/passkey.js"');
  const credentials = pageText.indexOf('src="../assets/js/admin-credentials.js"');
  return passkey !== -1 && credentials > passkey;
}

/** Row 4: the editors script is loaded, and the event fires only for the owner. */
function rowFourHolds(pageText) {
  return (
    pageText.includes('src="../assets/js/admin-editors.js"') &&
    /if \(me\.owner\) \{[\s\S]*?new CustomEvent\("settings:owner"/.test(pageText)
  );
}

describe(`${GUIDE} cross-module behaviour`, () => {
  test(`row 4: the settings page shows editors to the owner only`, () => {
    const page = read("admin/settings/index.html");
    assert.ok(rowFourHolds(page), `admin/settings/index.html must load admin-editors.js and fire settings:owner for the owner. Rule: ${GUIDE}, row 4.`);
    assert.ok(!rowFourHolds(page.replace("if (me.owner)", "if (true)")), "The check accepted a page that shows editors to everyone.");
  });

  test(`row 1: ${PATCH} defaults equal the seed in ${SCHEMA}`, () => {
    assert.ok(rowOneHolds(read(SCHEMA), read(PATCH)), `A default in ${PATCH} differs from the site_settings seed in ${SCHEMA}. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: the three setting names match in each reader", () => {
    assert.ok(rowTwoHolds(read(MODEL), read(GENERATOR), read(PATCH)), `${MODEL}, ${GENERATOR} and ${PATCH} do not all name ${FIELDS.join(", ")}. Rule: ${GUIDE}, row 2.`);
  });

  test(`row 3: ${PAGE} loads passkey.js before admin-credentials.js`, () => {
    assert.ok(rowThreeHolds(read(PAGE)), `${PAGE} must load passkey.js, then admin-credentials.js. Rule: ${GUIDE}, row 3.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a changed default title is rejected", () => {
    const altered = read(PATCH).replace('DEFAULT_TITLE = "The Jesus Website"', 'DEFAULT_TITLE = "Another"');
    assert.ok(!rowOneHolds(read(SCHEMA), altered));
  });

  test("row 2: a column missing from the page generator is rejected", () => {
    const altered = read(GENERATOR).replace('SETTINGS_COLUMNS = "id, title, description, og_image"', 'SETTINGS_COLUMNS = "id, title"');
    assert.ok(!rowTwoHolds(read(MODEL), altered, read(PATCH)));
  });

  test("row 3: a page without passkey.js is rejected", () => {
    assert.ok(!rowThreeHolds(read(PAGE).replace("js/passkey.js", "js/other.js")));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/site-settings.md";
  const FILES_PIC = {"page": "admin/settings/index.html", "picker": "admin/assets/js/admin-image-picker.js", "guide": "setup/ARCHITECTURE/site-settings.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.page.includes("AdminImagePicker.mount") && t.page.includes("og_image") &&
    t.picker.includes("/assets/") && t.guide.includes("legacy external URL"));
  describe(`${GUIDE_PIC} row 5: OG image through the Pictures picker, legacy external URL shown until replaced`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 5: OG image through the Pictures picker, legacy external URL shown until replaced.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 5: OG image through the Pictures picker, legacy external URL shown until replaced.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["page", "AdminImagePicker.mount", "AdminImagePicker.render"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 5: OG image through the Pictures picker, legacy external URL shown until replaced.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 5: OG image through the Pictures picker, legacy external URL shown until replaced.`);
      }
    });
  });
}

// ── Row 6: one evidence record total ────────────────────────────

// A column DEFAULT in the schema says "about", so the shared pattern skips it.
const { statedCounts } = require("../scripts/check-site-claims");

const HOME = "frontend/index.html";

function rowSixHolds(texts) {
  const perFile = texts.map((text) => statedCounts(text));
  return perFile.every((counts) => counts.length > 0) && new Set(perFile.flat()).size === 1;
}

describe(`${GUIDE} row 6: one evidence record total`, () => {
  const texts = () => [HOME, PATCH, SCHEMA].map(read);

  test(`${HOME}, ${PATCH} and ${SCHEMA} state the same total`, () => {
    const found = [HOME, PATCH, SCHEMA].map((file) => `${file}: ${statedCounts(read(file)).join(", ")}`);
    assert.ok(rowSixHolds(texts()), `The totals differ (${found.join("; ")}). Rule: ${GUIDE}, row 6.`);
  });

  test("a different total on one page is rejected", () => {
    const [home, ...rest] = texts();
    assert.ok(!rowSixHolds([home.replace(/presents \d+ historical/, "presents 1 historical"), ...rest]));
  });
});

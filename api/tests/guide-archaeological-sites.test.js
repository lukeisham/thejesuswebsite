const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(REPO, file), "utf8");
const GUIDE = "setup/ARCHITECTURE/archaeological-sites.md";

const model = read("api/models/site.model.js");
const page = read("frontend/assets/js/site-detail.js");
const template = read("frontend/evidence/sites/[slug].html");

const lookedUp = [...page.matchAll(/byId\("([\w-]+)"\)/g)].map((m) => m[1]);
const missingIds = (html) => lookedUp.filter((id) => !html.includes(`id="${id}"`));
const publicReadsFiltered = (text) =>
  [...text.matchAll(/WHERE (?:s\.slug = \? AND )?s\.published_draft = 1/g)].length === 2;

describe(GUIDE, () => {
  test("row 1: publishing reaches the model", () => {
    assert.match(model, /"published_draft"/, `api/models/site.model.js. Rule: ${GUIDE}, row 1.`);
    assert.match(read("api/routes/publish.js"), /sites: siteModel/, `api/routes/publish.js. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: both public reads are published only", () => {
    assert.ok(publicReadsFiltered(model), `api/models/site.model.js. Rule: ${GUIDE}, row 2.`);
    assert.ok(!publicReadsFiltered(model.replace("s.published_draft = 1", "1")));
  });

  test("row 3: the Sites list is derived and links to the site pages", () => {
    const resources = read("api/models/resource.model.js");
    assert.match(resources, /'\/evidence\/sites\/' \|\| s\.slug/, `api/models/resource.model.js. Rule: ${GUIDE}, row 3.`);
    assert.match(resources, /DERIVED_LIST_KEYS = \[[^\]]*'sites'/, `api/models/resource.model.js. Rule: ${GUIDE}, row 3.`);
  });

  test("row 4: the template has every id the script looks up", () => {
    assert.ok(lookedUp.length > 0, "No byId() call found.");
    assert.deepEqual(missingIds(template), [], `frontend/evidence/sites/[slug].html. Rule: ${GUIDE}, row 4.`);
    assert.notDeepEqual(missingIds(template.replaceAll('id="site-facts"', "")), []);
  });

  test("row 6: the search values are the same in all four files", () => {
    const { COUNTRIES, PERIODS, FIND_TYPES } = require("../models/site.model");
    const editor = read("admin/assets/js/admin-sites.js");
    const list = read("frontend/assets/js/sites.js");
    const html = read("frontend/resources/sites.html");
    const options = (id) => [...html.match(new RegExp(`id="${id}"[\\s\\S]*?</select>`))[0].matchAll(/value="([^"]+)"/g)].map((m) => m[1]);
    const rule = `Rule: ${GUIDE}, row 6.`;
    for (const [id, values] of [["sites-country", COUNTRIES], ["sites-period", PERIODS], ["sites-finds", FIND_TYPES]]) {
      assert.deepEqual(options(id), values, `frontend/resources/sites.html ${id}. ${rule}`);
      assert.ok(editor.includes(JSON.stringify(values).replaceAll(",", ", ")), `admin/assets/js/admin-sites.js. ${rule}`);
    }
    for (const value of [...PERIODS, ...FIND_TYPES]) {
      assert.match(list, new RegExp(`(?:"${value}"|\\b${value}):`), `frontend/assets/js/sites.js lacks ${value}. ${rule}`);
    }
  });

  test("row 7: the photo credit reaches the page", () => {
    assert.match(model, /p\.credit AS image_credit/, `api/models/site.model.js. Rule: ${GUIDE}, row 7.`);
    assert.match(page, /showCredit\(site\.image_credit\)/, `frontend/assets/js/site-detail.js. Rule: ${GUIDE}, row 7.`);
  });

  test("row 9: both pages take the register order from one list, before Pleiades", () => {
    const list = read("frontend/assets/js/sites.js");
    const ordered = (js) => js.lastIndexOf("SITE_REGISTERS") > 0 && /SITE_REGISTERS[\s\S]*site\.pleiades_number/.test(js.slice(js.indexOf("export function site")));
    assert.match(list, /SITE_REGISTERS = \[\s*\["IAA site"/, `frontend/assets/js/sites.js. Rule: ${GUIDE}, row 9.`);
    assert.ok(ordered(list), `frontend/assets/js/sites.js. Rule: ${GUIDE}, row 9.`);
    assert.ok(ordered(page), `frontend/assets/js/site-detail.js. Rule: ${GUIDE}, row 9.`);
    assert.ok(!ordered(page.replaceAll("SITE_REGISTERS", "OTHER")));
  });

  test("row 5: the slug is the segment after urlPattern", () => {
    const { CONTENT_PAGES } = require("../config/content-pages");
    const depth = CONTENT_PAGES.sites.urlPattern.split("/").filter(Boolean).length;
    assert.match(page, new RegExp(`getSegment\\(${depth}\\)`), `frontend/assets/js/site-detail.js. Rule: ${GUIDE}, row 5.`);
  });
});

describe("setup/ARCHITECTURE/archaeological-sites.md row 8: list thumbnails", () => {
  const source = () => fs.readFileSync(path.join(__dirname, "..", "..", "frontend/assets/js/sites.js"), "utf8");
  const linked = (js) => /<a href="\$\{href\}"[^>]*\n?\s*><img class="card-thumbnail"/.test(js);
  test("the thumbnail on the Sites list links to the site page", () => {
    assert.ok(linked(source()), "archaeological-sites.md row 8: sites.js draws a thumbnail with no link.");
  });
  test("an unlinked thumbnail is rejected", () => {
    assert.equal(linked(source().replace('<a href="${href}" tabindex', "<span tabindex")), false);
  });
});

describe("setup/ARCHITECTURE/archaeological-sites.md row 7: the full-size link", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", "..", file), "utf8");
  const linked = (template, script) =>
    /<a class="figure-full" id="site-picture-link"[^>]*data-prerender-site-link>/.test(template) &&
    script.includes('byId("site-picture-link").href = site.image');
  test("the site picture links to the stored main copy", () => {
    const template = read("frontend/evidence/sites/[slug].html");
    const script = read("frontend/assets/js/site-detail.js");
    assert.ok(linked(template, script), "archaeological-sites.md row 7: the site picture has no link.");
    assert.equal(linked(template.replace("figure-full", "other"), script), false);
  });
});

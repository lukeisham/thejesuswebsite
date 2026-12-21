// Guide test for setup/ARCHITECTURE/news-and-blog-records.md ("Cross-module behaviour", rows 1 to 6).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "is rejected" tests feed
// each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/news-and-blog-records.md";
const model = read("api/models/blog-post.model.js");
const newsModel = read("api/models/news-article.model.js");
const listScripts = ["blog-list.js", "news-and-blog.js"].map((name) => read(`frontend/assets/js/${name}`));
const detailScript = read("frontend/assets/js/blog-detail.js");
const newsRoute = read("api/routes/news-articles.js");
const safeUrl = read("frontend/assets/js/utils/safe-url.js");
const modelHelpers = read("api/models/model-helpers.js");

// ── Row 1 ────────────────────────────────────────────────────────────────────

/** Column names of LIST_COLUMNS. A computed column counts by its alias. */
function listColumns(text) {
  const body = text.match(/const LIST_COLUMNS = \[([\s\S]*?)\]\.join/)?.[1] ?? "";
  return [...body.matchAll(/(?:"|AS )(\w+)["`],/g)].map((m) => m[1]);
}

const readByLists = (scripts) => [
  ...new Set(scripts.flatMap((s) => [...s.matchAll(/\bpost\.(\w+)/g)].map((m) => m[1]))),
];

const unsupplied = (modelText, scripts) => {
  const columns = listColumns(modelText);
  return readByLists(scripts).filter((name) => !columns.includes(name));
};

describe(`${GUIDE} row 1: list columns`, () => {
  test("the list read supplies each column the list scripts read", () => {
    assert.ok(readByLists(listScripts).length > 0, "The scan found no post column in the list scripts.");
    assert.deepEqual(unsupplied(model, listScripts), [], `A list script reads a missing column. Rule: ${GUIDE}, row 1.`);
    const columns = listColumns(model);
    assert.ok(!columns.includes("blog_content_format"), `The list read serves a format marker. Rule: ${GUIDE}, row 1.`);
    assert.ok(columns.includes("blog_content_plain"), `The list read drops the blog_content_plain excerpt prefix. Rule: ${GUIDE}, row 1.`);
    assert.ok(!columns.includes("blog_content"), `The list read serves the raw blog_content body. Rule: ${GUIDE}, row 1.`);
  });

  test("a dropped column is rejected", () => {
    assert.deepEqual(unsupplied(model.replace('    "blog_thumbnail",\n    "blog_thumbnail_alt",', '    "blog_thumbnail_alt",'), listScripts), ["blog_thumbnail"]);
    assert.deepEqual(unsupplied(model.replace("AS blog_content_plain", "AS excerpt"), listScripts), ["blog_content_plain"]);
    assert.ok(listColumns(model.replace('"blog_title",\n    "blog_date",', '"blog_title",\n    "blog_date",\n    "blog_content_format",')).includes("blog_content_format"));
    assert.ok(listColumns(model.replace("AS blog_content_plain", "AS blog_content")).includes("blog_content"));
  });
});

// ── Row 2 ────────────────────────────────────────────────────────────────────

/** Row 2: the detail assembly names each set that the article script reads. */
function detailSupplies(modelText, scriptText) {
  const assembly = modelText.match(/function assembleDetail\([\s\S]*?\n}\n/)?.[0] ?? "";
  return ["mla_sources", "identifiers"].every(
    (name) => assembly.includes(`    ${name}: `) && scriptText.includes(`post.${name}`),
  );
}

describe(`${GUIDE} row 2: detail sets`, () => {
  test("the detail read supplies the sources and identifiers", () => {
    assert.ok(detailSupplies(model, detailScript), `The detail names differ. Rule: ${GUIDE}, row 2.`);
  });

  test("a renamed set is rejected", () => {
    assert.ok(!detailSupplies(model.replace("    identifiers: ", "    ids: "), detailScript));
  });
});

// ── Row 3 ────────────────────────────────────────────────────────────────────

/** Scheme names in `new Set([...])` for a named constant, or "" when absent. */
function schemesOf(text, constName) {
  const list = text.match(new RegExp(`${constName} = new Set\\(\\[([^\\]]*)\\]\\)`))?.[1] ?? "";
  return list.replace(/["'\s]/g, "");
}

/** True when the handler span from `router.<verb>(` to the next route names the check. */
function handlerChecksUrl(routeText, verb) {
  const start = routeText.indexOf(`router.${verb}(`);
  if (start === -1) return false;
  const next = routeText.indexOf("\nrouter.", start + 1);
  const span = routeText.slice(start, next === -1 ? undefined : next);
  return span.includes("isAllowedNewsUrl(req.body.news_article_url)");
}

/** True when isAllowedNewsUrl refuses a trimmed bare host (a dot in the first segment, no scheme). */
function refusesBareHost(routeText) {
  const body = routeText.match(/function isAllowedNewsUrl\([\s\S]*?\n}\n/)?.[0] ?? "";
  return body.includes("/^(?![/#?]|\\.{1,2}\\/)[^/?#]*\\./.test(trimmed)");
}

/** Row 3: the write routes check the URL, with the scheme list that the render side uses. */
function urlGateHolds(routeText, safeUrlText) {
  const writeScheme = schemesOf(routeText, "ALLOWED_URL_PROTOCOLS");
  const renderScheme = schemesOf(safeUrlText, "ALLOWED_PROTOCOLS");
  return (
    writeScheme !== "" &&
    writeScheme === renderScheme &&
    handlerChecksUrl(routeText, "post") &&
    handlerChecksUrl(routeText, "put") &&
    refusesBareHost(routeText)
  );
}

describe(`${GUIDE} row 3: news URL scheme`, () => {
  test("the write routes check news_article_url against the render scheme list", () => {
    assert.ok(urlGateHolds(newsRoute, safeUrl), `The URL gate or its scheme list differs. Rule: ${GUIDE}, row 3.`);
  });

  test("a missing PUT check is rejected", () => {
    const putAt = newsRoute.indexOf("router.put(");
    const withoutPut = newsRoute.slice(0, putAt) + newsRoute.slice(putAt).replace("isAllowedNewsUrl(", "skip(");
    assert.notEqual(withoutPut, newsRoute);
    assert.ok(!urlGateHolds(withoutPut, safeUrl));
  });

  test("a missing bare-host refusal is rejected", () => {
    const withoutBareHost = newsRoute.replace("/^(?![/#?]|\\.{1,2}\\/)[^/?#]*\\./.test(trimmed)", "false");
    assert.notEqual(withoutBareHost, newsRoute);
    assert.ok(!urlGateHolds(withoutBareHost, safeUrl), `The bare-host refusal is missing. Rule: ${GUIDE}, row 3.`);
  });

  test("a scheme list that differs from the render side is rejected", () => {
    assert.ok(!urlGateHolds(newsRoute.replace("new Set(['http:', 'https:'])", "new Set(['http:'])"), safeUrl));
  });
});

// ── Row 4 ────────────────────────────────────────────────────────────────────

/** The statement that pagedOrBoundedList runs when it gets no page and no limit. */
function bareStatement(helpersText) {
  const body = helpersText.match(/function pagedOrBoundedList\([\s\S]*?\n}\n/)?.[0] ?? "";
  return body.match(/if \(page === undefined && limit === undefined\) \{\s*return ([^;]*);/)?.[1] ?? "";
}

/** A list model's getAllPublished hands both its bare and its paged read to the shared helper. */
function usesSharedHelper(modelText) {
  const publicList = modelText.match(/function getAllPublished\([\s\S]*?\n}\n/)?.[0] ?? "";
  return /\bpagedOrBoundedList,/.test(modelText) && /return pagedOrBoundedList\(/.test(publicList);
}

/** Row 4: each list model and the paginate clamp read the one shared cap. */
function capIsShared(modelTexts, helpersText) {
  const bare = bareStatement(helpersText);
  return (
    modelTexts.every(usesSharedHelper) &&
    helpersText.includes("module.exports = {\n  MAX_PAGE_LIMIT,") &&
    bare.includes("LIMIT ?") &&
    bare.endsWith(".all(...params, MAX_PAGE_LIMIT)") &&
    helpersText.includes("1), MAX_PAGE_LIMIT);")
  );
}

describe(`${GUIDE} row 4: shared bare-list cap`, () => {
  test("the bare lists and the paginate clamp use MAX_PAGE_LIMIT", () => {
    assert.ok(capIsShared([model, newsModel], modelHelpers), `The cap is not shared. Rule: ${GUIDE}, row 4.`);
  });

  test("a literal cap in the bare list is rejected", () => {
    const literal = modelHelpers.replace(".all(...params, MAX_PAGE_LIMIT)", ".all(...params, 500)");
    assert.notEqual(literal, modelHelpers);
    assert.ok(!capIsShared([model, newsModel], literal));
  });

  test("the shared cap in another statement does not count", () => {
    const elsewhere = modelHelpers.replace(".all(...params, MAX_PAGE_LIMIT)", ".all(...params, 500)") + "other.all(MAX_PAGE_LIMIT);\n";
    assert.ok(!capIsShared([model, newsModel], elsewhere));
  });

  test("a list model that bypasses the shared helper is rejected", () => {
    const bypass = newsModel.replace("return pagedOrBoundedList(", "return paginate(");
    assert.notEqual(bypass, newsModel);
    assert.ok(!capIsShared([model, bypass], modelHelpers));
  });

  test("a literal clamp in paginate is rejected", () => {
    assert.ok(!capIsShared([model, newsModel], modelHelpers.replace("1), MAX_PAGE_LIMIT);", "1), 500);")));
  });
});

// Each entry: the paged list page script, the api.js helper it calls, and the
// model whose public list it reads.
const PAGED_LISTS = [
  { script: "frontend/assets/js/blog-list.js", helper: "getBlogPosts", model: "api/models/blog-post.model.js" },
  { script: "frontend/assets/js/essays-list.js", helper: "getEssays", model: "api/models/essay.model.js" },
  { script: "frontend/assets/js/historiography-list.js", helper: "getHistoriography", model: "api/models/historiography.model.js" },
];

describe(`${GUIDE} row 5: public lists return list columns and are read page by page`, () => {
  for (const { script, helper, model } of PAGED_LISTS) {
    test(`${script} sends page and limit`, () => {
      const call = new RegExp(`${helper}\\(\\{[^}]*\\bpage\\b[^}]*\\blimit\\b[^}]*\\}\\)`);
      assert.match(
        read(script),
        call,
        `CORE-3, TEST-10: row 5: ${script} no longer calls ${helper}({ page, limit }). See ${GUIDE}.`,
      );
    });

    test(`${model} builds the public list from LIST_COLUMNS`, () => {
      assert.match(
        read(model),
        /const itemsSql =[^;]*SELECT \$\{LIST_COLUMNS\} FROM/,
        `CORE-3, TEST-10: row 5: the getAllPublished itemsSql in ${model} no longer selects LIST_COLUMNS. See ${GUIDE}.`,
      );
    });
  }
});

// ── Row 6 ────────────────────────────────────────────────────────────────────

const newsAdmin = read("admin/news/index.html");

/** The page publishes and unpublishes through the route, and no payload literal holds the state. */
const changesStateThroughRoute = (text) =>
  text.includes("Admin.publishItem('news-articles', article.id)") &&
  text.includes("Admin.unpublishItem('news-articles', articleData.id)") &&
  !/published_draft\s*:/.test(text) &&
  (text.match(/payload\.published_draft =/g) ?? []).length === 1;

describe(`${GUIDE} row 6: state changes through the publish route`, () => {
  test("the News page changes state only through the publish route", () => {
    assert.ok(changesStateThroughRoute(newsAdmin), `admin/news/index.html sends a state on a save. See ${GUIDE}, row 6.`);
  });

  test("an edit save that sends the state is rejected", () => {
    const altered = newsAdmin.replace("metadata_keywords:", "published_draft: 1, metadata_keywords:");
    assert.ok(!changesStateThroughRoute(altered));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/news-and-blog-records.md";
  const FILES_PIC = {"blog": "api/models/blog-post.model.js", "news": "api/models/news-article.model.js", "guide": "setup/ARCHITECTURE/news-and-blog-records.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.blog.includes("blog_thumbnail_alt") && t.blog.includes("blog_thumbnail_thumb_path") &&
    t.blog.includes("blog_thumbnail_effective_alt") && t.news.includes("news_article_thumbnail_alt") &&
    t.news.includes("news_article_thumbnail_thumb_path") && t.news.includes("news_article_thumbnail_effective_alt") &&
    t.guide.includes("legacy blog `hero_image`"));
  describe(`${GUIDE_PIC} row 8: thumbnail alt columns and list derivative and effective alt`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 8: thumbnail alt columns and list derivative and effective alt.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 8: thumbnail alt columns and list derivative and effective alt.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["blog", "blog_thumbnail_effective_alt", "blog_thumbnail_alt_only"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 8: thumbnail alt columns and list derivative and effective alt.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 8: thumbnail alt columns and list derivative and effective alt.`);
      }
    });
  });
}

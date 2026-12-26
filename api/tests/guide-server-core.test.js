// Guide test for setup/ARCHITECTURE/server-core.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names
// the rule, the file, and the guide. Each exception has a one-line reason.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const ERRORS = require("../lib/error-codes");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/server-core.md";
const PAGES_DIR = path.join(REPO, "frontend", "assets", "js");

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

// ── Row 1: detail pages compare against E-PERSIST-004 ─────────────────────────

const NOT_FOUND_CODE = "E-PERSIST-004";
const NOT_FOUND_COMPARE = `error.code === "${NOT_FOUND_CODE}"`;

// The detail-page scripts that the guide names, and the routes that serve
// each one.
const DETAIL_PAGES = {
  "evidence-detail.js": ["evidence.js"],
  "essay-detail.js": ["essays.js"],
  "blog-detail.js": ["blog-posts.js"],
  "response-detail.js": ["responses.js"],
  "historiography-detail.js": ["historiography.js"],
  "challenge-detail.js": ["academic-challenges.js", "popular-challenges.js"],
  "news-detail.js": ["news-articles.js"],
  "collection-detail.js": ["collections.js"],
  "site-detail.js": ["sites.js"],
  "record-detail.js": ["record-router.js"],
};

// Detail pages that do not compare the not-found code, with the reason.
const DETAIL_PAGE_EXCEPTIONS = {};

describe(`${GUIDE} row 1: not-found code ${NOT_FOUND_CODE}`, () => {
  test(`error-codes.js defines SQL_RECORD_NOT_FOUND as ${NOT_FOUND_CODE}`, () => {
    assert.equal(
      ERRORS.SQL_RECORD_NOT_FOUND?.code,
      NOT_FOUND_CODE,
      `api/lib/error-codes.js changed SQL_RECORD_NOT_FOUND. ` +
        `Update every detail-page script that compares "${NOT_FOUND_CODE}". ` +
        `Rule: ${GUIDE}, row 1.`
    );
  });

  for (const [page, routes] of Object.entries(DETAIL_PAGES)) {
    test(`frontend/assets/js/${page} compares ${NOT_FOUND_CODE}`, () => {
      const text = read(`frontend/assets/js/${page}`);
      assert.ok(
        text.includes(NOT_FOUND_COMPARE),
        `frontend/assets/js/${page} no longer contains ${NOT_FOUND_COMPARE}. ` +
          `A missing slug will show a load-failure toast instead of "not found". ` +
          `Rule: ${GUIDE}, row 1.`
      );
    });

    for (const route of routes) {
      test(`api/routes/${route} returns SQL_RECORD_NOT_FOUND for ${page}`, () => {
        const text = read(`api/routes/${route}`);
        assert.ok(
          text.includes("ERRORS.SQL_RECORD_NOT_FOUND"),
          `api/routes/${route} does not send ERRORS.SQL_RECORD_NOT_FOUND, ` +
            `but frontend/assets/js/${page} expects ${NOT_FOUND_CODE} for a missing slug. ` +
            `Rule: ${GUIDE}, row 1.`
        );
      });
    }
  }

  test("every detail page is in the guide's list or has an exception", () => {
    const pages = fs.readdirSync(PAGES_DIR).filter((f) => f.endsWith("-detail.js"));
    const unlisted = pages.filter(
      (f) => !DETAIL_PAGES[f] && !DETAIL_PAGE_EXCEPTIONS[f]
    );
    assert.deepEqual(
      unlisted,
      [],
      `New detail page(s) ${unlisted.join(", ")} found. Make each compare ${NOT_FOUND_COMPARE}, ` +
        `then add it to DETAIL_PAGES here and to the list in ${GUIDE}.`
    );
  });
});

const NGINX_HTTP = "deploy/nginx-http.conf";
const SECURITY_HEADERS = "api/middleware/security-headers.js";

// ── Row 3: the two page policies are equal ────────────────────────────────────

const POLICY_PATTERN = /"(default-src [^"]*)"/;

describe(`${GUIDE} row 3: nginx and the API send the same policy`, () => {
  test("both files hold a policy string", () => {
    assert.match(read(NGINX_HTTP), POLICY_PATTERN, `${NGINX_HTTP} has no policy string. Rule: ${GUIDE}, row 3.`);
    assert.match(read(SECURITY_HEADERS), POLICY_PATTERN, `${SECURITY_HEADERS} has no policy string. Rule: ${GUIDE}, row 3.`);
  });

  test("the policy strings are equal", () => {
    const nginxPolicy = read(NGINX_HTTP).match(POLICY_PATTERN)?.[1];
    const apiPolicy = read(SECURITY_HEADERS).match(POLICY_PATTERN)?.[1];
    assert.equal(
      nginxPolicy,
      apiPolicy,
      `${NGINX_HTTP} and ${SECURITY_HEADERS} send different policies. Edit both together. Rule: ${GUIDE}, row 3.`,
    );
  });
});

// ── Row 7: one stored-link check for news and resources ───────────────────────

const REQUEST_PARAMS = "api/lib/request-params.js";
const SAFE_URL = "frontend/assets/js/utils/safe-url.js";
const NEWS_ROUTE = "api/routes/news-articles.js";
const RESOURCE_ROUTE = "api/routes/resources.js";

/** Scheme names in `new Set([...])` for a named constant, or "" when absent. */
function schemesOf(text, constName) {
  const list = text.match(new RegExp(`${constName} = new Set\\(\\[([^\\]]*)\\]\\)`))?.[1] ?? "";
  return list.replace(/["'\s]/g, "");
}

/** True when the handler span from `router.<verb>(` to the next route names the check. */
function handlerChecksUrl(routeText, verb, field) {
  const start = routeText.indexOf(`router.${verb}(`);
  if (start === -1) return false;
  const next = routeText.indexOf("\nrouter.", start + 1);
  const span = routeText.slice(start, next === -1 ? undefined : next);
  return span.includes(`isAllowedUrl(req.body.${field})`);
}

/** Row 7: isAllowedUrl equals safeHref, and the news and resource writes call it. */
function urlCheckHolds(paramsText, safeUrlText, newsText, resourceText) {
  return (
    schemesOf(paramsText, "ALLOWED_URL_PROTOCOLS") !== "" &&
    schemesOf(paramsText, "ALLOWED_URL_PROTOCOLS") === schemesOf(safeUrlText, "ALLOWED_PROTOCOLS") &&
    paramsText.includes("function isAllowedUrl(value)") &&
    paramsText.includes("/^(?![/#?]|\\.{1,2}\\/)[^/?#]*\\./.test(trimmed)") &&
    handlerChecksUrl(newsText, "post", "news_article_url") &&
    handlerChecksUrl(newsText, "put", "news_article_url") &&
    handlerChecksUrl(resourceText, "post", "resource_url") &&
    handlerChecksUrl(resourceText, "put", "resource_url")
  );
}

describe(`${GUIDE} row 7: one stored-link check for news and resources`, () => {
  const params = read(REQUEST_PARAMS);
  const safeUrlText = read(SAFE_URL);
  const news = read(NEWS_ROUTE);
  const resources = read(RESOURCE_ROUTE);

  test("isAllowedUrl matches safeHref and both write routes call it", () => {
    assert.ok(urlCheckHolds(params, safeUrlText, news, resources), `The shared URL check or its callers differ. Rule: ${GUIDE}, row 7.`);
  });

  test("a missing resource PUT check is rejected", () => {
    const putAt = resources.indexOf("router.put(");
    const withoutPut = resources.slice(0, putAt) + resources.slice(putAt).replace("isAllowedUrl(", "skip(");
    assert.notEqual(withoutPut, resources);
    assert.ok(!urlCheckHolds(params, safeUrlText, news, withoutPut));
  });

  test("a scheme list that differs from safeHref is rejected", () => {
    assert.ok(!urlCheckHolds(params.replace('new Set(["http:", "https:"])', 'new Set(["http:"])'), safeUrlText, news, resources));
  });
});

// ── Manuscripts ──────────────────────────────────────────────────
const fsMs = require("fs");
const pathMs = require("path");
const readMs = (rel) => {
  const full = pathMs.resolve(__dirname, "..", "..", rel);
  return fsMs.existsSync(full) ? fsMs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (rule, file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE}, ${rule}.`;

const MS_CODES = ["INVALID_MANUSCRIPT_DATE", "DUPLICATE_MANUSCRIPT", "INVALID_MANUSCRIPT_LINK", "MANUSCRIPT_IN_USE"];
const registryShapeMs = (registry) =>
  MS_CODES.every((name) => {
    const entry = registry[name];
    return entry && ["code", "category", "httpStatus", "message", "detail", "severity"].every((k) => entry[k] !== undefined);
  });

describe(`${GUIDE} row 5: manuscript error codes`, () => {
  test("the four codes exist in error-codes.js with the registry shape", () => {
    const text = readMs("api/lib/error-codes.js");
    assert.ok(registryShapeMs(ERRORS), msgMs("row 5", "api/lib/error-codes.js", text, "INVALID_MANUSCRIPT_DATE"));
  });
  test("a missing or shapeless code is rejected", () => {
    const broken = { ...ERRORS };
    delete broken.MANUSCRIPT_IN_USE;
    assert.ok(!registryShapeMs(broken));
    assert.ok(!registryShapeMs({ ...ERRORS, DUPLICATE_MANUSCRIPT: { code: "E-X" } }));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/server-core.md";
  const FILES_PIC = {"route": "api/routes/pictures.js", "upload": "api/routes/uploads.js", "guide": "setup/ARCHITECTURE/server-core.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.route.includes("requireAuth") && t.route.includes("sendValidationError") &&
    t.route.includes("parseIdParam") && t.route.includes("validatePageParams") &&
    t.upload.includes("requireAuth") && t.guide.includes("Pictures uses the shared gate"));
  describe(`${GUIDE_PIC} row 6: Pictures as a user of the auth gate, error registry and request helpers`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 6: Pictures as a user of the auth gate, error registry and request helpers.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 6: Pictures as a user of the auth gate, error registry and request helpers.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["route", "requireAuth", "requireSession"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 6: Pictures as a user of the auth gate, error registry and request helpers.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 6: Pictures as a user of the auth gate, error registry and request helpers.`);
      }
    });
  });
}

const AGENT_KEY_FILE = "api/middleware/agent-key.js";
const { ALLOWED_WRITES } = require("../middleware/agent-key");

const agentListHolds = (writes) =>
  writes.DELETE.every((pattern) => pattern.source.startsWith("^\\/publish\\/")) &&
  !Object.values(writes).flat().some((pattern) => /passkey|editors|site-settings/.test(pattern.source));

describe(`${GUIDE} row 9: what the agent key reaches`, () => {
  test("no delete but unpublish, and no sign-in or settings route", () => {
    assert.ok(agentListHolds(ALLOWED_WRITES), `${AGENT_KEY_FILE}:1 breaks the rule. Rule: ${GUIDE}, row 9.`);
  });
  test("a wider list is rejected", () => {
    assert.equal(agentListHolds({ ...ALLOWED_WRITES, DELETE: [/^\/evidence\/\d+$/] }), false);
    assert.equal(agentListHolds({ ...ALLOWED_WRITES, POST: [/^\/editors\/invites$/] }), false);
  });
});

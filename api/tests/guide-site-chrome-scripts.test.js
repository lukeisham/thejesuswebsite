// Guide test for setup/ARCHITECTURE/site-chrome-scripts.md ("Cross-module behaviour", rows 1 to 4 and 5).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/site-chrome-scripts.md";
const COOKIES_JS = "frontend/assets/js/cookies.js";
const COOKIE_CSS = "frontend/assets/css/components/cookie-consent.css";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Class names that cookies.js applies to the banner (the row 1 list in the guide). */
const BANNER_CLASSES = [
  "cookie-consent",
  "cookie-consent__text",
  "cookie-consent__actions",
  "cookie-consent__accept",
  "cookie-consent__decline",
];

/** The class names that cookies.js applies, found as quoted or literal text in its source. */
function appliedClasses(jsText) {
  return BANNER_CLASSES.filter((name) => jsText.includes(name));
}

/** True when the stylesheet has a selector for this class name. */
function stylesheetDefines(cssText, className) {
  const selector = new RegExp(`\\.${className.replace(/[-]/g, "\\-")}(?![\\w-])`);
  return selector.test(cssText);
}

/** Row 1: every banner class that cookies.js applies is defined by cookie-consent.css. */
function rowOneHolds(jsText, cssText) {
  return BANNER_CLASSES.every((name) => !appliedClasses(jsText).includes(name) || stylesheetDefines(cssText, name));
}

describe(`${GUIDE} cross-module behaviour: the banner classes exist in cookie-consent.css`, () => {
  test("row 1: every banner class cookies.js applies is defined in cookie-consent.css", () => {
    const jsText = read(COOKIES_JS);
    const cssText = read(COOKIE_CSS);
    assert.deepEqual(
      appliedClasses(jsText).filter((name) => !stylesheetDefines(cssText, name)),
      [],
      `${GUIDE} row 1: ${COOKIE_CSS} does not define a class that ${COOKIES_JS} applies. The banner would have no style.`,
    );
  });

  test("row 1: cookies.js applies all five banner classes, so the scan finds something", () => {
    assert.deepEqual(appliedClasses(read(COOKIES_JS)), BANNER_CLASSES);
  });
});

const LIST_SCRIPTS = [
  "essays-list.js",
  "responses-list.js",
  "historiography-list.js",
  "blog-list.js",
  "news-list.js",
  "evidence-list.js",
  "debate.js",
  "wikipedia.js",
  "manuscripts.js",
  "resources.js",
  "sites.js",
  "utils/place-table.js",
].map((file) => `frontend/assets/js/${file}`);
const HELPER = "frontend/assets/js/utils/paged-list.js";

describe(`${GUIDE} row 3: a paged list prints whole`, () => {
  const sends = (jsText) => jsText.includes('new CustomEvent("print:prepare"') && jsText.includes("waitUntil");
  const answers = (jsText) => jsText.includes('addEventListener("print:prepare"') && jsText.includes("waitUntil(");
  const usesHelper = (jsText) =>
    /import\s*\{[^}]*\bcreatePagedList\b[^}]*\}\s*from\s*["'](\.\/utils\/|\.\/)paged-list\.js["']/.test(jsText) &&
    /\bcreatePagedList\(\s*\{/.test(jsText);

  test("footer.js sends print:prepare and the list helper answers it", () => {
    assert.ok(sends(read("frontend/assets/js/footer.js")), `${GUIDE} row 3: footer.js does not send print:prepare.`);
    assert.ok(answers(read(HELPER)), `${GUIDE} row 3: ${HELPER} does not answer print:prepare.`);
  });

  test("every list script pages through createPagedList", () => {
    assert.ok(LIST_SCRIPTS.length > 0, `${GUIDE} row 3: the list of list scripts is empty.`);
    assert.deepEqual(
      LIST_SCRIPTS.filter((file) => !usesHelper(read(file))),
      [],
      `${GUIDE} row 3: a list script does not use createPagedList, so its print holds only the page on screen.`,
    );
  });

  test("a script with another event name, or without the helper, is rejected", () => {
    const rename = (file) => read(file).replaceAll("print:prepare", "print:other");
    assert.ok(!sends(rename("frontend/assets/js/footer.js")));
    assert.ok(!answers(rename(HELPER)));
    const unregistered = read(LIST_SCRIPTS[0]).replaceAll("createPagedList({", "createList({");
    assert.ok(!usesHelper(unregistered));
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a stylesheet without one banner class is rejected", () => {
    const jsText = read(COOKIES_JS);
    const cssText = read(COOKIE_CSS);
    const withoutAccept = cssText.replace(/\.cookie-consent__accept(?![\w-])/g, ".cookie-consent__off");
    assert.ok(rowOneHolds(jsText, cssText));
    assert.ok(!rowOneHolds(jsText, withoutAccept), "The check accepted a stylesheet with no cookie-consent__accept selector.");
  });
});

describe(`${GUIDE} row 2: the news list draws the banner early`, () => {
  test("cookie-banner.js is the first module script of the news list", () => {
    const page = "frontend/news-and-blog/news/index.html";
    const first = read(page).match(/<script type="module" src="([^"]+)"/);
    assert.equal(first?.[1], "/assets/js/cookie-banner.js", `${GUIDE} row 2: ${page} does not load cookie-banner.js first.`);
  });
});

describe(`${GUIDE} row 4: every page with a breadcrumb trail can follow the click path`, () => {
  const hasTrail = (htmlText) => htmlText.includes('class="breadcrumbs"');
  const loadsMain = (htmlText) => htmlText.includes('src="/assets/js/main.js"');
  const pages = fs
    .readdirSync(path.join(REPO, "frontend"), { recursive: true })
    .filter((file) => file.endsWith(".html"))
    .map((file) => `frontend/${file}`)
    .filter((file) => hasTrail(read(file)));

  test("each page with a trail loads main.js", () => {
    assert.ok(pages.length > 0, `${GUIDE} row 4: the scan found no page with a trail.`);
    assert.deepEqual(pages.filter((file) => !loadsMain(read(file))), [], `${GUIDE} row 4: a page does not load main.js.`);
  });

  test("a page without main.js is rejected", () => {
    assert.ok(!loadsMain(read(pages[0]).replace("/assets/js/main.js", "/assets/js/other.js")));
  });
});

test(`${GUIDE} row 4: the view switch of the diagram pages adds no step to the trail`, () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", "..", file), "utf8");
  assert.match(read("frontend/assets/js/breadcrumb-trail.js"), /DEFAULT_TRAIL_LINKS = "[^"]*\.view-switch/, `${GUIDE} row 4`);
  assert.match(read("frontend/evidence/death-diagram.html"), /class="view-switch"/, `${GUIDE} row 4`);
});

test(`${GUIDE} row 5: a page can give the copied text`, () => {
  assert.match(read("frontend/assets/js/footer.js"), /new CustomEvent\("copy:prepare"/, `${GUIDE} row 5: frontend/assets/js/footer.js:1`);
  assert.match(read("frontend/assets/js/diagram-picture/diagram-picture.js"), /addEventListener\("copy:prepare"/, `${GUIDE} row 5: frontend/assets/js/diagram-picture/diagram-picture.js:1`);
});

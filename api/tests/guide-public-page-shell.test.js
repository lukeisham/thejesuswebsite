// Guide test for setup/ARCHITECTURE/public-page-shell.md ("Cross-module behaviour", rows 1 and 2).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { locationBlocks } = require("../scripts/check-live-headers");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-page-shell.md";
const STAMP_SCRIPT = "api/scripts/stamp-about-dates.js";
// about.js reads the dates through api.js; the fetch URL lives there.
const DATES_FETCHER = "frontend/assets/js/api.js";
const DATES_NAME = "about-dates.json";
const NGINX = "deploy/nginx.conf";
const NOT_FOUND_URI = "/404.html";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Row 1: the stamp script writes the file that the dates fetcher requests, under the same name. */
function rowOneHolds(stampText, fetcherText) {
  const writesDates = stampText.includes(DATES_NAME) && /"frontend",\s*"assets",\s*"data"/.test(stampText);
  const fetchesDates = fetcherText.includes(`/assets/data/${DATES_NAME}`);
  return writesDates && fetchesDates;
}

/**
 * Row 2: `location /` ends try_files with =404 and sets its own error_page 404,
 * and no other location block matches the internal redirect target.
 * @param {string} nginxText - Contents of deploy/nginx.conf.
 * @returns {boolean} True when both nginx lines hold and no other block takes /404.html.
 */
function rowTwoHolds(nginxText) {
  const blocks = locationBlocks(nginxText);
  const root = blocks.find((block) => block.header === "/");
  if (!root) return false;
  const tryFiles = root.body.match(/^\s*try_files\s+(.+);/m);
  const moved = blocks.find((block) => block.header === "@moved");
  // The fallback may first ask the API for a redirect, if its misses end as 404.
  const fallsThroughTo404 = Boolean(
    tryFiles && /\s@moved$/.test(tryFiles[1]) && !tryFiles[1].includes("/404.html") &&
    moved && /^\s*proxy_intercept_errors\s+on;/m.test(moved.body) && /^\s*error_page\s+404\b[^;]*=404\s+\/404\.html;/m.test(moved.body),
  );
  const ownErrorPage = /^\s*error_page\s+404\s+\/404\.html;/m.test(root.body);
  const otherBlockTakesIt = blocks.some((block) => block !== root && locationMatches(block.header, NOT_FOUND_URI));
  return fallsThroughTo404 && ownErrorPage && !otherBlockTakesIt;
}

/**
 * Whether one nginx location header selects a URI. Covers the modifiers this
 * config uses: exact (=), regex (~, ~*), prefix (^~) and plain prefix.
 * @param {string} header - The text after "location", for example "~* ^/assets/js/".
 * @param {string} uri - The request path to test.
 * @returns {boolean} True when nginx would hand the URI to this location.
 */
function locationMatches(header, uri) {
  const [first, second] = header.split(/\s+/);
  if (second === undefined) return uri.startsWith(first);
  if (first === "=") return uri === second;
  if (first === "~") return new RegExp(second).test(uri);
  if (first === "~*") return new RegExp(second, "i").test(uri);
  return uri.startsWith(second);
}

describe(`${GUIDE} cross-module behaviour: the about dates file has one name`, () => {
  test("row 1: stamp-about-dates.js writes the file that api.js fetches", () => {
    const stampText = read(STAMP_SCRIPT);
    const fetcherText = read(DATES_FETCHER);
    assert.ok(
      stampText.includes(DATES_NAME),
      `${GUIDE} row 1: ${STAMP_SCRIPT} does not name ${DATES_NAME}.`,
    );
    assert.ok(
      /"frontend",\s*"assets",\s*"data"/.test(stampText),
      `${GUIDE} row 1: ${STAMP_SCRIPT} does not write under frontend/assets/data/.`,
    );
    assert.ok(
      fetcherText.includes(`/assets/data/${DATES_NAME}`),
      `${GUIDE} row 1: ${DATES_FETCHER} does not fetch /assets/data/${DATES_NAME}. The About page would lose its dates.`,
    );
  });
});

describe(`${GUIDE} cross-module behaviour: an unknown URL gets the 404 page with status 404`, () => {
  test("row 2: location / ends try_files with @moved, which answers 404, and sets error_page 404 /404.html, and no other location takes /404.html", () => {
    const nginxText = read(NGINX);
    assert.ok(
      rowTwoHolds(nginxText),
      `${NGINX}: "location /" must end try_files with "@moved", which must turn a miss into status 404, and "location /" must set "error_page 404 /404.html;" inside that location, and no other location may match /404.html. Otherwise an unknown URL returns status 200. Rule: ${GUIDE}, Cross-module behaviour row 2.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a stamp script with another file name is rejected", () => {
    const stampText = read(STAMP_SCRIPT);
    const fetcherText = read(DATES_FETCHER);
    assert.ok(rowOneHolds(stampText, fetcherText));
    const renamed = stampText.split(DATES_NAME).join("about-dates-renamed.json");
    assert.ok(!rowOneHolds(renamed, fetcherText), "The check accepted a stamp script that writes another file name.");
  });

  test("row 2: a config that falls back to /404.html, or lets another location take it, is rejected", () => {
    const nginxText = read(NGINX);
    assert.ok(rowTwoHolds(nginxText));
    const fallsBack = nginxText.replace("try_files $uri $uri.html $uri/index.html @moved;", "try_files $uri $uri.html $uri/index.html /404.html;");
    assert.ok(!rowTwoHolds(fallsBack), "The check accepted a try_files that falls back to /404.html.");
    const noErrorPage = nginxText.replace(/^\s*error_page 404 \/404\.html;\n/m, "");
    assert.ok(!rowTwoHolds(noErrorPage), "The check accepted a location / with no error_page 404.");
    assert.ok(!rowTwoHolds(nginxText.replace("proxy_intercept_errors on;", "")), "The check accepted a fallback that passes the API answer on.");
    const takenByRegex = nginxText.replace("location /admin/ {", "location ~* ^/404 {\n        return 404;\n    }\n\n    location /admin/ {");
    assert.ok(!rowTwoHolds(takenByRegex), "The check accepted a regex location that takes /404.html.");
  });
});

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { REPO, exists, withoutHtmlComments } = require("./helpers/images");

  // ── Row 3: the home hero ─────────────────────────────────────────────────────

  describe(`setup/ARCHITECTURE/public-page-shell.md row 3: the home hero`, () => {
    const HOME = "frontend/index.html";
    const homeText = withoutHtmlComments(read(HOME));
    const lineOf = (index) => homeText.slice(0, index).split("\n").length;

    /** The value of `name` in one tag, or null. */
    const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;

    const preload = homeText.match(/<link\b[^>]*\brel="preload"[^>]*\bas="image"[^>]*>/);
    const picture = homeText.match(/<picture\b[\s\S]*?<\/picture>/);
    const source = picture?.[0].match(/<source\b[^>]*>/)?.[0];
    const img = picture?.[0].match(/<img\b[^>]*>/)?.[0];

    /** Each `url width` pair of a srcset, as { file, width }. */
    const candidates = (srcset) =>
      srcset.split(",").map((entry) => {
        const [url, descriptor] = entry.trim().split(/\s+/);
        return { file: `frontend${url}`, width: Number.parseInt(descriptor, 10) };
      });

    test("index.html has a hero preload and a <picture> with a <source> and an <img>", () => {
      assert.ok(
        preload && picture && source && img,
        `${HOME} needs an image <link rel="preload">, and a <picture> that holds a <source> and an <img>. Rule: setup/ARCHITECTURE/public-page-shell.md, row 3.`
      );
    });

    test("the preload repeats the srcset and sizes of the <source>", () => {
      assert.equal(
        attr(preload[0], "imagesrcset"),
        attr(source, "srcset"),
        `${HOME}:${lineOf(preload.index)} preload imagesrcset differs from the <source> srcset. The browser fetches two files. Rule: setup/ARCHITECTURE/public-page-shell.md, row 3.`
      );
      assert.equal(
        attr(preload[0], "imagesizes"),
        attr(source, "sizes"),
        `${HOME}:${lineOf(preload.index)} preload imagesizes differs from the <source> sizes. The browser fetches two files. Rule: setup/ARCHITECTURE/public-page-shell.md, row 3.`
      );
    });

    test("every file in the srcset exists at the width its descriptor states", async () => {
      const sharp = require("sharp");
      for (const { file, width } of candidates(attr(source, "srcset"))) {
        assert.ok(exists(file), `${HOME} names ${file} in the hero srcset but it is missing. Rule: setup/ARCHITECTURE/public-page-shell.md, row 3.`);
        const meta = await sharp(path.join(REPO, file)).metadata();
        assert.equal(
          meta.width,
          width,
          `${file} is ${meta.width}px wide but the hero srcset says ${width}w. Rule: setup/ARCHITECTURE/public-page-shell.md, row 3.`
        );
      }
    });

    test("the <img> width and height match its JPEG file", async () => {
      const sharp = require("sharp");
      const file = `frontend${attr(img, "src")}`;
      const meta = await sharp(path.join(REPO, file)).metadata();
      assert.deepEqual(
        [attr(img, "width"), attr(img, "height")],
        [String(meta.width), String(meta.height)],
        `${HOME}:${lineOf(picture.index)} hero <img> size differs from ${file} (${meta.width} by ${meta.height}). The layout shifts when the image loads. Rule: setup/ARCHITECTURE/public-page-shell.md, row 3.`
      );
    });
  });
}

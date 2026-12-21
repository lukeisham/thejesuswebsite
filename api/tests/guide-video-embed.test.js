// Guide test for setup/ARCHITECTURE/video-embed.md ("Cross-module behaviour", rows 1 to 5).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/video-embed.md";
const MODULE = "frontend/assets/js/utils/video-embed.js";
const EXCERPT = "frontend/assets/js/utils/excerpt.js";
const STYLESHEET = "/assets/css/components/video-embed.css";
const POLICY_FILES = ["deploy/nginx-http.conf", "api/middleware/security-headers.js"];
// Row 3: the only script that may embed videos from a plain description.
const CALLERS = ["frontend/assets/js/collection-detail.js"];

const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");

function filesUnder(rel, extension) {
  return fs.readdirSync(path.join(REPO, rel), { recursive: true })
    .map((name) => `${rel}/${name}`)
    .filter((f) => f.endsWith(extension) && !f.includes("/tests/"));
}

/** Row 1: the frame-src of the page policy names the player. */
const allowsPlayer = (text) =>
  /"default-src [^"]*; frame-src https:\/\/www\.youtube-nocookie\.com;[^"]*"/.test(text);

/** Row 2: excerpt.js reads a document or its plain shadow only. */
const documentExcerptOnly = (text) =>
  text.includes("parseRichTextDocument(body)") &&
  text.includes("options.plain") &&
  !text.includes("[video");

/** Row 3: scripts, other than the module, that name embedVideos. */
const callersIn = (files) =>
  files.filter(([file, text]) => file !== MODULE && /\bembedVideos\b/.test(text)).map(([file]) => file);

/** Row 4: pages that load a caller and do not link the stylesheet. */
const unstyledPages = (pages) =>
  pages
    .filter(([, html]) => CALLERS.some((c) => html.includes(`src="${c.replace("frontend", "")}`)))
    .filter(([, html]) => !html.includes(`href="${STYLESHEET}`))
    .map(([file]) => file);

/** Row 5: the player sets the referrer policy. */
const sendsReferrer = (text) => text.includes('referrerPolicy = "strict-origin-when-cross-origin"');

const withText = (files) => files.map((f) => [f, read(f)]);
const scripts = withText(filesUnder("frontend/assets/js", ".js"));
const pages = withText(filesUnder("frontend", ".html"));

describe(`${GUIDE} cross-module behaviour`, () => {
  test("row 1: both page policies allow the player frame", () => {
    for (const file of POLICY_FILES) {
      assert.ok(allowsPlayer(read(file)), `${GUIDE} row 1: ${file} does not allow the player in frame-src.`);
    }
  });

  test("row 2: excerpts read a document or its plain shadow", () => {
    assert.ok(documentExcerptOnly(read(EXCERPT)), `${GUIDE} row 2: ${EXCERPT} is not document-or-shadow only.`);
  });

  test("row 3: only the listed scripts embed videos", () => {
    assert.deepEqual(callersIn(scripts), CALLERS, `${GUIDE} row 3: only the collection page calls embedVideos.`);
  });

  test("row 4: each page with a caller links the stylesheet", () => {
    assert.ok(
      pages.some(([, html]) => html.includes(`href="${STYLESHEET}`)),
      `${GUIDE} row 4: no page links ${STYLESHEET}.`,
    );
    assert.deepEqual(unstyledPages(pages), [], `${GUIDE} row 4: these pages do not link ${STYLESHEET}.`);
  });

  test("row 5: the player sends a referrer", () => {
    assert.ok(sendsReferrer(read(MODULE)), `${GUIDE} row 5: ${MODULE} does not set the referrer policy.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a policy without frame-src is rejected", () => {
    assert.ok(!allowsPlayer('"default-src \'self\'; object-src \'none\'"'));
  });

  test("row 2: an excerpt builder that strips a video marker is rejected", () => {
    assert.ok(!documentExcerptOnly(
      "parseRichTextDocument(body); options.plain; text.replace(/\\[video [^\\]]*\\]/g, '');"));
  });

  test("row 3: a second caller is reported", () => {
    const sample = [["frontend/assets/js/essay-detail.js", "embedVideos($body);"]];
    assert.deepEqual(callersIn(sample), ["frontend/assets/js/essay-detail.js"]);
  });

  test("row 4: a page with a caller and no stylesheet is reported", () => {
    const sample = [["frontend/x.html", '<script src="/assets/js/collection-detail.js"></script>']];
    assert.deepEqual(unstyledPages(sample), ["frontend/x.html"]);
  });

  test("row 5: a player with no referrer policy is rejected", () => {
    assert.ok(!sendsReferrer('player.referrerPolicy = "no-referrer";'));
  });
});

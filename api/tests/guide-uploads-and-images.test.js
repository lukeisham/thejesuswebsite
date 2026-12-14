// Guide test for setup/ARCHITECTURE/uploads-and-images.md ("Cross-module behaviour", row 2).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/uploads-and-images.md";
const ROUTE = "api/routes/uploads.js";
const CLIENT = "admin/assets/js/admin.js";
const PATH_KEYS = ["image_path", "thumb_path", "display_path"];

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** The path keys that the 201 response of the upload route does not send. */
function unsentKeys(routeText) {
  const body = routeText.match(/res\.status\(201\)\.json\(\{([\s\S]*?)\}\)/)?.[1] ?? "";
  return PATH_KEYS.filter((key) => !new RegExp(`(?:^|[{,\\s])${key}\\s*[:,]`).test(body));
}

/** Whether Admin.uploadImage ends by returning the response of the upload call, with nothing chained to it. */
function passesResponseOn(clientText) {
  const body = clientText.match(/Admin\.uploadImage = async function[\s\S]*?\n\};/)?.[0] ?? "";
  return /return Admin\.api\.post\("\/uploads",\s*\{[^}]*\}\);\s*\n\};$/.test(body);
}

describe(`${GUIDE} cross-module behaviour: the upload paths reach the editors`, () => {
  test(`row 2: ${ROUTE} sends each path key`, () => {
    assert.deepEqual(unsentKeys(read(ROUTE)), [], `${ROUTE} does not send these keys. Rule: ${GUIDE}, row 2.`);
  });

  test(`row 2: ${CLIENT} passes the response on unchanged`, () => {
    assert.ok(passesResponseOn(read(CLIENT)), `${CLIENT} Admin.uploadImage does not return the response as it is. Rule: ${GUIDE}, row 2.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 2: a renamed response key is rejected", () => {
    const altered = read(ROUTE).replace("thumb_path: thumbPath", "thumbnail_path: thumbPath");
    assert.deepEqual(unsentKeys(altered), ["thumb_path"]);
  });

  test("row 2: a client that changes the response is rejected", () => {
    const altered = read(CLIENT).replace(
      /(return Admin\.api\.post\("\/uploads",\s*\{[^}]*\})\);/,
      "$1).then(trim);",
    );
    assert.ok(!passesResponseOn(altered), "The check accepted a changed response.");
  });
});

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { JS_DIR } = require("./helpers/images");

  // ── Row 4: the display copy matches the srcset ───────────────────────────────

  describe(`setup/ARCHITECTURE/uploads-and-images.md row 4: the display copy matches the srcset`, () => {
    test("the 720w descriptor equals DISPLAY_COPY_WIDTH", () => {
      const { DISPLAY_COPY_WIDTH } = require("../lib/image-display-copy");
      const source = read(`${JS_DIR}/evidence-detail.js`);
      assert.ok(
        source.includes(` ${DISPLAY_COPY_WIDTH}w,`),
        `${JS_DIR}/evidence-detail.js has no "${DISPLAY_COPY_WIDTH}w" srcset descriptor, but api/lib/image-display-copy.js makes the copy ${DISPLAY_COPY_WIDTH} px wide. Rule: setup/ARCHITECTURE/uploads-and-images.md, row 4.`
      );
    });
  });
}

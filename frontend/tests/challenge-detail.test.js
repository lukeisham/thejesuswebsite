// challenge-detail.js smoke test. The module reads the DOM at import time, so
// it runs over a small fake DOM (TEST-8) whose readyState keeps init() from
// fetching; the picture builder is then called directly (TEST-9).
//
// Run with: node --test frontend/tests/challenge-detail.test.js

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("challenge-detail.js dedicated picture", () => {
  const saved = {};
  let buildChallengePictureHTML;

  before(async () => {
    for (const name of ["document", "window"]) saved[name] = globalThis[name];
    globalThis.window = {
      location: {
        pathname: "/debate/popular-challenges/sample",
        href: "https://example.test/debate/popular-challenges/sample",
        origin: "https://example.test",
      },
    };
    globalThis.document = {
      readyState: "loading",
      getElementById: () => ({
        hidden: false,
        innerHTML: "",
        textContent: "",
        querySelector: () => null,
        querySelectorAll: () => [],
      }),
      addEventListener() {},
    };
    ({ buildChallengePictureHTML } = await import(
      `file://${path.join(__dirname, "../assets/js/challenge-detail.js")}`
    ));
  });

  after(() => Object.assign(globalThis, saved));

  test("stored dimensions, alt, caption and credit each in its place", () => {
    const markup = buildChallengePictureHTML({
      challenge_picture: "/uploads/stone.jpg",
      challenge_picture_alt: "Stone & soil",
      challenge_picture_caption: "A <stone>",
      challenge_picture_credit: "Photo: X",
      challenge_picture_width: 800,
      challenge_picture_height: 600,
    });
    assert.ok(markup.includes('alt="Stone &amp; soil"'), markup);
    assert.ok(markup.includes('loading="lazy"'), markup);
    // The standard tag box keeps the picture's shape at 720 wide.
    assert.ok(markup.includes('width="720" height="540"'), markup);
    assert.ok(
      markup.includes(
        '<figcaption><span class="figure-caption">A &lt;stone&gt;</span><span class="figure-credit">Photo: X</span></figcaption>',
      ),
      markup,
    );
  });

  test("no stored size takes the standard box; no caption, no caption line", () => {
    const markup = buildChallengePictureHTML({
      challenge_picture: "/uploads/stone.jpg",
      challenge_picture_alt: "Alt only",
      challenge_picture_caption: "",
    });
    assert.ok(markup.includes('width="720" height="480"'), markup);
    assert.ok(markup.includes('alt="Alt only"'), markup);
    assert.ok(!markup.includes("<figcaption>"), markup);
  });

  test("no picture renders nothing", () => {
    assert.equal(buildChallengePictureHTML({}), "");
    assert.equal(buildChallengePictureHTML(null), "");
  });
});

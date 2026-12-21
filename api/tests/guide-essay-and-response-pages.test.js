// Guide test for setup/ARCHITECTURE/essay-and-response-pages.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "each scan can fail" block
// feeds each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  read, loadersOf, idsLookedUp, missingIds, pageIdBreaks, linkPrefixes, urlPatterns, strayLinks, slugIndex, segmentRead,
} = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/essay-and-response-pages.md";
const SCRIPTS = ["essays-list.js", "essay-detail.js", "responses-list.js", "response-detail.js"];
const source = (script) => read(`frontend/assets/js/${script}`);

describe(`${GUIDE} row 1: page ids`, () => {
  test("each page that loads a script has the ids it looks up", () => {
    assert.deepEqual(pageIdBreaks(SCRIPTS), [], `Rule: ${GUIDE}, row 1.`);
  });

  test("a page without one id is rejected", () => {
    const [script] = SCRIPTS;
    const [page] = loadersOf(script);
    const [id] = idsLookedUp(source(script));
    const altered = read(page).replace(`id="${id}"`, 'id="other"');
    assert.deepEqual(missingIds(source(script), altered), [id]);
  });
});

const LINKING = ["essays-list.js", "responses-list.js"];

describe(`${GUIDE} row 2: detail links`, () => {
  test("each detail link uses the address prefix of a content type", () => {
    for (const script of LINKING) {
      assert.ok(linkPrefixes(source(script)).length > 0, `${script}: the scan found no link. Rule: ${GUIDE}, row 2.`);
      assert.deepEqual(strayLinks(source(script), urlPatterns()), [], `${script}: a link leads to no page. Rule: ${GUIDE}, row 2.`);
    }
  });

  test("a link to an unknown prefix is rejected", () => {
    assert.deepEqual(strayLinks("`/nowhere/${encodeURIComponent(slug)}`", urlPatterns()), ["/nowhere/"]);
  });
});

// Each detail script with an address prefix under which its page is served.
const DETAILS = {
  "essay-detail.js": "/contextual-essays/",
  "response-detail.js": "/debate/responses/",
};

describe(`${GUIDE} row 3: slug position`, () => {
  test("each detail script reads the slug from the right path segment", () => {
    for (const [script, prefix] of Object.entries(DETAILS)) {
      assert.ok(urlPatterns().includes(prefix), `${prefix} is no content address. Rule: ${GUIDE}, row 3.`);
      assert.equal(segmentRead(source(script)), slugIndex(prefix), `${script} reads the wrong segment. Rule: ${GUIDE}, row 3.`);
    }
  });

  test("a script that reads another segment is rejected", () => {
    const [[script, prefix]] = Object.entries(DETAILS);
    const altered = source(script).replace(/getSegment\(\d\)/g, "getSegment(7)");
    assert.notEqual(segmentRead(altered), slugIndex(prefix));
  });
});

// ── Pictures guide rows (plan §2.10) ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/essay-and-response-pages.md";
  const FILES_PIC = {"essays": "frontend/assets/js/essays-list.js", "responses": "frontend/assets/js/responses-list.js", "card": "frontend/assets/js/utils/templates.js", "guide": "setup/ARCHITECTURE/essay-and-response-pages.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.essays.includes("thumbnail") && t.responses.includes("thumbnail") &&
    t.card.includes("card-thumbnail--empty") && t.card.includes('alt=""') &&
    t.guide.includes("placeholder where no thumbnail is set"));
  describe(`${GUIDE_PIC} row 4: essay and response list thumbnails and placeholder empty state`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 4: essay and response list thumbnails and placeholder empty state.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 4: essay and response list thumbnails and placeholder empty state.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["card", "card-thumbnail--empty", "card-thumbnail"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 4: essay and response list thumbnails and placeholder empty state.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 4: essay and response list thumbnails and placeholder empty state.`);
      }
    });
  });
}

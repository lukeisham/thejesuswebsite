// Guide test for setup/ARCHITECTURE/historiography-pages.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "each scan can fail" tests
// feed each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  read, loadersOf, idsLookedUp, missingIds, pageIdBreaks, linkPrefixes, urlPatterns, strayLinks, slugIndex, segmentRead,
} = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/historiography-pages.md";
const SCRIPTS = ["historiography-list.js", "historiography-detail.js"];
const [LIST, DETAIL] = SCRIPTS;
const PREFIX = "/debate/historiography/";
const source = (script) => read(`frontend/assets/js/${script}`);

describe(`${GUIDE} row 1: page ids`, () => {
  test("each page that loads a script has the ids it looks up", () => {
    assert.deepEqual(pageIdBreaks(SCRIPTS), [], `Rule: ${GUIDE}, row 1.`);
  });

  test("a page without one id is rejected", () => {
    const [page] = loadersOf(LIST);
    const [id] = idsLookedUp(source(LIST));
    const altered = read(page).replace(`id="${id}"`, 'id="other"');
    assert.deepEqual(missingIds(source(LIST), altered), [id]);
  });
});

describe(`${GUIDE} row 2: detail links`, () => {
  test("each list card links to the address prefix of a content type", () => {
    assert.ok(linkPrefixes(source(LIST)).length > 0, `${LIST}: the scan found no link. Rule: ${GUIDE}, row 2.`);
    assert.deepEqual(strayLinks(source(LIST), urlPatterns()), [], `${LIST}: a link leads to no page. Rule: ${GUIDE}, row 2.`);
  });

  test("a link to an unknown prefix is rejected", () => {
    const altered = source(LIST).replace(PREFIX, "/nowhere/");
    assert.deepEqual(strayLinks(altered, urlPatterns()), ["/nowhere/"]);
  });
});

describe(`${GUIDE} row 3: slug position`, () => {
  test("the detail script reads the slug from the right path segment", () => {
    assert.ok(urlPatterns().includes(PREFIX), `${PREFIX} is no content address. Rule: ${GUIDE}, row 3.`);
    assert.equal(segmentRead(source(DETAIL)), slugIndex(PREFIX), `${DETAIL} reads the wrong segment. Rule: ${GUIDE}, row 3.`);
  });

  test("a script that reads another segment is rejected", () => {
    const altered = source(DETAIL).replace(/getSegment\(\d\)/g, "getSegment(7)");
    assert.notEqual(segmentRead(altered), slugIndex(PREFIX));
  });
});

// ── Pictures guide rows (plan §2.10) ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/historiography-pages.md";
  const FILES_PIC = {"list": "frontend/assets/js/historiography-list.js", "card": "frontend/assets/js/utils/templates.js", "guide": "setup/ARCHITECTURE/historiography-pages.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.list.includes("thumbnail") && t.card.includes("card-thumbnail--empty") &&
    t.card.includes('alt=""') && t.guide.includes("placeholder where no thumbnail is set"));
  describe(`${GUIDE_PIC} row 4: historiography list thumbnails and placeholder empty state`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 4: historiography list thumbnails and placeholder empty state.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 4: historiography list thumbnails and placeholder empty state.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["card", "card-thumbnail--empty", "card-thumbnail"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 4: historiography list thumbnails and placeholder empty state.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 4: historiography list thumbnails and placeholder empty state.`);
      }
    });
  });
}

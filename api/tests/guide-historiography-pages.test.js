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

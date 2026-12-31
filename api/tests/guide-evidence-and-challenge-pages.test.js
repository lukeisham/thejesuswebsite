// Guide test for setup/ARCHITECTURE/evidence-and-challenge-pages.md ("Cross-module behaviour", rows 1 to 8 and 11).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "each scan can fail" block
// feeds each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  read, loadersOf, idsLookedUp, missingIds, pageIdBreaks, linkPrefixes, urlPatterns, strayLinks, slugIndex, segmentRead,
} = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/evidence-and-challenge-pages.md";
const SCRIPTS = ["evidence-list.js", "evidence-site-map.js", "evidence-detail.js", "challenge-detail.js", "debate.js"];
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

const LINKING = ["evidence-list.js", "evidence-site-map.js", "debate.js", "challenge-detail.js"];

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
  "evidence-detail.js": "/evidence/",
  "challenge-detail.js": "/debate/popular-challenges/",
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

const EMBED = "api/scripts/embed-initial-data.js";
const ROW_FIELDS = ["slug", "title", "primary_verse", "thumbnail_path"];

/** Row 4: both sides name the block, and its query selects the fields that a row shows. */
function rowFourHolds(embedText, scriptText, pageTexts) {
  const entry = embedText.match(/scriptId: "evidence-list-data",[\s\S]*?SELECT([\s\S]*?)FROM evidence\b/)?.[1] ?? "";
  return (
    scriptText.includes('readEmbeddedData("evidence-list-data")') &&
    ROW_FIELDS.every((field) => new RegExp(`\\b${field}\\b`).test(entry)) &&
    pageTexts.length > 0 &&
    /file: "evidence\/list\.html",\s*scriptId: "evidence-list-data"/.test(embedText)
  );
}

describe(`${GUIDE} row 4: first-paint data`, () => {
  const texts = () => [read(EMBED), source("evidence-list.js"), loadersOf("evidence-list.js").map(read)];

  test("the embed script and the list script agree", () => {
    assert.ok(rowFourHolds(...texts()), `${EMBED} and evidence-list.js disagree. Rule: ${GUIDE}, row 4.`);
  });

  test("a query without the verse is rejected", () => {
    const [embed, script, pages] = texts();
    assert.ok(!rowFourHolds(embed.replace("primary_verse, ", ""), script, pages));
  });
});

const LIST_PAGES = {
  "frontend/debate/popular-challenges.html": "popular",
  "frontend/debate/academic-challenges.html": "academic",
};
const namesType = (html, type) => html.includes(`id="main-content" data-type="${type}"`);

describe(`${GUIDE} row 5: challenge list type`, () => {
  test("each challenge list page names its type", () => {
    assert.deepEqual(loadersOf("debate.js").sort(), Object.keys(LIST_PAGES).sort(), `Rule: ${GUIDE}, row 5.`);
    for (const [page, type] of Object.entries(LIST_PAGES)) {
      assert.ok(namesType(read(page), type), `${page} must set data-type="${type}". Rule: ${GUIDE}, row 5.`);
    }
  });

  test("a page with the other type is rejected", () => {
    const [page] = Object.keys(LIST_PAGES);
    assert.ok(!namesType(read(page), "academic"));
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

const MS_PANEL = "frontend/assets/js/evidence-detail.js";
const manuscriptPanel = (text) =>
  text.includes("manuscriptEntryHref") && text.includes("getIdentifierLabel");

describe(`${GUIDE} row 6: manuscript panel item`, () => {
  test("evidence-detail.js links a manuscript panel item to its entry anchor", () => {
    const text = readMs(MS_PANEL);
    assert.ok(manuscriptPanel(text), msgMs("row 6", MS_PANEL, text, "/resources/manuscripts.html#manuscript-"));
  });
  test("a panel item with no entry anchor is rejected", () => {
    assert.ok(!manuscriptPanel(readMs(MS_PANEL).replaceAll("manuscriptEntryHref", "entryHref")));
  });
});

// ── Row 8: the evidence list verse is its own esv.org link ───────────────────

const LIST_SCRIPT = "frontend/assets/js/evidence-list.js";
const listRowHolds = (text) =>
  text.includes('<div class="evidence-row__link">') &&
  text.includes('class="evidence-row__title"') &&
  text.includes('class="evidence-row__verse"') &&
  text.includes("esvPassageUrl(verse)");

describe(`${GUIDE} row 8: evidence list verse link`, () => {
  test("the row title is not a row link and the verse links to esv.org", () => {
    const text = readMs(LIST_SCRIPT);
    assert.ok(listRowHolds(text), msgMs("row 8", LIST_SCRIPT, text, "evidence-row__verse"));
  });

  test("a row link wrapping the title and verse is rejected", () => {
    const text = readMs(LIST_SCRIPT).replace(
      '<div class="evidence-row__link">',
      '<a class="evidence-row__link" href="/evidence/x">'
    );
    assert.notEqual(text, readMs(LIST_SCRIPT));
    assert.ok(!listRowHolds(text));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/evidence-and-challenge-pages.md";
  const FILES_PIC = {"evidence": "frontend/assets/js/evidence-detail.js", "challenge": "frontend/assets/js/challenge-detail.js", "list": "frontend/assets/js/evidence-list.js", "guide": "setup/ARCHITECTURE/evidence-and-challenge-pages.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.evidence.includes("figure-standard") && t.evidence.includes('fetchpriority') &&
    t.challenge.includes("buildChallengePictureHTML") && t.challenge.includes("challenge_picture_width") &&
    t.list.includes("evidence-row__thumb-placeholder") && t.guide.includes("standard figure box"));
  describe(`${GUIDE_PIC} row 7: evidence standard box and eager primary, challenge dimensions, list thumbnails`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 7: evidence standard box and eager primary, challenge dimensions, list thumbnails.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 7: evidence standard box and eager primary, challenge dimensions, list thumbnails.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["challenge", "challenge_picture_width", "challenge_picture"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 7: evidence standard box and eager primary, challenge dimensions, list thumbnails.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 7: evidence standard box and eager primary, challenge dimensions, list thumbnails.`);
      }
    });
  });
}

describe(`${GUIDE} row 7: the full-size link`, () => {
  const linked = (js) => js.includes('<a class="figure-full" href="${html`${fullPath || primaryImage}`}"');
  test("the primary picture links to the stored main copy", () => {
    assert.ok(linked(source("evidence-detail.js")), `Rule: ${GUIDE}, row 7.`);
  });
  test("an unlinked picture is rejected", () => {
    assert.equal(linked(source("evidence-detail.js").replace("figure-full", "other")), false);
  });
});

describe(`${GUIDE} row 11: the PURL comes from the API`, () => {
  const builds = (js) => js.includes("/id/evidence/");
  test("the evidence page script never builds the address", () => {
    assert.ok(!builds(source("evidence-detail.js")), `frontend/assets/js/evidence-detail.js builds a PURL. Rule: ${GUIDE}, row 11.`);
  });
  test("a script that builds one is rejected", () => {
    assert.ok(builds(source("evidence-detail.js") + "\nconst purl = `/id/evidence/${item.id}`;"));
  });
});

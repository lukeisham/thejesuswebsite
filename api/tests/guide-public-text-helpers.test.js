// Guide test for setup/ARCHITECTURE/public-text-helpers.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide or a file comment states.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-text-helpers.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

const DETAIL_PAGES = [
  "frontend/assets/js/essay-detail.js",
  "frontend/assets/js/response-detail.js",
  "frontend/assets/js/historiography-detail.js",
];

describe(`${GUIDE} row 1: footnote ids and return links`, () => {
  test("rich-text.js writes fnref ids on footnote links", () => {
    assert.ok(
      read("frontend/assets/js/utils/rich-text.js").includes('id="fnref-${n}"'),
      `Row 1 of ${GUIDE}: rich-text.js must write id="fnref-N" on the footnote link.`,
    );
  });

  test("footnotes.js links back to fnref ids", () => {
    assert.ok(
      read("frontend/assets/js/utils/footnotes.js").includes("#fnref-"),
      `Row 1 of ${GUIDE}: footnotes.js must link back to #fnref-N.`,
    );
  });

  for (const page of DETAIL_PAGES) {
    test(`${page} builds its footnote list with footnoteListHTML`, () => {
      const text = read(page);
      assert.ok(
        text.includes('from "./utils/footnotes.js"') && text.includes("footnoteListHTML("),
        `Row 1 of ${GUIDE}: ${page} must import footnoteListHTML from utils/footnotes.js and call it.`,
      );
    });
  }
});

// ── Rich-text renderer (rows 2 to 4) ─────────────────────────────────────────
// Each check is a pure function of file texts, so the fail-proof block can
// feed it a broken copy and watch it refuse.

const RENDERER = "frontend/assets/js/utils/rich-text.js";
const VALIDATOR = "api/lib/rich-text-document.js";
const DETAIL_RENDERERS = [
  "frontend/assets/js/essay-detail.js",
  "frontend/assets/js/response-detail.js",
  "frontend/assets/js/historiography-detail.js",
  "frontend/assets/js/blog-detail.js",
  "frontend/assets/js/challenge-detail.js",
  "frontend/assets/js/evidence-detail.js",
];

function listLiteral(text, name) {
  const m = new RegExp(`${name}\\s*=\\s*(?:new Set\\()?\\[([\\s\\S]*?)\\]`).exec(text);
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : null;
}
const sorted = (list) => [...list].sort();
const sameSet = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

/** Case labels of one switch function, hyphenated legacy spellings folded. */
function switchCases(text, fnName) {
  const start = text.indexOf(`function ${fnName}(`);
  if (start === -1) return null;
  const body = text.slice(start, text.indexOf("\nfunction ", start + 1));
  const alias = { "pull-quote": "pullQuote", "bullet-list": "bulletList",
    "ordered-list": "orderedList", "hard-break": "hardBreak" };
  return [...new Set([...body.matchAll(/case "([^"]+)":/g)]
    .map((x) => alias[x[1]] || x[1]))];
}

/** Row 3: renderer and validator hold the same block, inline and mark lists. */
function rendererListsEqual(rendererText, validatorText) {
  const blocks = switchCases(rendererText, "renderBlock");
  const inline = switchCases(rendererText, "renderInlineNode");
  const marks = listLiteral(rendererText, "includes") ||
    (rendererText.match(/\[("bold", "italic", "highlight", "link", "ai")\]/) || [])[1]
      ?.split(", ").map((s) => s.replace(/"/g, ""));
  return blocks !== null && inline !== null && Array.isArray(marks) &&
    sameSet(blocks, listLiteral(validatorText, "BLOCK_TYPES")) &&
    sameSet(inline, listLiteral(validatorText, "INLINE_TYPES")) &&
    sameSet(marks, listLiteral(validatorText, "MARK_TYPES"));
}

/** Row 2: the manuscript badge rule lives in the renderer now. */
function manuscriptBadge(text) {
  return text.includes("/resources/manuscripts.html#manuscript-") &&
    text.includes("manuscript_title") &&
    text.includes("manuscript_number") &&
    text.includes("published_draft");
}

/** Row 4: no markdown rendering path remains anywhere. */
function markdownCalls(files) {
  return files.filter(([, text]) => {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    return /\b(renderMarkdown|parseContentBody)\s*\(/.test(code) ||
      /content-markers|utils\/markdown\.js/.test(code);
  }).map(([file]) => file);
}

/** Row 4: a detail page renders its document direct, with no format read. */
function rendersDocumentDirect(text) {
  return text.includes("renderRichText(body.value") &&
    !text.includes("_format") && !text.includes("body.format");
}

/** Row 3: no stored body text is inserted as raw HTML. */
function rawBodyInsertion(files) {
  return files.filter(([, text]) =>
    /\.innerHTML\s*=\s*(?:body|text|value|record|description|content)\b/.test(text) ||
    /\.innerHTML\s*=\s*\w+\.(?:essay_content|blog_content|response_content|challenge_body|challenge_summary|description)\b/.test(text),
  ).map(([file]) => file);
}

function walkFiles(rel, exts) {
  const out = [];
  for (const name of fs.readdirSync(path.join(REPO, rel))) {
    const child = `${rel}/${name}`;
    if (fs.statSync(path.join(REPO, child)).isDirectory()) {
      if (name !== "tests" && name !== "node_modules") out.push(...walkFiles(child, exts));
    } else if (exts.some((e) => name.endsWith(e))) out.push(child);
  }
  return out;
}

describe(`${GUIDE} row 2: manuscript badge`, () => {
  test("rich-text.js links a manuscript badge to its entry anchor", () => {
    assert.ok(manuscriptBadge(read(RENDERER)),
      `${GUIDE} row 2: ${RENDERER} lacks the manuscript entry anchor rule.`);
  });
  test("a badge with no entry anchor is rejected", () => {
    assert.ok(!manuscriptBadge(read(RENDERER).replaceAll("/resources/manuscripts.html#manuscript-", "/elsewhere#")));
  });
});

describe(`${GUIDE} rows 3 and 4: document renderer, document only`, () => {
  test("row 3: block, inline and mark lists equal across renderer and validator", () => {
    assert.ok(rendererListsEqual(read(RENDERER), read(VALIDATOR)),
      `${GUIDE} row 3: ${RENDERER} lists differ from ${VALIDATOR}.`);
  });

  test("row 4: no markdown rendering path remains", () => {
    const files = [...walkFiles("frontend", [".js", ".html"]),
      ...walkFiles("admin", [".js", ".html"])]
      .filter((f) => !f.includes("/vendor/"))
      .map((f) => [f, read(f)]);
    assert.ok(files.length > 50, "The scan found too few files.");
    assert.deepEqual(markdownCalls(files), [],
      `${GUIDE} row 4: a markdown or marker renderer is still called or imported.`);
  });

  for (const page of DETAIL_RENDERERS) {
    test(`row 4: ${page} renders its document direct`, () => {
      assert.ok(rendersDocumentDirect(read(page)),
        `${GUIDE} row 4: ${page} does not render its document direct, or still reads a format.`);
    });
  }

  test("row 4: bodyFromRecord reads no format marker", () => {
    assert.ok(!read(RENDERER).includes("_format"),
      `${GUIDE} row 4: ${RENDERER} still reads a format marker.`);
  });

  test("row 3: no raw HTML insertion of body text", () => {
    const files = walkFiles("frontend/assets/js", [".js"]).map((f) => [f, read(f)]);
    assert.deepEqual(rawBodyInsertion(files), [],
      `${GUIDE} row 3: stored body text inserted as raw HTML.`);
    assert.ok(!read(RENDERER).includes(".innerHTML"),
      `${GUIDE} row 3: ${RENDERER} must build escaped strings, never assign innerHTML.`);
  });

});

describe(`${GUIDE} rows 3 and 4: each scan can fail`, () => {
  test("a block dropped from the renderer is rejected", () => {
    const broken = read(RENDERER).replace('case "pullQuote":', 'case "pullQuotex":');
    assert.ok(rendererListsEqual(read(RENDERER), read(VALIDATOR)));
    assert.ok(!rendererListsEqual(broken, read(VALIDATOR)));
  });

  test("a renderMarkdown call in a detail page is rejected", () => {
    const files = [["frontend/assets/js/essay-detail.js", "el.innerHTML = renderMarkdown(body);"]];
    assert.deepEqual(markdownCalls(files), ["frontend/assets/js/essay-detail.js"]);
    assert.deepEqual(markdownCalls(
      [["frontend/assets/js/essay-detail.js", "el.innerHTML = renderRichText(body.value);"]]), []);
  });

  test("a detail page that reads a format is rejected", () => {
    assert.ok(!rendersDocumentDirect(
      "renderRichText(body.value, { format: body.format });"));
    assert.ok(rendersDocumentDirect("renderRichText(body.value, {});"));
  });

  test("raw body insertion is rejected", () => {
    assert.deepEqual(rawBodyInsertion(
      [["frontend/assets/js/essay-detail.js", "$body.innerHTML = essay.essay_content;"]]),
      ["frontend/assets/js/essay-detail.js"]);
    assert.deepEqual(rawBodyInsertion(
      [["frontend/assets/js/essay-detail.js", "$body.innerHTML = htmlContent;"]]), []);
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

const MS_MARKERS = "frontend/assets/js/utils/rich-text.js";

describe(`${GUIDE} row 2: manuscript badge`, () => {
  test("rich-text.js links a manuscript badge to its entry anchor", () => {
    const text = readMs(MS_MARKERS);
    assert.ok(manuscriptBadge(text), msgMs("row 2", MS_MARKERS, text, "/resources/manuscripts.html#manuscript-"));
  });
  test("a badge with no entry anchor is rejected", () => {
    assert.ok(!manuscriptBadge(readMs(MS_MARKERS).replaceAll("/resources/manuscripts.html#manuscript-", "/elsewhere#")));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/public-text-helpers.md";
  const FILES_PIC = {"rich": "frontend/assets/js/utils/rich-text.js", "guide": "setup/ARCHITECTURE/public-text-helpers.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.rich.includes("figureCaptionHTML") &&
    t.rich.includes("const alt = textOf(node.alt);") &&
    t.guide.includes("the caption never stands in for it"));
  describe(`${GUIDE_PIC} row 5: alt and credit rendering, caption never the alt`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 5: alt and credit rendering, caption never the alt.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 5: alt and credit rendering, caption never the alt.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["rich", "const alt = textOf(node.alt);", "const alt = textOf(node.caption);"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 5: alt and credit rendering, caption never the alt.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 5: alt and credit rendering, caption never the alt.`);
      }
    });
  });
}

// ── Row 6: manuscript names in text runs ────────────────────────
{
  const FILES_MS6 = {
    rich: "frontend/assets/js/utils/rich-text.js",
    evidence: "frontend/assets/js/evidence-detail.js",
  };
  const textsMs6 = () => Object.fromEntries(
    Object.entries(FILES_MS6).map(([key, rel]) => [key, read(rel)]));
  // The renderer reads the option, shares one anchor builder with the badge,
  // and links names before verses; the evidence page fetches and passes the list.
  const holdsMs6 = (t) =>
    t.rich.includes("manuscriptNameMatcher(options.manuscripts)") &&
    t.rich.includes("return manuscriptPageHref(identifier.id);") &&
    t.rich.includes("const href = manuscriptPageHref(manuscript?.id);") &&
    t.rich.includes("linkVerseReferences(linkManuscriptNames(") &&
    t.evidence.includes("getManuscripts(") &&
    /renderRichText\([^)]*\bmanuscripts,/s.test(t.evidence);
  const RULE_MS6 = `Rule: ${GUIDE}, row 6: manuscript names in text runs link to their entries.`;

  describe(`${GUIDE} row 6: manuscript names link to their Manuscripts page entries`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsMs6();
      for (const [key, rel] of Object.entries(FILES_MS6)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. ${RULE_MS6}`);
      }
      assert.ok(holdsMs6(t), `${FILES_MS6.rich}:1 or ${FILES_MS6.evidence}:1 breaks the rule. ${RULE_MS6}`);
    });
    test("a broken copy is rejected", () => {
      const t = textsMs6();
      for (const [key, from, to] of [
        ["rich", "linkVerseReferences(linkManuscriptNames(", "linkManuscriptNames(linkVerseReferences("],
        ["rich", "return manuscriptPageHref(identifier.id);", "return `/elsewhere#${identifier.id}`;"],
        ["evidence", "      manuscripts,\n", ""],
      ]) {
        assert.ok(t[key].includes(from),
          `${FILES_MS6[key]}:1 lacks "${from}", so the fail-proof cannot run. ${RULE_MS6}`);
        assert.ok(!holdsMs6({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_MS6[key]}. ${RULE_MS6}`);
      }
    });
  });
}

describe(`${GUIDE}: registry addresses`, () => {
    const HOSTS = /https:\/\/[a-z.]*(pleiades\.stoa\.org|viaf\.org|orcid\.org|wikidata\.org|trismegistos\.org|worldcat\.org|doi\.org)/;
    const scripts = (dir) => fs.readdirSync(path.join(REPO, dir), { withFileTypes: true }).flatMap((entry) => {
        if (entry.isDirectory()) return entry.name === "tests" ? [] : scripts(`${dir}/${entry.name}`);
        return entry.name.endsWith(".js") ? [`${dir}/${entry.name}`] : [];
    });

    test("only rich-text.js holds a registry address", () => {
        assert.ok(HOSTS.test(read(RENDERER)), `${RENDERER}:1 holds no registry address. See ${GUIDE}.`);
        const others = scripts("frontend/assets/js").filter((file) => file !== RENDERER && HOSTS.test(read(file)));
        assert.deepEqual(others, [], `Use registryHref() from ${RENDERER}. See ${GUIDE}.`);
    });
});
